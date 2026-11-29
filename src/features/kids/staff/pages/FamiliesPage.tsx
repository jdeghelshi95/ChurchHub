import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input } from '@/components/ui/Field';
import { AdultsPanel, KidBadges, KidForm } from '../../shared/FamilyForms';
import { fmtPhone, roomName } from '../../types';
import { useKids } from '../KidsContext';
import { post } from '@/lib/api';
import { staffHeaders } from '@/lib/session';
import { useToast } from '@/components/ui/Toast';

/** Every registered family, and one family's profile when an id is in the address. */
export function FamiliesPage() {
  const { id } = useParams();
  return id ? <FamilyProfile id={id} /> : <FamilyList />;
}

function FamilyList() {
  const { data, act } = useKids();
  const go = useNavigate();
  const [q, setQ] = useState('');
  const [nf, setNf] = useState({ parent: '', phone: '' });
  const [made, setMade] = useState(false);
  const term = q.trim().toLowerCase(), digits = term.replace(/\D/g, '');
  const list = data.families.filter((x) => !term || x.parent.toLowerCase().includes(term) || (digits && x.phone.includes(digits)) || x.kids.some((k) => k.name.toLowerCase().includes(term)) || x.adults.some((a) => a.name.toLowerCase().includes(term)));
  useEffect(() => { if (made && data.newFamily) go(`/kids/families/${data.newFamily}?add=1`); }, [made, data.newFamily, go]);
  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'famCreate', ...nf }, 'Family created. Add the children next.')) setMade(true);
  };
  return (
    <>
      <PageHeader title="Families" description="Profiles for every family that has registered or checked in." />
      <Card title="New family" description="Start a profile at the desk, then add the children and other adults. The parent can sign in later with this number and choose a PIN.">
        <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={create}>
          <Input aria-label="Parent’s name" placeholder="Parent’s name" maxLength={60} required value={nf.parent} onChange={(e) => setNf({ ...nf, parent: e.target.value })} />
          <Input aria-label="Mobile number" type="tel" placeholder="Mobile number" maxLength={20} required value={nf.phone} onChange={(e) => setNf({ ...nf, phone: e.target.value })} />
          <Button variant="primary" type="submit">Create family</Button>
        </form>
      </Card>
      <Card title="Families" aside={<span className="text-sm text-gray-500">{data.families.length} on file</span>}>
        <Input aria-label="Search families" placeholder="Search parent, adult, child or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="mt-3 grid gap-1.5">
          {list.map((x) => (
            <Link key={x.id} to={`/kids/families/${x.id}`} className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 px-3 py-2.5 transition hover:bg-gray-100 dark:bg-white/5 dark:hover:bg-white/10">
              <span><span className="block font-medium">{x.parent}</span><span className="text-xs text-gray-500">{x.kids.map((k) => k.name).join(', ') || 'No children yet'}</span></span>
              <span className="text-xs whitespace-nowrap text-gray-500">{x.kids.length} kid{x.kids.length === 1 ? '' : 's'} · {x.adults.length + 1} adult{x.adults.length ? 's' : ''}</span>
            </Link>
          ))}
          {!list.length && <Empty>No families found.</Empty>}
        </div>
      </Card>
    </>
  );
}

function FamilyProfile({ id }: { id: string }) {
  const { data, act, isLead } = useKids();
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const f = data.families.find((x) => x.id === id);
  const [name, setName] = useState(f?.parent || '');
  const [edit, setEdit] = useState<string | null>(params.get('add') ? 'new' : null);
  if (!f) return <Card><Empty>That family is no longer on file.</Empty><Link to="/kids/families" className="text-sm font-semibold text-accent-600">All families</Link></Card>;
  // Every change here is for this family.
  const famAct = (body: { action: string } & Record<string, unknown>, done?: string) => act({ ...body, fid: f.id }, done);
  const closeForm = () => { setEdit(null); if (params.get('add')) setParams({}); };

  if (edit) return <KidForm kid={edit === 'new' ? undefined : f.kids.find((k) => k.id === edit)} act={famAct} onDone={closeForm} />;
  return (
    <>
      <PageHeader title={f.parent} description={`Mobile: ${fmtPhone(f.phone)}`} actions={<Link to="/kids/families" className="rounded-xl px-3 py-2 text-sm font-semibold text-accent-600 hover:bg-accent-50 dark:hover:bg-white/5">All families</Link>} />
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          {f.kids.length > 0 && <Button variant="primary" onClick={() => go(`/kids/desk?fam=${f.id}`)}>Check in this family</Button>}
          <Badge tone={f.hasPin ? 'g' : 'y'} dot>{f.hasPin ? 'Parent has signed in' : 'Parent hasn’t set a PIN yet'}</Badge>
          {isLead && <ParentCode fid={f.id} />}
        </div>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); famAct({ action: 'saveFamily', parent: name }, 'Saved.'); }}>
          <Input aria-label="Main parent" maxLength={60} required value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit">Save name</Button>
        </form>
      </Card>
      <Card title="Children" aside={<Button variant="primary" size="sm" onClick={() => setEdit('new')}>Add a child</Button>}>
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {f.kids.map((k) => (
            <li key={k.id} className="grid gap-2 py-3 first:pt-0">
              <div className="flex items-start justify-between gap-3">
                <div><p className="font-semibold">{k.name}</p><p className="text-xs text-gray-500">Age {k.age} · {roomName(data.rooms, k.roomId)}</p></div>
                <Button size="sm" onClick={() => setEdit(k.id)}>Edit</Button>
              </div>
              <KidBadges kid={k} full />
            </li>
          ))}
        </ul>
        {!f.kids.length && <Empty>No children yet.</Empty>}
      </Card>
      <AdultsPanel adults={f.adults} act={famAct} />
      {isLead && (
        <ConfirmButton variant="danger" className="justify-self-start" confirmLabel="Tap again to delete this family and its messages"
          onConfirm={() => act({ action: 'famDelete', fid: f.id }, 'Family deleted.').then((ok) => ok && go('/kids/families'))}>
          Delete this family
        </ConfirmButton>
      )}
    </>
  );
}

/** For a parent whose sign-in text didn't arrive: a one-time code a leader reads out to them. */
function ParentCode({ fid }: { fid: string }) {
  const toast = useToast();
  const [given, setGiven] = useState<{ code: string; minutes: number } | null>(null);
  const give = async () => {
    try { setGiven(await post<{ code: string; minutes: number }>('/api/kids', { action: 'parentCode', fid }, staffHeaders())); } catch (e) { toast((e as Error).message); }
  };
  if (given) {
    return (
      <span role="status" className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-sm text-emerald-900 ring-1 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-200">
        Sign-in code, {given.minutes} minutes: <b className="font-mono text-lg tracking-[.25em] tabular-nums">{given.code}</b>
      </span>
    );
  }
  return <Button size="sm" variant="ghost" onClick={give}>Give a sign-in code</Button>;
}
