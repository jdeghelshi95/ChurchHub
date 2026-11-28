import { Badge, type Tone } from '@/components/ui/Badge';
import { cardClass } from '@/components/ui/Card';
import { TeamIcon } from '@/components/ui/icons';
import { shortDate } from '@/lib/dates';
import { TEAMS, TEAM_GRADIENT, type TeamId } from '@/lib/roles';
import { cn } from '@/lib/cn';
import type { Selectors } from '../selectors';

const RING: Record<Tone, string> = { g: 'text-emerald-500', y: 'text-amber-400', o: 'text-orange-500', r: 'text-rose-500', n: 'text-gray-300 dark:text-gray-600', b: 'text-accent-500' };

/** A card per team: status, share of roles confirmed, next gap and attendance. Tapping one filters the calendar. */
export function TeamCards({ totals, filter, onFilter }: { totals: ReturnType<Selectors['teamTotals']>; filter: TeamId | ''; onFilter: (t: TeamId | '') => void }) {
  return (
    <section className="grid min-w-0 gap-3 sm:grid-cols-2">
      {TEAMS.map(({ id, name }) => {
        const team = id as TeamId, o = totals[team];
        const share = o.slots ? o.ok / o.slots : 0;
        const C = 2 * Math.PI * 20;
        const status = o.tone === 'n' ? 'No upcoming dates' : o.short ? `${o.short} missing` : o.wait ? `${o.wait} waiting` : 'All confirmed';
        const seen = o.P + o.T + o.M;
        const on = filter === team;
        return (
          <button key={team} type="button" aria-pressed={on} onClick={() => onFilter(on ? '' : team)}
            className={cn(cardClass, 'group relative p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:shadow-lg', on && 'ring-2 ring-accent-500 dark:ring-accent-400')}>
            <div className="flex items-start gap-3">
              <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl bg-linear-to-br text-white shadow-lg', TEAM_GRADIENT[team])}><TeamIcon team={team} className="size-6" strokeWidth={1.8} /></span>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">{name}</h3>
                <div className="mt-1"><Badge tone={o.tone} dot>{status}</Badge></div>
              </div>
              <div className="relative grid size-14 shrink-0 place-items-center">
                <svg className="absolute inset-0 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                  <circle cx="24" cy="24" r="20" fill="none" strokeWidth="5" className="stroke-gray-100 dark:stroke-white/10" />
                  <circle className={cn('ring-arc', RING[o.tone])} cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round"
                    strokeDasharray={C} strokeDashoffset={C * (1 - share)} style={{ '--c': C } as React.CSSProperties} />
                </svg>
                <span className="text-xs font-semibold tabular-nums text-gray-900 dark:text-white">{o.slots ? Math.round(share * 100) + '%' : '—'}</span>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 divide-x divide-gray-100 rounded-xl bg-gray-50 py-2 text-center dark:divide-white/5 dark:bg-white/5">
              <Cell label="Next gap" value={o.next ? shortDate(o.next) : '—'} />
              <Cell label="Show-up" value={seen ? Math.round(((o.P + o.T) / seen) * 100) + '%' : '—'} />
              <Cell label="Missed" value={String(o.M)} />
            </dl>
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{o.ok} of {o.slots} upcoming roles confirmed · tap to {on ? 'show all teams' : 'filter the calendar'}</p>
          </button>
        );
      })}
    </section>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="text-sm font-semibold text-gray-900 dark:text-white">{value}</dd>
    </div>
  );
}
