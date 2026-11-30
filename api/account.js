// Church Hub profiles: create one, sign in, find a church by zip code, city or state, ask to join it,
// and open a church once a leader there has approved the request.
import { randomBytes } from 'node:crypto';
import { route, hashPin, weakPassword, PASSWORD_RULE, makeToken, tokenId, tokenValid, searchOrgs, findOrg, forOrg, orgCard, createOrg, load, updateJson, nextPersonId } from './_lib/store.js';
import { q } from './_lib/db.js';
import { TIERS } from '../shared/tiers.js';
import { stateCode } from './_lib/places.js';
import { codesOn, startCheck, resend, checkCode, tenDigits } from './_lib/textCode.js';
import { createAccount, readAccount, accountByPhone, setFails, accountView, requestJoin, cancelJoin, enterOrg } from './_lib/accounts.js';

const bad = (res, status, error) => res.status(status).json({ error });
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const LOCK_MS = 15 * 60_000;

/** Signs a profile in, or with text codes on, texts a code first. */
const signIn = async (a) => (codesOn() ? startCheck('acct-' + a.id, a.phone) : { token: makeToken('acct-' + a.id, a.salt), ...(await accountView(a)) });


export default route(async (req, res, body) => {
  const { action } = body;

  // ----- Finding a church (no sign-in needed) -----
  if (action === 'searchOrgs') {
    const zip = String(body.zip || '').replace(/\D/g, '').slice(0, 5);
    const city = text(body.city, 60).toLowerCase();
    const state = stateCode(body.state);
    const name = text(body.name, 60).toLowerCase();
    if (!zip && !city && !state && !name) return bad(res, 400, 'Enter a zip code, a city or a state.');
    // A full zip code also finds churches nearby (the same first three digits), with the exact match first.
    const found = await searchOrgs({ zip: zip.length >= 5 ? zip.slice(0, 3) : zip, city, state, name });
    return res.json({ orgs: found.sort((x, y) => Number(y.zip === zip) - Number(x.zip === zip)).map(orgCard) });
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
      await setFails(a.id, fails >= 5 ? 0 : fails, fails >= 5 ? now + LOCK_MS : 0);
      await new Promise((r) => setTimeout(r, 400));
      return bad(res, 401, 'That password is not right. Try again.');
    }
    if (a.fails) await setFails(a.id, 0);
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
      if ((await accountView(a)).churches.some((c) => c.id === org.id && c.status === 'approved')) return bad(res, 409, `You’re already part of ${org.name}.`);
      await forOrg(org, () => requestJoin(a, as));
    } else {
      await forOrg(org, () => cancelJoin(a));
    }
    return res.json(await accountView(await readAccount(a.id)));
  }

  if (action === 'enter') return res.json(await enterOrg(a, String(body.org || '')));

  // A church signing up: it starts with the chosen subscription, waiting for billing to be set up, and the person
  // signing it up becomes its first admin.
  if (action === 'registerOrg') {
    const name = text(body.name, 80);
    const city = text(body.city, 60);
    const address = text(body.address, 100);
    const state = stateCode(body.state);
    const zip = String(body.zip || '').replace(/\D/g, '').slice(0, 5);
    const email = text(body.email, 120);
    const tier = TIERS.some((t) => t.id === body.tier) ? body.tier : '';
    if (!tier) return bad(res, 400, 'Choose a subscription.');
    if (!name) return bad(res, 400, 'Enter the church\u2019s name.');
    if (!city || !state || zip.length !== 5) return bad(res, 400, 'Enter the church\u2019s city, state and 5-digit zip code.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad(res, 400, 'Enter an email address for billing.');
    const org = await createOrg({ name, address, city, state, zip, tier, status: 'pending', contactName: a.name, contactEmail: email, contactPhone: a.phone });
    const personId = await forOrg(org, async () => {
      await load();
      let pid = '';
      await updateJson('people.json', (list) => {
        pid = nextPersonId(list);
        list.push({ id: pid, name: a.name, number: String(100000 + Math.floor(Math.random() * 900000)), roles: {}, access: 'admin', accountId: a.id, phone: a.phone });
      });
      return pid;
    });
    await q(`insert into memberships (account_id, org_id, kind, status, person_id, decided_at) values ($1, $2, 'volunteer', 'approved', $3, now())`, [a.id, org.id, personId]);
    return res.json({ org: orgCard(org), ...(await accountView(a)) });
  }

  return bad(res, 400, 'Unknown action.');
}, { shared: true });
