import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChurchIcon } from '@/components/ui/icons';
import { site } from '@/lib/site';

/** How to reach Church Hub, or your church, about these pages. */
const contactLine = () => (site.contact ? <>by contacting Church Hub at <b>{site.contact}</b>, or a ministry leader at your church</> : <>by speaking with a ministry leader at your church, who can pass your question to Church Hub</>);

/** A readable page for the Terms and the Privacy Policy. */
export function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  // Opened from a footer link, start at the top rather than where the last page was scrolled.
  useEffect(() => { window.scrollTo(0, 0); }, [title]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-accent-600 hover:text-accent-700">
        <span className="grid size-8 place-items-center rounded-lg bg-linear-to-br from-accent-400 via-accent-600 to-accent-800 text-white"><ChurchIcon className="size-4" /></span>
        Church Hub
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight text-gray-900 dark:text-white">{title}</h1>
      <p className="mt-2 text-sm text-gray-500">Last updated {site.updated}</p>
      <div className="legal mt-8 grid gap-6 text-[15px] leading-7 text-gray-700 dark:text-gray-300">{children}</div>
      <p className="mt-10 text-sm text-gray-500">
        <Link to="/terms" className="font-medium text-accent-600 hover:underline">Terms and Conditions</Link>
        {' · '}
        <Link to="/privacy" className="font-medium text-accent-600 hover:underline">Privacy Policy</Link>
        {' · '}
        <Link to="/sms" className="font-medium text-accent-600 hover:underline">Text messages</Link>
      </p>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h2>
      {children}
    </section>
  );
}

const List = ({ items }: { items: ReactNode[] }) => <ul className="grid list-disc gap-1.5 pl-5">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;

/** The text-message terms, shared by both pages so they always match. */
function SmsTerms() {
  return (
    <>
      <p><b>Program name:</b> Church Hub sign-in codes. <Link to="/sms" className="font-medium text-accent-600 hover:underline">See how the texts work, with examples</Link>.</p>
      <p><b>What we send:</b> a one-time 6-digit code by text message each time you sign in to Church Hub, to confirm it’s really you. We don’t send marketing or promotional texts.</p>
      <p><b>How you agree:</b> by giving your mobile number when you register or sign in, and agreeing on that screen, you consent to receive these texts at that number.</p>
      <p><b>How often:</b> one message each time you start a sign-in, plus any new code you ask for. How many you get depends on how often you sign in.</p>
      <p><b>Cost:</b> message and data rates may apply, according to your mobile plan. Neither Church Hub nor your church charges for these texts.</p>
      <p><b>Stopping texts:</b> reply <b>STOP</b> to any message to stop receiving them. You’ll get one message confirming you’ve opted out. Reply <b>START</b> to receive them again. While you’re opted out, a ministry leader can give you a one-time code to sign in.</p>
      <p><b>Help:</b> reply <b>HELP</b> to any message, or get help {contactLine()}.</p>
      <p>Mobile carriers aren’t responsible for delayed or undelivered messages. Delivery depends on your carrier and signal.</p>
    </>
  );
}

/** The exact texts people receive, so they know what to expect before they agree. The code shown is an example. */
const SAMPLES: [string, string, string?][] = [
  ['Sign-in code', 'Church Hub: 482193 is your sign-in code. It expires in 10 minutes. Don’t share it with anyone.'],
  ['When you reply HELP', 'Church Hub: Texts are one-time sign-in codes, sent only when you sign in. For help, ask a ministry leader at your church. Msg & data rates may apply. Reply STOP to opt out.', 'HELP'],
  ['When you reply STOP', 'Church Hub: You won’t receive any more texts from us. To sign in, ask a ministry leader for a one-time code. Reply START to resubscribe.', 'STOP'],
  ['When you reply START', 'Church Hub: You’ll now receive sign-in codes by text. Msg & data rates may apply. Reply HELP for help, STOP to opt out.', 'START'],
];

function SampleMessages() {
  return (
    <div className="grid gap-3">
      <p><b>Example messages.</b> These are the only texts Church Hub sends. The code changes each time.</p>
      <dl className="grid gap-3">
        {SAMPLES.map(([label, text, reply]) => (
          <div key={label} className="rounded-xl bg-gray-100 p-4 dark:bg-white/5">
            <dt className="text-xs font-semibold tracking-wide text-gray-500 uppercase">{label}</dt>
            {reply && <dd className="mt-1.5 text-sm text-gray-500">You send: <b className="text-gray-800 dark:text-gray-200">{reply}</b></dd>}
            <dd className="mt-1.5 text-gray-900 dark:text-gray-100">{reply ? 'We reply: ' : ''}“{text}”</dd>
          </div>
        ))}
      </dl>
      <p>See them as they appear on a phone on the <Link to="/sms" className="font-medium text-accent-600 hover:underline">Text messages</Link> page.</p>
    </div>
  );
}

export function TermsPage() {
  return (
    <LegalLayout title="Terms and Conditions">
      <p>These terms apply to Church Hub (“Church Hub”, “we”, “us”), a website churches use to schedule their volunteer teams and to check children in and out of Kids Ministry. “Your church” means the church whose Church Hub you’re using. By creating an account, signing in or using Church Hub, you agree to these terms and to our <Link to="/privacy" className="font-medium text-accent-600 hover:underline">Privacy Policy</Link>. If you don’t agree, please don’t use Church Hub.</p>

      <Section title="1. Who can use Church Hub">
        <List items={[
          <>Volunteers, ministry leaders and staff your church has added to a team.</>,
          <>Parents and guardians registering their own children for Kids Ministry. You must be at least 18, and the legal parent or guardian of each child you register, or have the guardian’s permission.</>,
          <>Volunteers under 18 may use Church Hub with a parent or guardian’s permission.</>,
        ]} />
      </Section>

      <Section title="2. Your account">
        <List items={[
          'Keep your password or PIN private, and don’t share your sign-in codes with anyone. Church staff will never ask you for a code you received by text.',
          'You’re responsible for what happens under your account. Tell a ministry leader right away if you think someone else has used it.',
          'Give accurate information, especially your children’s allergies, medical needs and the adults allowed to pick them up, and keep it up to date.',
          `Your church’s leaders may change your access, reset your password or close your account, for example when you step away from a team.`,
        ]} />
      </Section>

      <Section title="3. Text-message sign-in codes">
        <SmsTerms />
        <SampleMessages />
      </Section>

      <Section title="4. Kids Ministry check-in">
        <List items={[
          'Children are released only to someone who shows the matching pickup code or pass for that day. Keep your pickup pass safe.',
          'The information you give about your children helps our teams care for them. It doesn’t replace telling the teacher about urgent needs in person.',
          'Ministry staff may contact you through Church Hub about your child, for example for a diaper change or to ask you to come to the classroom.',
        ]} />
      </Section>

      <Section title="5. Using Church Hub properly">
        <p>Please don’t:</p>
        <List items={[
          'sign in as someone else, or use another person’s pickup code;',
          'try to reach information you aren’t meant to see, or get around sign-in or security checks;',
          'disrupt the site, flood it with requests, or try to break it;',
          'post anything unlawful, hurtful or unrelated to your church’s ministries.',
        ]} />
      </Section>

      <Section title="6. Availability and changes">
        <p>We work to keep Church Hub running and accurate, but it’s provided “as is”, without warranties of any kind, and it may sometimes be unavailable or contain mistakes. Always check with a ministry leader if a schedule looks wrong. We may change, pause or stop any part of Church Hub at any time.</p>
      </Section>

      <Section title="7. Limitation of liability">
        <p>To the extent the law allows, Church Hub, your church and its volunteers aren’t liable for indirect or incidental losses that come from using, or being unable to use, Church Hub. Nothing in these terms limits responsibilities that can’t be limited by law.</p>
      </Section>

      <Section title="8. Changes to these terms">
        <p>We may update these terms. When we do, we’ll change the date at the top of this page. Using Church Hub after an update means you accept the new terms.</p>
      </Section>

      <Section title="9. Contact">
        <p>Questions about these terms? You can reach us {contactLine()}.</p>
      </Section>
    </LegalLayout>
  );
}

export function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy">
      <p>This policy explains what information Church Hub keeps, why, and the choices you have. Church Hub provides this website to your church, which uses it to run its volunteer teams and Kids Ministry. Your church’s leaders decide what information is entered and who on their teams can see it; Church Hub stores and protects it for them.</p>

      <Section title="1. What we collect">
        <List items={[
          <><b>Volunteers and leaders:</b> your name, member number, username, the teams and roles you serve in, your availability, the dates you serve, attendance, shirt size if asked, and your mobile number for sign-in codes.</>,
          <><b>Parents and guardians:</b> your name and mobile number, other adults allowed to pick up your children, and messages between you and Kids Ministry staff.</>,
          <><b>Children:</b> names, dates of birth, classroom, and the care details you choose to give, such as allergies, medical needs, food restrictions, diaper and bottle needs and notes, plus check-in and pickup times.</>,
          <><b>Sign-in details:</b> your password or PIN is stored only in a scrambled form we can’t read back. We keep short-lived records of sign-in codes so they can be checked once and then expire.</>,
          <><b>On your device:</b> Church Hub saves small settings in your browser, such as your sign-in, your colour theme and station settings. We don’t use advertising or tracking cookies.</>,
        ]} />
      </Section>

      <Section title="2. How we use it">
        <List items={[
          'to schedule teams, remind volunteers of their dates and see who is available;',
          'to check children in and out safely, print name labels and pickup passes, and care for each child’s needs;',
          'to contact you about your service or your child;',
          'to send sign-in codes by text and keep accounts secure.',
        ]} />
        <p>We don’t sell your information, and we don’t use it for advertising.</p>
      </Section>

      <Section title="3. Text messages and mobile numbers">
        <p>We use your mobile number only to send you sign-in codes, and for ministry staff to contact you about your service or your child.</p>
        <p><b>No mobile information will be shared with third parties or affiliates for marketing or promotional purposes. Text-messaging opt-in data and consent will not be shared with any third parties.</b> The only exception is the text-message provider that delivers our messages, which handles your number solely to deliver them.</p>
        <SmsTerms />
      </Section>

      <Section title="4. Who can see it">
        <List items={[
          'Ministry leaders and admins see what they need to run their teams. Phone numbers and member numbers are shown only to admins.',
          'Kids Ministry staff see the children in their care, including allergies, medical needs and pickup details.',
          'Other volunteers see only names on the schedule.',
          <>Service providers that run Church Hub for us: <b>Vercel</b> (hosting and data storage) and <b>Twilio</b> (sending text messages). They may use the information only to provide those services.</>,
          'We may share information if the law requires it, or to protect the safety of a child or anyone else.',
        ]} />
      </Section>

      <Section title="5. Children’s privacy">
        <p>Children don’t use Church Hub themselves. A parent or guardian gives their information, and can see, correct or remove it in their parent account or by asking Kids Ministry staff.</p>
      </Section>

      <Section title="6. How long we keep it">
        <p>We keep your information while you serve or your family takes part in Kids Ministry. Attendance and check-in history may be kept longer for safety and ministry records. Sign-in codes expire within 30 minutes. Ask us and we’ll delete your account and information, except where we need to keep a record.</p>
      </Section>

      <Section title="7. Keeping it safe">
        <p>Church Hub is served over encrypted connections, passwords are scrambled, sign-ins can require a code sent to your phone, and access is limited by role. No system is perfectly secure, so please keep your password and codes private.</p>
      </Section>

      <Section title="8. Your choices">
        <List items={[
          'See and update your details in Church Hub, or ask a ministry leader to.',
          'Reply STOP to stop text messages, or START to begin again.',
          'Ask us to correct or delete your information.',
        ]} />
      </Section>

      <Section title="9. Changes and contact">
        <p>We may update this policy and will change the date at the top when we do. For questions or requests, reach us {contactLine()}.</p>
      </Section>
    </LegalLayout>
  );
}
