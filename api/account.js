// Church Hub profiles: create one, sign in, find a church by zip code, city or state, ask to join it,
// and open a church once a leader there has approved the request.
import { randomBytes } from 'node:crypto';
import { route, hashPin, weakPassword, PASSWORD_RULE, makeToken, tokenId, tokenValid, allOrgs, findOrg, forOrg, orgCard } from './_lib/store.js';
import { codesOn, startCheck, resend, checkCode, tenDigits } from './_lib/textCode.js';
import { createAccount, readAccount, accountByPhone, saveAccount, accountView, requestJoin, cancelJoin, enterOrg } from './_lib/accounts.js';

const bad = (res, status, error) => res.status(status).json({ error });
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const LOCK_MS = 15 * 60_000;

/** Signs a profile in, or with text codes on, texts a code first. */
const signIn = async (a) => (codesOn() ? startCheck('acct-' + a.id, a.phone) : { token: makeToken('acct-' + a.id, a.salt), ...(await accountView(a)) });

/** States by their two-letter code, so "Texas" and "TX" find the same churches. */
const STATES = { alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY', 'district of columbia': 'DC', 'puerto rico': 'PR' };
export const stateCode = (s) => { const v = String(s || '').trim(); return v.length === 2 ? v.toUpperCase() : STATES[v.toLowerCase()] || ''; };

export default route(async (req, res, body) => {
  const { action } = body;

  // ----- Finding a church (no sign-in needed) -----
  if (action === 'searchOrgs') {
    const zip = String(body.zip || '').replace(/\D/g, '').slice(0, 5);
    const city = text(body.city, 60).toLowerCase();
    const state = stateCode(body.state);
    const name = text(body.name, 60).toLowerCase();
    if (!zip && !city && !state && !name) return bad(res, 400, 'Enter a zip code, a city or a state.');
    const found = Object.values(await allOrgs())
      .filter((o) => o.status !== 'paused' && o.listed !== false)
      .filter((o) => (!zip || String(o.zip || '').startsWith(zip.slice(0, zip.length >= 5 ? 3 : zip.length)))
        && (!city || String(o.city || '').toLowerCase().includes(city))
        && (!state || String(o.state || '').toUpperCase() === state)
        && (!name || String(o.name || '').toLowerCase().includes(name)))
      // An exact zip code match first, then by name.
      .sort((a, b) => Number(b.zip === zip) - Number(a.zip === zip) || a.name.localeCompare(b.name))
      .slice(0, 25);
    return res.json({ orgs: found.map(orgCard) });
  }

  // ----- Making a profile and signing in -----
  if (action === 'signup') {
    const name = text(body.name, 60);
    const phone = tenDigits(body.phone);
    const password = String(body.password || '');
    if (!name) return bad(res, 400, 'Enter your full name.');
    if (!phone) return bad(res, 400, 'Enter a 10-digit mobile number.');
    if (weakPassword(password)) return bad(res, 400, PASSWORD_RULE);
    const salt = randomBytes(16).toString('hex');
    const account = await createAccount({ name, phone, salt, hash: hashPin(password, salt) });
    if (!account) return bad(res, 409, 'That number already has a Church Hub profile. Sign in instead.');
    return res.json(await signIn(account));
  }
  if (action === 'login') {
    const a = await accountByPhone(tenDigits(body.phone));
    const now = Date.now();
    if (!a) { await new Promise((r) => setTimeout(r, 400)); return bad(res, 401, 'We couldn’t find a profile with that number. Check it, or create a profile.'); }
    if (a.lockUntil > now) return bad(res, 429, 'Too many wrong passwords. Wait 15 minutes and try again.');
    if (hashPin(String(body.password || ''), a.salt) !== a.hash) {
      const fails = (a.fails || 0) + 1;
      await saveAccount(a.id, (x) => { x.fails = fails >= 5 ? 0 : fails; x.lockUntil = fails >= 5 ? now + LOCK_MS : 0; });
      await new Promise((r) => setTimeout(r, 400));
      return bad(res, 401, 'That password is not right. Try again.');
    }
    if (a.fails) await saveAccount(a.id, (x) => { x.fails = 0; x.lockUntil = 0; });
    return res.json(await signIn(a));
  }
  if (action === 'resendCode') return res.json(await resend(body.ticket));
  if (action === 'checkCode') {
    const p = await checkCode(body.ticket, body.code);
    const a = p.subject.startsWith('acct-') ? await readAccount(p.subject.slice(5)) : null;
    if (!a) return bad(res, 410, 'That sign-in has expired. Start again.');
    return res.json({ token: makeToken('acct-' + a.id, a.salt), ...(await accountView(a)) });
  }

  // ----- Everything else needs a signed-in profile -----
  const a = await readAccount(tokenId(body.token).replace(/^acct-/, ''));
  if (!a || !tokenId(body.token).startsWith('acct-') || !tokenValid(body.token, a.salt)) return bad(res, 401, 'Please sign in again.');

  if (action === 'me') return res.json(await accountView(a));

  if (action === 'requestJoin' || action === 'cancelJoin') {
    const org = await findOrg(String(body.org || ''));
    if (!org || org.status === 'paused') return bad(res, 404, 'That church isn’t available. Search again.');
    if (action === 'requestJoin') {
      const as = body.as === 'parent' ? 'parent' : 'volunteer';
      const m = a.memberships?.[org.id];
      if (m?.status === 'approved') return bad(res, 409, `You’re already part of ${org.name}.`);
      await forOrg(org, () => requestJoin(a, as));
    } else {
      await forOrg(org, () => cancelJoin(a));
    }
    return res.json(await accountView(await readAccount(a.id)));
  }

  if (action === 'enter') return res.json(await enterOrg(a, String(body.org || '')));

  return bad(res, 400, 'Unknown action.');
}, { shared: true });
