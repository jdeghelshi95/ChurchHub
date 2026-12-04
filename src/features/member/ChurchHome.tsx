import { useState } from 'react';
import { Link } from 'react-router';
import { CalendarDaysIcon, HomeModernIcon } from '@heroicons/react/24/solid';
import { AppIcon } from '@/components/ui/AppIcon';
import { Legend, MonthGrid, MonthNav } from '@/components/ui/MonthCalendar';
import { MapPinIcon } from '@heroicons/react/24/outline';
import { Card, Empty } from '@/components/ui/Card';
import { cn } from '@/lib/cn';
import { clock, dayLabel, locale, nowIn, t } from '@/lib/strings';
import type { ChurchEvent, ChurchHome } from '@/lib/types';
import { useMember } from './MemberContext';

/** Grey blocks shown while a section loads. */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return <div className="grid animate-pulse gap-3" aria-hidden="true">{Array.from({ length: rows }, (_, i) => <div key={i} className="h-16 rounded-2xl bg-gray-200 dark:bg-white/10" />)}</div>;
}

/** The soonest service from now, on the church's own clock: how many days away, and which one. */
function nextOf(home: ChurchHome) {
  const now = nowIn(home.church.timezone);
  return home.services
    .map((s) => ({ s, away: (s.day - now.day + 7) % 7 + (s.day === now.day && (s.end || s.start) < now.time ? 7 : 0) }))
    .sort((a, b) => a.away - b.away || a.s.start.localeCompare(b.s.start))[0];
}

/** The highlighted card at the top of Home: the next service, when it is, and how to get there. */
export function NextService({ home }: { home: ChurchHome }) {
  const { data } = useMember();
  const next = nextOf(home);
  const c = home.church;
  const address = [c.address, c.city, [c.state, c.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  if (!next) {
    return (
      <Card title={t.nextService}>
        <Empty>{t.noServices}</Empty>
        {data?.access === 'admin' && <Link to="/leader/services" className="mt-2 inline-flex rounded-full bg-accent-600 px-4 py-2 text-sm font-semibold text-white hover:bg-accent-500">{t.addServices}</Link>}
      </Card>
    );
  }
  const when = next.away === 0 ? t.today : next.away === 1 ? t.tomorrow : dayLabel(next.s.day);
  return (
    <section aria-label={t.nextService} className="relative overflow-hidden rounded-3xl bg-linear-to-br from-accent-600 to-accent-800 p-5 text-white shadow-lg shadow-accent-600/25 sm:p-6">
      <p className="text-xs font-semibold tracking-wide text-white/75 uppercase">{t.nextService}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{when} · {clock(next.s.start)}</p>
      <p className="mt-0.5 text-sm text-white/85">{next.s.name}{next.s.language ? ` · ${next.s.language}` : ''}{next.s.location ? ` · ${next.s.location}` : ''}</p>
      {address && (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-white/90">
          <span className="inline-flex min-w-0 items-center gap-1.5"><MapPinIcon aria-hidden="true" className="size-4.5 shrink-0" /><span className="truncate">{address}</span></span>
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer" className="rounded-full bg-white/20 px-3.5 py-1.5 font-semibold hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white">{t.directions}</a>
        </p>
      )}
    </section>
  );
}

/** The month at a glance: a dot under each day with a service or an event. Tap a day to see what's on. */
export function ChurchCalendar({ home }: { home: ChurchHome }) {
  const today = nowIn(home.church.timezone).date;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [picked, setPicked] = useState(today);
  const dow = (d: string) => new Date(`${d}T12:00:00`).getDay();
  const servicesOn = (d: string) => home.services.filter((s) => s.day === dow(d));
  const eventsOn = (d: string) => home.events.filter((e) => e.date === d);
  const label = new Date(`${picked}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <Card>
      <MonthNav month={month} onChange={setMonth} />
      <div className="mt-4">
        <MonthGrid month={month} renderDay={(d) => {
          const isToday = d === today, on = d === picked;
          return (
            <button type="button" onClick={() => setPicked(d)} aria-pressed={on} aria-label={`${new Date(`${d}T12:00:00`).toLocaleDateString(locale, { month: 'long', day: 'numeric' })}${servicesOn(d).length ? ', service' : ''}${eventsOn(d).length ? ', event' : ''}`}
              className="mx-auto grid w-full place-items-center gap-1 rounded-xl py-1.5 transition hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-accent-600 dark:hover:bg-white/5">
              <span className={cn('grid size-9 place-items-center rounded-full text-sm font-medium tabular-nums', isToday ? 'bg-rose-500 font-semibold text-white' : on ? 'bg-gray-900 font-semibold text-white dark:bg-white dark:text-gray-900' : 'text-gray-900 dark:text-gray-100')}>{Number(d.slice(8))}</span>
              <span className="flex h-1.5 gap-1">
                {servicesOn(d).length > 0 && <span className="size-1.5 rounded-full bg-accent-500" />}
                {eventsOn(d).length > 0 && <span className="size-1.5 rounded-full bg-rose-500" />}
              </span>
            </button>
          );
        }} />
      </div>
      <div className="mt-3"><Legend items={[{ swatch: <span className="size-2 rounded-full bg-accent-500" />, label: 'Service' }, { swatch: <span className="size-2 rounded-full bg-rose-500" />, label: 'Event' }]} /></div>
      <div className="mt-4 border-t border-gray-100 pt-4 dark:border-white/5" aria-live="polite">
        <p className="text-sm font-semibold text-gray-900 dark:text-white">{label}</p>
        {servicesOn(picked).length + eventsOn(picked).length === 0 ? <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Nothing scheduled.</p> : (
          <ul className="mt-2 grid gap-2.5">
            {servicesOn(picked).map((s) => (
              <li key={s.id} className="flex items-center gap-3"><AppIcon icon={HomeModernIcon} tint="indigo" className="size-10" />
                <span className="min-w-0"><span className="block truncate text-sm font-semibold text-gray-900 dark:text-white">{s.name}</span><span className="block text-sm text-gray-500 dark:text-gray-400">{clock(s.start)}{s.end ? ` – ${clock(s.end)}` : ''}{s.language ? ` · ${s.language}` : ''}</span></span></li>
            ))}
            {eventsOn(picked).map((e) => (
              <li key={e.id} className="flex items-center gap-3"><AppIcon icon={CalendarDaysIcon} tint="red" className="size-10" />
                <span className="min-w-0"><span className="block truncate text-sm font-semibold text-gray-900 dark:text-white">{e.title}</span><span className="block text-sm text-gray-500 dark:text-gray-400">{clock(e.time)}{e.end ? ` – ${clock(e.end)}` : ''}{e.location ? ` · ${e.location}` : ''}</span></span></li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

/** The week's services grouped by day. */
export function WeeklySchedule({ home }: { home: ChurchHome }) {
  if (!home.services.length) return null;
  const days = [...new Set(home.services.map((s) => s.day))];
  return (
    <Card title={t.serviceTimes}>
      <ul className="grid gap-3">
        {days.map((d) => (
          <li key={d} className="rounded-xl bg-gray-50 p-3 dark:bg-white/5">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{dayLabel(d)}</p>
            <ul className="mt-1 grid gap-0.5">
              {home.services.filter((s) => s.day === d).map((s) => <li key={s.id} className="text-sm text-gray-600 dark:text-gray-300"><span className="font-medium text-gray-900 tabular-nums dark:text-white">{clock(s.start)}</span> · {s.name}{s.language ? ` · ${s.language}` : ''}</li>)}
            </ul>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const eventDate = (e: ChurchEvent) => new Date(`${e.date}T12:00:00`);
export function EventRow({ e, full }: { e: ChurchEvent; full?: boolean }) {
  return (
    <li className="flex gap-3 py-3">
      <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-accent-50 text-center text-accent-700 dark:bg-accent-400/15 dark:text-accent-300">
        <span><span className="block text-[0.65rem] font-semibold uppercase">{eventDate(e).toLocaleDateString(locale, { month: 'short' })}</span><span className="block text-xl leading-none font-semibold">{eventDate(e).getDate()}</span></span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-gray-900 dark:text-white">{e.title}</span>
        <span className="block text-sm text-gray-500 dark:text-gray-400">{eventDate(e).toLocaleDateString(locale, { weekday: 'short' })} · {clock(e.time)}{e.end ? ` – ${clock(e.end)}` : ''}{e.location ? ` · ${e.location}` : ''}</span>
        {full && e.description && <span className="mt-1 block text-sm whitespace-pre-wrap text-gray-700 dark:text-gray-300">{e.description}</span>}
      </span>
      {e.image && <img src={e.image} alt="" loading="lazy" className={cn('shrink-0 rounded-xl object-cover', full ? 'size-20' : 'size-14')} />}
    </li>
  );
}

/** The next five events, with a link to all of them. */
export function UpcomingEvents({ home }: { home: ChurchHome }) {
  return (
    <Card title={t.upcomingEvents} aside={home.events.length > 0 ? <Link to="/events" className="text-sm font-semibold text-accent-600 hover:text-accent-500 dark:text-accent-300">{t.seeAll}</Link> : null}>
      {home.events.length === 0 ? <Empty>{t.noEvents}</Empty> : <ul className="divide-y divide-gray-100 dark:divide-white/5">{home.events.slice(0, 5).map((e) => <Link key={e.id} to="/events" className="block rounded-lg focus-visible:outline-2 focus-visible:outline-accent-600"><EventRow e={e} /></Link>)}</ul>}
    </Card>
  );
}

/** Every upcoming event, with its details. */
export function EventsPage() {
  const { data, loading, message, reload } = useMember();
  const home = data?.churchHome;
  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 pt-6 pb-10 sm:px-6">
      <h1 className="text-2xl/7 font-bold text-gray-900 sm:text-3xl sm:tracking-tight dark:text-white">{t.events}</h1>
      {!home ? (loading || !message ? <Skeleton /> : <Card><Empty>{t.loadError}</Empty><button type="button" onClick={() => reload()} className="mt-2 rounded-full bg-accent-600 px-4 py-2 text-sm font-semibold text-white">{t.retry}</button></Card>)
        : <Card>{home.events.length === 0 ? <Empty>{t.noEvents}</Empty> : <ul className="divide-y divide-gray-100 dark:divide-white/5">{home.events.map((e) => <EventRow key={e.id} e={e} full />)}</ul>}</Card>}
    </div>
  );
}
