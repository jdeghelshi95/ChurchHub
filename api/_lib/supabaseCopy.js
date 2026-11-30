// Copies one church from the old database (Neon) into Supabase, record by record, through the same mapping the
// app uses (records.js). Safe to run again: records are matched by their ids and updated, not duplicated.
// Refused once someone has signed in to the church on Supabase, so it can't overwrite work done there.
import { tx, sq } from './sb.js';
import { putDoc, getFolder } from './records.js';
import { readNeon, readNeonFolder } from './neonSource.js';

const DOCS = ['people.json', 'kids/settings.json', 'months.json', 'attendance.json', 'swaps.json', 'guides.json', 'settings.json', 'shirts.json',
  'kids/materials.json', 'kids/schedule.json', 'band/songs.json', 'band/sets.json'];
const FOLDERS = ['answers/', 'off/', 'on/', 'kids/families/', 'kids/chat/'];

/** The church's row in Supabase, made or updated from the old one. */
async function churchRow(o) {
  const [r] = await sq(
    `insert into churches (legacy_id, name, address, city, state, zip, listed, tier, requested_tier, status, contact_name, contact_email, contact_phone, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, coalesce($14::timestamptz, now()))
     on conflict (legacy_id) do update set name = excluded.name, address = excluded.address, city = excluded.city, state = excluded.state, zip = excluded.zip,
       listed = excluded.listed, tier = excluded.tier, requested_tier = excluded.requested_tier, status = excluded.status,
       contact_name = excluded.contact_name, contact_email = excluded.contact_email, contact_phone = excluded.contact_phone
     returning id, legacy_id, timezone`,
    [o.id, o.name, o.address || '', o.city || '', o.state || '', o.zip || '', o.listed !== false, o.tier || 'base', o.requested_tier || '', o.status || 'pending',
      o.contact_name || '', o.contact_email || '', o.contact_phone || '', o.created_at || null]);
  return { uuid: r.id, id: r.legacy_id, timezone: r.timezone };
}

export async function copyChurch(o) {
  const ch = await churchRow(o);
  const [signed] = await sq(`select count(*)::int n from memberships where church_id = $1 and status = 'active'`, [ch.uuid]);
  if (signed.n) return { church: o.name, skipped: 'People have signed in to this church on Supabase, so it was not copied over again.' };

  const src = {};
  for (const p of DOCS) src[p] = await readNeon(o.id, p);
  for (const f of FOLDERS) src[f] = await readNeonFolder(o.id, f);
  const days = await readNeonFolder(o.id, 'kids/checkins/');
  const charts = {};
  for (const s of src['band/songs.json']?.items || []) if (s.chart?.fileId) charts[s.chart.fileId] = await readNeon(o.id, `band/files/${s.chart.fileId}.json`);

  await tx(async (c) => {
    for (const p of DOCS) if (src[p] != null) await putDoc(c, ch, p, src[p]);
    for (const f of FOLDERS) for (const [k, v] of Object.entries(src[f])) if (v && Object.keys(v).length) await putDoc(c, ch, `${f}${k}.json`, v);
    for (const [fileId, file] of Object.entries(charts)) if (file?.data) await putDoc(c, ch, `band/files/${fileId}.json`, file);
    // Past check-ins: copied once (not again on a re-run), each with a fresh code, and closed.
    const have = new Set(Object.keys(await getFolder(c, ch, 'kids/checkins/')));
    for (const [date, d] of Object.entries(days)) {
      if (have.has(date) || !d?.entries) continue;
      const doc = { entries: structuredClone(d.entries), reminders: d.reminders || {} };
      for (const e of Object.values(doc.entries)) { delete e.cid; delete e.code; }
      await putDoc(c, ch, `kids/checkins/${date}.json`, doc);
      await putDoc(c, ch, `kids/checkins/${date}.json`, { entries: doc.entries });
    }
    await c.q('select expire_checkins()');
    await c.q('update churches set version = $2 where id = $1', [ch.uuid, Date.now()]);
  });

  const [counts] = await sq(`select
      (select count(*)::int from members where church_id = $1 and legacy_id is not null) as people,
      (select count(*)::int from serving_schedules where church_id = $1) as scheduled,
      (select count(*)::int from availability_answers where church_id = $1) as answers,
      (select count(*)::int from attendance where church_id = $1) as attendance,
      (select count(*)::int from families where church_id = $1) as families,
      (select count(*)::int from children where church_id = $1) as children,
      (select count(*)::int from checkins where church_id = $1) as checkins,
      (select count(*)::int from songs where church_id = $1) as songs,
      (select count(*)::int from setlists where church_id = $1) as setlists`, [ch.uuid]);
  const months = src['months.json'] || {};
  const kidsPlan = src['kids/schedule.json']?.services || [];
  const source = {
    people: (src['people.json'] || []).length,
    scheduled: Object.values(months).reduce((n, mo) => n + (mo.services || []).reduce((m, s) => m + Object.values(s.slots || {}).filter(Boolean).length, 0), 0)
      + kidsPlan.reduce((n, s) => n + (s.slots || []).filter((x) => x.personId).length, 0),
    answers: Object.values(src['answers/']).reduce((n, a) => n + Object.keys(a || {}).length, 0),
    attendance: Object.keys(src['attendance.json'] || {}).length,
    families: Object.values(src['kids/families/']).filter((f) => f?.id).length,
    children: Object.values(src['kids/families/']).reduce((n, f) => n + (f?.kids || []).length, 0),
    checkins: Object.values(days).reduce((n, d) => n + Object.keys(d?.entries || {}).length, 0),
    songs: (src['band/songs.json']?.items || []).length,
    setlists: (src['band/sets.json']?.items || []).length,
  };
  return { church: o.name, source, copied: counts };
}
