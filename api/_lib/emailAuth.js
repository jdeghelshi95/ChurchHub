// Signing in with Supabase Auth: a 6-digit code emailed by Supabase, or a password the person chose.
// Church Hub never sees the code; Supabase sends it and says whether the one typed in is right.
// AUTH_TEST=1 (local tests only) skips Supabase: any address gets the code 123456, and passwords are kept here.
import { createHash, randomUUID, scryptSync } from 'node:crypto';
import { sq } from './sb.js';

const err = (status, message) => Object.assign(new Error(message), { status });
const base = () => process.env.POSTGRES_DATA_SUPABASE_URL || process.env.SUPABASE_URL;
const anon = () => process.env.POSTGRES_DATA_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
const service = () => process.env.POSTGRES_DATA_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
export const testMode = () => process.env.AUTH_TEST === '1';

/**
 * Church Hub sends the sign-in email itself, through the church's own mailbox (SMTP_HOST, SMTP_PORT, SMTP_USER,
 * SMTP_PASS and SMTP_FROM in Vercel). Supabase makes the code and link; the mail server's answer is logged.
 */
async function sendOwnEmail(email, back) {
  await userForEmail(email);
  const r = await call('admin/generate_link', { type: 'magiclink', email, ...(back ? { redirect_to: back } : {}) }, { key: service(), bearer: service() });
  const p = r.json?.properties || r.json || {};
  if (!r.ok || !p.email_otp || !p.action_link) {
    console.warn('sign-in link not made', r.status, r.json?.error_code || r.json?.code || '', r.json?.msg || '');
    throw err(502, 'We couldn’t send the code. Try again in a minute.');
  }
  const { createTransport } = await import('nodemailer');
  const port = Number(process.env.SMTP_PORT || 465);
  const mail = createTransport({ host: process.env.SMTP_HOST || 'smtp.hostinger.com', port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
  const code = String(p.email_otp);
  try {
    const info = await mail.sendMail({
      from: process.env.SMTP_FROM || `Church Hub <${process.env.SMTP_USER}>`,
      to: email,
      subject: 'Your Church Hub sign-in code',
      text: `Your Church Hub sign-in code is ${code}\n\nOr open this link to sign in:\n${p.action_link}\n\nIf you didn't ask to sign in, you can ignore this email.`,
      html: `<h2>Sign in to Church Hub</h2><p>Your sign-in code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>Type it on the sign-in page, or tap this link: <a href="${p.action_link}">Sign in to Church Hub</a></p><p>If you didn’t ask to sign in, you can ignore this email.</p>`,
    });
    console.log('sign-in email sent', info.response || '', 'accepted', (info.accepted || []).length, 'rejected', (info.rejected || []).length);
  } catch (e) {
    console.warn('sign-in email not sent (mail server)', e.code || '', e.responseCode || '', e.response || e.message);
    throw err(502, 'We couldn’t send the code. Try again in a minute, or sign in with your password.');
  }
}
const testPasswords = new Map();

export const cleanEmail = (v) => {
  const e = String(v ?? '').trim().toLowerCase().slice(0, 120);
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : '';
};
export const PASSWORD_RULE = 'Use at least 8 characters, with a letter and a number.';
export const weakPassword = (p) => !(typeof p === 'string' && p.length >= 8 && p.length <= 72 && /[a-z]/i.test(p) && /\d/.test(p));

async function call(path, body, { key = anon(), method = 'POST', bearer = null } = {}) {
  if (!base() || !key) throw err(503, 'Sign-in isn’t set up yet. Connect Supabase in Vercel.');
  const r = await fetch(`${base()}/auth/v1/${path}`, {
    method,
    headers: { apikey: key, 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { ok: r.ok, status: r.status, json: await r.json().catch(() => ({})) };
}

/** Emails a 6-digit sign-in code (making the Supabase user the first time). */
export async function sendCode(email, back = '') {
  if (testMode()) return;
  if (process.env.SMTP_PASS) return sendOwnEmail(email, back);
  const r = await call(`otp${back ? `?redirect_to=${encodeURIComponent(back)}` : ''}`, { email, create_user: true });
  if (r.ok) { console.log('sign-in email handed to Supabase to send'); return; }
  console.warn('sign-in email not sent', r.status, r.json?.error_code || r.json?.code || '', r.json?.msg || '');
  if (r.status === 429) throw err(429, 'Too many sign-in emails were sent just now. Wait a few minutes, or sign in with your password.');
  throw err(502, 'We couldn’t send the code. Check the email address and try again.');
}

const testUser = async (email) => {
  const [u] = await sq('select id from auth.users where lower(email) = $1', [email]);
  if (u) return u.id;
  const h = createHash('sha256').update(email).digest('hex');
  const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
  await sq('insert into auth.users (id, email) values ($1, $2) on conflict do nothing', [id, email]);
  return id;
};

/** Checks an emailed code. Returns { userId, email }, or throws. */
export async function checkCode(email, code) {
  const token = String(code ?? '').replace(/\D/g, '');
  if (token.length < 6 || token.length > 10) throw err(400, 'Enter the code from the email.');
  if (testMode()) {
    if (token !== '123456') throw err(401, 'That code isn’t right, or it has expired. Check the newest email, or send a new code.');
    return { userId: await testUser(email), email };
  }
  const r = await call('verify', { type: 'email', email, token });
  if (!r.ok || !r.json?.user?.id) {
    console.warn('sign-in code refused', r.status, r.json?.error_code || r.json?.code || '', r.json?.msg || r.json?.error_description || '');
    if (r.status === 429) throw err(429, 'Too many tries. Wait a few minutes and try again.');
    throw err(401, 'That code isn’t right, or it has expired. Check the newest email, or send a new code.');
  }
  return { userId: r.json.user.id, email: cleanEmail(r.json.user.email) || email };
}

/** Signs in with the link from the email: Supabase sends the person back with a token, checked here. */
export async function checkLink(accessToken) {
  if (testMode()) {
    const email = cleanEmail(String(accessToken).replace(/^test:/, ''));
    if (!String(accessToken).startsWith('test:') || !email) throw err(401, 'That sign-in link has expired or was already used. Send a new one.');
    return { userId: await testUser(email), email };
  }
  if (!base() || !anon()) throw err(503, 'Sign-in isn’t set up yet. Connect Supabase in Vercel.');
  const r = await fetch(`${base()}/auth/v1/user`, { headers: { apikey: anon(), authorization: `Bearer ${accessToken}` } });
  const u = await r.json().catch(() => ({}));
  if (!r.ok || !u?.id || !u.email) throw err(401, 'That sign-in link has expired or was already used. Send a new one.');
  return { userId: u.id, email: cleanEmail(u.email) };
}

/** Signs in with a password. Returns { userId, email }, or throws. */
export async function checkPassword(email, password) {
  if (testMode()) {
    const id = (await sq('select id from auth.users where lower(email) = $1', [email]))[0]?.id;
    const want = id && testPasswords.get(id);
    if (!want || want !== scryptSync(String(password), id, 32).toString('hex')) throw err(401, 'That email and password don’t match. Try again, or sign in with a code instead.');
    return { userId: id, email };
  }
  const r = await call('token?grant_type=password', { email, password });
  if (!r.ok || !r.json?.user?.id) {
    console.warn('sign-in password refused', r.status, r.json?.error_code || r.json?.code || '', r.json?.msg || r.json?.error_description || '');
    if (r.status === 429) throw err(429, 'Too many tries. Wait a few minutes and try again.');
    throw err(401, 'That email and password don’t match. Try again, or sign in with a code instead.');
  }
  return { userId: r.json.user.id, email: cleanEmail(r.json.user.email) || email };
}

/** Whether the person has made a password yet. */
export async function hasPassword(userId) {
  if (testMode()) return testPasswords.has(userId);
  const [u] = await sq(`select coalesce(encrypted_password, '') <> '' as has from auth.users where id = $1`, [userId]);
  return !!u?.has;
}

/** Sets (or changes) a signed-in person's password. */
export async function setPassword(userId, password) {
  if (weakPassword(password)) throw err(400, PASSWORD_RULE);
  if (testMode()) { testPasswords.set(userId, scryptSync(String(password), userId, 32).toString('hex')); return; }
  const r = await call(`admin/users/${encodeURIComponent(userId)}`, { password }, { key: service(), method: 'PUT', bearer: service() });
  if (!r.ok) { console.error('Supabase set password', r.status, r.json); throw err(502, 'We couldn’t save that password. Try again.'); }
}

/**
 * The Supabase user for an email, made if there isn't one yet (when a leader adds someone's email before they've
 * ever signed in). They sign in later with a code sent to that address.
 */
export async function userForEmail(email) {
  const [u] = await sq('select id from auth.users where lower(email) = $1', [email]);
  if (u) return u.id;
  if (testMode()) return testUser(email);
  const r = await call('admin/users', { email, email_confirm: true }, { key: service(), bearer: service() });
  if (r.ok && r.json?.id) return r.json.id;
  const [again] = await sq('select id from auth.users where lower(email) = $1', [email]);
  if (again) return again.id;
  console.error('Supabase create user', r.status, r.json);
  throw err(502, 'We couldn’t add that email. Try again.');
}

export const newId = () => randomUUID();
