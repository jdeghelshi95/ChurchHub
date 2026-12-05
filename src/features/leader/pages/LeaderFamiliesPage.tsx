import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Field';
import { useLeaderData } from '../LeaderContext';

const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/** Households for admins: link or unlink adults directly, see waiting requests, and merge duplicate profiles. */
export function LeaderFamiliesPage() {
  const { data, act } = useLeaderData();
  const b = data.families;
  const [q, setQ] = useState('');
  const [link, setLink] = useState({ personId: '', toPersonId: '', relation: 'spouse' });
  const [merge, setMerge] = useState({ keepId: '', mergeId: '' });
  const [join, setJoin] = useState({ keepId: '', mergeId: '' });
  if (!b) return <Empty>Only an admin can manage families.</Empty>;
  const person = (id: string) => data.people.find((p) => p.id === id);
  const term = q.trim().toLowerCase();
  const shown = b.families.filter((f) => !term || [f.name, ...f.adults.map((a) => a.name), ...f.kids].some((x) => x.toLowerCase().includes(term)));
  const people = [...data.people].sort((x, y) => x.name.localeCompare(y.name));
  const options = (skip = '') => people.filter((p) => p.id !== skip).map((p) => <option key={p.id} value={p.id}>{p.name}</option>);
  const doMerge = async (keepId: string, mergeId: string) => {
    const keep = person(keepId), gone = person(mergeId);
    if (!keep || !gone) return;
    if (!confirm(`Merge ${gone.name} into ${keep.name}?\n\nEverything recorded for the second profile moves to the first: teams, attendance, giving, family and sign-in. The second profile is then hidden. This can’t be undone from the app.`)) return;
    if (await act({ action: 'mergePeople', keepId, mergeId }, 'Profiles merged.')) setMerge({ keepId: '', mergeId: '' });
  };
  const famLabel = (f: (typeof b.families)[number]) => { const others = f.adults.map((a) => a.name).filter((n) => n !== f.name); return others.length ? `${f.name} (with ${others.join(', ')})` : f.kids.length ? `${f.name} (${f.kids.length} ${f.kids.length === 1 ? 'child' : 'children'})` : f.name; };
  const famOptions = (skip = '') => b.families.filter((f) => f.id !== skip).map((f) => <option key={f.id} value={f.id}>{famLabel(f)}</option>);
  const doJoin = async (e: FormEvent) => {
    e.preventDefault();
    const keep = b.families.find((f) => f.id === join.keepId), gone = b.families.find((f) => f.id === join.mergeId);
    if (!keep || !gone) return;
    if (!confirm(`Put the ${gone.name} family into the ${keep.name} family?\n\nEvery adult and child moves across and the second family is removed. Anyone listed in both is kept once.`)) return;
    if (await act({ action: 'mergeFamilies', ...join }, 'The two families are now one.')) setJoin({ keepId: '', mergeId: '' });
  };
  return (
    <div className="grid gap-6">
      <Card title="Merge two families" description="For a husband and wife who each ended up with a family of their own. Works for any two families, whether or not the adults have signed in. Someone listed in both, like a wife typed in as a pickup adult, is kept once.">
        <form className="flex flex-wrap items-end gap-3" onSubmit={doJoin}>
          <div className="min-w-0 flex-1 basis-56"><Field label="Keep this family" htmlFor="jf-k"><Select id="jf-k" required value={join.keepId} onChange={(e) => setJoin({ ...join, keepId: e.target.value })}><option value="">Choose…</option>{famOptions(join.mergeId)}</Select></Field></div>
          <div className="min-w-0 flex-1 basis-56"><Field label="Move this family into it" htmlFor="jf-m"><Select id="jf-m" required value={join.mergeId} onChange={(e) => setJoin({ ...join, mergeId: e.target.value })}><option value="">Choose…</option>{famOptions(join.keepId)}</Select></Field></div>
          <Button type="submit" variant="primary">Merge families</Button>
        </form>
      </Card>

      <Card title="Link two adults" description="Puts the first person into the second person’s family straight away, with no request to accept. If the first person had a family of their own, its children come too.">
        <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'linkFamily', ...link }, 'Linked.')) setLink({ personId: '', toPersonId: '', relation: 'spouse' }); }}>
          <div className="w-56"><Field label="Add" htmlFor="lf-a"><Select id="lf-a" required value={link.personId} onChange={(e) => setLink({ ...link, personId: e.target.value })}><option value="">Choose…</option>{options(link.toPersonId)}</Select></Field></div>
          <div className="w-56"><Field label="To the family of" htmlFor="lf-b"><Select id="lf-b" required value={link.toPersonId} onChange={(e) => setLink({ ...link, toPersonId: e.target.value })}><option value="">Choose…</option>{options(link.personId)}</Select></Field></div>
          <div className="w-40"><Field label="As" htmlFor="lf-r"><Select id="lf-r" value={link.relation} onChange={(e) => setLink({ ...link, relation: e.target.value })}><option value="spouse">Spouse</option><option value="parent">Parent</option><option value="grandparent">Grandparent</option><option value="guardian">Guardian</option><option value="other">Other</option></Select></Field></div>
          <Button type="submit" variant="primary">Link</Button>
        </form>
      </Card>

      {b.pending.length > 0 && (
        <Card title="Waiting requests" description="Sent by members and not answered yet. They lapse after 14 days.">
          <ul className="divide-y divide-gray-100 dark:divide-white/5">{b.pending.map((r) => <li key={r.id} className="py-2 text-sm text-gray-700 dark:text-gray-300"><span className="font-medium text-gray-900 dark:text-white">{r.from}</span> asked <span className="font-medium text-gray-900 dark:text-white">{r.to}</span> · {r.relation} · {when(r.at)}</li>)}</ul>
        </Card>
      )}

      <Card title="Possible duplicates" description="Profiles that share an email, phone or name. Keep the one the person signs in with.">
        {b.duplicates.length === 0 ? <Empty>None found.</Empty> : (
          <ul className="divide-y divide-gray-100 dark:divide-white/5">
            {b.duplicates.map((d) => {
              const x = person(d.a), y = person(d.b);
              if (!x || !y) return null;
              return (
                <li key={d.a + d.b} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 text-gray-900 dark:text-white"><span className="font-medium">{x.name}</span> and <span className="font-medium">{y.name}</span><span className="block text-xs text-gray-500 dark:text-gray-400">{d.why}</span></span>
                  <Button onClick={() => doMerge(d.a, d.b)} aria-label={`Keep ${x.name} (first) and merge the other`}>Keep first</Button>
                  <Button onClick={() => doMerge(d.b, d.a)} aria-label={`Keep ${y.name} (second) and merge the other`}>Keep second</Button>
                </li>
              );
            })}
          </ul>
        )}
        <form className="mt-5 flex flex-wrap items-end gap-3 border-t border-gray-100 pt-4 dark:border-white/10" onSubmit={(e) => { e.preventDefault(); doMerge(merge.keepId, merge.mergeId); }}>
          <div className="w-56"><Field label="Keep" htmlFor="mg-k"><Select id="mg-k" required value={merge.keepId} onChange={(e) => setMerge({ ...merge, keepId: e.target.value })}><option value="">Choose…</option>{options(merge.mergeId)}</Select></Field></div>
          <div className="w-56"><Field label="Merge into it" htmlFor="mg-m"><Select id="mg-m" required value={merge.mergeId} onChange={(e) => setMerge({ ...merge, mergeId: e.target.value })}><option value="">Choose…</option>{options(merge.keepId)}</Select></Field></div>
          <Button type="submit">Merge profiles</Button>
        </form>
        {b.merges.length > 0 && <ul className="mt-4 grid gap-1 text-xs text-gray-500 dark:text-gray-400">{b.merges.map((m, i) => <li key={i}>{when(m.at)}: {m.merged} merged into {m.kept}{m.by ? ` by ${m.by}` : ''}</li>)}</ul>}
      </Card>

      <Card title="Families" description={`${b.families.length} household${b.families.length === 1 ? '' : 's'}`} aside={<Input className="w-52" type="search" placeholder="Search" aria-label="Search families" value={q} onChange={(e) => setQ(e.target.value)} />}>
        {shown.length === 0 ? <Empty>No families yet.</Empty> : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {shown.map((f) => (
              <li key={f.id} className="rounded-xl p-4 ring-1 ring-gray-900/10 dark:ring-white/10">
                <p className="font-semibold text-gray-900 dark:text-white">{f.name}</p>
                <ul className="mt-2 grid gap-1">
                  {f.adults.map((a, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                      <span className="min-w-0 flex-1 truncate">{a.name}<span className="text-xs text-gray-500 dark:text-gray-400"> · {a.relation === 'parent' ? 'main contact' : a.relation}{a.personId ? '' : ' · pickup only'}</span></span>
                      {a.personId && f.adults.filter((x) => x.personId).length > 1 && <Button variant="link" onClick={() => { if (confirm(`Take ${a.name} out of this family?`)) act({ action: 'unlinkFamily', personId: a.personId }, 'Unlinked.'); }} aria-label={`Unlink ${a.name}`}>Unlink</Button>}
                    </li>
                  ))}
                </ul>
                {f.kids.length > 0 && <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Children: {f.kids.join(', ')}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
