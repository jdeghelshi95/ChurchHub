import { NameFields } from '@/components/ui/NameFields';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Checkbox, Input } from '@/components/ui/Field';
import { CheckIcon, PrinterIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import { roomName } from '../../types';
import { useKids } from '../KidsContext';
import { printsOnThisDevice, usePrinter } from '../../printer/usbPrinter';

/** Find a family, check their children in, and print their labels. New families get a profile here too. */
export function DeskPage() {
  const { data, act, printWaiting, reprint } = useKids();
  const toast = useToast();
  usePrinter(); // Redraw when the printer connects, so the buttons say where labels go.
  const here = printsOnThisDevice();
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(() => data.families.find((f) => f.id === params.get('fam'))?.parent || '');
  const [picked, setPicked] = useState<string[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [nf, setNf] = useState({ parent: '', first: '', last: '', phone: '' });
  const { families, rooms, entries } = data;

  const famId = params.get('fam');
  const fam = families.find((f) => f.id === famId);
  const term = q.trim().toLowerCase();
  const digits = term.replace(/\D/g, '');
  const found = term ? families.filter((f) => f.parent.toLowerCase().includes(term) || (digits && f.phone.includes(digits)) || f.kids.some((k) => k.name.toLowerCase().includes(term))).slice(0, 8) : [];
  const inIds = new Set(entries.filter((e) => !e.outAt).map((e) => e.kidId));
  const ready = families.filter((f) => f.code && entries.some((e) => e.fid === f.id && !e.outAt));
  const choose = (id: string) => { setParams({ fam: id }); setPicked(null); };
  const selected = picked ?? (fam ? fam.kids.filter((k) => !inIds.has(k.id)).map((k) => k.id) : []);

  const checkIn = async () => {
    if (!fam) return;
    const kidIds = selected.filter((id) => !inIds.has(id));
    if (!kidIds.length) return toast('Pick at least one child.');
    if (await act({ action: 'scheckin', fid: fam.id, kidIds }, 'Checked in.')) { setPicked(null); await printWaiting(fam.id); }
  };
  const [made, setMade] = useState(false);
  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (await act({ action: 'famCreate', ...nf }, 'Profile created. Add the children.')) setMade(true);
  };
  // Once the new profile exists, open it with the add-a-child form ready.
  useEffect(() => { if (made && data.newFamily) go(`/kids/families/${data.newFamily}?add=1`); }, [made, data.newFamily, go]);

  return (
    <>
      <PageHeader title="Check-in desk" description="Parents can also check in on their own phone. Their labels appear below, or print on their own at the print station." />
      <Card title="Find a family">
        <Input aria-label="Search families" placeholder="Parent name, phone or child’s name" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="mt-3 grid gap-1.5">
          {found.map((f) => (
            <button key={f.id} type="button" aria-pressed={f.id === famId} onClick={() => choose(f.id)}
              className={cn('flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition', f.id === famId ? 'bg-accent-50 ring-2 ring-accent-500 dark:bg-accent-400/10' : 'bg-gray-50 hover:bg-gray-100 dark:bg-white/5 dark:hover:bg-white/10')}>
              <span><span className="block font-medium">{f.parent}</span><span className="text-xs text-gray-500">{f.kids.map((k) => k.name).join(', ') || 'No children added'}</span></span>
              <span className="text-xs text-gray-500">…{f.phone.slice(-4)}</span>
            </button>
          ))}
          {term && !found.length && <Empty>No family matches. Create a profile for them below.</Empty>}
        </div>
        {creating ? (
          <form className="mt-4 grid gap-2 border-t border-gray-100 pt-4 dark:border-white/5" onSubmit={create}>
            <h3 className="font-semibold">New family profile</h3>
            <NameFields who="Parent’s" className="contents" autoFocus value={nf.parent} onChange={(n) => setNf({ ...nf, parent: n.name, first: n.first, last: n.last })} />
            <Input aria-label="Mobile number" type="tel" placeholder="Mobile number" maxLength={20} required value={nf.phone} onChange={(e) => setNf({ ...nf, phone: e.target.value })} />
            <div className="flex gap-2"><Button variant="primary" type="submit">Create</Button><Button onClick={() => setCreating(false)}>Cancel</Button></div>
          </form>
        ) : <Button className="mt-4" onClick={() => setCreating(true)}>Create a profile for a new family</Button>}
      </Card>

      {fam && (
        <Card title={fam.parent}>
          <div className="grid gap-2">
            {fam.kids.map((k) => (
              <Checkbox key={k.id} className="rounded-xl bg-gray-50 px-3 py-2 dark:bg-white/5" disabled={inIds.has(k.id)} checked={inIds.has(k.id) || selected.includes(k.id)}
                onChange={(e) => setPicked(e.target.checked ? [...selected, k.id] : selected.filter((x) => x !== k.id))}
                label={<span><b>{k.name}</b><br /><span className="text-xs text-gray-500">Age {k.age} · {roomName(rooms, k.roomId)}{k.allergies ? ` · Allergy: ${k.allergies}` : ''}{inIds.has(k.id) ? ' · Checked in' : ''}</span></span>} />
            ))}
            {!fam.kids.length && <Empty>This family hasn’t added any children yet.</Empty>}
            {fam.kids.some((k) => !inIds.has(k.id)) && <Button variant="primary" className="mt-2" onClick={checkIn}><PrinterIcon className="size-4.5" />{here ? 'Check in and print labels' : 'Check in'}</Button>}
          </div>
        </Card>
      )}

      <Card title="Labels" description={`One label per child and one pickup pass per family, all with the same code. ${here ? 'They print on this device.' : 'This device has no printer, so they print at the print station.'}`}>
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {ready.map((f) => {
            const waiting = entries.some((e) => e.fid === f.id && !e.outAt && !e.printedAt);
            return (
              <li key={f.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1"><p className="font-medium">{f.parent}</p><p className="text-xs text-gray-500">Code {f.code} · {entries.filter((e) => e.fid === f.id && !e.outAt).map((e) => e.name).join(', ')}</p></div>
                {waiting ? <Badge tone="y" dot>Not printed</Badge> : <Badge tone="g" icon={<CheckIcon className="size-3" />}>Printed</Badge>}
                {(here || !waiting) && <Button size="sm" onClick={() => (waiting ? printWaiting(f.id) : reprint(f.id))}>{here ? 'Print labels' : 'Print again at the station'}</Button>}
              </li>
            );
          })}
        </ul>
        {!ready.length && <Empty>Nobody is checked in yet.</Empty>}
      </Card>
    </>
  );
}
