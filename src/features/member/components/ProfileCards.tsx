import { useState } from 'react';
import { GroupTag } from '@/components/RoleTag';
import { GuideCard } from '@/components/GuideCard';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Input } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { SHIRT_SIZES } from '@/lib/roles';
import { cn } from '@/lib/cn';
import { useMember } from '../MemberContext';
import { memberApi } from '../memberApi';

/** Lets the volunteer pick a team shirt size, while shirts are switched on. */
export function ShirtPicker() {
  const { data, token, patch, reload } = useMember();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!data?.shirtOpen || !token) return null;
  const pick = async (size: string) => {
    if (size === data.shirt) return;
    setBusy(true);
    try {
      const r = await memberApi.setShirt(token, size);
      patch({ shirt: r.shirt });
      toast(`Size ${r.shirt} saved.`);
    } catch (e) {
      toast((e as Error).message);
      reload();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Team shirt size" description={data.shirt ? `You picked ${data.shirt}. Tap another size to change it.` : 'Pick one size.'}>
      <div className="grid grid-cols-4 gap-2">
        {SHIRT_SIZES.map((s) => (
          <button key={s} type="button" disabled={busy} aria-pressed={s === data.shirt} onClick={() => pick(s)}
            className={cn('min-h-11 rounded-xl text-sm font-semibold ring-1 transition active:scale-95', s === data.shirt ? 'bg-accent-600 text-white ring-accent-600' : 'bg-white text-gray-800 ring-gray-300 hover:bg-gray-50 dark:bg-white/5 dark:text-gray-200 dark:ring-white/10')}>
            {s}
          </button>
        ))}
      </div>
    </Card>
  );
}

/** Lets the volunteer choose a username to sign in with instead of their number. */
export function UsernameCard({ id }: { id: string }) {
  const { data, token, patch } = useMember();
  const toast = useToast();
  const [value, setValue] = useState(data?.username || '');
  const [busy, setBusy] = useState(false);
  if (!data || !token) return null;
  const save = async () => {
    setBusy(true);
    try {
      const r = await memberApi.setUsername(token, value);
      patch({ username: r.username });
      toast('Username saved.');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card id={id} title={data.username ? 'Your username' : 'Choose a username'} description="Sign in with this and your PIN from now on. Your PIN stays the same, and your member number still works.">
      <div className="flex gap-2">
        <Input id={id + '-input'} aria-label="Username" value={value} onChange={(e) => setValue(e.target.value)} maxLength={20} autoCapitalize="none" spellCheck={false} placeholder="3 to 20 letters or numbers" />
        <Button variant="primary" disabled={busy} onClick={save}>Save</Button>
      </div>
    </Card>
  );
}

/** How-to guides for each role the volunteer has. */
export function MyGuides() {
  const { data } = useMember();
  if (!data) return null;
  if (!data.myGroups.length) return <Card><Empty>Guides appear here once you have a role.</Empty></Card>;
  return (
    <>
      {data.myGroups.map((g) => (
        <Card key={g} title={<GroupTag group={g} className="text-sm" />}>
          <div className="grid gap-4">
            {(data.guides[g] || []).map((x) => <GuideCard key={x.id} guide={x} />)}
            {!data.guides[g]?.length && <Empty>No guide for this role yet.</Empty>}
          </div>
        </Card>
      ))}
    </>
  );
}

/** Changes the volunteer's password (or PIN). It asks for the current one first. */
export function PasswordCard() {
  const { token, replaceToken } = useMember();
  const toast = useToast();
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [busy, setBusy] = useState(false);
  if (!token) return null;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.next !== f.again) return toast('The new passwords don’t match.');
    setBusy(true);
    try {
      const r = await memberApi.changePassword(token, f.current, f.next);
      replaceToken(r.token);
      setF({ current: '', next: '', again: '' });
      toast('Password changed. Other devices will ask you to sign in again.');
    } catch (er) {
      toast((er as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Change password" description="Use a 4 to 6 digit PIN, or a password of at least 8 characters with a letter and a number. Admins should use a password.">
      <form className="grid gap-3" onSubmit={save}>
        <Input type="password" aria-label="Current password" placeholder="Current password or PIN" autoComplete="current-password" maxLength={64} required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input type="password" aria-label="New password" placeholder="New password" autoComplete="new-password" maxLength={64} required value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
          <Input type="password" aria-label="New password again" placeholder="New password again" autoComplete="new-password" maxLength={64} required value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} />
        </div>
        <Button variant="primary" type="submit" disabled={busy} className="justify-self-start">Change password</Button>
      </form>
    </Card>
  );
}
