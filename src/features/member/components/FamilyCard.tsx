import { NameFields } from '@/components/ui/NameFields';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { t } from '@/lib/strings';
import type { MemberData } from '@/lib/types';
import { useMember } from '../MemberContext';
import { memberApi } from '../memberApi';

const RELATIONS = [['spouse', t.spouse], ['parent', t.parentRel], ['grandparent', t.grandparent], ['guardian', t.guardian], ['other', t.other]] as const;
const relLabel = (id: string) => RELATIONS.find((r) => r[0] === id)?.[1] || '';
const age = (birth: string) => { if (!birth) return ''; const b = new Date(`${birth}T12:00:00`), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--; return a < 1 ? '<1' : String(a); };

/** Family requests waiting for this person's answer. Shown on Home and on Profile. */
export function FamilyRequests() {
  const { data, token, patch } = useMember();
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const list = data?.family?.incoming || [];
  if (!token || !list.length) return null;
  const answer = async (id: string, accept: boolean) => {
    setBusy(id);
    try { patch(await memberApi.familyRespond(token, id, accept)); toast(accept ? 'You’re now in the same family.' : 'Declined.'); } catch (e) { toast((e as Error).message); } finally { setBusy(''); }
  };
  return (
    <ul className="grid gap-3">
      {list.map((r) => (
        <li key={r.id} role="status" className="flex flex-wrap items-center gap-3 rounded-2xl bg-accent-50 p-4 ring-1 ring-accent-500/40 dark:bg-accent-400/10">
          <p className="min-w-0 flex-1 text-sm text-gray-900 dark:text-white"><span className="font-semibold">{r.from}</span> {t.wantsFamily}.</p>
          <Button variant="primary" disabled={busy === r.id} onClick={() => answer(r.id, true)}>{t.accept}</Button>
          <Button disabled={busy === r.id} onClick={() => answer(r.id, false)}>{t.decline}</Button>
        </li>
      ))}
    </ul>
  );
}

/** My Family on the profile: the household's adults and children, requests sent, and the sheet for adding someone. */
export function FamilyCard() {
  const { data, token, patch } = useMember();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const f = data?.family;
  if (!data || !token || !f) return null;
  const empty = !f.kids.length && f.adults.filter((a) => !a.me).length === 0 && !f.outgoing.length;
  const cancel = async (id: string) => { try { patch(await memberApi.familyCancel(token, id)); toast('Request cancelled.'); } catch (e) { toast((e as Error).message); } };
  const row = 'flex items-center gap-3 py-2.5 text-sm';
  return (
    <Card title={t.myFamily} description={t.familyHint} aside={<Button variant="primary" onClick={() => setOpen(true)}>{t.addFamilyMember}</Button>}>
      <FamilyRequests />
      {empty ? <p className="text-sm text-gray-500 dark:text-gray-400">{t.noFamily}</p> : (
        <ul className="divide-y divide-gray-100 dark:divide-white/5">
          {f.adults.map((a) => (
            <li key={a.id} className={row}>
              <span className="min-w-0 flex-1 truncate font-medium text-gray-900 dark:text-white">{a.name}{a.me ? ` (${t.you})` : ''}</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">{a.me ? '' : relLabel(a.relation) || t.adult}</span>
            </li>
          ))}
          {f.kids.map((k) => (
            <li key={k.id} className={row}>
              <span className="min-w-0 flex-1 truncate font-medium text-gray-900 dark:text-white">{k.name}</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">{k.birth ? `${age(k.birth)}` : ''}</span>
            </li>
          ))}
          {f.outgoing.map((r) => (
            <li key={r.id} className={row}>
              <span className="min-w-0 flex-1 truncate text-gray-700 dark:text-gray-300">{r.to}<span className="block text-xs text-amber-600 dark:text-amber-400">{t.waiting}</span></span>
              <Button variant="link" onClick={() => cancel(r.id)} aria-label={`${t.cancel}: ${r.to}`}>{t.cancel}</Button>
            </li>
          ))}
        </ul>
      )}
      {f.kids.length > 0 && <p className="mt-3"><Link to="/parent" className="text-sm font-semibold text-accent-600 dark:text-accent-300">{t.manageKids} →</Link></p>}
      <AddSheet open={open} close={() => setOpen(false)} token={token} patch={patch} />
    </Card>
  );
}

function AddSheet({ open, close, token, patch }: { open: boolean; close: () => void; token: string; patch: (d: MemberData) => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<'child' | 'adult'>('child');
  const [kid, setKid] = useState({ name: '', birth: '', allergies: '' });
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ id: string; name: string }[] | null>(null);
  const [relation, setRelation] = useState('spouse');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  // Search as they type, once there are three letters.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 3) { setFound(null); return; }
    let live = true;
    const timer = setTimeout(() => memberApi.familySearch(token, term).then((r) => { if (live) setFound(r.people); }, () => { if (live) setFound([]); }), 250);
    return () => { live = false; clearTimeout(timer); };
  }, [q, token]);
  const run = async (p: Promise<MemberData>, done: string) => {
    setBusy(true);
    try { patch(await p); toast(done); setKid({ name: '', birth: '', allergies: '' }); setQ(''); setEmail(''); close(); } catch (e) { toast((e as Error).message); } finally { setBusy(false); }
  };
  const addChild = (e: FormEvent) => { e.preventDefault(); run(memberApi.familyAddChild(token, kid), `${kid.name} added.`); };
  const invite = (e: FormEvent) => { e.preventDefault(); run(memberApi.familyInvite(token, email, relation), 'Invitation sent.'); };
  return (
    <Dialog open={open} onClose={close} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-gray-900/60 transition-opacity duration-200 data-closed:opacity-0" />
      <div className="fixed inset-0 flex items-end justify-center sm:items-center sm:p-4">
        <DialogPanel transition className="pb-safe grid max-h-[90dvh] w-full gap-4 overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl transition duration-200 data-closed:translate-y-8 data-closed:opacity-0 sm:max-w-md sm:rounded-3xl dark:bg-gray-900">
          <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-white">{t.addFamilyMember}</DialogTitle>
          <Segmented label={t.addFamilyMember} value={kind} onChange={(v) => setKind(v as 'child' | 'adult')} options={[{ value: 'child', label: t.child }, { value: 'adult', label: t.adult }]} />
          {kind === 'child' ? (
            <form onSubmit={addChild} className="grid gap-4">
              <Field label={t.childName}><NameFields who="Child’s" idPrefix="fm-name" value={kid.name} onChange={(n) => setKid({ ...kid, ...n })} /></Field>
              <Field label={t.birthday} htmlFor="fm-birth"><Input id="fm-birth" type="date" max={new Date().toLocaleDateString('en-CA')} value={kid.birth} onChange={(e) => setKid({ ...kid, birth: e.target.value })} /></Field>
              <Field label={t.allergies} htmlFor="fm-allergy"><Input id="fm-allergy" maxLength={200} value={kid.allergies} onChange={(e) => setKid({ ...kid, allergies: e.target.value })} /></Field>
              <div className="flex gap-2"><Button type="submit" variant="primary" disabled={busy}>{t.addChild}</Button><Button onClick={close}>{t.cancel}</Button></div>
            </form>
          ) : (
            <div className="grid gap-4">
              <Field label={t.relation} htmlFor="fm-rel"><Select id="fm-rel" value={relation} onChange={(e) => setRelation(e.target.value)}>{RELATIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</Select></Field>
              <Field label={t.findAdult} htmlFor="fm-q" hint={t.findHint}><Input id="fm-q" type="search" autoComplete="off" maxLength={60} value={q} onChange={(e) => setQ(e.target.value)} /></Field>
              {found && (found.length === 0 ? <p className="text-sm text-gray-500 dark:text-gray-400">{t.noMatch}</p> : (
                <ul className="divide-y divide-gray-100 rounded-xl ring-1 ring-gray-900/10 dark:divide-white/5 dark:ring-white/10">
                  {found.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900 dark:text-white">{p.name}</span>
                      <Button disabled={busy} onClick={() => run(memberApi.familyRequest(token, p.id, relation), `Request sent to ${p.name}.`)} aria-label={`${t.ask} ${p.name}`}>{t.ask}</Button>
                    </li>
                  ))}
                </ul>
              ))}
              <form onSubmit={invite} className="grid gap-3 border-t border-gray-100 pt-4 dark:border-white/10">
                <Field label={t.orInvite} htmlFor="fm-email"><Input id="fm-email" type="email" required maxLength={120} placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
                <div className="flex gap-2"><Button type="submit" disabled={busy}>{t.sendInvite}</Button><Button onClick={close}>{t.cancel}</Button></div>
              </form>
            </div>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
