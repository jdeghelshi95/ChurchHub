import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import type { Encounter } from '@/lib/types';
import { useMember } from '../MemberContext';
import { memberApi } from '../memberApi';

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
export const retreatDates = (e: Pick<Encounter, 'startsOn' | 'endsOn'>) => (e.startsOn === e.endsOn ? day(e.startsOn) : `${day(e.startsOn)} – ${day(e.endsOn)}`);

/** The growth path: Baptism, Encounter, Leadership Class, Serve, Lead a cell. Done steps are lit; the next one is ringed. */
export function GrowthPath() {
  const { data, token, patch } = useMember();
  const toast = useToast();
  const [open, setOpen] = useState<{ id: string; date: string } | null>(null);
  const steps = data?.profile?.growth;
  if (!steps || !token) return null;
  // Baptism, Encounter and Leadership Class can be marked by the person themselves.
  const own = (id: string) => ['baptism', 'encounter', 'leadership_class'].includes(id);
  const mark = async (id: string, done: boolean, date = '') => {
    try { patch(await memberApi.myStep(token, id, done, date)); setOpen(null); toast(done ? 'Marked as completed.' : 'Cleared.'); } catch (e) { toast((e as Error).message); }
  };
  const next = steps.findIndex((s) => s.status !== 'completed');
  return (
    <Card title="My growth path" description="Each step lights up as you complete it. Already done one? Mark it yourself.">
      <ol className="grid gap-0">
        {steps.map((s, i) => {
          const done = s.status === 'completed';
          return (
            <li key={s.id} className="relative flex gap-4 pb-6 last:pb-0">
              {i < steps.length - 1 && <span aria-hidden="true" className={cn('absolute top-9 left-[1.0625rem] h-[calc(100%-2.25rem)] w-0.5', done ? 'bg-accent-500' : 'bg-gray-200 dark:bg-white/10')} />}
              <span className={cn('relative grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold',
                done ? 'bg-accent-600 text-white shadow-md shadow-accent-500/40' : i === next ? 'bg-white text-accent-700 ring-2 ring-accent-500 dark:bg-gray-900 dark:text-accent-300' : 'bg-gray-100 text-gray-500 dark:bg-white/10 dark:text-gray-400')}>
                {done ? '✓' : i + 1}
              </span>
              <div className="min-w-0 pt-1.5">
                <p className={cn('text-sm font-semibold', done || i === next ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400')}>{s.label}</p>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {done ? `Completed${s.date ? ` · ${day(s.date)}` : ''}` : s.status === 'registered' ? 'Signed up' : i === next ? 'Your next step' : 'Not yet'}
                </p>
                {own(s.id) && (open?.id === s.id ? (
                  <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); mark(s.id, true, open.date); }}>
                    <Field label="When? (optional)" htmlFor={`gs-${s.id}`}><Input id={`gs-${s.id}`} className="w-44" type="date" max={new Date().toLocaleDateString('en-CA')} value={open.date} onChange={(e) => setOpen({ id: s.id, date: e.target.value })} /></Field>
                    <Button type="submit" variant="primary">Save</Button>
                    <Button onClick={() => setOpen(null)}>Cancel</Button>
                  </form>
                ) : done ? (
                  <button type="button" className="mt-1 text-xs font-semibold text-gray-500 underline dark:text-gray-400" onClick={() => mark(s.id, false)} aria-label={`Undo ${s.label}`}>Undo</button>
                ) : (
                  <button type="button" className="mt-1 text-sm font-semibold text-accent-600 dark:text-accent-300" onClick={() => setOpen({ id: s.id, date: '' })} aria-label={`I’ve already done ${s.label}`}>I’ve already done this</button>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/** Upcoming Encounter retreats, with a button to sign up or step back out. */
export function EncounterSignUp() {
  const { data, token, patch } = useMember();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const list = data?.profile?.encounters || [];
  if (!data || !token || !list.length) return null;
  const tap = async (e: Encounter) => {
    setBusy(e.id);
    try {
      patch(await memberApi.encounter(token, e.id, !e.mine));
      toast(e.mine ? 'You’re no longer signed up.' : `You’re signed up for ${e.name}.`);
    } catch (err) { toast((err as Error).message); } finally { setBusy(''); }
  };
  return (
    <Card title="Encounter retreats" description="Sign up for an upcoming retreat.">
      <ul className="grid gap-3">
        {list.map((e) => {
          const full = !!e.capacity && e.taken >= e.capacity && !e.mine;
          return (
            <li key={e.id} className={cn('flex flex-wrap items-center gap-3 rounded-xl p-4 ring-1', e.mine ? 'bg-accent-50 ring-accent-500 dark:bg-accent-400/10' : 'ring-gray-900/10 dark:ring-white/10')}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900 dark:text-white">{e.name}</p>
                <p className="text-sm text-gray-500 dark:text-gray-400">{retreatDates(e)}{e.location ? ` · ${e.location}` : ''}</p>
                {!!e.capacity && <p className="text-xs text-gray-500 dark:text-gray-400">{Math.max(0, e.capacity - e.taken)} of {e.capacity} places left</p>}
              </div>
              <Button variant={e.mine ? 'secondary' : 'primary'} disabled={busy === e.id || full} onClick={() => tap(e)}>{busy === e.id ? 'One moment…' : e.mine ? 'Cancel my place' : full ? 'Full' : 'Sign me up'}</Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Birthday and home address. */
export function MyDetails() {
  const { data, token, patch } = useMember();
  const toast = useToast();
  const p = data?.profile;
  const [f, setF] = useState({ birthdate: '', address: '', city: '', state: '', zip: '' });
  const [busy, setBusy] = useState(false);
  const key = p ? [p.birthdate, p.address, p.city, p.state, p.zip].join('|') : '';
  useEffect(() => { if (p) setF({ birthdate: p.birthdate, address: p.address, city: p.city, state: p.state, zip: p.zip }); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data || !token || !p) return null;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { patch(await memberApi.saveProfile(token, f)); toast('Details saved.'); } catch (err) { toast((err as Error).message); } finally { setBusy(false); }
  };
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Card title={data.me.name} description="Your details. Only church leaders can see these.">
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-6">
        <div className="sm:col-span-2"><Field label="Birthday" htmlFor="pf-birth"><Input id="pf-birth" type="date" value={f.birthdate} onChange={set('birthdate')} /></Field></div>
        <div className="sm:col-span-4"><Field label="Street address" htmlFor="pf-address"><Input id="pf-address" autoComplete="street-address" maxLength={120} value={f.address} onChange={set('address')} /></Field></div>
        <div className="sm:col-span-3"><Field label="City" htmlFor="pf-city"><Input id="pf-city" autoComplete="address-level2" maxLength={60} value={f.city} onChange={set('city')} /></Field></div>
        <div className="sm:col-span-1"><Field label="State" htmlFor="pf-state"><Input id="pf-state" autoComplete="address-level1" maxLength={20} value={f.state} onChange={set('state')} /></Field></div>
        <div className="sm:col-span-2"><Field label="ZIP" htmlFor="pf-zip"><Input id="pf-zip" autoComplete="postal-code" inputMode="numeric" maxLength={10} value={f.zip} onChange={set('zip')} /></Field></div>
        <div className="sm:col-span-6"><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save details'}</Button></div>
      </form>
    </Card>
  );
}
