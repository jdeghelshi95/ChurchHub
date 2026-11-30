// A church's people (volunteers, leaders and staff) and the teams they serve on, in the people and person_teams
// tables. The rest of the server still works with a list of people shaped as it always was:
//   { id, name, number, roles: { FOH: '1111', ... }, username?, phone?, access?, accountId?, theme?, kids?: { role }, band?: { role, part } }
// so these turn rows into that list and back.
import { randomBytes } from 'node:crypto';
import { q, tx } from './db.js';

const COLS = ['username', 'phone', 'access', 'theme'];

function personFrom(r, teams) {
  const p = { id: r.id, name: r.name, number: r.number, roles: teams[r.id] || {} };
  for (const c of COLS) if (r[c] != null) p[c] = r[c];
  if (r.account_id) p.accountId = r.account_id;
  if (r.kids_role) p.kids = { role: r.kids_role };
  if (r.band_role) p.band = { role: r.band_role, ...(r.band_part != null ? { part: r.band_part } : {}) };
  return { ...p, ...(r.extra || {}) };
}

/** A church's people in their saved order, and the revision to check against when saving. */
export async function readPeople(orgId) {
  const [rows, teamRows, org] = await Promise.all([
    q('select * from people where org_id = $1 order by position, id', [orgId]),
    q('select person_id, team, days from person_teams where org_id = $1', [orgId]),
    q('select people_rev from organizations where id = $1', [orgId]),
  ]);
  const teams = {};
  for (const t of teamRows) (teams[t.person_id] ||= {})[t.team] = t.days;
  return { list: rows.map((r) => personFrom(r, teams)), rev: org[0]?.people_rev ?? '' };
}

/**
 * Saves a church's whole people list. With expectRev, it saves only if nobody else saved since that revision
 * was read, and returns false otherwise so the caller can read again and retry. Everything happens in one step.
 */
export async function savePeople(orgId, list, expectRev = null) {
  const token = randomBytes(9).toString('base64url');
  const known = new Set(['id', 'name', 'number', 'roles', 'accountId', 'kids', 'band', ...COLS]);
  const rows = list.map((p, i) => ({
    id: String(p.id), name: String(p.name ?? ''), number: String(p.number ?? ''),
    username: p.username ?? null, phone: p.phone ?? null, access: p.access ?? null, theme: p.theme ?? null,
    account_id: p.accountId ?? null, kids_role: p.kids?.role ?? null, band_role: p.band?.role ?? null, band_part: p.band?.part ?? null,
    extra: Object.fromEntries(Object.entries(p).filter(([k]) => !known.has(k))), position: i,
  }));
  const teams = list.flatMap((p) => Object.entries(p.roles || {}).map(([team, days]) => ({ person_id: String(p.id), team, days: String(days) })));
  // Every step after the first runs only if the first one claimed this save, so a save that lost the race changes nothing.
  const mine = 'exists (select 1 from organizations where id = $1 and people_rev = $2)';
  const out = await tx([
    [`update organizations set people_rev = $2 where id = $1 and ($3::text is null or people_rev = $3) returning 1`, [orgId, token, expectRev]],
    [`delete from person_teams where org_id = $1 and ${mine}`, [orgId, token]],
    [`delete from people where org_id = $1 and not (id = any($3::text[])) and ${mine}`, [orgId, token, rows.map((r) => r.id)]],
    [`insert into people (org_id, id, name, number, username, phone, access, theme, account_id, kids_role, band_role, band_part, extra, position)
      select $1, x.id, x.name, x.number, x.username, x.phone, x.access, x.theme,
             (select a.id from accounts a where a.id = x.account_id), x.kids_role, x.band_role, x.band_part, coalesce(x.extra, '{}'::jsonb), x.position
      from jsonb_to_recordset($3::jsonb) as x(id text, name text, number text, username text, phone text, access text, theme text,
        account_id text, kids_role text, band_role text, band_part text, extra jsonb, position int)
      where ${mine}
      on conflict (org_id, id) do update set name = excluded.name, number = excluded.number, username = excluded.username,
        phone = excluded.phone, access = excluded.access, theme = excluded.theme, account_id = excluded.account_id,
        kids_role = excluded.kids_role, band_role = excluded.band_role, band_part = excluded.band_part,
        extra = excluded.extra, position = excluded.position`, [orgId, token, JSON.stringify(rows)]],
    [`insert into person_teams (org_id, person_id, team, days)
      select $1, x.person_id, x.team, x.days from jsonb_to_recordset($3::jsonb) as x(person_id text, team text, days text)
      where ${mine} on conflict do nothing`, [orgId, token, JSON.stringify(teams)]],
  ]);
  return out[0].length > 0;
}

/** How many people each church has, for the owner page. */
export const peopleCounts = () => q('select org_id, count(*)::int as people from people group by org_id');
