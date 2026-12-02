import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { accountToken, storage } from '@/lib/storage';
import { openChurch } from '@/lib/session';
import { accountApi, type Signed } from '@/features/account/accountApi';
import { AuthLayout } from './AuthLayout';

/** After signing in: the church page that fits the person (their own choice of where to go, if they had one). */
async function goOn(r: Signed, back = '') {
  accountToken.set(r.token);
  const next = back || storage.get('afterProfile', sessionStorage);
  storage.remove('afterProfile', sessionStorage);
  if (next === '/start') return location.assign('/start');
  const church = r.churches.find((c) => c.status === 'approved');
  if (!church) return location.assign('/churches');
  const e = await accountApi.enter(church.id);
  openChurch(e);
  location.assign(next && next.startsWith('/') ? next : e.dest);
}

/**
 * The one way into ChurchOps, for everyone: admins, staff, volunteers and parents.
 * - First time: email me a code, type it, then make a password (and give your name).
 * - Every time after: sign in with your password, or have a sign-in link emailed.
 * - Forgot your password: a code is emailed; type it, then choose a new password.
 * Where you go next depends on your role at your church.
 */
export function EmailSignIn({ message = '', next = '' }: { message?: string; next?: string }) {
  type Step = 'signin' | 'first' | 'forgot' | 'code' | 'link' | 'finish';
  const [step, setStep] = useState<Step>('signin');
  /** Why a code was sent: signing in for the first time, or resetting a forgotten password. */
  const [purpose, setPurpose] = useState<'first' | 'reset'>('first');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [f, setF] = useState({ first: '', last: '', phone: '', next: '', again: '' });
  const [signed, setSigned] = useState<Signed | null>(null);
  const [error, setError] = useState(message);
  const [busy, setBusy] = useState(false);

  const go = (s: Step) => { setStep(s); setError(''); };
  const run = async (e: FormEvent | null, fn: () => Promise<void>) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try { await fn(); } catch (er) { setError((er as Error).message); setBusy(false); }
  };
  /** Signed in. Anyone missing a password, name or mobile number (or resetting their password) finishes setting up first. */
  const done = async (r: Signed, reset = false) => {
    accountToken.set(r.token);
    if (reset || !r.account.hasPassword || !r.account.firstName || !r.account.lastName || !r.account.phone) { setSigned(r); setF({ first: r.account.firstName, last: r.account.lastName, phone: r.account.phone, next: '', again: '' }); setStep('finish'); setBusy(false); return; }
    await goOn(r, next);
  };
  const sendCode = (why: 'first' | 'reset') => run(null, async () => { await accountApi.emailStart(email); setPurpose(why); setCode(''); setStep('code'); setBusy(false); });
  const sendLink = () => run(null, async () => { await accountApi.emailStart(email); setStep('link'); setBusy(false); });
  const back = <Button variant="link" onClick={() => go('signin')}>Back to sign in</Button>;
  const emailField = (autoFocus = false) => (
    <Field label="Email" htmlFor="si-email"><Input id="si-email" type="email" autoComplete="email" required autoFocus={autoFocus} value={email} onChange={(e) => setEmail(e.target.value.trim())} /></Field>
  );

  // Back from the link in the email: Supabase puts a token (or why it failed) after the # in the address.
  const [linking] = useState(() => /access_token=|error_description=/.test(location.hash));
  useEffect(() => {
    if (!linking) return;
    const h = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, '', location.pathname + location.search);
    const token = h.get('access_token');
    if (!token) { setError((h.get('error_description') || 'That sign-in link didn’t work.').replace(/\+/g, ' ') + '. Send a new one.'); return; }
    run(null, async () => done(await accountApi.emailLink(token)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (linking && !error && step === 'signin') return <AuthLayout title="Signing you in" subtitle="One moment."><p className="text-sm text-gray-500">Checking your sign-in link…</p></AuthLayout>;

  // Finishing setup: a password (required), and a name if ChurchOps doesn't have one.
  if (step === 'finish' && signed) {
    const reset = purpose === 'reset' && signed.account.hasPassword;
    const needName = !signed.account.firstName || !signed.account.lastName;
    const needPhone = !signed.account.phone;
    const needPassword = reset || !signed.account.hasPassword;
    const finish = (e: FormEvent) => run(e, async () => {
      if (needPassword && f.next !== f.again) throw new Error('Those passwords don’t match.');
      let r = signed;
      if (needName || needPhone) r = { ...signed, ...(await accountApi.setProfile({ firstName: f.first.trim(), lastName: f.last.trim(), phone: f.phone })) };
      if (needPassword) await accountApi.setPassword(f.next);
      await goOn({ ...r, token: signed.token, account: { ...r.account, hasPassword: true } }, next);
    });
    return (
      <AuthLayout title={reset ? 'Choose a new password' : 'Your details'} subtitle={reset ? signed.account.email : 'So your church can reach you. You’ll also make a password for signing in quickly next time.'}>
        <form className="grid gap-4" onSubmit={finish}>
          {needName && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="First name" htmlFor="si-first"><Input id="si-first" autoComplete="given-name" maxLength={40} required autoFocus value={f.first} onChange={(e) => setF({ ...f, first: e.target.value })} /></Field>
              <Field label="Last name" htmlFor="si-last"><Input id="si-last" autoComplete="family-name" maxLength={40} required value={f.last} onChange={(e) => setF({ ...f, last: e.target.value })} /></Field>
            </div>
          )}
          {needPhone && <Field label="Mobile number" htmlFor="si-phone"><Input id="si-phone" type="tel" inputMode="tel" autoComplete="tel-national" required placeholder="(555) 555-5555" autoFocus={!needName} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>}
          {needPassword && <>
            <Field label="New password" htmlFor="si-new" hint="At least 8 characters, with a letter and a number.">
              <Input id="si-new" type="password" autoComplete="new-password" required maxLength={72} autoFocus={!needName && !needPhone} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
            </Field>
            <Field label="Password again" htmlFor="si-again"><Input id="si-again" type="password" autoComplete="new-password" required maxLength={72} value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></Field>
          </>}
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy}>{reset ? 'Save and sign in' : 'Save and continue'}</Button>
        </form>
      </AuthLayout>
    );
  }

  // Typing the emailed code (first time, or to reset a password).
  if (step === 'code') {
    return (
      <AuthLayout title="Check your email" subtitle={`We emailed a code to ${email}. It may take a minute to arrive.`}
        footer={<>{back}<Button variant="link" disabled={busy} onClick={() => sendCode(purpose)}>Send a new code</Button></>}>
        <form className="grid gap-4" onSubmit={(e) => run(e, async () => done(await accountApi.emailVerify(email, code), purpose === 'reset'))}>
          <Field label="Code from the email" htmlFor="si-code">
            <Input id="si-code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} required autoFocus placeholder="123456"
              className="text-center font-mono text-2xl tracking-[.4em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))} />
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy || code.length < 6}>Continue</Button>
        </form>
      </AuthLayout>
    );
  }

  // A sign-in link was emailed.
  if (step === 'link') {
    return (
      <AuthLayout title="Check your email" subtitle={`We emailed a sign-in link to ${email}. It may take a minute to arrive.`}
        footer={<>{back}<Button variant="link" disabled={busy} onClick={sendLink}>Send a new link</Button></>}>
        <div className="grid gap-4">
          <p className="rounded-xl bg-accent-50 p-4 text-sm text-accent-900 ring-1 ring-accent-600/20 dark:bg-accent-400/10 dark:text-accent-100">Open the email on this device and tap <b>Sign in to ChurchOps</b>. It signs you in and opens your page.</p>
          <ErrorText>{error}</ErrorText>
          <Button variant="ghost" onClick={() => { setPurpose('first'); setCode(''); go('code'); }}>Type the code from the email instead</Button>
        </div>
      </AuthLayout>
    );
  }

  // First time, or forgot the password: an emailed code.
  if (step === 'first' || step === 'forgot') {
    const first = step === 'first';
    return (
      <AuthLayout title={first ? 'First time signing in' : 'Reset your password'}
        subtitle={first ? 'We’ll email you a code to confirm it’s you. Then you’ll make your password.' : 'We’ll email you a code. Type it in, then choose a new password.'} footer={back}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); sendCode(first ? 'first' : 'reset'); }}>
          {emailField(true)}
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy}>Email me a code</Button>
        </form>
      </AuthLayout>
    );
  }

  // Signing in: a password, or a link by email.
  const needEmail = () => { if (!email) { setError('Enter your email address first.'); return false; } return true; };
  return (
    <AuthLayout title="Sign in to ChurchOps" subtitle="Admins, staff, volunteers and parents all sign in here."
      footer={<Link to="/start" className="text-xs font-medium text-gray-500 hover:underline">Church not on ChurchOps? Bring it here</Link>}>
      <form className="grid gap-4" onSubmit={(e) => run(e, async () => done(await accountApi.passwordLogin(email, password)))}>
        {emailField(true)}
        <Field label="Password" htmlFor="si-pass"><Input id="si-pass" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <div className="-mt-2 text-right"><Button variant="link" className="text-sm" onClick={() => go('forgot')}>Forgot password?</Button></div>
        <ErrorText>{error}</ErrorText>
        <Button variant="primary" type="submit" disabled={busy}>Sign in</Button>
      </form>
      <div className="mt-6 grid gap-3 border-t border-gray-200 pt-6 dark:border-white/10">
        <Button disabled={busy} onClick={() => needEmail() && sendLink()}>Email me a sign-in link</Button>
        <p className="text-center text-sm text-gray-500 dark:text-gray-400">First time here? <Button variant="link" className="text-sm" onClick={() => go('first')}>Get a code to set up your account</Button></p>
      </div>
    </AuthLayout>
  );
}

/** Sets or changes the password someone can sign in with instead of an emailed code. */
export function PasswordSetting() {
  const [f, setF] = useState({ next: '', again: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!accountToken.get()) return null;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setMsg('');
    if (f.next !== f.again) return setError('Those passwords don’t match.');
    setBusy(true);
    try { await accountApi.setPassword(f.next); setMsg('Saved. Use this password next time you sign in.'); setF({ next: '', again: '' }); }
    catch (er) { setError((er as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="grid gap-3" onSubmit={save}>
      <p className="text-sm text-gray-500 dark:text-gray-400">Change the password you sign in with. At least 8 characters with a letter and a number.</p>
      <Field label="New password" htmlFor="pw-new"><Input id="pw-new" type="password" autoComplete="new-password" required maxLength={72} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
      <Field label="Password again" htmlFor="pw-again"><Input id="pw-again" type="password" autoComplete="new-password" required maxLength={72} value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></Field>
      <ErrorText>{error}</ErrorText>
      {msg && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{msg}</p>}
      <Button variant="primary" type="submit" disabled={busy} className="justify-self-start">Save password</Button>
    </form>
  );
}

/** Sends someone who needs to sign in to the one sign-in page, and brings them back here afterwards. */
export function GoSignIn({ message = '' }: { message?: string }) {
  if (message) storage.set('signInMessage', message, sessionStorage);
  return <Navigate to={`/signin?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
}
