import { personName } from './names.js';
// Households: a member's family, adding children, asking another adult to join (they must accept),
// direct linking by an admin, and merging two profiles of the same person.
import { randomBytes } from 'node:crypto';
import { sq, tx } from './sb.js';
import { read, write, updateJson, currentOrg } from './store.js';

const church = () => currentOrg().uuid;
const err = (status, message) => Object.assign(new Error(message), { status });
const famPath = (id) => `kids/families/${id}.json`;
const newId = () => randomBytes(6).toString('hex');
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const fullName = (m) => `${m.first_name} ${m.last_name || ''}`.trim();
const RELATIONS = ['spouse', 'parent', 'grandparent', 'guardian', 'other'];
const relation = (v) => (RELATIONS.includes(v) ? v : 'spouse');
const MAX_KIDS = 12;

const member = async (pid) => (await sq('select * from members where church_id = $1 and legacy_id = $2', [church(), String(pid || '')]))[0] || null;
const need = async (pid) => (await member(pid)) || (() => { throw err(404, 'That person isn’t at this church.'); })();

/** The family a member belongs to: the one on their sign-in, or one where they're listed as an adult. */
async function householdOf(memberUuid) {
  const [row] = await sq(`select f.id, f.legacy_id, f.name from families f where f.church_id = $1 and f.legacy_id is not null and (
      f.id in (select family_id from memberships where church_id = $1 and member_id = $2 and family_id is not null)
      or f.id in (select family_id from guardians where church_id = $1 and member_id = $2))
    order by f.created_at limit 1`, [church(), memberUuid]);
  return row || null;
}

/** Their family, started now if they don't have one yet. */
async function ensureFamily(m) {
  const have = await householdOf(m.id);
  if (have) return have;
  const fid = newId();
  await write(famPath(fid), { id: fid, parent: fullName(m), phone: m.phone || '', adults: [], kids: [], createdAt: new Date().toISOString(), madeBy: 'Started from profile' });
  const [f] = await sq('select id, legacy_id, name from families where church_id = $1 and legacy_id = $2', [church(), fid]);
  await sq(`update guardians set member_id = $3 where church_id = $1 and family_id = $2 and relationship = 'parent'`, [church(), f.id, m.id]);
  await sq('update memberships set family_id = $3 where church_id = $1 and member_id = $2', [church(), m.id, f.id]);
  return f;
}

const expire = () => sq(`update family_link_requests set status = 'expired' where church_id = $1 and status = 'pending' and expires_at < now()`, [church()]);

/** What a member sees under My Family: the adults and children in their household, and requests waiting either way. */
export async function myFamily(pid) {
  const m = await member(pid);
  if (!m) return null;
  await expire();
  const fam = await householdOf(m.id);
  const [adults, kids, incoming, outgoing] = await Promise.all([
    fam ? sq(`select g.id, g.name, g.relationship, g.member_id, mm.legacy_id as pid from guardians g left join members mm on mm.id = g.member_id where g.family_id = $1 order by (g.relationship = 'parent') desc, g.created_at`, [fam.id]) : [],
    fam ? sq('select legacy_id, id, first_name, last_name, birthdate from children where family_id = $1 order by birthdate nulls last, first_name', [fam.id]) : [],
    sq(`select r.id, r.relationship, r.created_at, q.first_name, q.last_name from family_link_requests r join members q on q.id = r.requester_id
        where r.church_id = $1 and r.status = 'pending' and (r.target_id = $2 or (r.target_id is null and $3::text <> '' and lower(r.invite_email) = lower($3)))
        order by r.created_at`, [church(), m.id, m.email || '']),
    fam ? sq(`select r.id, r.relationship, r.invite_email, t.first_name, t.last_name from family_link_requests r left join members t on t.id = r.target_id
        where r.church_id = $1 and r.family_id = $2 and r.status = 'pending' order by r.created_at`, [church(), fam.id]) : [],
  ]);
  return {
    name: fam?.name || '',
    adults: adults.map((a) => ({ id: a.id, name: a.name, relation: a.relationship === 'other' ? '' : a.relationship, me: a.member_id === m.id, linked: !!a.member_id })),
    kids: kids.map((k) => ({ id: k.legacy_id || k.id, name: `${k.first_name} ${k.last_name || ''}`.trim(), birth: k.birthdate ? new Date(k.birthdate).toISOString().slice(0, 10) : '' })),
    incoming: incoming.map((r) => ({ id: r.id, from: fullName(r), relation: r.relationship })),
    outgoing: outgoing.map((r) => ({ id: r.id, to: r.first_name ? fullName(r) : r.invite_email, relation: r.relationship })),
  };
}

/** A parent adds their own child. The child belongs to the parent's household straight away. */
export async function addChild(pid, body) {
  const m = await need(pid);
  const who = personName(body);
  const { name, first, last } = who;
  const birth = /^\d{4}-\d{2}-\d{2}$/.test(body.birth || '') && body.birth <= new Date().toISOString().slice(0, 10) ? body.birth : '';
  if (who.error) throw err(400, 'Enter the child’s first and last name.');
  const fam = await ensureFamily(m);
  await updateJson(famPath(fam.legacy_id), (f) => {
    f.kids = f.kids || [];
    if (f.kids.length >= MAX_KIDS) throw err(400, `A family can have up to ${MAX_KIDS} children.`);
    if (f.kids.some((k) => k.name.toLowerCase() === name.toLowerCase())) throw err(409, `${name} is already in your family.`);
    f.kids.push({ id: newId(), name, first, last, birth, allergies: text(body.allergies, 200), medical: '', diapers: 'no', bottle: '', food: '', notes: '' });
  });
}

/** Finding another adult to link. Only a name comes back: no email, phone, address or children. */
export async function searchMembers(pid, q) {
  const m = await need(pid);
  const term = text(q, 60);
  if (term.length < 3) return [];
  const fam = await householdOf(m.id);
  const rows = await sq(`select legacy_id, first_name, last_name from members
    where church_id = $1 and legacy_id is not null and id <> $2 and (first_name || ' ' || last_name) ilike '%' || $3 || '%'
      and id not in (select member_id from guardians where family_id = $4 and member_id is not null)
    order by first_name, last_name limit 10`, [church(), m.id, term.replace(/[%_\\]/g, ''), fam?.id || null]);
  return rows.map((r) => ({ id: r.legacy_id, name: fullName(r) }));
}

async function tell(target, aboutUuid, body, subject) {
  const [n] = await sq(`insert into notifications (church_id, recipient_id, about_id, kind, body) values ($1, $2, $3, 'family_request', $4) returning id`, [church(), target.id, aboutUuid, body]);
  if (await sendMail(target.email, subject, `${body}\n\nOpen ${currentOrg().name || 'ChurchOps'} and look under Profile → My Family to answer.`)) await sq('update notifications set emailed_at = now() where id = $1', [n.id]);
}
async function sendMail(to, subject, body) {
  if (!to || !process.env.SMTP_PASS || process.env.AUTH_TEST === '1') return false;
  try {
    const { createTransport } = await import('nodemailer');
    const port = Number(process.env.SMTP_PORT || 465);
    const mail = createTransport({ host: process.env.SMTP_HOST || 'smtp.hostinger.com', port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
    await mail.sendMail({ from: process.env.SMTP_FROM || `ChurchOps <${process.env.SMTP_USER}>`, to, subject, text: body });
    return true;
  } catch (e) { console.warn('family email not sent', e.code || '', e.message); return false; }
}

/** Ask another member to join your family. Nothing changes until they accept. */
export async function requestLink(pid, targetPid, rel) {
  const m = await need(pid);
  const target = await need(targetPid);
  if (target.id === m.id) throw err(400, 'That’s you.');
  const fam = await ensureFamily(m);
  if ((await householdOf(target.id))?.id === fam.id) throw err(409, `${fullName(target)} is already in your family.`);
  await expire();
  const [dupe] = await sq(`select 1 from family_link_requests where family_id = $1 and target_id = $2 and status = 'pending'`, [fam.id, target.id]);
  if (dupe) throw err(409, 'You’ve already asked them. They haven’t answered yet.');
  await sq(`insert into family_link_requests (church_id, family_id, requester_id, target_id, relationship) values ($1, $2, $3, $4, $5)`, [church(), fam.id, m.id, target.id, relation(rel)]);
  await tell(target, m.id, `${fullName(m)} asked to add you to their family.`, 'A family request is waiting for you');
}

/** Invite someone by email. If they're already here it becomes an ordinary request; the sender isn't told which. */
export async function inviteLink(pid, email, rel, origin) {
  const m = await need(pid);
  const to = text(email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) throw err(400, 'That email doesn’t look right.');
  if (to === (m.email || '').toLowerCase()) throw err(400, 'That’s your own email.');
  const [known] = await sq('select legacy_id from members where church_id = $1 and lower(email) = $2 and legacy_id is not null', [church(), to]);
  if (known) { try { await requestLink(pid, known.legacy_id, rel); } catch (e) { if (e.status !== 409) throw e; } return; }
  const fam = await ensureFamily(m);
  const [dupe] = await sq(`select 1 from family_link_requests where family_id = $1 and lower(invite_email) = $2 and status = 'pending'`, [fam.id, to]);
  if (dupe) return;
  await sq(`insert into family_link_requests (church_id, family_id, requester_id, invite_email, relationship) values ($1, $2, $3, $4, $5)`, [church(), fam.id, m.id, to, relation(rel)]);
  await sendMail(to, `${fullName(m)} invited you to their family`, `${fullName(m)} invited you to join their family at ${currentOrg().name || 'church'}.\n\nSign up with this email address at ${origin || 'the church app'} and you’ll see the invitation under Profile → My Family. It stays open for 14 days.`);
}

const tidyKey = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/**
 * After two families become one, the same person can be listed twice: once typed in as a pickup adult, once as
 * their own profile. Each adult and each child ends up listed once, and the profile link is kept.
 */
async function tidyFamily(c, fid) {
  const group = (rows, key) => { const g = new Map(); for (const r of rows) { const k = key(r); if (k) g.set(k, [...(g.get(k) || []), r]); } return [...g.values()].filter((x) => x.length > 1); };
  const adults = await c.q('select id, name, phone, relationship, member_id from guardians where family_id = $1 order by created_at, id', [fid]);
  for (const g of group(adults, (a) => tidyKey(a.name))) {
    if (new Set(g.filter((a) => a.member_id).map((a) => a.member_id)).size > 1) continue; // two real people with one name
    const keep = g.find((a) => a.member_id) || g[0];
    const rel = g.some((a) => a.relationship === 'parent') ? 'parent' : (g.find((a) => a.relationship !== 'other')?.relationship || 'other');
    await c.q('update guardians set relationship = $2, phone = coalesce(nullif(phone, \'\'), $3) where id = $1', [keep.id, rel, g.find((a) => a.phone)?.phone || null]);
    for (const a of g) if (a.id !== keep.id) { await c.q('select repoint_rows($1::regclass, $2, $3)', ['guardians', keep.id, a.id]); await c.q('delete from guardians where id = $1', [a.id]); }
  }
  const kids = await c.q('select id, first_name, last_name, birthdate from children where family_id = $1 order by created_at, id', [fid]);
  const day = (k) => (k.birthdate ? new Date(k.birthdate).toISOString().slice(0, 10) : '');
  for (const g of group(kids, (k) => tidyKey(`${k.first_name} ${k.last_name || ''}`))) {
    if (new Set(g.map(day).filter(Boolean)).size > 1) continue; // same name, different birthdays: two children
    const keep = g[0];
    const born = g.find((k) => k.birthdate)?.birthdate || null;
    if (born && !keep.birthdate) await c.q('update children set birthdate = $2 where id = $1', [keep.id, born]);
    for (const k of g.slice(1)) { await c.q('select repoint_rows($1::regclass, $2, $3)', ['children', keep.id, k.id]); await c.q('delete from children where id = $1', [k.id]); }
  }
}

/** Puts a member into a family as one of its adults. If they had a family of their own, its children and adults come too. */
async function joinFamily(c, familyUuid, target, rel) {
  const C = church();
  const [mine] = await c.q(`select f.id from families f where f.church_id = $1 and f.id <> $2 and (
      f.id in (select family_id from memberships where church_id = $1 and member_id = $3 and family_id is not null)
      or f.id in (select family_id from guardians where church_id = $1 and member_id = $3)) limit 1`, [C, familyUuid, target.id]);
  if (mine) {
    // Their old family's "parent" row becomes an ordinary adult of the family that's kept, then everything moves across.
    await c.q(`update guardians set relationship = 'other', legacy_id = coalesce(legacy_id, $2) where family_id = $1 and relationship = 'parent' and member_id is distinct from $3`, [mine.id, newId(), target.id]);
    await c.q(`delete from guardians where family_id = $1 and (member_id = $2 or (relationship = 'parent' and member_id is null and name = $3))`, [mine.id, target.id, fullName(target)]);
    await c.q('select repoint_rows($1::regclass, $2, $3)', ['families', familyUuid, mine.id]);
    await c.q('delete from families where id = $1', [mine.id]);
  }
  const [have] = await c.q('select id from guardians where family_id = $1 and member_id = $2', [familyUuid, target.id]);
  if (!have) await c.q(`insert into guardians (church_id, family_id, legacy_id, member_id, name, phone, relationship) values ($1, $2, $3, $4, $5, $6, $7)`, [C, familyUuid, newId(), target.id, fullName(target), target.phone || null, rel]);
  await c.q('update memberships set family_id = $3 where church_id = $1 and member_id = $2', [C, target.id, familyUuid]);
  await tidyFamily(c, familyUuid);
}

/** Accept or decline a request sent to you. Only the person it was sent to can answer. */
export async function respondLink(pid, id, accept) {
  const m = await need(pid);
  await expire();
  const [r] = await sq(`select * from family_link_requests where church_id = $1 and id::text = $2 and status = 'pending'`, [church(), String(id || '')]);
  const forMe = r && (r.target_id === m.id || (!r.target_id && m.email && r.invite_email?.toLowerCase() === m.email.toLowerCase()));
  if (!forMe) throw err(404, 'That request is no longer open.');
  await tx(async (c) => {
    await c.q(`update family_link_requests set status = $2, responded_at = now(), target_id = $3 where id = $1`, [r.id, accept ? 'accepted' : 'declined', m.id]);
    if (accept) await joinFamily(c, r.family_id, m, r.relationship);
  });
  const [asker] = await sq('select * from members where id = $1', [r.requester_id]);
  if (asker && accept) await sq(`insert into notifications (church_id, recipient_id, about_id, kind, body) values ($1, $2, $3, 'family_request', $4)`, [church(), asker.id, m.id, `${fullName(m)} joined your family.`]);
}

/** Take back a request you sent. */
export async function cancelLink(pid, id) {
  const m = await need(pid);
  const fam = await householdOf(m.id);
  await sq(`update family_link_requests set status = 'cancelled', responded_at = now() where church_id = $1 and id::text = $2 and status = 'pending' and (requester_id = $3 or family_id = $4)`, [church(), String(id || ''), m.id, fam?.id || null]);
}

// ── For admins ─────────────────────────────────────────────────────────────────────────────────────

/** An admin links two adults without waiting for an answer. */
export async function adminLink(pid, toPid, rel) {
  const a = await need(toPid);
  const b = await need(pid);
  if (a.id === b.id) throw err(400, 'Pick two different people.');
  const fam = await ensureFamily(a);
  await tx((c) => joinFamily(c, fam.id, b, relation(rel)));
  await sq(`update family_link_requests set status = 'cancelled', responded_at = now() where church_id = $1 and status = 'pending' and family_id = $2 and target_id = $3`, [church(), fam.id, b.id]);
}

/** An admin takes an adult out of their family. Children stay with the family. */
export async function adminUnlink(pid) {
  const m = await need(pid);
  const fam = await householdOf(m.id);
  if (!fam) return;
  const others = await sq('select 1 from guardians where family_id = $1 and member_id is distinct from $2 and member_id is not null', [fam.id, m.id]);
  if (!others.length) throw err(400, 'They’re the only adult in this family.');
  await tx(async (c) => {
    const [g] = await c.q('select id, relationship from guardians where family_id = $1 and member_id = $2', [fam.id, m.id]);
    if (g?.relationship === 'parent') {
      // Someone else becomes the family's main contact.
      const [next] = await c.q(`select id, name, phone from guardians where family_id = $1 and member_id is not null and id <> $2 order by created_at limit 1`, [fam.id, g.id]);
      await c.q(`update guardians set relationship = 'parent' where id = $1`, [next.id]);
      await c.q('update families set name = $2, phone = coalesce($3, phone) where id = $1', [fam.id, next.name, next.phone]);
    }
    await c.q('delete from guardians where family_id = $1 and member_id = $2', [fam.id, m.id]);
    await c.q('update memberships set family_id = null where church_id = $1 and member_id = $2 and family_id = $3', [church(), m.id, fam.id]);
  });
}

/** An admin joins two households into one: every adult and child of the second moves into the first. */
export async function mergeFamilies(keepFid, goneFid) {
  const C = church();
  const find = async (id) => (await sq('select id, name from families where church_id = $1 and legacy_id = $2', [C, String(id || '')]))[0] || (() => { throw err(404, 'That family isn’t at this church.'); })();
  const keep = await find(keepFid);
  const gone = await find(goneFid);
  if (keep.id === gone.id) throw err(400, 'Pick two different families.');
  await tx(async (c) => {
    // The second family's main contact becomes an ordinary adult of the family that's kept.
    await c.q(`update guardians g set relationship = 'other', phone = coalesce(nullif(g.phone, ''), f.phone) from families f where f.id = g.family_id and g.family_id = $1 and g.relationship = 'parent'`, [gone.id]);
    await c.q('select repoint_rows($1::regclass, $2, $3)', ['families', keep.id, gone.id]);
    await c.q('delete from families where id = $1', [gone.id]);
    await tidyFamily(c, keep.id);
  });
}

const digits = (v) => String(v || '').replace(/\D/g, '').slice(-10);
const plain = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** Pairs of profiles that look like the same person: the same email, phone, or name. */
async function duplicates() {
  const rows = await sq('select id, legacy_id, first_name, last_name, email, phone, birthdate, created_at from members where church_id = $1 and legacy_id is not null order by created_at', [church()]);
  const seen = new Set();
  const out = [];
  const by = (why, key) => {
    const groups = new Map();
    for (const r of rows) { const k = key(r); if (k) groups.set(k, [...(groups.get(k) || []), r]); }
    for (const g of groups.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
      const id = `${g[i].legacy_id}|${g[j].legacy_id}`;
      if (seen.has(id) || out.length >= 50) continue;
      seen.add(id);
      out.push({ a: g[i].legacy_id, b: g[j].legacy_id, why });
    }
  };
  by('Same email', (r) => (r.email || '').toLowerCase());
  by('Same phone', (r) => (digits(r.phone).length === 10 ? digits(r.phone) : ''));
  by('Same name', (r) => (plain(fullName(r)).length >= 5 ? plain(fullName(r)) : ''));
  return out;
}

/** Every household, requests still waiting, likely duplicates and past merges. */
export async function familiesBoard() {
  await expire();
  const C = church();
  const [fams, adults, kids, pending, merges] = await Promise.all([
    sq('select id, legacy_id, name from families where church_id = $1 and legacy_id is not null order by name', [C]),
    sq(`select g.family_id, g.name, g.relationship, m.legacy_id as pid from guardians g left join members m on m.id = g.member_id where g.church_id = $1 order by (g.relationship = 'parent') desc, g.created_at`, [C]),
    sq('select family_id, first_name, last_name from children where church_id = $1 order by birthdate nulls last', [C]),
    sq(`select r.id, r.relationship, r.invite_email, r.created_at, q.first_name as qf, q.last_name as ql, t.first_name as tf, t.last_name as tl from family_link_requests r
        join members q on q.id = r.requester_id left join members t on t.id = r.target_id where r.church_id = $1 and r.status = 'pending' order by r.created_at`, [C]),
    sq(`select mm.created_at, mm.merged_by, k.first_name as kf, k.last_name as kl, mm.snapshot->'member'->>'first_name' as mf, mm.snapshot->'member'->>'last_name' as ml
        from member_merges mm join members k on k.id = mm.kept_member_id where mm.church_id = $1 order by mm.created_at desc limit 30`, [C]),
  ]);
  return {
    families: fams.map((f) => ({
      id: f.legacy_id, name: f.name,
      adults: adults.filter((a) => a.family_id === f.id).map((a) => ({ name: a.name, relation: a.relationship, personId: a.pid || '' })),
      kids: kids.filter((k) => k.family_id === f.id).map((k) => `${k.first_name} ${k.last_name || ''}`.trim()),
    })),
    pending: pending.map((r) => ({ id: r.id, from: `${r.qf} ${r.ql || ''}`.trim(), to: r.tf ? `${r.tf} ${r.tl || ''}`.trim() : r.invite_email, relation: r.relationship, at: new Date(r.created_at).toISOString() })),
    duplicates: await duplicates(),
    merges: merges.map((x) => ({ kept: `${x.kf} ${x.kl || ''}`.trim(), merged: `${x.mf || ''} ${x.ml || ''}`.trim(), by: x.merged_by, at: new Date(x.created_at).toISOString() })),
  };
}

/**
 * Merges two profiles of the same person into the one that's kept. One transaction: every record moves across,
 * blanks on the kept profile are filled in, and the other profile is hidden, never deleted. A snapshot is saved.
 */
export async function mergePeople(keepPid, mergePid, by) {
  const keep = await need(keepPid);
  const gone = await need(mergePid);
  if (keep.id === gone.id) throw err(400, 'Pick two different profiles.');
  const C = church();
  await tx(async (c) => {
    const counts = {};
    for (const t of ['team_members', 'attendance', 'donations', 'guardians', 'memberships', 'notifications']) {
      try { counts[t] = Number((await c.q(`select count(*)::int as n from ${t} where church_id = $1 and $2 in (${t === 'notifications' ? 'recipient_id' : 'member_id'})`, [C, gone.id]))[0].n); } catch { /* a table this church's version doesn't have */ }
    }
    // Two families become one before the profiles do.
    const famOf = async (id) => (await c.q(`select f.id from families f where f.church_id = $1 and (f.id in (select family_id from memberships where member_id = $2 and family_id is not null) or f.id in (select family_id from guardians where member_id = $2)) order by f.created_at limit 1`, [C, id]))[0]?.id;
    const [keepFam, goneFam] = [await famOf(keep.id), await famOf(gone.id)];
    if (goneFam && keepFam && goneFam !== keepFam) {
      await c.q(`update guardians set relationship = 'other', legacy_id = coalesce(legacy_id, $2) where family_id = $1 and relationship = 'parent' and member_id is distinct from $3`, [goneFam, newId(), gone.id]);
      await c.q(`delete from guardians where family_id = $1 and (member_id = $2 or (relationship = 'parent' and member_id is null))`, [goneFam, gone.id]);
      await c.q('select repoint_rows($1::regclass, $2, $3)', ['families', keepFam, goneFam]);
      await c.q('delete from families where id = $1', [goneFam]);
    }
    // Schedules hang off team membership, so the kept profile joins the merged one's teams before its dates move over.
    const cols = (await c.q(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'team_members' and is_generated = 'NEVER' and column_name not in ('id', 'member_id')`)).map((x) => `"${x.column_name}"`).join(', ');
    await c.q(`insert into team_members (member_id, ${cols}) select $1, ${cols} from team_members where member_id = $2 on conflict do nothing`, [keep.id, gone.id]);
    await c.q('select repoint_column($1::regclass, $2, $3, $4)', ['serving_schedules', 'member_id', keep.id, gone.id]);
    await c.q('select repoint_rows($1::regclass, $2, $3)', ['members', keep.id, gone.id]);
    // A person is listed once among a family's adults.
    await c.q(`delete from guardians g using guardians o where g.member_id = $1 and o.member_id = $1 and g.family_id = o.family_id and (g.created_at, g.id) > (o.created_at, o.id)`, [keep.id]);
    // Hide the merged profile first so its email and sign-in are free for the kept one.
    await c.q('update members set legacy_id = null, merged_into_id = $2, email = null, user_id = null where id = $1', [gone.id, keep.id]);
    await c.q(`update members set email = coalesce(email, $2), phone = coalesce(nullif(phone, ''), $3), user_id = coalesce(user_id, $4), birthdate = coalesce(birthdate, $5),
        family_id = coalesce(family_id, $6), stripe_customer_id = coalesce(stripe_customer_id, $7) where id = $1`,
    [keep.id, gone.email, gone.phone, gone.user_id, gone.birthdate || null, gone.family_id, gone.stripe_customer_id]);
    await c.q(`insert into member_merges (church_id, kept_member_id, merged_member_id, merged_by, snapshot) values ($1, $2, $3, $4, $5)`,
      [C, keep.id, gone.id, by || '', JSON.stringify({ member: { ...gone, legacy_id: gone.legacy_id }, kept: { legacy_id: keep.legacy_id, name: fullName(keep) }, counts })]);
  });
}

/** The family doc for a member, for places that still read the old shape. */
export const familyDocOf = async (pid) => { const m = await member(pid); const f = m && (await householdOf(m.id)); return f ? read(famPath(f.legacy_id)) : null; };
