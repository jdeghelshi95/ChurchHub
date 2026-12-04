import { NameFields } from '@/components/ui/NameFields';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Field';
import { AlertIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { leaderCode, storage } from '@/lib/storage';
import { useMember } from '@/features/member/MemberContext';
import { useLeaderData } from '../LeaderContext';

const NEW = '__new';

/**
 * Shown while someone is signed in with the shared leader code. It sets up their own admin login in one step:
 * pick their name (or add it), choose a username and password, and the dashboard switches to that login.
 */
export function AdminSetup() {
  const { data, setupAdmin } = useLeaderData();
  const { replaceToken } = useMember();
  const toast = useToast();
  // After the reload that follows setup, say how to sign in from now on.
  useEffect(() => {
    const done = storage.get('adminSetupDone', sessionStorage);
    if (done) { storage.remove('adminSetupDone', sessionStorage); toast(`You’re set up. From now on, sign in with ${done} and your password.`); }
  }, [toast]);
  const [open, setOpen] = useState(false);
  const [later, setLater] = useState(() => storage.get('adminSetupLater', sessionStorage) === '1');
  const [f, setF] = useState({ personId: '', name: '', username: '', password: '', again: '' });
  const [busy, setBusy] = useState(false);
  if (!leaderCode.get() || later) return null;

  const people = [...data.people].sort((a, b) => a.name.localeCompare(b.name));
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (f.password !== f.again) return toast('The passwords don’t match.');
    setBusy(true);
    const r = await setupAdmin({ personId: f.personId === NEW ? '' : f.personId, name: f.name, username: f.username, password: f.password });
    if (!r) return setBusy(false);
    // Save the new login and reopen the dashboard fresh with it, rather than switching sign-ins mid-page.
    replaceToken(r.token);
    storage.set('adminSetupDone', r.username, sessionStorage);
    location.assign('/leader');
  };

  return (
    <section className="relative overflow-hidden rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-600/20 sm:p-5 dark:bg-amber-400/10 dark:ring-amber-400/20">
      <div className="flex flex-wrap items-start gap-3">
        <AlertIcon className="mt-0.5 size-5 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-amber-950 dark:text-amber-100">Set up your own admin login</h2>
          <p className="mt-1 text-sm text-amber-900 dark:text-amber-200">You’re signed in with the shared leader code. Give yourself a username and password, so you can sign in as yourself and the shared code can be retired.</p>
        </div>
        {!open && (
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={() => setOpen(true)}>Set it up</Button>
            <Button size="sm" variant="ghost" onClick={() => { storage.set('adminSetupLater', '1', sessionStorage); setLater(true); }}>Later</Button>
          </div>
        )}
      </div>
      {open && (
        <form className="mt-4 grid gap-4 rounded-xl bg-white p-4 shadow-sm dark:bg-gray-900" onSubmit={save}>
          <Field label="Who are you?" htmlFor="as-who">
            <Select id="as-who" required value={f.personId} onChange={(e) => setF({ ...f, personId: e.target.value })}>
              <option value="">Pick your name</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.access === 'admin' ? ' (admin)' : ''}</option>)}
              <option value={NEW}>I’m not on the list</option>
            </Select>
          </Field>
          {f.personId === NEW && <Field label="Your name"><NameFields who="Your" idPrefix="as-name" value={f.name} onChange={(n) => setF({ ...f, name: n.name })} /></Field>}
          <Field label="Username" htmlFor="as-user" hint="3 to 20 letters or numbers.">
            <Input id="as-user" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} required value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Password" htmlFor="as-pass" hint="At least 8 characters, with a letter and a number.">
              <Input id="as-pass" type="password" autoComplete="new-password" maxLength={64} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            </Field>
            <Field label="Password again" htmlFor="as-again"><Input id="as-again" type="password" autoComplete="new-password" maxLength={64} required value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></Field>
          </div>
          <div className="flex gap-2">
            <Button variant="primary" type="submit" disabled={busy}>Create my admin login</Button>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </form>
      )}
    </section>
  );
}
