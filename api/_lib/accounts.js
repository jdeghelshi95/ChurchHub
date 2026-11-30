// Church Hub profiles. A profile is one person's sign-in (name, mobile number, password) shared by every church
// they belong to. A person asks to join a church; a leader there approves it and links the profile to their
// volunteer record or their family, and from then on the profile opens that church.
//
// Profiles are shared files (platform/accounts/...). Join requests and the links live in each church's own folder.
import { randomBytes } from 'node:crypto';
import { read, write, updateJson, readShared, writeShared, updateShared, currentOrg, forOrg, findOrg, orgCard, load, pinPath, makeToken, nextPersonId } from './store.js';

const accountPath = (id) => `accounts/${id}.json`;
const INDEX = 'accounts/index.json';
const famPath = (id) => `kids/families/${id}.json`;
const err = (status, message) => Object.assign(new Error(message), { status });

export const readAccount = (id) => (/^[0-9a-f]{12}$/.test(id || '') ? readShared(accountPath(id)) : null);
export const accountByPhone = async (phone) => {
  const id = phone && (await readShared(INDEX))?.[phone];
  return id ? readAccount(id) : null;
};

/** Makes a profile. Returns null if the number already has one. */
export async function createAccount({ name, phone, salt, hash }) {
  const id = randomBytes(6).toString('hex');
  let taken = false;
  await updateShared(INDEX, (ix) => { if (ix[phone]) taken = true; else ix[phone] = id; });
  if (taken) return null;
  const account = { id, name, phone, salt, hash, fails: 0, lockUntil: 0, memberships: {}, createdAt: new Date().toISOString() };
  await writeShared(accountPath(id), account);
  return account;
}
export const saveAccount = (id, change) => updateShared(accountPath(id), change);

/** What the profile screen shows: who you are, and each church with where your request stands. */
export async function accountView(account) {
  const churches = [];
  for (const [orgId, m] of Object.entries(account.memberships || {})) {
    const org = await findOrg(orgId);
    if (org && m.status !== 'removed') churches.push({ ...orgCard(org), as: m.as, status: org.status === 'paused' ? 'paused' : m.status });
  }
  return { account: { id: account.id, name: account.name, phone: account.phone }, churches };
}

// ----- Inside one church (these run in that church's folder) -----

/** Asks to join the current church as a volunteer (or staff) or as a parent. */
export async function requestJoin(account, as) {
  const org = currentOrg();
  await updateJson('joins.json', (j) => { j[account.id] = { id: account.id, name: account.name, phone: account.phone, as, at: new Date().toISOString() }; });
  await saveAccount(account.id, (a) => { a.memberships ||= {}; a.memberships[org.id] = { as, status: 'pending', at: new Date().toISOString() }; });
}

export async function cancelJoin(account) {
  const org = currentOrg();
  await updateJson('joins.json', (j) => { delete j[account.id]; });
  await saveAccount(account.id, (a) => { if (a.memberships?.[org.id]?.status === 'pending') delete a.memberships[org.id]; });
}

/** Waiting requests, for the church's admins. */
export const pendingJoins = async () => Object.values((await read('joins.json')) || {}).sort((a, b) => a.at.localeCompare(b.at));

/**
 * Approves a request. A volunteer is linked to the person chosen (or added as someone new); a parent is linked
 * to the family already on file with their number (or a new family is started for them).
 */
export async function approveJoin(accountId, { personId = '', by = '' } = {}) {
  const org = currentOrg();
  const req = ((await read('joins.json')) || {})[accountId];
  if (!req) throw err(404, 'That request was already handled.');
  let link;
  if (req.as === 'parent') {
    let fid = ((await read('kids/index.json')) || {})[req.phone];
    if (fid && (await read(famPath(fid)))?.id) {
      await updateJson(famPath(fid), (f) => { f.accountId = accountId; });
    } else {
      fid = randomBytes(6).toString('hex');
      await updateJson('kids/index.json', (ix) => { ix[req.phone] = fid; });
      await write(famPath(fid), { id: fid, parent: req.name, phone: req.phone, adults: [], kids: [], createdAt: new Date().toISOString(), madeBy: by, accountId });
    }
    link = { fid };
  } else {
    await load();
    let pid = '';
    await updateJson('people.json', (list) => {
      if (list.some((p) => p.accountId === accountId && p.id !== personId)) for (const p of list) if (p.accountId === accountId) delete p.accountId;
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
    link = { personId: pid };
  }
  await updateJson('joins.json', (j) => { delete j[accountId]; });
  await saveAccount(accountId, (a) => { a.memberships ||= {}; a.memberships[org.id] = { as: req.as, status: 'approved', ...link, at: new Date().toISOString() }; });
}

export async function declineJoin(accountId) {
  const org = currentOrg();
  await updateJson('joins.json', (j) => { delete j[accountId]; });
  await saveAccount(accountId, (a) => { if (a.memberships?.[org.id]) a.memberships[org.id].status = 'declined'; });
}

/**
 * Opens a church for a signed-in profile: hands back that church's own sign-in for the volunteer or the
 * family the profile is linked to. Refused if the request isn't approved, or the link was removed.
 */
export async function enterOrg(account, orgId) {
  const org = await findOrg(orgId);
  const m = account.memberships?.[orgId];
  if (!org) throw err(404, 'That church isn’t on Church Hub any more.');
  if (org.status === 'paused') throw err(403, `${org.name} isn’t available on Church Hub right now.`);
  if (m?.status !== 'approved') throw err(403, m?.status === 'pending' ? 'Your request is waiting for a leader to approve it.' : 'Ask to join this church first.');
  return forOrg(org, async () => {
    if (m.fid) {
      const fam = await read(famPath(m.fid));
      if (!fam?.id || fam.accountId !== account.id) throw err(410, 'Your family’s link to this church was removed. Ask the Kids Ministry team.');
      if (!fam.salt) { fam.salt = randomBytes(16).toString('hex'); await write(famPath(fam.id), fam); }
      return { kind: 'parent', token: makeToken('fam-' + fam.id, fam.salt), org: orgCard(org) };
    }
    const { people } = await load();
    const me = people.find((p) => p.id === m.personId && p.accountId === account.id);
    if (!me) throw err(410, 'Your link to this church was removed. Ask a leader there.');
    let rec = await read(pinPath(me.id));
    // Someone added through a profile has no password of their own at the church; their profile signs them in.
    if (!rec?.salt) { rec = { ...(rec || {}), salt: randomBytes(16).toString('hex') }; await write(pinPath(me.id), rec); }
    return { kind: 'member', token: makeToken(me.id, rec.salt), org: orgCard(org) };
  });
}
