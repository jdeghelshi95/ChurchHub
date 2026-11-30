import { useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, PageHeader } from '@/components/ui/Card';
import { ErrorText, Field, Input, Select } from '@/components/ui/Field';
import { post } from '@/lib/api';
import { storage } from '@/lib/storage';
import { AuthLayout } from '@/features/auth/AuthLayout';

type Org = { id: string; name: string; address: string; city: string; state: string; zip: string; tier: string; status: 'pending' | 'active' | 'paused'; legacy: boolean; contactName: string; contactEmail: string; contactPhone: string; requestedTier?: string; createdAt: string; people: number; members: number; waiting: number };
type Overview = { tiers: { id: string; name: string; price: number }[]; orgs: Org[] };

const KEY = 'ownerCode';
const call = (code: string, body: object) => post<Overview>('/api/owner', body, { 'x-owner-code': code, 'x-org': '' });
const TONE = { active: 'g', pending: 'y', paused: 'r' } as const;

/** For the owner of Church Hub: every church, its subscription and status, and who to contact about billing. */
export function OwnerPage() {
  const [code, setCode] = useState(() => storage.get(KEY, sessionStorage) || '');
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  const load = async (c = code, body: object = { action: 'load' }) => {
    try { setData(await call(c, body)); storage.set(KEY, c, sessionStorage); setError(''); } catch (e) { setError((e as Error).message); if (!data) storage.remove(KEY, sessionStorage); }
  };
  // A code saved earlier in this tab opens the page straight away.
  useEffect(() => { if (code) load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) {
    return (
      <AuthLayout title="Church Hub owner" subtitle="Every church on Church Hub and its subscription.">
        <form className="grid gap-4" onSubmit={(e: FormEvent) => { e.preventDefault(); load(); }}>
          <Field label="Owner code" htmlFor="oc"><Input id="oc" type="password" autoComplete="off" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} /></Field>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit">Open</Button>
        </form>
      </AuthLayout>
    );
  }

  const money = data.orgs.filter((o) => o.status === 'active').reduce((s, o) => s + (data.tiers.find((t) => t.id === o.tier)?.price || 0), 0);
  const update = (id: string, change: object) => load(code, { action: 'update', id, ...change });
  return (
    <div className="mx-auto grid max-w-6xl gap-5 px-4 py-8 sm:px-6">
      <PageHeader title="Churches" description={`${data.orgs.length} on Church Hub · ${data.orgs.filter((o) => o.status === 'active').length} active · $${money.toLocaleString()} a month from active subscriptions`} />
      <ErrorText>{error}</ErrorText>
      <Card>
        <div className="-mx-4 overflow-x-auto sm:-mx-6">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-gray-500">{['Church', 'Contact', 'People', 'Subscription', 'Status', ''].map((h) => <th key={h} className="px-3 py-2 first:pl-4 sm:first:pl-6">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/5">
              {data.orgs.map((o) => (
                <tr key={o.id} className="align-top">
                  <td className="px-3 py-3 pl-4 sm:pl-6">
                    <p className="font-medium">{o.name}</p>
                    <p className="text-xs text-gray-500">{[o.address, o.city, o.state, o.zip].filter(Boolean).join(', ') || 'No location'} · <span className="font-mono">{o.id}</span></p>
                    <p className="text-xs text-gray-500">Since {new Date(o.createdAt).toLocaleDateString()}</p>
                    <Details org={o} onSave={(d) => update(o.id, d)} />
                  </td>
                  <td className="px-3 py-3 text-xs text-gray-600 dark:text-gray-300">{o.contactName || '—'}<br />{o.contactEmail}<br />{o.contactPhone}</td>
                  <td className="px-3 py-3 text-xs whitespace-nowrap">{o.people} on teams<br />{o.members} with profiles{o.waiting ? <><br /><b>{o.waiting} waiting</b></> : null}</td>
                  <td className="px-3 py-3">
                    <Select aria-label={`Subscription for ${o.name}`} className="min-h-9 w-48 py-1.5" value={o.tier} onChange={(e) => update(o.id, { tier: e.target.value })}>
                      {data.tiers.map((t) => <option key={t.id} value={t.id}>{t.name} · ${t.price}/mo</option>)}
                    </Select>
                    {o.requestedTier && <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-400">Asked to move to {data.tiers.find((t) => t.id === o.requestedTier)?.name}. Choose it above to confirm.</p>}
                  </td>
                  <td className="px-3 py-3">
                    <div className="grid justify-items-start gap-2">
                      <Badge tone={TONE[o.status]} dot>{o.status[0].toUpperCase() + o.status.slice(1)}</Badge>
                      <Select aria-label={`Status for ${o.name}`} className="min-h-9 w-44 py-1.5" value={o.status} onChange={(e) => update(o.id, { status: e.target.value })}>
                        <option value="pending">Pending billing</option><option value="active">Active</option><option value="paused">Paused</option>
                      </Select>
                    </div>
                  </td>
                  <td className="px-3 py-3 pr-4 text-xs text-gray-500 sm:pr-6">{o.legacy ? 'First church' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-xs text-gray-500">Paused churches can’t sign in and don’t appear in church search. Pending churches can use Church Hub while billing is set up.</p>
    </div>
  );
}

/** Edits a church's name and location (people search by zip code, city or state). */
function Details({ org, onSave }: { org: Org; onSave: (d: { name: string; address: string; city: string; state: string; zip: string }) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState({ name: org.name, address: org.address || '', city: org.city, state: org.state, zip: org.zip });
  if (!open) return <Button variant="link" className="mt-1 text-xs" onClick={() => setOpen(true)}>Edit name and location</Button>;
  return (
    <form className="mt-2 grid max-w-xs gap-2" onSubmit={async (e) => { e.preventDefault(); await onSave(d); setOpen(false); }}>
      <Input aria-label="Church name" required value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      <Input aria-label="Street address" placeholder="Street address" value={d.address} onChange={(e) => setD({ ...d, address: e.target.value })} />
      <Input aria-label="City" placeholder="City" value={d.city} onChange={(e) => setD({ ...d, city: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <Input aria-label="State" placeholder="State" value={d.state} onChange={(e) => setD({ ...d, state: e.target.value })} />
        <Input aria-label="Zip code" placeholder="Zip" inputMode="numeric" maxLength={5} value={d.zip} onChange={(e) => setD({ ...d, zip: e.target.value.replace(/\D/g, '') })} />
      </div>
      <div className="flex gap-2"><Button size="sm" variant="primary" type="submit">Save</Button><Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}
