import { Badge } from '@/components/ui/Badge';
import { TeamGlyph } from '@/components/TeamGlyph';
import { dt, today } from '@/lib/dates';
import { TEAMS, TEAM_GRADIENT, key, type TeamId } from '@/lib/roles';
import { cn } from '@/lib/cn';
import type { Selectors } from '../selectors';
import { MARKS } from '../selectors';
import { PAST, UPCOMING, initials } from './levels';

/** Everyone serving on one date, grouped by ministry, with how each spot stands. */
export function DayAgenda({ sel, date, filter, attendance }: { sel: Selectors; date: string; filter: TeamId | ''; attendance: Record<string, { s: keyof typeof MARKS }> }) {
  const past = date < today();
  const d = dt(date);
  let row = 0;
  return (
    <div key={date + filter} className="mt-5 border-t border-gray-100 pt-5 dark:border-white/10">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">{d.toLocaleDateString('en-US', { weekday: 'long' })}</h3>
        <p className="text-sm text-gray-500 dark:text-gray-400">{d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}{past ? ' · attendance' : ''}</p>
      </div>
      <div className="mt-3 grid gap-3">
        {TEAMS.filter((t) => !filter || t.id === filter).map(({ id, name }) => {
          const team = id as TeamId, t = sel.teamDay(date, team);
          if (!t.n) return null;
          const tracked = team === 'production' || team === 'diaconado';
          const level = past && !tracked ? 'No attendance taken' : (past ? PAST : UPCOMING)[t.tone];
          return (
            <div key={team} className="overflow-hidden rounded-xl ring-1 ring-gray-900/5 dark:ring-white/10">
              <div className="flex items-center gap-2.5 bg-gray-50 px-3 py-2.5 dark:bg-white/5">
                <TeamGlyph team={team} tone={t.tone} size="md" />
                <span className="text-sm font-semibold text-gray-900 dark:text-white">{name}</span>
                <span className="ml-auto"><Badge tone={t.tone} dot>{level}</Badge></span>
              </div>
              <ul className="rows-in divide-y divide-gray-100 dark:divide-white/5">
                {sel.rosterOf(date, team).map(({ role, id: pid }, i) => {
                  const svc = sel.serviceOn(date);
                  const st = !pid ? { tone: 'r' as const, label: 'Open' }
                    : past ? (tracked ? MARKS[attendance[key(date, role)]?.s || ''] : { tone: 'n' as const, label: 'Served' })
                    : tracked && svc ? sel.slotStatus(svc, role) : { tone: 'g' as const, label: 'Scheduled' };
                  return (
                    <li key={role + i} className="flex items-center gap-3 px-3 py-2.5" style={{ '--r': row++ } as React.CSSProperties}>
                      <span className={cn('grid size-8 shrink-0 place-items-center rounded-full bg-linear-to-br text-[11px] font-semibold', pid ? TEAM_GRADIENT[team] + ' text-white' : 'from-gray-100 to-gray-200 text-gray-400 dark:from-white/10 dark:to-white/5')}>
                        {pid ? initials(sel.nameOf(pid) || '?') : '?'}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={cn('truncate text-sm font-medium', pid ? 'text-gray-900 dark:text-white' : 'text-rose-600 italic dark:text-rose-400')}>{pid ? sel.nameOf(pid) || 'Former volunteer' : 'Nobody scheduled'}</p>
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">{role}</p>
                      </div>
                      <Badge tone={st.tone} dot>{st.label}</Badge>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
