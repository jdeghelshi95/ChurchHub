import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { AuthLayout } from './AuthLayout';
import { SmsOptIn } from '@/features/legal/SmsConsent';

/** A sign-in waiting for the code sent by text. needPhone means no mobile number is on file yet. */
export type Verify = { ticket: string; hint?: string; needPhone?: boolean; testCode?: string };
/** A sign-in reply: either signed in, or waiting for a texted code. */
export type MaybeVerify<T> = T | { verify: Verify };
export const needsCode = <T,>(r: MaybeVerify<T>): r is { verify: Verify } => !!r && typeof r === 'object' && 'verify' in r;

type Api<T> = {
  check: (ticket: string, code: string) => Promise<T>;
  resend: (ticket: string) => Promise<{ verify: Verify }>;
  /** Texts the code to a newly given number. Only for sign-ins that ask for one. */
  sendTo?: (ticket: string, phone: string) => Promise<{ verify: Verify }>;
};

const RESEND_AFTER = 30;

/**
 * The second step of signing in: type the 6-digit code that was texted to your phone.
 * Someone with no mobile number on file gives one first. If the text never comes, a leader can give a code.
 */
export function CodeStep<T>({ verify: start, api, onDone, onCancel, who = 'a leader' }: { verify: Verify; api: Api<T>; onDone: (r: T) => void | Promise<void>; onCancel: () => void; who?: string }) {
  const [v, setV] = useState(start);
  const [code, setCode] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [wait, setWait] = useState(v.needPhone ? 0 : RESEND_AFTER);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const run = async (e: FormEvent | null, fn: () => Promise<void>) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try { await fn(); } catch (er) { setError((er as Error).message); } finally { setBusy(false); }
  };
  const back = <Button variant="link" onClick={onCancel}>Start over</Button>;

  if (v.needPhone) {
    return (
      <AuthLayout title="Add your mobile number" subtitle="We’ll text you a one-time code each time you sign in. Your number is used only for sign-in codes and ministry contact, and only admins can see it." footer={back}>
        <form className="grid gap-4" onSubmit={(e) => run(e, async () => { setV((await api.sendTo!(v.ticket, phone)).verify); setWait(RESEND_AFTER); })}>
          <Field label="Mobile number" htmlFor="cphone"><Input id="cphone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(555) 555-5555" required autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <SmsOptIn checked={agreed} onChange={setAgreed} />
          <ErrorText>{error}</ErrorText>
          <Button variant="primary" type="submit" disabled={busy || !agreed}>Text me a code</Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Check your phone" subtitle={<>We texted a 6-digit code to <b>{v.hint}</b>. Enter it to finish signing in.</>} footer={back}>
      <form className="grid gap-4" onSubmit={(e) => run(e, async () => { await onDone(await api.check(v.ticket, code)); })}>
        <Field label="Code" htmlFor="ccode" hint={`No text after a minute? Ask ${who} for a sign-in code and enter it here.`}>
          <Input id="ccode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required autoFocus className="text-center text-2xl tracking-[.4em] tabular-nums"
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        </Field>
        {v.testCode && <p className="text-center text-xs text-amber-700">Test mode, no text sent. The code is {v.testCode}.</p>}
        <ErrorText>{error}</ErrorText>
        <Button variant="primary" type="submit" disabled={busy || code.length !== 6}>Verify and sign in</Button>
        <Button variant="ghost" disabled={busy || wait > 0} onClick={() => run(null, async () => { setV((await api.resend(v.ticket)).verify); setWait(RESEND_AFTER); setCode(''); })}>
          {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
        </Button>
      </form>
    </AuthLayout>
  );
}
