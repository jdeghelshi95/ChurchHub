// Cells (small groups), the weekly sermon, and the Leadership Panel a cell leader works from.
import { sq } from './sb.js';
import { currentOrg } from './store.js';
import { today, careBoard, addNote } from './attendance.js';
import { placesFor } from './spaces.js';

const church = () => currentOrg().uuid;
const bad = (status, message) => Object.assign(new Error(message), { status });
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const uuidOf = async (pid) => (await sq('select id from members where church_id = $1 and legacy_id = $2', [church(), pid]))[0]?.id || null;
/** The Sunday that starts the week a date falls in. */
export const weekOf = (date = today()) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); };

/** A cell's leaders look after its members: that's who hears when one of them goes absent. */
async function syncAssignments() {
  await sq(`delete from leader_assignments where church_id = $1 and kind = 'cell'`, [church()]);
  await sq(`insert into leader_assignments (church_id, member_id, leader_id, kind)
            select m.church_id, m.member_id, l.member_id, 'cell' from cell_members m join cell_members l on l.cell_id = m.cell_id and l.role = 'leader' and l.member_id <> m.member_id
            where m.church_id = $1 on conflict do nothing`, [church()]);
}

async function cellList(onlyLedBy = null) {
  const cells = await sq(`select c.id, c.name, c.meets from cells c where c.church_id = $1 and c.active
                          and ($2::uuid is null or exists (select 1 from cell_members x where x.cell_id = c.id and x.member_id = $2 and x.role = 'leader')) order by lower(c.name)`, [church(), onlyLedBy]);
  const members = await sq(`select cm.cell_id, m.legacy_id as pid, m.first_name || ' ' || m.last_name as name, m.phone, cm.role from cell_members cm join members m on m.id = cm.member_id where cm.church_id = $1 order by lower(m.last_name), lower(m.first_name)`, [church()]);
  return cells.map((c) => ({ id: c.id, name: c.name, meets: c.meets, people: members.filter((m) => m.cell_id === c.id).map((m) => ({ id: m.pid, name: m.name.trim(), phone: m.phone || '', leader: m.role === 'leader' })) }));
}

const sermonRow = (s) => s && ({ weekOf: s.week, title: s.title, scripture: s.scripture, video: s.video, study: s.study });
async function sermons(limit = 8) {
  return (await sq(`select week_of::text as week, title, scripture, video, study from sermons where church_id = $1 order by week_of desc limit $2`, [church(), limit])).map(sermonRow);
}

async function reports(cellIds, limit = 60) {
  if (!cellIds.length) return [];
  const rows = await sq(`select r.id, r.cell_id, r.week_of::text as week, r.guests, r.offering_cents, r.notes,
                           (select count(*)::int from cell_attendance a where a.report_id = r.id and a.present) as present,
                           (select count(*)::int from cell_attendance a where a.report_id = r.id) as total
                         from cell_reports r where r.church_id = $1 and r.cell_id = any($2::uuid[]) order by r.week_of desc limit $3`, [church(), cellIds, limit]);
  const here = await sq(`select a.report_id, m.legacy_id as pid from cell_attendance a join members m on m.id = a.member_id where a.church_id = $1 and a.present and a.report_id = any($2::uuid[])`, [church(), rows.map((r) => r.id)]);
  // Where the cell met that week, when it reserved a space.
  const places = await placesFor(cellIds, [...new Set(rows.map((r) => r.week))]);
  return rows.map((r) => ({ place: places[`${r.cell_id}|${r.week}`]?.room || '', cellId: r.cell_id, weekOf: r.week, guests: r.guests, offering: r.offering_cents / 100, notes: r.notes, present: r.present, total: r.total, here: here.filter((h) => h.report_id === r.id).map((h) => h.pid) }));
}

/** For admins: every cell with its people and reports, and the sermons. */
export async function cellsBoard() {
  const cells = await cellList();
  return { cells, reports: await reports(cells.map((c) => c.id)), sermons: await sermons(), week: weekOf() };
}

export async function saveCell(body) {
  const name = String(body.name || '').trim().slice(0, 60);
  if (!name) throw bad(400, 'Give the cell a name.');
  const meets = String(body.meets || '').trim().slice(0, 120);
  try {
    if (body.id) await sq('update cells set name = $3, meets = $4, updated_at = now() where church_id = $1 and id = $2', [church(), String(body.id), name, meets]);
    else await sq('insert into cells (church_id, name, meets) values ($1, $2, $3)', [church(), name, meets]);
  } catch (e) { if (/unique|duplicate/i.test(e.message)) throw bad(409, 'There is already a cell with that name.'); throw e; }
}
export async function removeCell(id) {
  await sq('delete from cells where church_id = $1 and id = $2', [church(), String(id)]);
  await syncAssignments();
}
/** Puts someone in a cell as its leader or a member, or takes them out (role ''). */
export async function setCellMember(cellId, pid, role) {
  const m = await uuidOf(pid);
  const [c] = await sq('select id from cells where church_id = $1 and id = $2', [church(), String(cellId)]);
  if (!m || !c) throw bad(404, 'That cell or person is no longer here.');
  if (!role) await sq('delete from cell_members where cell_id = $1 and member_id = $2', [c.id, m]);
  else if (!['leader', 'member'].includes(role)) throw bad(400, 'Pick leader or member.');
  else await sq(`insert into cell_members (church_id, cell_id, member_id, role) values ($1, $2, $3, $4) on conflict (cell_id, member_id) do update set role = excluded.role`, [church(), c.id, m, role]);
  await syncAssignments();
}

export async function saveSermon(body) {
  const title = String(body.title || '').trim().slice(0, 120);
  if (!title) throw bad(400, 'Give the sermon a title.');
  const week = weekOf(isDate(body.weekOf) ? body.weekOf : today());
  const t = (v, n) => String(v || '').trim().slice(0, n);
  await sq(`insert into sermons (church_id, week_of, title, scripture, video, study) values ($1, $2::date, $3, $4, $5, $6)
            on conflict (church_id, week_of) do update set title = excluded.title, scripture = excluded.scripture, video = excluded.video, study = excluded.study, updated_at = now()`,
    [church(), week, title, t(body.scripture, 200), t(body.video, 300), t(body.study, 8000)]);
}

/** A cell leader's panel: their cells, each person's standing, this week's sermon, reports and numbers. */
export async function panel(pid, emptyOk = false) {
  const me = await uuidOf(pid);
  const cells = me ? await cellList(me) : [];
  if (!cells.length) return emptyOk ? { week: weekOf(), sermon: (await sermons(1))[0] || null, cells: [] } : null;
  const board = await careBoard();
  const reps = await reports(cells.map((c) => c.id), 24);
  const week = weekOf();
  return {
    week,
    sermon: (await sermons(1))[0] || null,
    cells: cells.map((c) => {
      const mine = reps.filter((r) => r.cellId === c.id);
      const last4 = mine.slice(0, 4);
      return {
        ...c,
        people: c.people.map((p) => ({ ...p, standing: board.standing[p.id] || null, notes: (board.notes[p.id] || []).slice(0, 3) })),
        report: mine.find((r) => r.weekOf === week) || null,
        reports: mine.slice(0, 8),
        stats: { members: c.people.length, average: last4.length ? Math.round(last4.reduce((n, r) => n + r.present, 0) / last4.length) : null, guests: last4.reduce((n, r) => n + r.guests, 0), offering: last4.reduce((n, r) => n + r.offering, 0), needCare: c.people.filter((p) => board.standing[p.id] && board.standing[p.id].state !== 'ok').length },
      };
    }),
  };
}

const leads = async (pid, cellId) => !!(await sq(`select 1 as x from cell_members cm join members m on m.id = cm.member_id where cm.church_id = $1 and cm.cell_id = $2 and m.legacy_id = $3 and cm.role = 'leader'`, [church(), String(cellId), pid]))[0];

/** This week's cell report: who came, guests, offering and notes. Sending it again replaces it. */
export async function saveReport(pid, body) {
  if (!(await leads(pid, body.cellId))) throw bad(403, 'Only the cell’s leader can send its report.');
  const week = weekOf(isDate(body.weekOf) ? body.weekOf : today());
  if (week > weekOf()) throw bad(400, 'That week hasn’t happened yet.');
  const guests = Math.max(0, Math.min(500, Math.floor(Number(body.guests) || 0)));
  const cents = Math.max(0, Math.min(100000000, Math.round((Number(body.offering) || 0) * 100)));
  const [r] = await sq(`insert into cell_reports (church_id, cell_id, week_of, guests, offering_cents, notes) values ($1, $2, $3::date, $4, $5, $6)
                        on conflict (cell_id, week_of) do update set guests = excluded.guests, offering_cents = excluded.offering_cents, notes = excluded.notes, updated_at = now() returning id`,
    [church(), String(body.cellId), week, guests, cents, String(body.notes || '').trim().slice(0, 2000)]);
  const present = new Set(Array.isArray(body.present) ? body.present.map(String) : []);
  const members = await sq(`select cm.member_id, m.legacy_id as pid from cell_members cm join members m on m.id = cm.member_id where cm.cell_id = $1`, [String(body.cellId)]);
  await sq('delete from cell_attendance where report_id = $1', [r.id]);
  for (const m of members) await sq('insert into cell_attendance (church_id, report_id, member_id, present) values ($1, $2, $3, $4)', [church(), r.id, m.member_id, present.has(m.pid)]);
}

/** A follow-up note from a cell leader, about someone in a cell they lead. */
export async function leaderNote(pid, personId, method, note) {
  const [ok] = await sq(`select 1 as x from cell_members l join cell_members m on m.cell_id = l.cell_id join members lm on lm.id = l.member_id join members mm on mm.id = m.member_id
                         where l.church_id = $1 and l.role = 'leader' and lm.legacy_id = $2 and mm.legacy_id = $3`, [church(), pid, personId]);
  if (!ok) throw bad(403, 'You can add notes for people in the cells you lead.');
  await addNote(personId, pid, method, note);
}
