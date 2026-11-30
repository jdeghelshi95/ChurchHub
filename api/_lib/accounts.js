// Church Hub profiles. A profile is one person's sign-in (name, mobile number, password) shared by every church
// they belong to. A person asks to join a church; a leader there approves it and links the profile to their
// volunteer record or their family, and from then on the profile opens that church.
//
// Profiles live in the accounts table, and who belongs where in memberships (a waiting request is a membership
// with status 'pending').
import { randomBytes } from 'node:crypto';
import { q } from './db.js';
import { read, write, updateJson, currentOrg, forOrg, findOrg, orgCard, load, pinPath, makeToken, nextPersonId } from './store.js';
import { importFromBlob } from './blobImport.js';

const famPath = (id) => `kids/families/${id}.json`;
const err = (status, message) => Object.assign(new Error(message), { status });
const accountFrom = (r) => r && ({ id: r.id, name: r.name, phone: r.phone, salt: r.salt, hash: r.hash, fails: r.fails, lockUntil: Number(r.lock_until) });

export const readAccount = async (id) => (/^[0-9a-f]{12}$/.test(id || '') ? accountFrom((await q('select * from accounts where id = $1', [id]))[0]) : null);
export const accountByPhone = async (phone) => (phone ? accountFrom((await q('select * from accounts where phone = $1', [phone]))[0]) : null);

/** Makes a profile. Returns null if the number already has one. */
export async function createAccount({ name, phone, salt, hash }) {
  const id = randomBytes(6).toString('hex');
  const rows = await q('insert into accounts (id, name, phone, salt, hash) values ($1, $2, $3, $4, $5) on conflict (phone) do nothing returning *', [id, name, phone, salt, hash]);
  return accountFrom(rows[0]) || null;
}
/** Records a wrong password (locking the profile for 15 minutes after five), or clears the count after a right one. */
export const setFails = (id, fails, lockUntil = 0) => q('update accounts set fails = $2, lock_until = $3 where id = $1', [id, fails, lockUntil]);

/** What the profile screen shows: who you are, and each church with where your request stands. */
export async function accountView(account) {
  const rows = await q(
    `select m.kind, m.status, o.id, o.name, o.city, o.state, o.zip, o.status as org_status
     from memberships m join organizations o on o.id = m.org_id where m.account_id = $1 order by o.name`,
    [account.id],
  );
  return {
    account: { id: account.id, name: account.name, phone: account.phone },
    churches: rows.map((r) => ({ ...orgCard(r), as: r.kind, status: r.org_status === 'paused' ? 'paused' : r.status })),
  };
}

// ----- Inside one church (these run for that church) -----

/** Asks to join the current church as a volunteer (or staff) or as a parent. */
export async function requestJoin(account, as) {
  await q(
    `insert into memberships (account_id, org_id, kind, status) values ($1, $2, $3, 'pending')
     on conflict (account_id, org_id) do update set kind = excluded.kind, status = 'pending', requested_at = now(), decided_at = null
     where memberships.status <> 'approved'`,
    [account.id, currentOrg().id, as],
  );
}

export const cancelJoin = (account) => q(`delete from memberships where account_id = $1 and org_id = $2 and status = 'pending'`, [account.id, currentOrg().id]);

/** Waiting requests, for the church's admins. */
export async function pendingJoins() {
  const rows = await q(
    `select a.id, a.name, a.phone, m.kind, m.requested_at from memberships m join accounts a on a.id = m.account_id
     where m.org_id = $1 and m.status = 'pending' order by m.requested_at`,
    [currentOrg().id],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, phone: r.phone, as: r.kind, at: new Date(r.requested_at).toISOString() }));
}

/**
 * Approves a request. A volunteer is linked to the person chosen (or added as someone new); a parent is linked
 * to the family already on file with their number (or a new family is started for them).
 */
export async function approveJoin(accountId, { personId = '', by = '' } = {}) {
  const org = currentOrg();
  const req = (await q(
    `select a.id, a.name, a.phone, m.kind from memberships m join accounts a on a.id = m.account_id where m.account_id = $1 and m.org_id = $2 and m.status = 'pending'`,
    [accountId, org.id],
  ))[0];
  if (!req) throw err(404, 'That request was already handled.');
  let link;
  if (req.kind === 'parent') {
    let fid = ((await read('kids/index.json')) || {})[req.phone];
    if (fid && (await read(famPath(fid)))?.id) {
      await updateJson(famPath(fid), (f) => { f.accountId = accountId; });
    } else {
      fid = randomBytes(6).toString('hex');
      await updateJson('kids/index.json', (ix) => { ix[req.phone] = fid; });
      await write(famPath(fid), { id: fid, parent: req.name, phone: req.phone, adults: [], kids: [], createdAt: new Date().toISOString(), madeBy: by, accountId });
    }
    link = { family: fid, person: null };
  } else {
    await load();
    let pid = '';
    await updateJson('people.json', (list) => {
      for (const p of list) if (p.accountId === accountId && p.id !== personId) delete p.accountId;
      let p = personId ? list.find((x) => x.id === personId) : null;
      if (personId && !p) return;
      if (!p) {
        let number;
        do number = String(100000 + Math.floor(Math.random() * 900000)); while (list.some((x) => x.number === number));
        p = { id: nextPersonId(list), name: req.name, number, roles: {} };
        list.push(p);
      }
      p.accountId = accountId;
      if (!p.phone) p.phone = req.phone;
      pid = p.id;
    });
    if (!pid) throw err(404, 'That volunteer isn’t on the list any more.');
    link = { family: null, person: pid };
  }
  await q(
    `update memberships set status = 'approved', person_id = $3, family_id = $4, decided_at = now() where account_id = $1 and org_id = $2`,
    [accountId, org.id, link.person, link.family],
  );
}

export const declineJoin = (accountId) => q(`update memberships set status = 'declined', decided_at = now() where account_id = $1 and org_id = $2 and status = 'pending'`, [accountId, currentOrg().id]);

/**
 * Opens a church for a signed-in profile: hands back that church's own sign-in for the volunteer or the
 * family the profile is linked to. Refused if the request isn't approved, or the link was removed.
 */
export async function enterOrg(account, orgId) {
  const org = await findOrg(orgId);
  const m = (await q('select * from memberships where account_id = $1 and org_id = $2', [account.id, String(orgId)]))[0];
  if (!org) throw err(404, 'That church isn’t on Church Hub any more.');
  if (org.status === 'paused') throw err(403, `${org.name} isn’t available on Church Hub right now.`);
  if (m?.status !== 'approved') throw err(403, m?.status === 'pending' ? 'Your request is waiting for a leader to approve it.' : 'Ask to join this church first.');
  if (org.legacy && !(await importFromBlob(org.id))) throw err(503, 'Church Hub is moving to its new home. Try again in a minute.');
  return forOrg(org, async () => {
    if (m.family_id) {
      const fam = await read(famPath(m.family_id));
      if (!fam?.id || fam.accountId !== account.id) throw err(410, 'Your family’s link to this church was removed. Ask the Kids Ministry team.');
      if (!fam.salt) { fam.salt = randomBytes(16).toString('hex'); await write(famPath(fam.id), fam); }
      return { kind: 'parent', token: makeToken('fam-' + fam.id, fam.salt), org: orgCard(org) };
    }
    const { people } = await load();
    const me = people.find((p) => p.id === m.person_id && p.accountId === account.id);
    if (!me) throw err(410, 'Your link to this church was removed. Ask a leader there.');
    let rec = await read(pinPath(me.id));
    // Someone added through a profile has no password of their own at the church; their profile signs them in.
    if (!rec?.salt) { rec = { ...(rec || {}), salt: randomBytes(16).toString('hex') }; await write(pinPath(me.id), rec); }
    return { kind: 'member', token: makeToken(me.id, rec.salt), org: orgCard(org) };
  });
}

