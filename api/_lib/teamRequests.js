// Requests to join a serving team. A volunteer asks to join a team (Production, Ushers & hospitality, Kids, Band);
// a leader approves it and assigns their role on the team (FOH, Greeter, Teacher...), or declines.
import { sq } from './sb.js';
import { currentOrg, updateJson } from './store.js';
import { GROUP, GROUP_LABEL, TEAM_OF } from '../../shared/roles.js';

const GROUPS = [...new Set(Object.values(GROUP))];
const groupsOf = (team) => GROUPS.filter((g) => TEAM_OF[g] === team);
export const TEAM_LIST = [
  { id: 'production', label: 'Production' },
  { id: 'diaconado', label: 'Ushers & hospitality' },
  { id: 'kids', label: 'Kids Ministry' },
  { id: 'band', label: 'Band' },
];
const KIDS_ROLES = [['teacher', 'Teacher'], ['assistant', 'Assistant'], ['checkin', 'Check-in desk'], ['lead', 'Leader']];
export const isTeam = (t) => TEAM_LIST.some((x) => x.id === t);
export const teamLabel = (t) => TEAM_LIST.find((x) => x.id === t)?.label || t;
/** The roles a leader can assign on a team. Band has none to pick: the leader types the person's part. */
export const rolesOf = (team) => (team === 'kids' ? KIDS_ROLES.map(([id, label]) => ({ id, label })) : groupsOf(team).map((g) => ({ id: g, label: GROUP_LABEL[g] || g })));
const church = () => currentOrg().uuid;

/** Whether someone serves on a team, and as what. */
export function serving(p, team) {
  if (team === 'kids') return p.kids ? [KIDS_ROLES.find(([id]) => id === p.kids.role)?.[1] || 'Kids Team'] : [];
  if (team === 'band') return p.band ? [p.band.part || 'Band'] : [];
  return groupsOf(team).filter((g) => p.roles?.[g]).map((g) => GROUP_LABEL[g] || g);
}

/** Puts someone on a team in a role, or takes them off the team altogether. */
export function onTeam(p, team, join, role = '') {
  p.roles = p.roles || {};
  if (team === 'kids') { if (join) p.kids = { role: KIDS_ROLES.some(([id]) => id === role) ? role : p.kids?.role || 'assistant' }; else delete p.kids; }
  else if (team === 'band') { if (join) p.band = { role: p.band?.role || 'member', part: String(role || p.band?.part || '').slice(0, 40) }; else delete p.band; }
  else if (join) { if (groupsOf(team).includes(role)) p.roles[role] = p.roles[role] || '1111'; }
  else for (const g of groupsOf(team)) delete p.roles[g];
}

/** The teams a person has asked to join. */
export async function requestedBy(pid) {
  const rows = await sq(`select r.team from team_requests r join members m on m.id = r.member_id where r.church_id = $1 and m.legacy_id = $2`, [church(), pid]);
  return new Set(rows.map((r) => r.team));
}

export async function request(pid, team) {
  await sq(`insert into team_requests (church_id, member_id, team) select $1, id, $3 from members where church_id = $1 and legacy_id = $2 on conflict do nothing`, [church(), pid, team]);
}
export async function cancel(pid, team) {
  await sq(`delete from team_requests r using members m where m.id = r.member_id and r.church_id = $1 and m.legacy_id = $2 and r.team = $3`, [church(), pid, team]);
}

/** Waiting requests, optionally only for some teams, each with the roles the leader can assign. */
export async function pending(teams = null) {
  const rows = await sq(
    `select m.legacy_id as pid, trim(m.first_name || ' ' || m.last_name) as name, r.team, r.created_at from team_requests r
     join members m on m.id = r.member_id where r.church_id = $1 and ($2::text[] is null or r.team = any($2)) order by r.created_at`,
    [church(), teams]);
  return rows.filter((r) => isTeam(r.team)).map((r) => ({ personId: r.pid, name: r.name, team: r.team, label: teamLabel(r.team), roles: rolesOf(r.team), at: new Date(r.created_at).toISOString() }));
}

/** Approves a request, putting the person on the team in the role the leader chose, or declines it. */
export async function decide(pid, team, approve, role = '') {
  if (approve) {
    if (team !== 'band' && !rolesOf(team).some((r) => r.id === role)) throw Object.assign(new Error('Choose their role on the team first.'), { status: 400 });
    await updateJson('people.json', (list) => { const p = list.find((x) => x.id === pid); if (p) onTeam(p, team, true, role); });
  }
  await cancel(pid, team);
}
