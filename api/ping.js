import { findOrg, FIRST_ORG } from './_lib/store.js';
import { importFromBlob } from './_lib/blobImport.js';
import { q } from './_lib/db.js';

// Tells open pages whether anything changed at their church, so they only reload when they need to.
// With ?health=1 it also says whether the church's data is in the database (counts only, nothing personal).
export default async function ping(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const org = await findOrg(String(req.headers['x-org'] || FIRST_ORG.id));
    if (!org) return res.status(200).json({ v: null });
    if (org.legacy) await importFromBlob(org.id).catch(() => false);
    const row = (await q(`select data from org_docs where org_id = $1 and path = 'version.json'`, [org.id]))[0];
    const out = { v: row ? String(row.data) : '0' };
    if (String(req.query?.health || '') === '1') {
      const [imp, people, docs] = await Promise.all([
        q('select status, files, finished_at from blob_imports where org_id = $1', [org.id]),
        q('select count(*)::int as n from people where org_id = $1', [org.id]),
        q(`select count(*)::int as n from org_docs where org_id = $1`, [org.id]),
      ]);
      Object.assign(out, { copy: imp[0] || null, people: people[0].n, records: docs[0].n });
    }
    res.status(200).json(out);
  } catch {
    res.status(200).json({ v: null });
  }
}
