// Checks the Supabase schema on an in-memory Postgres (PGlite) with a stand-in for Supabase's auth schema:
// every church's data is fenced off, pickup codes are fresh and unique while live, and old codes expire.
// Run: node supabase/tests/schema.test.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import assert from 'node:assert/strict';

const dir = new URL('../migrations/', import.meta.url);
const db = new PGlite({ extensions: { pgcrypto } });

// What Supabase provides: auth.users, auth.uid() from the signed-in user's token, and the authenticated role.
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated;
  grant usage on schema auth to authenticated;
  grant usage on schema public to authenticated;
`);
for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
await db.exec(`grant select, insert, update, delete on all tables in schema public to authenticated;
  grant execute on all functions in schema public to authenticated;`);

const one = async (sql, p) => (await db.query(sql, p)).rows[0];
const as = async (userId, fn) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
};
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

// Two churches, each with an admin, a volunteer and a parent with a child.
const church = async (name) => {
  const c = await one(`insert into churches (name, status) values ($1, 'active') returning id`, [name]);
  const users = {};
  for (const role of ['admin', 'volunteer', 'member']) {
    const u = await one(`insert into auth.users (email) values ($1) returning id`, [`${role}@${name.replace(/\s/g, '')}.test`]);
    const m = await one(`insert into members (church_id, first_name, user_id, email) values ($1, $2, $3, $4) returning id`, [c.id, role, u.id, `${role}@x.test`]);
    await db.query(`insert into memberships (user_id, church_id, member_id, role, status) values ($1, $2, $3, $4, 'active')`, [u.id, c.id, m.id, role]);
    users[role] = { user: u.id, member: m.id };
  }
  const fam = await one(`insert into families (church_id, name) values ($1, 'Family') returning id`, [c.id]);
  await db.query(`update members set family_id = $1 where id = $2`, [fam.id, users.member.member]);
  const kid = await one(`insert into children (church_id, family_id, first_name, allergies) values ($1, $2, 'Kid', 'peanuts') returning id`, [c.id, fam.id]);
  const ev = await one(`insert into events (church_id, starts_at, ends_at) values ($1, now() - interval '1 hour', now() + interval '1 hour') returning id`, [c.id]);
  const team = await one(`insert into teams (church_id, name) values ($1, 'Worship') returning id`, [c.id]);
  await db.query(`insert into team_members (church_id, team_id, member_id) values ($1, $2, $3)`, [c.id, team.id, users.volunteer.member]);
  await db.query(`insert into donations (church_id, member_id, amount_cents, payment_method_type, status) values ($1, $2, 5000, 'card', 'succeeded')`, [c.id, users.member.member]);
  await db.query(`insert into songs (church_id, team_id, title) values ($1, $2, 'Song')`, [c.id, team.id]);
  await db.query(`insert into training_guides (church_id, team_id, title) values ($1, $2, 'How to run FOH')`, [c.id, team.id]);
  await db.query(`insert into member_availability (church_id, member_id, day, available) values ($1, $2, current_date + 7, false)`, [c.id, users.volunteer.member]);
  await db.query(`insert into availability_answers (church_id, member_id, event_id, team_id, position, answer) values ($1, $2, $3, $4, 'FOH', 'yes')`, [c.id, users.volunteer.member, ev.id, team.id]);
  await db.query(`insert into kids_messages (church_id, family_id, sender, body) values ($1, $2, 'staff', 'Hi')`, [c.id, fam.id]);
  const room = await one(`insert into kids_rooms (church_id, name, capacity) values ($1, 'Nursery', 12) returning id`, [c.id]);
  await db.query(`insert into kids_materials (church_id, room_id, title) values ($1, $2, 'Lesson')`, [c.id, room.id]);
  await db.query(`insert into church_settings (church_id) values ($1)`, [c.id]);
  await db.query(`insert into kids_label_settings (church_id) values ($1)`, [c.id]);
  return { id: c.id, users, fam: fam.id, kid: kid.id, ev: ev.id, team: team.id, room: room.id };
};
const A = await church('Church A');
const B = await church('Church B');

await test('a church admin sees only their own church', async () => {
  const rows = await as(A.users.admin.user, () => db.query(`select id from churches`));
  assert.deepEqual(rows.rows.map((r) => r.id), [A.id]);
});

await test('no table leaks another church\'s rows', async () => {
  const { rows } = await db.query(`select table_name from information_schema.columns where table_schema = 'public' and column_name = 'church_id'`);
  assert.ok(rows.length >= 25, 'expected every church table');
  for (const { table_name: t } of rows) {
    const r = await as(A.users.admin.user, () => db.query(`select count(*)::int n from ${t} where church_id = $1`, [B.id]));
    assert.equal(r.rows[0].n, 0, t);
  }
});

await test('an admin can\'t write into another church', async () => {
  await assert.rejects(as(A.users.admin.user, () => db.query(`insert into teams (church_id, name) values ($1, 'Sneaky')`, [B.id])));
  const r = await as(A.users.admin.user, () => db.query(`update members set first_name = 'x' where church_id = $1`, [B.id]));
  assert.equal(r.affectedRows, 0);
});

await test('a parent sees their own child but not the church\'s other families', async () => {
  const other = await one(`insert into families (church_id, name) values ($1, 'Other') returning id`, [A.id]);
  await db.query(`insert into children (church_id, family_id, first_name) values ($1, $2, 'Other kid')`, [A.id, other.id]);
  const r = await as(A.users.member.user, () => db.query(`select first_name from children`));
  assert.deepEqual(r.rows.map((x) => x.first_name), ['Kid']);
});

await test('members see only their own gifts; admins see the church\'s', async () => {
  const mine = await as(A.users.volunteer.user, () => db.query(`select * from donations`));
  assert.equal(mine.rows.length, 0);
  const admin = await as(A.users.admin.user, () => db.query(`select * from donations`));
  assert.equal(admin.rows.length, 1);
  await assert.rejects(as(A.users.member.user, () => db.query(`insert into donations (church_id, amount_cents, payment_method_type) values ($1, 1, 'card')`, [A.id])));
});

await test('only team members can be scheduled for a team', async () => {
  await db.query(`insert into serving_schedules (church_id, team_id, event_id, member_id, position) values ($1, $2, $3, $4, 'FOH')`, [A.id, A.team, A.ev, A.users.volunteer.member]);
  await assert.rejects(db.query(`insert into serving_schedules (church_id, team_id, event_id, member_id, position) values ($1, $2, $3, $4, 'Keys')`, [A.id, A.team, A.ev, A.users.admin.member]));
});

await test('one church per person', async () => {
  await assert.rejects(db.query(`insert into memberships (user_id, church_id, role) values ($1, $2, 'member')`, [A.users.admin.user, B.id]));
});

await test('pickup codes: 4 characters, no look-alikes, new every check-in', async () => {
  const codes = new Set();
  for (let i = 0; i < 300; i++) {
    const { c } = await one(`select new_pickup_code() c`);
    assert.match(c, /^[2-9A-HJKMNP-Z]{4}$/);
    assert.doesNotMatch(c, /[01OIL]/);
    codes.add(c);
  }
  assert.ok(codes.size > 290, 'codes repeat too often');
  const first = await as(A.users.volunteer.user, () => one(`select * from check_in_child($1, $2, null, 'Desk')`, [A.kid, A.ev]));
  assert.equal(first.status, 'active');
  await assert.rejects(as(A.users.volunteer.user, () => db.query(`select check_in_child($1, $2, null, 'Desk')`, [A.kid, A.ev])), /already checked in/);
  await db.query(`update checkins set status = 'picked_up', checked_out_at = now() where id = $1`, [first.id]);
  const again = await as(A.users.volunteer.user, () => one(`select * from check_in_child($1, $2, null, 'Desk')`, [A.kid, A.ev]));
  assert.notEqual(again.id, first.id);
});

await test('a live code can\'t be used twice in a church, but can in another church', async () => {
  const kid2 = await one(`insert into children (church_id, family_id, first_name) values ($1, $2, 'Kid 2') returning id`, [A.id, A.fam]);
  const live = await one(`select pickup_code from checkins where church_id = $1 and status = 'active'`, [A.id]);
  await assert.rejects(db.query(`insert into checkins (church_id, child_id, event_id, pickup_code) values ($1, $2, $3, $4)`, [A.id, kid2.id, A.ev, live.pickup_code]));
  await db.query(`insert into checkins (church_id, child_id, event_id, pickup_code) values ($1, $2, $3, $4)`, [B.id, B.kid, B.ev, live.pickup_code]);
});

await test('old check-ins expire after the service, and their codes stop being live', async () => {
  const past = await one(`insert into events (church_id, starts_at, ends_at) values ($1, now() - interval '3 days', now() - interval '3 days' + interval '2 hours') returning id`, [A.id]);
  const kid3 = await one(`insert into children (church_id, family_id, first_name) values ($1, $2, 'Kid 3') returning id`, [A.id, A.fam]);
  await db.query(`insert into checkins (church_id, child_id, event_id, pickup_code) values ($1, $2, $3, 'ZZZZ')`, [A.id, kid3.id, past.id]);
  const { n } = await one(`select expire_checkins() n`);
  assert.equal(n, 1);
  assert.equal((await one(`select status from checkins where pickup_code = 'ZZZZ'`)).status, 'expired');
  // Its code is free again for a new check-in, so the old one can never match an active check-in.
  await db.query(`insert into checkins (church_id, child_id, event_id, pickup_code) values ($1, $2, $3, 'ZZZZ')`, [A.id, kid3.id, A.ev]);
});

await test('an invited member who signs in is linked to their existing record', async () => {
  const m = await one(`insert into members (church_id, first_name, email) values ($1, 'Invited', 'new@person.test') returning id`, [A.id]);
  await db.query(`insert into invites (church_id, member_id, email, role) values ($1, $2, 'New@Person.test', 'volunteer')`, [A.id, m.id]);
  const u = await one(`insert into auth.users (email) values ('new@person.test') returning id`);
  const linked = await one(`select user_id from members where id = $1`, [m.id]);
  assert.equal(linked.user_id, u.id);
  const ms = await one(`select role, status from memberships where user_id = $1`, [u.id]);
  assert.deepEqual(ms, { role: 'volunteer', status: 'active' });
  assert.equal((await one(`select count(*)::int n from members where church_id = $1 and lower(email) = 'new@person.test'`, [A.id])).n, 1);
});

await test('every church table has Row-Level Security on', async () => {
  const { rows } = await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
  assert.deepEqual(rows, []);
});

await test('availability is private to the person, but leaders can read it', async () => {
  const own = await as(A.users.volunteer.user, () => db.query(`select * from member_availability`));
  assert.equal(own.rows.length, 1);
  const parent = await as(A.users.member.user, () => db.query(`select * from member_availability`));
  assert.equal(parent.rows.length, 0);
  const admin = await as(A.users.admin.user, () => db.query(`select * from availability_answers`));
  assert.equal(admin.rows.length, 1);
  await assert.rejects(as(A.users.member.user, () => db.query(`insert into member_availability (church_id, member_id, day, available) values ($1, $2, current_date, false)`, [A.id, A.users.volunteer.member])));
});

await test('parents read and write only their own family chat, and only as the parent', async () => {
  const seen = await as(A.users.member.user, () => db.query(`select body from kids_messages`));
  assert.deepEqual(seen.rows.map((r) => r.body), ['Hi']);
  await as(A.users.member.user, () => db.query(`insert into kids_messages (church_id, family_id, sender, sent_by, body) values ($1, $2, 'parent', $3, 'Thanks')`, [A.id, A.fam, A.users.member.user]));
  await assert.rejects(as(A.users.member.user, () => db.query(`insert into kids_messages (church_id, family_id, sender, sent_by, body) values ($1, $2, 'staff', $3, 'Fake')`, [A.id, A.fam, A.users.member.user])));
  const other = await one(`select id from families where church_id = $1 and name = 'Other'`, [A.id]);
  await assert.rejects(as(A.users.member.user, () => db.query(`insert into kids_messages (church_id, family_id, sender, sent_by, body) values ($1, $2, 'parent', $3, 'Hi')`, [A.id, other.id, A.users.member.user])));
  const team = await as(A.users.volunteer.user, () => db.query(`select count(*)::int n from kids_messages`));
  assert.equal(team.rows[0].n, 2);
});

await test('only staff and the band leader edit songs', async () => {
  await assert.rejects(as(A.users.volunteer.user, () => db.query(`insert into songs (church_id, team_id, title) values ($1, $2, 'Nope')`, [A.id, A.team])));
  await db.query(`update team_members set team_role = 'leader' where member_id = $1`, [A.users.volunteer.member]);
  await as(A.users.volunteer.user, () => db.query(`insert into songs (church_id, team_id, title) values ($1, $2, 'Leader song')`, [A.id, A.team]));
  await db.query(`update team_members set team_role = 'member' where member_id = $1`, [A.users.volunteer.member]);
});

await test('kids slots are per room, and a person fills one slot per service', async () => {
  const kids = await one(`insert into teams (church_id, name) values ($1, 'Kids') returning id`, [A.id]);
  await db.query(`insert into team_members (church_id, team_id, member_id) values ($1, $2, $3), ($1, $2, $4)`, [A.id, kids.id, A.users.volunteer.member, A.users.admin.member]);
  const room2 = await one(`insert into kids_rooms (church_id, name) values ($1, 'Toddlers') returning id`, [A.id]);
  const slot = `insert into serving_schedules (church_id, team_id, event_id, member_id, position, room_id) values ($1, $2, $3, $4, 'Lead', $5)`;
  await db.query(slot, [A.id, kids.id, A.ev, A.users.volunteer.member, A.room]);
  await db.query(slot, [A.id, kids.id, A.ev, A.users.admin.member, room2.id]);
  await assert.rejects(db.query(slot, [A.id, kids.id, A.ev, A.users.admin.member, A.room]));
});

await test('cell leaders see their own cell; other members and other cells stay private', async () => {
  const cell = await one(`insert into cells (church_id, name) values ($1, 'North') returning id`, [A.id]);
  const other = await one(`insert into cells (church_id, name) values ($1, 'South') returning id`, [A.id]);
  await db.query(`insert into cell_members (church_id, cell_id, member_id, role) values ($1, $2, $3, 'leader'), ($1, $2, $4, 'member')`, [A.id, cell.id, A.users.volunteer.member, A.users.member.member]);
  await db.query(`insert into cell_members (church_id, cell_id, member_id) values ($1, $2, $3)`, [A.id, other.id, A.users.admin.member]);
  const leader = await as(A.users.volunteer.user, () => db.query(`select member_id from cell_members`));
  assert.equal(leader.rows.length, 2);
  const plain = await as(A.users.member.user, () => db.query(`select member_id from cell_members`));
  assert.deepEqual(plain.rows.map((r) => r.member_id), [A.users.member.member]);
  await as(A.users.volunteer.user, () => db.query(`insert into cell_reports (church_id, cell_id, week_of, guests, offering_cents) values ($1, $2, current_date, 2, 4500)`, [A.id, cell.id]));
  await assert.rejects(as(A.users.volunteer.user, () => db.query(`insert into cell_reports (church_id, cell_id, week_of) values ($1, $2, current_date)`, [A.id, other.id])));
  await db.query(`insert into milestones (church_id, member_id, kind, on_date) values ($1, $2, 'baptism', current_date)`, [A.id, A.users.member.member]);
  assert.equal((await as(A.users.volunteer.user, () => db.query(`select kind from milestones`))).rows.length, 1);
  assert.equal((await as(B.users.admin.user, () => db.query(`select kind from milestones`))).rows.length, 0);
});

await test('follow-up notes are hidden from the member; giving opens to Finance Admins only', async () => {
  await as(A.users.volunteer.user, () => db.query(`insert into follow_up_notes (church_id, member_id, author_id, method, note) values ($1, $2, $3, 'called', 'Left a voicemail')`, [A.id, A.users.member.member, A.users.volunteer.member]));
  assert.equal((await as(A.users.member.user, () => db.query(`select * from follow_up_notes`))).rows.length, 0);
  assert.equal((await as(A.users.volunteer.user, () => db.query(`select * from donations`))).rows.length, 0);
  await db.query(`insert into member_roles (church_id, member_id, role) values ($1, $2, 'finance_admin')`, [A.id, A.users.volunteer.member]);
  assert.equal((await as(A.users.volunteer.user, () => db.query(`select * from donations`))).rows.length, 1);
  await db.query(`insert into notifications (church_id, recipient_id, about_id, kind, body) values ($1, $2, $3, 'absent', 'x')`, [A.id, A.users.volunteer.member, A.users.member.member]);
  assert.equal((await as(A.users.member.user, () => db.query(`select * from notifications`))).rows.length, 0);
  assert.equal((await as(A.users.volunteer.user, () => db.query(`select * from notifications`))).rows.length, 1);
});

console.log(`\n${passed} passed`);
