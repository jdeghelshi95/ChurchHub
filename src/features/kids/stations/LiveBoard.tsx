import { useEffect, useState } from 'react';
import { Badge, type Tone } from '@/components/ui/Badge';
import { cardClass } from '@/components/ui/Card';
import { useCountUp } from '@/hooks/useCountUp';
import { cn } from '@/lib/cn';
import { liveApi } from '../kidsApi';
import { timeOf, type LiveData } from '../types';

/** Keeps the live counts fresh: every 5 seconds while the page is in view. */
export function useLive(ms = 5000) {
  const [data, setData] = useState<LiveData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    const load = () => { if (!document.hidden) liveApi().then((d) => { if (alive) { setData(d); setError(''); } }, (e) => alive && setError(e.message)); };
    load();
    const t = setInterval(load, ms);
    document.addEventListener('visibilitychange', load);
    return () => { alive = false; clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, [ms]);
  return { data, error };
}

/** How full a room is: green with room to spare, yellow from 80%, red when full. */
const fill = (here: number, cap: number): Tone => (!cap ? 'b' : here >= cap ? 'r' : here / cap >= 0.8 ? 'y' : 'g');
const BAR: Record<Tone, string> = { g: 'bg-emerald-500', y: 'bg-amber-400', r: 'bg-rose-500', o: 'bg-orange-500', n: 'bg-gray-300', b: 'bg-accent-500' };

/**
 * How many children are in each class right now, against capacity and the teachers scheduled.
 * compact is a short version for the pastoral overview; big is for a TV.
 */
export function LiveBoard({ data, compact, big }: { data: LiveData; compact?: boolean; big?: boolean }) {
  const { totals, rooms, recent } = data;
  if (compact) {
    return (
      <div className="grid gap-2">
        {rooms.map((r) => {
          const tone = fill(r.here, r.cap);
          return (
            <div key={r.id} className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <span className="truncate font-medium">{r.name}</span>
              <span className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"><span className={cn('block h-full rounded-full transition-all duration-700', BAR[tone])} style={{ width: `${r.cap ? Math.min(100, (r.here / r.cap) * 100) : r.here ? 100 : 0}%` }} /></span>
              <span className="font-semibold tabular-nums">{r.here}{r.cap ? <span className="font-normal text-gray-400">/{r.cap}</span> : ''}</span>
            </div>
          );
        })}
      </div>
    );
  }
  const maxArrive = Math.max(1, ...data.arrivals.map(([, n]) => n));
  return (
    <div className="grid gap-4">
      <div className={cn(cardClass, 'grid grid-cols-2 divide-gray-100 sm:grid-cols-5 sm:divide-x dark:divide-white/5')}>
        <Big label="Here now" value={totals.here} big={big} accent />
        <Big label="Checked in today" value={totals.in} big={big} />
        <Big label="Picked up" value={totals.out} big={big} />
        <Big label="Families here" value={totals.families} big={big} />
        <Big label="Labels to print" value={totals.waiting} big={big} />
      </div>
      <div className={cn('grid gap-4', big ? 'grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3')}>
        {rooms.map((r) => {
          const tone = fill(r.here, r.cap);
          // Children per scheduled adult, rounded up, shown as 1 adult : N kids.
          const ratio = r.teachers.length && r.here ? Math.ceil(r.here / r.teachers.length) : null;
          return (
            <div key={r.id} className={cn(cardClass, 'grid gap-3 p-4', big && 'p-6')}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className={cn('truncate font-semibold', big ? 'text-2xl' : 'text-base')}>{r.name}</h3>
                  <p className="text-xs text-gray-500">Ages {r.min}–{r.max}</p>
                </div>
                {r.cap > 0 && <Badge tone={tone} dot>{r.here >= r.cap ? 'Full' : `${r.cap - r.here} spots left`}</Badge>}
              </div>
              <RoomCount here={r.here} cap={r.cap} big={big} />
              <span className="h-2.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"><span className={cn('block h-full rounded-full transition-all duration-700', BAR[tone])} style={{ width: `${r.cap ? Math.min(100, (r.here / r.cap) * 100) : r.here ? 100 : 0}%` }} /></span>
              <div className="flex flex-wrap gap-1.5">
                {r.allergies > 0 && <Badge tone="r">{r.allergies} allerg{r.allergies === 1 ? 'y' : 'ies'}</Badge>}
                {r.medical > 0 && <Badge tone="r">{r.medical} medical</Badge>}
                {r.diapers > 0 && <Badge tone="y">{r.diapers} in diapers</Badge>}
              </div>
              <p className="text-xs text-gray-500">
                {r.teachers.length ? <>{r.teachers.length} on the schedule{ratio ? ` · 1 adult : ${ratio} kid${ratio === 1 ? '' : 's'}` : ''}<br />{r.teachers.join(', ')}</> : 'Nobody on the schedule for today'}
              </p>
            </div>
          );
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cn(cardClass, 'p-4')}>
          <h3 className="mb-3 text-sm font-semibold text-gray-500">Latest check-ins</h3>
          <ul className="grid gap-1.5">
            {recent.map((e, i) => (
              <li key={i} className="flex items-center justify-between gap-2 text-sm">
                <span className="font-medium">{e.name}</span>
                <span className="text-gray-500">{rooms.find((r) => r.id === e.roomId)?.name} · {timeOf(e.at)}{e.out ? ' · picked up' : ''}</span>
              </li>
            ))}
            {!recent.length && <li className="text-sm text-gray-500">Nobody has checked in yet today.</li>}
          </ul>
        </div>
        <div className={cn(cardClass, 'p-4')}>
          <h3 className="mb-3 text-sm font-semibold text-gray-500">Arrivals, every 15 minutes</h3>
          <div className="flex h-28 items-end gap-1.5">
            {data.arrivals.map(([at, n]) => (
              <div key={at} className="flex flex-1 flex-col items-center gap-1" title={`${timeOf(at)}: ${n}`}>
                <span className="text-[10px] font-semibold tabular-nums">{n}</span>
                <span className="w-full rounded-t-md bg-accent-500 transition-all duration-700" style={{ height: `${(n / maxArrive) * 80}px` }} />
                <span className="text-[10px] text-gray-500">{timeOf(at).replace(/ [AP]M/, '')}</span>
              </div>
            ))}
            {!data.arrivals.length && <p className="text-sm text-gray-500">No arrivals yet.</p>}
          </div>
        </div>
      </div>
      <p className="text-right text-xs text-gray-400">Updated {timeOf(data.updated)} · refreshes every few seconds</p>
    </div>
  );
}

function Big({ label, value, big, accent }: { label: string; value: number; big?: boolean; accent?: boolean }) {
  const shown = useCountUp(value, 500);
  return (
    <div className="px-4 py-4 sm:px-5">
      <dt className="text-xs font-medium text-gray-500">{label}</dt>
      <dd className={cn('mt-1 font-semibold tracking-tight tabular-nums', big ? 'text-5xl' : 'text-3xl', accent && 'text-accent-600 dark:text-accent-400')}>{shown}</dd>
    </div>
  );
}

function RoomCount({ here, cap, big }: { here: number; cap: number; big?: boolean }) {
  const shown = useCountUp(here, 500);
  return <p className={cn('font-bold tracking-tight tabular-nums', big ? 'text-7xl' : 'text-5xl')}>{shown}{cap > 0 && <span className={cn('font-medium text-gray-400', big ? 'text-3xl' : 'text-xl')}> / {cap}</span>}</p>;
}
