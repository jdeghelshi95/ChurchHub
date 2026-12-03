// What a member's Home shows: the church, its weekly service times and its upcoming events.
import { sq } from './sb.js';
import { currentOrg, orgCard } from './store.js';

const church = () => currentOrg().uuid;
const bad = (status, message) => Object.assign(new Error(message), { status });
const tz = () => currentOrg().timezone || 'America/New_York';
const isTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s || ''));
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const t = (v, n) => String(v || '').trim().slice(0, n);

export async function serviceTimes() {
  return (await sq(`select id, name, day_of_week as day, to_char(start_time, 'HH24:MI') as start, to_char(end_time, 'HH24:MI') as "end", language, location
                    from service_times where church_id = $1 and active and kind = 'service' and (starts_on is null or starts_on <= current_date + 6) and (until is null or until >= current_date) order by day_of_week, start_time, sort_order`, [church()]))
    .map((r) => ({ id: r.id, name: r.name, day: r.day, start: r.start, end: r.end || '', language: r.language, location: r.location }));
}

/** Events from now on (or all of them for admins), soonest first. Times come back as the church's own clock time. */
export async function churchEvents(limit = 30, all = false) {
  return (await sq(`select id, title, to_char(starts_at at time zone $2, 'YYYY-MM-DD') as date, to_char(starts_at at time zone $2, 'HH24:MI') as time,
                           to_char(ends_at at time zone $2, 'HH24:MI') as "end", location, description, image_url
                    from church_events where church_id = $1 and ($4 or coalesce(ends_at, starts_at + interval '3 hours') >= now()) order by starts_at limit $3`, [church(), tz(), limit, all]))
    .map((r) => ({ id: r.id, title: r.title, date: r.date, time: r.time, end: r.end || '', location: r.location, description: r.description, image: r.image_url }));
}

export async function churchHome() {
  return { church: { ...orgCard(currentOrg()), timezone: tz() }, services: await serviceTimes(), events: await churchEvents() };
}

export async function saveServiceTime(body) {
  const day = Math.floor(Number(body.day));
  if (!(day >= 0 && day <= 6) || !isTime(body.start)) throw bad(400, 'Pick a day and a start time.');
  if (body.end && !isTime(body.end)) throw bad(400, 'Enter the end time as a time.');
  const vals = [church(), t(body.name, 60) || 'Service', day, body.start, body.end || null, t(body.language, 30), t(body.location, 120)];
  if (body.id) await sq(`update service_times set name = $2, day_of_week = $3, start_time = $4::time, end_time = $5::time, language = $6, location = $7, updated_at = now() where church_id = $1 and id = $8`, [...vals, String(body.id)]);
  else await sq(`insert into service_times (church_id, name, day_of_week, start_time, end_time, language, location) values ($1, $2, $3, $4::time, $5::time, $6, $7)`, vals);
}
export async function removeServiceTime(id) {
  await sq('delete from service_times where church_id = $1 and id = $2', [church(), String(id)]);
}

export async function saveEvent(body) {
  const title = t(body.title, 100);
  if (!title) throw bad(400, 'Give the event a title.');
  if (!isDate(body.date) || !isTime(body.time)) throw bad(400, 'Pick the date and start time.');
  if (body.end && !isTime(body.end)) throw bad(400, 'Enter the end time as a time.');
  const image = t(body.image, 500);
  if (image && !/^https:\/\//.test(image)) throw bad(400, 'The picture link must start with https://');
  // The date and time are the church's own clock time.
  const vals = [church(), title, body.date, body.time, tz(), body.end || null, t(body.location, 120), t(body.description, 2000), image];
  const when = `($3::date + $4::time) at time zone $5, case when $6::time is null then null else ($3::date + $6::time) at time zone $5 end`;
  if (body.id) await sq(`update church_events set title = $2, (starts_at, ends_at) = (select ${when}), location = $7, description = $8, image_url = $9, updated_at = now() where church_id = $1 and id = $10`, [...vals, String(body.id)]);
  else await sq(`insert into church_events (church_id, title, starts_at, ends_at, location, description, image_url) values ($1, $2, ${when}, $7, $8, $9)`, vals);
}
export async function removeEvent(id) {
  await sq('delete from church_events where church_id = $1 and id = $2', [church(), String(id)]);
}
