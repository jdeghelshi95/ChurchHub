// Sign-in codes sent by text message. After the password or PIN checks out, Church Hub texts a 6-digit code
// to the person's mobile number, and the sign-in finishes only when they type it in.
//
// Texts go out through Twilio as ordinary messages. The settings live in Vercel's environment variables:
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and either TWILIO_FROM (the church's number, like +15551234567)
//   or TWILIO_MESSAGING_SERVICE_SID.
// Until they're set, sign-in works without a code, so the site keeps working while the number is registered.
// SMS_TEST=1 (never on the live site) skips Twilio and hands the code back in the reply, for local testing.
import { randomBytes, randomInt, createHmac, timingSafeEqual } from 'node:crypto';
import { read, write } from './store.js';

const CODE_MINUTES = 10;
const LEADER_CODE_MINUTES = 30;
const MAX_TRIES = 5;
const MAX_SENDS = 4;
const RESEND_SECONDS = 30;

const testMode = () => process.env.SMS_TEST === '1' && process.env.VERCEL_ENV !== 'production';
const twilioReady = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && (process.env.TWILIO_FROM || process.env.TWILIO_MESSAGING_SERVICE_SID));

/** Whether sign-in needs a text code. */
export const codesOn = () => twilioReady() || testMode();

const hash = (salt, code) => createHmac('sha256', process.env.SESSION_SECRET || 'dev').update(`${salt}.${code}`).digest('base64url');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
/** The last 4 digits, so the screen can say where the code went without showing the number. */
export const phoneHint = (phone) => `•••• ${String(phone).slice(-4)}`;
const pendingPath = (ticket) => `verify/pending-${ticket}.json`;
const leaderPath = (subject) => `verify/leader-${subject.replace(/[^a-z0-9-]/gi, '_')}.json`;

async function sendText(phone, body) {
  if (testMode()) return;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const form = new URLSearchParams({ To: '+1' + phone, Body: body });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) form.set('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID);
  else form.set('From', process.env.TWILIO_FROM);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    console.error('Text message failed', r.status, e.code, e.message);
    // 21610: this number replied STOP, so carriers won't deliver to it until they reply START.
    if (e.code === 21610) throw Object.assign(new Error('This number has replied STOP to our texts. Text START to the number our codes come from, or ask a leader for a sign-in code.'), { status: 409 });
    throw Object.assign(new Error('We couldn’t send the text. Check the number, or ask a leader for a sign-in code.'), { status: 502 });
  }
}

// The church's name starts each text (set VITE_CHURCH_NAME in Vercel), as carriers expect the sender to be named.
const church = () => (process.env.VITE_CHURCH_NAME || process.env.CHURCH_NAME || '').trim();
const message = (code) => `${church() ? church() + ': ' : ''}${code} is your Church Hub sign-in code. It expires in ${CODE_MINUTES} minutes. Don’t share it with anyone.`;

/**
 * Starts a sign-in that waits for a code: texts one to the phone and returns what the screen needs.
 * subject names who is signing in (like 'p12' or 'fam-abc'), and is what the code unlocks.
 */
export async function startCheck(subject, phone, extra = {}) {
  const ticket = randomBytes(18).toString('base64url');
  const code = newCode();
  const salt = randomBytes(8).toString('hex');
  await write(pendingPath(ticket), { subject, phone, salt, hash: hash(salt, code), exp: Date.now() + CODE_MINUTES * 60_000, tries: 0, sends: 1, sentAt: Date.now(), ...extra });
  await sendText(phone, message(code));
  return { verify: { ticket, hint: phoneHint(phone), ...(testMode() ? { testCode: code } : {}) } };
}

/** Sends a fresh code for a sign-in that's waiting, no more than every 30 seconds and 4 times in all. */
export async function resend(ticket) {
  const p = await read(pendingPath(String(ticket || '').replace(/[^\w-]/g, '')));
  if (!p?.subject || p.exp < Date.now() - 60 * 60_000) throw Object.assign(new Error('That sign-in has expired. Start again.'), { status: 410 });
  if (Date.now() - p.sentAt < RESEND_SECONDS * 1000) throw Object.assign(new Error('Wait a few seconds before asking for another code.'), { status: 429 });
  if (p.sends >= MAX_SENDS) throw Object.assign(new Error('Too many codes sent. Ask a leader for a sign-in code.'), { status: 429 });
  const code = newCode();
  await write(pendingPath(ticket), { ...p, hash: hash(p.salt, code), exp: Date.now() + CODE_MINUTES * 60_000, tries: 0, sends: p.sends + 1, sentAt: Date.now() });
  await sendText(p.phone, message(code));
  return { verify: { ticket, hint: phoneHint(p.phone), ...(testMode() ? { testCode: code } : {}) } };
}

/**
 * Checks a code for a waiting sign-in. Accepts the texted code, or a code a leader gave out for this person.
 * Returns the waiting sign-in (its subject and anything saved with it) once, then forgets it.
 */
export async function checkCode(ticket, code) {
  const path = pendingPath(String(ticket || '').replace(/[^\w-]/g, ''));
  const p = await read(path);
  const fail = (msg, status = 401) => Object.assign(new Error(msg), { status });
  if (!p?.subject) throw fail('That sign-in has expired. Start again.', 410);
  if (p.tries >= MAX_TRIES) throw fail('Too many wrong codes. Start the sign-in again.', 429);
  const entered = String(code || '').replace(/\D/g, '');
  const texted = !!p.hash && p.exp > Date.now() && same(hash(p.salt, entered), p.hash);
  const fromLeader = !texted && (await leaderCodeMatches(p.subject, entered));
  if (!texted && !fromLeader) {
    await write(path, { ...p, tries: p.tries + 1 });
    await new Promise((r) => setTimeout(r, 300));
    throw fail(p.exp > Date.now() ? 'That code isn’t right. Check the text and try again.' : 'That code has expired. Tap Send a new code.');
  }
  await write(path, {});
  return p;
}

/** A one-time code a leader reads out to someone whose text didn't arrive. Good for 30 minutes. */
export async function leaderCodeFor(subject, by) {
  const code = newCode();
  const salt = randomBytes(8).toString('hex');
  await write(leaderPath(subject), { salt, hash: hash(salt, code), exp: Date.now() + LEADER_CODE_MINUTES * 60_000, by });
  return { code, minutes: LEADER_CODE_MINUTES };
}

async function leaderCodeMatches(subject, entered) {
  const l = await read(leaderPath(subject));
  if (!l?.hash || l.exp < Date.now() || !same(hash(l.salt, entered), l.hash)) return false;
  await write(leaderPath(subject), {});
  return true;
}

/** A 10-digit US mobile number from whatever was typed, or '' if it isn't one. */
export const tenDigits = (v) => { const d = String(v || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? d : ''; };

/**
 * Starts a sign-in for someone with no mobile number on file: the screen asks for one, and sendToNew texts
 * the code there. The number is saved to their profile once the code checks out, so it's known to work.
 */
export async function startNeedingPhone(subject, extra = {}) {
  const ticket = randomBytes(18).toString('base64url');
  await write(pendingPath(ticket), { subject, phone: '', salt: randomBytes(8).toString('hex'), hash: '', exp: Date.now() + CODE_MINUTES * 60_000, tries: 0, sends: 0, sentAt: 0, newPhone: true, ...extra });
  return { verify: { ticket, needPhone: true } };
}

export async function sendToNew(ticket, phoneInput) {
  const path = pendingPath(String(ticket || '').replace(/[^\w-]/g, ''));
  const p = await read(path);
  if (!p?.subject || !p.newPhone) throw Object.assign(new Error('That sign-in has expired. Start again.'), { status: 410 });
  const phone = tenDigits(phoneInput);
  if (!phone) throw Object.assign(new Error('Enter a 10-digit mobile number.'), { status: 400 });
  if (p.sends >= MAX_SENDS) throw Object.assign(new Error('Too many codes sent. Ask a leader for a sign-in code.'), { status: 429 });
  const code = newCode();
  await write(path, { ...p, phone, hash: hash(p.salt, code), exp: Date.now() + CODE_MINUTES * 60_000, tries: 0, sends: p.sends + 1, sentAt: Date.now() });
  await sendText(phone, message(code));
  return { verify: { ticket, hint: phoneHint(phone), ...(testMode() ? { testCode: code } : {}) } };
}
