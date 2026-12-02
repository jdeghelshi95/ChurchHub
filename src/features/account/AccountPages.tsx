import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorText } from '@/components/ui/Field';
import { ChurchIcon } from '@/components/ui/icons';
import { accountToken } from '@/lib/storage';
import { openChurch, signOutEverywhere } from '@/lib/session';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { PasswordSetting } from '@/features/auth/EmailSignIn';
import { Field, Input } from '@/components/ui/Field';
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
    try { await accountApi.requestJoin(joining.id, as); const e = await accountApi.enter(joining.id); openChurch(e); location.assign(e.dest); } catch (e) { setError((e as Error).message); setBusy(false); }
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
          <p className="text-xs text-gray-500">You’ll be added to {joining.name} right away. Volunteers then pick their teams under Serving.</p>
          <ErrorText>{error}</ErrorText>
        </div>
      </AuthLayout>
    );
  }

  const mine = view.churches.find((c) => c.status !== 'declined');
  const first = view.account.name.split(' ')[0];
  return (
    <AuthLayout title={first ? `Hi, ${first}` : 'Welcome'} subtitle={mine ? 'Your church on Church Hub.' : 'Find your church to get started. Ask a leader there to add your email if they’ve already got you on file.'}
      footer={<><Button variant="link" onClick={() => setPassword(!password)}>{password ? 'Hide' : 'Change password'}</Button><Button variant="link" onClick={signOut}>Sign out</Button></>}>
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
        ) : <FindYourChurch view={view} onView={setView} onPick={setJoining} />}
        <ErrorText>{error}</ErrorText>
      </div>
    </AuthLayout>
  );
}

/**
 * For someone not in a church yet: their address (optional) to show churches nearby, or skip straight to a
 * zip code search.
 */
function FindYourChurch({ view, onView, onPick }: { view: AccountView; onView: (v: AccountView) => void; onPick: (o: OrgCard) => void }) {
  const a = view.account;
  const [mode, setMode] = useState<'address' | 'near' | 'search'>(a.zip ? 'near' : 'address');
  const [f, setF] = useState({ address: a.address, city: a.city, state: a.state, zip: a.zip });
  const [near, setNear] = useState<{ orgs: OrgCard[]; near: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (mode === 'near' && !near) accountApi.nearby().then(setNear).catch((e) => setError((e as Error).message)); }, [mode, near]);

  if (mode === 'search') {
    return (
      <>
        <p className="text-sm font-medium">Find your church by zip code</p>
        <FindChurch zipFirst onPick={onPick} pickLabel="Join" />
        {a.zip && <Button variant="link" onClick={() => setMode('near')}>Back to churches near you</Button>}
      </>
    );
  }
  if (mode === 'near') {
    return (
      <div className="grid gap-3">
        <p className="text-sm font-medium">{near ? (near.near ? `Churches near ${near.near}` : 'Churches near you') : 'Looking for churches near you…'}</p>
        {near?.orgs.map((o) => (
          <div key={o.id} className="flex items-center gap-3 rounded-xl bg-gray-50 p-3 ring-1 ring-gray-900/5 dark:bg-white/5 dark:ring-white/10">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-100 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300"><ChurchIcon className="size-5" /></span>
            <div className="min-w-0 flex-1"><p className="font-semibold">{o.name}</p><p className="text-xs text-gray-500">{placeOf(o) || 'Location not listed'}</p></div>
            <Button size="sm" variant="primary" onClick={() => onPick(o)}>Join</Button>
          </div>
        ))}
        {near && !near.orgs.length && <p className="text-sm text-gray-500">No churches on Church Hub near there yet. Search by another zip code below.</p>}
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap gap-x-4">
          <Button variant="link" onClick={() => setMode('search')}>Search by zip code</Button>
          <Button variant="link" onClick={() => setMode('address')}>Change my address</Button>
        </div>
      </div>
    );
  }
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { onView(await accountApi.setProfile(f)); setNear(null); setMode('near'); } catch (er) { setError((er as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="grid gap-4" onSubmit={save}>
      <div>
        <p className="text-sm font-medium">Where do you live?</p>
        <p className="text-sm text-gray-500 dark:text-gray-400">Optional. We’ll show the churches on Church Hub near you.</p>
      </div>
      <Field label="Street address" htmlFor="fy-address"><Input id="fy-address" autoComplete="street-address" maxLength={100} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
      <Field label="City" htmlFor="fy-city"><Input id="fy-city" autoComplete="address-level2" maxLength={60} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="State" htmlFor="fy-state"><Input id="fy-state" autoComplete="address-level1" maxLength={20} placeholder="NJ" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></Field>
        <Field label="Zip code" htmlFor="fy-zip"><Input id="fy-zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} required value={f.zip} onChange={(e) => setF({ ...f, zip: e.target.value.replace(/\D/g, '') })} /></Field>
      </div>
      <ErrorText>{error}</ErrorText>
      <Button variant="primary" type="submit" disabled={busy}>Show churches near me</Button>
      <Button variant="ghost" onClick={() => setMode('search')}>Skip, search by zip code</Button>
    </form>
  );
}
