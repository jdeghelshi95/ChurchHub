import { randomBytes } from 'node:crypto';
import { autoSwap, mySlots } from './_lib/swap.js';
import { myOtherDates } from './_lib/busy.js';
import { MONDAY_ROLES, GROUP } from '../shared/roles.js';
import { load, read, write, updateJson, route, keyOf, answersPath, pinPath, offPath, onPath, isServiceDate, hashPin, weakPassword, PASSWORD_RULE, makeToken, tokenId, tokenValid, SHIRT_SIZES, cutoffAt, pastCutoff } from './_lib/store.js';
import { pending as pendingTeams, requestedBy, request as requestTeam, cancel as cancelTeamRequest, onTeam, isTeam, serving, TEAM_LIST } from './_lib/teamRequests.js';
import { markableDates, roster, mark, finish, notificationsFor, readNotifications } from './_lib/attendance.js';
import { panel, saveReport, leaderNote } from './_lib/cells.js';
import { givingFor, giveOnline, financeBoard, recordGift, voidGift, connectStart, connectCheck, audit } from './_lib/giving.js';
import { churchHome } from './_lib/churchHome.js';
import { calendar, calendarMeta, saveEntry, removeEntry, restoreEntry, teamNeeds, unfilled, setNeed, saveRoom, removeRoom } from './_lib/calendar.js';
import { spaces, takenOn, book, editBooking, cancelBooking, setBlockedDays, allBookings } from './_lib/spaces.js';
import { sq } from './_lib/sb.js';
import { currentOrg } from './_lib/store.js';
import { pendingJoins } from './_lib/accounts.js';
import { myFamily, addChild, searchMembers, requestLink, inviteLink, respondLink, cancelLink } from './_lib/family.js';
import { myRoles, profileOf, saveProfile, joinEncounter, setMilestone } from './_lib/care.js';
import { codesOn, startCheck, startNeedingPhone, sendToNew, resend, checkCode } from './_lib/textCode.js';

const misses = new Map();
const LIMIT = 10;
const WINDOW = 10 * 60 * 1000;
const MAX_PIN_TRIES = 5;
const LOCK_MS = 15 * 60 * 1000;

const readOff = async (id) => (await read(offPath(id))) || {};
const readOn = async (id) => (await read(onPath(id))) || {};
const shirtInfo = async (me) => {
  const [settings, shirts] = await Promise.all([read('settings.json'), read('shirts.json')]);
  const shirtOpen = !settings?.shirtsOff;
  return { shirtOpen, shirt: shirtOpen ? shirts?.[me.id] || '' : '' };
};
const TOO_LATE = 'It\u2019s less than 12 hours before setup, so this can\u2019t be changed here. Please contact your leader.';
// When each date closes: the volunteer's own dates for the countdown, plus dates near today for the calendar.
const closeAt = (mine = []) => {
  const out = Object.fromEntries(mine.map((d) => [d, cutoffAt(d)]));
  for (let i = -1; i < 3; i++) {
    const d = new Date(Date.now() + i * 864e5).toISOString().slice(0, 10);
    if (isServiceDate(d)) out[d] = cutoffAt(d);
  }
  return out;
};
const servesMonday = (me) => MONDAY_ROLES.some((r) => me.roles[GROUP[r]]);

// The church's teams, whether this person serves on each (and as what), and whether they've asked to join.
function teamsFor(me, requested = new Set()) {
  return TEAM_LIST.map((x) => {
    const roles = serving(me, x.id);
    return { id: x.id, label: x.label, ministry: 'Teams', joined: roles.length > 0, roles, requested: !roles.length && requested.has(x.id) };
  });
}

function schedule(me, people, months, answers, off, on, guides, shirt, other = []) {
  const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
  const live = Object.values(months).filter((x) => x.live).sort((a, b) => a.month.localeCompare(b.month)).map((x) => ({
    month: x.month,
    services: x.services.map((s) => ({
      date: s.date,
      slots: Object.fromEntries(Object.entries(s.slots).map(([r, id]) => [r, { name: id ? names[id] || '' : '', me: id === me.id }])),
    })),
  }));
  const days = [0, 1, 2, 3].map((i) => (Object.values(me.roles).some((r) => r[i] === '1') ? '1' : '0')).join('');
  return { me: { name: me.name }, username: me.username || '', months: live, answers, off, on, days, canMon: servesMonday(me), access: me.access || null, theme: me.theme || '', other, kids: me.kids?.role || (me.access === 'admin' ? 'admin' : null), band: me.band?.role || (me.access === 'admin' ? 'admin' : null), myGroups: Object.keys(me.roles), teams: teamsFor(me), guides: Object.fromEntries(Object.keys(me.roles).map((g) => [g, guides?.[g] || []])), ...shirt, closeAt: closeAt(mySlots(months, me.id).map((s) => s.date)) };
}

/** Texts a sign-in code to the volunteer's mobile number, or asks for a number if none is on file. */
const askForCode = (me) => (me.phone ? startCheck(me.id, me.phone) : startNeedingPhone(me.id));

export default route(async (req, res, body) => {
  const { action } = body;
  const { people, months } = await load();

  // The old ways in (member number or username with a PIN or password, and text codes) are switched off:
  // everyone signs in with an email code. LEGACY_SIGNIN=1 turns them back on (local tests only).
  if (['start', 'setPin', 'login', 'sendCode', 'resendCode', 'checkCode'].includes(action) && process.env.LEGACY_SIGNIN !== '1') {
    return res.status(410).json({ error: 'ChurchOps now signs you in with an email code. Go to Sign in.' });
  }

  if (action === 'start' || action === 'setPin' || action === 'login') {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
    const now = Date.now();
    const m = misses.get(ip);
    if (m && now - m.at > WINDOW) misses.delete(ip);
    if (misses.get(ip)?.n >= LIMIT) return res.status(429).json({ error: 'Too many tries. Wait 10 minutes and try again.' });

    const login = String(body.number || '').trim();
    const me = people.find((p) => p.number === login || (p.username && p.username === login.toLowerCase()));
    if (!me) {
      misses.set(ip, { n: (misses.get(ip)?.n || 0) + 1, at: now });
      await new Promise((r) => setTimeout(r, 400));
      return res.status(401).json({ error: 'We couldn\u2019t find that member number or username. Check it and try again.' });
    }
    const path = pinPath(me.id);
    const rec = (await read(path)) || {};
    if (action === 'start') return res.json({ hasPin: !!rec.hash });

    const pin = String(body.pin || '');
    if (action === 'setPin') {
      if (rec.hash) return res.status(409).json({ error: 'A PIN is already set. Ask your leader to reset it.' });
      if (weakPassword(pin)) return res.status(400).json({ error: PASSWORD_RULE });
      const salt = randomBytes(16).toString('hex');
      await write(path, { salt, hash: hashPin(pin, salt), fails: 0, lockUntil: 0 });
      if (codesOn()) return res.json(await askForCode(me));
      const answers = (await read(answersPath(me.id))) || {};
      return res.json({ token: makeToken(me.id, salt), ...schedule(me, people, months, answers, await readOff(me.id), await readOn(me.id), await read('guides.json'), await shirtInfo(me), await myOtherDates(me.id)) });
    }

    if (!rec.hash) return res.status(409).json({ error: 'Create a PIN first.' });
    if (rec.lockUntil > now) return res.status(429).json({ error: 'Too many wrong passwords. Wait 15 minutes, or ask your leader to reset it.' });
    if (hashPin(pin, rec.salt) !== rec.hash) {
      const fails = (rec.fails || 0) + 1;
      const locked = fails >= MAX_PIN_TRIES;
      await write(path, { ...rec, fails: locked ? 0 : fails, lockUntil: locked ? now + LOCK_MS : 0 });
      await new Promise((r) => setTimeout(r, 400));
      return res.status(locked ? 429 : 401).json({ error: locked ? 'Too many wrong passwords. Wait 15 minutes, or ask your leader to reset it.' : 'That password is not right. Try again.' });
    }
    if (rec.fails) await write(path, { ...rec, fails: 0, lockUntil: 0 });
    // The password was right. With text codes on, the sign-in finishes once the texted code is typed in.
    if (codesOn()) return res.json(await askForCode(me));
    const answers = (await read(answersPath(me.id))) || {};
    return res.json({ token: makeToken(me.id, rec.salt), ...schedule(me, people, months, answers, await readOff(me.id), await readOn(me.id), await read('guides.json'), await shirtInfo(me), await myOtherDates(me.id)) });
  }

  // ----- The second step of signing in: the code sent by text -----
  if (action === 'sendCode') return res.json(await sendToNew(body.ticket, body.phone));
  if (action === 'resendCode') return res.json(await resend(body.ticket));
  if (action === 'checkCode') {
    const p = await checkCode(body.ticket, body.code);
    const me = people.find((x) => x.id === p.subject);
    const rec = me && (await read(pinPath(me.id)));
    if (!me || !rec?.salt) return res.status(410).json({ error: 'That sign-in has expired. Start again.' });
    // A number given at sign-in is saved once its code has worked, so it's known to be theirs.
    if (p.newPhone && p.phone) await updateJson('people.json', (list) => { const x = list.find((q) => q.id === me.id); if (x) x.phone = p.phone; });
    const answers = (await read(answersPath(me.id))) || {};
    return res.json({ token: makeToken(me.id, rec.salt), ...schedule(me, people, months, answers, await readOff(me.id), await readOn(me.id), await read('guides.json'), await shirtInfo(me), await myOtherDates(me.id)) });
  }

  const id = tokenId(body.token);
  const me = people.find((p) => p.id === id);
  const rec = me ? await read(pinPath(me.id)) : null;
  if (!me || !tokenValid(body.token, rec?.salt)) return res.status(401).json({ error: 'Please sign in again.' });

  const path = answersPath(me.id);
  const answers = (await read(path)) || {};

  if (action === 'setUsername') {
    const username = String(body.username || '').trim().toLowerCase();
    if (!/^(?=.*[a-z])[a-z0-9._-]{3,20}$/.test(username)) {
      return res.status(400).json({ error: 'Use 3 to 20 letters or numbers, with at least one letter.' });
    }
    let taken = false;
    await updateJson('people.json', (list) => {
      if (list.some((p) => p.id !== me.id && p.username === username)) { taken = true; return; }
      const mine = list.find((p) => p.id === me.id);
      if (mine) mine.username = username;
    });
    if (taken) return res.status(409).json({ error: 'That username is taken. Try another.' });
    return res.json({ username });
  }

  if (action === 'changePassword') {
    // Needs the current password, so someone using an unlocked phone can't change it.
    if (hashPin(String(body.current || ''), rec.salt) !== rec.hash) {
      await new Promise((r) => setTimeout(r, 400));
      return res.status(403).json({ error: 'Your current password isn’t right.' });
    }
    const next = String(body.next || '');
    if (weakPassword(next)) return res.status(400).json({ error: PASSWORD_RULE });
    // A new salt signs out this account's other devices.
    const salt = randomBytes(16).toString('hex');
    await write(pinPath(me.id), { salt, hash: hashPin(next, salt), fails: 0, lockUntil: 0 });
    return res.json({ token: makeToken(me.id, salt) });
  }

  if (action === 'setTheme') {
    if (!['teal', 'blue', 'indigo', 'purple', 'pink', 'red', 'orange', 'green'].includes(body.theme)) return res.status(400).json({ error: 'Pick one of the colours.' });
    await updateJson('people.json', (list) => { const mine = list.find((p) => p.id === me.id); if (mine) mine.theme = body.theme; });
    return res.json({ theme: body.theme });
  }

  if (action === 'setShirt') {
    if (!SHIRT_SIZES.includes(body.size)) return res.status(400).json({ error: 'Pick one size.' });
    if (!(await shirtInfo(me)).shirtOpen) return res.status(409).json({ error: 'Shirt sizes are closed.' });
    await updateJson('shirts.json', (s) => { s[me.id] = body.size; });
    return res.json({ shirt: body.size });
  }

  if (action === 'setOff') {
    const off = {};
    for (const d of Object.keys(body.off || {}).slice(0, 400)) if (body.off[d] && isServiceDate(d)) off[d] = 1;
    const on = {};
    for (const d of Object.keys(body.on || {}).slice(0, 400)) {
      if (body.on[d] && isServiceDate(d) && (servesMonday(me) || new Date(d + 'T12:00:00Z').getUTCDay() !== 1)) on[d] = 1;
    }
    const before = await readOff(me.id);
    if (Object.keys(off).some((d) => !before[d] && pastCutoff(d))) return res.status(409).json({ error: TOO_LATE });
    await Promise.all([write(offPath(me.id), off), write(onPath(me.id), on)]);
    const swaps = await autoSwap(me.id, mySlots(months, me.id).filter((s) => off[s.date]), people);
    return res.json({ off, on, swapped: swaps.length });
  }

  const off = await readOff(me.id);

  if (action === 'answer') {
    const { date, role, answer } = body;
    const service = Object.values(months).filter((x) => x.live).flatMap((x) => x.services).find((s) => s.date === date);
    if (!service || service.slots[role] !== me.id) return res.status(409).json({ error: 'You are no longer on this slot. Refresh to see your latest dates.' });
    if (answer !== 'yes' && answer !== 'no') return res.status(400).json({ error: 'Choose can serve or can’t serve.' });
    if (answer === 'no' && pastCutoff(date) && answers[keyOf(date, role)]?.a !== 'no' && !off[date]) return res.status(409).json({ error: TOO_LATE });
    answers[keyOf(date, role)] = { a: answer, note: String(body.note || '').trim().slice(0, 200), at: new Date().toISOString() };
    await write(path, answers);
    if (answer === 'yes' && off[date]) { delete off[date]; await write(offPath(me.id), off); }
    const swaps = answer === 'no' ? await autoSwap(me.id, [{ date, role }], people) : [];
    const cover = swaps[0] ? (people.find((p) => p.id === swaps[0].to)?.name || '') : null;
    return res.json({ answers, off, swapped: swaps.length, cover });
  }

  if (['joinTeam', 'cancelTeam', 'leaveTeam'].includes(action)) {
    // Joining a team is a request the team's leader approves. Leaving is straight away.
    const team = String(body.team || '');
    if (!isTeam(team)) return res.status(400).json({ error: 'Pick a team.' });
    if (action === 'joinTeam') await requestTeam(me.id, team);
    else await cancelTeamRequest(me.id, team);
    if (action === 'leaveTeam') {
      await updateJson('people.json', (list) => { const x = list.find((p) => p.id === me.id); if (x) onTeam(x, team, false); });
      onTeam(me, team, false);
    }
  }

  if (['attLoad', 'attMark', 'attFinish'].includes(action)) {
    // Taking the roll: the service's diáconos, leaders scheduled that day, pastors and admins.
    const dates = await markableDates(me, await myRoles(me.id));
    if (!dates.length) return res.status(403).json({ error: 'Attendance is taken by the diáconos and leaders serving that day.' });
    const date = String(body.date || dates[0]);
    if (!dates.includes(date)) return res.status(403).json({ error: 'You aren’t serving on that date.' });
    if (action === 'attMark') await mark(date, String(body.personId || ''), String(body.status || ''), null, String(body.service || ''));
    if (action === 'attFinish') await finish(date, body.done !== false);
    return res.json({ dates, ...(await roster(date)) });
  }
  const origin = `https://${String(req.headers['x-forwarded-host'] || req.headers.host || '')}`;
  if (action === 'giving') return res.json(await givingFor(me.id));
  if (action === 'giveOnline') return res.json(await giveOnline(me.id, body, origin));
  if (['finance', 'recordGift', 'voidGift', 'connectStart', 'connectCheck'].includes(action)) {
    // The ledger is for Finance Admins and admins only.
    if (me.access !== 'admin' && !(await myRoles(me.id)).finance) return res.status(403).json({ error: 'Giving records are for Finance Admins.' });
    if (action === 'recordGift') await recordGift(body, me.name);
    if (action === 'voidGift') await voidGift(body.id, me.name);
    if (action === 'connectStart') { await audit(me.name, 'started connecting Stripe', 'church'); return res.json(await connectStart(origin)); }
    if (action === 'connectCheck') await connectCheck();
    return res.json(await financeBoard());
  }
  if (['panel', 'cellReport', 'cellNote'].includes(action)) {
    if (action === 'cellReport') await saveReport(me.id, body);
    if (action === 'cellNote') await leaderNote(me.id, String(body.personId || ''), String(body.method || ''), body.note);
    const p = await panel(me.id, me.access === 'admin');
    if (!p) return res.status(403).json({ error: 'The Leadership Panel is for cell leaders.' });
    return res.json(p);
  }
  if (action === 'readNotifications') await readNotifications(me.id);
  if (action === 'saveProfile') await saveProfile(me.id, body);
  // Someone marking a step they've already done (or taking that back).
  if (action === 'myStep') await setMilestone(me.id, String(body.kind || ''), body.done ? 'completed' : '', String(body.date || ''));
  if (action === 'encounter') await joinEncounter(me.id, String(body.event || ''), !!body.going);
  // The services calendar. Anyone signed in can look; only admins change it. Team leaders report how filling a date is going.
  if (['calendar', 'calSave', 'calRemove', 'calRestore'].includes(action)) {
    const admin = me.access === 'admin';
    if (action !== 'calendar' && !admin) return res.status(403).json({ error: 'Only an admin can change the calendar.' });
    if (action === 'calSave') await saveEntry(body);
    if (action === 'calRemove') await removeEntry(body.key, String(body.scope || 'one'));
    if (action === 'calRestore') await restoreEntry(body.key);
    if (action !== 'calendar') await audit(me.name, action, 'church', '', { title: String(body.title || body.name || '').slice(0, 60), date: String(body.date || ''), scope: String(body.scope || '') });
    return res.json({ entries: await calendar(String(body.from || ''), String(body.to || ''), admin), ...(await calendarMeta()), canEdit: admin, unfilled: admin ? await unfilled() : [] });
  }
  // Cell meeting spaces: a cell's leaders reserve for their own cells; admins for any cell, and they manage the rooms.
  if (['spaces', 'spaceTimes', 'spaceBook', 'spaceEdit', 'spaceCancel', 'spaceDays', 'roomSave', 'roomRemove'].includes(action)) {
    const admin = me.access === 'admin';
    if (!admin && !(await myRoles(me.id)).cellLeader) return res.status(403).json({ error: 'Cell leaders reserve spaces for their cells.' });
    if (action === 'spaceTimes') return res.json({ taken: await takenOn(body.roomId, String(body.date || '')) });
    if (['spaceDays', 'roomSave', 'roomRemove'].includes(action)) {
      if (!admin) return res.status(403).json({ error: 'Only an admin can change the rooms.' });
      if (action === 'spaceDays') await setBlockedDays(body.days);
      if (action === 'roomSave') await saveRoom(body);
      if (action === 'roomRemove') await removeRoom(body.id);
      await audit(me.name, action, 'church', '', { name: String(body.name || '').slice(0, 60) });
    }
    if (action === 'spaceBook') await book(me.id, admin, body);
    if (action === 'spaceEdit') await editBooking(me.id, admin, body);
    if (action === 'spaceCancel') await cancelBooking(me.id, admin, body.id, !!body.following);
    return res.json({ ...(await spaces(me.id, admin)), all: admin ? await allBookings() : [] });
  }
  if (action === 'needs' || action === 'needSet') {
    if (action === 'needSet') await setNeed(me, String(body.key || ''), String(body.team || ''), String(body.status || ''));
    return res.json({ needs: await teamNeeds(me, String(body.only || '')) });
  }
  // My Family: children, and asking another adult to join. A request changes nothing until it's accepted.
  if (action === 'familySearch') return res.json({ people: await searchMembers(me.id, body.q) });
  if (action === 'familyAddChild') await addChild(me.id, body);
  if (action === 'familyRequest') await requestLink(me.id, String(body.personId || ''), String(body.relation || ''));
  if (action === 'familyInvite') await inviteLink(me.id, body.email, String(body.relation || ''), origin);
  if (action === 'familyRespond') await respondLink(me.id, body.id, !!body.accept);
  if (action === 'familyCancel') await cancelLink(me.id, body.id);

  const out = schedule(me, people, months, answers, off, await readOn(me.id), await read('guides.json'), await shirtInfo(me), await myOtherDates(me.id));
  out.teams = teamsFor(me, await requestedBy(me.id));
  out.home = await myRoles(me.id);
  out.home.finance = out.home.finance || me.access === 'admin';
  out.home.canMark = (await markableDates(me, out.home)).length > 0;
  out.notifications = await notificationsFor(me.id);
  out.churchHome = await churchHome();
  out.family = await myFamily(me.id);
  // What's waiting in the workspaces this person runs, shown on their tiles.
  if (me.access === 'admin') {
    const [{ n }] = await sq(`select count(*)::int as n from absence_status where church_id = $1 and state = 'absent'`, [currentOrg().uuid]);
    out.badges = { requests: (await pendingJoins()).length + (await pendingTeams()).length, followUp: n };
  }
  out.profile = await profileOf(me.id, out.teams.some((t) => t.joined));
  res.json(out);
});
