// Email sign-in codes, sent and checked by Supabase Auth. Church Hub never sees or stores the code;
// Supabase emails it and tells us whether the one typed in is right.
// AUTH_TEST=1 (local tests only) skips Supabase: any address gets the code 123456.
import { createHash } from 'node:crypto';

const err = (status, message) => Object.assign(new Error(message), { status });
const base = () => process.env.POSTGRES_DATA_SUPABASE_URL || process.env.SUPABASE_URL;
const key = () => process.env.POSTGRES_DATA_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
export const testMode = () => process.env.AUTH_TEST === '1';

export const cleanEmail = (v) => {
  const e = String(v ?? '').trim().toLowerCase().slice(0, 120);
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : '';
};

async function call(path, body) {
  if (!base() || !key()) throw err(503, 'Email sign-in isn’t set up yet. Connect Supabase in Vercel.');
  const r = await fetch(`${base()}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: key(), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, json };
}

/** Emails a 6-digit sign-in code (making the Supabase user the first time). */
export async function sendCode(email) {
  if (testMode()) return;
  const r = await call('otp', { email, create_user: true });
  if (r.ok) return;
  if (r.status === 429) throw err(429, 'Too many codes were sent just now. Wait a few minutes and try again.');
  console.error('Supabase otp', r.status, r.json);
  throw err(502, 'We couldn’t send the code. Check the email address and try again.');
}

/** Checks the code. Returns the Supabase user id and the verified email, or throws. */
export async function checkCode(email, code) {
  const token = String(code ?? '').replace(/\D/g, '');
  if (token.length < 6) throw err(400, 'Enter the 6-digit code from the email.');
  if (testMode()) {
    if (token !== '123456') throw err(401, 'That code isn’t right, or it has expired. Check the newest email, or send a new code.');
    const h = createHash('sha256').update(email).digest('hex');
    return { userId: `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`, email };
  }
  const r = await call('verify', { type: 'email', email, token });
  if (!r.ok || !r.json?.user?.id) {
    if (r.status === 429) throw err(429, 'Too many tries. Wait a few minutes and try again.');
    throw err(401, 'That code isn’t right, or it has expired. Check the newest email, or send a new code.');
  }
  return { userId: r.json.user.id, email: cleanEmail(r.json.user.email) || email };
}
