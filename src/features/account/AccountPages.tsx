import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { ChurchIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { accountToken, currentOrg, leaderCode, memberToken, storage } from '@/lib/storage';
import { parentToken } from '@/lib/session';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { CodeStep, needsCode, type Verify } from '@/features/auth/CodeStep';
import { SmsOptIn } from '@/features/legal/SmsConsent';
import { accountApi, placeOf, type AccountView, type MyChurch, type OrgCard, type Signed } from './accountApi';
import { FindChurch } from './FindChurch';

/**
 * Signing up: first find your church by zip code, say how you're part of it, then make your profile.
 * The request to join goes to that church's leaders as soon as the profile is made.
 */
export function CreateProfilePage() {
  const go = useNavigate();
  const [church, setChurch] = useState<OrgCard | null>(null);
  const [as, setAs] = useState<'volunteer' | 'parent' | null>(null);
  const [f, setF] = useState({ name: '', phone: '', password: '', again: '' });
  const [agreed, setAgreed] = useState(false);
  const [verify, setVerify] = useState<Verify | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signInLink = <Link to="/signin" className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400">Already have a profile? Sign in</Link>;

  // With the profile made: ask to join the chosen church, then show where the request stands.
  const done = async (r: Signed) => {
    accountToken.set(r.token);
    if (church && as) { try { await accountApi.requestJoin(church.id, as); } catch { /* shown on the next page */ } }
    go(church ? '/churches' : afterProfile());
  };

  if (verify) return <CodeStep verify={verify} api={accountApi.code} onDone={done} onCancel={() => setVerify(null)} who="a leader at your church" />;

  // Step 1: find the church by zip code.
  if (!church && storage.get('afterProfile', sessionStorage) !== '/start') {
    return (
      <AuthLayout title="Find your church" subtitle="Enter your church’s zip code to get started." footer={<>{signInLink}<Link to="/start" className="text-xs font-medium text-gray-500 hover:underline">Church not on Church Hub? Bring it here</Link></>}>
        <FindChurch zipFirst onPick={setChurch} />
      </AuthLayout>
    );
  }

  // Step 2: how they're part of it.
  if (church && !as) {
    return (
      <AuthLayout title={church.name} subtitle={placeOf(church) || 'How are you part of this church?'} footer={<Button variant="link" onClick={() => setChurch(null)}>Choose a different church</Button>}>
        <div className="grid gap-3">
          <p className="text-sm font-medium">How are you part of {church.name}?</p>
          {([['volunteer', 'I serve or volunteer', 'Team schedules, for volunteers, staff and leaders.'], ['parent', 'I’m a parent', 'To check my children in to Kids Ministry.']] as const).map(([k, title, text]) => (
            <button key={k} type="button" onClick={() => setAs(k)} className="rounded-xl p-4 text-left ring-1 ring-gray-200 transition hover:bg-accent-50 hover:ring-accent-400 dark:ring-white/10 dark:hover:bg-white/5">
              <span className="block font-semibold">{title}</span><span className="text-sm text-gray-500">{text}</span>
            </button>
          ))}
        </div>
      </AuthLayout>
    );
  }

  // Step 3: the profile itself.
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.password !== f.again) return setError('Those passwords don’t match.');
    setBusy(true);
    setError('');
    try {
      const r = await accountApi.signup(f.name, f.phone, f.password);
      if (needsCode(r)) setVerify(r.verify); else await done(r);
    } catch (er) { setError((er as Error).message); } finally { setBusy(false); }
  };

  return (
    <AuthLayout title="Create your profile" subtitle={church ? <>Joining <b>{church.name}</b> as {as === 'parent' ? 'a parent' : 'a volunteer'}. A leader there will approve you.</> : 'One profile for Church Hub.'}
      footer={<>{church && <Button variant="link" onClick={() => setAs(null)}>Back</Button>}{signInLink}</>}>
      <form className="grid gap-4" onSubmit={submit}>
        <Field label="Full name" htmlFor="cp-name"><Input id="cp-name" autoComplete="name" maxLength={60} required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Mobile number" htmlFor="cp-phone" hint="You’ll sign in with this number."><Input id="cp-phone" type="tel" inputMode="tel" autoComplete="tel-national" required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Password" htmlFor="cp-pass" hint="At least 8 characters with a letter and a number, or a 4 to 6 digit PIN."><Input id="cp-pass" type="password" autoComplete="new-password" maxLength={64} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <Field label="Password again" htmlFor="cp-again"><Input id="cp-again" type="password" autoComplete="new-password" maxLength={64} required value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></Field>
        <SmsOptIn checked={agreed} onChange={setAgreed} />
        <ErrorText>{error}</ErrorText>
        <Button variant="primary" type="submit" disabled={busy || !agreed}>{church ? `Create profile and ask to join` : 'Create profile'}</Button>
      </form>
    </AuthLayout>
  );
}

const STATUS: Record<MyChurch['status'], { label: string; tone: 'g' | 'y' | 'r' | 'n' }> = {
  approved: { label: 'Member', tone: 'g' },
  pending: { label: 'Waiting for approval', tone: 'y' },
  declined: { label: 'Not approved', tone: 'r' },
  paused: { label: 'Unavailable', tone: 'n' },
};

/**
 * A signed-in profile's churches: open one that approved you, see requests still waiting, and find a church to join.
 * Opening a church signs this device in there, as the volunteer or the parent the leaders linked you to.
 */
export function MyChurchesPage() {
  const go = useNavigate();
  const [view, setView] = useState<AccountView | null>(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState<OrgCard | null>(null);
  const [finding, setFinding] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setView(await accountApi.me()); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { if (accountToken.get()) load(); else go('/', { replace: true }); }, [load, go]);

  const open = async (o: OrgCard) => {
    setBusy(true);
    setError('');
    try {
      const r = await accountApi.enter(o.id);
      leaderCode.clear();
      currentOrg.set(r.org);
      if (r.kind === 'parent') { parentToken.set(r.token); location.assign('/parent'); } else { memberToken.set(r.token); location.assign('/'); }
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const ask = async (as: 'volunteer' | 'parent') => {
    if (!joining) return;
    setBusy(true);
    setError('');
    try { setView(await accountApi.requestJoin(joining.id, as)); setJoining(null); setFinding(false); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const cancel = async (o: OrgCard) => { try { setView(await accountApi.cancelJoin(o.id)); } catch (e) { setError((e as Error).message); } };
  const signOut = () => { accountToken.clear(); go('/'); };

  if (!view) return <AuthLayout title="Your churches" subtitle={error || 'Loading…'}>{error ? <Button onClick={signOut}>Sign in again</Button> : <p className="text-sm text-gray-500">One moment.</p>}</AuthLayout>;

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

  const churches = view.churches;
  return (
    <AuthLayout title={`Hi, ${view.account.name.split(' ')[0]}`} subtitle={churches.length ? 'Your churches on Church Hub.' : 'Find your church to get started.'}
      footer={<Button variant="link" onClick={signOut}>Sign out</Button>}>
      <div className="grid gap-4">
        {churches.map((o) => (
          <div key={o.id} className="grid gap-3 rounded-xl bg-gray-50 p-3 ring-1 ring-gray-900/5 dark:bg-white/5 dark:ring-white/10">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-100 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300"><ChurchIcon className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{o.name}</p>
                <p className="text-xs text-gray-500">{o.as === 'parent' ? 'Parent' : 'Volunteer'}{placeOf(o) ? ` · ${placeOf(o)}` : ''}</p>
              </div>
              <Badge tone={STATUS[o.status].tone} dot>{STATUS[o.status].label}</Badge>
            </div>
            {o.status === 'approved' && <Button variant="primary" disabled={busy} onClick={() => open(o)}>Open {o.name}</Button>}
            {o.status === 'pending' && <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => cancel(o)}>Cancel request</Button>}
          </div>
        ))}
        <ErrorText>{error}</ErrorText>
        <div className={cn(churches.length > 0 && 'border-t border-gray-100 pt-4 dark:border-white/5')}>
          {finding || !churches.length ? (
            <>
              <p className="mb-3 text-sm font-medium">Find your church</p>
              <FindChurch onPick={setJoining} pickLabel="Join" exclude={churches.filter((c) => c.status !== 'declined').map((c) => c.id)} />
            </>
          ) : <Button className="w-full" onClick={() => setFinding(true)}>Join another church</Button>}
        </div>
      </div>
    </AuthLayout>
  );
}

/** For signing in with a member number or username at a church other than the first: pick the church first. */
export function ChooseChurchPage() {
  const go = useNavigate();
  return (
    <AuthLayout title="Find your church" subtitle="Choose the church you’re signing in to. This device remembers it."
      footer={<Link to="/signin" className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400">Back to sign in</Link>}>
      <FindChurch onPick={(o) => { currentOrg.set(o); memberToken.clear(); go('/signin'); }} />
    </AuthLayout>
  );
}

/** Where to go once signed in to a profile: back to "Start your church" if that's where they came from, else their churches. */
export function afterProfile() {
  const next = storage.get('afterProfile', sessionStorage);
  storage.remove('afterProfile', sessionStorage);
  return next === '/start' ? '/start' : '/churches';
}
