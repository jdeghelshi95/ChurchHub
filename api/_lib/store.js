import { scryptSync, createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { PEOPLE, SCHEDULE } from './seed.js';
import { q } from './db.js';
import { importFromBlob } from './blobImport.js';
import { readPeople, savePeople } from './peopleTable.js';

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
// Church Hub serves many churches ("organizations"). Each request runs for one of them, and everything it reads
// or saves is kept under that church's id, so churches never see each other's data.
export const FIRST_ORG = { id: 'org_medes', name: 'Medes Church', address: '718 Central Ave', city: 'Plainfield', state: 'NJ', zip: '07060', tier: 'base', status: 'active', legacy: true };
/** Requests about Church Hub itself (profiles, finding a church, signing a church up). */
export const SHARED_SCOPE = { id: 'platform', name: 'Church Hub', legacy: false, status: 'active' };
const orgContext = new AsyncLocalStorage();
/** The church this request is for. */
export const currentOrg = () => orgContext.getStore()?.org || FIRST_ORG;
/** Runs fn for one church, so its reads and saves are that church's. */
export const forOrg = (org, fn) => orgContext.run({ org }, fn);

// ----- Records -----
// Each church's records are rows in Postgres (org_docs), one per record, named by a path like 'people.json'
// or 'answers/p12.json'. They move into their own tables area by area; the names stay the same meanwhile.
// Saving {} is how a record is cleared, as before.

// The people list lives in its own tables; the rest of the server still reads and saves it as 'people.json'.
const PEOPLE_DOC = 'people.json';

export async function read(path) {
  if (path === PEOPLE_DOC) { const { list } = await readPeople(currentOrg().id); return list.length ? list : null; }
  const rows = await q('select data from org_docs where org_id = $1 and path = $2', [currentOrg().id, path]);
  return rows[0]?.data ?? null;
}

// Open pages watch one small record per church, so they refresh only when something there changed.
const QUIET = ['pins/', 'verify/'];
const bump = (path) => (QUIET.some((p) => path.startsWith(p)) ? null : saveDoc('version.json', String(Date.now())).catch(() => null));
const saveDoc = (path, data) => q(
  `insert into org_docs (org_id, path, data) values ($1, $2, $3::jsonb)
   on conflict (org_id, path) do update set data = excluded.data, version = org_docs.version + 1, updated_at = now()`,
  [currentOrg().id, path, JSON.stringify(data)],
);

export async function write(path, data) {
  if (path === PEOPLE_DOC) await savePeople(currentOrg().id, Array.isArray(data) ? data : []);
  else await saveDoc(path, data);
  await bump(path);
}

/** Every record in a folder, by the rest of its name: readFolder('answers/') gives { p12: {...}, ... }. */
export async function readFolder(prefix) {
  const rows = await q('select path, data from org_docs where org_id = $1 and left(path, $3) = $2', [currentOrg().id, prefix, prefix.length]);
  return Object.fromEntries(rows.map((r) => [r.path.slice(prefix.length, -'.json'.length), r.data ?? {}]));
}

/** Reads, changes and saves one record. If someone else saved it first, it starts over so neither change is lost. */
export async function updateJson(path, change) {
  const org = currentOrg().id;
  if (path === PEOPLE_DOC) {
    for (let i = 0; ; i++) {
      const { list, rev } = await readPeople(org);
      change(list);
      if (await savePeople(org, list, rev)) { await bump(path); return list; }
      if (i >= 8) throw new Error('Too many people saved this at once. Try again.');
      await new Promise((res) => setTimeout(res, 30 + Math.random() * 120));
    }
  }
  for (let i = 0; ; i++) {
    const row = (await q('select data, version from org_docs where org_id = $1 and path = $2', [org, path]))[0];
    const data = row?.data ?? {};
    change(data);
    const saved = row
      ? await q('update org_docs set data = $3::jsonb, version = version + 1, updated_at = now() where org_id = $1 and path = $2 and version = $4 returning 1', [org, path, JSON.stringify(data), row.version])
      : await q('insert into org_docs (org_id, path, data) values ($1, $2, $3::jsonb) on conflict do nothing returning 1', [org, path, JSON.stringify(data)]);
    if (saved.length) { await bump(path); return data; }
    if (i >= 8) throw new Error('Too many people saved this at once. Try again.');
    await new Promise((res) => setTimeout(res, 30 + Math.random() * 120));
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
  // Only the first church starts with sample data, and only in local tests; every church on Vercel starts empty.
  const sample = currentOrg().legacy && !process.env.VERCEL;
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

/** The old shared leader code. Switched off: everyone signs in with their email. LEGACY_SIGNIN=1 turns it back on (local tests). */
const sha = (s) => createHash('sha256').update(String(s)).digest();
export const leaderCodeOk = (code) => !!code && process.env.LEGACY_SIGNIN === '1' && currentOrg().legacy && !!process.env.LEADER_CODE && timingSafeEqual(sha(code), sha(process.env.LEADER_CODE));

// ----- The list of churches -----
const ORG_COLS = 'id, name, address, city, state, zip, tier, status, legacy, listed, contact_name, contact_email, contact_phone, requested_tier, created_at';
const orgFrom = (r) => r && ({ id: r.id, name: r.name, address: r.address || '', city: r.city, state: r.state, zip: r.zip, tier: r.tier, status: r.status, legacy: r.legacy, listed: r.listed, contactName: r.contact_name, contactEmail: r.contact_email, contactPhone: r.contact_phone, requestedTier: r.requested_tier, createdAt: r.created_at });
// Every request looks its church up, so a short memory saves a query per request.
const orgMemo = new Map();
const forget = (id) => orgMemo.set(id, { at: 0, org: null });
/** One church, or null. */
export async function findOrg(id) {
  const hit = orgMemo.get(id);
  if (hit && Date.now() - hit.at < 10_000) return hit.org;
  const org = orgFrom((await q(`select ${ORG_COLS} from organizations where id = $1`, [String(id)]))[0]) || null;
  orgMemo.set(id, { at: Date.now(), org });
  return org;
}
/** Every church, oldest first. */
export const allOrgs = async () => (await q(`select ${ORG_COLS} from organizations order by created_at`)).map(orgFrom);
/** Churches matching a search, for someone finding theirs. Paused and unlisted churches are left out. */
export async function searchOrgs({ zip = '', city = '', state = '', name = '' }) {
  const clean = (s) => s.toLowerCase().replace(/[%_]/g, '');
  const rows = await q(
    `select ${ORG_COLS} from organizations
     where status <> 'paused' and listed
       and ($1 = '' or left(zip, length($1)) = $1)
       and ($2 = '' or lower(city) like '%' || $2 || '%')
       and ($3 = '' or upper(state) = $3)
       and ($4 = '' or lower(name) like '%' || $4 || '%')
     order by (zip = $5) desc, name limit 25`,
    [zip, clean(city), state, clean(name), zip],
  );
  return rows.map(orgFrom);
}
/** Adds a church. */
export async function createOrg(o) {
  const id = 'org_' + randomHex(5);
  await q(
    `insert into organizations (id, name, city, state, zip, tier, status, contact_name, contact_email, contact_phone, address) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [id, o.name, o.city || '', o.state || '', o.zip || '', o.tier || 'base', o.status || 'pending', o.contactName || '', o.contactEmail || '', o.contactPhone || '', o.address || ''],
  );
  forget(id);
  return findOrg(id);
}
/** Changes a church's tier, status or details. */
export async function updateOrg(id, fields) {
  const cols = { name: 'name', address: 'address', city: 'city', state: 'state', zip: 'zip', tier: 'tier', status: 'status', listed: 'listed', requestedTier: 'requested_tier' };
  const set = Object.entries(fields).filter(([k]) => cols[k]);
  if (set.length) await q(`update organizations set ${set.map(([k], i) => `${cols[k]} = $${i + 2}`).join(', ')} where id = $1`, [id, ...set.map(([, v]) => v)]);
  forget(id);
  return findOrg(id);
}
const randomHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** A church's public face: what someone searching for their church sees. */
export const orgCard = (o) => ({ id: o.id, name: o.name, address: o.address || '', city: o.city || '', state: o.state || '', zip: o.zip || '' });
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
      // The first time the first church is used with the database, its files are copied across from Blob.
      if (org.legacy && !(await importFromBlob(org.id))) return res.status(503).json({ error: 'Church Hub is moving to its new home. Try again in a minute.' });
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
