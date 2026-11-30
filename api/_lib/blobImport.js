// The one-time move of the first church's files from Vercel Blob into Postgres. It runs on the first request
// after the database is set up. One request does the copying while any others wait. The Blob files are only
// read, never changed, so they stay as the backup.
//
// The Blob files are the source of truth for the copy: they replace any record of the same name that's already
// in the database. That matters when a copy has to be redone (the first try on the live site copied nothing,
// and the site then saved empty placeholders for the people list and schedules).
import { list, get } from '@vercel/blob';
import { q, tx, PEOPLE_FROM_DOCS } from './db.js';

const done = new Set();
const onVercel = () => !!process.env.VERCEL;

/** Makes sure this church's Blob files are in the database. True once they are; false if a copy is still running. */
export async function importFromBlob(orgId) {
  if (done.has(orgId)) return true;
  const row = (await q('select status, files from blob_imports where org_id = $1', [orgId]))[0];
  // A finished copy that copied nothing on the live site didn't really happen: it's redone.
  const redo = row?.status === 'done' && row.files === 0 && onVercel();
  if (row?.status === 'done' && !redo) { done.add(orgId); return true; }
  // Only the live site copies. A preview build shares the database, and copying from it early would miss
  // anything saved on the live site afterwards, so a preview waits until the live site has done it.
  if (onVercel() && process.env.VERCEL_ENV !== 'production') return false;
  // Only one request copies. Another that finds a copy running waits for it, then carries on.
  const claimed = redo
    ? (await q(`update blob_imports set status = 'running', started_at = now() where org_id = $1 and status = 'done' and files = 0 returning 1`, [orgId])).length
    : !row && (await q(`insert into blob_imports (org_id, status) values ($1, 'running') on conflict do nothing returning 1`, [orgId])).length;
  if (!claimed) {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const s = (await q('select status, files, started_at from blob_imports where org_id = $1', [orgId]))[0];
      if (s?.status === 'done' && !(s.files === 0 && onVercel())) { done.add(orgId); return true; }
      // A copy that stalled (its server stopped) is taken over after two minutes.
      if (s?.status === 'running' && Date.now() - new Date(s.started_at).getTime() > 120_000) {
        await q(`update blob_imports set started_at = now() where org_id = $1`, [orgId]);
        return copy(orgId);
      }
    }
    return false;
  }
  return copy(orgId);
}

async function copy(orgId) {
  const paths = [];
  let cursor;
  do {
    const page = await list({ cursor, limit: 1000 });
    // Folders from the short-lived file-based multi-church version aren't the first church's.
    for (const b of page.blobs) if (b.pathname.endsWith('.json') && !/^(platform|orgs)\//.test(b.pathname)) paths.push(b.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  // On the live site the first church always has files. Finding none means Blob couldn't be read, so stop
  // rather than carry on with an empty church.
  if (!paths.length && onVercel()) {
    await q(`update blob_imports set status = 'done', files = 0, finished_at = now() where org_id = $1`, [orgId]);
    throw Object.assign(new Error('Church Hub couldn’t read its saved files. Try again in a minute.'), { status: 503 });
  }
  let files = 0;
  for (let i = 0; i < paths.length; i += 25) {
    const batch = await Promise.all(paths.slice(i, i + 25).map(async (path) => {
      const r = await get(path, { access: 'private', useCache: false });
      const text = r?.stream ? await new Response(r.stream).text() : '';
      let data;
      try { data = text ? JSON.parse(text) : {}; } catch { data = text; }
      return [path, data];
    }));
    await tx(batch.map(([path, data]) => [
      `insert into org_docs (org_id, path, data) values ($1, $2, $3::jsonb)
       on conflict (org_id, path) do update set data = excluded.data, version = org_docs.version + 1, updated_at = now()`,
      [orgId, path, JSON.stringify(data)],
    ]));
    files += batch.length;
  }
  // The copied people list replaces whatever is in the people tables, then moves into them like every church's did.
  if (paths.includes('people.json')) await q('delete from people where org_id = $1', [orgId]);
  for (const s of PEOPLE_FROM_DOCS) await q(s);
  // Open pages reload with the copied data.
  await q(`insert into org_docs (org_id, path, data) values ($1, 'version.json', $2::jsonb)
           on conflict (org_id, path) do update set data = excluded.data, version = org_docs.version + 1, updated_at = now()`, [orgId, JSON.stringify(String(Date.now()))]);
  await q(`update blob_imports set status = 'done', files = $2, finished_at = now() where org_id = $1`, [orgId, files]);
  done.add(orgId);
  return true;
}
