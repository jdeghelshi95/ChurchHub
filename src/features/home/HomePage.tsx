import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { CalendarIcon, ChartIcon, ChatIcon, CheckIcon, ChurchIcon, ClipboardIcon, PrinterIcon, QrIcon, UserIcon, XIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { TIERS } from '../../../shared/tiers.js';

type Tier = { id: string; name: string; price: number; blurb: string };

const NAV = [{ href: '#features', label: 'Features' }, { href: '#pricing', label: 'Pricing' }];

const FEATURES: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <CalendarIcon className="size-6" />, title: 'Scheduling for every team', text: 'Build each month’s schedule in minutes. Volunteers confirm or swap their dates, mark days they can’t serve, and nobody is booked in two places at once.' },
  { icon: <ChartIcon className="size-6" />, title: 'A pastor’s view of every ministry', text: 'One calendar shows each team’s health at a glance: who’s confirmed, who’s missing, and how attendance has gone.' },
  { icon: <QrIcon className="size-6" />, title: 'Kids Ministry check-in', text: 'Parents check in from their phone or a self-service kiosk. Children are released only to someone with the matching pickup code.' },
  { icon: <PrinterIcon className="size-6" />, title: 'Name labels that print themselves', text: 'Labels with allergies, medical needs and food restrictions print straight to a Brother label printer at the print station.' },
  { icon: <ClipboardIcon className="size-6" />, title: 'Live classroom board', text: 'Leaders see how many children are in each room right now, against capacity, with each child’s care needs a tap away.' },
  { icon: <ChatIcon className="size-6" />, title: 'Reach parents and volunteers', text: 'Message a family about their child, send reminders before each service, and share guides and setlists with your teams.' },
  { icon: <UserIcon className="size-6" />, title: 'Secure sign-in', text: 'One profile for each person, with a code sent by text at sign-in. Leaders approve who joins, and every church’s data stays its own.' },
  { icon: <ChurchIcon className="size-6" />, title: 'Built for the whole church', text: 'Production, worship, ushers and greeters, and kids: every ministry on one site, on any phone, tablet or computer.' },
];

const INCLUDED = ['Every team and ministry', 'Kids Ministry check-in and labels', 'Pastoral calendar view', 'Sign-in codes by text', 'Unlimited volunteers'];

/** The public home page: what Church Hub is, what it does, and what it costs. Shown to anyone who isn't signed in. */
export function HomePage() {
  const [menu, setMenu] = useState(false);
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-gray-900/5 bg-white/80 backdrop-blur-lg dark:border-white/10 dark:bg-gray-950/80">
        <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-accent-400 via-accent-600 to-accent-800 text-white shadow-md"><ChurchIcon className="size-5" /></span>
            Church Hub
          </Link>
          <div className="ml-6 hidden items-center gap-1 md:flex">
            {NAV.map((n) => <a key={n.href} href={n.href} className="rounded-full px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-900/5 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white">{n.label}</a>)}
          </div>
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <Link to="/signin" className="rounded-full px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-900/5 dark:text-gray-200 dark:hover:bg-white/10">Sign in</Link>
            <Link to="/join" className="rounded-full bg-accent-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-accent-700">Get started</Link>
          </div>
          <button type="button" className="ml-auto grid size-10 place-items-center rounded-full hover:bg-gray-900/5 md:hidden dark:hover:bg-white/10" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            {menu ? <XIcon className="size-5" /> : <span aria-hidden className="grid gap-1"><span className="block h-0.5 w-5 rounded bg-current" /><span className="block h-0.5 w-5 rounded bg-current" /><span className="block h-0.5 w-5 rounded bg-current" /></span>}
          </button>
        </nav>
        {menu && (
          <div className="grid gap-1 border-t border-gray-900/5 px-4 py-3 md:hidden dark:border-white/10">
            {NAV.map((n) => <a key={n.href} href={n.href} onClick={() => setMenu(false)} className="rounded-xl px-3 py-2.5 font-medium hover:bg-gray-900/5 dark:hover:bg-white/10">{n.label}</a>)}
            <Link to="/signin" className="rounded-xl px-3 py-2.5 font-medium hover:bg-gray-900/5 dark:hover:bg-white/10">Sign in</Link>
            <Link to="/join" className="mt-1 rounded-xl bg-accent-600 px-3 py-2.5 text-center font-semibold text-white">Get started</Link>
          </div>
        )}
      </header>

      <main>
        {/* What Church Hub is for */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="blob pointer-events-none absolute -top-32 left-1/2 size-[40rem] -translate-x-1/2 rounded-full bg-accent-400/20 blur-3xl dark:bg-accent-500/15" />
          <div className="relative mx-auto grid max-w-4xl justify-items-center gap-6 px-4 pt-16 pb-20 text-center sm:px-6 sm:pt-24">
            <p className="rounded-full bg-accent-50 px-3 py-1 text-sm font-medium text-accent-700 ring-1 ring-accent-600/15 dark:bg-accent-400/10 dark:text-accent-300">For churches of every size</p>
            <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-6xl">Every team, every Sunday, in one place.</h1>
            <p className="max-w-2xl text-lg text-pretty text-gray-600 dark:text-gray-300">Church Hub schedules your volunteers, checks children in safely, and gives your pastors a clear view of every ministry, so Sunday runs smoothly and nobody falls through the cracks.</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/join" className="rounded-full bg-accent-600 px-6 py-3 font-semibold text-white shadow-lg shadow-accent-600/25 hover:bg-accent-700">Find your church</Link>
              <Link to="/start" className="rounded-full bg-white px-6 py-3 font-semibold text-gray-900 shadow-sm ring-1 ring-gray-300 hover:bg-gray-50 dark:bg-white/10 dark:text-white dark:ring-white/15">Bring your church</Link>
            </div>
            <p className="text-sm text-gray-500">Already part of a church on Church Hub? <Link to="/signin" className="font-semibold text-accent-600 hover:underline">Sign in</Link></p>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 border-t border-gray-900/5 bg-white py-20 dark:border-white/10 dark:bg-gray-900/40">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Everything your ministries need</h2>
              <p className="mt-3 text-gray-600 dark:text-gray-300">From the worship team to the nursery, Church Hub keeps people, schedules and children’s safety in one secure place.</p>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((f) => (
                <div key={f.title} className="grid content-start gap-3 rounded-2xl bg-gray-50 p-5 ring-1 ring-gray-900/5 dark:bg-white/5 dark:ring-white/10">
                  <span className="grid size-11 place-items-center rounded-xl bg-accent-100 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300">{f.icon}</span>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-300">{f.text}</p>
                </div>
              ))}
            </div>
            <ol className="mx-auto mt-16 grid max-w-4xl gap-6 sm:grid-cols-3">
              {[['Find your church', 'Enter your zip code and choose your church.'], ['Create your profile', 'Your name, mobile number and a password.'], ['Get approved', 'A leader at your church lets you in, and you’re on your team.']].map(([t, d], i) => (
                <li key={t} className="grid justify-items-center gap-2 text-center">
                  <span className="grid size-9 place-items-center rounded-full bg-accent-600 font-semibold text-white">{i + 1}</span>
                  <p className="font-semibold">{t}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-300">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-20 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Simple pricing for your church</h2>
              <p className="mt-3 text-gray-600 dark:text-gray-300">One monthly price for your whole church. Every plan includes every feature; choose the one that fits your size.</p>
            </div>
            <div className="mt-12 grid gap-5 lg:grid-cols-3">
              {TIERS.map((t: Tier, i: number) => (
                <div key={t.id} className={cn('relative grid content-start gap-4 rounded-3xl bg-white p-7 shadow-sm ring-1 dark:bg-gray-900', i === 1 ? 'ring-2 ring-accent-600' : 'ring-gray-900/10 dark:ring-white/10')}>
                  {i === 1 && <span className="absolute -top-3 left-7 rounded-full bg-accent-600 px-3 py-1 text-xs font-semibold text-white">Most popular</span>}
                  <h3 className="text-lg font-semibold">{t.name}</h3>
                  <p><span className="text-5xl font-semibold tracking-tight">${t.price}</span><span className="text-gray-500"> / month</span></p>
                  <p className="text-sm text-gray-600 dark:text-gray-300">{t.blurb}</p>
                  <ul className="grid gap-2 text-sm">
                    {INCLUDED.map((x) => <li key={x} className="flex items-center gap-2"><CheckIcon className="size-4 shrink-0 text-accent-600" />{x}</li>)}
                  </ul>
                  <Link to="/start" className={cn('mt-2 rounded-full px-4 py-2.5 text-center text-sm font-semibold', i === 1 ? 'bg-accent-600 text-white hover:bg-accent-700' : 'text-accent-700 ring-1 ring-accent-600/30 hover:bg-accent-50 dark:text-accent-300 dark:hover:bg-white/5')}>Start with {t.name}</Link>
                </div>
              ))}
            </div>
            <p className="mt-6 text-center text-sm text-gray-500">No payment is taken when you sign up. We’ll contact you to set up billing.</p>
          </div>
        </section>
      </main>
    </div>
  );
}
