import { get } from '@vercel/blob';
import { findOrg, FIRST_ORG } from './_lib/store.js';

// Tells open pages whether anything changed at their church, so they only reload when they need to.
export default async function ping(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const org = await findOrg(String(req.headers['x-org'] || FIRST_ORG.id));
    if (!org) return res.status(200).json({ v: null });
    const r = await get(org.prefix + 'version.json', { access: 'private', useCache: false });
    res.status(200).json({ v: r?.stream ? await new Response(r.stream).text() : '0' });
  } catch {
    res.status(200).json({ v: null });
  }
}
