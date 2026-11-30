// Reads a church's records from the old database (Neon), for the one-time copy into Supabase.
// Nothing else uses Neon any more; once every church is copied, this file and db.js can go.
import { q } from './db.js';
import { readPeople } from './peopleTable.js';

export const neonOrgs = () => q(`select * from organizations order by created_at`);

export async function readNeon(orgId, path) {
  if (path === 'people.json') { const { list } = await readPeople(orgId); return list.length ? list : null; }
  const rows = await q('select data from org_docs where org_id = $1 and path = $2', [orgId, path]);
  return rows[0]?.data ?? null;
}

export async function readNeonFolder(orgId, prefix) {
  const rows = await q('select path, data from org_docs where org_id = $1 and left(path, $3) = $2', [orgId, prefix, prefix.length]);
  return Object.fromEntries(rows.map((r) => [r.path.slice(prefix.length, -'.json'.length), r.data ?? {}]));
}
