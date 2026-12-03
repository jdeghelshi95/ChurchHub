// Cell meeting spaces: a cell's leader reserves a room for their Bible study, for up to two hours.
// The database enforces the rules too (bookable room, open weekday, capacity, no overlap).
import { randomUUID } from 'node:crypto';
import { sq, tx } from './sb.js';
import { currentOrg } from './store.js';
import { rooms } from './calendar.js';

const church = () => currentOrg().uuid;
const tz = () => currentOrg().timezone || 'America/New_York';
const bad = (status, message) => Object.assign(new Error(message), { status });
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const isSlot = (s) => /^([01]\d|2[0-3]):(00|30)$/.test(String(s || ''));
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const dow = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: tz() }).format(new Date());
export const MAX_MINUTES = 120;

export const blockedDays = async () => (await sq('select cell_blocked_days as d from churches where id = $1', [church()]))[0]?.d || [5, 6, 0];
export async function setBlockedDays(days) {
  const clean = [...new Set((Array.isArray(days) ? days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  if (clean.length === 7) throw bad(400, 'Leave at least one day open.');
  await sq('update churches set cell_blocked_days = $2 where id = $1', [church(), clean]);
}

/** The cells this person may book for: the ones they lead, or every cell for an admin. */
async function myCells(pid, admin) {
  return sq(`select c.id, c.name from cells c where c.church_id = $1 and c.active and ($3 or exists (
      select 1 from cell_members cm join members m on m.id = cm.member_id where cm.cell_id = c.id and cm.role = 'leader' and m.legacy_id = $2)) order by lower(c.name)`, [church(), pid, !!admin]);
}

const bookingRow = (b) => ({ id: b.id, roomId: b.room_id, room: b.room, cellId: b.cell_id, cell: b.cell, date: b.date, start: b.start, end: b.end, expected: b.expected, weekly: !!b.series_id, seriesId: b.series_id || '' });
const SELECT = `select b.id, b.room_id, r.name as room, b.cell_id, c.name as cell, b.on_date::text as date, to_char(b.start_time, 'HH24:MI') as start, to_char(b.end_time, 'HH24:MI') as "end", b.expected, b.series_id
                from room_bookings b join rooms r on r.id = b.room_id join cells c on c.id = b.cell_id`;

/** What the Reserve a Space page needs: bookable rooms, closed weekdays, this person's cells and their upcoming bookings. */
export async function spaces(pid, admin) {
  const cells = await myCells(pid, admin);
  const mine = cells.length ? await sq(`${SELECT} where b.church_id = $1 and b.on_date >= $2::date and b.cell_id = any($3::uuid[]) order by b.on_date, b.start_time limit 200`, [church(), today(), cells.map((c) => c.id)]) : [];
  const all = await rooms();
  return { rooms: admin ? all : all.filter((r) => r.bookable), blockedDays: await blockedDays(), cells, bookings: mine.map(bookingRow), maxMinutes: MAX_MINUTES, today: today(), admin: !!admin };
}

/** The times already taken in a room on a date. Only the times: not which cell. */
export async function takenOn(roomId, date) {
  if (!isDate(date)) return [];
  return (await sq(`select id, to_char(start_time, 'HH24:MI') as start, to_char(end_time, 'HH24:MI') as "end" from room_bookings where church_id = $1 and room_id::text = $2 and on_date = $3::date order by start_time`, [church(), String(roomId), date]));
}

async function check(pid, admin, body, date) {
  if (!isDate(date) || date < today()) throw bad(400, 'Pick a date from today on.');
  if (!isSlot(body.start) || !isSlot(body.end)) throw bad(400, 'Pick times on the hour or half hour.');
  const length = mins(body.end) - mins(body.start);
  if (length <= 0) throw bad(400, 'The end time is before the start.');
  if (length > MAX_MINUTES) throw bad(400, 'A space can be reserved for up to 2 hours.');
  if ((await blockedDays()).includes(dow(date))) throw bad(400, 'Cells can’t reserve a space on that day of the week.');
  const [room] = await sq('select id, name, capacity, bookable from rooms where church_id = $1 and id::text = $2', [church(), String(body.roomId || '')]);
  if (!room || !room.bookable) throw bad(400, 'That space can’t be reserved for cells.');
  const expected = Math.max(0, Math.floor(Number(body.expected) || 0));
  if (room.capacity > 0 && expected > room.capacity) throw bad(400, `${room.name} holds ${room.capacity} people.`);
  const cell = (await myCells(pid, admin)).find((c) => c.id === String(body.cellId || ''));
  if (!cell) throw bad(403, 'You can reserve a space for a cell you lead.');
  return { room, cell, expected };
}
const friendly = (e, date) => { if (e.code === 'P0002') return bad(409, `That space is already reserved then${date ? ` on ${date}` : ''}.`); if (e.code === 'P0001') return bad(400, e.message); return e; };

/** Reserves a space once, or every week until a last date. If any week is taken, nothing is reserved. */
export async function book(pid, admin, body) {
  const first = String(body.date || '');
  const { room, cell, expected } = await check(pid, admin, body, first);
  const dates = [first];
  if (body.weekly) {
    if (!isDate(body.until) || body.until < first) throw bad(400, 'Pick the last date for a weekly reservation.');
    for (let d = addDays(first, 7); d <= body.until && dates.length < 26; d = addDays(d, 7)) dates.push(d);
  }
  const [me] = await sq('select id from members where church_id = $1 and legacy_id = $2', [church(), pid]);
  const series = dates.length > 1 ? randomUUID() : null;
  let at = '';
  try {
    await tx(async (c) => {
      for (const d of dates) { at = d; await c.q(`insert into room_bookings (church_id, room_id, cell_id, booked_by, on_date, start_time, end_time, expected, series_id) values ($1, $2, $3, $4, $5::date, $6::time, $7::time, $8, $9)`, [church(), room.id, cell.id, me?.id || null, d, body.start, body.end, expected, series]); }
    });
  } catch (e) { throw friendly(e, dates.length > 1 ? at : ''); }
  return dates.length;
}

async function mine(pid, admin, id) {
  const [b] = await sq('select id, cell_id, series_id, on_date::text as date from room_bookings where church_id = $1 and id::text = $2', [church(), String(id || '')]);
  if (!b || !(await myCells(pid, admin)).some((c) => c.id === b.cell_id)) throw bad(404, 'That reservation isn’t yours to change.');
  return b;
}
/** Changes one reservation's space, date, time or headcount. */
export async function editBooking(pid, admin, body) {
  const b = await mine(pid, admin, body.id);
  const { room, cell, expected } = await check(pid, admin, body, String(body.date || ''));
  try { await sq(`update room_bookings set room_id = $2, cell_id = $3, on_date = $4::date, start_time = $5::time, end_time = $6::time, expected = $7, updated_at = now() where id = $1`, [b.id, room.id, cell.id, body.date, body.start, body.end, expected]); } catch (e) { throw friendly(e); }
}
/** Cancels a reservation (or it and the weeks after it). The time opens up straight away. */
export async function cancelBooking(pid, admin, id, following = false) {
  const b = await mine(pid, admin, id);
  if (following && b.series_id) await sq('delete from room_bookings where church_id = $1 and series_id = $2 and on_date >= $3::date', [church(), b.series_id, b.date]);
  else await sq('delete from room_bookings where id = $1', [b.id]);
}

/** For admins: every reservation coming up. */
export async function allBookings() {
  return (await sq(`${SELECT} where b.church_id = $1 and b.on_date >= $2::date order by b.on_date, b.start_time limit 300`, [church(), today()])).map(bookingRow);
}
/** Where each cell met in a given week, so a weekly report lines up with its room. */
export async function placesFor(cellIds, weeks) {
  if (!cellIds.length || !weeks.length) return {};
  const rows = await sq(`select b.cell_id, r.name, b.on_date::text as date, to_char(b.start_time, 'HH24:MI') as start, (b.on_date - extract(dow from b.on_date)::int)::text as week from room_bookings b join rooms r on r.id = b.room_id
                         where b.church_id = $1 and b.cell_id = any($2::uuid[]) and (b.on_date - extract(dow from b.on_date)::int) = any($3::date[]) order by b.on_date`, [church(), cellIds, weeks]);
  return Object.fromEntries(rows.map((r) => [`${r.cell_id}|${r.week}`, { room: r.name, date: r.date, start: r.start }]));
}
