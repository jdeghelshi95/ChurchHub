import { useState } from 'react';
import { RoleTag } from '@/components/RoleTag';
import { Card, Empty } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Segmented';
import { ChevronDownIcon } from '@/components/ui/icons';
import { dayName, monthName, pickMonth, setupAt, today } from '@/lib/dates';
import { ROLES, groupInk, groupOf } from '@/lib/roles';
import { cn } from '@/lib/cn';
import type { MemberData } from '@/lib/types';

/** Everyone serving each upcoming date, one month at a time. */
export function Lineup({ months }: { months: MemberData['months'] }) {
  const [month, setMonth] = useState(() => pickMonth(months.map((m) => m.month)));
  const mo = months.find((m) => m.month === month) || months[0];
  const upcoming = mo.services.filter((s) => s.date >= today());
  return (
    <Card title="Full lineup">
      {months.length > 1 && (
        <Segmented className="mb-4" label="Month" value={mo.month} onChange={setMonth} options={months.map((m) => ({ value: m.month, label: monthName(m.month) }))} />
      )}
      <div className="divide-y divide-gray-100 dark:divide-white/5">
        {upcoming.map((s) => {
          const mine = Object.keys(s.slots).filter((r) => s.slots[r].me);
          return (
            <details key={s.date} className="group py-3 first:pt-0">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 [&::-webkit-details-marker]:hidden">
                <span className="font-semibold text-gray-900 dark:text-white">{dayName(s.date)}</span>
                <span className="text-sm text-gray-500 dark:text-gray-400">Setup {setupAt(s.date)}</span>
                {mine.map((r) => <RoleTag key={r} role={r} mine />)}
                <ChevronDownIcon className="ml-auto size-4 text-gray-400 transition group-open:rotate-180" />
              </summary>
              <ul className="mt-3 grid gap-1.5">
                {ROLES.filter((r) => s.slots[r]).map((r) => (
                  <li key={r} className={cn('grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-3 rounded-lg border-l-4 py-1.5 pl-3', s.slots[r].me && 'bg-accent-50 dark:bg-accent-400/10')} style={{ borderColor: groupInk(groupOf(r))[0] }}>
                    <RoleTag role={r} mine={s.slots[r].me} className="justify-self-start" />
                    <span className={cn('truncate text-sm', s.slots[r].me ? 'font-semibold text-accent-700 dark:text-accent-300' : s.slots[r].name ? 'text-gray-800 dark:text-gray-200' : 'text-gray-400 italic')}>{s.slots[r].name || 'Open'}</span>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
        {!upcoming.length && <Empty>This month is finished.</Empty>}
      </div>
    </Card>
  );
}
