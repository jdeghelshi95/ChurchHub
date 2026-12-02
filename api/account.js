// ChurchOps profiles: sign in with an emailed code (or a password you chose), find a church by zip code, city or
// state, ask to join it, and open your church once a leader there has approved you or added your email.
import { route, tokenId, tokenValid, searchOrgs, findOrg, forOrg, orgCard, createOrg, load, updateJson, nextPersonId } from './_lib/store.js';
import { TIERS } from '../shared/tiers.js';
import { stateCode } from './_lib/places.js';
import { cleanEmail, sendCode, checkCode, checkLink, checkPassword, setPassword } from './_lib/emailAuth.js';
import { readAccount, accountFor, accountToken, setAccountName, setProfile, syncMember, accountView, requestJoin, cancelJoin, enterOrg, ensureOwnerAdmin, setRecordEmail, startFamily } from './_lib/accounts.js';

const bad = (res, status, error) => res.status(status).json({ error });
const text = (v, max) => String(v ?? '').trim().slice(0, max);

/** Signed in: the profile's own sign-in on this device, and its church. */
async function signedIn(user) {
  const a = await accountFor(user.userId, user.email);
  await ensureOwnerAdmin(a);
  return { token: accountToken(a), ...(await accountView(a)) };
}

export default route(async (req, res, body) => {
  const { action } = body;
  if (['emailStart', 'emailVerify', 'emailLink', 'passwordLogin', 'enter'].includes(action)) {
    try { return await handle(req, res, body); } catch (e) { console.warn(`sign-in step ${action} failed`, e.status || 500, e.message); throw e; }
  }
  return handle(req, res, body);
}, { shared: true });

async function handle(req, res, body) {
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

  // ----- Signing in: an email, then the 6-digit code Supabase emails to it, or a password -----
  if (action === 'emailStart') {
    const email = cleanEmail(body.email);
    if (!email) return bad(res, 400, 'Enter your email address.');
    // The email's link brings them back to the sign-in page on this site.
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    await sendCode(email, host ? `https://${host}/signin` : '');
    return res.json({ sent: true, email });
  }
  if (action === 'emailLink') {
    const token = String(body.accessToken || '');
    if (!token) return bad(res, 400, 'That sign-in link is incomplete. Send a new one.');
    return res.json(await signedIn(await checkLink(token)));
  }
  if (action === 'emailVerify') {
    const email = cleanEmail(body.email);
    if (!email) return bad(res, 400, 'Enter your email address.');
    return res.json(await signedIn(await checkCode(email, body.code)));
  }
  if (action === 'passwordLogin') {
    const email = cleanEmail(body.email);
    if (!email) return bad(res, 400, 'Enter your email address.');
    if (!body.password) return bad(res, 400, 'Enter your password.');
    return res.json(await signedIn(await checkPassword(email, String(body.password))));
  }
  // The old ways in (phone and password profiles) are gone.
  if (['signup', 'login', 'checkCode', 'resendCode'].includes(action)) return bad(res, 410, 'ChurchOps now signs you in with your email. Go to Sign in.');

  // ----- Everything else needs a signed-in profile -----
  const a = await readAccount(tokenId(body.token).replace(/^acct-/, ''));
  if (!a || !tokenId(body.token).startsWith('acct-') || !tokenValid(body.token, a.salt)) return bad(res, 401, 'Please sign in again.');

  if (action === 'me') return res.json(await accountView(a));
  if (action === 'setName') {
    const name = text(body.name, 60);
    if (!name) return bad(res, 400, 'Enter your full name.');
    await setAccountName(a.id, name);
    return res.json(await accountView(await readAccount(a.id)));
  }
  if (action === 'setProfile') {
    // Name and mobile number are required; the address is optional and only used to find churches nearby.
    const firstName = 'firstName' in body ? text(body.firstName, 40) : a.firstName;
    const lastName = 'lastName' in body ? text(body.lastName, 40) : a.lastName;
    const phone = String(body.phone ?? a.phone).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
    if (!firstName || !lastName) return bad(res, 400, 'Enter your first and last name.');
    if (phone.length !== 10) return bad(res, 400, 'Enter your 10-digit mobile number.');
    const has = (k) => k in body;
    const zip = has('zip') ? String(body.zip || '').replace(/\D/g, '').slice(0, 5) : a.zip;
    if (zip && zip.length !== 5) return bad(res, 400, 'Enter a 5-digit zip code.');
    await setProfile(a.id, {
      firstName, lastName, phone, zip,
      address: has('address') ? text(body.address, 100) : a.address,
      city: has('city') ? text(body.city, 60) : a.city,
      state: has('state') ? stateCode(body.state) : a.state,
    });
    await syncMember(a.id, { firstName, lastName, phone });
    return res.json(await accountView(await readAccount(a.id)));
  }
  if (action === 'nearby') {
    // Churches near the address they gave: the same zip area first, then the same city, then the same state.
    const zip = a.zip;
    let found = zip ? await searchOrgs({ zip: zip.slice(0, 3) }) : [];
    if (!found.length && a.city) found = await searchOrgs({ city: a.city.toLowerCase(), state: a.state });
    if (!found.length && a.state) found = await searchOrgs({ state: a.state });
    found.sort((x, y) => Number(y.zip === zip) - Number(x.zip === zip));
    return res.json({ orgs: found.map(orgCard), near: [a.city, a.state].filter(Boolean).join(', ') || zip });
  }
  if (action === 'setPassword') {
    await setPassword(a.id, String(body.password || ''));
    return res.json({ saved: true });
  }

  if (action === 'requestJoin' || action === 'cancelJoin') {
    const org = await findOrg(String(body.org || ''));
    if (!org || org.status === 'paused') return bad(res, 404, 'That church isn’t available. Search again.');
    if (action === 'requestJoin') await forOrg(org, () => requestJoin(a, body.as === 'parent' ? 'parent' : 'volunteer'));
    else await forOrg(org, () => cancelJoin(a));
    return res.json(await accountView(a));
  }

  if (action === 'enter') return res.json(await enterOrg(a, String(body.org || '')));
  if (action === 'startFamily') return res.json(await enterOrg(a, await startFamily(a)));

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
    if (!name) return bad(res, 400, 'Enter the church’s name.');
    if (!city || !state || zip.length !== 5) return bad(res, 400, 'Enter the church’s city, state and 5-digit zip code.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return bad(res, 400, 'Enter an email address for billing.');
    if ((await accountView(a)).churches.some((c) => c.status === 'approved')) return bad(res, 409, 'You’re already part of a church on ChurchOps. Each person belongs to one church.');
    const org = await createOrg({ name, address, city, state, zip, tier, status: 'pending', contactName: a.name, contactEmail: email, contactPhone: '' });
    await forOrg(org, async () => {
      await load();
      let pid = '';
      await updateJson('people.json', (list) => {
        pid = nextPersonId(list);
        list.push({ id: pid, name: a.name || a.email.split('@')[0], number: String(100000 + Math.floor(Math.random() * 900000)), roles: {}, access: 'admin' });
      });
      await setRecordEmail({ kind: 'person', id: pid, email: a.email, name: a.name });
    });
    return res.json({ org: orgCard(org), ...(await accountView(a)) });
  }

  return bad(res, 400, 'Unknown action.');
}
