import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { CheckIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { accountToken, currentOrg, memberToken, storage } from '@/lib/storage';
import { post } from '@/lib/api';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { TIERS } from '../../../shared/tiers.js';
import { accountApi, type OrgCard } from './accountApi';

type Tier = { id: string; name: string; price: number; blurb: string };

/** Where to go after making a profile or signing in, when someone started from "Start your church". */
export const AFTER_PROFILE = 'afterProfile';

/**
 * A church signing up for Church Hub: choose a subscription, enter the church's details, and the person signing
 * up becomes its first admin. Billing is set up with Church Hub afterwards; until then the church is pending.
 */
export function StartChurchPage() {
  const [tier, setTier] = useState('');
  const [f, setF] = useState({ name: '', address: '', city: '', state: '', zip: '', email: '' });
  const [done, setDone] = useState<OrgCard | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signedIn = !!accountToken.get();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await post<{ org: OrgCard }>('/api/account', { action: 'registerOrg', token: accountToken.get(), tier, ...f }, { 'x-org': '' });
      setDone(r.org);
    } catch (er) { setError((er as Error).message); } finally { setBusy(false); }
  };
  const open = async () => {
    if (!done) return;
    const r = await accountApi.enter(done.id);
    currentOrg.set(r.org);
    memberToken.set(r.token);
    location.assign('/leader');
  };

  if (done) {
    return (
      <AuthLayout title={`${done.name} is on Church Hub`} subtitle="You’re its first admin.">
        <div className="grid gap-4 text-sm text-gray-600 dark:text-gray-300">
          <p>Your <b>{TIERS.find((t: Tier) => t.id === tier)?.name}</b> subscription is <b>pending</b>. Church Hub will email you at <b>{f.email}</b> to set up billing. Meanwhile you can set up your teams.</p>
          <p>Next: add your teams and volunteers, then share Church Hub with your church. People create a profile, search for {done.name} by zip code, city or state, and you approve them on the People page.</p>
          <Button variant="primary" onClick={open}>Open the {done.name} dashboard</Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <div className="mx-auto grid max-w-4xl gap-8 px-4 py-10 sm:px-6">
      <div className="text-center">
        <Link to="/" className="text-sm font-semibold text-accent-600">Church Hub</Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Bring your church to Church Hub</h1>
        <p className="mt-2 text-gray-500">Scheduling for every team, Kids Ministry check-in and more. Choose a plan to get started.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3" role="radiogroup" aria-label="Subscription">
        {TIERS.map((t: Tier) => (
          <button key={t.id} type="button" role="radio" aria-checked={tier === t.id} onClick={() => setTier(t.id)}
            className={cn('relative grid gap-2 rounded-2xl bg-white p-5 text-left shadow-sm ring-2 transition dark:bg-gray-900', tier === t.id ? 'ring-accent-600' : 'ring-gray-200 hover:ring-accent-300 dark:ring-white/10')}>
            {tier === t.id && <span className="absolute top-4 right-4 grid size-6 place-items-center rounded-full bg-accent-600 text-white"><CheckIcon className="size-4" /></span>}
            <span className="text-lg font-semibold">{t.name}</span>
            <span><b className="text-3xl tracking-tight">${t.price}</b><span className="text-sm text-gray-500"> / month</span></span>
            <span className="text-sm text-gray-500">{t.blurb}</span>
          </button>
        ))}
      </div>

      {!signedIn ? (
        <div className="mx-auto grid w-full max-w-md gap-3 rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-gray-900/5 dark:bg-gray-900 dark:ring-white/10">
          <p className="font-semibold">First, your Church Hub profile</p>
          <p className="text-sm text-gray-500">You’ll be your church’s first admin, so start with your own profile.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/join" onClick={() => storage.set(AFTER_PROFILE, '/start', sessionStorage)} className="rounded-xl bg-accent-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent-700">Create your profile</Link>
            <Link to="/signin" onClick={() => storage.set(AFTER_PROFILE, '/start', sessionStorage)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-accent-600 ring-1 ring-gray-300 hover:bg-gray-50 dark:ring-white/10 dark:hover:bg-white/5">I have one: sign in</Link>
          </div>
        </div>
      ) : (
        <form className="mx-auto grid w-full max-w-md gap-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-900/5 dark:bg-gray-900 dark:ring-white/10" onSubmit={submit}>
          <p className="font-semibold">Your church</p>
          <Field label="Church name" htmlFor="sc-name"><Input id="sc-name" maxLength={80} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Street address" htmlFor="sc-address"><Input id="sc-address" autoComplete="street-address" maxLength={100} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
          <Field label="City" htmlFor="sc-city"><Input id="sc-city" autoComplete="address-level2" maxLength={60} required value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="State" htmlFor="sc-state"><Input id="sc-state" autoComplete="address-level1" maxLength={20} placeholder="TX" required value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></Field>
            <Field label="Zip code" htmlFor="sc-zip"><Input id="sc-zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} required value={f.zip} onChange={(e) => setF({ ...f, zip: e.target.value.replace(/\D/g, '') })} /></Field>
          </div>
          <Field label="Billing email" htmlFor="sc-email" hint="Church Hub will contact you here to set up the subscription."><Input id="sc-email" type="email" autoComplete="email" maxLength={120} required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy || !tier}>{tier ? `Start with ${TIERS.find((t: Tier) => t.id === tier)?.name}` : 'Choose a plan above'}</Button>
          <p className="text-xs text-gray-500">No payment is taken now. By continuing you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link>.</p>
        </form>
      )}
    </div>
  );
}
