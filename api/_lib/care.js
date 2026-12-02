// Roles beyond admin / supervisor / volunteer: Pastor and Finance Admin (held alongside anything else), and the
// roles that come from leading: a cell leader leads a cell, a team leader leads a team.
import { sq } from './sb.js';
import { currentOrg } from './store.js';

export const EXTRA_ROLES = ['pastor', 'finance_admin'];
const church = () => currentOrg().uuid;

/** Each person's extra roles at the current church: { p12: ['pastor'], ... }. */
export async function extraRoles() {
  const rows = await sq(`select m.legacy_id as pid, r.role from member_roles r join members m on m.id = r.member_id where r.church_id = $1`, [church()]);
  const out = {};
  for (const r of rows) (out[r.pid] ||= []).push(r.role);
  return out;
}

/** Sets someone's extra roles to exactly this list. */
export async function setExtraRoles(pid, roles) {
  const want = EXTRA_ROLES.filter((r) => roles.includes(r));
  const [m] = await sq('select id from members where church_id = $1 and legacy_id = $2', [church(), pid]);
  if (!m) throw Object.assign(new Error('That person isn’t on the list any more.'), { status: 404 });
  await sq('delete from member_roles where member_id = $1 and not (role = any($2::text[]))', [m.id, want]);
  for (const role of want) await sq('insert into member_roles (church_id, member_id, role) values ($1, $2, $3) on conflict do nothing', [church(), m.id, role]);
}

/** What one person is, for their home screen. */
export async function myRoles(pid) {
  const [r] = await sq(
    `select
       exists (select 1 from member_roles x where x.member_id = m.id and x.role = 'pastor') as pastor,
       exists (select 1 from member_roles x where x.member_id = m.id and x.role = 'finance_admin') as finance,
       exists (select 1 from cell_members c where c.member_id = m.id and c.role = 'leader') as cell_leader,
       exists (select 1 from memberships s where s.member_id = m.id and s.family_id is not null and s.status = 'active') as parent
     from members m where m.church_id = $1 and m.legacy_id = $2`, [church(), pid]);
  return { pastor: !!r?.pastor, finance: !!r?.finance, cellLeader: !!r?.cell_leader, parent: !!r?.parent };
}

// ----- Profile, growth path and Encounter retreats -----
const bad = (status, message) => Object.assign(new Error(message), { status });
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const memberUuid = async (pid) => {
  const [m] = await sq('select id from members where church_id = $1 and legacy_id = $2', [church(), pid]);
  if (!m) throw bad(404, 'That person isn’t on the list any more.');
  return m.id;
};

export const MILESTONES = ['baptism', 'encounter', 'leadership_class'];
const STEP_LABELS = { baptism: 'Baptism', encounter: 'Encounter', leadership_class: 'Leadership Class', serve: 'Serve', lead_cell: 'Lead a cell' };

/** The five steps in order, for one person. Serving and leading a cell come from what they actually do. */
function growthSteps(marks, serving, leadsCell) {
  return ['baptism', 'encounter', 'leadership_class', 'serve', 'lead_cell'].map((id) => {
    const m = marks[id];
    const status = id === 'serve' ? (serving ? 'completed' : '') : id === 'lead_cell' ? (leadsCell ? 'completed' : '') : m?.status || '';
    return { id, label: STEP_LABELS[id], status, date: m?.date || '' };
  });
}

/** Encounter retreats from today on, with how many places are taken and whether this person is going. */
export async function encounters(pid = '', all = false) {
  const rows = await sq(
    `select e.id, e.name, e.starts_on::text as starts, e.ends_on::text as ends, e.location, e.capacity,
            (select count(*)::int from encounter_registrations r where r.event_id = e.id) as taken,
            exists (select 1 from encounter_registrations r join members m on m.id = r.member_id where r.event_id = e.id and m.legacy_id = $2) as mine
     from encounter_events e where e.church_id = $1 and ($3 or e.ends_on >= current_date) order by e.starts_on`, [church(), pid, all]);
  return rows.map((r) => ({ id: r.id, name: r.name, startsOn: r.starts, endsOn: r.ends, location: r.location, capacity: r.capacity, taken: r.taken, mine: !!r.mine }));
}

/** One person's own profile: details, growth path and retreats they can sign up for. */
export async function profileOf(pid, serving) {
  const [m] = await sq(`select id, birthdate::text as birthdate, address, city, state, zip from members where church_id = $1 and legacy_id = $2`, [church(), pid]);
  if (!m) return null;
  const marks = {};
  for (const r of await sq(`select kind, status, on_date::text as date from milestones where member_id = $1`, [m.id])) marks[r.kind] = { status: r.status, date: r.date || '' };
  const [lead] = await sq(`select 1 as x from cell_members where member_id = $1 and role = 'leader' limit 1`, [m.id]);
  return { birthdate: m.birthdate || '', address: m.address, city: m.city, state: m.state, zip: m.zip, growth: growthSteps(marks, serving, !!lead), encounters: await encounters(pid) };
}

export async function saveProfile(pid, body) {
  const t = (v, n) => String(v || '').trim().slice(0, n);
  if (body.birthdate && !isDate(body.birthdate)) throw bad(400, 'Enter your birthday as a date.');
  await sq(`update members set birthdate = $3, address = $4, city = $5, state = $6, zip = $7, updated_at = now() where church_id = $1 and legacy_id = $2`,
    [church(), pid, body.birthdate || null, t(body.address, 120), t(body.city, 60), t(body.state, 20).toUpperCase(), t(body.zip, 10)]);
}

/** Marks a step registered or completed, or clears it (status ''). */
export async function setMilestone(pid, kind, status, date) {
  if (!MILESTONES.includes(kind)) throw bad(400, 'Pick a step.');
  const id = await memberUuid(pid);
  if (!status) return void (await sq('delete from milestones where member_id = $1 and kind = $2', [id, kind]));
  if (!['registered', 'completed'].includes(status)) throw bad(400, 'Pick a status.');
  await sq(`insert into milestones (church_id, member_id, kind, status, on_date) values ($1, $2, $3, $4, $5)
            on conflict (member_id, kind) do update set status = excluded.status, on_date = excluded.on_date, updated_at = now()`,
    [church(), id, kind, status, isDate(date) ? date : null]);
}

/** Every person's steps, for the Growth page: { p12: { baptism: { status, date } } }, and who leads a cell. */
export async function growthBoard() {
  const marks = {};
  for (const r of await sq(`select m.legacy_id as pid, s.kind, s.status, s.on_date::text as date from milestones s join members m on m.id = s.member_id where s.church_id = $1`, [church()])) (marks[r.pid] ||= {})[r.kind] = { status: r.status, date: r.date || '' };
  const leaders = (await sq(`select distinct m.legacy_id as pid from cell_members c join members m on m.id = c.member_id where c.church_id = $1 and c.role = 'leader'`, [church()])).map((r) => r.pid);
  const events = await encounters('', true);
  const going = await sq(`select r.event_id, m.legacy_id as pid, r.attended from encounter_registrations r join members m on m.id = r.member_id where r.church_id = $1`, [church()]);
  return { marks, cellLeaders: leaders, encounters: events.map((e) => ({ ...e, people: going.filter((g) => g.event_id === e.id).map((g) => ({ id: g.pid, attended: !!g.attended })) })) };
}

export async function saveEncounter(body) {
  const name = String(body.name || '').trim().slice(0, 80);
  if (!name) throw bad(400, 'Give the retreat a name.');
  if (!isDate(body.startsOn) || !isDate(body.endsOn) || body.endsOn < body.startsOn) throw bad(400, 'Pick a start date and an end date after it.');
  const cap = Math.max(0, Math.min(5000, Math.floor(Number(body.capacity) || 0)));
  const vals = [church(), name, body.startsOn, body.endsOn, String(body.location || '').trim().slice(0, 120), cap];
  if (body.id) await sq(`update encounter_events set name = $2, starts_on = $3, ends_on = $4, location = $5, capacity = $6, updated_at = now() where church_id = $1 and id = $7`, [...vals, String(body.id)]);
  else await sq(`insert into encounter_events (church_id, name, starts_on, ends_on, location, capacity) values ($1, $2, $3, $4, $5, $6)`, vals);
}

export async function removeEncounter(id) {
  await sq('delete from encounter_events where church_id = $1 and id = $2', [church(), String(id)]);
}

/** Signs someone up for a retreat (their Encounter step becomes "registered"), or takes them off. */
export async function joinEncounter(pid, eventId, going) {
  const id = await memberUuid(pid);
  const [e] = await sq(`select id, capacity, (select count(*)::int from encounter_registrations r where r.event_id = e.id) as taken from encounter_events e where church_id = $1 and id = $2`, [church(), String(eventId)]);
  if (!e) throw bad(404, 'That retreat is no longer listed.');
  if (!going) {
    await sq('delete from encounter_registrations where event_id = $1 and member_id = $2', [e.id, id]);
    await sq(`delete from milestones m where member_id = $1 and kind = 'encounter' and status = 'registered' and not exists (select 1 from encounter_registrations r where r.member_id = $1)`, [id]);
    return;
  }
  if (e.capacity && e.taken >= e.capacity) throw bad(409, 'That retreat is full.');
  await sq('insert into encounter_registrations (church_id, event_id, member_id) values ($1, $2, $3) on conflict do nothing', [church(), e.id, id]);
  await sq(`insert into milestones (church_id, member_id, kind, status) values ($1, $2, 'encounter', 'registered') on conflict do nothing`, [church(), id]);
}

/** After the retreat: marks who came. Coming completes their Encounter step. */
export async function encounterAttended(pid, eventId, attended) {
  const id = await memberUuid(pid);
  const [e] = await sq(`update encounter_registrations r set attended = $3 from encounter_events e where e.id = r.event_id and r.church_id = $1 and r.event_id = $2 and r.member_id = $4 returning e.ends_on::text as ends`, [church(), String(eventId), !!attended, id]);
  if (!e) throw bad(404, 'That sign-up is no longer here.');
  await sq(`insert into milestones (church_id, member_id, kind, status, on_date) values ($1, $2, 'encounter', $3, $4)
            on conflict (member_id, kind) do update set status = excluded.status, on_date = excluded.on_date, updated_at = now()`,
    [church(), id, attended ? 'completed' : 'registered', attended ? e.ends : null]);
}
