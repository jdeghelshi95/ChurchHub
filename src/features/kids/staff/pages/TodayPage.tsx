import { useNavigate } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Select } from '@/components/ui/Field';
import { Stat, StatGrid } from '@/components/ui/Stat';
import { KidBadges } from '../../shared/FamilyForms';
import { timeOf } from '../../types';
import { useKids } from '../KidsContext';
import { PickupPanel } from '../components/PickupPanel';
import { CareControls } from '../../shared/CareControls';

/** Who is in each room right now, and pickup: only release a child when the parent's code matches. */
export function TodayPage() {
  const { data, act } = useKids();
  const go = useNavigate();
  const { rooms, entries, reminders } = data;
  const here = entries.filter((e) => !e.outAt);
  return (
    <>
      <PageHeader title="Rooms and pickup" description="Who is here right now, room by room." />
      <PickupPanel />
      <StatGrid>
        <Stat label="Here now" value={here.length} />
        <Stat label="Picked up" value={entries.length - here.length} />
        <Stat label="Allergies" value={here.filter((e) => e.info?.allergies).length} />
        <Stat label="Rooms open" value={rooms.filter((r) => here.some((e) => e.roomId === r.id)).length} />
      </StatGrid>
      {rooms.map((r) => {
        const list = here.filter((e) => e.roomId === r.id);
        return (
          <Card key={r.id} title={r.name} aside={<span className="text-sm text-gray-500">Ages {r.min}–{r.max} · {list.length} here</span>}>
            <ul className="divide-y divide-gray-100 dark:divide-white/5">
              {list.map((e) => (
                <li key={e.kidId} className="grid gap-2 py-3 first:pt-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div><p className="font-semibold">{e.name}</p><p className="text-xs text-gray-500">{e.info ? `Age ${e.info.age} · ` : ''}Parent: {e.info?.parent} · in at {timeOf(e.inAt)}</p></div>
                    {reminders[e.fid] && <Badge tone="y" dot>Parent reminded</Badge>}
                  </div>
                  {e.info && <KidBadges kid={e.info} full />}
                  {e.info?.notes && <p className="text-sm">Note: {e.info.notes}</p>}
                  {e.info?.pickup && <p className="text-xs text-gray-500">May also pick up: {e.info.pickup}</p>}
                  <CareControls kidId={e.kidId} care={e.care} diapers={!!e.info?.diapers && e.info.diapers !== 'no'} after={() => act({ action: 'sload' })} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => act({ action: 'remind', fid: e.fid }, 'Reminder sent to the parent’s page.')}>Remind parent</Button>
                    <Button size="sm" onClick={() => go(`/kids/messages/${e.fid}`)}>Message parent</Button>
                    <Select aria-label={`Room for ${e.name}`} className="min-h-9 w-auto py-1.5" value={e.roomId} onChange={(ev) => act({ action: 'moveRoom', kidId: e.kidId, roomId: ev.target.value }, 'Moved.')}>
                      {rooms.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </Select>
                  </div>
                </li>
              ))}
            </ul>
            {!list.length && <Empty>Nobody checked in yet.</Empty>}
            {list.length > 0 && <Button className="mt-3" onClick={() => act({ action: 'remind', roomId: r.id }, 'Reminders sent.')}>Remind all {r.name} parents to pick up</Button>}
          </Card>
        );
      })}
    </>
  );
}
