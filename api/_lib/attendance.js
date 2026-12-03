// Service attendance and the absence tracker. One service per date. The service's diáconos, and leaders
// scheduled that day, take the roll; finishing it updates everyone's standing and tells their leaders.
import { sq } from './sb.js';
import { currentOrg, read } from './store.js';
import { GROUP, TEAM_OF } from '../../shared/roles.js';

const church = () => currentOrg().uuid;
const bad = (status, message) => Object.assign(new Error(message), { status });
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: currentOrg().timezone || 'America/New_York' }).format(new Date());
const daysAgo = (n) => { const d = new Date(today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const kindOf = (date) => (new Date(date + 'T12:00:00Z').getUTCDay() === 0 ? 'sunday' : 'midweek');
export const SERVICE_KINDS = [{ id: 'sunday', label: 'Sunday services' }, { id: 'midweek', label: 'Midweek services' }];

/** The dates this person may take attendance for: admins and pastors any recent service; others the days they serve. */
export async function markableDates(me, roles) {
  const all = me.access === 'admin' || roles.pastor;
  const from = daysAgo(all ? 56 : 7), now = today();
  const dates = new Set();
  for (const mo of Object.values((await read('months.json')) || {})) for (const s of mo.services || []) {
    if (s.date < from || s.date > now) continue;
    if (all || Object.entries(s.slots || {}).some(([role, id]) => id === me.id && (me.access || TEAM_OF[GROUP[role]] === 'diaconado'))) dates.add(s.date);
  }
  if (all) {
    dates.add(now);
    for (const r of await sq(`select service_date::text as d from events where church_id = $1 and takes_attendance and service_date >= $2::date`, [church(), from])) dates.add(r.d);
  }
  return [...dates].sort().reverse();
}

async function openService(date) {
  const [e] = await sq(
    `insert into events (church_id, name, starts_at, ends_at, service_date, service_kind, takes_attendance)
     values ($1, 'Service', ($2::date + time '09:00') at time zone $3, ($2::date + 1)::timestamp at time zone $3, $2::date, $4, true)
     on conflict (church_id, service_date) do update set takes_attendance = true, service_kind = excluded.service_kind returning id`,
    [church(), date, currentOrg().timezone || 'America/New_York', kindOf(date)]);
  return e.id;
}

/** Everyone at the church with how they're marked for that date. */
export async function roster(date) {
  if (!isDate(date)) throw bad(400, 'Pick a service date.');
  const [e] = await sq(`select id, attendance_closed_at from events where church_id = $1 and service_date = $2::date`, [church(), date]);
  const rows = await sq(
    `select m.legacy_id as id, m.first_name, m.last_name, a.status, a.service_time_id as service from members m
     left join service_attendance a on a.member_id = m.id and a.event_id = $2
     where m.church_id = $1 and m.legacy_id is not null order by lower(m.last_name), lower(m.first_name)`, [church(), e?.id || null]);
  // That day's services, so each mark can say which one the person was at.
  const services = await sq(`select t.id, coalesce(x.name, t.name) as name, to_char(coalesce(x.start_time, t.start_time), 'HH24:MI') as start from service_times t
      left join service_exceptions x on x.service_time_id = t.id and x.on_date = $2::date
     where t.church_id = $1 and t.active and t.kind = 'service' and t.day_of_week = extract(dow from $2::date) and (t.starts_on is null or t.starts_on <= $2::date) and (t.until is null or t.until >= $2::date)
       and not coalesce(x.skipped, false) order by 3`, [church(), date]);
  return { date, closed: !!e?.attendance_closed_at, services, people: rows.map((r) => ({ id: r.id, name: `${r.first_name} ${r.last_name}`.trim(), status: r.status || '', service: r.status ? r.service || '' : '' })) };
}

/** Marks one person present or excused, or clears the mark (status ''). */
export async function mark(date, pid, status, byUser = null, serviceId = '') {
  if (!isDate(date) || date > today()) throw bad(400, 'Pick a service date that has happened.');
  if (!['', 'present', 'excused'].includes(status)) throw bad(400, 'Pick present or excused.');
  const [m] = await sq('select id from members where church_id = $1 and legacy_id = $2', [church(), pid]);
  if (!m) throw bad(404, 'That person isn’t on the list any more.');
  const ev = await openService(date);
  if (!status) await sq('delete from service_attendance where event_id = $1 and member_id = $2', [ev, m.id]);
  else await sq(`insert into service_attendance (church_id, event_id, member_id, status, marked_by, service_time_id) values ($1, $2, $3, $4, $5, (select id from service_times where church_id = $1 and id::text = $6))
                 on conflict (event_id, member_id) do update set status = excluded.status, marked_by = excluded.marked_by, service_time_id = excluded.service_time_id, updated_at = now()`, [church(), ev, m.id, status, byUser, String(serviceId || '')]);
  const [e] = await sq('select attendance_closed_at as c from events where id = $1', [ev]);
  if (e.c) await recompute();
}

/** Finishes the roll for a date: from here on, anyone not marked counts as having missed it. */
export async function finish(date, done = true) {
  if (!isDate(date) || date > today()) throw bad(400, 'Pick a service date that has happened.');
  const ev = await openService(date);
  await sq('update events set attendance_closed_at = $2 where id = $1', [ev, done ? new Date().toISOString() : null]);
  return recompute();
}

export async function rules() {
  const [s] = await sq('select attendance_weeks as weeks, green_percent as green, yellow_percent as yellow from church_settings where church_id = $1', [church()]);
  return s || { weeks: 8, green: 75, yellow: 50 };
}
export async function setRules(body) {
  const n = (v, lo, hi, d) => Math.max(lo, Math.min(hi, Math.floor(Number(v)) || d));
  const weeks = n(body.weeks, 2, 52, 8), green = n(body.green, 1, 100, 75), yellow = Math.min(green, n(body.yellow, 0, 100, 50));
  await sq(`insert into church_settings (church_id, attendance_weeks, green_percent, yellow_percent) values ($1, $2, $3, $4)
            on conflict (church_id) do update set attendance_weeks = excluded.attendance_weeks, green_percent = excluded.green_percent, yellow_percent = excluded.yellow_percent, updated_at = now()`, [church(), weeks, green, yellow]);
}

/** Works out where everyone stands from the finished services. Returns { pid: { state, missed, last, since, percent, tone } }. */
async function standings() {
  const [services, marks, members, r] = await Promise.all([
    sq(`select id, service_date::text as d, service_kind as k from events where church_id = $1 and attendance_closed_at is not null and service_date <= $2::date order by service_date desc limit 60`, [church(), today()]),
    sq(`select a.event_id, a.member_id, a.status from service_attendance a join events e on e.id = a.event_id where a.church_id = $1 and e.attendance_closed_at is not null`, [church()]),
    sq(`select id, legacy_id as pid, first_name, last_name, created_at::date::text as joined, expected_services as expected from members where church_id = $1 and legacy_id is not null`, [church()]),
    rules(),
  ]);
  const got = new Map(marks.map((m) => [m.event_id + m.member_id, m.status]));
  const windowFrom = daysAgo(r.weeks * 7);
  const out = {};
  for (const m of members) {
    // New members aren't counted for services before they joined; a service they aren't expected at doesn't count either.
    const mine = services.filter((s) => s.d >= m.joined && (!m.expected?.length || m.expected.includes(s.k)))
      .map((s) => ({ d: s.d, status: got.get(s.id + m.id) || 'missed' })).filter((s) => s.status !== 'excused');
    let run = 0;
    while (run < mine.length && mine[run].status === 'missed') run++;
    const missed6 = mine.slice(0, 6).filter((s) => s.status === 'missed').length;
    const state = run >= 3 || (run > 0 && missed6 >= 4) ? 'absent' : run === 2 ? 'watch' : 'ok';
    const inWindow = mine.filter((s) => s.d >= windowFrom);
    const percent = inWindow.length ? Math.round((inWindow.filter((s) => s.status === 'present').length / inWindow.length) * 100) : null;
    out[m.pid] = { uuid: m.id, name: `${m.first_name} ${m.last_name}`.trim(), state, missed: run, last: mine.find((s) => s.status === 'present')?.d || '', since: run ? mine[run - 1].d : '',
      percent, tone: percent === null ? '' : percent >= r.green ? 'green' : percent >= r.yellow ? 'yellow' : 'red' };
  }
  return out;
}

/** Saves everyone's standing, records a finished run when someone returns, and tells leaders about anyone newly absent. */
export async function recompute() {
  const now = await standings();
  const before = new Map((await sq(`select member_id, state, missed_in_a_row as missed, since::text as since from absence_status where church_id = $1`, [church()])).map((r) => [r.member_id, r]));
  for (const s of Object.values(now)) {
    const old = before.get(s.uuid);
    if (old && old.state === s.state && old.missed === s.missed) continue;
    await sq(`insert into absence_status (church_id, member_id, state, missed_in_a_row, last_attended, since) values ($1, $2, $3, $4, $5, $6)
              on conflict (member_id) do update set state = excluded.state, missed_in_a_row = excluded.missed_in_a_row, last_attended = excluded.last_attended, since = excluded.since, updated_at = now()`,
      [church(), s.uuid, s.state, s.missed, s.last || null, s.since || null]);
    // Back after a run of misses: the run resets by itself and stays in their history.
    if (old && old.state !== 'ok' && s.missed === 0 && s.last) await sq(`insert into absence_history (church_id, member_id, missed, started_on, returned_on) values ($1, $2, $3, $4, $5)`, [church(), s.uuid, old.missed, old.since || null, s.last]);
    if (s.state === 'absent' && old?.state !== 'absent') await notifyLeaders(s.uuid, 'absent', `${s.name} has missed ${s.missed} service${s.missed === 1 ? '' : 's'} in a row${s.last ? ` (last attended ${s.last})` : ''}. Please follow up.`);
  }
  return now;
}

/** The leaders who look after someone: the ones assigned to them, else the pastors, else the admins. */
async function leadersOf(memberUuid) {
  let rows = await sq(`select m.id, m.email from leader_assignments l join members m on m.id = l.leader_id where l.member_id = $1`, [memberUuid]);
  if (!rows.length) rows = await sq(`select m.id, m.email from member_roles r join members m on m.id = r.member_id where r.church_id = $1 and r.role = 'pastor'`, [church()]);
  if (!rows.length) {
    const admins = ((await read('people.json')) || []).filter((p) => p.access === 'admin').map((p) => p.id);
    rows = await sq(`select id, email from members where church_id = $1 and legacy_id = any($2::text[])`, [church(), admins]);
  }
  return rows.filter((r) => r.id !== memberUuid);
}

/** In the app, and by email when the church mailbox is set up. */
async function notifyLeaders(aboutUuid, kind, body) {
  const to = await leadersOf(aboutUuid);
  for (const l of to) {
    const [n] = await sq(`insert into notifications (church_id, recipient_id, about_id, kind, body) values ($1, $2, $3, $4, $5) returning id`, [church(), l.id, aboutUuid, kind, body]);
    if (!l.email || !process.env.SMTP_PASS || process.env.AUTH_TEST === '1') continue;
    try {
      const { createTransport } = await import('nodemailer');
      const port = Number(process.env.SMTP_PORT || 465);
      const mail = createTransport({ host: process.env.SMTP_HOST || 'smtp.hostinger.com', port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
      await mail.sendMail({ from: process.env.SMTP_FROM || `ChurchOps <${process.env.SMTP_USER}>`, to: l.email, subject: 'Follow-up needed', text: `${body}\n\nOpen ChurchOps to see their details and add a follow-up note.` });
      await sq('update notifications set emailed_at = now() where id = $1', [n.id]);
    } catch (e) { console.warn('follow-up email not sent', e.code || '', e.message); }
  }
}

/** A person's own notifications, newest first. */
export async function notificationsFor(pid) {
  return (await sq(`select n.id, n.kind, n.body, n.created_at as at, n.read_at is null as unread from notifications n join members m on m.id = n.recipient_id
                    where n.church_id = $1 and m.legacy_id = $2 order by n.created_at desc limit 20`, [church(), pid])).map((n) => ({ id: n.id, kind: n.kind, body: n.body, at: new Date(n.at).toISOString(), unread: !!n.unread }));
}
export async function readNotifications(pid) {
  await sq(`update notifications n set read_at = now() from members m where m.id = n.recipient_id and n.church_id = $1 and m.legacy_id = $2 and n.read_at is null`, [church(), pid]);
}

/** For admins: everyone's standing, plus the follow-up list with assigned leaders, notes and past runs. */
export async function careBoard() {
  const now = await standings();
  const [assign, notes, history, expected] = await Promise.all([
    sq(`select m.legacy_id as pid, l.legacy_id as leader from leader_assignments a join members m on m.id = a.member_id join members l on l.id = a.leader_id where a.church_id = $1`, [church()]),
    sq(`select n.id, m.legacy_id as pid, a.first_name || ' ' || a.last_name as author, n.method, n.note, n.on_date::text as date from follow_up_notes n join members m on m.id = n.member_id left join members a on a.id = n.author_id where n.church_id = $1 order by n.on_date desc, n.created_at desc limit 500`, [church()]),
    sq(`select m.legacy_id as pid, h.missed, h.started_on::text as started, h.returned_on::text as returned from absence_history h join members m on m.id = h.member_id where h.church_id = $1 order by h.returned_on desc limit 500`, [church()]),
    sq(`select legacy_id as pid, expected_services as expected from members where church_id = $1 and legacy_id is not null and cardinality(expected_services) > 0`, [church()]),
  ]);
  const by = (rows, f) => rows.reduce((o, r) => ((o[r.pid] ||= []).push(f(r)), o), {});
  return {
    rules: await rules(),
    standing: Object.fromEntries(Object.entries(now).map(([pid, { uuid, name, ...s }]) => [pid, s])),
    leaders: by(assign, (r) => r.leader),
    notes: by(notes, (r) => ({ id: r.id, author: (r.author || '').trim(), method: r.method, note: r.note, date: r.date })),
    history: by(history, (r) => ({ missed: r.missed, started: r.started || '', returned: r.returned })),
    expected: Object.fromEntries(expected.map((r) => [r.pid, r.expected])),
  };
}

const uuidOf = async (pid) => (await sq('select id from members where church_id = $1 and legacy_id = $2', [church(), pid]))[0]?.id || null;

export async function assignLeader(pid, leaderPid, on) {
  const [m, l] = [await uuidOf(pid), await uuidOf(leaderPid)];
  if (!m || !l || m === l) throw bad(400, 'Pick a leader for this person.');
  if (on) await sq(`insert into leader_assignments (church_id, member_id, leader_id, kind) values ($1, $2, $3, 'pastor') on conflict do nothing`, [church(), m, l]);
  else await sq('delete from leader_assignments where member_id = $1 and leader_id = $2', [m, l]);
}

export async function addNote(pid, authorPid, method, note) {
  if (!['called', 'texted', 'visited', 'other'].includes(method)) throw bad(400, 'Pick how you reached out.');
  const m = await uuidOf(pid);
  if (!m) throw bad(404, 'That person isn’t on the list any more.');
  await sq(`insert into follow_up_notes (church_id, member_id, author_id, method, note, on_date) values ($1, $2, $3, $4, $5, $6::date)`, [church(), m, await uuidOf(authorPid), method, String(note || '').trim().slice(0, 1000), today()]);
}

/** Which services someone is expected at. None picked means every service. */
export async function setExpected(pid, kinds) {
  const want = SERVICE_KINDS.map((k) => k.id).filter((k) => kinds.includes(k));
  await sq('update members set expected_services = $3::text[], updated_at = now() where church_id = $1 and legacy_id = $2', [church(), pid, want.length === SERVICE_KINDS.length ? [] : want]);
  await recompute();
}
