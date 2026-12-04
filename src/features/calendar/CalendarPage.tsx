import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { MonthGrid, MonthNav } from '@/components/ui/MonthCalendar';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import { addDays, dayName, dt, monthGrid, shortDate, thisMonth, today } from '@/lib/dates';
import { clock } from '@/lib/strings';
import type { CalEntry, CalendarData } from '@/lib/types';
import { useMember } from '@/features/member/MemberContext';
import { memberApi } from '@/features/member/memberApi';
import { NeedList } from './TeamNeeds';

// Colours by type. Green, yellow and orange are kept for team status, so types use other hues.
const KIND = {
  service: { label: 'Service', chip: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200', dot: 'bg-indigo-500' },
  event: { label: 'Event', chip: 'bg-sky-100 text-sky-800 dark:bg-sky-400/20 dark:text-sky-200', dot: 'bg-sky-500' },
  retreat: { label: 'Retreat', chip: 'bg-purple-100 text-purple-800 dark:bg-purple-400/20 dark:text-purple-200', dot: 'bg-purple-500' },
} as const;
const NEED = {
  needed: { label: 'Needed', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-400/20 dark:text-orange-200' },
  in_progress: { label: 'In progress', cls: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-400/20 dark:text-yellow-100' },
  filled: { label: 'Filled', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200' },
} as const;
const time = (e: CalEntry) => (e.start ? clock(e.start) : 'All day');
const on = (e: CalEntry, date: string) => e.date <= date && date <= e.endDate;
const weekStart = (d: string) => addDays(d, -dt(d).getDay());

/** The church calendar: services, events and retreats by month or week. Admins click a day to add or change things. */
export function CalendarPage() {
  const { token, signedIn } = useMember();
  const toast = useToast();
  const [view, setView] = useState<'month' | 'week'>('month');
  const [month, setMonth] = useState(thisMonth());
  const [week, setWeek] = useState(weekStart(today()));
  const [data, setData] = useState<CalendarData | null>(null);
  const [error, setError] = useState('');
  const [day, setDay] = useState<string | null>(null);
  const grid = monthGrid(month).filter(Boolean) as string[];
  const [from, to] = view === 'month' ? [grid[0], grid[grid.length - 1]] : [week, addDays(week, 6)];
  useEffect(() => { if (token) memberApi.calendar(token, from, to).then(setData, (e) => setError((e as Error).message)); }, [token, from, to]);
  if (!signedIn || !token) return <Frame><Empty>Please <Link className="font-semibold text-accent-600" to="/signin?next=/calendar">sign in</Link>.</Empty></Frame>;
  if (error) return <Frame><Empty>{error}</Empty></Frame>;
  const entries = data?.entries || [];
  const run = async (p: Promise<CalendarData>, done: string) => { try { setData(await p); toast(done); return true; } catch (e) { toast((e as Error).message); return false; } };

  const cell = (date: string) => {
    const list = entries.filter((e) => on(e, date));
    const isToday = date === today();
    return (
      <button type="button" onClick={() => setDay(date)} aria-label={`${dayName(date)}: ${list.length ? list.map((e) => e.title).join(', ') : 'nothing'}`}
        className="flex min-h-16 w-full flex-col gap-0.5 border-t border-gray-100 p-1 text-left transition hover:bg-accent-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-600 sm:min-h-28 dark:border-white/5 dark:hover:bg-white/5">
        <span className={cn('grid size-6 place-items-center self-center rounded-full text-xs font-semibold sm:self-start', isToday ? 'bg-accent-600 text-white' : 'text-gray-700 dark:text-gray-300')}>{Number(date.slice(8))}</span>
        <span className="flex flex-wrap justify-center gap-0.5 sm:hidden">{list.slice(0, 4).map((e) => <span key={e.key} className={cn('size-1.5 rounded-full', e.skipped ? 'bg-gray-300' : KIND[e.kind].dot)} />)}</span>
        <span className="hidden w-full flex-col gap-0.5 sm:flex">
          {list.slice(0, 3).map((e) => <span key={e.key} className={cn('truncate rounded px-1 py-0.5 text-[0.7rem] font-medium', e.skipped ? 'bg-gray-100 text-gray-400 line-through dark:bg-white/5' : KIND[e.kind].chip)}>{e.start && date === e.date ? `${clock(e.start).replace(':00', '').replace(' ', '')} ` : ''}{e.title}</span>)}
          {list.length > 3 && <span className="px-1 text-[0.7rem] text-gray-500">+{list.length - 3} more</span>}
        </span>
      </button>
    );
  };

  return (
    <Frame>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl/7 font-bold text-gray-900 sm:text-3xl sm:tracking-tight dark:text-white">Calendar</h1>
        <Segmented label="View" value={view} onChange={setView} options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }]} />
      </div>
      <Card>
        {view === 'month' ? (
          <>
            <MonthNav month={month} onChange={setMonth} />
            <div className="mt-3">{data ? <MonthGrid month={month} weekdays="short" renderDay={cell} /> : <Empty>Loading…</Empty>}</div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{shortDate(week)} – {shortDate(addDays(week, 6))}</h2>
              <div className="flex gap-1.5">{week !== weekStart(today()) && <Button onClick={() => setWeek(weekStart(today()))}>This week</Button>}<Button aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}>←</Button><Button aria-label="Next week" onClick={() => setWeek(addDays(week, 7))}>→</Button></div>
            </div>
            {!data ? <Empty>Loading…</Empty> : (
              <ul className="mt-3 grid gap-2 lg:grid-cols-7">
                {Array.from({ length: 7 }, (_, i) => addDays(week, i)).map((date) => {
                  const list = entries.filter((e) => on(e, date));
                  return (
                    <li key={date} className="grid">
                      <button type="button" onClick={() => setDay(date)} aria-label={`${dayName(date)}: ${list.length} on the calendar`} className={cn('flex min-h-24 flex-col gap-1.5 rounded-xl p-2 text-left ring-1 transition hover:bg-accent-50/60 focus-visible:outline-2 focus-visible:outline-accent-600 dark:hover:bg-white/5', date === today() ? 'ring-accent-500' : 'ring-gray-900/10 dark:ring-white/10')}>
                        <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">{dt(date).toLocaleDateString('en-US', { weekday: 'short' })} <span className="text-gray-900 dark:text-white">{Number(date.slice(8))}</span></span>
                        {list.map((e) => <span key={e.key} className={cn('rounded-lg px-2 py-1 text-xs font-medium', e.skipped ? 'bg-gray-100 text-gray-400 line-through dark:bg-white/5' : KIND[e.kind].chip)}><span className="block tabular-nums opacity-80">{date === e.date ? time(e) : 'continues'}</span>{e.title}</span>)}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
        <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">{Object.values(KIND).map((k) => <span key={k.label} className="inline-flex items-center gap-1.5"><span className={cn('size-2 rounded-full', k.dot)} />{k.label}</span>)}{data?.canEdit && <span>Click a day to add or change something.</span>}</p>
      </Card>
      {data?.canEdit && (
        <Card title="Teams still needed" description="Dates in the next eight weeks where a team hasn’t said it’s filled.">
          {data.unfilled.length === 0 ? <Empty>Every team that’s needed is filled.</Empty> : <NeedList needs={data.unfilled} />}
        </Card>
      )}
      {data && <DayFlyout date={day} close={() => setDay(null)} data={data} entries={day ? entries.filter((e) => on(e, day)) : []}
        save={(entry) => run(memberApi.calSave(token, from, to, entry), 'Saved.')}
        remove={(key, scope) => run(memberApi.calRemove(token, from, to, key, scope), 'Removed.')}
        restore={(key) => run(memberApi.calRestore(token, from, to, key), 'Put back.')} />}
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto grid max-w-5xl gap-5 px-4 pt-6 pb-10 sm:px-6 lg:px-8">{children}</div>;
}

type Draft = { key: string; kind: 'service' | 'event' | 'retreat'; service: string; title: string; date: string; endDate: string; start: string; end: string; repeats: boolean; until: string; teams: string[]; notes: string; roomId: string; location: string; scope: string; series: boolean };

/** Slides in from the side (up from the bottom on phones): what's on that day, and for admins the form to add or change. */
function DayFlyout({ date, close, data, entries, save, remove, restore }: {
  date: string | null; close: () => void; data: CalendarData; entries: CalEntry[];
  save: (entry: Record<string, unknown>) => Promise<boolean>; remove: (key: string, scope: string) => Promise<boolean>; restore: (key: string) => Promise<boolean>;
}) {
  const [f, setF] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setF(null); }, [date]);
  const main = data.rooms.find((r) => !r.bookable)?.id || '';
  const blank = (): Draft => {
    const s = data.services[0];
    return { key: '', kind: s ? 'service' : 'event', service: s?.name || '', title: s?.name || '', date: date || today(), endDate: date || today(), start: s?.start || '19:00', end: s?.end || '', repeats: false, until: '', teams: [], notes: '', roomId: main, location: '', scope: 'one', series: false };
  };
  const edit = (e: CalEntry): Draft => ({ key: e.key, kind: e.kind, service: e.kind === 'service' && data.services.some((s) => s.name === e.title) ? e.title : '', title: e.title, date: e.source === 'series' ? date! : e.date, endDate: e.endDate, start: e.start, end: e.end, repeats: e.repeats, until: e.until, teams: e.teams.map((t) => t.team), notes: e.notes, roomId: e.roomId, location: e.roomId ? '' : e.location, scope: 'one', series: e.source === 'series' });
  const pickType = (v: string) => {
    if (!f) return;
    if (v === '__event') setF({ ...f, kind: 'event', service: '', title: f.service ? '' : f.title });
    else if (v === '__retreat') setF({ ...f, kind: 'retreat', service: '', title: f.service ? '' : f.title, repeats: false });
    else { const s = data.services.find((x) => x.name === v)!; setF({ ...f, kind: 'service', service: v, title: v, start: f.key ? f.start : s.start, end: f.key ? f.end : s.end }); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!f) return;
    setBusy(true);
    const ok = await save({ key: f.key || undefined, scope: f.scope, kind: f.kind, title: f.title, date: f.date, endDate: f.kind === 'retreat' ? f.endDate : f.date, start: f.start, end: f.end, repeats: f.repeats, until: f.repeats ? f.until : '', teams: f.teams, notes: f.notes, roomId: f.roomId, location: f.location });
    setBusy(false);
    if (ok) setF(null);
  };
  const del = async () => { if (f && confirm(f.series ? (f.scope === 'one' ? 'Skip this date?' : f.scope === 'following' ? 'End this from this date on?' : 'Remove this every week?') : 'Remove this from the calendar?') && await remove(f.key, f.scope)) setF(null); };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => f && setF({ ...f, [k]: v });
  return (
    <Dialog open={!!date} onClose={close} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-gray-900/50 transition-opacity duration-300 data-closed:opacity-0" />
      <div className="fixed inset-0 flex items-end justify-end sm:items-stretch">
        <DialogPanel transition className="pb-safe flex max-h-[92dvh] w-full flex-col overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl transition duration-300 ease-out data-closed:translate-y-full sm:max-h-none sm:max-w-md sm:rounded-none sm:data-closed:translate-x-full sm:data-closed:translate-y-0 dark:bg-gray-900">
          <div className="flex items-start justify-between gap-3">
            <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-white">{date ? dayName(date) : ''}</DialogTitle>
            <button type="button" onClick={close} aria-label="Close" className="grid size-9 place-items-center rounded-full text-gray-500 hover:bg-gray-900/5 dark:hover:bg-white/10"><XMarkIcon aria-hidden="true" className="size-5" /></button>
          </div>

          <h3 className="mt-4 text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">On this day</h3>
          {entries.length === 0 ? <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Nothing yet.</p> : (
            <ul className="mt-2 grid gap-2">
              {entries.map((e) => (
                <li key={e.key} className={cn('rounded-xl p-3 ring-1 ring-gray-900/10 dark:ring-white/10', f?.key === e.key && 'ring-2 ring-accent-500')}>
                  <div className="flex items-start gap-2">
                    <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', e.skipped ? 'bg-gray-300' : KIND[e.kind].dot)} />
                    <div className="min-w-0 flex-1">
                      <p className={cn('text-sm font-semibold text-gray-900 dark:text-white', e.skipped && 'text-gray-400 line-through')}>{e.title}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{e.endDate !== e.date ? `${shortDate(e.date)} – ${shortDate(e.endDate)}` : `${time(e)}${e.end ? ` – ${clock(e.end)}` : ''}`}{e.location ? ` · ${e.location}` : ''}{e.repeats ? ' · weekly' : ''}{e.skipped ? ' · skipped' : e.changed ? ' · changed this date' : ''}</p>
                      {e.notes && <p className="mt-1 text-xs whitespace-pre-wrap text-gray-600 dark:text-gray-300">{e.notes}</p>}
                      {e.teams.length > 0 && <p className="mt-1.5 flex flex-wrap gap-1">{e.teams.map((t) => <span key={t.team} className={cn('rounded-full px-2 py-0.5 text-xs font-medium', NEED[t.status].cls)}>{t.label}: {NEED[t.status].label}</span>)}</p>}
                      {e.source === 'encounter' && data.canEdit && <Link to="/leader/growth" className="mt-1 inline-block text-xs font-semibold text-accent-600 dark:text-accent-300">Encounter roster →</Link>}
                    </div>
                    {data.canEdit && e.source !== 'encounter' && (e.skipped ? <Button variant="link" onClick={() => restore(e.key)}>Put back</Button> : <Button variant="link" onClick={() => setF(edit(e))} aria-label={`Change ${e.title}`}>Change</Button>)}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {data.canEdit && !f && <div className="mt-5"><Button variant="primary" onClick={() => setF(blank())}>Add to this day</Button></div>}
          {data.canEdit && f && (
            <form onSubmit={submit} className="mt-5 grid gap-4 border-t border-gray-100 pt-5 dark:border-white/10">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{f.key ? 'Change' : 'Add'}</h3>
              <Field label="Service" htmlFor="ce-type">
                <Select id="ce-type" value={f.kind === 'service' && f.service ? f.service : f.kind === 'retreat' ? '__retreat' : '__event'} onChange={(e) => pickType(e.target.value)}>
                  {data.services.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
                  <option value="__event">Custom event</option>
                  {!f.series && <option value="__retreat">Retreat</option>}
                </Select>
              </Field>
              {!(f.kind === 'service' && f.service) && <Field label="Title" htmlFor="ce-title"><Input id="ce-title" required maxLength={100} value={f.title} onChange={(e) => set('title', e.target.value)} /></Field>}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Starts" htmlFor="ce-start"><Input id="ce-start" type="time" required value={f.start} onChange={(e) => set('start', e.target.value)} /></Field>
                <Field label="Ends" htmlFor="ce-end"><Input id="ce-end" type="time" value={f.end} onChange={(e) => set('end', e.target.value)} /></Field>
              </div>
              {f.kind === 'retreat' && <Field label="Last day" htmlFor="ce-enddate"><Input id="ce-enddate" type="date" min={f.date} value={f.endDate} onChange={(e) => set('endDate', e.target.value)} /></Field>}
              <Field label="Where" htmlFor="ce-room">
                <Select id="ce-room" value={f.roomId} onChange={(e) => set('roomId', e.target.value)}><option value="">Somewhere else</option>{data.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select>
              </Field>
              {!f.roomId && <Field label="Location" htmlFor="ce-loc"><Input id="ce-loc" maxLength={120} value={f.location} onChange={(e) => set('location', e.target.value)} /></Field>}
              {f.kind !== 'retreat' && !f.key && (
                <label className="flex items-center gap-3 text-sm font-medium text-gray-900 dark:text-white">
                  <input type="checkbox" role="switch" className="size-5 rounded border-gray-300 text-accent-600" checked={f.repeats} onChange={(e) => set('repeats', e.target.checked)} />Repeats weekly
                </label>
              )}
              {f.repeats && (!f.key || f.scope !== 'one') && <Field label="Until (leave empty for no end)" htmlFor="ce-until"><Input id="ce-until" type="date" min={f.date} value={f.until} onChange={(e) => set('until', e.target.value)} /></Field>}
              <fieldset>
                <legend className="text-sm/6 font-medium text-gray-900 dark:text-white">Teams required</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {data.teams.map((t) => {
                    const sel = f.teams.includes(t.id);
                    return <label key={t.id} className={cn('cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium ring-1', sel ? 'bg-accent-600 text-white ring-accent-600' : 'text-gray-700 ring-gray-300 dark:text-gray-200 dark:ring-white/20')}><input type="checkbox" className="sr-only" checked={sel} onChange={() => set('teams', sel ? f.teams.filter((x) => x !== t.id) : [...f.teams, t.id])} />{t.label}</label>;
                  })}
                </div>
              </fieldset>
              <Field label="Notes (optional)" htmlFor="ce-notes"><Textarea id="ce-notes" maxLength={2000} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
              {f.key && f.series && (
                <fieldset>
                  <legend className="text-sm/6 font-medium text-gray-900 dark:text-white">This repeats weekly. Change…</legend>
                  <div className="mt-2 grid gap-1.5">
                    {[['one', 'This date only'], ['following', 'This date and the ones after'], ['all', 'Every week']].map(([id, label]) => (
                      <label key={id} className="flex items-center gap-2.5 text-sm text-gray-700 dark:text-gray-200"><input type="radio" name="ce-scope" className="size-4 border-gray-300 text-accent-600" checked={f.scope === id} onChange={() => set('scope', id)} />{label}</label>
                    ))}
                  </div>
                </fieldset>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
                <Button onClick={() => setF(null)}>Cancel</Button>
                {f.key && <Button className="ml-auto text-rose-600" onClick={del}>{f.series && f.scope === 'one' ? 'Skip this date' : 'Remove'}</Button>}
              </div>
            </form>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
