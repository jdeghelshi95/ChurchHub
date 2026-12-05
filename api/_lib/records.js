// How each of the app's records maps onto the Supabase tables.
//
// The API code reads and saves whole records by name ('people.json', 'months.json', 'answers/p12.json',
// 'kids/families/<id>.json' ...), as it always has. Here each name is turned into the rows of its tables and
// back: reading builds the record from the tables, and saving works out which rows changed and writes only
// those. Every query names its church, so a church only ever touches its own rows.
//
// c is a transaction ({ q(text, params) → rows }); ch is the church ({ uuid, id, timezone }).
import { ROLES, MONDAY_ROLES, GROUP, TEAM_OF, SETUP_TIME } from '../../shared/roles.js';

const rolesFor = (date) => (new Date(date + 'T12:00:00Z').getUTCDay() === 1 ? MONDAY_ROLES : ROLES);
const GROUPS = [...new Set(Object.values(GROUP))];
const GROUP_LABEL = { CamSteady: 'Cameras 1–3', CamWireless: 'Cameras 4–5', Photos: 'Photos / Editing' };
const MINISTRY = { production: 'Production', diaconado: 'Diaconado' };
const MARK_TO = { P: 'present', T: 'late', M: 'missed', E: 'excused' };
const MARK_FROM = Object.fromEntries(Object.entries(MARK_TO).map(([k, v]) => [v, k]));
const DEFAULT_ROOMS = [
  { id: 'nursery', name: 'Nursery', min: 0, max: 2 },
  { id: 'preschool', name: 'Preschool', min: 3, max: 5 },
  { id: 'elementary', name: 'Elementary', min: 6, max: 11 },
];
const iso = (v) => (v ? new Date(v).toISOString() : null);
const day = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v || '').slice(0, 10));
const isDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '');
const split = (name) => { const [first, ...rest] = String(name || '').trim().split(/\s+/); return [first || 'Unknown', rest.join(' ')]; };
const joinName = (r) => [r.first_name, r.last_name].filter(Boolean).join(' ');
const err = (status, message) => Object.assign(new Error(message), { status });

// ----- Shared lookups -----

/** Member ids both ways: legacy (p12) → uuid, and uuid → legacy. */
async function members(c, ch) {
  const rows = await c.q('select id, legacy_id from members where church_id = $1', [ch.uuid]);
  const toId = {}, toLegacy = {};
  for (const r of rows) if (r.legacy_id) { toId[r.legacy_id] = r.id; toLegacy[r.id] = r.legacy_id; }
  return { toId, toLegacy };
}

/** The church's teams by their app id (each sign-up group, plus 'kids' and 'band'), made the first time they're needed. */
async function teams(c, ch) {
  const rows = await c.q('select id, legacy_id from teams where church_id = $1 and legacy_id is not null', [ch.uuid]);
  const map = Object.fromEntries(rows.map((r) => [r.legacy_id, r.id]));
  const want = [
    ...GROUPS.map((g) => [g, GROUP_LABEL[g] || g, MINISTRY[TEAM_OF[g]] || '', ROLES.filter((r) => GROUP[r] === g)]),
    ['kids', 'Kids', 'Kids', ['teacher', 'assistant', 'checkin']],
    ['band', 'Band', 'Band', []],
  ];
  for (const [key, name, ministry, positions] of want) {
    if (map[key]) continue;
    const [row] = await c.q(
      `insert into teams (church_id, name, ministry, positions, legacy_id) values ($1, $2, $3, $4, $5)
       on conflict (church_id, name) do update set legacy_id = excluded.legacy_id returning id`,
      [ch.uuid, name, ministry, positions, key]);
    map[key] = row.id;
  }
  return map;
}

/** The service on a date, made if it isn't there yet (at the usual setup time, through the end of the day). */
async function eventFor(c, ch, date) {
  const dow = new Date(date + 'T12:00:00Z').getUTCDay();
  const [row] = await c.q(
    `insert into events (church_id, name, starts_at, ends_at, service_date)
     values ($1, 'Service', ($2::date + $3::time) at time zone $4, ($2::date + 1)::timestamp at time zone $4, $2::date)
     on conflict (church_id, service_date) do update set service_date = excluded.service_date returning id`,
    [ch.uuid, date, SETUP_TIME[dow] || '09:00', ch.timezone || 'America/New_York']);
  return row.id;
}

/** Puts someone on a team (inactive) so a slot can name them, without offering them for it. */
const onTeam = (c, ch, teamId, memberId) => c.q(
  `insert into team_members (church_id, team_id, member_id, active) values ($1, $2, $3, false) on conflict (team_id, member_id) do nothing`,
  [ch.uuid, teamId, memberId]);

async function rooms(c, ch, { ensure = false } = {}) {
  let rows = await c.q('select id, legacy_id, name, min_age, max_age, capacity from kids_rooms where church_id = $1 order by position, name', [ch.uuid]);
  if (!rows.length && ensure) {
    let i = 0;
    for (const r of DEFAULT_ROOMS) await c.q('insert into kids_rooms (church_id, legacy_id, name, min_age, max_age, position) values ($1, $2, $3, $4, $5, $6)', [ch.uuid, r.id, r.name, r.min, r.max, i++]);
    rows = await c.q('select id, legacy_id, name, min_age, max_age, capacity from kids_rooms where church_id = $1 order by position, name', [ch.uuid]);
  }
  return rows;
}

// ----- People -----

async function readPeople(c, ch) {
  const [rows, tm, links, t] = await Promise.all([
    c.q(`select id, legacy_id, first_name, last_name, number, phone, theme, app_role from members
         where church_id = $1 and legacy_id is not null order by position, legacy_id`, [ch.uuid]),
    c.q(`select member_id, team_id, team_role, positions, available_days from team_members where church_id = $1 and active`, [ch.uuid]),
    c.q(`select member_id, user_id from memberships where church_id = $1 and status = 'active' and member_id is not null`, [ch.uuid]),
    teams(c, ch),
  ]);
  const teamKey = Object.fromEntries(Object.entries(t).map(([k, v]) => [v, k]));
  const byMember = {};
  for (const r of tm) (byMember[r.member_id] ||= []).push(r);
  const account = Object.fromEntries(links.map((r) => [r.member_id, r.user_id]));
  return rows.map((r) => {
    const p = { id: r.legacy_id, name: joinName(r), first: r.first_name || '', last: r.last_name || '', number: r.number || '', roles: {} };
    if (r.phone) p.phone = r.phone;
    if (r.theme) p.theme = r.theme;
    if (r.app_role === 'admin') p.access = 'admin';
    else if (r.app_role === 'staff') p.access = 'supervisor';
    if (account[r.id]) p.accountId = account[r.id];
    for (const x of byMember[r.id] || []) {
      const key = teamKey[x.team_id];
      if (key === 'kids') p.kids = { role: x.positions?.[0] || (x.team_role === 'leader' ? 'lead' : 'assistant') };
      else if (key === 'band') p.band = { role: x.team_role === 'leader' ? 'lead' : 'member', part: x.positions?.[0] || '' };
      else if (key) p.roles[key] = x.available_days || '';
    }
    return p;
  });
}

async function writePeople(c, ch, list) {
  if (!Array.isArray(list)) list = [];
  const t = await teams(c, ch);
  const { toId } = await members(c, ch);
  const keep = new Set();
  let pos = 0;
  for (const p of list) {
    if (!p?.id) continue;
    // First and last name as given, when they still make up the name; otherwise split the name at its first space.
    const given = p.first != null && [p.first, p.last].filter(Boolean).join(' ') === String(p.name || '').trim();
    const [first, last] = given ? [p.first, p.last || ''] : split(p.name);
    const onAny = Object.keys(p.roles || {}).length || p.kids || p.band;
    const role = p.access === 'admin' ? 'admin' : p.access === 'supervisor' ? 'staff' : onAny ? 'volunteer' : 'member';
    let id = toId[p.id];
    if (id) {
      await c.q(`update members set first_name = $2, last_name = $3, phone = $4, theme = $5, number = $6, position = $7, app_role = $8 where id = $1`,
        [id, first, last, p.phone || null, p.theme || null, p.number || '', pos++, role]);
    } else {
      [{ id }] = await c.q(`insert into members (church_id, legacy_id, first_name, last_name, phone, theme, number, position, app_role)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`, [ch.uuid, p.id, first, last, p.phone || null, p.theme || null, p.number || '', pos++, role]);
    }
    keep.add(id);
    // The app role decides what a signed-in person can open.
    await c.q(`update memberships set role = $2 where member_id = $1 and role <> $2`, [id, role]);
    // Teams: each sign-up group with its days, Kids with their Kids role, Band with their part.
    const want = new Map();
    for (const [g, days] of Object.entries(p.roles || {})) if (t[g]) want.set(t[g], { role: 'member', positions: ROLES.filter((r) => GROUP[r] === g), days: String(days || '') });
    if (p.kids) want.set(t.kids, { role: p.kids.role === 'lead' ? 'leader' : 'member', positions: [p.kids.role], days: '' });
    if (p.band) want.set(t.band, { role: p.band.role === 'lead' ? 'leader' : 'member', positions: p.band.part ? [p.band.part] : [], days: '' });
    await c.q(`update team_members set active = false where member_id = $1 and active and not (team_id = any($2::uuid[]))`, [id, [...want.keys()]]);
    for (const [teamId, x] of want) {
      await c.q(`insert into team_members (church_id, team_id, member_id, team_role, positions, available_days, active) values ($1, $2, $3, $4, $5, $6, true)
        on conflict (team_id, member_id) do update set team_role = excluded.team_role, positions = excluded.positions, available_days = excluded.available_days, active = true`,
        [ch.uuid, teamId, id, x.role, x.positions, x.days]);
    }
  }
  // People taken off the list.
  await c.q(`delete from members where church_id = $1 and legacy_id is not null and not (id = any($2::uuid[]))`, [ch.uuid, [...keep]]);
}

// ----- The monthly volunteer schedule -----

async function readMonths(c, ch) {
  const [months, events, slots, { toLegacy }, t] = await Promise.all([
    c.q('select month, live, posted_at from schedule_months where church_id = $1', [ch.uuid]),
    c.q('select id, service_date from events where church_id = $1 and main_schedule order by service_date', [ch.uuid]),
    c.q(`select s.event_id, s.position, s.member_id from serving_schedules s join teams t on t.id = s.team_id
         where s.church_id = $1 and t.legacy_id <> all($2::text[])`, [ch.uuid, ['kids', 'band']]),
    members(c, ch),
    teams(c, ch),
  ]);
  void t;
  const byEvent = {};
  for (const s of slots) (byEvent[s.event_id] ||= {})[s.position] = toLegacy[s.member_id] || '';
  const out = {};
  for (const m of months) out[m.month] = { month: m.month, live: m.live, postedAt: iso(m.posted_at), services: [] };
  for (const e of events) {
    const date = day(e.service_date);
    const mo = out[date.slice(0, 7)];
    if (!mo) continue;
    const filled = byEvent[e.id] || {};
    const slotsOut = Object.fromEntries(rolesFor(date).map((r) => [r, '']));
    for (const [r, pid] of Object.entries(filled)) if (r in GROUP) slotsOut[r] = pid;
    mo.services.push({ date, slots: slotsOut });
  }
  return out;
}

async function writeMonths(c, ch, months) {
  months = months || {};
  const t = await teams(c, ch);
  const groupTeams = GROUPS.map((g) => t[g]);
  const { toId } = await members(c, ch);
  // Months taken away: their dates leave the schedule.
  const gone = (await c.q('select month from schedule_months where church_id = $1', [ch.uuid])).map((r) => r.month).filter((m) => !months[m]);
  for (const m of gone) {
    await c.q(`delete from serving_schedules s using events e where e.id = s.event_id and e.church_id = $1 and to_char(e.service_date, 'YYYY-MM') = $2 and s.team_id = any($3::uuid[])`, [ch.uuid, m, groupTeams]);
    await c.q(`update events set main_schedule = false where church_id = $1 and to_char(service_date, 'YYYY-MM') = $2`, [ch.uuid, m]);
    await c.q('delete from schedule_months where church_id = $1 and month = $2', [ch.uuid, m]);
  }
  for (const [m, mo] of Object.entries(months)) {
    await c.q(`insert into schedule_months (church_id, month, live, posted_at) values ($1, $2, $3, $4)
      on conflict (church_id, month) do update set live = excluded.live, posted_at = excluded.posted_at`, [ch.uuid, m, !!mo.live, mo.postedAt || null]);
    const dates = new Set();
    for (const s of mo.services || []) {
      if (!isDate(s.date)) continue;
      dates.add(s.date);
      const ev = await eventFor(c, ch, s.date);
      await c.q('update events set main_schedule = true, published = $2, published_at = $3 where id = $1', [ev, !!mo.live, mo.postedAt || null]);
      const have = await c.q(`select id, position, member_id, team_id from serving_schedules where event_id = $1 and team_id = any($2::uuid[])`, [ev, groupTeams]);
      const want = Object.entries(s.slots || {}).filter(([r, pid]) => pid && GROUP[r] && toId[pid]);
      const wantKey = new Set(want.map(([r, pid]) => r + '|' + toId[pid]));
      const drop = have.filter((h) => !wantKey.has(h.position + '|' + h.member_id)).map((h) => h.id);
      if (drop.length) await c.q('delete from serving_schedules where id = any($1::uuid[])', [drop]);
      const haveKey = new Set(have.map((h) => h.position + '|' + h.member_id));
      for (const [r, pid] of want) {
        if (haveKey.has(r + '|' + toId[pid])) continue;
        const team = t[GROUP[r]];
        await onTeam(c, ch, team, toId[pid]);
        await c.q(`insert into serving_schedules (church_id, team_id, event_id, member_id, position) values ($1, $2, $3, $4, $5)
          on conflict (event_id, team_id, position, room_id) do update set member_id = excluded.member_id, status = 'scheduled'`, [ch.uuid, team, ev, toId[pid], r]);
      }
    }
    // Dates in this month no longer on the schedule.
    const old = await c.q(`select id, service_date from events where church_id = $1 and main_schedule and to_char(service_date, 'YYYY-MM') = $2`, [ch.uuid, m]);
    for (const e of old) {
      if (dates.has(day(e.service_date))) continue;
      await c.q('delete from serving_schedules where event_id = $1 and team_id = any($2::uuid[])', [e.id, groupTeams]);
      await c.q('update events set main_schedule = false where id = $1', [e.id]);
    }
  }
}

// ----- Availability: answers, days off, extra days -----

async function readAnswers(c, ch, pid) {
  const rows = await c.q(`select m.legacy_id, e.service_date, a.position, a.answer, a.note, a.answered_at from availability_answers a
    join members m on m.id = a.member_id join events e on e.id = a.event_id where a.church_id = $1 and ($2::text is null or m.legacy_id = $2)`, [ch.uuid, pid]);
  const out = {};
  for (const r of rows) (out[r.legacy_id] ||= {})[day(r.service_date) + '|' + r.position] = { a: r.answer, note: r.note || '', at: iso(r.answered_at) };
  return out;
}
async function writeAnswers(c, ch, pid, data) {
  const { toId } = await members(c, ch);
  const m = toId[pid];
  if (!m) return;
  const t = await teams(c, ch);
  await c.q('delete from availability_answers where member_id = $1', [m]);
  for (const [k, v] of Object.entries(data || {})) {
    const [date, role] = k.split('|');
    if (!isDate(date) || !GROUP[role] || !['yes', 'no'].includes(v?.a)) continue;
    const ev = await eventFor(c, ch, date);
    await c.q(`insert into availability_answers (church_id, member_id, event_id, team_id, position, answer, note, answered_at)
      values ($1, $2, $3, $4, $5, $6, $7, coalesce($8::timestamptz, now())) on conflict do nothing`, [ch.uuid, m, ev, t[GROUP[role]], role, v.a, v.note || '', v.at || null]);
  }
}
async function readDays(c, ch, pid, available) {
  const rows = await c.q(`select m.legacy_id, d.day from member_availability d join members m on m.id = d.member_id
    where d.church_id = $1 and d.available = $3 and ($2::text is null or m.legacy_id = $2)`, [ch.uuid, pid, available]);
  const out = {};
  for (const r of rows) (out[r.legacy_id] ||= {})[day(r.day)] = 1;
  return out;
}
async function writeDays(c, ch, pid, data, available) {
  const { toId } = await members(c, ch);
  const m = toId[pid];
  if (!m) return;
  await c.q('delete from member_availability where member_id = $1 and available = $2', [m, available]);
  for (const d of Object.keys(data || {})) {
    if (!isDate(d)) continue;
    await c.q(`insert into member_availability (church_id, member_id, day, available) values ($1, $2, $3, $4)
      on conflict (member_id, day) do update set available = excluded.available`, [ch.uuid, m, d, available]);
  }
}

// A person's sign-in key. Their sign-in stays good until it changes (when their email is unlinked).
async function readPins(c, ch, pid) {
  const rows = await c.q(`select m.legacy_id, m.session_salt, exists (select 1 from memberships s where s.member_id = m.id and s.status = 'active') as linked
    from members m where m.church_id = $1 and m.legacy_id is not null and ($2::text is null or m.legacy_id = $2)`, [ch.uuid, pid]);
  return Object.fromEntries(rows.map((r) => [r.legacy_id, { salt: r.session_salt, ...(r.linked ? { hash: 'email' } : {}) }]));
}
async function writePin(c, ch, pid, data) {
  const salt = data?.salt || null;
  await c.q(`update members set session_salt = coalesce($3, md5(random()::text || clock_timestamp()::text)) where church_id = $1 and legacy_id = $2`, [ch.uuid, pid, salt]);
}

// ----- Attendance, swaps, guides, settings, shirts -----

async function readAttendance(c, ch) {
  const rows = await c.q(`select e.service_date, a.position, a.mark, m.legacy_id from attendance a join events e on e.id = a.event_id
    join members m on m.id = a.member_id where a.church_id = $1`, [ch.uuid]);
  return Object.fromEntries(rows.map((r) => [day(r.service_date) + '|' + r.position, { id: r.legacy_id, s: MARK_FROM[r.mark] }]));
}
async function writeAttendance(c, ch, data) {
  const { toId } = await members(c, ch);
  const t = await teams(c, ch);
  await c.q('delete from attendance where church_id = $1', [ch.uuid]);
  for (const [k, v] of Object.entries(data || {})) {
    const [date, role] = k.split('|');
    if (!isDate(date) || !GROUP[role] || !toId[v?.id] || !MARK_TO[v.s]) continue;
    await c.q(`insert into attendance (church_id, event_id, team_id, position, member_id, mark) values ($1, $2, $3, $4, $5, $6) on conflict do nothing`,
      [ch.uuid, await eventFor(c, ch, date), t[GROUP[role]], role, toId[v.id], MARK_TO[v.s]]);
  }
}
async function readSwaps(c, ch) {
  const rows = await c.q(`select e.service_date, s.position, f.legacy_id as from_id, t.legacy_id as to_id, s.last_resort, s.created_at from swaps s
    join events e on e.id = s.event_id left join members f on f.id = s.from_member_id left join members t on t.id = s.to_member_id
    where s.church_id = $1 order by s.created_at desc limit 100`, [ch.uuid]);
  return { items: rows.map((r) => ({ date: day(r.service_date), role: r.position, from: r.from_id || '', to: r.to_id || '', at: iso(r.created_at), ...(r.last_resort ? { lastResort: true } : {}) })) };
}
async function writeSwaps(c, ch, data) {
  const { toId } = await members(c, ch);
  const t = await teams(c, ch);
  await c.q('delete from swaps where church_id = $1', [ch.uuid]);
  for (const s of (data?.items || []).slice(0, 100)) {
    if (!isDate(s.date) || !GROUP[s.role]) continue;
    await c.q(`insert into swaps (church_id, event_id, team_id, position, from_member_id, to_member_id, last_resort, created_at) values ($1, $2, $3, $4, $5, $6, $7, coalesce($8::timestamptz, now()))`,
      [ch.uuid, await eventFor(c, ch, s.date), t[GROUP[s.role]], s.role, toId[s.from] || null, toId[s.to] || null, !!s.lastResort, s.at || null]);
  }
}
async function readGuides(c, ch) {
  const rows = await c.q(`select g.legacy_id, g.title, g.video, g.note, t.legacy_id as team from training_guides g join teams t on t.id = g.team_id
    where g.church_id = $1 order by g.position, g.created_at`, [ch.uuid]);
  const out = {};
  for (const r of rows) (out[r.team] ||= []).push({ id: r.legacy_id || '', title: r.title, video: r.video, note: r.note });
  return out;
}
async function writeGuides(c, ch, data) {
  const t = await teams(c, ch);
  await c.q('delete from training_guides where church_id = $1', [ch.uuid]);
  for (const [group, list] of Object.entries(data || {})) {
    if (!t[group]) continue;
    let i = 0;
    for (const g of list || []) await c.q(`insert into training_guides (church_id, team_id, legacy_id, title, video, note, position) values ($1, $2, $3, $4, $5, $6, $7)`,
      [ch.uuid, t[group], g.id || null, g.title || 'Guide', g.video || '', g.note || '', i++]);
  }
}
async function readSettings(c, ch) {
  const [r] = await c.q('select shirts_open from church_settings where church_id = $1', [ch.uuid]);
  return r ? { shirtsOff: !r.shirts_open } : null;
}
const writeSettings = (c, ch, data) => c.q(`insert into church_settings (church_id, shirts_open) values ($1, $2)
  on conflict (church_id) do update set shirts_open = excluded.shirts_open`, [ch.uuid, !data?.shirtsOff]);
async function readShirts(c, ch) {
  const rows = await c.q(`select legacy_id, shirt_size from members where church_id = $1 and legacy_id is not null and shirt_size <> ''`, [ch.uuid]);
  return Object.fromEntries(rows.map((r) => [r.legacy_id, r.shirt_size]));
}
async function writeShirts(c, ch, data) {
  await c.q(`update members set shirt_size = '' where church_id = $1 and shirt_size <> ''`, [ch.uuid]);
  for (const [pid, size] of Object.entries(data || {})) await c.q('update members set shirt_size = $3 where church_id = $1 and legacy_id = $2', [ch.uuid, pid, String(size || '')]);
}

// ----- Kids Ministry -----

async function readKidsSettings(c, ch) {
  const [r, [l]] = await Promise.all([rooms(c, ch), c.q('select * from kids_label_settings where church_id = $1', [ch.uuid])]);
  const out = {};
  if (r.length) out.rooms = r.map((x) => ({ id: x.legacy_id || x.id, name: x.name, min: x.min_age, max: x.max_age, ...(x.capacity ? { cap: x.capacity } : {}) }));
  if (l) out.label = { header: l.header, footer: l.footer, age: l.show_age, room: l.show_room, allergy: l.show_allergy, medical: l.show_medical, food: l.show_food, parent: l.show_parent, date: l.show_date, big: l.big_name, tall: l.tall, ...(l.label_size ? { size: l.label_size } : {}) };
  return Object.keys(out).length ? out : null;
}
async function writeKidsSettings(c, ch, data) {
  if (Array.isArray(data?.rooms)) {
    const have = await rooms(c, ch);
    const byId = Object.fromEntries(have.map((x) => [x.legacy_id, x.id]));
    let i = 0;
    for (const r of data.rooms) {
      if (byId[r.id]) await c.q('update kids_rooms set name = $2, min_age = $3, max_age = $4, capacity = $5, position = $6 where id = $1', [byId[r.id], r.name, r.min ?? 0, r.max ?? 17, r.cap || 0, i++]);
      else await c.q('insert into kids_rooms (church_id, legacy_id, name, min_age, max_age, capacity, position) values ($1, $2, $3, $4, $5, $6, $7)', [ch.uuid, r.id, r.name, r.min ?? 0, r.max ?? 17, r.cap || 0, i++]);
    }
    const keep = data.rooms.map((r) => r.id);
    await c.q('delete from kids_rooms where church_id = $1 and not (legacy_id = any($2::text[]))', [ch.uuid, keep]);
  }
  if (data?.label) {
    const l = data.label;
    await c.q(`insert into kids_label_settings (church_id, header, footer, show_age, show_room, show_allergy, show_medical, show_food, show_parent, show_date, big_name, tall, label_size)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      on conflict (church_id) do update set header = excluded.header, footer = excluded.footer, show_age = excluded.show_age, show_room = excluded.show_room,
        show_allergy = excluded.show_allergy, show_medical = excluded.show_medical, show_food = excluded.show_food, show_parent = excluded.show_parent,
        show_date = excluded.show_date, big_name = excluded.big_name, tall = excluded.tall, label_size = excluded.label_size`,
      [ch.uuid, l.header || '', l.footer || '', l.age ?? true, l.room ?? true, l.allergy ?? true, l.medical ?? true, l.food ?? true, l.parent ?? false, l.date ?? true, !!l.big, !!l.tall, l.size || '']);
  }
}

async function readFamilies(c, ch, fid) {
  const fams = await c.q(`select f.*, (select user_id from memberships m where m.family_id = f.id and m.status = 'active' limit 1) as account
    from families f where f.church_id = $1 and f.legacy_id is not null and ($2::text is null or f.legacy_id = $2)`, [ch.uuid, fid]);
  if (!fams.length) return {};
  const ids = fams.map((f) => f.id);
  const [kids, adults, roomRows] = await Promise.all([
    c.q('select * from children where family_id = any($1::uuid[]) order by created_at, first_name', [ids]),
    c.q(`select * from guardians where family_id = any($1::uuid[]) and relationship <> 'parent' order by created_at`, [ids]),
    rooms(c, ch),
  ]);
  const roomKey = Object.fromEntries(roomRows.map((r) => [r.id, r.legacy_id]));
  const out = {};
  for (const f of fams) {
    out[f.legacy_id] = {
      id: f.legacy_id, parent: f.name, phone: f.phone || '', createdAt: iso(f.created_at), salt: f.session_salt,
      ...(f.theme ? { theme: f.theme } : {}), ...(f.made_by ? { madeBy: f.made_by } : {}), ...(f.account ? { accountId: f.account } : {}),
      adults: adults.filter((a) => a.family_id === f.id).map((a) => ({ id: a.legacy_id || a.id, name: a.name, relation: a.relationship === 'other' ? '' : a.relationship, phone: a.phone || '' })),
      kids: kids.filter((k) => k.family_id === f.id).map((k) => ({
        id: k.legacy_id || k.id, name: joinName(k), first: k.first_name || '', last: k.last_name || '', birth: k.birthdate ? day(k.birthdate) : '', allergies: k.allergies, medical: k.medical, diapers: k.diapers,
        bottle: k.bottle, food: k.food, notes: k.notes, ...(k.room_id && roomKey[k.room_id] ? { roomId: roomKey[k.room_id] } : {}),
      })),
    };
  }
  return out;
}
async function writeFamily(c, ch, fid, f) {
  const [row] = await c.q('select id from families where church_id = $1 and legacy_id = $2', [ch.uuid, fid]);
  if (!f?.id) { if (row) await c.q('delete from families where id = $1', [row.id]); return; }
  let id = row?.id;
  if (id) {
    await c.q(`update families set name = $2, phone = $3, theme = $4, made_by = $5, session_salt = coalesce($6, session_salt) where id = $1`,
      [id, f.parent || 'Family', f.phone || '', f.theme || '', f.madeBy || '', f.salt || null]);
  } else {
    [{ id }] = await c.q(`insert into families (church_id, legacy_id, name, phone, theme, made_by, created_at, session_salt)
      values ($1, $2, $3, $4, $5, $6, coalesce($7::timestamptz, now()), coalesce($8, md5(random()::text))) returning id`,
      [ch.uuid, fid, f.parent || 'Family', f.phone || '', f.theme || '', f.madeBy || '', f.createdAt || null, f.salt || null]);
  }
  // The parent, then the other adults allowed to pick up.
  const [parent] = await c.q(`select id from guardians where family_id = $1 and relationship = 'parent' limit 1`, [id]);
  if (parent) await c.q('update guardians set name = $2, phone = $3 where id = $1', [parent.id, f.parent || 'Parent', f.phone || null]);
  else await c.q(`insert into guardians (church_id, family_id, name, phone, relationship) values ($1, $2, $3, $4, 'parent')`, [ch.uuid, id, f.parent || 'Parent', f.phone || null]);
  const adults = f.adults || [];
  await c.q(`delete from guardians where family_id = $1 and relationship <> 'parent' and not (coalesce(legacy_id, '') = any($2::text[]))`, [id, adults.map((a) => a.id)]);
  for (const a of adults) {
    const rel = a.relation || 'other';
    const [g] = await c.q('select id from guardians where family_id = $1 and legacy_id = $2', [id, a.id]);
    if (g) await c.q('update guardians set name = $2, phone = $3, relationship = $4 where id = $1', [g.id, a.name || 'Adult', a.phone || null, rel === 'parent' ? 'other' : rel]);
    else await c.q('insert into guardians (church_id, family_id, legacy_id, name, phone, relationship) values ($1, $2, $3, $4, $5, $6)', [ch.uuid, id, a.id, a.name || 'Adult', a.phone || null, rel === 'parent' ? 'other' : rel]);
  }
  // Children.
  const roomRows = await rooms(c, ch);
  const roomId = Object.fromEntries(roomRows.map((r) => [r.legacy_id, r.id]));
  const kids = f.kids || [];
  await c.q('delete from children where family_id = $1 and not (coalesce(legacy_id, \'\') = any($2::text[]))', [id, kids.map((k) => k.id)]);
  for (const k of kids) {
    const [first, last] = k.first && [k.first, k.last].filter(Boolean).join(' ') === String(k.name || '').trim() ? [k.first, k.last || ''] : split(k.name);
    const vals = [first, last, isDate(k.birth) ? k.birth : null, k.allergies || '', k.medical || '', k.food || '', k.notes || '', k.diapers || 'no', k.bottle || '', roomId[k.roomId] || null];
    const [x] = await c.q('select id from children where family_id = $1 and legacy_id = $2', [id, k.id]);
    if (x) await c.q(`update children set first_name = $2, last_name = $3, birthdate = $4, allergies = $5, medical = $6, food = $7, notes = $8, diapers = $9, bottle = $10, room_id = $11 where id = $1`, [x.id, ...vals]);
    else await c.q(`insert into children (church_id, family_id, legacy_id, first_name, last_name, birthdate, allergies, medical, food, notes, diapers, bottle, room_id)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`, [ch.uuid, id, k.id, ...vals]);
  }
}
async function readFamilyIndex(c, ch) {
  const rows = await c.q(`select phone, legacy_id from families where church_id = $1 and phone <> '' and legacy_id is not null`, [ch.uuid]);
  // Any adult's own mobile number finds the family too, so a merged-in spouse can still check in with hers.
  const adults = await c.q(`select right(regexp_replace(g.phone, '\\D', '', 'g'), 10) as phone, f.legacy_id from guardians g join families f on f.id = g.family_id
    where g.church_id = $1 and f.legacy_id is not null and length(regexp_replace(coalesce(g.phone, ''), '\\D', '', 'g')) >= 10`, [ch.uuid]);
  return { ...Object.fromEntries(adults.map((r) => [r.phone, r.legacy_id])), ...Object.fromEntries(rows.map((r) => [r.phone, r.legacy_id])) };
}

/** Check-ins by date: each child's latest that day, with their own pickup code, and the reminders sent to families. */
async function readCheckins(c, ch, date) {
  const [rows, rem] = await Promise.all([
    c.q(`select distinct on (e.service_date, k.id) e.service_date, x.id, x.pickup_code, x.status, x.checked_in_at, x.checked_in_by_name, x.checked_out_at,
           x.checked_out_by_name, x.printed_at, x.care, x.care_log, k.legacy_id as kid, k.first_name, k.last_name, f.legacy_id as fid, r.legacy_id as room
         from checkins x join events e on e.id = x.event_id join children k on k.id = x.child_id join families f on f.id = k.family_id
         left join kids_rooms r on r.id = x.room_id
         where x.church_id = $1 and ($2::date is null or e.service_date = $2) order by e.service_date, k.id, x.checked_in_at desc`, [ch.uuid, date]),
    c.q(`select e.service_date, f.legacy_id as fid, p.sent_at, p.sent_by_name from pickup_reminders p join events e on e.id = p.event_id
         join families f on f.id = p.family_id where p.church_id = $1 and ($2::date is null or e.service_date = $2)`, [ch.uuid, date]),
  ]);
  const out = {};
  const dayOf = (d) => (out[day(d)] ||= { entries: {}, reminders: {} });
  for (const r of rows) {
    dayOf(r.service_date).entries[r.kid] = {
      cid: r.id, fid: r.fid, kidId: r.kid, name: joinName(r), roomId: r.room || '', code: r.pickup_code, inAt: iso(r.checked_in_at), by: r.checked_in_by_name,
      ...(r.printed_at ? { printedAt: iso(r.printed_at) } : {}), ...(r.care ? { care: r.care } : {}), ...(r.care_log?.length ? { careLog: r.care_log } : {}),
      ...(r.status !== 'active' ? { outAt: iso(r.checked_out_at || r.checked_in_at), outBy: r.checked_out_by_name || (r.status === 'expired' ? 'Expired' : '') } : {}),
      ...(r.status === 'expired' ? { expired: true } : {}),
    };
  }
  for (const r of rem) dayOf(r.service_date).reminders[r.fid] = { at: iso(r.sent_at), by: r.sent_by_name };
  return out;
}
const readCheckinDay = async (c, ch, date) => (await readCheckins(c, ch, date))[date] || null;
const readCheckinFolder = (c, ch) => readCheckins(c, ch, null);

async function writeCheckinDay(c, ch, date, data) {
  const ev = await eventFor(c, ch, date);
  const [kids, roomRows] = await Promise.all([
    c.q('select k.id, k.legacy_id from children k where k.church_id = $1 and k.legacy_id is not null', [ch.uuid]),
    rooms(c, ch, { ensure: true }),
  ]);
  const kidId = Object.fromEntries(kids.map((k) => [k.legacy_id, k.id]));
  const roomId = Object.fromEntries(roomRows.map((r) => [r.legacy_id, r.id]));
  for (const e of Object.values(data?.entries || {})) {
    if (!kidId[e.kidId]) continue;
    if (e.cid) {
      await c.q(`update checkins set room_id = coalesce($2, room_id), printed_at = $3, care = $4, care_log = $5 where id = $1`,
        [e.cid, roomId[e.roomId] || null, e.printedAt || null, e.care ? JSON.stringify(e.care) : null, JSON.stringify(e.careLog || [])]);
      if (e.outAt && !e.expired) await c.q(`update checkins set status = 'picked_up', checked_out_at = $2, checked_out_by_name = $3 where id = $1 and status = 'active'`, [e.cid, e.outAt, e.outBy || '']);
      continue;
    }
    // A new check-in: its own fresh code (made in the database, never reused while active).
    for (let i = 0; i < 20; i++) {
      const [saved] = await c.q(`insert into checkins (church_id, child_id, event_id, room_id, checked_in_by_name, checked_in_at, pickup_code)
        select $1, $2, $3, $4, $5, coalesce($6::timestamptz, now()), new_pickup_code()
        where not exists (select 1 from checkins where event_id = $3 and child_id = $2 and status = 'active')
        on conflict do nothing returning id, pickup_code`, [ch.uuid, kidId[e.kidId], ev, roomId[e.roomId] || null, e.by || '', e.inAt || null]);
      if (saved) { e.cid = saved.id; e.code = saved.pickup_code; break; }
      const [active] = await c.q(`select 1 from checkins where event_id = $1 and child_id = $2 and status = 'active'`, [ev, kidId[e.kidId]]);
      if (active) break;
    }
  }
  if (data?.reminders) {
    const fams = Object.fromEntries((await c.q('select id, legacy_id from families where church_id = $1', [ch.uuid])).map((f) => [f.legacy_id, f.id]));
    await c.q('delete from pickup_reminders where event_id = $1', [ev]);
    for (const [fid, r] of Object.entries(data.reminders)) {
      if (fams[fid]) await c.q(`insert into pickup_reminders (church_id, event_id, family_id, sent_at, sent_by_name) values ($1, $2, $3, coalesce($4::timestamptz, now()), $5)`, [ch.uuid, ev, fams[fid], r?.at || null, r?.by || '']);
    }
  }
}

async function readChat(c, ch, fid) {
  const fams = await c.q(`select id, legacy_id, chat_staff_seen_at, chat_parent_seen_at from families where church_id = $1 and legacy_id is not null and ($2::text is null or legacy_id = $2)`, [ch.uuid, fid]);
  if (!fams.length) return {};
  const msgs = await c.q(`select family_id, sender, sender_name, body, created_at from kids_messages where family_id = any($1::uuid[]) order by created_at`, [fams.map((f) => f.id)]);
  const out = {};
  for (const f of fams) {
    const m = msgs.filter((x) => x.family_id === f.id).slice(-200).map((x) => ({ from: x.sender, name: x.sender_name, text: x.body, at: iso(x.created_at) }));
    if (!m.length && !f.chat_staff_seen_at && !f.chat_parent_seen_at) continue;
    out[f.legacy_id] = { messages: m, staffSeen: iso(f.chat_staff_seen_at) || '', parentSeen: iso(f.chat_parent_seen_at) || '' };
  }
  return out;
}
async function writeChat(c, ch, fid, data) {
  const [f] = await c.q('select id from families where church_id = $1 and legacy_id = $2', [ch.uuid, fid]);
  if (!f) return;
  if (!data?.messages) { await c.q('delete from kids_messages where family_id = $1', [f.id]); return; }
  const [last] = await c.q('select max(created_at) as at from kids_messages where family_id = $1', [f.id]);
  const since = last?.at ? new Date(last.at).getTime() : 0;
  for (const m of data.messages) {
    if (!m?.text || new Date(m.at).getTime() <= since) continue;
    await c.q(`insert into kids_messages (church_id, family_id, sender, sender_name, body, created_at) values ($1, $2, $3, $4, $5, $6)`,
      [ch.uuid, f.id, m.from === 'parent' ? 'parent' : 'staff', m.name || '', String(m.text).slice(0, 500), m.at]);
  }
  await c.q('update families set chat_staff_seen_at = $2, chat_parent_seen_at = $3 where id = $1', [f.id, data.staffSeen || null, data.parentSeen || null]);
}

async function readMaterials(c, ch) {
  const rows = await c.q(`select m.*, r.legacy_id as room from kids_materials m join kids_rooms r on r.id = m.room_id where m.church_id = $1 order by m.created_at`, [ch.uuid]);
  const out = {};
  for (const r of rows) (out[r.room] ||= []).push({ id: r.legacy_id || r.id, title: r.title, video: r.video, link: r.link, note: r.note, by: r.added_by_name, at: r.for_date ? day(r.for_date) : '' });
  return out;
}
async function writeMaterials(c, ch, data) {
  const roomId = Object.fromEntries((await rooms(c, ch, { ensure: true })).map((r) => [r.legacy_id, r.id]));
  await c.q('delete from kids_materials where church_id = $1', [ch.uuid]);
  for (const [room, list] of Object.entries(data || {})) {
    if (!roomId[room]) continue;
    for (const m of list || []) await c.q(`insert into kids_materials (church_id, room_id, legacy_id, title, video, link, note, added_by_name, for_date) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [ch.uuid, roomId[room], m.id || null, m.title || 'Material', m.video || '', m.link || '', m.note || '', m.by || '', isDate(m.at) ? m.at : null]);
  }
}

/** The Kids Team's plan: each planned service with a teacher and an assistant per room and a check-in desk. */
async function readKidsSchedule(c, ch) {
  const [events, roomRows, t] = await Promise.all([
    c.q('select id, service_date, name from events where church_id = $1 and kids_planned order by service_date', [ch.uuid]),
    rooms(c, ch),
    teams(c, ch),
  ]);
  if (!events.length) return null;
  const list = roomRows.length ? roomRows.map((r) => ({ id: r.legacy_id, uuid: r.id, name: r.name })) : DEFAULT_ROOMS.map((r) => ({ id: r.id, uuid: null, name: r.name }));
  const rows = await c.q(`select s.event_id, s.position, s.room_id, m.legacy_id from serving_schedules s join members m on m.id = s.member_id where s.team_id = $1`, [t.kids]);
  return {
    services: events.map((e) => {
      const filled = rows.filter((r) => r.event_id === e.id);
      const who = (roomUuid, role) => filled.find((r) => r.position === role && (r.room_id || null) === roomUuid)?.legacy_id || '';
      const slots = [];
      for (const r of list) {
        slots.push({ id: `${r.id}-teacher`, roomId: r.id, role: 'teacher', label: `${r.name} teacher`, personId: who(r.uuid, 'teacher') });
        slots.push({ id: `${r.id}-assistant`, roomId: r.id, role: 'assistant', label: `${r.name} assistant`, personId: who(r.uuid, 'assistant') });
      }
      slots.push({ id: 'desk-checkin', roomId: '', role: 'checkin', label: 'Check-in desk', personId: who(null, 'checkin') });
      return { id: day(e.service_date), date: day(e.service_date), title: e.name === 'Service' ? '' : e.name, slots };
    }),
  };
}
async function writeKidsSchedule(c, ch, data) {
  const t = await teams(c, ch);
  const { toId } = await members(c, ch);
  const roomId = Object.fromEntries((await rooms(c, ch, { ensure: true })).map((r) => [r.legacy_id, r.id]));
  const dates = new Set();
  for (const s of data?.services || []) {
    if (!isDate(s.date)) continue;
    dates.add(s.date);
    const ev = await eventFor(c, ch, s.date);
    await c.q(`update events set kids_planned = true, name = $2 where id = $1`, [ev, s.title || 'Service']);
    await c.q('delete from serving_schedules where event_id = $1 and team_id = $2', [ev, t.kids]);
    for (const slot of s.slots || []) {
      const m = toId[slot.personId];
      if (!m) continue;
      await onTeam(c, ch, t.kids, m);
      await c.q(`insert into serving_schedules (church_id, team_id, event_id, member_id, position, room_id) values ($1, $2, $3, $4, $5, $6) on conflict do nothing`,
        [ch.uuid, t.kids, ev, m, slot.role, slot.roomId ? roomId[slot.roomId] || null : null]);
    }
  }
  const old = await c.q('select id, service_date from events where church_id = $1 and kids_planned', [ch.uuid]);
  for (const e of old) {
    if (dates.has(day(e.service_date))) continue;
    await c.q('delete from serving_schedules where event_id = $1 and team_id = $2', [e.id, t.kids]);
    await c.q(`update events set kids_planned = false, name = 'Service' where id = $1`, [e.id]);
  }
}

// ----- Band -----

async function readSongs(c, ch) {
  const rows = await c.q('select * from songs where church_id = $1 order by created_at', [ch.uuid]);
  if (!rows.length) return null;
  return { items: rows.map((s) => ({ id: s.legacy_id || s.id, title: s.title, artist: s.artist, key: s.song_key, bpm: s.bpm, chartLink: s.chart_link, tabLink: s.tab_link, video: s.video, notes: s.notes, chart: s.chart_file_id ? { fileId: s.chart_file_id, name: s.chart_name || 'chart' } : null })) };
}
async function writeSongs(c, ch, data) {
  const t = await teams(c, ch);
  const items = data?.items || [];
  await c.q('delete from songs where church_id = $1 and not (coalesce(legacy_id, id::text) = any($2::text[]))', [ch.uuid, items.map((s) => s.id)]);
  for (const s of items) {
    const vals = [s.title || 'Song', s.artist || '', s.key || '', s.bpm || '', s.chartLink || '', s.tabLink || '', s.video || '', s.notes || '', s.chart?.fileId || null, s.chart?.name || null, s.chart?.fileId ? `${ch.uuid}/${s.chart.fileId}` : null];
    const [x] = await c.q('select id from songs where church_id = $1 and legacy_id = $2', [ch.uuid, s.id]);
    if (x) await c.q(`update songs set title = $2, artist = $3, song_key = $4, bpm = $5, chart_link = $6, tab_link = $7, video = $8, notes = $9, chart_file_id = $10, chart_name = $11, chart_path = $12 where id = $1`, [x.id, ...vals]);
    else await c.q(`insert into songs (church_id, team_id, legacy_id, title, artist, song_key, bpm, chart_link, tab_link, video, notes, chart_file_id, chart_name, chart_path)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`, [ch.uuid, t.band, s.id, ...vals]);
  }
}
async function readSets(c, ch) {
  const sets = await c.q(`select s.*, e.service_date from setlists s join events e on e.id = s.event_id where s.church_id = $1 order by e.service_date`, [ch.uuid]);
  if (!sets.length) return null;
  const [songs, players] = await Promise.all([
    c.q(`select x.setlist_id, coalesce(s.legacy_id, s.id::text) as song from setlist_songs x join songs s on s.id = x.song_id where x.church_id = $1 order by x.position`, [ch.uuid]),
    c.q(`select x.setlist_id, m.legacy_id, x.part from setlist_players x join members m on m.id = x.member_id where x.church_id = $1 order by x.created_at`, [ch.uuid]),
  ]);
  return { items: sets.map((s) => ({ id: s.legacy_id || s.id, date: day(s.service_date), title: s.title, notes: s.notes, songs: songs.filter((x) => x.setlist_id === s.id).map((x) => x.song), players: players.filter((x) => x.setlist_id === s.id).map((x) => ({ id: x.legacy_id, part: x.part })) })) };
}
async function writeSets(c, ch, data) {
  const t = await teams(c, ch);
  const { toId } = await members(c, ch);
  const songId = Object.fromEntries((await c.q('select id, coalesce(legacy_id, id::text) as k from songs where church_id = $1', [ch.uuid])).map((s) => [s.k, s.id]));
  const items = data?.items || [];
  await c.q('delete from setlists where church_id = $1 and not (coalesce(legacy_id, id::text) = any($2::text[]))', [ch.uuid, items.map((s) => s.id)]);
  for (const s of items) {
    if (!isDate(s.date)) continue;
    const ev = await eventFor(c, ch, s.date);
    let [x] = await c.q('select id from setlists where church_id = $1 and legacy_id = $2', [ch.uuid, s.id]);
    if (x) await c.q('update setlists set event_id = $2, title = $3, notes = $4 where id = $1', [x.id, ev, s.title || '', s.notes || '']);
    else [x] = await c.q('insert into setlists (church_id, team_id, event_id, legacy_id, title, notes) values ($1, $2, $3, $4, $5, $6) returning id', [ch.uuid, t.band, ev, s.id, s.title || '', s.notes || '']);
    await c.q('delete from setlist_songs where setlist_id = $1', [x.id]);
    let i = 0;
    for (const sid of s.songs || []) if (songId[sid]) await c.q('insert into setlist_songs (church_id, setlist_id, song_id, position) values ($1, $2, $3, $4) on conflict do nothing', [ch.uuid, x.id, songId[sid], i++]);
    await c.q('delete from setlist_players where setlist_id = $1', [x.id]);
    for (const p of s.players || []) {
      if (!toId[p.id]) continue;
      await onTeam(c, ch, t.band, toId[p.id]);
      await c.q('insert into setlist_players (church_id, setlist_id, member_id, part) values ($1, $2, $3, $4) on conflict do nothing', [ch.uuid, x.id, toId[p.id], p.part || '']);
    }
  }
}

// ----- Band chart files: a private Storage bucket, one folder per church -----

const testFiles = new Map();
const storageUrl = (ch, fileId) => `${process.env.POSTGRES_DATA_SUPABASE_URL}/storage/v1/object/charts/${ch.uuid}/${encodeURIComponent(fileId)}`;
const serviceKey = () => process.env.POSTGRES_DATA_SUPABASE_SERVICE_ROLE_KEY;
const storageOff = () => process.env.SB_PGLITE === '1' || !process.env.POSTGRES_DATA_SUPABASE_URL;

async function readChart(c, ch, fileId) {
  const [song] = await c.q('select chart_name from songs where church_id = $1 and chart_file_id = $2', [ch.uuid, fileId]);
  if (storageOff()) return testFiles.get(ch.uuid + fileId) || null;
  const r = await fetch(storageUrl(ch, fileId), { headers: { authorization: `Bearer ${serviceKey()}`, apikey: serviceKey() } });
  if (!r.ok) return null;
  return { name: song?.chart_name || fileId, type: r.headers.get('content-type') || 'application/pdf', data: Buffer.from(await r.arrayBuffer()).toString('base64') };
}
async function writeChart(c, ch, fileId, data) {
  if (storageOff()) { if (data?.data) testFiles.set(ch.uuid + fileId, data); else testFiles.delete(ch.uuid + fileId); return; }
  const headers = { authorization: `Bearer ${serviceKey()}`, apikey: serviceKey() };
  if (!data?.data) { await fetch(storageUrl(ch, fileId), { method: 'DELETE', headers }); return; }
  const r = await fetch(storageUrl(ch, fileId), { method: 'POST', headers: { ...headers, 'content-type': data.type || 'application/pdf', 'x-upsert': 'true' }, body: Buffer.from(data.data, 'base64') });
  if (!r.ok) throw err(502, 'The chart couldn’t be saved. Try again.');
}

// ----- The map from record names to tables -----

const one = (fn) => async (c, ch) => fn(c, ch);
const DOCS = {
  'people.json': { read: async (c, ch) => { const l = await readPeople(c, ch); return l.length ? l : null; }, write: writePeople },
  'months.json': { read: async (c, ch) => { const m = await readMonths(c, ch); return Object.keys(m).length ? m : null; }, write: writeMonths },
  'attendance.json': { read: one(readAttendance), write: writeAttendance },
  'swaps.json': { read: one(readSwaps), write: writeSwaps },
  'guides.json': { read: one(readGuides), write: writeGuides },
  'settings.json': { read: one(readSettings), write: writeSettings },
  'shirts.json': { read: one(readShirts), write: writeShirts },
  'kids/settings.json': { read: one(readKidsSettings), write: writeKidsSettings },
  'kids/index.json': { read: one(readFamilyIndex), write: async () => {} },
  'kids/materials.json': { read: one(readMaterials), write: writeMaterials },
  'kids/schedule.json': { read: one(readKidsSchedule), write: writeKidsSchedule },
  'band/songs.json': { read: one(readSongs), write: writeSongs },
  'band/sets.json': { read: one(readSets), write: writeSets },
};
// Folders: one record per person, family or date.
const FOLDERS = {
  'answers/': { all: (c, ch) => readAnswers(c, ch, null), one: async (c, ch, k) => (await readAnswers(c, ch, k))[k] || null, write: writeAnswers },
  'off/': { all: (c, ch) => readDays(c, ch, null, false), one: async (c, ch, k) => (await readDays(c, ch, k, false))[k] || null, write: (c, ch, k, d) => writeDays(c, ch, k, d, false) },
  'on/': { all: (c, ch) => readDays(c, ch, null, true), one: async (c, ch, k) => (await readDays(c, ch, k, true))[k] || null, write: (c, ch, k, d) => writeDays(c, ch, k, d, true) },
  'pins/': { all: (c, ch) => readPins(c, ch, null), one: async (c, ch, k) => (await readPins(c, ch, k))[k] || null, write: writePin },
  'kids/families/': { all: (c, ch) => readFamilies(c, ch, null), one: async (c, ch, k) => (await readFamilies(c, ch, k))[k] || null, write: writeFamily },
  'kids/checkins/': { all: readCheckinFolder, one: (c, ch, k) => readCheckinDay(c, ch, k), write: writeCheckinDay },
  'kids/chat/': { all: (c, ch) => readChat(c, ch, null), one: async (c, ch, k) => (await readChat(c, ch, k))[k] || null, write: writeChat },
  'band/files/': { all: async () => ({}), one: readChart, write: writeChart },
};
const folderOf = (path) => {
  for (const prefix of Object.keys(FOLDERS).sort((a, b) => b.length - a.length)) {
    if (path.startsWith(prefix) && path.endsWith('.json')) return [FOLDERS[prefix], path.slice(prefix.length, -5)];
  }
  return [null, null];
};
// Records the app no longer keeps (old sign-in codes) read as empty and save nowhere.
const RETIRED = ['verify/', 'version.json'];

export async function getDoc(c, ch, path) {
  if (DOCS[path]) return DOCS[path].read(c, ch);
  const [f, key] = folderOf(path);
  if (f) return f.one(c, ch, key);
  if (RETIRED.some((p) => path.startsWith(p))) return null;
  throw err(500, `No table for ${path}`);
}
export async function putDoc(c, ch, path, data) {
  if (DOCS[path]) return DOCS[path].write(c, ch, data);
  const [f, key] = folderOf(path);
  if (f) return f.write(c, ch, key, data);
  if (RETIRED.some((p) => path.startsWith(p))) return;
  throw err(500, `No table for ${path}`);
}
export async function getFolder(c, ch, prefix) {
  if (FOLDERS[prefix]) return FOLDERS[prefix].all(c, ch);
  if (RETIRED.some((p) => prefix.startsWith(p))) return {};
  throw err(500, `No table for ${prefix}`);
}
