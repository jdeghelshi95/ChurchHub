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

/** Everyone's sign-in details and access, and adding new volunteers. */
export function PeoplePage() {
  const { data, act, ask } = useLeaderData();
  const [given, setGiven] = useState<{ name: string; code: string; minutes: number } | null>(null);
  const giveCode = async (id: string, who: string) => {
    const r = await ask<{ code: string; minutes: number }>({ action: 'signInCode', personId: id });
    if (r) setGiven({ name: who, ...r });
  };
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
      <PageHeader title="People & member numbers" description={`${data.people.length} volunteers. Member numbers are how volunteers sign in until they choose a username.`} actions={<a href="#add-volunteer" className="inline-flex min-h-10 items-center rounded-md bg-accent-600 px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-accent-500 dark:bg-accent-500 dark:hover:bg-accent-400">Add volunteer</a>} />
      <JoinRequests />
      <Card title="Sign-in codes by text" aside={<span className={data.textCodes ? 'text-sm font-medium text-emerald-600' : 'text-sm font-medium text-amber-600'}>{data.textCodes ? 'On' : 'Off'}</span>}
        description={data.textCodes
          ? 'Everyone gets a 6-digit code by text each time they sign in. Volunteers without a mobile number below are asked for one the next time they sign in. If someone’s text doesn’t arrive, tap Sign-in code on their row and read them the code.'
          : 'Not set up yet, so people sign in with their password alone. It turns on by itself once the church’s Twilio number is added in Vercel (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM).'}>
        {given && (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-200">
            <span className="min-w-0 flex-1">Sign-in code for <b>{given.name}</b>, good for {given.minutes} minutes and one use:</span>
            <span className="font-mono text-2xl font-bold tracking-[.3em] tabular-nums">{given.code}</span>
            <Button size="sm" variant="ghost" onClick={() => setGiven(null)}>Done</Button>
          </div>
        )}
      </Card>
      <Card>
        <div className="flex gap-2">
          <Input placeholder="Search names" aria-label="Search names" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button onClick={copy}>Copy full list</Button>
        </div>
        <div className="-mx-4 mt-4 overflow-x-auto sm:-mx-6">
          <table className="relative min-w-full divide-y divide-gray-300 dark:divide-white/15">
            <thead><tr className="text-left text-sm font-semibold text-gray-900 dark:text-white">{['Name', 'Username', 'Number', 'Mobile', 'Password', 'Access', 'Roles', ''].map((h, i) => <th key={i} scope="col" className="px-3 py-3.5 first:pl-4 last:pr-4 sm:first:pl-6 sm:last:pr-6">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-200 dark:divide-white/10">
              {rows.map((p) => (
                <tr key={p.id} className="align-middle">
                  <td className="py-4 pr-3 pl-4 text-sm font-medium whitespace-nowrap text-gray-900 sm:pl-6 dark:text-white">{p.name}</td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">{p.username ? <>{p.username} <Button variant="link" className="ml-1" onClick={() => act({ action: 'setPerson', personId: p.id, clearUsername: true }, 'Username cleared.')}>Clear</Button></> : <span className="text-gray-400">Not set</span>}</td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400 font-mono tracking-wider tabular-nums">{p.number}</td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    <PhoneCell phone={p.phone} name={p.name} onSave={(phone) => act({ action: 'setPerson', personId: p.id, phone }, phone ? 'Mobile number saved.' : 'Mobile number removed.')} />
                    {data.textCodes && <Button variant="link" className="ml-2" onClick={() => giveCode(p.id, p.name)}>Sign-in code</Button>}
                  </td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">{data.pinSet[p.id] ? <ConfirmButton variant="link" onConfirm={() => act({ action: 'resetPin', personId: p.id }, 'Password reset. They create a new one at next sign-in by leaving the password blank.')}>Reset</ConfirmButton> : <span className="text-gray-400">Not set</span>}</td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400">
                    <Select aria-label={`Access for ${p.name}`} className="min-h-9 w-36 py-1.5" value={p.access || ''} onChange={(e) => act({ action: 'setPerson', personId: p.id, access: e.target.value }, 'Access updated.')}>
                      <option value="">Volunteer</option><option value="supervisor">Supervisor</option><option value="admin">Admin</option>
                    </Select>
                  </td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400"><div className="flex min-w-48 flex-wrap gap-1">{Object.keys(p.roles).map((g) => <GroupTag key={g} group={g} />)}</div></td>
                  <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400 pr-4 whitespace-nowrap sm:pr-6"><ConfirmButton variant="link" className="text-rose-600 dark:text-rose-400" confirmLabel="Tap again to remove" onConfirm={() => act({ action: 'removePerson', personId: p.id }, 'Removed. Their upcoming dates were reassigned.')}>Remove</ConfirmButton></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card id="add-volunteer" className="scroll-mt-24" title="Add a volunteer" description="They start as available Friday through Monday and get a number automatically.">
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

const fmt = (d?: string) => (d && d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : '');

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
 * People who made a Church Hub profile and asked to join this church. A volunteer is linked to their existing
 * record (or added as new); a parent is linked to their family by mobile number (or a new family is started).
 */
function JoinRequests() {
  const { data, act } = useLeaderData();
  const [links, setLinks] = useState<Record<string, string>>({});
  const joins = data.joins || [];
  if (!joins.length) return null;
  const people = [...data.people].sort((a, b) => a.name.localeCompare(b.name));
  // A likely match: someone with the same mobile number, or the same name.
  const guess = (j: (typeof joins)[number]) => people.find((p) => p.phone === j.phone)?.id || people.find((p) => p.name.toLowerCase() === j.name.toLowerCase())?.id || '';
  return (
    <Card title="Join requests" aside={<span className="text-sm text-gray-500">{joins.length}</span>}
      description="People who made a Church Hub profile and chose this church. Approve to give them access; they see nothing private until you do.">
      <ul className="divide-y divide-gray-100 dark:divide-white/5">
        {joins.map((j) => {
          const link = links[j.id] ?? guess(j);
          return (
            <li key={j.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{j.name}</p>
                <p className="text-xs text-gray-500">{j.as === 'parent' ? 'Parent' : 'Volunteer or staff'} · {fmt(j.phone)} · asked {new Date(j.at).toLocaleDateString()}</p>
              </div>
              {j.as === 'volunteer' ? (
                <PersonPicker label={`Link ${j.name} to`} className="w-64" emptyLabel="Add as a new volunteer" value={link} onChange={(id) => setLinks({ ...links, [j.id]: id })}
                  groups={[{ label: 'Same person as', options: people.map((p) => ({ id: p.id, name: p.name, note: p.phone === j.phone ? 'same number' : undefined })) }]} />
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
