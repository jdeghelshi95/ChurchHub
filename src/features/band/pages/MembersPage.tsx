import { TeamRequests } from '@/components/TeamRequests';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { useBand } from '../BandContext';

/** Band members, their instrument or voice, and who leads. */
export function MembersPage() {
  const { data, act } = useBand();
  const toast = useToast();
  const [edits, setEdits] = useState<Record<string, { part: string; role: string }>>({});
  const [add, setAdd] = useState({ personId: '', part: '' });
  const [nw, setNw] = useState({ name: '', part: '' });
  const value = (id: string, part: string, role: string) => edits[id] || { part, role };
  const addExisting = (e: FormEvent) => {
    e.preventDefault();
    const personId = add.personId || data.others[0]?.id;
    if (!personId) return toast('Everyone is already in the Band.');
    act({ action: 'setMember', personId, role: 'member', part: add.part }, 'Added to the Band.').then((ok) => ok && setAdd({ personId: '', part: '' }));
  };
  const addNew = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'addMember', ...nw }, 'Member added.')) setNw({ name: '', part: '' });
  };
  return (
    <>
      <PageHeader title="Band members" description={`${data.members.length} member${data.members.length === 1 ? '' : 's'}`} />
      <TeamRequests requests={data.teamRequests} onDecide={(r, ok, role) => act({ action: ok ? 'approveTeam' : 'declineTeam', personId: r.personId, role }, ok ? `${r.name} is in the Band.` : 'Request declined.')} />
      <Card>
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {data.members.map((m) => {
            const v = value(m.id, m.part, m.role);
            return (
              <li key={m.id} className="grid gap-2 py-3 first:pt-0">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="font-semibold">{m.name}</p><p className="text-xs text-gray-500">{m.part || 'No instrument set'}{m.role === 'lead' ? ' · Band leader' : ''}</p></div>
                  {data.editor && <ConfirmButton variant="link" className="text-rose-600" confirmLabel="Tap again to remove" onConfirm={() => act({ action: 'setMember', personId: m.id, role: '' }, 'Removed from the Band.')}>Remove</ConfirmButton>}
                </div>
                {data.editor && (
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                    <Input aria-label={`Instrument for ${m.name}`} placeholder="Instrument or voice" maxLength={40} value={v.part} onChange={(e) => setEdits({ ...edits, [m.id]: { ...v, part: e.target.value } })} />
                    <Select aria-label={`Role for ${m.name}`} value={v.role} onChange={(e) => setEdits({ ...edits, [m.id]: { ...v, role: e.target.value } })}><option value="member">Member</option><option value="lead">Band leader</option></Select>
                    <Button onClick={() => act({ action: 'setMember', personId: m.id, ...v }, 'Saved.')}>Save</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {!data.members.length && <Empty>No band members yet.</Empty>}
      </Card>
      {data.editor && (
        <>
          <Card title="Add someone already in ChurchOps">
            <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={addExisting}>
              <Select aria-label="Volunteer" value={add.personId} onChange={(e) => setAdd({ ...add, personId: e.target.value })}>{data.others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
              <Input aria-label="Instrument or voice" placeholder="Instrument or voice" maxLength={40} value={add.part} onChange={(e) => setAdd({ ...add, part: e.target.value })} />
              <Button variant="primary" type="submit">Add to Band</Button>
            </form>
          </Card>
          <Card title="Add a new member" description="For someone who only serves in the Band. Add their email under Production › Admin tools › People so they can sign in.">
            <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={addNew}>
              <Input aria-label="Full name" placeholder="Full name" maxLength={60} required value={nw.name} onChange={(e) => setNw({ ...nw, name: e.target.value })} />
              <Input aria-label="Instrument or voice" placeholder="Instrument or voice" maxLength={40} value={nw.part} onChange={(e) => setNw({ ...nw, part: e.target.value })} />
              <Button variant="primary" type="submit">Add member</Button>
            </form>
          </Card>
        </>
      )}
    </>
  );
}
