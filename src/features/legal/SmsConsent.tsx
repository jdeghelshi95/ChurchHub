import { Link } from 'react-router';
import { Checkbox } from '@/components/ui/Field';

const terms = <Link to="/terms" target="_blank" className="font-medium text-accent-600 underline">Terms</Link>;
const privacy = <Link to="/privacy" target="_blank" className="font-medium text-accent-600 underline">Privacy Policy</Link>;
/** The disclosure carriers expect wherever someone agrees to receive texts. */
const rates = 'One text per sign-in. Msg & data rates may apply. Reply STOP to opt out, HELP for help.';

/** The line under a sign-in button: signing in means agreeing to the terms and to a code by text. */
export function SignInConsent() {
  return (
    <p className="text-center text-xs leading-5 text-gray-500 dark:text-gray-400">
      By signing in, you agree to the {terms} and {privacy}, and to receive a one-time sign-in code by text message each time you sign in. {rates}
    </p>
  );
}

/** A tick box where someone gives their mobile number, agreeing to sign-in codes by text. */
export function SmsOptIn({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Checkbox required className="items-start [&>span:first-child]:mt-1" checked={checked} onChange={(e) => onChange(e.target.checked)}
      label={<span className="text-xs leading-5 text-gray-600 dark:text-gray-300">I agree to the {terms} and {privacy}, and to receive one-time sign-in codes by text message from Church Hub at this number. {rates}</span>} />
  );
}
