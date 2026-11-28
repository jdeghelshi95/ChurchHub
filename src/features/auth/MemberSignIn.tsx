import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { useMember } from '@/features/member/MemberContext';
import { memberApi } from '@/features/member/memberApi';
import { AuthLayout } from './AuthLayout';

type Step = 'number' | 'create' | 'enter';

/** Volunteer sign-in: username or member number first, then a PIN (created the first time). */
export function MemberSignIn() {
  const { signedIn, message } = useMember();
  const [step, setStep] = useState<Step>('number');
  const [number, setNumber] = useState('');
  const [error, setError] = useState(message);
  const [busy, setBusy] = useState(false);

  const run = async (e: FormEvent, fn: () => Promise<void>) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (er) {
      setError((er as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const back = () => { setStep('number'); setError(''); };
  const otherNumber = <Button variant="link" onClick={back}>Use a different member number</Button>;

  if (step === 'create') {
    return (
      <AuthLayout title="Create your PIN" subtitle="Choose 4 to 6 digits. You will use this PIN with your member number each time you sign in." footer={otherNumber}>
        <form className="grid gap-5" onSubmit={(e) => run(e, async () => {
          const f = new FormData(e.currentTarget);
          if (f.get('p1') !== f.get('p2')) throw new Error('Those PINs don’t match. Try again.');
          signedIn(await memberApi.createPin(number, String(f.get('p1'))));
        })}>
          <Field label="New PIN" htmlFor="p1"><PinInput id="p1" name="p1" autoComplete="new-password" autoFocus /></Field>
          <Field label="Enter it again" htmlFor="p2"><PinInput id="p2" name="p2" autoComplete="new-password" /></Field>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy}>Create PIN</Button>
        </form>
      </AuthLayout>
    );
  }

  if (step === 'enter') {
    return (
      <AuthLayout title="Enter your PIN" subtitle="Forgot it? Ask your leader to reset it." footer={otherNumber}>
        <form className="grid gap-5" onSubmit={(e) => run(e, async () => {
          signedIn(await memberApi.signIn(number, String(new FormData(e.currentTarget).get('pin'))));
        })}>
          <Field label="PIN" htmlFor="pin"><PinInput id="pin" name="pin" autoComplete="current-password" autoFocus /></Field>
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy}>Sign in</Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Church Hub" subtitle="See your dates and tell us if you can serve." footer={<Link to="/leader" className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200">Leader sign-in</Link>}>
      <form className="grid gap-5" onSubmit={(e) => run(e, async () => {
        const n = number.trim();
        setNumber(n);
        const r = await memberApi.start(n);
        setStep(r.hasPin ? 'enter' : 'create');
      })}>
        <Field label="Username or member number" htmlFor="num">
          <Input id="num" value={number} onChange={(e) => setNumber(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} required autoFocus className="text-lg" />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button variant="primary" type="submit" disabled={busy}>See my schedule</Button>
      </form>
    </AuthLayout>
  );
}

function PinInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <Input type="password" inputMode="numeric" maxLength={6} required className="text-center text-2xl tracking-[.4em] tabular-nums" {...props} />;
}
