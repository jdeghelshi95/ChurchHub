import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { Segmented } from '@/components/ui/Segmented';
import { useMember } from '@/features/member/MemberContext';
import { memberApi } from '@/features/member/memberApi';
import { useLeader } from '@/features/leader/LeaderContext';
import { AuthLayout } from './AuthLayout';
import { SignInConsent } from '@/features/legal/SmsConsent';
import { CodeStep, needsCode, type Verify } from './CodeStep';
import type { MemberData } from '@/lib/types';

/**
 * Dashboard sign-in. Admins and supervisors use their own username and password; the shared leader
 * code is still there as a second tab, for setting up the first admin login.
 */
export function LeaderSignIn() {
  const { message, signIn, openWithAccount } = useLeader();
  const { signedIn } = useMember();
  const [mode, setMode] = useState<'account' | 'code'>('account');
  const [f, setF] = useState({ username: '', password: '', code: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [verify, setVerify] = useState<Verify | null>(null);
  const open = async (me: MemberData & { token: string }) => { signedIn(me); await openWithAccount(me.token); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'code') {
        await signIn(f.code);
      } else {
        const name = f.username.trim();
        const r = await memberApi.start(name);
        if (!r.hasPin) throw new Error('You haven’t created a password yet. On the main sign-in page, enter your username or member number, leave the password blank, and create one.');
        const out = await memberApi.signIn(name, f.password);
        if (needsCode(out)) setVerify(out.verify);
        else await open(out);
      }
    } catch (er) {
      setError((er as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (verify) return <CodeStep verify={verify} api={memberApi.code} onDone={open} onCancel={() => { setVerify(null); setF({ ...f, password: '' }); }} who="another admin" />;

  return (
    <AuthLayout
      title="Leader sign-in"
      subtitle="The team dashboard for admins and supervisors."
      footer={<Link to="/signin" className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200">Back to volunteer sign-in</Link>}
    >
      <Segmented className="mb-5" label="Sign in with" value={mode} onChange={(m) => { setMode(m); setError(''); }}
        options={[{ value: 'account', label: 'Username' }, { value: 'code', label: 'Leader code' }]} />
      <form className="grid gap-4" onSubmit={submit}>
        {mode === 'account' ? (
          <>
            <Field label="Username" htmlFor="lu"><Input id="lu" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} required autoFocus value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
            <Field label="Password" htmlFor="lp"><Input id="lp" type="password" autoComplete="current-password" maxLength={64} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          </>
        ) : (
          <Field label="Leader code" htmlFor="code" hint="The shared code. After you sign in, you’ll be asked to set up your own admin username and password.">
            <Input id="code" type="password" autoComplete="off" required autoFocus value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
          </Field>
        )}
        <ErrorText>{error || message}</ErrorText>
        <Button variant="primary" type="submit" disabled={busy}>Sign in</Button>
        {mode === 'account' && <SignInConsent />}
      </form>
    </AuthLayout>
  );
}
