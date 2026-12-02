import { TeamRequests } from '@/components/TeamRequests';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { ROLE_LABEL, type StaffRole } from '../../types';
import { useKids } from '../KidsContext';

const ROLES: StaffRole[] = ['lead', 'teacher', 'assistant', 'checkin'];
const RoleOptions = () => <>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</>;

/** Who is on the Kids Team, and their roles. Leaders add people already in ChurchOps, or new volunteers. */
export function StaffPage() {
  const { data, act } = useKids();
  const toast = useToast();
  const team = data.staff.filter((p) => p.kids);
  const others = data.staff.filter((p) => !p.kids);
  const [add, setAdd] = useState({ personId: '', role: 'teacher' });
  const [nw, setNw] = useState({ name: '', role: 'teacher' });
  const addExisting = (e: FormEvent) => {
    e.preventDefault();
    const personId = add.personId || others[0]?.id;
    if (!personId) return toast('Everyone is already on the Kids Team.');
    act({ action: 'setStaff', personId, role: add.role }, 'Added to the Kids Team.');
  };
  const addNew = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'addStaff', ...nw }, 'Volunteer added.')) setNw({ name: '', role: nw.role });
  };
  return (
    <>
      <PageHeader title="Kids Team" description={`${team.length} volunteer${team.length === 1 ? '' : 's'}`} />
      <TeamRequests requests={data.teamRequests} onDecide={(r, ok, role) => act({ action: ok ? 'approveTeam' : 'declineTeam', personId: r.personId, role }, ok ? `${r.name} is on the Kids Team.` : 'Request declined.')} />
      <Card>
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {team.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1"><p className="font-medium">{p.name}</p>{p.media && <p className="text-xs text-gray-500">Also serves in Production</p>}</div>
              <Select aria-label={`Kids role for ${p.name}`} className="min-h-9 w-48 py-1.5" value={p.kids!.role} onChange={(e) => act({ action: 'setStaff', personId: p.id, role: e.target.value }, 'Saved.')}><RoleOptions /></Select>
              <ConfirmButton variant="link" className="text-rose-600" confirmLabel="Tap again to remove" onConfirm={() => act({ action: 'setStaff', personId: p.id, role: '' }, 'Removed from the Kids Team.')}>Remove</ConfirmButton>
            </li>
          ))}
        </ul>
        {!team.length && <Empty>Nobody is on the Kids Team yet.</Empty>}
      </Card>
      <Card title="Add someone already in ChurchOps" description="They keep their other ministries and see both on their own page.">
        <form className="grid gap-2 sm:grid-cols-[1fr_auto_auto]" onSubmit={addExisting}>
          <Select aria-label="Volunteer" value={add.personId} onChange={(e) => setAdd({ ...add, personId: e.target.value })}>{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
          <Select aria-label="Role" value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value })}><RoleOptions /></Select>
          <Button variant="primary" type="submit">Add to Kids Team</Button>
        </form>
      </Card>
      <Card title="Add a new volunteer" description="For someone who only serves in Kids Ministry. Add their email under Production › Admin tools › People so they can sign in.">
        <form className="grid gap-2 sm:grid-cols-[1fr_auto_auto]" onSubmit={addNew}>
          <Input aria-label="Full name" placeholder="Full name" maxLength={60} required value={nw.name} onChange={(e) => setNw({ ...nw, name: e.target.value })} />
          <Select aria-label="Role" value={nw.role} onChange={(e) => setNw({ ...nw, role: e.target.value })}><RoleOptions /></Select>
          <Button variant="primary" type="submit">Add volunteer</Button>
        </form>
      </Card>
    </>
  );
}
