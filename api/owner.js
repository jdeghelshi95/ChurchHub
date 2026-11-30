// The Church Hub owner's page: every church, its subscription, and whether it's pending, active or paused.
// Opens for the owner of Church Hub: signed in with the email in OWNER_ADMIN_EMAIL (a Vercel setting).
import { route, allOrgs, updateOrg, tokenId, tokenValid } from './_lib/store.js';
import { readAccount } from './_lib/accounts.js';
import { sq } from './_lib/sb.js';
import { TIERS } from '../shared/tiers.js';
import { stateCode } from './_lib/places.js';

async function ownerOk(token) {
  const want = String(process.env.OWNER_ADMIN_EMAIL || '').trim().toLowerCase();
  const a = await readAccount(tokenId(token).replace(/^acct-/, ''));
  return !!want && !!a && tokenId(token).startsWith('acct-') && tokenValid(token, a.salt) && a.email.toLowerCase() === want;
}

async function overview() {
  const [orgs, counts, people] = await Promise.all([
    allOrgs(),
    sq(`select c.legacy_id as org_id, count(*) filter (where m.status = 'active')::int as members, count(*) filter (where m.status = 'pending')::int as waiting
        from memberships m join churches c on c.id = m.church_id group by c.legacy_id`),
    sq(`select c.legacy_id as org_id, count(*)::int as people from members m join churches c on c.id = m.church_id where m.legacy_id is not null group by c.legacy_id`),
  ]);
  const by = (rows) => Object.fromEntries(rows.map((r) => [r.org_id, r]));
  const c = by(counts), p = by(people);
  return {
    tiers: TIERS,
    orgs: orgs.map((o) => ({ ...o, members: c[o.id]?.members || 0, waiting: c[o.id]?.waiting || 0, people: p[o.id]?.people || 0 })),
  };
}

export default route(async (req, res, body) => {
  if (!(await ownerOk(req.headers['x-account-token']))) {
    await new Promise((r) => setTimeout(r, 400));
    return res.status(401).json({ error: 'The owner page is only for the owner of Church Hub. Sign in with the owner’s email.' });
  }
  if (body.action === 'update') {
    const f = {};
    if (TIERS.some((t) => t.id === body.tier)) { f.tier = body.tier; f.requestedTier = ''; }
    if (['pending', 'active', 'paused'].includes(body.status)) f.status = body.status;
    if (typeof body.listed === 'boolean') f.listed = body.listed;
    // Name and location, so people can find the church by zip code, city or state.
    for (const k of ['name', 'city']) if (typeof body[k] === 'string' && body[k].trim()) f[k] = body[k].trim().slice(0, 80);
    if (typeof body.address === 'string') f.address = body.address.trim().slice(0, 100);
    if (typeof body.state === 'string') f.state = stateCode(body.state);
    if (typeof body.zip === 'string' && /^\d{5}$/.test(body.zip)) f.zip = body.zip;
    await updateOrg(String(body.id || ''), f);
  } else if (body.action !== 'load') {
    return res.status(400).json({ error: 'Unknown action.' });
  }
  return res.json(await overview());
}, { shared: true });
