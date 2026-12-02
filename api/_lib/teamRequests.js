// Requests to join a serving team. A volunteer asks; the team's leader (or an admin) approves or declines.
// Team ids are the app's: a sign-up group (FOH, Usher, ...), 'kids' or 'band'.
import { sq } from './sb.js';
import { currentOrg, updateJson } from './store.js';
import { GROUP, GROUP_LABEL } from '../../shared/roles.js';

const GROUPS = new Set(Object.values(GROUP));
export const isTeam = (t) => GROUPS.has(t) || t === 'kids' || t === 'band';
export const teamLabel = (t) => (t === 'kids' ? 'Kids Ministry' : t === 'band' ? 'Band' : GROUP_LABEL[t] || t);
const church = () => currentOrg().uuid;

/** Puts someone on a team, or takes them off it, in the people list. */
export function onTeam(p, team, join) {
  p.roles = p.roles || {};
  if (GROUPS.has(team)) { if (join) p.roles[team] = p.roles[team] || '1111'; else delete p.roles[team]; }
  else if (team === 'kids') { if (join) p.kids = p.kids || { role: 'assistant' }; else delete p.kids; }
  else if (team === 'band') { if (join) p.band = p.band || { role: 'member', part: '' }; else delete p.band; }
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

/** Waiting requests, optionally only for some teams: [{ personId, name, team, label, at }]. */
export async function pending(teams = null) {
  const rows = await sq(
    `select m.legacy_id as pid, trim(m.first_name || ' ' || m.last_name) as name, r.team, r.created_at from team_requests r
     join members m on m.id = r.member_id where r.church_id = $1 and ($2::text[] is null or r.team = any($2)) order by r.created_at`,
    [church(), teams]);
  return rows.map((r) => ({ personId: r.pid, name: r.name, team: r.team, label: teamLabel(r.team), at: new Date(r.created_at).toISOString() }));
}

/** Approves (puts them on the team) or declines a request. */
export async function decide(pid, team, approve) {
  if (approve) await updateJson('people.json', (list) => { const p = list.find((x) => x.id === pid); if (p) onTeam(p, team, true); });
  await cancel(pid, team);
}
