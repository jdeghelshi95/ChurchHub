// Church Hub profiles. A profile is one person's sign-in, by email (a code from Supabase Auth). A person asks to
// join a church, or a leader adds their email to their record; either way the profile is linked to their volunteer
// record and/or their family, and from then on signing in opens that church. One church per person.
//
// Profiles live in the accounts table, and who belongs where in memberships (a waiting request is a membership
// with status 'pending').
import { randomBytes } from 'node:crypto';
import { q } from './db.js';
import { read, write, updateJson, currentOrg, forOrg, findOrg, orgCard, load, pinPath, makeToken, nextPersonId, FIRST_ORG } from './store.js';
import { importFromBlob } from './blobImport.js';

const famPath = (id) => `kids/families/${id}.json`;
const err = (status, message) => Object.assign(new Error(message), { status });
const accountFrom = (r) => r && ({ id: r.id, name: r.name, phone: r.phone, email: r.email || '', salt: r.salt, hash: r.hash, fails: r.fails, lockUntil: Number(r.lock_until) });

export const readAccount = async (id) => (/^[0-9a-f]{12}$/.test(id || '') ? accountFrom((await q('select * from accounts where id = $1', [id]))[0]) : null);
export const accountByPhone = async (phone) => (phone ? accountFrom((await q('select * from accounts where phone = $1', [phone]))[0]) : null);

export const accountByEmail = async (email) => (email ? accountFrom((await q('select * from accounts where lower(email) = lower($1)', [email]))[0]) : null);

/** The profile for an email address, made the first time the address is used. */
export async function accountForEmail(email, { name = '', userId = null } = {}) {
  const found = await accountByEmail(email);
  if (found) {
    if (userId) await q('update accounts set auth_user_id = $2 where id = $1 and auth_user_id is null', [found.id, userId]);
    return found;
  }
  const rows = await q(
    `insert into accounts (id, name, email, auth_user_id, salt, hash) values ($1, $2, $3, $4, $5, '') on conflict do nothing returning *`,
    [randomBytes(6).toString('hex'), name, email, userId, randomBytes(16).toString('hex')],
  );
  return accountFrom(rows[0]) || accountByEmail(email);
}
export const setAccountName = (id, name) => q('update accounts set name = $2 where id = $1', [id, name]);

/** The church (other than this one) a profile already belongs to, if any. One church per person. */
async function otherChurch(accountId, orgId) {
  return (await q(
    `select o.name from memberships m join organizations o on o.id = m.org_id where m.account_id = $1 and m.org_id <> $2 and m.status = 'approved' limit 1`,
    [accountId, orgId],
  ))[0]?.name || '';
}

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
    account: { id: account.id, name: account.name, email: account.email || '' },
    churches: rows.map((r) => ({ ...orgCard(r), as: r.kind, status: r.org_status === 'paused' ? 'paused' : r.status })),
  };
}

// ----- Inside one church (these run for that church) -----

/** Asks to join the current church as a volunteer (or staff) or as a parent. */
export async function requestJoin(account, as) {
  const other = await otherChurch(account.id, currentOrg().id);
  if (other) throw err(409, `You’re part of ${other} on Church Hub. Each person belongs to one church.`);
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
    `select a.id, a.name, a.phone, a.email, m.kind, m.requested_at from memberships m join accounts a on a.id = m.account_id
     where m.org_id = $1 and m.status = 'pending' order by m.requested_at`,
    [currentOrg().id],
  );
  return rows.map((r) => ({ id: r.id, name: r.name, phone: r.phone || '', email: r.email || '', as: r.kind, at: new Date(r.requested_at).toISOString() }));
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
    let fid = req.phone ? ((await read('kids/index.json')) || {})[req.phone] : '';
    if (fid && (await read(famPath(fid)))?.id) {
      await updateJson(famPath(fid), (f) => { f.accountId = accountId; });
    } else {
      fid = randomBytes(6).toString('hex');
      if (req.phone) await updateJson('kids/index.json', (ix) => { ix[req.phone] = fid; });
      await write(famPath(fid), { id: fid, parent: req.name, phone: req.phone || '', adults: [], kids: [], createdAt: new Date().toISOString(), madeBy: by, accountId });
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
 * Opens a church for a signed-in profile: hands back that church's sign-in for the volunteer record and/or the
 * family the profile is linked to, and where to go first (admins and supervisors to the leader dashboard,
 * parents who don't serve to check-in, everyone else to their schedule). Refused if not approved or unlinked.
 */
export async function enterOrg(account, orgId) {
  const org = await findOrg(orgId);
  const m = (await q('select * from memberships where account_id = $1 and org_id = $2', [account.id, String(orgId)]))[0];
  if (!org) throw err(404, 'That church isn’t on Church Hub any more.');
  if (org.status === 'paused') throw err(403, `${org.name} isn’t available on Church Hub right now.`);
  if (m?.status !== 'approved') throw err(403, m?.status === 'pending' ? 'Your request is waiting for a leader to approve it.' : 'Ask to join this church first.');
  if (org.legacy && !(await importFromBlob(org.id))) throw err(503, 'Church Hub is moving to its new home. Try again in a minute.');
  return forOrg(org, async () => {
    const out = { org: orgCard(org), kind: '', token: '', parentToken: '', dest: '/' };
    if (m.family_id) {
      const fam = await read(famPath(m.family_id));
      if (fam?.id && fam.accountId === account.id) {
        if (!fam.salt) { fam.salt = randomBytes(16).toString('hex'); await write(famPath(fam.id), fam); }
        out.parentToken = makeToken('fam-' + fam.id, fam.salt);
      }
    }
    if (m.person_id) {
      const { people } = await load();
      const me = people.find((p) => p.id === m.person_id && p.accountId === account.id);
      if (me) {
        let rec = await read(pinPath(me.id));
        // Their profile signs them in; this is only the key their church sign-in is made with.
        if (!rec?.salt) { rec = { ...(rec || {}), salt: randomBytes(16).toString('hex') }; await write(pinPath(me.id), rec); }
        out.token = makeToken(me.id, rec.salt);
        if (me.access) out.dest = '/leader';
        else if (me.kids && !Object.keys(me.roles || {}).length) out.dest = '/kids';
        else if (me.band && !Object.keys(me.roles || {}).length) out.dest = '/band';
      }
    }
    if (!out.token && !out.parentToken) throw err(410, 'Your link to this church was removed. Ask a leader there.');
    out.kind = out.token ? 'member' : 'parent';
    if (!out.token) out.dest = '/parent';
    return out;
  });
}

/**
 * Adds, changes or removes the email someone signs in with, from their record at the current church:
 * a volunteer (kind 'person') or a family's parent (kind 'family'). Signing in with that email then opens
 * their record directly. Pass an empty email to remove it.
 */
export async function setRecordEmail({ kind, id, email, name = '' }) {
  const org = currentOrg();
  const col = kind === 'family' ? 'family_id' : 'person_id';
  const path = kind === 'family' ? famPath(id) : 'people.json';
  // Who has it now.
  let current = '';
  if (kind === 'family') {
    const fam = await read(famPath(id));
    if (!fam?.id) throw err(404, 'That family isn’t here any more.');
    current = fam.accountId || '';
  } else {
    const { people } = await load();
    const p = people.find((x) => x.id === id);
    if (!p) throw err(404, 'That person isn’t on the list any more.');
    current = p.accountId || '';
  }
  const account = email ? await accountForEmail(email, { name }) : null;
  if (account && account.id === current) return;
  if (account) {
    const other = await otherChurch(account.id, org.id);
    if (other) throw err(409, `That email already belongs to someone at ${other}. Each person belongs to one church.`);
  }
  // Unlink the old profile from this record.
  if (current) {
    await q(`update memberships set ${col} = null where account_id = $1 and org_id = $2`, [current, org.id]);
    await q(`delete from memberships where account_id = $1 and org_id = $2 and person_id is null and family_id is null`, [current, org.id]);
  }
  if (kind === 'family') {
    await updateJson(path, (f) => { if (account) f.accountId = account.id; else delete f.accountId; });
  } else {
    await updateJson(path, (list) => {
      for (const p of list) {
        if (p.id === id) { if (account) p.accountId = account.id; else delete p.accountId; }
        else if (account && p.accountId === account.id) delete p.accountId;
      }
    });
  }
  if (!account) return;
  await q(
    `insert into memberships (account_id, org_id, kind, status, ${col}, decided_at) values ($1, $2, $3, 'approved', $4, now())
     on conflict (account_id, org_id) do update set status = 'approved', ${col} = excluded.${col}, decided_at = now(),
       kind = case when memberships.person_id is not null or excluded.kind = 'volunteer' then 'volunteer' else 'parent' end`,
    [account.id, org.id, kind === 'family' ? 'parent' : 'volunteer', id],
  );
}

/** The sign-in email on each record at the current church, for leaders: { people: {id: email}, families: {id: email} }. */
export async function recordEmails() {
  const rows = await q(
    `select a.email, m.person_id, m.family_id from memberships m join accounts a on a.id = m.account_id
     where m.org_id = $1 and m.status = 'approved' and a.email is not null`,
    [currentOrg().id],
  );
  const out = { people: {}, families: {} };
  for (const r of rows) { if (r.person_id) out.people[r.person_id] = r.email; if (r.family_id) out.families[r.family_id] = r.email; }
  return out;
}

/**
 * The church owner's own sign-in: the email in OWNER_ADMIN_EMAIL (a Vercel setting) is made an admin at the first
 * church the first time it signs in, with a record of its own. After that it's an ordinary admin record that
 * leaders can rename, or move to the owner's existing record by putting this email on it.
 */
export async function ensureOwnerAdmin(account) {
  const want = String(process.env.OWNER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (!want || String(account.email || '').toLowerCase() !== want) return;
  const org = await findOrg(FIRST_ORG.id);
  if (!org) return;
  const m = (await q('select * from memberships where account_id = $1 and org_id = $2', [account.id, org.id]))[0];
  if (m?.status === 'approved' && m.person_id) return;
  if (await otherChurch(account.id, org.id)) return;
  if (org.legacy && !(await importFromBlob(org.id))) return;
  await forOrg(org, async () => {
    await load();
    let pid = '';
    await updateJson('people.json', (list) => {
      pid = nextPersonId(list);
      list.push({ id: pid, name: account.name || 'Church Hub admin', number: String(100000 + Math.floor(Math.random() * 900000)), roles: {}, access: 'admin' });
    });
    await setRecordEmail({ kind: 'person', id: pid, email: account.email, name: account.name });
  });
}
