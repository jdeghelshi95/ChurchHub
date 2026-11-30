// Copies one church from the current database (Neon) into the Supabase tables.
// Re-runnable: the church's Supabase copy is replaced each time, until someone has signed in there.
// Returns counts from both sides so they can be compared.
import { forOrg, read, readFolder } from './store.js';
import { ROLES, GROUP, GROUP_LABEL, TEAM_OF, SETUP_TIME } from '../../shared/roles.js';

const DEFAULT_ROOMS = [
  { id: 'nursery', name: 'Nursery', min: 0, max: 2 },
  { id: 'preschool', name: 'Preschool', min: 3, max: 5 },
  { id: 'elementary', name: 'Elementary', min: 6, max: 11 },
];
const MARK = { P: 'present', T: 'late', M: 'missed', E: 'excused' };
const MINISTRY = { production: 'Production', diaconado: 'Diaconado', kids: 'Kids', band: 'Band' };
const isDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '');
const split = (name) => { const [first, ...rest] = String(name || '').trim().split(/\s+/); return [first || 'Unknown', rest.join(' ')]; };
// A day string like '1110' has one character per service day (Fri, Sat, Sun, Mon).
const groupsOf = (p) => Object.entries(p.roles || {}).filter(([, days]) => /1/.test(String(days)));

/** Everything this church has in Neon. */
async function readChurch(org) {
  return forOrg(org, async () => {
    const [people, months, answers, off, on, attendance, swaps, guides, settings, shirts,
      kidsSettings, families, days, chats, materials, kidsSchedule, songs, sets] = await Promise.all([
      read('people.json'), read('months.json'), readFolder('answers/'), readFolder('off/'), readFolder('on/'),
      read('attendance.json'), read('swaps.json'), read('guides.json'), read('settings.json'), read('shirts.json'),
      read('kids/settings.json'), readFolder('kids/families/'), readFolder('kids/checkins/'), readFolder('kids/chat/'),
      read('kids/materials.json'), read('kids/schedule.json'), read('band/songs.json'), read('band/sets.json'),
    ]);
    const charts = {};
    for (const s of songs?.items || []) if (s.chart?.fileId) charts[s.chart.fileId] = await read(`band/files/${s.chart.fileId}.json`);
    return {
      people: people || [], months: months || {}, answers, off, on, attendance: attendance || {}, swaps: swaps?.items || [],
      guides: guides || {}, settings: settings || {}, shirts: shirts || {}, kidsSettings: kidsSettings || {},
      families: Object.values(families).filter((f) => f?.id), days, chats, materials: materials || {},
      kidsSchedule: kidsSchedule?.services || [], songs: songs?.items || [], sets: sets?.items || [], charts,
    };
  });
}

/**
 * Copies `org` into Supabase through `db` (anything with query(text, params) → { rows }).
 * `uploadChart(churchId, name, file)` stores a chart file and returns its storage path (optional).
 */
export async function copyChurch(org, db, { uploadChart } = {}) {
  const src = await readChurch(org);
  const notes = [];
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];

  const linked = await one(`select count(*)::int n from members m join churches c on c.id = m.church_id where c.legacy_id = $1 and m.user_id is not null`, [org.id]);
  if (linked?.n) return { church: org.name, skipped: 'People have already signed in to this church on Supabase, so it was not replaced.' };

  await db.query('begin');
  try {
    await db.query(`delete from churches where legacy_id = $1`, [org.id]);
    const church = await one(
      `insert into churches (legacy_id, name, address, city, state, zip, listed, tier, requested_tier, status, contact_name, contact_email, contact_phone, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, coalesce($14::timestamptz, now())) returning id, timezone`,
      [org.id, org.name, org.address || '', org.city || '', org.state || '', org.zip || '', org.listed !== false, org.tier || 'base',
        org.requestedTier || '', org.status || 'pending', org.contactName || '', org.contactEmail || '', org.contactPhone || '', org.createdAt || null]);
    const C = church.id;

    // Services: one per date, at the usual setup time in the church's time zone, through the end of that day.
    const events = {};
    const eventFor = async (date, name = '') => {
      if (!isDate(date)) return null;
      if (!events[date]) {
        const dow = new Date(date + 'T12:00:00Z').getUTCDay();
        events[date] = (await one(
          `insert into events (church_id, name, starts_at, ends_at) values ($1, $2,
             ($3::date + $4::time) at time zone $5, ($3::date + 1)::timestamp at time zone $5) returning id`,
          [C, name || 'Service', date, SETUP_TIME[dow] || '09:00', church.timezone])).id;
      } else if (name) {
        await db.query(`update events set name = $2 where id = $1`, [events[date], name]);
      }
      return events[date];
    };

    // Members.
    const member = {};
    for (const p of src.people) {
      const [first, last] = split(p.name);
      const onTeam = groupsOf(p).length || p.kids || p.band;
      const role = p.access === 'admin' ? 'admin' : p.access === 'supervisor' ? 'staff' : onTeam ? 'volunteer' : 'member';
      member[p.id] = (await one(
        `insert into members (church_id, first_name, last_name, phone, theme, shirt_size, app_role, legacy_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
        [C, first, last, p.phone || null, p.theme || null, src.shirts[p.id] || '', role, p.id])).id;
    }

    // Teams: each sign-up group, plus Kids and Band.
    const team = {};
    const makeTeam = async (key, name, ministry, positions) => {
      team[key] = (await one(`insert into teams (church_id, name, ministry, positions, legacy_id) values ($1, $2, $3, $4, $5) returning id`,
        [C, name, ministry, positions, key])).id;
    };
    for (const g of [...new Set(Object.values(GROUP))]) {
      await makeTeam(g, GROUP_LABEL[g] || g, MINISTRY[TEAM_OF[g]] || '', ROLES.filter((r) => GROUP[r] === g));
    }
    await makeTeam('kids', 'Kids', 'Kids', ['teacher', 'assistant', 'checkin']);
    await makeTeam('band', 'Band', 'Band', []);

    const onTeam = new Set();
    const addToTeam = async (key, personId, { role = 'member', positions = [], days = '' } = {}) => {
      if (!team[key] || !member[personId] || onTeam.has(key + personId)) return;
      onTeam.add(key + personId);
      await db.query(`insert into team_members (church_id, team_id, member_id, team_role, positions, available_days) values ($1, $2, $3, $4, $5, $6)`,
        [C, team[key], member[personId], role, positions, days]);
    };
    for (const p of src.people) {
      for (const [g, days] of groupsOf(p)) await addToTeam(g, p.id, { positions: ROLES.filter((r) => GROUP[r] === g), days: String(days) });
      if (p.kids) await addToTeam('kids', p.id, { role: p.kids.role === 'lead' ? 'leader' : 'member', positions: [p.kids.role] });
      if (p.band) await addToTeam('band', p.id, { role: p.band.role === 'lead' ? 'leader' : 'member', positions: p.band.part ? [p.band.part] : [] });
    }

    // Serving schedules. Someone scheduled for a team they've since left is put back on it, so history stays.
    let doubled = 0;
    const schedule = async (key, date, personId, position, roomId = null) => {
      const ev = await eventFor(date);
      if (!ev || !member[personId] || !team[key]) return;
      await addToTeam(key, personId);
      const r = await db.query(`insert into serving_schedules (church_id, team_id, event_id, member_id, position, room_id)
        values ($1, $2, $3, $4, $5, $6) on conflict do nothing`, [C, team[key], ev, member[personId], position, roomId]);
      if ((r.rowCount ?? r.affectedRows) === 0) doubled++;
    };
    for (const mo of Object.values(src.months)) {
      for (const s of mo.services || []) {
        const ev = await eventFor(s.date);
        if (ev && mo.live) await db.query(`update events set published = true, published_at = $2 where id = $1`, [ev, mo.postedAt || null]);
        for (const [role, personId] of Object.entries(s.slots || {})) if (personId) await schedule(GROUP[role], s.date, personId, role);
      }
    }

    // Availability, attendance, swaps.
    const slotTeam = (role) => team[GROUP[role]];
    for (const [personId, all] of Object.entries(src.answers)) {
      for (const [k, v] of Object.entries(all || {})) {
        const [date, role] = k.split('|');
        const ev = await eventFor(date);
        if (!ev || !member[personId] || !slotTeam(role) || !['yes', 'no'].includes(v?.a)) continue;
        await db.query(`insert into availability_answers (church_id, member_id, event_id, team_id, position, answer, note, answered_at)
          values ($1, $2, $3, $4, $5, $6, $7, coalesce($8::timestamptz, now())) on conflict do nothing`,
          [C, member[personId], ev, slotTeam(role), role, v.a, v.note || '', v.at || null]);
      }
    }
    for (const [list, available] of [[src.off, false], [src.on, true]]) {
      for (const [personId, dates] of Object.entries(list)) {
        for (const d of Object.keys(dates || {})) {
          if (!isDate(d) || !member[personId]) continue;
          await db.query(`insert into member_availability (church_id, member_id, day, available) values ($1, $2, $3, $4) on conflict do nothing`,
            [C, member[personId], d, available]);
        }
      }
    }
    for (const [k, v] of Object.entries(src.attendance)) {
      const [date, role] = k.split('|');
      const ev = await eventFor(date);
      if (!ev || !member[v?.id] || !slotTeam(role) || !MARK[v.s]) continue;
      await db.query(`insert into attendance (church_id, event_id, team_id, position, member_id, mark) values ($1, $2, $3, $4, $5, $6) on conflict do nothing`,
        [C, ev, slotTeam(role), role, member[v.id], MARK[v.s]]);
    }
    for (const s of src.swaps) {
      const ev = await eventFor(s.date);
      if (!ev || !slotTeam(s.role)) continue;
      await db.query(`insert into swaps (church_id, event_id, team_id, position, from_member_id, to_member_id, last_resort, created_at)
        values ($1, $2, $3, $4, $5, $6, $7, coalesce($8::timestamptz, now()))`,
        [C, ev, slotTeam(s.role), s.role, member[s.from] || null, member[s.to] || null, !!s.lastResort, s.at || null]);
    }

    // Guides, keyed by sign-up group (or a ministry for Kids and Band).
    for (const [group, list] of Object.entries(src.guides)) {
      const t = team[group];
      if (!t) { if ((list || []).length) notes.push(`${list.length} guide(s) for "${group}" had no matching team`); continue; }
      let i = 0;
      for (const g of list || []) {
        await db.query(`insert into training_guides (church_id, team_id, title, video, note, position) values ($1, $2, $3, $4, $5, $6)`,
          [C, t, g.title || 'Guide', g.video || '', g.note || '', i++]);
      }
    }
    await db.query(`insert into church_settings (church_id, shirts_open) values ($1, $2)`, [C, !src.settings.shirtsOff]);

    // Kids: rooms, label, families, children, guardians, chat, materials, schedule, check-in history.
    const room = {};
    const rooms = src.kidsSettings.rooms?.length ? src.kidsSettings.rooms : DEFAULT_ROOMS;
    let pos = 0;
    for (const r of rooms) {
      room[r.id] = (await one(`insert into kids_rooms (church_id, name, min_age, max_age, capacity, position) values ($1, $2, $3, $4, $5, $6) returning id`,
        [C, r.name, r.min ?? 0, r.max ?? 17, r.cap || 0, pos++])).id;
    }
    const l = src.kidsSettings.label || {};
    await db.query(`insert into kids_label_settings (church_id, header, footer, show_age, show_room, show_allergy, show_medical, show_food, show_parent, show_date, big_name, tall, label_size)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [C, l.header || '', l.footer || '', l.age ?? true, l.room ?? true, l.allergy ?? true, l.medical ?? true, l.food ?? true,
        l.parent ?? false, l.date ?? true, !!l.big, !!l.tall, l.size || '']);

    const family = {}, child = {};
    for (const f of src.families) {
      const chat = src.chats[f.id] || {};
      family[f.id] = (await one(`insert into families (church_id, name, legacy_id, chat_staff_seen_at, chat_parent_seen_at) values ($1, $2, $3, $4, $5) returning id`,
        [C, f.parent || 'Family', f.id, chat.staffSeen || null, chat.parentSeen || null])).id;
      await db.query(`insert into guardians (church_id, family_id, name, phone, relationship) values ($1, $2, $3, $4, 'parent')`,
        [C, family[f.id], f.parent || 'Parent', f.phone || null]);
      for (const a of f.adults || []) {
        await db.query(`insert into guardians (church_id, family_id, name, phone, relationship) values ($1, $2, $3, $4, $5)`,
          [C, family[f.id], a.name || 'Adult', a.phone || null, a.relation || 'other']);
      }
      for (const k of f.kids || []) {
        const [first, last] = split(k.name);
        child[k.id] = (await one(
          `insert into children (church_id, family_id, first_name, last_name, birthdate, allergies, medical, food, notes, diapers, room_id, legacy_id)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning id`,
          [C, family[f.id], first, last, isDate(k.birth) ? k.birth : null, k.allergies || '', k.medical || '',
            [k.food, k.bottle && `Bottle: ${k.bottle}`].filter(Boolean).join('. '), k.notes || '', k.diapers || 'no', room[k.roomId] || null, k.id])).id;
      }
      for (const m of chat.messages || []) {
        if (!m?.text) continue;
        await db.query(`insert into kids_messages (church_id, family_id, sender, sender_name, body, created_at) values ($1, $2, $3, $4, $5, coalesce($6::timestamptz, now()))`,
          [C, family[f.id], m.from === 'parent' ? 'parent' : 'staff', m.name || '', String(m.text).slice(0, 500), m.at || null]);
      }
    }
    for (const [roomId, list] of Object.entries(src.materials)) {
      if (!room[roomId]) continue;
      for (const m of list || []) {
        await db.query(`insert into kids_materials (church_id, room_id, title, video, link, note, added_by_name, for_date) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [C, room[roomId], m.title || 'Material', m.video || '', m.link || '', m.note || '', m.by || '', isDate(m.at) ? m.at : null]);
      }
    }
    for (const s of src.kidsSchedule) {
      await eventFor(s.date, s.title || '');
      for (const slot of s.slots || []) if (slot.personId) await schedule('kids', s.date, slot.personId, slot.role, room[slot.roomId] || null);
    }
    // Past check-ins keep their times and who picked up; each gets a fresh code in the new format,
    // and none is left active, so no old code works.
    let checkins = 0;
    for (const [date, day] of Object.entries(src.days)) {
      const ev = await eventFor(date);
      for (const e of Object.values(day?.entries || {})) {
        if (!ev || !child[e.kidId]) continue;
        await db.query(`insert into checkins (church_id, child_id, event_id, room_id, checked_in_by_name, checked_in_at, pickup_code, status, checked_out_by_name, checked_out_at)
          values ($1, $2, $3, $4, $5, $6, new_pickup_code(), $7, $8, $9)`,
          [C, child[e.kidId], ev, room[e.roomId] || null, e.by || '', e.inAt || new Date().toISOString(),
            e.outAt ? 'picked_up' : 'expired', e.outBy || '', e.outAt || null]);
        checkins++;
      }
    }

    // Band: songs (chart files go to Storage), set lists with their songs and players.
    const song = {};
    for (const s of src.songs) {
      let chartPath = null, chartName = null;
      const file = s.chart?.fileId && src.charts[s.chart.fileId];
      if (file?.data && uploadChart) {
        chartName = s.chart.name || file.name || 'chart';
        chartPath = await uploadChart(C, `${s.id}-${chartName}`, file);
      } else if (file?.data) notes.push(`chart "${s.chart.name}" not uploaded (no storage here)`);
      song[s.id] = (await one(
        `insert into songs (church_id, team_id, title, artist, song_key, bpm, chart_link, tab_link, video, notes, chart_path, chart_name)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning id`,
        [C, team.band, s.title || 'Song', s.artist || '', s.key || '', s.bpm || '', s.chartLink || '', s.tabLink || '', s.video || '', s.notes || '', chartPath, chartName])).id;
    }
    for (const s of src.sets) {
      const ev = await eventFor(s.date);
      if (!ev) continue;
      const set = (await one(`insert into setlists (church_id, team_id, event_id, title, notes) values ($1, $2, $3, $4, $5) returning id`,
        [C, team.band, ev, s.title || '', s.notes || ''])).id;
      let i = 0;
      for (const id of s.songs || []) if (song[id]) await db.query(`insert into setlist_songs (church_id, setlist_id, song_id, position) values ($1, $2, $3, $4) on conflict do nothing`, [C, set, song[id], i++]);
      for (const p of s.players || []) if (member[p.id]) await db.query(`insert into setlist_players (church_id, setlist_id, member_id, part) values ($1, $2, $3, $4) on conflict do nothing`, [C, set, member[p.id], p.part || '']);
    }

    if (doubled) notes.push(`${doubled} schedule slot(s) skipped: the same person twice on one team in one service`);
    const counts = Object.fromEntries((await db.query(`
      select 'members' t, count(*)::int n from members where church_id = $1 union all
      select 'teams', count(*) from teams where church_id = $1 union all
      select 'teamMembers', count(*) from team_members where church_id = $1 union all
      select 'services', count(*) from events where church_id = $1 union all
      select 'scheduled', count(*) from serving_schedules where church_id = $1 union all
      select 'answers', count(*) from availability_answers where church_id = $1 union all
      select 'daysOffOrOn', count(*) from member_availability where church_id = $1 union all
      select 'attendance', count(*) from attendance where church_id = $1 union all
      select 'families', count(*) from families where church_id = $1 union all
      select 'children', count(*) from children where church_id = $1 union all
      select 'checkins', count(*) from checkins where church_id = $1 union all
      select 'songs', count(*) from songs where church_id = $1 union all
      select 'setlists', count(*) from setlists where church_id = $1`, [C])).rows.map((r) => [r.t, r.n]));
    await db.query('commit');

    const kids = src.families.reduce((n, f) => n + (f.kids || []).length, 0);
    const source = {
      members: src.people.length, families: src.families.length, children: kids, checkins,
      scheduled: Object.values(src.months).reduce((n, mo) => n + (mo.services || []).reduce((m, s) => m + Object.values(s.slots || {}).filter(Boolean).length, 0), 0)
        + src.kidsSchedule.reduce((n, s) => n + (s.slots || []).filter((x) => x.personId).length, 0),
      attendance: Object.keys(src.attendance).length, songs: src.songs.length, setlists: src.sets.length,
    };
    return { church: org.name, id: C, source, copied: counts, notes };
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}

