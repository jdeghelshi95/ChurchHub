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
