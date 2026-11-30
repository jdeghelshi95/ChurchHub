import { get, put, list, head } from '@vercel/blob';
import { scryptSync, createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { PEOPLE, SCHEDULE } from './seed.js';

import { ROLES, MONDAY_ROLES, GROUP, SHIRT_SIZES, DAY_BIT, SETUP_TIME } from '../../shared/roles.js';

export { ROLES, MONDAY_ROLES, GROUP, SHIRT_SIZES };
// Monday services only need part of the Media team. Every other service day uses every role.
export const rolesFor = (date) => (new Date(date + 'T12:00:00Z').getUTCDay() === 1 ? MONDAY_ROLES : ROLES);

// Gives upcoming services a slot for any role added since their month was made. Returns how many it added.
export function addMissingRoles(months) {
  const today = new Date().toISOString().slice(0, 10);
  let added = 0;
  for (const m of Object.values(months || {})) for (const s of m.services || []) {
    if (s.date < today) continue;
    for (const r of rolesFor(s.date)) if (!(r in s.slots)) { s.slots[r] = ''; added++; }
  }
  return added;
}

// ----- Organizations -----
// Church Hub serves many churches ("organizations"). Each request runs for one of them, and every file it
// reads or saves sits in that church's folder, so churches never see each other's data. The church that was
// here first keeps the top-level folder it always had, so none of its files had to move.
export const FIRST_ORG = { id: 'org_medes', name: 'Medes Church', city: '', state: '', zip: '', tier: 'base', status: 'active', prefix: '', legacy: true };
/** Requests about Church Hub itself (profiles, finding a church, signing a church up) use the shared folder. */
export const SHARED_SCOPE = { id: 'platform', name: 'Church Hub', prefix: 'platform/', legacy: false, status: 'active' };
const orgContext = new AsyncLocalStorage();
/** The church this request is for. */
export const currentOrg = () => orgContext.getStore()?.org || FIRST_ORG;
const inOrg = (path) => currentOrg().prefix + path;
/** Runs fn for one church, so its reads and saves go to that church's folder. */
export const forOrg = (org, fn) => orgContext.run({ org }, fn);

export async function read(path) {
  return readRaw(inOrg(path));
}
async function readRaw(path) {
  try {
    const r = await get(path, { access: 'private', useCache: false });
    if (!r || !r.stream) return null;
    return JSON.parse(await new Response(r.stream).text());
  } catch (e) {
    if (e?.name === 'BlobNotFoundError' || /not found/i.test(e?.message || '')) return null;
    throw e;
  }
}

const opts = { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType: 'application/json' };

// Open pages watch this one small file, so they refresh only when something changed.
const bump = (path) => (path.startsWith('pins/') || path.startsWith('verify/') ? null : put(inOrg('version.json'), String(Date.now()), opts).catch(() => null));

export async function write(path, data) {
  const r = await put(inOrg(path), JSON.stringify(data), opts);
  await bump(path);
  return r;
}

// Files shared by every church (the list of churches, people's profiles). They live outside any church's folder.
export const readShared = (path) => readRaw('platform/' + path);
export const writeShared = (path, data) => put('platform/' + path, JSON.stringify(data), opts);
export const updateShared = (path, change) => updateRaw('platform/' + path, change, false);

// Reads every file in a folder. It skips empty files, and files unchanged since the last read, to keep storage use low.
const folderCache = new Map();
export async function readFolder(prefix) {
  const out = {};
  const todo = [];
  let cursor;
  const full = inOrg(prefix);
  do {
    const page = await list({ prefix: full, cursor, limit: 1000 });
    for (const b of page.blobs) {
      const id = b.pathname.slice(full.length, -'.json'.length);
      if (b.size <= 2) { out[id] = {}; continue; }
      // The upload time to the millisecond, plus the size, so two saves in the same second still count as a change.
      const stamp = `${new Date(b.uploadedAt).getTime()}:${b.size}`;
      const hit = folderCache.get(b.pathname);
      if (hit?.stamp === stamp) out[id] = hit.data;
      else todo.push({ id, path: b.pathname, stamp });
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  await Promise.all(todo.map(async ({ id, path, stamp }) => {
    const data = (await readRaw(path)) || {};
    folderCache.set(path, { stamp, data });
    out[id] = data;
  }));
  return out;
}

// Reads, changes and saves one file. If someone else saved first, it starts over so neither change is lost.
export const updateJson = (path, change) => updateRaw(inOrg(path), change, path);
async function updateRaw(path, change, bumpAs) {
  for (let i = 0; ; i++) {
    const missing = (e) => {
      if (e?.name === 'BlobNotFoundError' || e?.constructor?.name === 'BlobNotFoundError' || /not found|does not exist/i.test(e?.message || '')) return null;
      throw e;
    };
    // The check value comes from head(): the one on a downloaded file can differ when it arrives compressed.
    const meta = await head(path).catch(missing);
    const r = await get(path, { access: 'private', useCache: false }).catch(missing);
    const data = r?.stream ? JSON.parse(await new Response(r.stream).text()) : {};
    change(data);
    const etag = meta?.etag;
    try {
      await put(path, JSON.stringify(data), { ...opts, ...(etag ? { ifMatch: etag } : {}) });
      if (bumpAs) await bump(bumpAs);
      return data;
    } catch (e) {
      if (i >= 5 || !/precondition|etag|modified/i.test(`${e?.name} ${e?.message}`)) throw e;
      await new Promise((res) => setTimeout(res, 100 + Math.random() * 300));
    }
  }
}

function seedPeople() {
  return PEOPLE.map(([name, number, roles], i) => ({ id: 'p' + i, name, number, roles }));
}

function seedMonths() {
  const months = {};
  for (const [month, text] of Object.entries(SCHEDULE)) {
    const services = text.split(';').map((row) => {
      const [date, cells] = row.split(':');
      const slots = {};
      cells.split(',').forEach((c, i) => {
        if (c === 'x') return;
        slots[ROLES[i]] = c === 'o' ? '' : 'p' + c;
      });
      return { date, slots };
    });
    months[month] = { month, live: false, postedAt: null, services };
  }
  return months;
}

export async function load() {
  let [people, months] = await Promise.all([read('people.json'), read('months.json')]);
  // Only the first church starts with sample data (for testing); a new church starts empty.
  const sample = currentOrg().legacy;
  if (!people) { people = sample ? seedPeople() : []; await write('people.json', people); }
  if (!months) { months = sample ? seedMonths() : {}; await write('months.json', months); }
  if (addMissingRoles(structuredClone(months))) months = await updateJson('months.json', addMissingRoles);
  return { people, months };
}

// Pulls the 11-character video id out of any normal YouTube link.
export const ytId = (url) => String(url || '').match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/)?.[1] || '';

export const keyOf = (date, role) => date + '|' + role;
/** The id for the next person added to a church: p1 for the first, then one more than the highest so far. */
export const nextPersonId = (people) => 'p' + (people.length ? Math.max(...people.map((p) => Number(p.id.slice(1)) || 0)) + 1 : 1);
export const answersPath = (id) => 'answers/' + id + '.json';
export const pinPath = (id) => 'pins/' + id + '.json';
export const offPath = (id) => 'off/' + id + '.json';
export const onPath = (id) => 'on/' + id + '.json';
export const isServiceDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && [5, 6, 0, 1].includes(new Date(d + 'T12:00:00Z').getUTCDay());

// Volunteers can't newly say no within 12 hours of setup. Times are local church time, keyed by weekday.
const TIME_ZONE = 'America/New_York';
const SETUP = SETUP_TIME;
export function cutoffAt(date) {
  const guess = Date.parse(`${date}T${SETUP[new Date(date + 'T12:00:00Z').getUTCDay()]}:00Z`);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(guess);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const local = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return guess - (local - guess) - 12 * 36e5;
}
export const pastCutoff = (date) => Date.now() >= cutoffAt(date);

export const hashPin = (pin, salt) => scryptSync(String(pin), salt, 32).toString('hex');
export const weakPin = (pin) => !/^\d{4,6}$/.test(pin) || /^(\d)\1+$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin);
// Volunteers and admins may use a PIN, or a password of 8 to 64 characters with at least one letter and one number.
export const weakPassword = (s) => (/^\d{4,6}$/.test(s) ? weakPin(s) : !(s.length >= 8 && s.length <= 64 && /[a-z]/i.test(s) && /\d/.test(s)));
export const PASSWORD_RULE = 'Use a 4 to 6 digit PIN (not an easy one like 1234), or a password of at least 8 characters with a letter and a number.';

const TOKEN_DAYS = 60;
// A sign-in works only at the church it was made for. The first church's sign-ins keep their original form,
// so nobody there was signed out by the move to many churches.
const sign = (id, salt, exp) => {
  const org = currentOrg();
  return createHmac('sha256', process.env.SESSION_SECRET).update(`${org.legacy ? '' : org.id + ':'}${id}.${salt}.${exp}`).digest('base64url');
};

/** The shared leader code works only at the first church; other churches sign in with their own accounts. */
const sha = (s) => createHash('sha256').update(String(s)).digest();
export const leaderCodeOk = (code) => !!code && currentOrg().legacy && !!process.env.LEADER_CODE && timingSafeEqual(sha(code), sha(process.env.LEADER_CODE));

// ----- The list of churches -----
const ORGS = 'orgs.json';
let orgCache = { at: 0, orgs: null };
/** Every church, by id. The first church is always there, even before the list has been saved. */
export async function allOrgs(fresh = false) {
  if (fresh || !orgCache.orgs || Date.now() - orgCache.at > 15_000) {
    const saved = (await readShared(ORGS))?.orgs || {};
    orgCache = { at: Date.now(), orgs: { [FIRST_ORG.id]: { ...FIRST_ORG }, ...saved } };
    orgCache.orgs[FIRST_ORG.id] = { ...FIRST_ORG, ...saved[FIRST_ORG.id], prefix: '', legacy: true };
  }
  return orgCache.orgs;
}
export const findOrg = async (id) => (await allOrgs())[id] || null;
/** Saves changes to one church's entry in the list. */
export async function saveOrg(id, change) {
  const data = await updateShared(ORGS, (d) => {
    d.orgs ||= {};
    const base = d.orgs[id] || (id === FIRST_ORG.id ? { ...FIRST_ORG } : null);
    if (base) d.orgs[id] = change({ ...base }) || base;
  });
  orgCache = { at: 0, orgs: null };
  return data.orgs[id];
}
/** A new church's id and folder. */
export const newOrgId = () => 'org_' + randomHex(5);
const randomHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** A church's public face: what someone searching for their church sees. */
export const orgCard = (o) => ({ id: o.id, name: o.name, city: o.city || '', state: o.state || '', zip: o.zip || '' });
export function makeToken(id, salt) {
  const exp = Date.now() + TOKEN_DAYS * 864e5;
  return `${id}.${exp}.${sign(id, salt, exp)}`;
}
export const tokenId = (token) => String(token || '').split('.')[0];
export function tokenValid(token, salt) {
  const [id, exp, mac] = String(token || '').split('.');
  if (!id || !exp || !mac || !salt || Number(exp) < Date.now()) return false;
  const want = Buffer.from(sign(id, salt, exp));
  const got = Buffer.from(mac);
  return want.length === got.length && timingSafeEqual(want, got);
}

// Chooses who takes a slot. First choice: people who picked this weekday or offered this date.
// Last resort, only when nobody in the first group is free: people who serve other days in this role.
// Anyone marked off, or with no days picked for the role, is never chosen.
export function pickFor(people, group, bit, date, { taken, off, on, counts, last, skip }) {
  const order = (a, b) => (counts[a.id] || 0) - (counts[b.id] || 0) || (last[a.id] || '').localeCompare(last[b.id] || '');
  const free = people.filter((p) => p.roles[group] && !taken.has(p.id) && !off[p.id]?.[date] && !(skip && skip(p)));
  const first = free.filter((p) => p.roles[group][bit] === '1' || on[p.id]?.[date]).sort(order)[0];
  if (first) return { pick: first, lastResort: false };
  const backup = free.filter((p) => p.roles[group].includes('1')).sort(order)[0];
  return { pick: backup || null, lastResort: !!backup };
}

// Fills a new month, giving each slot to the available person with the fewest assignments so far.
// How many times each person is scheduled, and their latest date, so turns are shared fairly.
export function tally(months) {
  const counts = {};
  const last = {};
  for (const mo of Object.values(months)) for (const s of mo.services) for (const id of Object.values(s.slots)) {
    if (!id) continue;
    counts[id] = (counts[id] || 0) + 1;
    if (!last[id] || last[id] < s.date) last[id] = s.date;
  }
  return { counts, last };
}

export function buildMonth(month, people, months, off = {}, on = {}) {
  const [y, m] = month.split('-').map(Number);
  const { counts, last } = tally(months);
  const services = [];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  for (let d = 1; d <= days; d++) {
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const bit = DAY_BIT[dow];
    if (bit === undefined) continue;
    const date = `${month}-${String(d).padStart(2, '0')}`;
    const slots = {};
    const taken = new Set();
    for (const role of rolesFor(date)) {
      const { pick } = pickFor(people, GROUP[role], bit, date, { taken, off, on, counts, last });
      slots[role] = pick ? pick.id : '';
      if (pick) { taken.add(pick.id); counts[pick.id] = (counts[pick.id] || 0) + 1; last[pick.id] = date; }
    }
    services.push({ date, slots });
  }
  return { month, live: false, postedAt: null, services };
}

/**
 * Wraps an API handler: POST only, JSON errors, and the church the request is for (the x-org header;
 * pages from before there were many churches send none and mean the first church). A paused church's
 * requests are refused. shared: true runs without a church, for the list of churches and profiles.
 */
export function route(handler, { shared = false } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
    try {
      if (shared) return await forOrg(SHARED_SCOPE, () => handler(req, res, req.body || {}));
      const org = await findOrg(String(req.headers['x-org'] || FIRST_ORG.id));
      if (!org) return res.status(404).json({ error: 'That church isn\u2019t on Church Hub. Choose your church again.', noOrg: true });
      if (org.status === 'paused') return res.status(403).json({ error: `${org.name} isn\u2019t available on Church Hub right now. Ask a leader at your church.`, paused: true });
      await forOrg(org, () => handler(req, res, req.body || {}));
    } catch (e) {
      // Errors made for the person (like a wrong sign-in code) carry their own status and message.
      if (e?.status && e.status < 600) return res.status(e.status).json({ error: e.message });
      console.error(e);
      res.status(500).json({ error: 'The site had a problem saving or loading. Try again in a minute.' });
    }
  };
}
