import { Badge } from '@/components/ui/Badge';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { CheckIcon, ChevronDownIcon } from '@/components/ui/icons';
import { dayName, today } from '@/lib/dates';
import { ROLES, key } from '@/lib/roles';
import { cn } from '@/lib/cn';
import type { Mark } from '@/lib/types';
import { useLeaderData } from '../LeaderContext';
import { MonthSelect, SlotRow } from '../components/common';

const OPTIONS: { mark: Mark; label: string; on: string; off: string }[] = [
  { mark: 'P', label: 'Present', on: 'bg-emerald-600 text-white', off: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300' },
  { mark: 'T', label: 'Tardy', on: 'bg-amber-500 text-white', off: 'bg-amber-50 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300' },
  { mark: 'M', label: 'Missed', on: 'bg-rose-600 text-white', off: 'bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300' },
  { mark: 'E', label: 'Excused', on: 'bg-accent-600 text-white', off: 'bg-accent-50 text-accent-700 dark:bg-accent-400/10 dark:text-accent-300' },
];

/** Mark who showed up for each past service. */
export function AttendancePage() {
  const { data, sel, month, act } = useLeaderData();
  const mo = data.months[month];
  const streak = sel.streaks();
  const flagged = data.people.filter((p) => streak[p.id] >= 3);
  const past = (mo?.services || []).filter((s) => s.date <= today()).reverse();

  return (
    <>
      <PageHeader title="Attendance" description="Tap one mark for each person. Tap it again to clear it." />
      <Card>
        <MonthSelect className="max-w-xs" />
        {flagged.length > 0 && <p className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 dark:bg-rose-400/10 dark:text-rose-300">3 or more misses in a row: {flagged.map((p) => p.name).join(', ')}</p>}
        <div className="mt-4 divide-y divide-gray-100 dark:divide-white/5">
          {past.map((s, i) => {
            const roles = ROLES.filter((r) => s.slots[r]);
            const done = roles.filter((r) => data.attendance[key(s.date, r)]).length;
            return (
              <details key={s.date} className="group py-3 first:pt-0" open={i === 0}>
                <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                  <span className="font-semibold text-gray-900 dark:text-white">{dayName(s.date)}</span>
                  <Badge tone={done === roles.length ? 'g' : 'y'} icon={done === roles.length ? <CheckIcon className="size-3" /> : undefined}>{done} of {roles.length} marked</Badge>
                  <ChevronDownIcon className="ml-auto size-4 text-gray-400 transition group-open:rotate-180" />
                </summary>
                <div className="mt-3 grid gap-3">
                  {roles.map((r) => {
                    const cur = data.attendance[key(s.date, r)]?.s;
                    return (
                      <div key={r} className="grid gap-2">
                        <SlotRow role={r}><span className="font-medium text-gray-900 dark:text-white">{sel.nameOf(s.slots[r])}</span></SlotRow>
                        <div className="grid grid-cols-4 gap-1.5 pl-4">
                          {OPTIONS.map((o) => (
                            <button key={o.mark} type="button" aria-pressed={cur === o.mark} aria-label={`${o.label}: ${sel.nameOf(s.slots[r])}, ${r}`}
                              onClick={() => act({ action: 'setAttendance', month, date: s.date, role: r, status: cur === o.mark ? '' : o.mark })}
                              className={cn('inline-flex min-h-10 items-center justify-center gap-1 rounded-xl text-sm font-semibold transition active:scale-95', cur === o.mark ? o.on + ' shadow-sm' : o.off)}>
                              {cur === o.mark && <CheckIcon className="size-3.5" />}{o.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </details>
            );
          })}
          {!past.length && <Empty>No services have happened yet this month.</Empty>}
        </div>
      </Card>
    </>
  );
}
