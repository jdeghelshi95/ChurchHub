import { NameFields } from '@/components/ui/NameFields';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { Input, Select } from '@/components/ui/Field';
import { AdultsPanel, KidBadges, KidForm } from '../../shared/FamilyForms';
import { fmtPhone, roomName } from '../../types';
import { useKids } from '../KidsContext';

/** Every registered family, and one family's profile when an id is in the address. */
export function FamiliesPage() {
  const { id } = useParams();
  return id ? <FamilyProfile id={id} /> : <FamilyList />;
}

function FamilyList() {
  const { data, act } = useKids();
  const go = useNavigate();
  const [q, setQ] = useState('');
  const [nf, setNf] = useState({ parent: '', first: '', last: '', phone: '' });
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
      <Card title="New family" description="Start a profile at the desk, then add the children and other adults. Add the parent’s email on the family so they can sign in.">
        <form className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={create}>
          <NameFields who="Parent’s" className="contents" value={nf.parent} onChange={(n) => setNf({ ...nf, parent: n.name, first: n.first, last: n.last })} />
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
          <Badge tone={f.email ? 'g' : 'y'} dot>{f.email ? `Parent signs in as ${f.email}` : 'No sign-in email yet'}</Badge>
        </div>
        {isLead && <ParentEmail key={f.email || ''} email={f.email || ''} onSave={(email) => act({ action: 'famEmail', fid: f.id, email }, email ? `The parent can now sign in with ${email}.` : 'Sign-in email removed.')} />}
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); famAct({ action: 'saveFamily', parent: name }, 'Saved.'); }}>
          <NameFields who="Main parent’s" className="grid flex-1 grid-cols-2 gap-2" value={name} onChange={(n) => setName(n.name)} />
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
      {isLead && data.families.length > 1 && <MergeFamily into={f} others={data.families.filter((x) => x.id !== f.id)} onMerge={(mergeId) => act({ action: 'famMerge', fid: f.id, mergeId }, 'The two families are now one.')} />}
      {isLead && (
        <ConfirmButton variant="danger" className="justify-self-start" confirmLabel="Tap again to delete this family and its messages"
          onConfirm={() => act({ action: 'famDelete', fid: f.id }, 'Family deleted.').then((ok) => ok && go('/kids/families'))}>
          Delete this family
        </ConfirmButton>
      )}
    </>
  );
}

/** Joins another family into this one, for a husband and wife who each ended up with their own profile. */
function MergeFamily({ into, others, onMerge }: { into: { parent: string }; others: { id: string; parent: string; kids: { name: string }[] }[]; onMerge: (id: string) => Promise<boolean> }) {
  const [pick, setPick] = useState('');
  const gone = others.find((x) => x.id === pick);
  const sorted = [...others].sort((a, b) => a.parent.localeCompare(b.parent));
  return (
    <Card title="Merge another family into this one" description="For a husband and wife who each have a family profile. Every adult and child from the other family moves here and the other profile is removed. Anyone listed in both is kept once.">
      <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (gone && confirm(`Move the ${gone.parent} family into the ${into.parent} family?\n\nThis can’t be undone.`) && (await onMerge(gone.id))) setPick(''); }}>
        <Select aria-label="Family to merge into this one" required className="w-auto min-w-0 flex-1 basis-56" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose the other family…</option>
          {sorted.map((x) => <option key={x.id} value={x.id}>{x.parent}{x.kids.length ? ` (${x.kids.map((k) => k.name.split(' ')[0]).join(', ')})` : ''}</option>)}
        </Select>
        <Button type="submit">Merge families</Button>
      </form>
    </Card>
  );
}

/** The parent's sign-in email. Signing in with it opens this family's check-in. */
function ParentEmail({ email, onSave }: { email: string; onSave: (email: string) => Promise<boolean> }) {
  const [value, setValue] = useState(email);
  return (
    <form className="mt-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); onSave(value.trim()); }}>
      <Input aria-label="Parent’s sign-in email" type="email" placeholder="Parent’s email, to sign in with" className="min-w-56 flex-1" value={value} onChange={(e) => setValue(e.target.value)} />
      <Button type="submit">{email ? 'Save email' : 'Add email'}</Button>
    </form>
  );
}
