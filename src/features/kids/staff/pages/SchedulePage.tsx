import { TeamNeeds } from '@/features/calendar/TeamNeeds';
import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input } from '@/components/ui/Field';
import { PersonPicker } from '@/components/ui/PersonPicker';
import { CheckIcon } from '@/components/ui/icons';
import { dayName } from '@/lib/dates';
import { cn } from '@/lib/cn';
import type { KidsService, KidsSlot } from '../../types';
import { useKids } from '../KidsContext';

const SHORT: Record<string, string> = { lead: 'Lead', teacher: 'Teacher', assistant: 'Assistant', checkin: 'Check-in' };

/** The Kids volunteer schedule. Everyone on the team reads it; leaders build it (edit). */
export function KidsSchedulePage({ edit }: { edit?: boolean }) {
  const { data, act } = useKids();
  const { schedule, team, date, me } = data;
  const up = schedule.filter((x) => x.date >= date);
  const mine = up.filter((x) => x.slots.some((y) => y.personId === me.id));
  const nameOf = (id: string) => team.find((p) => p.id === id)?.name || 'Former volunteer';
  const [month, setMonth] = useState('');
  const [special, setSpecial] = useState({ date: '', title: '' });

  return (
    <>
      <PageHeader title={edit ? 'Build the Kids schedule' : 'Kids schedule'} description={edit ? 'A month adds every Saturday and Sunday. Each service gets a teacher and an assistant for every room, plus the check-in desk. Anyone already serving in another ministry that day can’t be picked here.' : 'Who is serving in each room at upcoming services.'} />
      <TeamNeeds team="kids" />
      {edit ? (
        <Card>
          <form className="flex flex-wrap gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); act({ action: 'schedMonth', month }, 'Month added. Pick people, or fill the open spots.'); }}>
            <Input type="month" aria-label="Month" required className="w-auto min-w-0 flex-1" value={month} onChange={(e) => setMonth(e.target.value)} />
            <Button variant="primary" type="submit">Add month</Button>
          </form>
          <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); act({ action: 'schedService', ...special }, 'Special service added.'); }}>
            <Input type="date" aria-label="Special service date" required className="w-auto" value={special.date} onChange={(e) => setSpecial({ ...special, date: e.target.value })} />
            <Input aria-label="Special service name" placeholder="Special service name" maxLength={60} className="w-auto min-w-40 flex-1" value={special.title} onChange={(e) => setSpecial({ ...special, title: e.target.value })} />
            <Button type="submit">Add special service</Button>
          </form>
          {up.some((x) => x.slots.some((y) => !y.personId)) && <Button className="mt-3" onClick={() => act({ action: 'schedFill' }, 'Filled every spot it could.')}>Fill open spots automatically</Button>}
        </Card>
      ) : (
        <Card title="My Kids dates">
          <ul className="divide-y divide-gray-100 dark:divide-white/5">
            {mine.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5"><span className="text-sm font-medium">{dayName(x.date)}{x.title ? ` · ${x.title}` : ''}</span><Badge tone="g">{x.slots.find((y) => y.personId === me.id)!.label}</Badge></li>)}
          </ul>
          {!mine.length && <Empty>You aren’t scheduled on any upcoming Kids services.</Empty>}
        </Card>
      )}
      {up.map((svc) => {
        const open = svc.slots.filter((x) => !x.personId).length;
        return (
          <Card key={svc.id} title={dayName(svc.date)} description={svc.title || undefined} aside={open ? <Badge tone="y" dot>{open} open</Badge> : <Badge tone="g" icon={<CheckIcon className="size-3" />}>Full</Badge>}>
            <div className="grid gap-2">
              {svc.slots.map((slot) => (
                <div key={slot.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-3">
                  <span className="text-sm text-gray-700 dark:text-gray-300">{slot.label}</span>
                  {edit ? <SlotPicker svc={svc} slot={slot} /> : (
                    <span className={cn('text-sm', !slot.personId ? 'font-medium text-rose-600' : slot.personId === me.id ? 'font-semibold text-accent-600' : '')}>{slot.personId ? nameOf(slot.personId) : 'Open'}</span>
                  )}
                </div>
              ))}
            </div>
            {edit && <ConfirmButton variant="link" className="mt-3 text-rose-600" confirmLabel="Tap again to delete" onConfirm={() => act({ action: 'schedRemove', id: svc.id }, 'Service deleted.')}>Delete this service</ConfirmButton>}
          </Card>
        );
      })}
      {!up.length && <Card><Empty>No upcoming Kids services on the schedule yet.</Empty></Card>}
    </>
  );
}

/** Picks who fills one slot. People serving in another ministry that day are shown but can't be chosen. */
function SlotPicker({ svc, slot }: { svc: KidsService; slot: KidsSlot }) {
  const { data, act } = useKids();
  const away = data.busy[svc.date] || {};
  const inService = (id: string) => svc.slots.some((x) => x !== slot && x.personId === id);
  const free = data.team.filter((p) => !away[p.id] || p.id === slot.personId);
  const gone = data.team.filter((p) => away[p.id] && p.id !== slot.personId);
  return (
    <PersonPicker label={`${slot.label} on ${dayName(svc.date)}`} value={slot.personId}
      onChange={(personId) => act({ action: 'schedSlot', serviceId: svc.id, slotId: slot.id, personId }, 'Saved.')}
      groups={[
        { label: 'Kids Team', options: free.map((p) => ({ id: p.id, name: p.name, note: inService(p.id) ? 'already in this service' : SHORT[p.role], fit: inService(p.id) ? 'off' as const : 'good' as const, disabled: inService(p.id) })) },
        { label: 'Serving in another ministry that day', options: gone.map((p) => ({ id: p.id, name: p.name, note: away[p.id], fit: 'off' as const, disabled: true })) },
      ]} />
  );
}
