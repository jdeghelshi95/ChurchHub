// The services calendar: weekly series (with one-date changes), one-off events and retreats, the rooms they use,
// and which teams each date needs. Teams are asked for without a headcount; each team's leader reports progress.
import { sq, tx } from './sb.js';
import { currentOrg, read } from './store.js';
import { TEAM_LIST } from './teamRequests.js';

const church = () => currentOrg().uuid;
const tz = () => currentOrg().timezone || 'America/New_York';
const bad = (status, message) => Object.assign(new Error(message), { status });
const isTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const text = (v, n) => String(v ?? '').trim().slice(0, n);
const dow = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: tz() }).format(new Date());
const teamIds = TEAM_LIST.map((t) => t.id);
const cleanTeams = (v) => [...new Set((Array.isArray(v) ? v : []).filter((t) => teamIds.includes(t)))];
const teamLabel = (id) => TEAM_LIST.find((t) => t.id === id)?.label || id;
const nice = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const STATUSES = ['needed', 'in_progress', 'filled'];

// ── Rooms ──────────────────────────────────────────────────────────────────────────────────────────
export async function rooms() {
  return (await sq('select id, name, location, capacity, bookable from rooms where church_id = $1 order by sort_order, name', [church()]));
}
export async function saveRoom(body) {
  const name = text(body.name, 60);
  if (!name) throw bad(400, 'Give the room a name.');
  const vals = [church(), name, text(body.location, 120), Math.max(0, Math.floor(Number(body.capacity) || 0)), body.bookable !== false];
  try {
    if (body.id) await sq('update rooms set name = $2, location = $3, capacity = $4, bookable = $5, updated_at = now() where church_id = $1 and id = $6', [...vals, String(body.id)]);
    else await sq('insert into rooms (church_id, name, location, capacity, bookable, sort_order) values ($1, $2, $3, $4, $5, (select coalesce(max(sort_order), 0) + 1 from rooms where church_id = $1))', vals);
  } catch (e) { if (e.code === '23505') throw bad(409, 'There’s already a room with that name.'); throw e; }
}
export async function removeRoom(id) {
  await sq('delete from rooms where church_id = $1 and id = $2', [church(), String(id)]);
}

// ── Reading the calendar ───────────────────────────────────────────────────────────────────────────
/**
 * Everything on the calendar between two dates, soonest first: each date of each weekly series, one-off events,
 * retreats and Encounter retreats. `all` (admins) also gets skipped dates, so they can be put back.
 */
export async function calendar(from, to, all = false) {
  if (!isDate(from) || !isDate(to) || to < from || Date.parse(to) - Date.parse(from) > 100 * 864e5) throw bad(400, 'Pick a shorter range of dates.');
  const C = church();
  const [series, exceptions, events, retreats, reqs, roomRows] = await Promise.all([
    sq(`select id, name, kind, day_of_week as day, to_char(start_time, 'HH24:MI') as start, to_char(end_time, 'HH24:MI') as "end", location, room_id, starts_on::text, until::text, teams, notes
        from service_times where church_id = $1 and active and (starts_on is null or starts_on <= $3::date) and (until is null or until >= $2::date)`, [C, from, to]),
    sq(`select service_time_id as sid, on_date::text as date, skipped, name, to_char(start_time, 'HH24:MI') as start, to_char(end_time, 'HH24:MI') as "end", notes, teams
        from service_exceptions where church_id = $1 and on_date between $2::date and $3::date`, [C, from, to]),
    sq(`select id, title, kind, to_char(starts_at at time zone $4, 'YYYY-MM-DD') as date, to_char(starts_at at time zone $4, 'HH24:MI') as start,
               to_char(ends_at at time zone $4, 'YYYY-MM-DD') as end_date, to_char(ends_at at time zone $4, 'HH24:MI') as "end", location, room_id, teams, notes, description
        from church_events where church_id = $1 and (starts_at at time zone $4)::date <= $3::date and (coalesce(ends_at, starts_at) at time zone $4)::date >= $2::date`, [C, from, to, tz()]),
    sq(`select id, name, starts_on::text, ends_on::text, location from encounter_events where church_id = $1 and starts_on <= $3::date and ends_on >= $2::date`, [C, from, to]),
    sq(`select key, team, status from team_requirements where church_id = $1 and on_date between $2::date - 31 and $3::date`, [C, from, to]),
    rooms(),
  ]);
  const roomName = Object.fromEntries(roomRows.map((r) => [r.id, r.name]));
  const status = Object.fromEntries(reqs.map((r) => [`${r.key}|${r.team}`, r.status]));
  const withStatus = (key, teams) => (teams || []).map((team) => ({ team, label: teamLabel(team), status: status[`${key}|${team}`] || 'needed' }));
  const out = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    for (const s of series) {
      if (s.day !== dow(date) || (s.starts_on && date < s.starts_on) || (s.until && date > s.until)) continue;
      const x = exceptions.find((e) => e.sid === s.id && e.date === date);
      if (x?.skipped && !all) continue;
      const key = `s:${s.id}:${date}`;
      out.push({
        key, source: 'series', kind: s.kind, title: x?.name || s.name, date, endDate: date, start: x?.start || s.start, end: x?.end || s.end || '',
        location: roomName[s.room_id] || s.location, roomId: s.room_id || '', notes: x?.notes ?? s.notes, teams: withStatus(key, x?.teams || s.teams),
        repeats: true, until: s.until || '', skipped: !!x?.skipped, changed: !!x && !x.skipped,
      });
    }
  }
  for (const e of events) {
    const key = `e:${e.id}`;
    out.push({ key, source: 'event', kind: e.kind, title: e.title, date: e.date, endDate: e.end_date || e.date, start: e.start, end: e.end || '', location: roomName[e.room_id] || e.location, roomId: e.room_id || '',
      notes: e.notes || e.description, teams: withStatus(key, e.teams), repeats: false, until: '', skipped: false, changed: false });
  }
  for (const r of retreats) out.push({ key: `x:${r.id}`, source: 'encounter', kind: 'retreat', title: r.name, date: r.starts_on, endDate: r.ends_on, start: '', end: '', location: r.location, roomId: '', notes: '', teams: [], repeats: false, until: '', skipped: false, changed: false });
  return out.sort((a, b) => (a.date + (a.start || '00:00')).localeCompare(b.date + (b.start || '00:00')));
}

/** What the calendar page needs besides the entries: the rooms, the teams and the service names already in use. */
export async function calendarMeta() {
  const names = await sq(`select distinct on (name) name, to_char(start_time, 'HH24:MI') as start, to_char(end_time, 'HH24:MI') as "end" from service_times where church_id = $1 and kind = 'service' and active order by name, start_time`, [church()]);
  return { rooms: await rooms(), teams: TEAM_LIST, services: names.map((n) => ({ name: n.name, start: n.start, end: n.end || '' })) };
}

// ── Team leaders and telling them ──────────────────────────────────────────────────────────────────
/** Whether this person runs a team: its lead, or an admin. Supervisors run Production and the diáconos. */
export function leadsTeam(p, team) {
  if (!p) return false;
  if (p.access === 'admin') return true;
  if (team === 'kids') return ['lead', 'admin'].includes(p.kids?.role);
  if (team === 'band') return p.band?.role === 'leader';
  return !!p.access;
}
const onTeam = (p, team) => (team === 'kids' ? !!p.kids : team === 'band' ? !!p.band : Object.keys(p.roles || {}).length > 0) || leadsTeam(p, team);

async function tellLeaders(teams, body) {
  if (!teams.length) return;
  const people = (await read('people.json')) || [];
  const ids = [...new Set(teams.flatMap((team) => { const own = people.filter((p) => p.access !== 'admin' && leadsTeam(p, team)); return (own.length ? own : people.filter((p) => p.access === 'admin')).map((p) => p.id); }))];
  if (!ids.length) return;
  await sq(`insert into notifications (church_id, recipient_id, kind, body) select $1, id, 'team_needed', $3 from members where church_id = $1 and legacy_id = any($2::text[])`, [church(), ids, body]);
}

// ── Changing the calendar (admins) ─────────────────────────────────────────────────────────────────
function fields(body) {
  const kind = ['service', 'event', 'retreat'].includes(body.kind) ? body.kind : 'event';
  const title = text(body.title, 100);
  if (!title) throw bad(400, kind === 'service' ? 'Pick the service.' : 'Give it a title.');
  if (!isDate(body.date)) throw bad(400, 'Pick the date.');
  if (!isTime(body.start)) throw bad(400, 'Pick the start time.');
  if (body.end && !isTime(body.end)) throw bad(400, 'Enter the end time as a time.');
  const endDate = isDate(body.endDate) && body.endDate >= body.date ? body.endDate : body.date;
  if (body.end && endDate === body.date && body.end <= body.start) throw bad(400, 'The end time is before the start.');
  if (body.until && (!isDate(body.until) || body.until < body.date)) throw bad(400, 'The last date is before the first.');
  return { kind, title, date: body.date, endDate, start: body.start, end: body.end || null, until: body.until || null, teams: cleanTeams(body.teams), notes: text(body.notes, 2000), location: text(body.location, 120), roomId: body.roomId ? String(body.roomId) : null, repeats: !!body.repeats };
}
const parse = (key) => { const [kind, id, date] = String(key || '').split(':'); return { kind, id, date }; };

/**
 * Adds something to the calendar, or changes it. For a date of a weekly series, `scope` says how far the change
 * goes: 'one' (this date only), 'following' (this date and later) or 'all'.
 */
export async function saveEntry(body, by = '') {
  const f = fields(body);
  const C = church();
  const k = parse(body.key);
  const eventVals = [C, f.title, f.date, f.start, tz(), f.end, f.endDate, f.location, f.roomId, f.teams, f.notes, f.kind];
  const eventWhen = `($3::date + $4::time) at time zone $5, case when $6::time is null and $7::date = $3::date then null else ($7::date + coalesce($6::time, time '23:59')) at time zone $5 end`;
  let before = [], after = f.teams, timeChanged = false, what = `${f.title} on ${nice(f.date)}`;

  if (!body.key) {
    if (f.repeats && f.kind !== 'retreat') {
      await sq(`insert into service_times (church_id, name, kind, day_of_week, start_time, end_time, location, room_id, starts_on, until, teams, notes)
                values ($1, $2, $3, $4, $5::time, $6::time, $7, $8, $9::date, $10::date, $11, $12)`, [C, f.title, f.kind, dow(f.date), f.start, f.end, f.location, f.roomId, f.date, f.until, f.teams, f.notes]);
      what = `${f.title} every ${new Date(`${f.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })} from ${nice(f.date)}`;
    } else {
      await sq(`insert into church_events (church_id, title, starts_at, ends_at, location, room_id, teams, notes, kind) values ($1, $2, ${eventWhen}, $8, $9, $10, $11, $12)`, eventVals);
    }
  } else if (k.kind === 'e') {
    const [old] = await sq(`select teams, to_char(starts_at at time zone $3, 'YYYY-MM-DD HH24:MI') as at from church_events where church_id = $1 and id::text = $2`, [C, k.id, tz()]);
    if (!old) throw bad(404, 'That event is gone.');
    before = old.teams; timeChanged = old.at !== `${f.date} ${f.start}`;
    await sq(`update church_events set title = $2, (starts_at, ends_at) = (select ${eventWhen}), location = $8, room_id = $9, teams = $10, notes = $11, kind = $12, updated_at = now() where church_id = $1 and id::text = $13`, [...eventVals, k.id]);
  } else if (k.kind === 's' && isDate(k.date)) {
    const [s] = await sq(`select *, to_char(start_time, 'HH24:MI') as start, until::text as until_s, starts_on::text as starts_s from service_times where church_id = $1 and id::text = $2`, [C, k.id]);
    if (!s) throw bad(404, 'That service is gone.');
    const [x] = await sq('select teams, to_char(start_time, \'HH24:MI\') as start from service_exceptions where service_time_id = $1 and on_date = $2::date', [s.id, k.date]);
    before = x?.teams || s.teams; timeChanged = (x?.start || s.start) !== f.start;
    const scope = ['one', 'following', 'all'].includes(body.scope) ? body.scope : 'one';
    if (scope === 'one') {
      await sq(`insert into service_exceptions (church_id, service_time_id, on_date, skipped, name, start_time, end_time, notes, teams) values ($1, $2, $3::date, false, $4, $5::time, $6::time, $7, $8)
                on conflict (service_time_id, on_date) do update set skipped = false, name = excluded.name, start_time = excluded.start_time, end_time = excluded.end_time, notes = excluded.notes, teams = excluded.teams`,
      [C, s.id, k.date, f.title, f.start, f.end, f.notes, f.teams]);
      what = `${f.title} on ${nice(k.date)}`;
    } else if (scope === 'all' || (s.starts_s && s.starts_s >= k.date)) {
      await sq(`update service_times set name = $2, start_time = $3::time, end_time = $4::time, location = $5, room_id = $6, until = $7::date, teams = $8, notes = $9, updated_at = now() where id = $1`, [s.id, f.title, f.start, f.end, f.location, f.roomId, f.until, f.teams, f.notes]);
      what = `${f.title} (every week)`;
    } else {
      // This date and later become a series of their own; the old one stops the day before.
      await tx(async (c) => {
        await c.q(`insert into service_times (church_id, name, kind, day_of_week, start_time, end_time, location, room_id, starts_on, until, teams, notes, language, sort_order)
                   values ($1, $2, $3, $4, $5::time, $6::time, $7, $8, $9::date, $10::date, $11, $12, $13, $14)`, [C, f.title, s.kind, s.day_of_week, f.start, f.end, f.location, f.roomId, k.date, f.until || s.until_s, f.teams, f.notes, s.language, s.sort_order]);
        await c.q('update service_times set until = $2::date - 1, updated_at = now() where id = $1', [s.id, k.date]);
        await c.q('delete from service_exceptions where service_time_id = $1 and on_date >= $2::date', [s.id, k.date]);
      });
      what = `${f.title} from ${nice(k.date)}`;
    }
  } else throw bad(400, 'That can’t be changed here.');

  const added = after.filter((t) => !before.includes(t));
  await tellLeaders(added, `Your team is needed: ${what}.`);
  if (timeChanged) await tellLeaders(after.filter((t) => before.includes(t)), `The time changed: ${what} now starts at ${f.start}.`);
  await tellLeaders(before.filter((t) => !after.includes(t)), `Your team is no longer needed: ${what}.`);
  return by;
}

/** Takes something off the calendar. For a weekly series: skip one date, end it from a date on, or remove it all. */
export async function removeEntry(key, scope = 'one') {
  const C = church();
  const k = parse(key);
  if (k.kind === 'e') {
    const [e] = await sq(`delete from church_events where church_id = $1 and id::text = $2 returning title, teams, to_char(starts_at at time zone $3, 'YYYY-MM-DD') as date`, [C, k.id, tz()]);
    if (e) { await sq(`delete from team_requirements where church_id = $1 and key = $2`, [C, `e:${k.id}`]); await tellLeaders(e.teams, `Cancelled: ${e.title} on ${nice(e.date)}.`); }
    return;
  }
  if (k.kind !== 's' || !isDate(k.date)) throw bad(400, 'That can’t be removed here.');
  const [s] = await sq('select id, name, teams, starts_on::text as starts_s from service_times where church_id = $1 and id::text = $2', [C, k.id]);
  if (!s) return;
  if (scope === 'all' || (scope === 'following' && s.starts_s && s.starts_s >= k.date)) {
    await sq('delete from service_times where id = $1', [s.id]);
    await sq(`delete from team_requirements where church_id = $1 and key like $2`, [C, `s:${s.id}:%`]);
    await tellLeaders(s.teams, `Cancelled: ${s.name} (every week).`);
  } else if (scope === 'following') {
    await sq('update service_times set until = $2::date - 1, updated_at = now() where id = $1', [s.id, k.date]);
    await sq('delete from service_exceptions where service_time_id = $1 and on_date >= $2::date', [s.id, k.date]);
    await tellLeaders(s.teams, `Cancelled: ${s.name} from ${nice(k.date)} on.`);
  } else {
    await sq(`insert into service_exceptions (church_id, service_time_id, on_date, skipped) values ($1, $2, $3::date, true) on conflict (service_time_id, on_date) do update set skipped = true`, [C, s.id, k.date]);
    await tellLeaders(s.teams, `Cancelled: ${s.name} on ${nice(k.date)}.`);
  }
}
/** Puts a skipped date of a series back. */
export async function restoreEntry(key) {
  const k = parse(key);
  await sq(`delete from service_exceptions where church_id = $1 and service_time_id::text = $2 and on_date = $3::date and skipped`, [church(), k.id, k.date]);
}

// ── Team needs ─────────────────────────────────────────────────────────────────────────────────────
/** The dates coming up (eight weeks) that need this person's teams. Volunteers see their own team's; leaders can set the status. */
export async function teamNeeds(me, only = '') {
  const mine = teamIds.filter((t) => (!only || t === only) && onTeam(me, t));
  if (!mine.length) return [];
  const from = today();
  const entries = await calendar(from, addDays(from, 56));
  return entries.flatMap((e) => e.teams.filter((t) => mine.includes(t.team)).map((t) => ({ key: e.key, team: t.team, label: t.label, status: t.status, date: e.date, title: e.title, start: e.start, canSet: leadsTeam(me, t.team) })));
}
/** For admins: every date coming up with a team still needed or in progress. */
export async function unfilled() {
  const from = today();
  return (await calendar(from, addDays(from, 56))).flatMap((e) => e.teams.filter((t) => t.status !== 'filled').map((t) => ({ key: e.key, team: t.team, label: t.label, status: t.status, date: e.date, title: e.title, start: e.start, canSet: true })));
}
/** A team's leader says how filling a date is going: needed, in progress or filled. */
export async function setNeed(me, key, team, status) {
  if (!STATUSES.includes(status)) throw bad(400, 'Pick needed, in progress or filled.');
  if (!leadsTeam(me, team)) throw bad(403, 'Only that team’s leader can change this.');
  const k = parse(key);
  const from = k.kind === 's' ? k.date : today();
  const entry = (await calendar(k.kind === 's' && isDate(k.date) ? k.date : addDays(from, -1), k.kind === 's' && isDate(k.date) ? k.date : addDays(from, 90))).find((e) => e.key === key);
  if (!entry || !entry.teams.some((t) => t.team === team)) throw bad(404, 'That date no longer needs this team.');
  await sq(`insert into team_requirements (church_id, key, team, on_date, status, updated_by) values ($1, $2, $3, $4::date, $5, $6)
            on conflict (church_id, key, team) do update set status = excluded.status, updated_by = excluded.updated_by, updated_at = now()`, [church(), key, team, entry.date, status, me.name || '']);
}
