import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { accountApi, type Signed } from '@/features/account/accountApi';
import { afterProfile } from '@/features/account/AccountPages';
import { accountToken, currentOrg } from '@/lib/storage';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { useMember } from '@/features/member/MemberContext';
import { memberApi } from '@/features/member/memberApi';
import { AuthLayout } from './AuthLayout';
import { SignInConsent } from '@/features/legal/SmsConsent';
import { CodeStep, needsCode, type Verify } from './CodeStep';
import type { MemberData } from '@/lib/types';

/**
 * The landing page. Volunteers and admins sign in with a username (or member number) and their password,
 * which is a PIN or a longer password. Someone without one yet leaves the password blank and creates it.
 */
export function MemberSignIn() {
  const { signedIn, message } = useMember();
  const [creating, setCreating] = useState(false);
  const [number, setNumber] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState(message);
  const [busy, setBusy] = useState(false);
  const [verify, setVerify] = useState<Verify | null>(null);
  const [profileVerify, setProfileVerify] = useState<Verify | null>(null);
  const go = useNavigate();
  const church = currentOrg.get();
  const toChurches = (r: Signed) => { accountToken.set(r.token); go(afterProfile()); };
  /** Signs in, or moves on to the texted code when the sign-in needs one. */
  const finish = (r: Awaited<ReturnType<typeof memberApi.signIn>>) => (needsCode(r) ? setVerify(r.verify) : signedIn(r as MemberData & { token: string }));

  const run = async (e: FormEvent, fn: () => Promise<void>) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await fn(); } catch (er) { setError((er as Error).message); } finally { setBusy(false); }
  };

  if (profileVerify) return <CodeStep verify={profileVerify} api={accountApi.code} onDone={toChurches} onCancel={() => { setProfileVerify(null); setPin(''); }} who="a leader at your church" />;
  if (verify) return <CodeStep verify={verify} api={memberApi.code} onDone={signedIn} onCancel={() => { setVerify(null); setCreating(false); setPin(''); }} who="your team leader" />;

  if (creating) {
    return (
      <AuthLayout title="Create your password" subtitle="Use a 4 to 6 digit PIN, or a password of at least 8 characters with a letter and a number. Admins should use a password." footer={<Button variant="link" onClick={() => { setCreating(false); setError(''); }}>Use a different username</Button>}>
        <form className="grid gap-5" onSubmit={(e) => run(e, async () => {
          const f = new FormData(e.currentTarget);
          if (f.get('p1') !== f.get('p2')) throw new Error('Those passwords don’t match. Try again.');
          finish(await memberApi.createPin(number, String(f.get('p1'))));
        })}>
          <Field label="New password" htmlFor="p1"><PinInput id="p1" name="p1" autoComplete="new-password" autoFocus /></Field>
          <Field label="Enter it again" htmlFor="p2"><PinInput id="p2" name="p2" autoComplete="new-password" /></Field>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy}>Save password</Button>
          <SignInConsent />
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout logo title="Sign in to your account" subtitle={<>New to Church Hub? <Link to="/join" className="font-semibold text-accent-600 hover:text-accent-500 dark:text-accent-400">Find your church</Link></>}
      footer={<>
        <Link to="/parent" className="w-full rounded-xl bg-white px-4 py-3 text-center text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-gray-300 hover:bg-gray-50 dark:bg-white/10 dark:text-white dark:ring-white/10">Parents: check in my kids</Link>
        <Link to="/leader" className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200">Leader sign-in</Link>
      </>}>
      <form className="grid gap-4" onSubmit={(e) => run(e, async () => {
        const n = number.trim();
        setNumber(n);
        // A mobile number signs in to a Church Hub profile; a username or member number signs in at one church.
        const digits = n.replace(/\D/g, '');
        if (digits.length === 10 || (digits.length === 11 && digits.startsWith('1'))) {
          if (!pin) throw new Error('Enter your password to sign in.');
          const r = await accountApi.login(digits, pin);
          return needsCode(r) ? setProfileVerify(r.verify) : toChurches(r);
        }
        const r = await memberApi.start(n);
        if (!r.hasPin) return setCreating(true);
        if (!pin) throw new Error('Enter your password to sign in.');
        finish(await memberApi.signIn(n, pin));
      })}>
        <Field label="Mobile number, username or member number" htmlFor="num">
          <Input id="num" value={number} onChange={(e) => setNumber(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} required autoFocus />
        </Field>
        <Field label="Password" htmlFor="pin" hint="Your PIN or password. First time here? Enter your username or member number, leave the password blank, and you’ll create one.">
          <Input id="pin" type="password" maxLength={64} autoComplete="current-password" value={pin} onChange={(e) => setPin(e.target.value)} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button variant="primary" type="submit" disabled={busy}>Sign in</Button>
        <SignInConsent />
        <div className="grid gap-1 border-t border-gray-100 pt-4 text-center text-sm dark:border-white/5">
          <Link to="/join" className="font-semibold text-accent-600 hover:underline">New here? Create your profile</Link>
          <Link to="/start" className="text-xs font-medium text-gray-500 hover:text-gray-800 hover:underline dark:hover:text-gray-200">Bring your church to Church Hub</Link>
          <p className="text-xs text-gray-500">
            {church ? <>Signing in at <b>{church.name}</b> with a username or member number · </> : <>Using a username or member number at another church? </>}
            <Link to="/find-church" className="font-medium text-accent-600 hover:underline">{church ? 'Change' : 'Choose it'}</Link>
          </p>
        </div>
      </form>
    </AuthLayout>
  );
}

function PinInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <Input type="password" maxLength={64} required className="text-lg" {...props} />;
}
