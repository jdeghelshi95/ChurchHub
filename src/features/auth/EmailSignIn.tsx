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
 * The one way into Church Hub, for everyone: admins, staff, volunteers and parents. Enter your email, then the
 * 6-digit code Supabase emails you (or your password, if you made one). What you see next depends on your role
 * at your church.
 */
export function EmailSignIn({ message = '', next = '' }: { message?: string; next?: string }) {
  const [step, setStep] = useState<'email' | 'code' | 'password' | 'name'>('email');
  /** Whether they asked for a sign-in link or a code (Supabase sends one email; this is what we ask them to use). */
  const [mode, setMode] = useState<'link' | 'code'>('link');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [signed, setSigned] = useState<Signed | null>(null);
  const [error, setError] = useState(message);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (e: FormEvent | null, fn: () => Promise<void>) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try { await fn(); } catch (er) { setError((er as Error).message); setBusy(false); }
  };
  const done = async (r: Signed) => {
    if (!r.account.name) { accountToken.set(r.token); setSigned(r); setStep('name'); setBusy(false); return; }
    await goOn(r, next);
  };
  const send = (m: 'link' | 'code' = mode) => run(null, async () => {
    await accountApi.emailStart(email);
    setMode(m); setStep('code'); setCode('');
    setNote(m === 'link' ? `We emailed a sign-in link to ${email}. Open the email on this device and tap the link. It may take a minute to arrive.` : `We emailed a sign-in code to ${email}. It may take a minute to arrive.`);
    setBusy(false);
  });

  const back = <Button variant="link" onClick={() => { setStep('email'); setError(''); setNote(''); }}>Use a different email</Button>;

  // Back from the link in the email: Supabase puts a token (or why it failed) after the # in the address.
  const [linking] = useState(() => /access_token=|error_description=/.test(location.hash));
  useEffect(() => {
    if (!linking) return;
    const h = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, '', location.pathname + location.search);
    const token = h.get('access_token');
    if (!token) { setError((h.get('error_description') || 'That sign-in link didn’t work.').replace(/\+/g, ' ') + ' Send a new one.'); return; }
    run(null, async () => done(await accountApi.emailLink(token)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (linking && !error && step === 'email') return <AuthLayout title="Signing you in" subtitle="One moment."><p className="text-sm text-gray-500">Checking your sign-in link…</p></AuthLayout>;

  if (step === 'name') {
    return (
      <AuthLayout title="What’s your name?" subtitle="So your church knows who you are.">
        <form className="grid gap-4" onSubmit={(e) => run(e, async () => { await accountApi.setName(name); await goOn({ ...signed!, account: { ...signed!.account, name } }, next); })}>
          <Field label="Full name" htmlFor="si-name"><Input id="si-name" autoComplete="name" maxLength={60} required autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy}>Continue</Button>
        </form>
      </AuthLayout>
    );
  }

  if (step === 'code') {
    return (
      <AuthLayout title="Check your email" subtitle={note} footer={<>{back}<Button variant="link" disabled={busy} onClick={() => send()}>{mode === 'link' ? 'Send a new link' : 'Send a new code'}</Button></>}>
        {mode === 'link' ? (
          <div className="grid gap-4">
            <p className="rounded-xl bg-accent-50 p-4 text-sm text-accent-900 ring-1 ring-accent-600/20 dark:bg-accent-400/10 dark:text-accent-100">Tap <b>the sign-in link</b> in the email. It signs you in and opens your page.</p>
            <ErrorText>{error}</ErrorText>
            <Button variant="ghost" onClick={() => { setMode('code'); setError(''); }}>The email has a code instead</Button>
          </div>
        ) : (
        <form className="grid gap-4" onSubmit={(e) => run(e, async () => done(await accountApi.emailVerify(email, code)))}>
          <Field label="Code from the email" htmlFor="si-code">
            <Input id="si-code" inputMode="numeric" autoComplete="one-time-code" maxLength={10} required autoFocus placeholder="123456"
              className="text-center font-mono text-2xl tracking-[.4em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))} />
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy || code.length < 6}>Sign in</Button>
        </form>
        )}
      </AuthLayout>
    );
  }

  if (step === 'password') {
    return (
      <AuthLayout title="Sign in with your password" subtitle={email} footer={<>{back}<Button variant="link" disabled={busy} onClick={() => send('link')}>Email me a sign-in link instead</Button></>}>
        <form className="grid gap-4" onSubmit={(e) => run(e, async () => done(await accountApi.passwordLogin(email, password)))}>
          <Field label="Password" htmlFor="si-pass"><Input id="si-pass" type="password" autoComplete="current-password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy}>Sign in</Button>
        </form>
      </AuthLayout>
    );
  }

  const needEmail = () => { if (!email) { setError('Enter your email address first.'); return false; } return true; };
  return (
    <AuthLayout title="Sign in to Church Hub" subtitle="Admins, staff, volunteers and parents all sign in here."
      footer={<Link to="/start" className="text-xs font-medium text-gray-500 hover:underline">Church not on Church Hub? Bring it here</Link>}>
      <form className="grid gap-4" onSubmit={(e) => run(e, async () => done(await accountApi.passwordLogin(email, password)))}>
        <Field label="Email" htmlFor="si-email"><Input id="si-email" type="email" autoComplete="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value.trim())} /></Field>
        <Field label="Password" htmlFor="si-pass"><Input id="si-pass" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <ErrorText>{error}</ErrorText>
        <Button variant="primary" type="submit" disabled={busy}>Sign in</Button>
      </form>
      <div className="mt-6 grid gap-3 border-t border-gray-200 pt-6 dark:border-white/10">
        <p className="text-center text-sm text-gray-500 dark:text-gray-400">No password? We’ll email you a way in.</p>
        <div className="grid grid-cols-2 gap-3">
          <Button disabled={busy} onClick={() => needEmail() && send('link')}>Email me a link</Button>
          <Button disabled={busy} onClick={() => needEmail() && send('code')}>Email me a code</Button>
        </div>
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
    try { await accountApi.setPassword(f.next); setMsg('Saved. You can sign in with this password or with an emailed code.'); setF({ next: '', again: '' }); }
    catch (er) { setError((er as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="grid gap-3" onSubmit={save}>
      <p className="text-sm text-gray-500 dark:text-gray-400">Optional. Make a password to sign in without waiting for an email code. At least 8 characters with a letter and a number.</p>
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
