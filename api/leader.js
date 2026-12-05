import { personName } from './_lib/names.js';
import { createHash, timingSafeEqual, randomInt, randomBytes } from 'node:crypto';
import { autoSwap } from './_lib/swap.js';
import { otherBusy, asOff } from './_lib/busy.js';
import { DAY_BIT } from '../shared/roles.js';
import { load, read, write, readFolder, updateJson, route, answersPath, pinPath, offPath, onPath, isServiceDate, buildMonth, tally, pickFor, GROUP, tokenId, tokenValid, ytId, SHIRT_SIZES, hashPin, weakPassword, PASSWORD_RULE, makeToken, leaderCodeOk, nextPersonId, currentOrg, orgCard, updateOrg } from './_lib/store.js';
import { codesOn, leaderCodeFor, tenDigits } from './_lib/textCode.js';
import { pendingJoins, approveJoin, declineJoin, setRecordEmail, recordEmails } from './_lib/accounts.js';
import { cleanEmail } from './_lib/emailAuth.js';
import { careBoard, assignLeader, addNote, setRules, setExpected } from './_lib/attendance.js';
import { cellsBoard, saveCell, removeCell, setCellMember, saveSermon } from './_lib/cells.js';
import { audit, auditTrail } from './_lib/giving.js';
import { familiesBoard, adminLink, adminUnlink, mergePeople, mergeFamilies } from './_lib/family.js';
import { serviceTimes, churchEvents, saveServiceTime, removeServiceTime, saveEvent, removeEvent } from './_lib/churchHome.js';
import { extraRoles, setExtraRoles, growthBoard, setMilestone, saveEncounter, removeEncounter, joinEncounter, encounterAttended } from './_lib/care.js';
import { pending as pendingTeams, decide as decideTeam, isTeam, serving as servesOn, TEAM_LIST } from './_lib/teamRequests.js';
import { stateCode } from './_lib/places.js';
import { TIERS } from '../shared/tiers.js';

const sha = (s) => createHash('sha256').update(String(s)).digest();
const allowed = (code) => leaderCodeOk(code);

export default route(async (req, res, body) => {
  const { people, months } = await load();
  let level = allowed(req.headers['x-leader-code']) ? 'admin' : null;
  if (!level) {
    const token = req.headers['x-member-token'];
    const member = people.find((p) => p.id === tokenId(token));
    if (member?.access) {
      const rec = await read(pinPath(member.id));
      if (tokenValid(token, rec?.salt)) level = member.access;
    }
  }
  if (!level) {
    await new Promise((r) => setTimeout(r, 500));
    return res.status(401).json({ error: req.headers['x-member-token'] ? 'This account doesn’t have dashboard access. Ask an admin to set your access on People.' : 'Please sign in.' });
  }
  if (level !== 'admin' && !['load', 'setAttendance'].includes(body.action)) {
    return res.status(403).json({ error: 'Only an admin can make changes.' });
  }
  const { action, month, date, role, personId, live } = body;
  // Extra fields some actions add to the response.
  const extra = {};
  const mo = months[month];

  if (action === 'setSlot') {
    const service = mo?.services.find((s) => s.date === date);
    if (!service || !(role in service.slots)) return res.status(404).json({ error: 'That slot no longer exists.' });
    const person = personId ? people.find((p) => p.id === personId) : null;
    if (personId && !person?.roles[GROUP[role]]) return res.status(400).json({ error: 'That person isn’t qualified for this role.' });
    const elsewhere = personId && (await otherBusy('production'))[date]?.[personId];
    if (elsewhere) return res.status(409).json({ error: `${person.name} is already serving that day (${elsewhere}). Pick someone else, or free them up there first.` });
    service.slots[role] = personId || '';
    await updateJson('months.json', (all) => {
      const s = all[month]?.services.find((x) => x.date === date);
      if (s) s.slots[role] = personId || '';
    });
  } else if (action === 'setLive') {
    if (!mo) return res.status(404).json({ error: 'Month not found.' });
    mo.live = !!live;
    mo.postedAt = live ? new Date().toISOString() : null;
    await updateJson('months.json', (all) => { if (all[month]) { all[month].live = mo.live; all[month].postedAt = mo.postedAt; } });
  } else if (action === 'createMonth') {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '')) return res.status(400).json({ error: 'Pick a month first.' });
    if (mo) return res.status(409).json({ error: 'That month already exists.' });
    months[month] = buildMonth(month, people, months, asOff(await otherBusy('production'), await readFolder('off/')), await readFolder('on/'));
    await write('months.json', months);
  } else if (action === 'fillOpen') {
    if (!mo) return res.status(404).json({ error: 'Month not found.' });
    const [ans, offDays, onNow, busyNow] = await Promise.all([readFolder('answers/'), readFolder('off/'), readFolder('on/'), otherBusy('production')]);
    const offNow = asOff(busyNow, offDays);
    const today = new Date().toISOString().slice(0, 10);
    const saidNo = (id, d) => Object.entries(ans[id] || {}).some(([k, v]) => k.startsWith(d + '|') && v.a === 'no');
    await updateJson('months.json', (all) => {
      const m = all[month];
      if (!m) return;
      const { counts, last } = tally(all);
      for (const s of m.services) {
        if (s.date < today) continue;
        const bit = DAY_BIT[new Date(s.date + 'T12:00:00Z').getUTCDay()];
        const taken = new Set(Object.values(s.slots).filter(Boolean));
        for (const [r, id] of Object.entries(s.slots)) {
          if (id) continue;
          const { pick } = pickFor(people, GROUP[r], bit, s.date, { taken, off: offNow, on: onNow, counts, last, skip: (p) => saidNo(p.id, s.date) });
          if (!pick) continue;
          s.slots[r] = pick.id;
          taken.add(pick.id);
          counts[pick.id] = (counts[pick.id] || 0) + 1;
          last[pick.id] = s.date;
        }
      }
    });
    Object.assign(months, await read('months.json'));
  } else if (action === 'setupAdmin') {
    // Turns the shared leader code into a personal admin login: pick yourself (or add your name), choose a username and password.
    if (!allowed(req.headers['x-leader-code'])) return res.status(403).json({ error: 'Sign in with the leader code to set up an admin login.' });
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!/^(?=.*[a-z])[a-z0-9._-]{3,20}$/.test(username)) return res.status(400).json({ error: 'Use 3 to 20 letters or numbers for the username, with at least one letter.' });
    if (weakPassword(password) || /^\d+$/.test(password)) return res.status(400).json({ error: 'Admins need a password of at least 8 characters with a letter and a number.' });
    let person = people.find((p) => p.id === body.personId);
    if (!person) {
      const who = personName(body);
      if (who.error) return res.status(400).json({ error: 'Pick your name, or type your first and last name if you’re not on the list.' });
      const { name, first, last } = who;
      if (people.some((p) => p.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ error: 'That name is already on the list. Pick it instead.' });
      let number;
      do number = String(randomInt(100000, 1000000)); while (people.some((p) => p.number === number));
      person = { id: nextPersonId(people), name, first, last, number, roles: {} };
      people.push(person);
    }
    if (people.some((p) => p.id !== person.id && p.username === username)) return res.status(409).json({ error: 'That username is taken. Try another.' });
    person.access = 'admin';
    person.username = username;
    await write('people.json', people);
    const salt = randomBytes(16).toString('hex');
    await write(pinPath(person.id), { salt, hash: hashPin(password, salt), fails: 0, lockUntil: 0 });
    extra.adminToken = makeToken(person.id, salt);
    extra.adminUsername = username;
  } else if (action === 'addPerson') {
    const who = personName(body);
    if (who.error) return res.status(400).json({ error: who.error });
    const { name, first, last } = who;
    const roles = {};
    for (const g of new Set(Object.values(GROUP))) if (/^[01]{4}$/.test(body.roles?.[g] || '')) roles[g] = body.roles[g];
    if (!name) return res.status(400).json({ error: 'Enter a name.' });
    if (people.some((p) => p.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ error: 'That name is already on the list.' });
    let number;
    do number = String(randomInt(100000, 1000000)); while (people.some((p) => p.number === number));
    const nextId = nextPersonId(people);
    people.push({ id: nextId, name, ...(first ? { first, last } : {}), number, roles });
    await write('people.json', people);
  } else if (action === 'setPerson') {
    const person = people.find((p) => p.id === personId);
    if (!person) return res.status(404).json({ error: 'Volunteer not found.' });
    if ('name' in body) {
      const who = personName(body);
      if (who.error) return res.status(400).json({ error: who.error });
      const { name } = who;
      if (people.some((p) => p !== person && p.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ error: 'Use a different name.' });
      person.name = name; person.first = who.first; person.last = who.last;
    }
    if ('access' in body) {
      if (!['', 'admin', 'supervisor'].includes(body.access)) return res.status(400).json({ error: 'That access level isn\u2019t available.' });
      if (body.access) person.access = body.access; else delete person.access;
    }
    if (body.clearUsername) delete person.username;
    if ('phone' in body) {
      const phone = tenDigits(body.phone);
      if (body.phone && !phone) return res.status(400).json({ error: 'Enter a 10-digit mobile number.' });
      if (phone) person.phone = phone; else delete person.phone;
    }
    await write('people.json', people);
  } else if (action === 'approveTeam' || action === 'declineTeam') {
    if (!people.some((p) => p.id === personId) || !isTeam(String(body.team || ''))) return res.status(404).json({ error: 'That request is no longer here.' });
    await decideTeam(personId, String(body.team), action === 'approveTeam', String(body.role || ''));
    people.splice(0, people.length, ...((await read('people.json')) || []));
  } else if (action === 'saveServiceTime') {
    await saveServiceTime(body);
  } else if (action === 'removeServiceTime') {
    await removeServiceTime(body.id);
  } else if (action === 'saveEvent') {
    await saveEvent(body);
  } else if (action === 'removeEvent') {
    await removeEvent(body.id);
  } else if (action === 'saveCell') {
    await saveCell(body);
  } else if (action === 'removeCell') {
    await removeCell(body.id);
  } else if (action === 'cellMember') {
    await setCellMember(body.cellId, String(personId || ''), String(body.role || ''));
  } else if (action === 'saveSermon') {
    await saveSermon(body);
  } else if (action === 'assignLeader') {
    await assignLeader(String(personId || ''), String(body.leaderId || ''), body.on !== false);
  } else if (action === 'addNote') {
    await addNote(String(personId || ''), tokenId(req.headers['x-member-token']) || '', String(body.method || ''), body.note);
  } else if (action === 'setAttendanceRules') {
    await setRules(body);
  } else if (action === 'setExpected') {
    await setExpected(String(personId || ''), Array.isArray(body.kinds) ? body.kinds.map(String) : []);
  } else if (action === 'setMilestone') {
    await setMilestone(String(personId || ''), String(body.kind || ''), String(body.status || ''), String(body.date || ''));
  } else if (action === 'saveEncounter') {
    await saveEncounter(body);
  } else if (action === 'removeEncounter') {
    await removeEncounter(body.id);
  } else if (action === 'encounterPerson') {
    await joinEncounter(String(personId || ''), String(body.event || ''), !!body.going);
  } else if (action === 'encounterAttended') {
    await encounterAttended(String(personId || ''), String(body.event || ''), !!body.attended);
  } else if (action === 'setRoles') {
    // Pastor and Finance Admin, alongside whatever else the person is.
    await setExtraRoles(String(personId || ''), Array.isArray(body.roles) ? body.roles.map(String) : []);
  } else if (action === 'setEmail') {
    // The email someone signs in with. Signing in with it opens their record here.
    const person = people.find((p) => p.id === personId);
    if (!person) return res.status(404).json({ error: 'Volunteer not found.' });
    const email = cleanEmail(body.email);
    if (body.email && !email) return res.status(400).json({ error: 'Enter a valid email address.' });
    await setRecordEmail({ kind: 'person', id: person.id, email, name: person.name });
    people.splice(0, people.length, ...((await read('people.json')) || []));
  } else if (action === 'approveJoin') {
    // Someone asked to join with their ChurchOps profile: link them to a volunteer (or add them), or their family.
    await approveJoin(String(body.accountId || ''), { personId: String(body.linkTo || ''), by: 'an admin' });
    people.splice(0, people.length, ...((await read('people.json')) || []));
  } else if (action === 'declineJoin') {
    await declineJoin(String(body.accountId || ''));
  } else if (action === 'setChurch') {
    // The church's name and location, which is how people find it when they sign up.
    const name = String(body.name || '').trim().slice(0, 80);
    const zip = String(body.zip || '').replace(/\D/g, '').slice(0, 5);
    if (!name) return res.status(400).json({ error: 'Enter the church\u2019s name.' });
    if (zip && zip.length !== 5) return res.status(400).json({ error: 'Enter a 5-digit zip code.' });
    // The dashboard's reply below shows the church as it now is.
    Object.assign(currentOrg(), await updateOrg(currentOrg().id, { name, address: String(body.address || '').trim().slice(0, 100), city: String(body.city || '').trim().slice(0, 60), state: stateCode(body.state), zip }));
  } else if (action === 'requestPlan') {
    // Asks ChurchOps to move the church to another plan; the owner confirms it on the owner page.
    if (!TIERS.some((t) => t.id === body.tier)) return res.status(400).json({ error: 'Choose a plan.' });
    const org = currentOrg();
    Object.assign(org, await updateOrg(org.id, { requestedTier: body.tier === org.tier ? '' : body.tier }));
  } else if (action === 'signInCode') {
    // Someone's text didn't arrive: an admin gives them a one-time code to type in instead.
    const person = people.find((p) => p.id === personId);
    if (!person) return res.status(404).json({ error: 'Volunteer not found.' });
    return res.json(await leaderCodeFor(person.id, level === 'admin' ? 'an admin' : ''));
  } else if (action === 'setWeekdays') {
    const person = people.find((p) => p.id === personId);
    if (!person || !Object.values(GROUP).includes(body.group) || !/^[01]{4}$/.test(body.bits || '')) return res.status(400).json({ error: 'That availability could not be saved.' });
    person.roles[body.group] = body.bits;
    await write('people.json', people);
  } else if (action === 'setPersonOff') {
    if (!people.some((p) => p.id === personId)) return res.status(404).json({ error: 'Volunteer not found.' });
    const dates = (Array.isArray(body.dates) ? body.dates : [date]).filter(isServiceDate);
    if (!dates.length) return res.status(400).json({ error: 'Pick a Friday, Saturday, Sunday or Monday.' });
    const off = (await read(offPath(personId))) || {};
    for (const d of dates) { if (body.off) off[d] = 1; else delete off[d]; }
    await write(offPath(personId), off);
  } else if (action === 'setAttendance') {
    const service = mo?.services.find((s) => s.date === date);
    if (!service || !service.slots[role]) return res.status(404).json({ error: 'That slot has nobody assigned.' });
    if (!['', 'P', 'T', 'M', 'E'].includes(body.status)) return res.status(400).json({ error: 'That mark isn\u2019t available.' });
    const k = date + '|' + role;
    await updateJson('attendance.json', (attendance) => {
      if (body.status) attendance[k] = { id: service.slots[role], s: body.status }; else delete attendance[k];
    });
  } else if (action === 'autoFill') {
    if (!mo?.live) return res.status(400).json({ error: 'Post this month first.' });
    const [ans, offNow, onNow] = await Promise.all([readFolder('answers/'), readFolder('off/'), readFolder('on/')]);
    const today = new Date().toISOString().slice(0, 10);
    const cant = {};
    const wrongDay = {};
    for (const s of mo.services) {
      if (s.date < today) continue;
      const bit = DAY_BIT[new Date(s.date + 'T12:00:00Z').getUTCDay()];
      for (const [r, id] of Object.entries(s.slots)) {
        if (!id) continue;
        const a = ans[id]?.[s.date + '|' + r]?.a;
        const person = people.find((p) => p.id === id);
        if (a === 'no' || offNow[id]?.[s.date]) (cant[id] = cant[id] || []).push({ date: s.date, role: r });
        // Someone on a day they didn't pick moves only if they haven't confirmed and a person who picked it is free.
        else if (a !== 'yes' && person && person.roles[GROUP[r]]?.[bit] !== '1' && !onNow[id]?.[s.date]) (wrongDay[id] = wrongDay[id] || []).push({ date: s.date, role: r });
      }
    }
    for (const [id, targets] of Object.entries(cant)) await autoSwap(id, targets, people);
    for (const [id, targets] of Object.entries(wrongDay)) await autoSwap(id, targets, people, false, true);
    Object.assign(months, await read('months.json'));
  } else if (action === 'removeRole') {
    const person = people.find((p) => p.id === personId);
    if (!person?.roles[body.group]) return res.status(404).json({ error: 'That role was not found.' });
    const today = new Date().toISOString().slice(0, 10);
    const left = Object.values(months).flatMap((m) => m.services).filter((s) => s.date >= today)
      .reduce((n, s) => n + Object.entries(s.slots).filter(([r, id]) => id === personId && GROUP[r] === body.group).length, 0);
    if (left) return res.status(409).json({ error: `${person.name} is still on ${left} upcoming date${left === 1 ? '' : 's'} in this role. Move them off first.` });
    delete person.roles[body.group];
    await write('people.json', people);
  } else if (action === 'removePerson') {
    const i = people.findIndex((p) => p.id === personId);
    if (i < 0) return res.status(404).json({ error: 'Volunteer not found.' });
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = Object.values(months).flatMap((m) => m.services).filter((s) => s.date >= today)
      .flatMap((s) => Object.entries(s.slots).filter(([, id]) => id === personId).map(([r]) => ({ date: s.date, role: r })));
    await autoSwap(personId, upcoming, people, true);
    if (upcoming.length) Object.assign(months, await read('months.json'));
    people.splice(i, 1);
    await write('people.json', people);
    await Promise.all([pinPath, answersPath, offPath, onPath].map((pathOf) => write(pathOf(personId), {})));
    await updateJson('shirts.json', (s) => { delete s[personId]; });
  } else if (action === 'addGuide') {
    const title = String(body.title || '').trim().slice(0, 100);
    const note = String(body.note || '').trim().slice(0, 2000);
    const url = String(body.url || '').trim();
    const video = ytId(url);
    if (!Object.values(GROUP).includes(body.group)) return res.status(400).json({ error: 'Pick a role first.' });
    if (url && !video) return res.status(400).json({ error: 'That doesn\u2019t look like a YouTube link.' });
    if (!title || (!video && !note)) return res.status(400).json({ error: 'Add a title, plus a YouTube link or written steps.' });
    const id = randomInt(1e12).toString(36);
    await updateJson('guides.json', (g) => { (g[body.group] = g[body.group] || []).push({ id, title, video, note }); });
  } else if (action === 'removeGuide') {
    await updateJson('guides.json', (g) => { if (g[body.group]) g[body.group] = g[body.group].filter((x) => x.id !== body.id); });
  } else if (action === 'setShirtsOff') {
    await updateJson('settings.json', (s) => { s.shirtsOff = !!body.off; });
  } else if (action === 'setPersonShirt') {
    if (!people.some((p) => p.id === personId)) return res.status(404).json({ error: 'Volunteer not found.' });
    if (body.size && !SHIRT_SIZES.includes(body.size)) return res.status(400).json({ error: 'That size isn\u2019t available.' });
    await updateJson('shirts.json', (s) => { if (body.size) s[personId] = body.size; else delete s[personId]; });
  } else if (action === 'linkFamily') {
    await adminLink(personId, String(body.toPersonId || ''), String(body.relation || ''));
  } else if (action === 'mergeFamilies') {
    await mergeFamilies(String(body.keepId || ''), String(body.mergeId || ''));
  } else if (action === 'unlinkFamily') {
    await adminUnlink(personId);
  } else if (action === 'mergePeople') {
    await mergePeople(String(body.keepId || ''), String(body.mergeId || ''), people.find((p) => p.id === tokenId(req.headers['x-member-token']))?.name || 'Admin');
    // What's sent back was read before the merge: drop the merged profile and point the schedule at the kept one.
    const at = people.findIndex((p) => p.id === body.mergeId);
    if (at >= 0) people.splice(at, 1);
    Object.assign(months, JSON.parse(JSON.stringify(months).replaceAll(`"${body.mergeId}"`, `"${body.keepId}"`)));
  } else if (action === 'resetPin') {
    if (!people.some((p) => p.id === personId)) return res.status(404).json({ error: 'Volunteer not found.' });
    await write(pinPath(personId), {});
  } else if (action !== 'load') {
    return res.status(400).json({ error: 'Unknown action.' });
  }

  const [answers, off, on, pins, attendance, swaps, guides, settings, shirts, busy, kidsSchedule, bandSets] = await Promise.all([readFolder('answers/'), readFolder('off/'), readFolder('on/'), readFolder('pins/'), read('attendance.json'), read('swaps.json'), read('guides.json'), read('settings.json'), read('shirts.json'), otherBusy('production'), read('kids/schedule.json'), read('band/sets.json')]);
  const pinSet = Object.fromEntries(people.map((p) => [p.id, !!pins[p.id]?.hash]));
  // Every change an admin makes goes in the activity log: who, what, and to whom.
  if (action && action !== 'load' && level === 'admin') {
    const actor = people.find((p) => p.id === tokenId(req.headers['x-member-token']))?.name || 'Admin';
    const { token: _t, action: _a, password: _p, pin: _n, ...detail } = body;
    await audit(actor, action, personId ? 'person' : 'church', personId || '', Object.fromEntries(Object.entries(detail).filter(([, v]) => typeof v !== 'object' && String(v).length < 80)));
  }
  const shown = level === 'admin' ? people : people.map(({ number, username, phone, ...p }) => p);
  // Kids and Band schedules feed the pastoral view, so it can show every ministry together.
  const ministries = {
    kids: (kidsSchedule?.services || []).map((s) => ({ date: s.date, title: s.title || '', slots: s.slots.map((x) => ({ label: x.label, personId: x.personId })) })),
    band: (bandSets?.items || []).map((s) => ({ date: s.date, title: s.title || '', players: s.players, songs: s.songs.length })),
  };
  res.json({ ...extra, org: { ...orgCard(currentOrg()), status: currentOrg().status, tier: currentOrg().tier, requestedTier: currentOrg().requestedTier || '' }, joins: level === 'admin' ? await pendingJoins() : [], emails: level === 'admin' ? (await recordEmails()).people : {}, teamRequests: level === 'admin' ? await pendingTeams() : [], extraRoles: level === 'admin' ? await extraRoles() : {}, care: level === 'admin' ? await careBoard() : null, cells: level === 'admin' ? await cellsBoard() : null, audit: level === 'admin' ? await auditTrail(100) : [], families: level === 'admin' ? await familiesBoard() : null, serviceTimes: await serviceTimes(), churchEvents: await churchEvents(100, true), growth: level === 'admin' ? { ...(await growthBoard()), serving: people.filter((p) => TEAM_LIST.some((t) => servesOn(p, t.id).length)).map((p) => p.id) } : null, textCodes: codesOn(), level, busy, ministries, kidsRole: people.find((p) => p.id === tokenId(req.headers['x-member-token']))?.kids?.role || null, people: shown, months, answers, off, on, pinSet, attendance: attendance || {}, swaps: swaps?.items || [], guides: guides || {}, shirtsOff: !!settings?.shirtsOff, shirts: level === 'admin' ? shirts || {} : {} });
});
