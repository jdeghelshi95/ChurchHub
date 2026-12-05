import { personName } from './_lib/names.js';
import { randomBytes, randomInt, createHash, timingSafeEqual } from 'node:crypto';
import { load, read, write, updateJson, readFolder, route, hashPin, weakPin, makeToken, tokenId, tokenValid, pinPath, ytId, leaderCodeOk, nextPersonId } from './_lib/store.js';
import { otherBusy } from './_lib/busy.js';
import { mergeFamilies } from './_lib/family.js';
import { LABEL_SIZES, DEFAULT_LABEL_SIZE } from '../shared/labels.js';
import { codesOn, startCheck, resend, checkCode, leaderCodeFor } from './_lib/textCode.js';
import { setRecordEmail, recordEmails } from './_lib/accounts.js';
import { cleanEmail } from './_lib/emailAuth.js';
import { pending as pendingTeams, decide as decideTeam } from './_lib/teamRequests.js';

// Kids Ministry: families register and check in their children, staff run the rooms.
// Children's details live only in the site's private storage, never in the code.

const TIME_ZONE = 'America/New_York';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
const famPath = (id) => `kids/families/${id}.json`;
const dayPath = (d) => `kids/checkins/${d}.json`;
const chatPath = (id) => `kids/chat/${id}.json`;
const DEFAULT_ROOMS = [
  { id: 'nursery', name: 'Nursery', min: 0, max: 2 },
  { id: 'preschool', name: 'Preschool', min: 3, max: 5 },
  { id: 'elementary', name: 'Elementary', min: 6, max: 11 },
];
const STAFF_ROLES = ['lead', 'teacher', 'assistant', 'checkin'];
const DIAPERS = ['no', 'diapers', 'pullups', 'training'];
const MAX_KIDS = 8;
const THEMES = ['teal', 'blue', 'indigo', 'purple', 'pink', 'red', 'orange', 'green'];

const text = (v, max) => String(v ?? '').trim().slice(0, max);
const phoneOf = (v) => { const d = String(v ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? d : ''; };
const newId = () => randomBytes(6).toString('hex');
const sha = (s) => createHash('sha256').update(String(s)).digest();
const bad = (res, status, error) => res.status(status).json({ error });

function ageOn(birth, date) {
  const [by, bm, bd] = birth.split('-').map(Number);
  const [y, m, d] = date.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
function roomFor(kid, rooms, date) {
  const fixed = rooms.find((r) => r.id === kid.roomId);
  if (fixed) return fixed;
  const age = ageOn(kid.birth, date);
  return rooms.find((r) => age >= r.min && age <= r.max) || rooms[rooms.length - 1];
}
function cleanKid(input, date) {
  const who = personName(input);
  const birth = text(input?.birth, 10);
  if (who.error) return { error: 'Enter the child’s first and last name.' };
  const { name, first, last } = who;
  if (!/^\d{4}-\d\d-\d\d$/.test(birth) || Number.isNaN(Date.parse(birth)) || birth > date || ageOn(birth, date) > 17) return { error: 'Enter a valid birthday.' };
  return {
    kid: {
      name, first, last, birth,
      allergies: text(input.allergies, 200),
      medical: text(input.medical, 300),
      diapers: DIAPERS.includes(input.diapers) ? input.diapers : 'no',
      bottle: text(input.bottle, 200),
      food: text(input.food, 200),
      notes: text(input.notes, 300),
    },
  };
}
const publicFamily = ({ salt, hash, fails, lockUntil, ...f }) => ({ adults: [], ...f, hasPin: !!hash });
const DEFAULT_LABEL = { header: '', footer: '', age: true, room: true, allergy: true, medical: true, food: true, parent: false, date: true, big: false, tall: false, size: DEFAULT_LABEL_SIZE };
const settings = async () => { const s = (await read('kids/settings.json')) || {}; return { rooms: s.rooms?.length ? s.rooms : DEFAULT_ROOMS, label: { ...DEFAULT_LABEL, ...(s.label || {}) } }; };

// Changes to one family's profile. Parents use these on their own family, and Kids Team staff on any family.
const FAMILY_ACTIONS = ['saveKid', 'removeKid', 'saveFamily', 'addAdult', 'removeAdult'];
function editFamily(action, fam, body, date) {
  fam.adults = fam.adults || [];
  if (action === 'saveKid') {
    const { kid, error } = cleanKid(body.kid, date);
    if (error) return error;
    const old = fam.kids.find((k) => k.id === body.kid.id);
    if (old) Object.assign(old, kid);
    else if (fam.kids.length >= MAX_KIDS) return `A family can have up to ${MAX_KIDS} children.`;
    else fam.kids.push({ id: newId(), ...kid });
  } else if (action === 'removeKid') {
    fam.kids = fam.kids.filter((k) => k.id !== body.kidId);
  } else if (action === 'saveFamily') {
    const who = personName(body, 'parent');
    if (who.error) return 'Enter the parent\u2019s first and last name.';
    fam.parent = who.name;
  } else if (action === 'addAdult') {
    const who = personName(body);
    if (who.error) return 'Enter the adult\u2019s first and last name.';
    const name = who.name;
    if (fam.adults.length >= 6) return 'A family can have up to 6 other adults.';
    fam.adults.push({ id: newId(), name, relation: text(body.relation, 40), phone: phoneOf(body.phone) });
  } else if (action === 'removeAdult') {
    fam.adults = fam.adults.filter((a) => a.id !== body.adultId);
  }
  return '';
}

// The pickup codes of a family's children still checked in, as shown on the parent's pass ("K7QX, R2DM").
const familyCodes = (day, fid) => Object.values(day?.entries || {}).filter((e) => e.fid === fid && !e.outAt && e.code).map((e) => e.code).join(', ');

// Checks kids in for a date. Every check-in gets its own new pickup code (made by the database: 4 characters,
// no look-alikes like 0/O or 1/I/L, never live twice at once), which goes on the child's label and the parent's pass.
async function checkIn(date, fam, kidIds, rooms, by) {
  const day = await updateJson(dayPath(date), (d) => {
    d.entries = d.entries || {};
    for (const kid of fam.kids) {
      if (!kidIds.includes(kid.id)) continue;
      const was = d.entries[kid.id];
      if (was && !was.outAt) continue;
      d.entries[kid.id] = { fid: fam.id, kidId: kid.id, name: kid.name, roomId: roomFor(kid, rooms, date).id, inAt: new Date().toISOString(), by };
    }
  });
  return familyCodes(day, fam.id);
}

// The slots one Kids service needs: a teacher and an assistant for each room, plus the check-in desk.
function slotsFor(rooms) {
  const slots = [];
  for (const r of rooms) {
    slots.push({ id: newId(), roomId: r.id, role: 'teacher', label: `${r.name} teacher`, personId: '' });
    slots.push({ id: newId(), roomId: r.id, role: 'assistant', label: `${r.name} assistant`, personId: '' });
  }
  slots.push({ id: newId(), roomId: '', role: 'checkin', label: 'Check-in desk', personId: '' });
  return slots;
}
// Which Kids roles can fill which slot, best match first.
const FITS = { teacher: ['teacher', 'lead'], assistant: ['assistant', 'teacher', 'lead'], checkin: ['checkin', 'assistant', 'lead'] };

async function chatOf(fid) { return (await read(chatPath(fid))) || { messages: [], staffSeen: '', parentSeen: '' }; }
async function addMessage(fid, from, name, body) {
  const msg = text(body, 500);
  if (!msg) return false;
  await updateJson(chatPath(fid), (c) => {
    c.messages = [...(c.messages || []), { from, name, text: msg, at: new Date().toISOString() }].slice(-200);
    c[from === 'parent' ? 'parentSeen' : 'staffSeen'] = new Date().toISOString();
  });
  return true;
}

async function parentView(fam) {
  const date = today();
  const [{ rooms }, day, chat] = await Promise.all([settings(), read(dayPath(date)), chatOf(fam.id)]);
  const entries = Object.values(day?.entries || {}).filter((e) => e.fid === fam.id);
  const history = {};
  const all = await readFolder('kids/checkins/');
  for (const d of Object.values(all)) for (const e of Object.values(d.entries || {})) if (e.fid === fam.id) history[e.kidId] = (history[e.kidId] || 0) + 1;
  return {
    family: publicFamily(fam), date, rooms, entries,
    code: familyCodes(day, fam.id),
    reminder: day?.reminders?.[fam.id] || null,
    chat: chat.messages,
    unread: chat.messages.some((m) => m.from === 'staff' && m.at > (chat.parentSeen || '')),
    history,
    kidRooms: Object.fromEntries(fam.kids.map((k) => [k.id, roomFor(k, rooms, date).id])),
  };
}

async function staffView(staff, people) {
  const date = today();
  const [{ rooms, label }, families, days, chats, materials, sched, busy] = await Promise.all([settings(), readFolder('kids/families/'), readFolder('kids/checkins/'), readFolder('kids/chat/'), read('kids/materials.json'), read('kids/schedule.json'), otherBusy('kids')]);
  const fams = Object.values(families).filter((f) => f.id);
  const day = days[date] || {};
  const kidInfo = {};
  for (const f of fams) for (const k of f.kids) kidInfo[k.id] = { ...k, age: ageOn(k.birth, date), parent: f.parent, phone: f.phone, pickup: (f.adults || []).map((a) => a.name).join(', ') };
  const perKid = {};
  const perDate = [];
  for (const [d, file] of Object.entries(days)) {
    const list = Object.values(file.entries || {});
    if (list.length) perDate.push({ date: d, count: list.length });
    for (const e of list) { const r = perKid[e.kidId] = perKid[e.kidId] || { n: 0, last: '', name: e.name }; r.n++; if (d > r.last) r.last = d; }
  }
  const manager = staff.level === 'admin' || staff.level === 'lead';
  const emails = manager ? (await recordEmails()).families : {};
  return {
    me: staff, date, rooms, label,
    entries: Object.values(day.entries || {}).map((e) => ({ ...e, info: kidInfo[e.kidId] || null })),
    reminders: day.reminders || {},
    families: fams.map((f) => ({ id: f.id, parent: f.parent, phone: f.phone, email: emails[f.id] || '', hasPin: !!f.hash, adults: f.adults || [], code: familyCodes(day, f.id), kids: f.kids.map((k) => ({ ...k, age: ageOn(k.birth, date), roomId: roomFor(k, rooms, date).id })) })).sort((a, b) => a.parent.localeCompare(b.parent)),
    chats: fams.map((f) => { const c = chats[f.id] || {}; const m = c.messages || []; return { fid: f.id, parent: f.parent, kids: f.kids.map((k) => k.name).join(', '), messages: m, unread: m.some((x) => x.from === 'parent' && x.at > (c.staffSeen || '')), last: m[m.length - 1]?.at || '' }; }).filter((c) => c.messages.length || familyCodes(day, c.fid)),
    materials: materials || {},
    teamRequests: manager ? await pendingTeams(['kids']) : [],
    schedule: (sched?.services || []).sort((a, b) => a.date.localeCompare(b.date)),
    busy,
    team: people.filter((p) => p.kids).map((p) => ({ id: p.id, name: p.name, role: p.kids.role })),
    attendance: { perDate: perDate.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60), perKid },
    staff: manager ? people.map((p) => ({ id: p.id, name: p.name, kids: p.kids || null, media: Object.keys(p.roles || {}).length > 0 })) : [],
  };
}

// A child's first name and last initial, for screens a parent uses in public.
const shortName = (name) => { const [first, ...rest] = String(name).trim().split(/\s+/); return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first; };

// Counts for the live board: who is in each room right now, against its capacity and the teachers on the schedule.
async function liveView(details = false) {
  const date = today();
  const [{ rooms }, day, sched, people] = await Promise.all([settings(), read(dayPath(date)), read('kids/schedule.json'), read('people.json')]);
  const families = await readFolder('kids/families/');
  const kids = {};
  for (const f of Object.values(families)) for (const k of f.kids || []) kids[k.id] = k;
  const list = Object.values(day?.entries || {});
  const here = list.filter((e) => !e.outAt);
  const names = Object.fromEntries((people || []).map((p) => [p.id, p.name]));
  const slots = (sched?.services || []).filter((s) => s.date === date).flatMap((s) => s.slots);
  return {
    date,
    updated: new Date().toISOString(),
    // Whether this viewer may open a room to see each child's needs. Supervisors see counts only.
    details,
    totals: { here: here.length, in: list.length, out: list.length - here.length, families: new Set(here.map((e) => e.fid)).size, waiting: here.filter((e) => !e.printedAt).length, care: here.filter((e) => e.care && !e.care.done).length },
    rooms: rooms.map((r) => {
      const inRoom = here.filter((e) => e.roomId === r.id);
      const staffed = slots.filter((s) => s.roomId === r.id && s.personId);
      return {
        id: r.id, name: r.name, min: r.min, max: r.max, cap: r.cap || 0,
        here: inRoom.length,
        allergies: inRoom.filter((e) => kids[e.kidId]?.allergies).length,
        medical: inRoom.filter((e) => kids[e.kidId]?.medical).length,
        diapers: inRoom.filter((e) => kids[e.kidId]?.diapers && kids[e.kidId].diapers !== 'no').length,
        dietary: inRoom.filter((e) => kids[e.kidId]?.food || kids[e.kidId]?.bottle).length,
        care: inRoom.filter((e) => e.care && !e.care.done).length,
        teachers: staffed.map((s) => names[s.personId] || 'Volunteer'),
      };
    }),
    // The latest check-ins, first name and last initial only.
    recent: list.sort((a, b) => b.inAt.localeCompare(a.inAt)).slice(0, 8).map((e) => ({ name: shortName(e.name), roomId: e.roomId, at: e.inAt, by: e.by, out: !!e.outAt })),
    // Check-ins per 15 minutes, for the arrivals chart.
    arrivals: Object.entries(list.reduce((m, e) => { const d = new Date(e.inAt); d.setMinutes(Math.floor(d.getMinutes() / 15) * 15, 0, 0); const k = d.toISOString(); m[k] = (m[k] || 0) + 1; return m; }, {})).sort(),
  };
}

/** Signs a parent in, or with text codes on, texts a code to the family's number and waits for it. */
const parentSignIn = async (fam) => (codesOn() ? startCheck('fam-' + fam.id, fam.phone) : { token: makeToken('fam-' + fam.id, fam.salt), ...(await parentView(fam)) });

export default route(async (req, res, body) => {
  const { action } = body;
  const date = today();

  // ----- Parents -----
  // Parents sign in with an email code now; the old phone-and-PIN sign-in is switched off (LEGACY_SIGNIN=1 for tests).
  if (['register', 'plogin', 'presendCode', 'pcheckCode'].includes(action) && process.env.LEGACY_SIGNIN !== '1') {
    return bad(res, 410, 'ChurchOps now signs you in with an email code. Go to Sign in.');
  }
  if (action === 'register') {
    const parent = text(body.parent, 60);
    const phone = phoneOf(body.phone);
    const pin = String(body.pin || '');
    if (!parent) return bad(res, 400, 'Enter your name.');
    if (!phone) return bad(res, 400, 'Enter a 10-digit mobile number.');
    if (weakPin(pin)) return bad(res, 400, 'Use 4 to 6 digits, and avoid easy ones like 1111 or 1234.');
    const id = newId();
    let taken = false;
    await updateJson('kids/index.json', (ix) => { if (ix[phone]) taken = true; else ix[phone] = id; });
    if (taken) return bad(res, 409, 'That number is already registered. Sign in instead.');
    const salt = randomBytes(16).toString('hex');
    const fam = { id, parent, phone, adults: [], kids: [], createdAt: new Date().toISOString(), salt, hash: hashPin(pin, salt) };
    await write(famPath(id), fam);
    return res.json(await parentSignIn(fam));
  }
  if (action === 'plogin') {
    const phone = phoneOf(body.phone);
    const id = phone && (await read('kids/index.json'))?.[phone];
    const fam = id ? await read(famPath(id)) : null;
    const now = Date.now();
    if (fam?.id && !fam.hash) {
      // The Kids Team made this profile at the desk. The parent finishes it by choosing a PIN.
      const pin = String(body.pin || '');
      if (!body.claim) return bad(res, 409, 'Your family is already on file. Choose a PIN to finish setting up.');
      if (weakPin(pin)) return bad(res, 400, 'Use 4 to 6 digits, and avoid easy ones like 1111 or 1234.');
      fam.salt = randomBytes(16).toString('hex');
      fam.hash = hashPin(pin, fam.salt);
      await write(famPath(id), fam);
      return res.json(await parentSignIn(fam));
    }
    if (!fam?.hash) { await new Promise((r) => setTimeout(r, 400)); return bad(res, 401, 'We couldn\u2019t find that number. Check it, or register your family.'); }
    if (fam.lockUntil > now) return bad(res, 429, 'Too many wrong PINs. Wait 15 minutes and try again.');
    if (hashPin(String(body.pin || ''), fam.salt) !== fam.hash) {
      const fails = (fam.fails || 0) + 1;
      await write(famPath(id), { ...fam, fails: fails >= 5 ? 0 : fails, lockUntil: fails >= 5 ? now + 15 * 60 * 1000 : 0 });
      await new Promise((r) => setTimeout(r, 400));
      return bad(res, 401, 'That PIN is not right. Try again.');
    }
    if (fam.fails) await write(famPath(id), { ...fam, fails: 0, lockUntil: 0 });
    return res.json(await parentSignIn(fam));
  }
  // The second step of a parent's sign-in: the code texted to the family's number.
  if (action === 'presendCode') return res.json(await resend(body.ticket));
  if (action === 'pcheckCode') {
    const p = await checkCode(body.ticket, body.code);
    const fam = p.subject.startsWith('fam-') ? await read(famPath(p.subject.slice(4))) : null;
    if (!fam?.salt) return bad(res, 410, 'That sign-in has expired. Start again.');
    return res.json({ token: makeToken('fam-' + fam.id, fam.salt), ...(await parentView(fam)) });
  }

  const parentToken = req.headers['x-parent-token'];
  if (parentToken) {
    const id = tokenId(parentToken).replace(/^fam-/, '');
    const fam = /^[0-9a-f]{12}$/.test(id) ? await read(famPath(id)) : null;
    if (!fam || !tokenValid(parentToken, fam.salt)) return bad(res, 401, 'Please sign in again.');
    const save = () => write(famPath(fam.id), fam);

    if (FAMILY_ACTIONS.includes(action)) {
      const error = editFamily(action, fam, body, date);
      if (error) return bad(res, 400, error);
      await save();
    } else if (action === 'checkin') {
      const ids = (Array.isArray(body.kidIds) ? body.kidIds : []).filter((k) => fam.kids.some((x) => x.id === k));
      if (!ids.length) return bad(res, 400, 'Pick at least one child.');
      await checkIn(date, fam, ids, (await settings()).rooms, 'parent');
    } else if (action === 'setTheme') {
      if (!THEMES.includes(body.theme)) return bad(res, 400, 'Pick one of the colours.');
      fam.theme = body.theme;
      await save();
    } else if (action === 'psend') {
      if (!(await addMessage(fam.id, 'parent', fam.parent, body.text))) return bad(res, 400, 'Write a message first.');
    } else if (action === 'pseen') {
      await updateJson(chatPath(fam.id), (c) => { c.messages = c.messages || []; c.parentSeen = new Date().toISOString(); });
    } else if (action !== 'pload') {
      return bad(res, 400, 'Unknown action.');
    }
    return res.json(await parentView(fam));
  }

  // ----- Staff -----
  const { people } = await load();
  let staff = null;
  const code = req.headers['x-leader-code'];
  if (leaderCodeOk(code)) staff = { level: 'admin', name: 'Leader' };
  if (!staff) {
    const token = req.headers['x-member-token'];
    const member = people.find((p) => p.id === tokenId(token));
    if (member && (member.access === 'admin' || member.kids || member.access === 'supervisor') && tokenValid(token, (await read(pinPath(member.id)))?.salt)) {
      staff = { level: member.access === 'admin' ? 'admin' : member.kids ? member.kids.role : 'supervisor', name: member.name, id: member.id };
    }
  }
  if (!staff) { await new Promise((r) => setTimeout(r, 400)); return bad(res, 401, 'Kids Ministry is for Kids Team volunteers. Ask your leader for access.'); }
  // Supervisors who don't serve in Kids Ministry can only watch the live board.
  if (staff.level === 'supervisor' && action !== 'live') return bad(res, 403, 'Supervisors can see the live board. Ask a Kids Ministry leader for more access.');
  if (action === 'live') return res.json(await liveView(staff.level !== 'supervisor'));

  // One room's children and their needs, for the live board.
  if (action === 'liveRoom') {
    const [{ rooms }, day, families] = await Promise.all([settings(), read(dayPath(date)), readFolder('kids/families/')]);
    const room = rooms.find((r) => r.id === body.roomId);
    if (!room) return bad(res, 404, 'That room is no longer set up.');
    const fams = Object.values(families);
    const kids = Object.values(day?.entries || {}).filter((e) => !e.outAt && e.roomId === room.id).map((e) => {
      const f = fams.find((x) => x.id === e.fid) || {};
      const k = (f.kids || []).find((x) => x.id === e.kidId) || {};
      return {
        kidId: e.kidId, name: e.name, age: k.birth ? ageOn(k.birth, date) : null, inAt: e.inAt, code: e.code,
        allergies: k.allergies || '', medical: k.medical || '', food: k.food || '', bottle: k.bottle || '', diapers: k.diapers || 'no', notes: k.notes || '',
        parent: f.parent || '', phone: f.phone || '', pickup: (f.adults || []).map((a) => a.name).join(', '),
        care: e.care && !e.care.done ? e.care : null,
      };
    }).sort((a, b) => a.name.localeCompare(b.name));
    return res.json({ room, kids, updated: new Date().toISOString() });
  }

  // ----- Self check-in kiosk -----
  // The kiosk runs on a staff sign-in, but a parent is using it, so these send only what the screen needs.
  if (action === 'kioskLookup') {
    const phone = phoneOf(body.phone);
    const id = phone && (await read('kids/index.json'))?.[phone];
    const fam = id ? await read(famPath(id)) : null;
    if (!fam?.id) { await new Promise((r) => setTimeout(r, 300)); return bad(res, 404, 'We couldn\u2019t find that number. Please visit the check-in desk.'); }
    const [{ rooms }, day] = await Promise.all([settings(), read(dayPath(date))]);
    const here = new Set(Object.values(day?.entries || {}).filter((e) => e.fid === fam.id && !e.outAt).map((e) => e.kidId));
    return res.json({
      fid: fam.id,
      parent: fam.parent.split(' ')[0],
      kids: fam.kids.map((k) => ({ id: k.id, name: shortName(k.name), room: roomFor(k, rooms, date).name, allergy: !!k.allergies, here: here.has(k.id) })),
    });
  }
  if (action === 'kioskCheckin') {
    const fam = /^[0-9a-f]{12}$/.test(body.fid || '') ? await read(famPath(body.fid)) : null;
    const ids = (Array.isArray(body.kidIds) ? body.kidIds : []).filter((k) => fam?.kids.some((x) => x.id === k));
    if (!fam || !ids.length) return bad(res, 400, 'Pick at least one child.');
    const { rooms, label } = await settings();
    const code = await checkIn(date, fam, ids, rooms, 'Self check-in');
    // A kiosk with its own label printer prints these itself, so the print station leaves them alone.
    if (body.printHere) await updateJson(dayPath(date), (day) => { for (const id of ids) { const e = day.entries?.[id]; if (e && !e.printedAt) e.printedAt = new Date().toISOString(); } });
    // Label details, for a kiosk that prints on its own printer.
    const day = await read(dayPath(date));
    const entries = Object.values(day?.entries || {}).filter((e) => e.fid === fam.id && !e.outAt).map((e) => {
      const k = fam.kids.find((x) => x.id === e.kidId) || {};
      return { ...e, info: { age: k.birth ? ageOn(k.birth, date) : null, allergies: k.allergies || '', medical: k.medical || '', food: k.food || '' } };
    });
    return res.json({ code, date, rooms, label, family: { id: fam.id, parent: fam.parent, code }, entries, checkedIn: ids });
  }

  const manager = staff.level === 'admin' || staff.level === 'lead';
  const managerOnly = ['setRooms', 'setStaff', 'addStaff', 'setLabel', 'famDelete', 'famMerge', 'famEmail', 'approveTeam', 'declineTeam', 'schedMonth', 'schedService', 'schedRemove', 'schedSlot', 'schedFill'];
  if (managerOnly.includes(action) && !manager) return bad(res, 403, 'Only a Kids Ministry leader can change this.');

  // A parent's text didn't arrive: a leader gives them a one-time code to type in instead.
  if (action === 'parentCode') {
    if (!manager) return bad(res, 403, 'Only a Kids Ministry leader can give out sign-in codes.');
    const fam = /^[0-9a-f]{12}$/.test(body.fid || '') ? await read(famPath(body.fid)) : null;
    if (!fam?.id) return bad(res, 404, 'Family not found.');
    return res.json(await leaderCodeFor('fam-' + fam.id, staff.name));
  }

  if (FAMILY_ACTIONS.includes(action)) {
    const fam = /^[0-9a-f]{12}$/.test(body.fid || '') ? await read(famPath(body.fid)) : null;
    if (!fam?.id) return bad(res, 404, 'Family not found.');
    const error = editFamily(action, fam, body, date);
    if (error) return bad(res, 400, error);
    await write(famPath(fam.id), fam);
  } else if (action === 'famCreate') {
    const who = personName(body, 'parent');
    const phone = phoneOf(body.phone);
    if (who.error) return bad(res, 400, 'Enter the parent\u2019s first and last name.');
    const parent = who.name;
    if (!phone) return bad(res, 400, 'Enter a 10-digit mobile number.');
    const id = newId();
    let taken = false;
    await updateJson('kids/index.json', (ix) => { if (ix[phone]) taken = true; else ix[phone] = id; });
    if (taken) return bad(res, 409, 'A family with that number is already on file.');
    await write(famPath(id), { id, parent, phone, adults: [], kids: [], createdAt: new Date().toISOString(), madeBy: staff.name });
    return res.json({ ...(await staffView(staff, people)), newFamily: id });
  } else if (action === 'famMerge') {
    const ids = [body.fid, body.mergeId].map((x) => String(x || ''));
    if (!ids.every((x) => /^[0-9a-f]{12}$/.test(x))) return bad(res, 404, 'Family not found.');
    try { await mergeFamilies(ids[0], ids[1]); } catch (e) { if (e.status) return bad(res, e.status, e.message); throw e; }
  } else if (action === 'famDelete') {
    const fam = /^[0-9a-f]{12}$/.test(body.fid || '') ? await read(famPath(body.fid)) : null;
    if (!fam?.id) return bad(res, 404, 'Family not found.');
    await updateJson('kids/index.json', (ix) => { delete ix[fam.phone]; });
    // Emptied, not removed: an empty file is skipped everywhere, and past attendance keeps the child's name.
    await Promise.all([write(famPath(fam.id), {}), write(chatPath(fam.id), {})]);
  } else if (action === 'scheckin') {
    const fam = /^[0-9a-f]{12}$/.test(body.fid || '') ? await read(famPath(body.fid)) : null;
    const ids = (Array.isArray(body.kidIds) ? body.kidIds : []).filter((k) => fam?.kids.some((x) => x.id === k));
    if (!fam || !ids.length) return bad(res, 400, 'Pick a family and at least one child.');
    await checkIn(date, fam, ids, (await settings()).rooms, staff.name);
  } else if (action === 'markPrinted') {
    // The print station, or the desk, records what it printed so nothing prints twice.
    const ids = (Array.isArray(body.kidIds) ? body.kidIds : []).map(String);
    await updateJson(dayPath(date), (day) => {
      for (const id of ids) { const e = day.entries?.[id]; if (e && !e.printedAt) e.printedAt = new Date().toISOString(); }
    });
  } else if (action === 'markUnprinted') {
    // Sends labels back to the print station: when a kiosk's printer failed, or a tablet asks for a reprint.
    const ids = (Array.isArray(body.kidIds) ? body.kidIds : []).map(String);
    await updateJson(dayPath(date), (day) => {
      for (const id of ids) { const e = day.entries?.[id]; if (e && !e.outAt) delete e.printedAt; }
    });
  } else if (action === 'checkout') {
    let result = 'missing';
    await updateJson(dayPath(date), (day) => {
      const e = day.entries?.[body.kidId];
      if (!e || e.outAt) return;
      if (e.code !== String(body.code || '').trim().toUpperCase()) { result = 'mismatch'; return; }
      e.outAt = new Date().toISOString();
      e.outBy = staff.name;
      result = 'ok';
      const left = Object.values(day.entries).some((x) => x.fid === e.fid && !x.outAt);
      if (!left && day.reminders) delete day.reminders[e.fid];
    });
    if (result === 'mismatch') return bad(res, 409, 'That code doesn’t match this child. Do not release. Get a Kids Ministry leader.');
    if (result === 'missing') return bad(res, 404, 'That child isn’t checked in.');
  } else if (action === 'moveRoom') {
    const { rooms } = await settings();
    if (!rooms.some((r) => r.id === body.roomId)) return bad(res, 400, 'Pick a room.');
    await updateJson(dayPath(date), (day) => { const e = day.entries?.[body.kidId]; if (e) e.roomId = body.roomId; });
  } else if (action === 'careRequest' || action === 'careNotify' || action === 'careDone') {
    // A teacher flags a child who needs their parent, like a diaper change. Staff then tell the parent, and clear it once handled.
    let entry = null;
    await updateJson(dayPath(date), (day) => {
      const e = day.entries?.[body.kidId];
      if (!e || e.outAt) return;
      if (action === 'careRequest') {
        const kind = body.kind === 'parent' ? 'parent' : 'diaper';
        e.care = { kind, note: text(body.note, 120), at: new Date().toISOString(), by: staff.name };
      } else if (action === 'careNotify' && e.care) {
        e.care.notified = new Date().toISOString();
        e.care.notifiedBy = staff.name;
      } else if (action === 'careDone' && e.care) {
        e.careLog = [...(e.careLog || []), { ...e.care, done: new Date().toISOString(), doneBy: staff.name }].slice(-20);
        delete e.care;
      }
      entry = { ...e };
    });
    if (!entry) return bad(res, 404, 'That child isn’t checked in.');
    if (action === 'careNotify' && entry.care) {
      const { rooms } = await settings();
      const room = rooms.find((r) => r.id === entry.roomId)?.name || 'the classroom';
      const first = entry.name.split(' ')[0];
      const why = entry.care.kind === 'diaper' ? `${first} needs a diaper change` : `${first} needs you${entry.care.note ? `: ${entry.care.note}` : ''}`;
      await addMessage(entry.fid, 'staff', staff.name, `Please come to ${room}. ${why}.`);
    }
  } else if (action === 'remind') {
    await updateJson(dayPath(date), (day) => {
      const fids = new Set(Object.values(day.entries || {}).filter((e) => !e.outAt && (body.fid ? e.fid === body.fid : !body.roomId || e.roomId === body.roomId)).map((e) => e.fid));
      day.reminders = day.reminders || {};
      for (const fid of fids) day.reminders[fid] = { at: new Date().toISOString(), by: staff.name };
    });
  } else if (action === 'ssend') {
    if (!/^[0-9a-f]{12}$/.test(body.fid || '') || !(await read(famPath(body.fid)))) return bad(res, 404, 'Family not found.');
    if (!(await addMessage(body.fid, 'staff', staff.name, body.text))) return bad(res, 400, 'Write a message first.');
  } else if (action === 'sseen') {
    if (/^[0-9a-f]{12}$/.test(body.fid || '')) await updateJson(chatPath(body.fid), (c) => { c.messages = c.messages || []; c.staffSeen = new Date().toISOString(); });
  } else if (action === 'addMaterial') {
    if (!manager && staff.level !== 'teacher') return bad(res, 403, 'Only teachers and leaders can add material.');
    const { rooms } = await settings();
    const title = text(body.title, 100);
    const note = text(body.note, 2000);
    const url = text(body.url, 300);
    const video = ytId(url);
    const link = !video && /^https:\/\/\S+$/.test(url) ? url : '';
    if (!rooms.some((r) => r.id === body.roomId)) return bad(res, 400, 'Pick a room first.');
    if (url && !video && !link) return bad(res, 400, 'Links need to start with https://');
    if (!title || (!video && !link && !note)) return bad(res, 400, 'Add a title, plus a link or written notes.');
    await updateJson('kids/materials.json', (m) => { (m[body.roomId] = m[body.roomId] || []).push({ id: newId(), title, video, link, note, by: staff.name, at: date }); });
  } else if (action === 'removeMaterial') {
    if (!manager && staff.level !== 'teacher') return bad(res, 403, 'Only teachers and leaders can remove material.');
    await updateJson('kids/materials.json', (m) => { if (m[body.roomId]) m[body.roomId] = m[body.roomId].filter((x) => x.id !== body.id); });
  } else if (action === 'setRooms') {
    const rooms = (Array.isArray(body.rooms) ? body.rooms : []).slice(0, 12).map((r) => ({
      id: /^[a-z0-9]{1,20}$/.test(r.id || '') ? r.id : newId(), name: text(r.name, 40), min: Math.max(0, Math.min(17, Number(r.min) || 0)), max: Math.max(0, Math.min(17, Number(r.max) || 0)),
      // How many children the room can take. 0 means no limit.
      cap: Math.max(0, Math.min(200, Math.round(Number(r.cap) || 0))),
    })).filter((r) => r.name && r.max >= r.min);
    if (!rooms.length) return bad(res, 400, 'Keep at least one room.');
    await updateJson('kids/settings.json', (s) => { s.rooms = rooms; });
  } else if (action === 'schedMonth' || action === 'schedService') {
    const { rooms } = await settings();
    const dates = [];
    if (action === 'schedService') {
      if (!/^\d{4}-\d\d-\d\d$/.test(body.date || '') || Number.isNaN(Date.parse(body.date))) return bad(res, 400, 'Pick the service date.');
      dates.push(body.date);
    } else {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(body.month || '')) return bad(res, 400, 'Pick a month first.');
      const [y, m] = body.month.split('-').map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      // Kids Ministry meets on Saturdays and Sundays. Other dates are added as special services.
      for (let d = 1; d <= last; d++) {
        const day = `${body.month}-${String(d).padStart(2, '0')}`;
        if (day >= date && [6, 0].includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay())) dates.push(day);
      }
      if (!dates.length) return bad(res, 400, 'That month has no Saturdays or Sundays left.');
    }
    await updateJson('kids/schedule.json', (sc) => {
      sc.services = sc.services || [];
      for (const d of dates) {
        if (action === 'schedMonth' && sc.services.some((x) => x.date === d)) continue;
        sc.services.push({ id: newId(), date: d, title: action === 'schedService' ? text(body.title, 60) || 'Special service' : '', slots: slotsFor(rooms) });
      }
    });
  } else if (action === 'schedRemove') {
    await updateJson('kids/schedule.json', (sc) => { sc.services = (sc.services || []).filter((x) => x.id !== body.id); });
  } else if (action === 'schedSlot') {
    const person = body.personId ? people.find((p) => p.id === body.personId && p.kids) : null;
    if (body.personId && !person) return bad(res, 400, 'Pick someone on the Kids Team.');
    const busy = await otherBusy('kids');
    let result = 'missing';
    await updateJson('kids/schedule.json', (sc) => {
      const svc = (sc.services || []).find((x) => x.id === body.serviceId);
      const slot = svc?.slots.find((x) => x.id === body.slotId);
      if (!slot) return;
      if (person && busy[svc.date]?.[person.id]) { result = busy[svc.date][person.id]; return; }
      if (person && svc.slots.some((x) => x !== slot && x.personId === person.id)) { result = 'twice'; return; }
      slot.personId = person ? person.id : '';
      result = 'ok';
    });
    if (result === 'missing') return bad(res, 404, 'That slot is no longer here.');
    if (result === 'twice') return bad(res, 409, `${person.name} already has a spot in this service.`);
    if (result !== 'ok') return bad(res, 409, `${person.name} is already serving that day (${result}). Pick someone else, or free them up there first.`);
  } else if (action === 'schedFill') {
    const [busy, off] = await Promise.all([otherBusy('kids'), readFolder('off/')]);
    const today10 = new Date().toISOString().slice(0, 10);
    const team = people.filter((p) => p.kids);
    await updateJson('kids/schedule.json', (sc) => {
      const counts = {};
      for (const svc of sc.services || []) for (const sl of svc.slots) if (sl.personId) counts[sl.personId] = (counts[sl.personId] || 0) + 1;
      for (const svc of (sc.services || []).filter((x) => x.date >= today10).sort((a, b) => a.date.localeCompare(b.date))) {
        for (const slot of svc.slots) {
          if (slot.personId) continue;
          const free = team.filter((p) => !busy[svc.date]?.[p.id] && !off[p.id]?.[svc.date] && !svc.slots.some((x) => x.personId === p.id));
          const pick = free.filter((p) => FITS[slot.role].includes(p.kids.role))
            .sort((a, b) => FITS[slot.role].indexOf(a.kids.role) - FITS[slot.role].indexOf(b.kids.role) || (counts[a.id] || 0) - (counts[b.id] || 0))[0];
          if (pick) { slot.personId = pick.id; counts[pick.id] = (counts[pick.id] || 0) + 1; }
        }
      }
    });
  } else if (action === 'setLabel') {
    const l = body.label || {};
    const label = { header: text(l.header, 40), footer: text(l.footer, 60) };
    for (const k of ['age', 'room', 'allergy', 'medical', 'food', 'parent', 'date', 'big', 'tall']) label[k] = !!l[k];
    // The DK roll in the printer, so each label prints at exactly that size.
    label.size = LABEL_SIZES.some((s) => s.id === l.size) ? l.size : DEFAULT_LABEL_SIZE;
    await updateJson('kids/settings.json', (st) => { st.label = label; });
  } else if (action === 'addStaff') {
    // A brand-new volunteer who only serves in Kids Ministry.
    const who = personName(body);
    if (who.error) return bad(res, 400, who.error);
    const { name, first, last } = who;
    if (!STAFF_ROLES.includes(body.role)) return bad(res, 400, 'Pick a role.');
    if (people.some((p) => p.name.toLowerCase() === name.toLowerCase())) return bad(res, 409, 'That name is already on the volunteer list. Pick them from the list instead.');
    let number;
    do number = String(randomInt(100000, 1000000)); while (people.some((p) => p.number === number));
    const person = { id: nextPersonId(people), name, first, last, number, roles: {}, kids: { role: body.role } };
    people.push(person);
    await updateJson('people.json', (list) => { if (!list.some((p) => p.id === person.id)) list.push(person); });
  } else if (action === 'approveTeam' || action === 'declineTeam') {
    if (!people.some((p) => p.id === body.personId)) return bad(res, 404, 'That request is no longer here.');
    await decideTeam(body.personId, 'kids', action === 'approveTeam', String(body.role || ''));
    people.splice(0, people.length, ...((await read('people.json')) || []));
  } else if (action === 'famEmail') {
    // The parent's sign-in email: signing in with it opens this family's check-in.
    const fam = /^[0-9a-f]{12}$/.test(body.fid || '') ? await read(famPath(body.fid)) : null;
    if (!fam?.id) return bad(res, 404, 'Family not found.');
    const email = cleanEmail(body.email);
    if (body.email && !email) return bad(res, 400, 'Enter a valid email address.');
    await setRecordEmail({ kind: 'family', id: fam.id, email, name: fam.parent });
  } else if (action === 'setStaff') {
    const person = people.find((p) => p.id === body.personId);
    if (!person) return bad(res, 404, 'Volunteer not found.');
    if (body.role && !STAFF_ROLES.includes(body.role)) return bad(res, 400, 'That role isn’t available.');
    await updateJson('people.json', (list) => { const p = list.find((x) => x.id === person.id); if (p) { if (body.role) p.kids = { role: body.role }; else delete p.kids; } });
    if (body.role) person.kids = { role: body.role }; else delete person.kids;
  } else if (action !== 'sload') {
    return bad(res, 400, 'Unknown action.');
  }
  res.json(await staffView(staff, people));
});
