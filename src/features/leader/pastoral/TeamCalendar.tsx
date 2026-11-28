import { Dot } from '@/components/ui/Badge';
import { Legend, MonthGrid, MonthNav } from '@/components/ui/MonthCalendar';
import { Segmented } from '@/components/ui/Segmented';
import { TeamIcon } from '@/components/ui/icons';
import { TeamGlyph } from '@/components/TeamGlyph';
import { dayName, today } from '@/lib/dates';
import { TEAMS, type TeamId } from '@/lib/roles';
import { cn } from '@/lib/cn';
import type { Selectors } from '../selectors';

const SAY = (t: ReturnType<Selectors['teamDay']>, past: boolean) =>
  past ? (t.score === null ? 'not marked yet' : `${Math.round(t.score * 100)}% showed up`) : t.open + t.cant ? `${t.open + t.cant} missing` : t.wait ? `${t.wait} waiting on a reply` : 'all confirmed';

/** The month calendar: each service day shows every team's icon in its status colour. */
export function TeamCalendar({ sel, month, onMonth, filter, onFilter, selected, onSelect }: {
  sel: Selectors; month: string; onMonth: (m: string) => void; filter: TeamId | ''; onFilter: (t: TeamId | '') => void; selected: string | null; onSelect: (d: string) => void;
}) {
  const teams = TEAMS.filter((t) => !filter || t.id === filter);
  const now = today();
  return (
    <>
      <MonthNav month={month} onChange={onMonth} />
      <Segmented
        className="mt-4"
        label="Team"
        value={filter}
        onChange={onFilter}
        hideLabelsOnMobile
        options={[{ value: '' as const, label: 'All' }, ...TEAMS.map((t) => ({ value: t.id as TeamId, label: t.name, title: t.name, icon: <TeamIcon team={t.id as TeamId} className="size-4" /> }))]}
      />
      {/* The key makes the glyphs pop in again when the month or team changes. */}
      <div key={month + filter} className="pop-in mt-4">
        <MonthGrid month={month} renderDay={(d) => {
          const s = sel.serviceOn(d);
          const past = d < now, isToday = d === now, isSel = d === selected;
          const rows = s ? teams.map((t) => ({ team: t.id as TeamId, name: t.name, day: sel.teamDay(s, t.id as TeamId) })).filter((x) => x.day.n) : [];
          const num = (
            <span className={cn('grid size-8 place-items-center rounded-full text-[15px] tabular-nums transition',
              isSel ? (isToday ? 'bg-rose-500 font-semibold text-white shadow-md shadow-rose-500/30' : 'bg-gray-900 font-semibold text-white shadow-md dark:bg-white dark:text-gray-900')
                : isToday ? 'font-semibold text-rose-500'
                : rows.length ? (past ? 'text-gray-500 group-hover:bg-gray-100 dark:text-gray-400 dark:group-hover:bg-white/10' : 'text-gray-900 group-hover:bg-gray-100 dark:text-gray-100 dark:group-hover:bg-white/10')
                : 'text-gray-300 dark:text-gray-600')}>
              {Number(d.slice(8))}
            </span>
          );
          if (!rows.length) return <span className="flex min-h-20 flex-col items-center border-t border-gray-100 pt-1.5 dark:border-white/5">{num}</span>;
          return (
            <button type="button" aria-pressed={isSel} onClick={() => onSelect(d)}
              aria-label={`${dayName(d)}: ${rows.map((x) => `${x.name} ${SAY(x.day, past)}`).join(', ')}`}
              className="group flex min-h-20 w-full flex-col items-center gap-1.5 border-t border-gray-100 pt-1.5 pb-2 focus-visible:outline-none dark:border-white/5"
              style={{ '--d': Number(d.slice(8)) } as React.CSSProperties}>
              {num}
              <span className={cn('grid justify-center gap-0.5', filter ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-4', past && 'opacity-80')}>
                {rows.map((x) => <TeamGlyph key={x.team} team={x.team} tone={x.day.tone} size={filter ? 'sm' : 'xs'} />)}
              </span>
            </button>
          );
        }} />
      </div>
      <div className="mt-3 grid gap-1.5">
        <Legend items={[{ swatch: <span className="flex gap-0.5">{(['g', 'y', 'o', 'r'] as const).map((t) => <Dot key={t} tone={t} />)}</span>, label: 'Upcoming: covered, waiting, 1 missing, 2+ missing' }]} />
        <Legend items={[{ swatch: <span className="flex gap-0.5">{(['g', 'y', 'o', 'r', 'n'] as const).map((t) => <Dot key={t} tone={t} />)}</span>, label: 'Past: 90%+, 75%+, 50%+, under 50%, not marked' }]} />
      </div>
    </>
  );
}
