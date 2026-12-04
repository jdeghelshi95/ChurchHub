import { NameFields } from '@/components/ui/NameFields';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Checkbox, Input, Select } from '@/components/ui/Field';
import { Legend, MonthGrid, MonthNav } from '@/components/ui/MonthCalendar';
import { CheckIcon, XIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { GroupTag, RoleTag } from '@/components/RoleTag';
import { DAY_SHORT, bitOf, dayName, thisMonth, today } from '@/lib/dates';
import { GROUPS, groupLabel, servesMonday } from '@/lib/roles';
import { cn } from '@/lib/cn';
import type { Person } from '@/lib/types';
import { useLeaderData } from '../LeaderContext';

/** Edit one volunteer: name, roles and weekdays, dates off, and removing them. */
export function VolunteersPage() {
  const { data, sel, act } = useLeaderData();
  const toast = useToast();
  const { id } = useParams();
  const go = useNavigate();
  const who = sel.person(id || '') || data.people[0];
  const [name, setName] = useState<{ id: string; value: string; first: string; last: string } | null>(null);
  const [offDate, setOffDate] = useState('');
  if (!who) return <Card><Empty>No volunteers yet.</Empty></Card>;

  const nameValue = name?.id === who.id ? name.value : who.name;
  const offDates = Object.keys(data.off?.[who.id] || {}).filter((d) => d >= today()).sort();
  const setDay = (g: string, i: number, on: boolean) => {
    const bits = who.roles[g].split('');
    bits[i] = on ? '1' : '0';
    act({ action: 'setWeekdays', personId: who.id, group: g, bits: bits.join('') }, 'Saved.');
  };
  const missing = GROUPS.filter((g) => !who.roles[g]);

  return (
    <>
      <PageHeader title="Edit a volunteer" description="Checked days are the weekdays they can serve. Swaps and new months only use someone on the days checked here, unless nobody else is free. A schedule you already made doesn’t change, but anyone now on a day they didn’t pick is flagged on the Schedule page." />
      <Card>
        <div className="grid gap-3">
          <Select aria-label="Volunteer" value={who.id} onChange={(e) => go(`/leader/volunteers/${e.target.value}`)}>
            {data.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <div className="flex gap-2">
            <NameFields key={who.id} known={who as { first?: string; last?: string }} className="grid flex-1 grid-cols-2 gap-2" value={nameValue} onChange={(n) => setName({ id: who.id, value: n.name, first: n.first, last: n.last })} />
            <Button onClick={() => act({ action: 'setPerson', personId: who.id, name: nameValue, ...(name?.id === who.id ? { first: name.first, last: name.last } : {}) }, 'Name saved.')}>Save name</Button>
          </div>
        </div>
      </Card>

      <Card title="Roles and days">
        <div className="divide-y divide-gray-100 dark:divide-white/5">
          {Object.entries(who.roles).map(([g, bits]) => (
            <div key={g} className="grid gap-2 py-3 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <GroupTag group={g} />
                <ConfirmButton variant="link" className="text-rose-600 dark:text-rose-400" onConfirm={() => act({ action: 'removeRole', personId: who.id, group: g }, 'Role removed.')}>Remove role</ConfirmButton>
              </div>
              <div className="flex flex-wrap gap-x-5">
                {DAY_SHORT.map((d, i) => (i < 3 || servesMonday(g)) && (
                  <Checkbox key={d} label={d} checked={bits[i] === '1'} onChange={(e) => setDay(g, i, e.target.checked)} />
                ))}
              </div>
            </div>
          ))}
          {!Object.keys(who.roles).length && <Empty>No roles yet.</Empty>}
        </div>
        {missing.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4 text-sm dark:border-white/5">
            <span className="text-gray-500">Add a serving role:</span>
            {missing.map((g) => (
              <button key={g} type="button" onClick={() => act({ action: 'setWeekdays', personId: who.id, group: g, bits: '1111' }, 'Role added. Uncheck any days they can’t serve.')}
                className="rounded-full px-2.5 py-1 text-xs font-medium text-accent-600 ring-1 ring-accent-200 hover:bg-accent-50 dark:text-accent-300 dark:ring-accent-400/30 dark:hover:bg-white/5">
                + {groupLabel(g)}
              </button>
            ))}
          </div>
        )}
      </Card>

      <PersonCalendar person={who} />

      <Card title="Dates they can’t serve">
        <div className="flex gap-2">
          <Input type="date" aria-label="Date they can’t serve" value={offDate} onChange={(e) => setOffDate(e.target.value)} />
          <Button onClick={() => (offDate ? act({ action: 'setPersonOff', personId: who.id, date: offDate, off: true }, 'Date added.') : toast('Pick a date first.'))}>Add date</Button>
        </div>
        <ul className="mt-3 divide-y divide-gray-100 dark:divide-white/5">
          {offDates.map((d) => (
            <li key={d} className="flex items-center justify-between py-2 text-sm">
              {dayName(d)}
              <Button variant="link" onClick={() => act({ action: 'setPersonOff', personId: who.id, date: d, off: false }, 'Date removed.')}>Remove</Button>
            </li>
          ))}
        </ul>
        {!offDates.length && <Empty>No dates marked.</Empty>}
      </Card>

      <ConfirmButton variant="danger" className="justify-self-start" confirmLabel={`Tap again to remove ${who.name}`}
        onConfirm={() => act({ action: 'removePerson', personId: who.id }, 'Removed. Their upcoming dates were reassigned.').then((ok) => ok && go('/leader/volunteers'))}>
        Remove this volunteer
      </ConfirmButton>
    </>
  );
}

/** One volunteer's month: days they are assigned, blocked, and available. */
function PersonCalendar({ person }: { person: Person }) {
  const { sel } = useLeaderData();
  const [month, setMonth] = useState(thisMonth());
  const assigned: Record<string, string[]> = {};
  for (const s of sel.allServices()) for (const [r, id] of Object.entries(s.slots)) if (id === person.id) (assigned[s.date] ||= []).push(r);
  const list = Object.keys(assigned).filter((d) => d.startsWith(month)).sort();

  return (
    <Card>
      <MonthNav month={month} onChange={setMonth} compact />
      <div className="mt-4">
        <MonthGrid month={month} weekdays="short" renderDay={(d) => {
          const b = bitOf(d);
          const no = sel.saidNo(person.id, d), on = assigned[d];
          const free = b !== undefined && (Object.values(person.roles).some((r) => r[b] === '1') || sel.offered(person.id, d));
          const [cls, icon, label] = no
            ? ['bg-rose-50 text-rose-700 dark:bg-rose-400/10 dark:text-rose-300', <XIcon className="size-3" />, 'Blocked']
            : on ? ['bg-emerald-600 text-white', <CheckIcon className="size-3" />, 'Assigned, ' + on.join(' and ')]
            : free ? ['bg-sky-50 text-sky-700 dark:bg-sky-400/10 dark:text-sky-300', null, 'Available'] : ['text-gray-400', null, ''];
          return (
            <span title={label || undefined} aria-label={label ? `${dayName(d)}: ${label}` : undefined} className={cn('m-0.5 grid min-h-12 place-items-center content-center gap-0.5 rounded-xl text-sm font-semibold tabular-nums', cls)}>
              {Number(d.slice(8))}<span className="h-3">{icon}</span>
            </span>
          );
        }} />
      </div>
      <div className="mt-3"><Legend items={[
        { swatch: <span className="size-3.5 rounded bg-emerald-600" />, label: 'Assigned' },
        { swatch: <span className="size-3.5 rounded bg-rose-100" />, label: 'Blocked' },
        { swatch: <span className="size-3.5 rounded bg-sky-100" />, label: 'Available' },
      ]} /></div>
      <ul className="mt-4 divide-y divide-gray-100 dark:divide-white/5">
        {list.map((d) => {
          const s = sel.serviceOn(d)!;
          const st = sel.saidNo(person.id, d) ? { tone: 'r' as const, label: 'Blocked' } : sel.slotStatus(s, assigned[d][0]);
          return (
            <li key={d} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
              <span className="min-w-0 flex-1">{dayName(d)}</span>
              {assigned[d].map((r) => <RoleTag key={r} role={r} />)}
              <Badge tone={st.tone} dot>{st.label}</Badge>
            </li>
          );
        })}
      </ul>
      {!list.length && <Empty>Not assigned this month.</Empty>}
    </Card>
  );
}
