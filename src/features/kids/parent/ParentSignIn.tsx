import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { ApiError } from '@/lib/api';
import { CodeStep, needsCode, type Verify } from '@/features/auth/CodeStep';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { SignInConsent, SmsOptIn } from '@/features/legal/SmsConsent';
import { parentApi } from '../kidsApi';
import type { ParentData } from '../types';

type Mode = 'login' | 'register' | 'claim';

/**
 * Parents sign in with their mobile number and PIN, or register their family.
 * When the Kids Team already made the family's profile at the desk, the parent finishes it by choosing a PIN.
 */
export function ParentSignIn({ message, onSignedIn }: { message: string; onSignedIn: (r: ParentData & { token: string }) => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [f, setF] = useState({ parent: '', phone: '', pin: '' });
  const [error, setError] = useState(message);
  const [busy, setBusy] = useState(false);
  const [verify, setVerify] = useState<Verify | null>(null);
  const [agreed, setAgreed] = useState(false);
  const reg = mode === 'register', claim = mode === 'claim';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = reg ? await parentApi.register(f.parent, f.phone, f.pin) : await parentApi.signIn(f.phone, f.pin, claim);
      if (needsCode(r)) setVerify(r.verify);
      else onSignedIn(r);
    } catch (er) {
      if (er instanceof ApiError && er.status === 409 && !reg) setMode('claim');
      setError((er as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (verify) return <CodeStep verify={verify} api={parentApi.code} onDone={onSignedIn} onCancel={() => { setVerify(null); setMode('login'); setF({ ...f, pin: '' }); }} who="the Kids Ministry check-in desk" />;

  return (
    <AuthLayout logo title="Kids Ministry check-in" subtitle="For parents: sign in, or register your family."
      footer={<>
        <Button variant="link" onClick={() => { setMode(reg || claim ? 'login' : 'register'); setError(''); }}>{reg || claim ? 'Back to sign in' : 'New here? Register your family.'}</Button>
        <Link to="/signin" className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400">Volunteer sign-in</Link>
      </>}>
      <form className="grid gap-4" onSubmit={submit}>
        <h2 className="text-lg font-semibold">{reg ? 'Register your family' : claim ? 'Choose your PIN' : 'Parent sign-in'}</h2>
        {reg && <Field label="Your name" htmlFor="pname"><Input id="pname" maxLength={60} autoComplete="name" required value={f.parent} onChange={(e) => setF({ ...f, parent: e.target.value })} /></Field>}
        <Field label="Mobile number" htmlFor="pphone"><Input id="pphone" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label={reg || claim ? 'Choose a PIN (4 to 6 digits)' : 'PIN'} htmlFor="ppin">
          <Input id="ppin" type="password" inputMode="numeric" maxLength={6} autoComplete={reg || claim ? 'new-password' : 'current-password'} required={!claim} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value })} />
        </Field>
        <ErrorText>{error}</ErrorText>
        {reg || claim ? <SmsOptIn checked={agreed} onChange={setAgreed} /> : null}
        <Button variant="primary" type="submit" disabled={busy || ((reg || claim) && !agreed)}>{reg ? 'Register' : claim ? 'Save PIN and sign in' : 'Sign in'}</Button>
        {!reg && !claim && <SignInConsent />}
      </form>
    </AuthLayout>
  );
}
