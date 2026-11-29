import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { AuthLayout } from './AuthLayout';

/** Sign-in with the shared leader code. */
export function LeaderSignIn({ message, onSubmit }: { message: string; onSubmit: (code: string) => Promise<void> }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await onSubmit(code);
    setBusy(false);
  };
  return (
    <AuthLayout
      title="Leader sign-in"
      subtitle="Enter the shared leader code. Admins with their own account can sign in with their username and password on the main page instead."
      footer={<Link to="/" className="text-sm font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200">Back to volunteer sign-in</Link>}
    >
      <form className="grid gap-5" onSubmit={submit}>
        <Field label="Leader code" htmlFor="code">
          <Input id="code" type="password" autoComplete="off" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
        </Field>
        <ErrorText>{message}</ErrorText>
        <Button variant="primary" type="submit" disabled={busy}>Sign in</Button>
      </form>
    </AuthLayout>
  );
}
