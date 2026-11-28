import type { ReactNode } from 'react';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Field';
import { CheckIcon, XIcon } from '@/components/ui/icons';
import { RoleTag } from '@/components/RoleTag';
import { dayName, monthName, weekday } from '@/lib/dates';
import { groupInk, groupOf } from '@/lib/roles';
import { cn } from '@/lib/cn';
import type { Person, Service } from '@/lib/types';
import { useLeaderData } from '../LeaderContext';

/** Picks the month most pages show. */
export function MonthSelect({ className, live }: { className?: string; live?: boolean }) {
  const { data, month, setMonth } = useLeaderData();
  return (
    <Select aria-label="Month" className={className} value={month} onChange={(e) => setMonth(e.target.value)}>
      {Object.keys(data.months).sort().map((m) => <option key={m} value={m}>{monthName(m)}{live && data.months[m].live ? ' (live)' : ''}</option>)}
    </Select>
  );
}

/** Chooses who fills a slot. People are grouped by how well they fit, best first. */
export function SlotSelect({ service, role }: { service: Service; role: string }) {
  const { sel, month, act } = useLeaderData();
  const cur = service.slots[role];
  const { free, other, cant, busy, away, gone, counts } = sel.candidates(month, service, role);
  const group = (label: string, list: Person[], mark: string, showCount = false) =>
    list.length ? (
      <optgroup label={label}>
        {list.map((p) => <option key={p.id} value={p.id}>{mark} {p.name}{showCount ? ` (${counts[p.id] || 0} this month)` : ''}</option>)}
      </optgroup>
    ) : null;
  return (
    <Select
      aria-label={`${role} on ${dayName(service.date)}`}
      className="min-h-10 py-2"
      value={cur}
      onChange={(e) => act({ action: 'setSlot', month, date: service.date, role, personId: e.target.value }, 'Saved. Only that slot changed.')}
    >
      <option value="">Open</option>
      {group('Available this day', free, '✅', true)}
      {group(`Didn’t pick ${weekday(service.date)}s (last resort)`, other, '⚠️')}
      {group('Can’t serve this day', cant, '❌')}
      {group('Already serving this day', busy, '➖')}
      {away.length > 0 && <optgroup label="Serving in another ministry that day">{away.map((p) => <option key={p.id} disabled>⛔ {p.name} ({gone[p.id]})</option>)}</optgroup>}
    </Select>
  );
}

/** A lineup row: coloured edge, role, who is on it, and their status. */
export function SlotRow({ role, children, status, highlight }: { role: string; children: ReactNode; status?: ReactNode; highlight?: boolean }) {
  return (
    <div className={cn('grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border-l-4 py-1.5 pl-3 max-sm:grid-cols-[minmax(0,1fr)_auto]', highlight && 'bg-accent-50 dark:bg-accent-400/10')} style={{ borderColor: groupInk(groupOf(role))[0] }}>
      <RoleTag role={role} className="justify-self-start max-sm:col-span-2" />
      <div className="min-w-0">{children}</div>
      {status}
    </div>
  );
}

export function PersonChip({ person, tone, suffix }: { person: Person; tone: Tone; suffix?: string }) {
  return (
    <Badge tone={tone} icon={tone === 'r' ? <XIcon className="size-3" /> : tone === 'g' ? <CheckIcon className="size-3" /> : undefined} className="text-[13px]">
      {person.name}{suffix}
    </Badge>
  );
}

/** Everyone who marked a date as can't serve, or as available. */
export function DayMarks({ date }: { date: string }) {
  const { sel } = useLeaderData();
  const { cant, ok } = sel.dayMarks(date);
  if (!cant.length && !ok.length) return null;
  return (
    <div className="mt-3 grid gap-2 border-t border-dashed border-gray-200 pt-3 dark:border-white/10">
      {cant.length > 0 && <div><p className="mb-1 text-xs text-gray-500">Marked can’t serve</p><div className="flex flex-wrap gap-1.5">{cant.map((p) => <PersonChip key={p.id} person={p} tone="r" />)}</div></div>}
      {ok.length > 0 && <div><p className="mb-1 text-xs text-gray-500">Marked available</p><div className="flex flex-wrap gap-1.5">{ok.map((p) => <PersonChip key={p.id} person={p} tone="g" />)}</div></div>}
    </div>
  );
}
