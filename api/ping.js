import { findOrg, FIRST_ORG, churchVersion } from './_lib/store.js';
import { sq } from './_lib/sb.js';

// Tells open pages whether anything changed at their church, so they only reload when they need to.
// With ?health=1 it also says how much the church has in the database (counts only, nothing personal).
export default async function ping(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const org = await findOrg(String(req.headers['x-org'] || FIRST_ORG.id));
    if (!org) return res.status(200).json({ v: null });
    const out = { v: await churchVersion(org.id) };
    if (String(req.query?.health || '') === '1') {
      const [r] = await sq(`select
          (select count(*)::int from members where church_id = $1 and legacy_id is not null) as people,
          (select count(*)::int from families where church_id = $1) as families,
          (select count(*)::int from serving_schedules where church_id = $1) as scheduled`, [org.uuid]);
      Object.assign(out, { database: 'supabase', ...r });
    }
    res.status(200).json(out);
  } catch {
    res.status(200).json({ v: null });
  }
}
