import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorText } from '@/components/ui/Field';
import { ChurchIcon } from '@/components/ui/icons';
import { accountToken } from '@/lib/storage';
import { openChurch, signOutEverywhere } from '@/lib/session';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { PasswordSetting } from '@/features/auth/EmailSignIn';
import { accountApi, placeOf, type AccountView, type MyChurch, type OrgCard } from './accountApi';
import { FindChurch } from './FindChurch';

const STATUS: Record<MyChurch['status'], { label: string; tone: 'g' | 'y' | 'r' | 'n' }> = {
  approved: { label: 'Member', tone: 'g' },
  pending: { label: 'Waiting for approval', tone: 'y' },
  declined: { label: 'Not approved', tone: 'r' },
  paused: { label: 'Unavailable', tone: 'n' },
};

/**
 * Your church on Church Hub, after signing in: open it, see a request still waiting, or find your church and ask
 * to join (as a volunteer or a parent). A leader approves the request, or adds your email to your record.
 */
export function MyChurchesPage() {
  const go = useNavigate();
  const [view, setView] = useState<AccountView | null>(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState<OrgCard | null>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState(false);

  const load = useCallback(async () => {
    try { setView(await accountApi.me()); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { if (accountToken.get()) load(); else go('/signin', { replace: true }); }, [load, go]);

  const open = async (o: OrgCard) => {
    setBusy(true);
    setError('');
    try { const e = await accountApi.enter(o.id); openChurch(e); location.assign(e.dest); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const ask = async (as: 'volunteer' | 'parent') => {
    if (!joining) return;
    setBusy(true);
    setError('');
    try { setView(await accountApi.requestJoin(joining.id, as)); setJoining(null); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const cancel = async (o: OrgCard) => { try { setView(await accountApi.cancelJoin(o.id)); } catch (e) { setError((e as Error).message); } };
  const signOut = () => { signOutEverywhere(); go('/'); };

  if (!view) return <AuthLayout title="Your church" subtitle={error || 'Loading…'}>{error ? <Button onClick={signOut}>Sign in again</Button> : <p className="text-sm text-gray-500">One moment.</p>}</AuthLayout>;

  if (joining) {
    return (
      <AuthLayout title={`Join ${joining.name}`} subtitle={placeOf(joining)} footer={<Button variant="link" onClick={() => setJoining(null)}>Choose a different church</Button>}>
        <div className="grid gap-3">
          <p className="text-sm font-medium">How are you part of this church?</p>
          {([['volunteer', 'I serve or volunteer', 'For team schedules, and staff and leaders.'], ['parent', 'I’m a parent', 'To check my children in to Kids Ministry.']] as const).map(([as, title, text]) => (
            <button key={as} type="button" disabled={busy} onClick={() => ask(as)} className="rounded-xl p-4 text-left ring-1 ring-gray-200 transition hover:bg-accent-50 hover:ring-accent-400 disabled:opacity-50 dark:ring-white/10 dark:hover:bg-white/5">
              <span className="block font-semibold">{title}</span><span className="text-sm text-gray-500">{text}</span>
            </button>
          ))}
          <p className="text-xs text-gray-500">A leader at {joining.name} will approve your request and connect it to your existing record if you have one.</p>
          <ErrorText>{error}</ErrorText>
        </div>
      </AuthLayout>
    );
  }

  const mine = view.churches.find((c) => c.status !== 'declined');
  const first = view.account.name.split(' ')[0];
  return (
    <AuthLayout title={first ? `Hi, ${first}` : 'Welcome'} subtitle={mine ? 'Your church on Church Hub.' : 'Find your church to get started. Ask a leader there to add your email if they’ve already got you on file.'}
      footer={<><Button variant="link" onClick={() => setPassword(!password)}>{password ? 'Hide password' : 'Make a password'}</Button><Button variant="link" onClick={signOut}>Sign out</Button></>}>
      <div className="grid gap-4">
        {password && <PasswordSetting />}
        <p className="text-xs text-gray-500">Signed in as {view.account.email}</p>
        {mine ? (
          <div className="grid gap-3 rounded-xl bg-gray-50 p-3 ring-1 ring-gray-900/5 dark:bg-white/5 dark:ring-white/10">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-100 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300"><ChurchIcon className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{mine.name}</p>
                <p className="text-xs text-gray-500">{mine.as === 'parent' ? 'Parent' : 'Volunteer'}{placeOf(mine) ? ` · ${placeOf(mine)}` : ''}</p>
              </div>
              <Badge tone={STATUS[mine.status].tone} dot>{STATUS[mine.status].label}</Badge>
            </div>
            {mine.status === 'approved' && <Button variant="primary" disabled={busy} onClick={() => open(mine)}>Open {mine.name}</Button>}
            {mine.status === 'pending' && <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => cancel(mine)}>Cancel request</Button>}
          </div>
        ) : (
          <>
            <p className="text-sm font-medium">Find your church</p>
            <FindChurch onPick={setJoining} pickLabel="Join" />
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    </AuthLayout>
  );
}
