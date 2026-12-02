// ChurchOps profiles and who belongs where, in Supabase.
//
// A person is a Supabase Auth user (signed in with an emailed code, or a password they chose). Their profile row
// holds their name. Their membership row says which church they belong to (one church per person), their role
// there, and links them to their volunteer record (member) and/or their family. A request to join is a
// membership with status 'pending' until a leader approves it, or a leader adds their email to their record.
import { randomBytes } from 'node:crypto';
import { sq } from './sb.js';
import { read, write, updateJson, currentOrg, forOrg, findOrg, orgCard, load, makeToken, nextPersonId, FIRST_ORG } from './store.js';
import { userForEmail, hasPassword } from './emailAuth.js';

const famPath = (id) => `kids/families/${id}.json`;
const err = (status, message) => Object.assign(new Error(message), { status });
const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));

// ----- Profiles -----

/** A signed-in person: { id (Supabase user id), name, email, salt }. Made the first time they sign in. */
export async function accountFor(userId, email) {
  await sq(`insert into profiles (user_id, email) values ($1, $2) on conflict (user_id) do update set email = excluded.email`, [userId, email]);
  return readAccount(userId);
}
export async function readAccount(userId) {
  if (!isUuid(userId)) return null;
  const [r] = await sq('select user_id, name, first_name, last_name, email, session_salt, phone, address, city, state, zip from profiles where user_id = $1', [userId]);
  return r ? { id: r.user_id, name: r.name || '', firstName: r.first_name || '', lastName: r.last_name || '', email: r.email || '', salt: r.session_salt, phone: r.phone || '', address: r.address || '', city: r.city || '', state: r.state || '', zip: r.zip || '' } : null;
}
/** A person's own details: name and mobile number (required), and their address if they give it. */
export const setProfile = (id, p) => sq(
  `update profiles set name = $2, phone = $3, address = $4, city = $5, state = $6, zip = $7, first_name = $8, last_name = $9 where user_id = $1`,
  [id, [p.firstName, p.lastName].filter(Boolean).join(' '), p.phone, p.address, p.city, p.state, p.zip, p.firstName, p.lastName]);
/** Their record at their church takes the name and mobile number they gave. */
export const syncMember = (id, p) => sq(
  `update members set first_name = $2, last_name = $3, phone = coalesce(nullif($4, ''), phone) where user_id = $1`, [id, p.firstName, p.lastName, p.phone]);
export const setAccountName = (id, name) => sq('update profiles set name = $2 where user_id = $1', [id, name]);
/** ChurchOps's own sign-in for a profile on this device. */
export const accountToken = (a) => makeToken('acct-' + a.id, a.salt);

/** What the profile screen shows: who you are, and your church with where your request stands. */
export async function accountView(account) {
  const rows = await sq(
    `select m.status, m.requested_as, m.member_id, c.legacy_id as id, c.name, c.address, c.city, c.state, c.zip, c.status as church_status
     from memberships m join churches c on c.id = m.church_id where m.user_id = $1`,
    [account.id],
  );
  return {
    account: {
      id: account.id, name: account.name, firstName: account.firstName || '', lastName: account.lastName || '', email: account.email, hasPassword: await hasPassword(account.id),
      phone: account.phone || '', address: account.address || '', city: account.city || '', state: account.state || '', zip: account.zip || '',
    },
    churches: rows.map((r) => ({
      ...orgCard(r), as: r.member_id ? 'volunteer' : r.requested_as,
      status: r.church_status === 'paused' ? 'paused' : r.status === 'active' ? 'approved' : r.status,
    })),
  };
}

// ----- Joining a church -----

const churchUuid = () => {
  const o = currentOrg();
  if (!o.uuid) throw err(404, 'Choose your church again.');
  return o.uuid;
};

/** Asks to join the current church as a volunteer (or staff) or as a parent. One church per person. */
export async function requestJoin(account, as) {
  const C = churchUuid();
  const [m] = await sq('select m.status, m.church_id, c.name from memberships m join churches c on c.id = m.church_id where m.user_id = $1', [account.id]);
  if (m?.status === 'active') throw err(409, m.church_id === C ? `You’re already part of ${m.name}.` : `You’re part of ${m.name} on ChurchOps. Each person belongs to one church.`);
  if (m?.status === 'declined' && m.church_id === C) throw err(409, 'A leader at this church didn’t approve your request. Ask them about it.');
  await sq(
    `insert into memberships (user_id, church_id, role, status, requested_as) values ($1, $2, 'member', 'pending', $3)
     on conflict (user_id) do update set church_id = excluded.church_id, status = 'pending', requested_as = excluded.requested_as,
       member_id = null, family_id = null, created_at = now()`,
    [account.id, C, as],
  );
  // No leader approval: they're added straight away.
  await approveJoin(account.id, { by: 'Joined online' });
}

export const cancelJoin = (account) => sq(`delete from memberships where user_id = $1 and church_id = $2 and status = 'pending'`, [account.id, churchUuid()]);

/** Waiting requests, for the church's admins. */
export async function pendingJoins() {
  const rows = await sq(
    `select m.user_id, m.requested_as, m.created_at, p.name, p.email from memberships m left join profiles p on p.user_id = m.user_id
     where m.church_id = $1 and m.status = 'pending' order by m.created_at`,
    [churchUuid()],
  );
  return rows.map((r) => ({ id: r.user_id, name: r.name || r.email || 'Someone', phone: '', email: r.email || '', as: r.requested_as, at: new Date(r.created_at).toISOString() }));
}

/** The member row for a volunteer's app id at the current church. */
const memberRow = async (pid) => (await sq('select id, app_role from members where church_id = $1 and legacy_id = $2', [churchUuid(), pid]))[0] || null;
const familyUuid = async (fid) => (await sq('select id from families where church_id = $1 and legacy_id = $2', [churchUuid(), fid]))[0]?.id || null;

/**
 * Approves a request. A volunteer is linked to the person chosen (or added as someone new); a parent is linked
 * to a new family, which they fill in themselves.
 */
export async function approveJoin(userId, { personId = '', by = '' } = {}) {
  const C = churchUuid();
  const [req] = await sq(
    `select m.user_id, m.requested_as, p.name, p.first_name, p.last_name, p.email, p.phone from memberships m left join profiles p on p.user_id = m.user_id
     where m.user_id = $1 and m.church_id = $2 and m.status = 'pending'`, [userId, C]);
  if (!req) throw err(404, 'That request was already handled.');
  const name = req.name || (req.email || 'New person').split('@')[0];
  if (req.requested_as === 'parent') {
    const fid = randomBytes(6).toString('hex');
    await write(famPath(fid), { id: fid, parent: name, phone: req.phone || '', adults: [], kids: [], createdAt: new Date().toISOString(), madeBy: by });
    await sq(`update memberships set status = 'active', role = 'member', family_id = $3 where user_id = $1 and church_id = $2`, [userId, C, await familyUuid(fid)]);
    return;
  }
  const { people } = await load();
  let pid = personId;
  // Someone already on the church's list with the same mobile number (and not signed in yet) is the same person.
  if (!pid && req.phone) {
    const [linked] = await sq(`select coalesce(array_agg(mb.legacy_id), '{}') as ids from memberships m join members mb on mb.id = m.member_id where m.church_id = $1`, [C]);
    pid = people.find((p) => p.phone === req.phone && !linked.ids.includes(p.id))?.id || '';
  }
  if (pid) {
    if (!(await memberRow(pid))) throw err(404, 'That volunteer isn’t on the list any more.');
  } else {
    await updateJson('people.json', (list) => {
      pid = nextPersonId(list);
      list.push({ id: pid, name, ...(req.first_name ? { first: req.first_name, last: req.last_name || '' } : {}), number: String(100000 + Math.floor(Math.random() * 900000)), roles: {}, ...(req.phone ? { phone: req.phone } : {}) });
    });
  }
  await linkMember(userId, C, pid, req.email);
}

/** Links a signed-in person to a volunteer record: their membership, the member's sign-in, and the role it has. */
async function linkMember(userId, C, pid, email) {
  const [m] = await sq('select id, app_role from members where church_id = $1 and legacy_id = $2', [C, pid]);
  if (!m) throw err(404, 'That person isn’t on the list any more.');
  // Whoever had this record before loses it.
  await sq(`update memberships set member_id = null where member_id = $1 and user_id <> $2`, [m.id, userId]);
  await sq(`delete from memberships where church_id = $1 and member_id is null and family_id is null and status = 'active'`, [C]);
  await sq(`update members set user_id = null, email = null where user_id = $1 and church_id = $2 and id <> $3`, [userId, C, m.id]);
  await sq(`update members set user_id = $2, email = coalesce($3, email) where id = $1`, [m.id, userId, email || null]);
  await sq(
    `insert into memberships (user_id, church_id, member_id, role, status, requested_as) values ($1, $2, $3, $4, 'active', 'volunteer')
     on conflict (user_id) do update set member_id = excluded.member_id, role = excluded.role, status = 'active', church_id = excluded.church_id`,
    [userId, C, m.id, m.app_role],
  );
}

export const declineJoin = (userId) => sq(`update memberships set status = 'declined' where user_id = $1 and church_id = $2 and status = 'pending'`, [userId, churchUuid()]);

/**
 * Opens a church for a signed-in profile: hands back that church's sign-in for the volunteer record and/or the
 * family the profile is linked to, and where to go first (admins and supervisors to the leader dashboard,
 * parents who don't serve to check-in, Kids or Band only people to those, everyone else to their schedule).
 */
export async function enterOrg(account, orgId) {
  const org = await findOrg(orgId);
  if (!org) throw err(404, 'That church isn’t on ChurchOps any more.');
  const [m] = await sq('select * from memberships where user_id = $1 and church_id = $2', [account.id, org.uuid]);
  if (org.status === 'paused') throw err(403, `${org.name} isn’t available on ChurchOps right now.`);
  if (m?.status !== 'active') throw err(403, m?.status === 'pending' ? 'Your request is waiting for a leader to approve it.' : 'Ask to join this church first.');
  return forOrg(org, async () => {
    const out = { org: orgCard(org), kind: '', token: '', parentToken: '', dest: '/' };
    if (m.family_id) {
      const [f] = await sq('select legacy_id from families where id = $1', [m.family_id]);
      const fam = f && (await read(famPath(f.legacy_id)));
      if (fam?.id) out.parentToken = makeToken('fam-' + fam.id, fam.salt);
    }
    if (m.member_id) {
      const [row] = await sq('select legacy_id from members where id = $1', [m.member_id]);
      const { people } = await load();
      const me = row && people.find((p) => p.id === row.legacy_id);
      if (me) {
        const pin = await read(`pins/${me.id}.json`);
        out.token = makeToken(me.id, pin.salt);
        const serves = Object.keys(me.roles || {}).length > 0;
        if (me.access) out.dest = '/leader';
        else if (out.parentToken && !serves && !me.kids && !me.band) out.dest = '/parent';
        else if (me.kids && !serves) out.dest = '/kids';
        else if (me.band && !serves) out.dest = '/band';
      }
    }
    if (!out.token && !out.parentToken) throw err(410, 'Your link to this church was removed. Ask a leader there.');
    out.kind = out.token ? 'member' : 'parent';
    if (!out.token) out.dest = '/parent';
    return out;
  });
}

// ----- Leaders adding someone's email -----

/**
 * Adds, changes or removes the email someone signs in with, from their record at the current church:
 * a volunteer (kind 'person', id like p12) or a family's parent (kind 'family'). Signing in with that email then
 * opens their record directly. An empty email removes it and signs them out.
 */
export async function setRecordEmail({ kind, id, email, name = '' }) {
  const C = churchUuid();
  const family = kind === 'family';
  const target = family ? await familyUuid(id) : (await memberRow(id))?.id;
  if (!target) throw err(404, family ? 'That family isn’t here any more.' : 'That person isn’t on the list any more.');
  const col = family ? 'family_id' : 'member_id';
  const userId = email ? await userForEmail(email) : null;
  if (userId) {
    const [other] = await sq(`select c.name from memberships m join churches c on c.id = m.church_id where m.user_id = $1 and m.church_id <> $2 and m.status = 'active'`, [userId, C]);
    if (other) throw err(409, `That email already belongs to someone at ${other.name}. Each person belongs to one church.`);
  }
  // Unlink whoever has this record now, and sign them out of it.
  await sq(`update memberships set ${col} = null where ${col} = $1 and ($2::uuid is null or user_id <> $2)`, [target, userId]);
  await sq(`delete from memberships where church_id = $1 and member_id is null and family_id is null and status = 'active'`, [C]);
  if (family) await sq(`update families set session_salt = md5(random()::text || clock_timestamp()::text) where id = $1`, [target]);
  else await sq(`update members set user_id = null, email = null, session_salt = md5(random()::text || clock_timestamp()::text) where id = $1 and ($2::uuid is null or user_id is distinct from $2)`, [target, userId]);
  if (!userId) return;
  // Their profile takes the name on their record, so they aren't asked for it.
  const [f1, ...rest] = String(name || '').trim().split(/\s+/);
  await sq(`insert into profiles (user_id, email, name, first_name, last_name) values ($1, $2, $3, $4, $5)
    on conflict (user_id) do update set name = case when profiles.name = '' then excluded.name else profiles.name end,
      first_name = case when profiles.name = '' then excluded.first_name else profiles.first_name end,
      last_name = case when profiles.name = '' then excluded.last_name else profiles.last_name end`, [userId, email, name, f1 || '', rest.join(' ')]);
  if (family) {
    await sq(
      `insert into memberships (user_id, church_id, family_id, role, status, requested_as) values ($1, $2, $3, 'member', 'active', 'parent')
       on conflict (user_id) do update set family_id = excluded.family_id, status = 'active', church_id = excluded.church_id`,
      [userId, C, target]);
  } else {
    await linkMember(userId, C, id, email);
  }
}

/** The sign-in email on each record at the current church, for leaders: { people: {id: email}, families: {id: email} }. */
export async function recordEmails() {
  const rows = await sq(
    `select u.email, mb.legacy_id as pid, f.legacy_id as fid from memberships m join auth.users u on u.id = m.user_id
     left join members mb on mb.id = m.member_id left join families f on f.id = m.family_id
     where m.church_id = $1 and m.status = 'active'`,
    [churchUuid()],
  );
  const out = { people: {}, families: {} };
  for (const r of rows) { if (r.pid) out.people[r.pid] = r.email; if (r.fid) out.families[r.fid] = r.email; }
  return out;
}

/**
 * The church owner's own sign-in: the email in OWNER_ADMIN_EMAIL (a Vercel setting) is made an admin at the first
 * church the first time it signs in, with a record of its own, unless it already belongs somewhere.
 */
export async function ensureOwnerAdmin(account) {
  const want = String(process.env.OWNER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (!want || account.email.toLowerCase() !== want) return;
  const [m] = await sq(`select 1 from memberships where user_id = $1 and status = 'active'`, [account.id]);
  if (m) return;
  const org = await findOrg(FIRST_ORG.id);
  if (!org) return;
  await forOrg(org, async () => {
    await load();
    let pid = '';
    await updateJson('people.json', (list) => {
      pid = nextPersonId(list);
      list.push({ id: pid, name: account.name || 'ChurchOps admin', number: String(100000 + Math.floor(Math.random() * 900000)), roles: {}, access: 'admin' });
    });
    await linkMember(account.id, org.uuid, pid, account.email);
  });
}

/** Starts a family for a signed-in member who has none yet, so they can check their children in. */
export async function startFamily(account) {
  const [m] = await sq(`select m.church_id, m.family_id, c.legacy_id as org from memberships m join churches c on c.id = m.church_id where m.user_id = $1 and m.status = 'active'`, [account.id]);
  if (!m) throw err(403, 'Join a church first.');
  if (m.family_id) return m.org;
  const org = await findOrg(m.org);
  await forOrg(org, async () => {
    const fid = randomBytes(6).toString('hex');
    await write(famPath(fid), { id: fid, parent: account.name || account.email.split('@')[0], phone: account.phone || '', adults: [], kids: [], createdAt: new Date().toISOString(), madeBy: 'Started online' });
    await sq(`update memberships set family_id = $2 where user_id = $1`, [account.id, await familyUuid(fid)]);
  });
  return m.org;
}
