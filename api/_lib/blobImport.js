// The one-time move of the first church's files from Vercel Blob into Postgres. It runs on the first request
// after the database is set up. One request does the copying while any others wait. Records already in the
// database are never overwritten, so running it twice changes nothing.
import { list, get } from '@vercel/blob';
import { q, tx, PEOPLE_FROM_DOCS } from './db.js';

let done = new Set();

/** Makes sure this church's Blob files are in the database. True once they are; false if a copy is still running. */
export async function importFromBlob(orgId) {
  if (done.has(orgId)) return true;
  const row = (await q('select status from blob_imports where org_id = $1', [orgId]))[0];
  if (row?.status === 'done') { done.add(orgId); return true; }
  // Only the live site copies. A preview build shares the database, and copying from it early would miss
  // anything saved on the live site afterwards, so a preview waits until the live site has done it.
  if (process.env.VERCEL && process.env.VERCEL_ENV !== 'production') return false;
  // Only one request copies. Another that finds a copy running waits for it, then carries on.
  const claimed = !row && (await q(`insert into blob_imports (org_id, status) values ($1, 'running') on conflict do nothing returning 1`, [orgId])).length;
  if (!claimed) {
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const s = (await q('select status, started_at from blob_imports where org_id = $1', [orgId]))[0];
      if (s?.status === 'done') { done.add(orgId); return true; }
      // A copy that stalled (its server stopped) is taken over after two minutes.
      if (s && Date.now() - new Date(s.started_at).getTime() > 120_000) {
        await q(`update blob_imports set status = 'running', started_at = now() where org_id = $1`, [orgId]);
        return copy(orgId);
      }
    }
    return false;
  }
  return copy(orgId);
}

async function copy(orgId) {
  let files = 0;
  if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_FAKE === '1') {
    const paths = [];
    let cursor;
    do {
      const page = await list({ cursor, limit: 1000 });
      // Folders from the short-lived file-based multi-church version aren't the first church's.
      for (const b of page.blobs) if (b.pathname.endsWith('.json') && !/^(platform|orgs)\//.test(b.pathname)) paths.push(b.pathname);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    for (let i = 0; i < paths.length; i += 25) {
      const batch = await Promise.all(paths.slice(i, i + 25).map(async (path) => {
        const r = await get(path, { access: 'private', useCache: false });
        const text = r?.stream ? await new Response(r.stream).text() : '';
        let data;
        try { data = text ? JSON.parse(text) : {}; } catch { data = text; }
        return [path, data];
      }));
      await tx(batch.map(([path, data]) => [
        'insert into org_docs (org_id, path, data) values ($1, $2, $3::jsonb) on conflict do nothing',
        [orgId, path, JSON.stringify(data)],
      ]));
      files += batch.length;
    }
  }
  // The copied people list moves into the people tables, like every church's did.
  for (const s of PEOPLE_FROM_DOCS) await q(s);
  await q(`update blob_imports set status = 'done', files = $2, finished_at = now() where org_id = $1`, [orgId, files]);
  done.add(orgId);
  return true;
}
