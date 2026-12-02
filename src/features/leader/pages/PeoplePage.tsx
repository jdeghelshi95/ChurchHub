import { TeamRequests } from '@/components/TeamRequests';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Checkbox, Input, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { GroupTag } from '@/components/RoleTag';
import { PersonPicker } from '@/components/ui/PersonPicker';
import { GROUPS, groupLabel } from '@/lib/roles';
import { useLeaderData } from '../LeaderContext';

/** Everyone's sign-in email and access, and adding new volunteers. */
export function PeoplePage() {
  const { data, act } = useLeaderData();
  const toast = useToast();
  const emails = data.emails || {};
  const [q, setQ] = useState('');
  const [name, setName] = useState({ first: '', last: '' });
  const [roles, setRoles] = useState<string[]>([]);
  const lastOf = (p: (typeof data.people)[number]) => p.last ?? p.name.split(' ').slice(1).join(' ');
  const firstOf = (p: (typeof data.people)[number]) => p.first ?? p.name.split(' ')[0];
  const rows = data.people.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => lastOf(a).localeCompare(lastOf(b)) || firstOf(a).localeCompare(firstOf(b)));

  const copy = async () => {
    try { await navigator.clipboard.writeText(data.people.map((p) => [p.name, emails[p.id] || ''].filter(Boolean).join(': ')).join('\n')); toast('Copied.'); } catch { toast('Copying was blocked by this browser.'); }
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act({ action: 'addPerson', first: name.first.trim(), last: name.last.trim(), roles: Object.fromEntries(roles.map((g) => [g, '1111'])) }, 'Volunteer added.');
    if (ok) { setName({ first: '', last: '' }); setRoles([]); }
  };

  return (
    <>
      <PageHeader title="People" description={`${data.people.length} volunteers. Everyone signs in with their email: add it here, and signing in with it opens their own schedule (and the dashboard, for admins and supervisors).`} actions={<a href="#add-volunteer" className="inline-flex min-h-10 items-center rounded-md bg-accent-600 px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-accent-500 dark:bg-accent-500 dark:hover:bg-accent-400">Add volunteer</a>} />
      <JoinRequests />
      <TeamRequests requests={data.teamRequests} onDecide={(r, ok, role) => act({ action: ok ? 'approveTeam' : 'declineTeam', personId: r.personId, team: r.team, role }, ok ? `${r.name} is on ${r.label}.` : 'Request declined.')} />
      <Card>
        <div className="flex gap-2">
          <Input placeholder="Search first or last name" aria-label="Search names" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button onClick={copy}>Copy full list</Button>
        </div>
        <div className="-mx-4 mt-4 overflow-x-auto sm:-mx-6">
          <table className="relative min-w-full divide-y divide-gray-300 dark:divide-white/15">
            <thead><tr className="text-left text-sm font-semibold text-gray-900 dark:text-white">{['Last name', 'First name', 'Sign-in email', 'Mobile', 'Access', 'Also', 'Roles', ''].map((h, i) => <th key={i} scope="col" className="px-3 py-3.5 first:pl-4 last:pr-4 sm:first:pl-6 sm:last:pr-6">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-200 dark:divide-white/10">
              {rows.map((p) => (
                <tr key={p.id} className="align-middle">
                  <td className="py-4 pr-3 pl-4 text-sm font-semibold whitespace-nowrap text-gray-900 sm:pl-6 dark:text-white">{lastOf(p) || <span className="font-normal text-gray-400">—</span>}</td>
                  <td className="px-3 py-4 text-sm whitespace-nowrap text-gray-900 dark:text-white">{firstOf(p)}</td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    <EmailCell email={emails[p.id]} name={p.name} onSave={(email) => act({ action: 'setEmail', personId: p.id, email }, email ? `${p.name} can now sign in with ${email}.` : 'Sign-in email removed.')} />
                  </td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    <PhoneCell phone={p.phone} name={p.name} onSave={(phone) => act({ action: 'setPerson', personId: p.id, phone }, phone ? 'Mobile number saved.' : 'Mobile number removed.')} />
                  </td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400">
                    <Select aria-label={`Access for ${p.name}`} className="min-h-9 w-36 py-1.5" value={p.access || ''} onChange={(e) => act({ action: 'setPerson', personId: p.id, access: e.target.value }, 'Access updated.')}>
                      <option value="">Volunteer</option><option value="supervisor">Supervisor</option><option value="admin">Admin</option>
                    </Select>
                  </td>
                  <td className="px-3 py-4 text-sm whitespace-nowrap text-gray-700 dark:text-gray-300">
                    {([['pastor', 'Pastor'], ['finance_admin', 'Finance']] as const).map(([id, label]) => {
                      const has = (data.extraRoles?.[p.id] || []).includes(id);
                      return (
                        <label key={id} className="mr-3 inline-flex items-center gap-1.5">
                          <input type="checkbox" className="size-4 rounded border-gray-300 text-accent-600" checked={has} aria-label={`${label} role for ${p.name}`}
                            onChange={() => act({ action: 'setRoles', personId: p.id, roles: has ? (data.extraRoles?.[p.id] || []).filter((r) => r !== id) : [...(data.extraRoles?.[p.id] || []), id] }, `${p.name} ${has ? 'is no longer' : 'is now'} ${label === 'Pastor' ? 'a Pastor' : 'a Finance Admin'}.`)} />
                          {label}
                        </label>
                      );
                    })}
                  </td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400"><div className="flex min-w-48 flex-wrap gap-1">{Object.keys(p.roles).map((g) => <GroupTag key={g} group={g} />)}</div></td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400 pr-4 whitespace-nowrap sm:pr-6"><ConfirmButton variant="link" className="text-rose-600 dark:text-rose-400" confirmLabel="Tap again to remove" onConfirm={() => act({ action: 'removePerson', personId: p.id }, 'Removed. Their upcoming dates were reassigned.')}>Remove</ConfirmButton></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card id="add-volunteer" className="scroll-mt-24" title="Add a volunteer" description="They start as available Friday through Monday. Add their email on their row so they can sign in.">
        <form className="grid gap-4" onSubmit={add}>
          <div className="grid grid-cols-2 gap-3">
            <Input placeholder="First name" aria-label="First name" required maxLength={40} value={name.first} onChange={(e) => setName({ ...name, first: e.target.value })} />
            <Input placeholder="Last name" aria-label="Last name" required maxLength={40} value={name.last} onChange={(e) => setName({ ...name, last: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
            {GROUPS.map((g) => <Checkbox key={g} label={groupLabel(g)} checked={roles.includes(g)} onChange={(e) => setRoles(e.target.checked ? [...roles, g] : roles.filter((x) => x !== g))} />)}
          </div>
          <Button variant="primary" type="submit" className="justify-self-start">Add volunteer</Button>
        </form>
      </Card>
    </>
  );
}

const fmt = (d?: string) => (d && d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : '');

/** The email someone signs in with, edited in place. Saving it lets them sign in; clearing it signs them out. */
function EmailCell({ email, name, onSave }: { email?: string; name: string; onSave: (email: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(email || '');
  if (!editing) {
    return (
      <>{email ? <span>{email}</span> : <span className="text-gray-400">Not set</span>}
        <Button variant="link" className="ml-1" onClick={() => { setValue(email || ''); setEditing(true); }}>{email ? 'Change' : 'Add'}</Button></>
    );
  }
  return (
    <form className="inline-flex items-center gap-1" onSubmit={async (e) => { e.preventDefault(); if (await onSave(value.trim())) setEditing(false); }}>
      <Input aria-label={`Sign-in email for ${name}`} type="email" autoFocus className="min-h-9 w-56 py-1.5" placeholder="name@example.com" value={value} onChange={(e) => setValue(e.target.value)} />
      <Button size="sm" type="submit">Save</Button>
      <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
    </form>
  );
}

/** A volunteer's mobile number, edited in place. */
function PhoneCell({ phone, name, onSave }: { phone?: string; name: string; onSave: (phone: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(fmt(phone));
  if (!editing) {
    return (
      <>{phone ? <span className="tabular-nums">{fmt(phone)}</span> : <span className="text-gray-400">Not set</span>}
        <Button variant="link" className="ml-1" onClick={() => { setValue(fmt(phone)); setEditing(true); }}>{phone ? 'Edit' : 'Add'}</Button></>
    );
  }
  return (
    <form className="inline-flex items-center gap-1" onSubmit={async (e) => { e.preventDefault(); if (await onSave(value)) setEditing(false); }}>
      <Input aria-label={`Mobile number for ${name}`} type="tel" inputMode="tel" autoFocus className="min-h-9 w-36 py-1.5" placeholder="(555) 555-5555" value={value} onChange={(e) => setValue(e.target.value)} />
      <Button size="sm" type="submit">Save</Button>
      <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
    </form>
  );
}

/**
 * People who made a ChurchOps profile and asked to join this church. A volunteer is linked to their existing
 * record (or added as new); a parent is linked to their family by mobile number (or a new family is started).
 */
function JoinRequests() {
  const { data, act } = useLeaderData();
  const [links, setLinks] = useState<Record<string, string>>({});
  const joins = data.joins || [];
  if (!joins.length) return null;
  const people = [...data.people].sort((a, b) => a.name.localeCompare(b.name));
  // A likely match: someone with the same name.
  const guess = (j: (typeof joins)[number]) => people.find((p) => p.name.toLowerCase() === j.name.toLowerCase())?.id || '';
  return (
    <Card title="Join requests" aside={<span className="text-sm text-gray-500">{joins.length}</span>}
      description="People who made a ChurchOps profile and chose this church. Approve to give them access; they see nothing private until you do.">
      <ul className="divide-y divide-gray-100 dark:divide-white/5">
        {joins.map((j) => {
          const link = links[j.id] ?? guess(j);
          return (
            <li key={j.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{j.name}</p>
                <p className="text-xs text-gray-500">{j.as === 'parent' ? 'Parent' : 'Volunteer or staff'} · {j.email || fmt(j.phone)} · asked {new Date(j.at).toLocaleDateString()}</p>
              </div>
              {j.as === 'volunteer' ? (
                <PersonPicker label={`Link ${j.name} to`} className="w-64" emptyLabel="Add as a new volunteer" value={link} onChange={(id) => setLinks({ ...links, [j.id]: id })}
                  groups={[{ label: 'Same person as', options: people.map((p) => ({ id: p.id, name: p.name, note: p.name.toLowerCase() === j.name.toLowerCase() ? 'same name' : undefined })) }]} />
              ) : <span className="text-xs text-gray-500">Linked to the family with this number, or a new family</span>}
              <Button size="sm" variant="primary" onClick={() => act({ action: 'approveJoin', accountId: j.id, linkTo: j.as === 'volunteer' ? link : '' }, `${j.name} can now open this church.`)}>Approve</Button>
              <ConfirmButton size="sm" variant="ghost" confirmLabel="Tap again to decline" onConfirm={() => act({ action: 'declineJoin', accountId: j.id }, 'Request declined.')}>Decline</ConfirmButton>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
