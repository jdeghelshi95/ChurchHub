import { findOrg, FIRST_ORG } from './_lib/store.js';
import { q } from './_lib/db.js';

// Tells open pages whether anything changed at their church, so they only reload when they need to.
export default async function ping(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const org = await findOrg(String(req.headers['x-org'] || FIRST_ORG.id));
    if (!org) return res.status(200).json({ v: null });
    const row = (await q(`select data from org_docs where org_id = $1 and path = 'version.json'`, [org.id]))[0];
    res.status(200).json({ v: row ? String(row.data) : '0' });
  } catch {
    res.status(200).json({ v: null });
  }
}
