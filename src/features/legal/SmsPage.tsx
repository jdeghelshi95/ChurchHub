import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { LegalLayout, Section } from './LegalPages';
import { SmsOptIn } from './SmsConsent';

/** One text in the phone picture: from Church Hub (them) or from the person (me). */
const Bubble = ({ me, children }: { me?: boolean; children: ReactNode }) => (
  <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-[14px] leading-5', me ? 'justify-self-end rounded-br-md bg-sky-500 text-white' : 'justify-self-start rounded-bl-md bg-gray-200 text-gray-900 dark:bg-white/10 dark:text-gray-100')}>{children}</div>
);

/** A phone showing a text conversation with Church Hub. */
function Phone({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="grid gap-2">
      <div className="mx-auto w-full max-w-xs rounded-[2rem] bg-gray-900 p-2 shadow-xl dark:bg-black dark:ring-1 dark:ring-white/15">
        <div className="rounded-[1.6rem] bg-white px-3 pt-3 pb-5 dark:bg-gray-950">
          <p className="mb-3 text-center text-xs font-semibold text-gray-500">Church Hub</p>
          <div className="grid gap-2">{children}</div>
        </div>
      </div>
      <figcaption className="text-center text-sm font-medium text-gray-600 dark:text-gray-300">{label}</figcaption>
    </figure>
  );
}

/**
 * How Church Hub's text messages work, shown step by step: where people agree to them, what they receive,
 * and how to get help or stop them. Public, so carriers reviewing the program can see it without signing in.
 */
export function SmsPage() {
  return (
    <LegalLayout title="Text messages from Church Hub">
      <p>Church Hub sends one kind of text message: a one-time 6-digit code that confirms it’s really you when you sign in. We never send marketing or promotional texts. This page shows where you agree to these texts, what they look like, and how to stop them.</p>

      <Section title="1. Where you agree to texts">
        <p>When you register your family, or add your mobile number when you first sign in as a volunteer or leader, you see this. The button stays greyed out until you tick the box. <i>(Example only.)</i></p>
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-900/5 dark:bg-gray-900 dark:ring-white/10" aria-label="Example of the sign-up form">
          <p className="mb-4 font-semibold text-gray-900 dark:text-white">Add your mobile number</p>
          <div className="grid gap-4">
            <Field label="Mobile number" htmlFor="sms-demo-phone"><Input id="sms-demo-phone" type="tel" value="(555) 555-0123" readOnly tabIndex={-1} /></Field>
            <SmsOptIn checked onChange={() => {}} />
            <Button variant="primary" tabIndex={-1}>Text me a code</Button>
          </div>
        </div>
        <p>Every sign-in screen also says: “By signing in, you agree to the Terms and Privacy Policy, and to receive a one-time sign-in code by text message each time you sign in. One text per sign-in. Msg & data rates may apply. Reply STOP to opt out, HELP for help.”</p>
      </Section>

      <Section title="2. What you receive">
        <p>One text each time you sign in, or when you tap “Send a new code”.</p>
        <div className="grid items-start gap-8 sm:grid-cols-2">
          <Phone label="A sign-in code">
            <Bubble>Church Hub: 482193 is your sign-in code. It expires in 10 minutes. Don’t share it with anyone.</Bubble>
          </Phone>
          <Phone label="Asking for help">
            <Bubble me>HELP</Bubble>
            <Bubble>Church Hub: Texts are one-time sign-in codes, sent only when you sign in. For help, ask a ministry leader at your church. Msg & data rates may apply. Reply STOP to opt out.</Bubble>
          </Phone>
        </div>
      </Section>

      <Section title="3. Stopping texts, and starting again">
        <p>Reply <b>STOP</b> (or CANCEL, END, QUIT or UNSUBSCRIBE) to any message, and you won’t receive any more texts. Reply <b>START</b> to receive them again. While you’re opted out, a ministry leader can give you a one-time code to sign in.</p>
        <div className="grid items-start gap-8 sm:grid-cols-2">
          <Phone label="Opting out">
            <Bubble me>STOP</Bubble>
            <Bubble>Church Hub: You won’t receive any more texts from us. To sign in, ask a ministry leader for a one-time code. Reply START to resubscribe.</Bubble>
          </Phone>
          <Phone label="Opting back in">
            <Bubble me>START</Bubble>
            <Bubble>Church Hub: You’ll now receive sign-in codes by text. Msg & data rates may apply. Reply HELP for help, STOP to opt out.</Bubble>
          </Phone>
        </div>
      </Section>

      <Section title="4. The details">
        <ul className="grid list-disc gap-1.5 pl-5">
          <li><b>Program:</b> Church Hub sign-in codes.</li>
          <li><b>How often:</b> one message per sign-in.</li>
          <li><b>Cost:</b> message and data rates may apply, depending on your mobile plan.</li>
          <li><b>Your number:</b> used only for sign-in codes and ministry contact. No mobile information is shared with third parties or affiliates for marketing or promotional purposes.</li>
          <li>Carriers aren’t responsible for delayed or undelivered messages.</li>
        </ul>
        <p>See the <Link to="/terms" className="font-medium text-accent-600 hover:underline">Terms and Conditions</Link> and <Link to="/privacy" className="font-medium text-accent-600 hover:underline">Privacy Policy</Link> for more.</p>
      </Section>
    </LegalLayout>
  );
}
