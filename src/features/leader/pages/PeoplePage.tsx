import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Checkbox, Input, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { GroupTag } from '@/components/RoleTag';
import { GROUPS, groupLabel } from '@/lib/roles';
import { useLeaderData } from '../LeaderContext';

/** Everyone's sign-in details and access, and adding new volunteers. */
export function PeoplePage() {
  const { data, act } = useLeaderData();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [name, setName] = useState('');
  const [roles, setRoles] = useState<string[]>([]);
  const rows = data.people.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));

  const copy = async () => {
    try { await navigator.clipboard.writeText(data.people.map((p) => `${p.name}: ${p.number}`).join('\n')); toast('Copied.'); } catch { toast('Copying was blocked by this browser.'); }
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act({ action: 'addPerson', name, roles: Object.fromEntries(roles.map((g) => [g, '1111'])) }, 'Volunteer added.');
    if (ok) { setName(''); setRoles([]); }
  };

  return (
    <>
      <PageHeader title="People & member numbers" description={`${data.people.length} volunteers. Member numbers are how volunteers sign in until they choose a username.`} />
      <Card>
        <div className="flex gap-2">
          <Input placeholder="Search names" aria-label="Search names" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button onClick={copy}>Copy full list</Button>
        </div>
        <div className="-mx-4 mt-4 overflow-x-auto sm:-mx-6">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-gray-500">{['Name', 'Username', 'Number', 'Password', 'Access', 'Roles', ''].map((h, i) => <th key={i} className="px-3 py-2 first:pl-4 last:pr-4 sm:first:pl-6 sm:last:pr-6">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {rows.map((p) => (
                <tr key={p.id} className="align-middle">
                  <td className="px-3 py-2.5 pl-4 font-medium whitespace-nowrap sm:pl-6">{p.name}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{p.username ? <>{p.username} <Button variant="link" className="ml-1" onClick={() => act({ action: 'setPerson', personId: p.id, clearUsername: true }, 'Username cleared.')}>Clear</Button></> : <span className="text-gray-400">Not set</span>}</td>
                  <td className="px-3 py-2.5 font-mono tracking-wider tabular-nums">{p.number}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{data.pinSet[p.id] ? <ConfirmButton variant="link" onConfirm={() => act({ action: 'resetPin', personId: p.id }, 'Password reset. They create a new one at next sign-in by leaving the password blank.')}>Reset</ConfirmButton> : <span className="text-gray-400">Not set</span>}</td>
                  <td className="px-3 py-2.5">
                    <Select aria-label={`Access for ${p.name}`} className="min-h-9 w-36 py-1.5" value={p.access || ''} onChange={(e) => act({ action: 'setPerson', personId: p.id, access: e.target.value }, 'Access updated.')}>
                      <option value="">Volunteer</option><option value="supervisor">Supervisor</option><option value="admin">Admin</option>
                    </Select>
                  </td>
                  <td className="px-3 py-2.5"><div className="flex min-w-48 flex-wrap gap-1">{Object.keys(p.roles).map((g) => <GroupTag key={g} group={g} />)}</div></td>
                  <td className="px-3 py-2.5 pr-4 whitespace-nowrap sm:pr-6"><ConfirmButton variant="link" className="text-rose-600 dark:text-rose-400" confirmLabel="Tap again to remove" onConfirm={() => act({ action: 'removePerson', personId: p.id }, 'Removed. Their upcoming dates were reassigned.')}>Remove</ConfirmButton></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Add a volunteer" description="They start as available Friday through Monday and get a number automatically.">
        <form className="grid gap-4" onSubmit={add}>
          <Input placeholder="Full name" aria-label="Full name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
            {GROUPS.map((g) => <Checkbox key={g} label={groupLabel(g)} checked={roles.includes(g)} onChange={(e) => setRoles(e.target.checked ? [...roles, g] : roles.filter((x) => x !== g))} />)}
          </div>
          <Button variant="primary" type="submit" className="justify-self-start">Add volunteer</Button>
        </form>
      </Card>
    </>
  );
}
