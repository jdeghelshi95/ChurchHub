import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { Dialog, DialogPanel, Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { Bars3Icon, CalendarDaysIcon as CalendarOutline, ChartPieIcon, ChatBubbleLeftRightIcon as ChatOutline, FingerPrintIcon, PrinterIcon as PrinterOutline, QrCodeIcon as QrOutline, XMarkIcon } from '@heroicons/react/24/outline';
import { CalendarDaysIcon, ChartBarIcon, ChatBubbleLeftRightIcon, CheckCircleIcon, ChevronDownIcon, LockClosedIcon, MagnifyingGlassIcon, PlusCircleIcon, PrinterIcon, QrCodeIcon } from '@heroicons/react/20/solid';
import { ChurchIcon } from '@/components/ui/icons';
import { TIERS } from '../../../shared/tiers.js';

// The public home page, built from Tailwind UI marketing sections (header and hero, feature list with a
// screenshot, bento grid) with Church Hub's own content and real screenshots of the app (made-up sample data).

type Tier = { id: string; name: string; price: number; blurb: string };

const NAV = [
  { name: 'Features', href: '#features' },
  { name: 'How it works', href: '#how' },
  { name: 'Pricing', href: '#pricing' },
];

/** What the Features menu lists: each area of Church Hub. */
const AREAS = [
  { name: 'Scheduling', description: 'Every team’s month, built in minutes', href: '#features', icon: CalendarOutline },
  { name: 'Pastoral view', description: 'Each ministry’s health on one calendar', href: '#how', icon: ChartPieIcon },
  { name: 'Kids check-in', description: 'Phone, kiosk and desk, with pickup codes', href: '#how', icon: QrOutline },
  { name: 'Name labels', description: 'Allergies and care needs, printed for you', href: '#how', icon: PrinterOutline },
  { name: 'Messages', description: 'Reach parents and volunteers directly', href: '#features', icon: ChatOutline },
  { name: 'Security', description: 'Text codes at sign-in, every church kept apart', href: '#features', icon: FingerPrintIcon },
];
const WAYS_IN = [
  { name: 'Find your church', to: '/join', icon: MagnifyingGlassIcon },
  { name: 'Bring your church', to: '/start', icon: PlusCircleIcon },
];

const FEATURES = [
  { name: 'Scheduling for every team.', description: 'Build each month in minutes. Volunteers confirm, swap or mark days off, and nobody is booked in two places at once.', icon: CalendarDaysIcon },
  { name: 'A pastor’s view.', description: 'One calendar shows each ministry’s health: who’s confirmed, who’s missing, and how attendance has gone.', icon: ChartBarIcon },
  { name: 'Safe Kids check-in.', description: 'Parents check in by phone or at a kiosk, and children go home only with someone holding the matching code.', icon: QrCodeIcon },
  { name: 'Labels that print themselves.', description: 'Name labels with allergies, medical needs and food restrictions print straight to a Brother label printer.', icon: PrinterIcon },
  { name: 'Reach families and teams.', description: 'Message a parent about their child, remind volunteers before each service, and share guides and setlists.', icon: ChatBubbleLeftRightIcon },
  { name: 'Secure by design.', description: 'One sign-in by email for everyone, leaders approve who joins, and every church’s information stays its own.', icon: LockClosedIcon },
];

const INCLUDED = ['Every team and ministry', 'Unlimited volunteers', 'Kids check-in and name labels', 'Pastoral calendar view', 'Messages to families and teams', 'Sign-in codes by text'];

/** The soft gradient shape behind the hero, as in the Tailwind UI hero. It drifts slowly unless motion is reduced. */
function Glow({ className, shape }: { className: string; shape: string }) {
  return (
    <div aria-hidden="true" className={`absolute inset-x-0 -z-10 transform-gpu overflow-hidden blur-3xl ${className}`}>
      <div className="aurora">
        <div style={{ clipPath: 'polygon(74.1% 44.1%, 100% 61.6%, 97.5% 26.9%, 85.5% 0.1%, 80.7% 2%, 72.5% 32.5%, 60.2% 62.4%, 52.4% 68.1%, 47.5% 58.3%, 45.2% 34.5%, 27.5% 76.7%, 0.1% 64.9%, 17.9% 100%, 27.6% 76.8%, 76.1% 97.7%, 74.1% 44.1%)' }}
          className={`relative aspect-1155/678 w-144.5 -translate-x-1/2 bg-linear-to-tr from-accent-300 to-cyan-400 opacity-30 sm:w-288.75 ${shape}`} />
      </div>
    </div>
  );
}

/** Fades sections up into view as they scroll in. */
function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = root.current?.querySelectorAll('.reveal') || [];
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('seen')); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return root;
}

const Mark = () => (
  <span className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-accent-400 via-accent-600 to-accent-800 text-white shadow-md"><ChurchIcon className="size-5" /></span>
);

/** A screenshot with a light and a dark version, following the device's setting. */
const Shot = ({ name, alt, className }: { name: string; alt: string; className: string }) => (
  <>
    <img alt={alt} src={`/home/${name}-light.webp`} className={`${className} dark:hidden`} />
    <img alt={alt} src={`/home/${name}-dark.webp`} className={`${className} not-dark:hidden`} />
  </>
);

export function HomePage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const root = useReveal();

  return (
    <div ref={root} className="bg-white dark:bg-gray-900">
      {/* Header and hero */}
      <header className="absolute inset-x-0 top-0 z-50">
        <nav aria-label="Global" className="flex items-center justify-between p-6 lg:px-8">
          <div className="flex lg:flex-1">
            <Link to="/" className="-m-1.5 flex items-center gap-2 p-1.5 font-semibold tracking-tight text-gray-900 dark:text-white"><Mark />Church Hub</Link>
          </div>
          <div className="flex lg:hidden">
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="-m-2.5 inline-flex items-center justify-center rounded-md p-2.5 text-gray-700 dark:text-gray-200">
              <span className="sr-only">Open main menu</span>
              <Bars3Icon aria-hidden="true" className="size-6" />
            </button>
          </div>
          <div className="hidden lg:flex lg:gap-x-12">
            <Popover className="relative">
              <PopoverButton className="inline-flex items-center gap-x-1 text-sm/6 font-semibold text-gray-900 dark:text-white">
                <span>Features</span>
                <ChevronDownIcon aria-hidden="true" className="size-5" />
              </PopoverButton>
              <PopoverPanel transition className="absolute left-1/2 z-10 mt-5 flex w-screen max-w-max -translate-x-1/2 bg-transparent px-4 transition data-closed:translate-y-1 data-closed:opacity-0 data-enter:duration-200 data-enter:ease-out data-leave:duration-150 data-leave:ease-in">
                {({ close }) => (
                  <div className="w-screen max-w-md flex-auto overflow-hidden rounded-3xl bg-white text-sm/6 shadow-lg outline-1 outline-gray-900/5 dark:bg-gray-800 dark:shadow-none dark:-outline-offset-1 dark:outline-white/10">
                    <div className="p-4">
                      {AREAS.map((item) => (
                        <div key={item.name} className="group relative flex gap-x-6 rounded-lg p-4 hover:bg-gray-50 dark:hover:bg-white/5">
                          <div className="mt-1 flex size-11 flex-none items-center justify-center rounded-lg bg-gray-50 group-hover:bg-white dark:bg-gray-700/50 dark:group-hover:bg-gray-700">
                            <item.icon aria-hidden="true" className="size-6 text-gray-600 group-hover:text-accent-600 dark:text-gray-400 dark:group-hover:text-white" />
                          </div>
                          <div>
                            <a href={item.href} onClick={() => close()} className="font-semibold text-gray-900 dark:text-white">{item.name}<span className="absolute inset-0" /></a>
                            <p className="mt-1 text-gray-600 dark:text-gray-400">{item.description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 divide-x divide-gray-900/5 bg-gray-50 dark:divide-white/10 dark:bg-gray-700/50">
                      {WAYS_IN.map((item) => (
                        <Link key={item.name} to={item.to} className="flex items-center justify-center gap-x-2.5 p-3 font-semibold text-gray-900 hover:bg-gray-100 dark:text-white dark:hover:bg-gray-700/50">
                          <item.icon aria-hidden="true" className="size-5 flex-none text-gray-400 dark:text-gray-500" />{item.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </PopoverPanel>
            </Popover>
            {NAV.slice(1).map((item) => <a key={item.name} href={item.href} className="text-sm/6 font-semibold text-gray-900 dark:text-white">{item.name}</a>)}
          </div>
          <div className="hidden lg:flex lg:flex-1 lg:justify-end">
            <Link to="/signin" className="text-sm/6 font-semibold text-gray-900 dark:text-white">Log in <span aria-hidden="true">&rarr;</span></Link>
          </div>
        </nav>
        <Dialog open={mobileMenuOpen} onClose={setMobileMenuOpen} className="lg:hidden">
          <div className="fixed inset-0 z-50" />
          <DialogPanel className="fixed inset-y-0 right-0 z-50 w-full overflow-y-auto bg-white p-6 sm:max-w-sm sm:ring-1 sm:ring-gray-900/10 dark:bg-gray-900 dark:sm:ring-gray-100/10">
            <div className="flex items-center justify-between">
              <Link to="/" className="-m-1.5 flex items-center gap-2 p-1.5 font-semibold text-gray-900 dark:text-white"><Mark />Church Hub</Link>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="-m-2.5 rounded-md p-2.5 text-gray-700 dark:text-gray-200">
                <span className="sr-only">Close menu</span>
                <XMarkIcon aria-hidden="true" className="size-6" />
              </button>
            </div>
            <div className="mt-6 flow-root">
              <div className="-my-6 divide-y divide-gray-500/10 dark:divide-white/10">
                <div className="space-y-2 py-6">
                  {NAV.map((item) => (
                    <a key={item.name} href={item.href} onClick={() => setMobileMenuOpen(false)} className="-mx-3 block rounded-lg px-3 py-2 text-base/7 font-semibold text-gray-900 hover:bg-gray-50 dark:text-white dark:hover:bg-white/5">{item.name}</a>
                  ))}
                </div>
                <div className="space-y-2 py-6">
                  <Link to="/signin" className="-mx-3 block rounded-lg px-3 py-2.5 text-base/7 font-semibold text-gray-900 hover:bg-gray-50 dark:text-white dark:hover:bg-white/5">Log in</Link>
                  <Link to="/join" className="-mx-3 block rounded-lg bg-accent-600 px-3 py-2.5 text-center text-base/7 font-semibold text-white hover:bg-accent-500">Find your church</Link>
                </div>
              </div>
            </div>
          </DialogPanel>
        </Dialog>
      </header>

      <div className="relative isolate px-6 pt-14 lg:px-8">
        <Glow className="-top-40 sm:-top-80" shape="left-[calc(50%-11rem)] rotate-30 sm:left-[calc(50%-30rem)]" />
        <div className="mx-auto max-w-2xl py-32 sm:py-48 lg:py-56">
          <div className="hidden sm:mb-8 sm:flex sm:justify-center">
            <div className="relative rounded-full px-3 py-1 text-sm/6 text-gray-600 ring-1 ring-gray-900/10 hover:ring-gray-900/20 dark:text-gray-400 dark:ring-white/10 dark:hover:ring-white/20">
              New: Kids check-in with printed name labels.{' '}
              <a href="#features" className="font-semibold text-accent-600 dark:text-accent-400"><span aria-hidden="true" className="absolute inset-0" />See features <span aria-hidden="true">&rarr;</span></a>
            </div>
          </div>
          <div className="text-center">
            <h1 className="text-5xl font-semibold tracking-tight text-balance text-gray-900 sm:text-7xl dark:text-white">Every team, every Sunday, in one place</h1>
            <p className="mt-8 text-lg font-medium text-pretty text-gray-500 sm:text-xl/8 dark:text-gray-400">
              Church Hub schedules your volunteers, checks children in safely, and gives your pastors a clear view of every ministry, so Sunday runs smoothly and nobody falls through the cracks.
            </p>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
              <Link to="/join" className="rounded-md bg-accent-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-accent-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600">Find your church</Link>
              <Link to="/start" className="text-sm/6 font-semibold text-gray-900 dark:text-white">Bring your church <span aria-hidden="true">→</span></Link>
            </div>
          </div>
        </div>
        <Glow className="top-[calc(100%-13rem)] sm:top-[calc(100%-30rem)]" shape="left-[calc(50%+3rem)] sm:left-[calc(50%+36rem)]" />
      </div>

      {/* Feature list with a screenshot */}
      <div id="features" className="scroll-mt-8 bg-white py-24 sm:py-32 dark:bg-gray-900">
        <div className="reveal mx-auto max-w-7xl px-6 lg:px-8">
          <div className="mx-auto max-w-2xl sm:text-center">
            <h2 className="text-base/7 font-semibold text-accent-600 dark:text-accent-400">Everything you need</h2>
            <p className="mt-2 text-4xl font-semibold tracking-tight text-pretty text-gray-900 sm:text-5xl sm:text-balance dark:text-white">Your whole church, organized</p>
            <p className="mt-6 text-lg/8 text-gray-600 dark:text-gray-300">From the worship team to the nursery, Church Hub keeps your people, schedules and children’s safety in one secure place that works on any phone, tablet or computer.</p>
          </div>
        </div>
        <div className="reveal relative overflow-hidden pt-16">
          <div className="mx-auto max-w-7xl px-6 lg:px-8">
            <Shot name="dashboard" alt="Church Hub’s pastoral calendar, showing each ministry’s coverage" className="drift-slow mb-[-12%] w-full rounded-xl shadow-2xl ring-1 ring-gray-900/10 dark:ring-white/10" />
            <div aria-hidden="true" className="relative"><div className="absolute -inset-x-20 bottom-0 bg-linear-to-t from-white pt-[7%] dark:from-gray-900" /></div>
          </div>
        </div>
        <div className="reveal mx-auto mt-16 max-w-7xl px-6 sm:mt-20 md:mt-24 lg:px-8">
          <dl className="mx-auto grid max-w-2xl grid-cols-1 gap-x-6 gap-y-10 text-base/7 text-gray-600 sm:grid-cols-2 lg:mx-0 lg:max-w-none lg:grid-cols-3 lg:gap-x-8 lg:gap-y-16 dark:text-gray-400">
            {FEATURES.map((feature) => (
              <div key={feature.name} className="relative pl-9">
                <dt className="inline font-semibold text-gray-900 dark:text-white"><feature.icon aria-hidden="true" className="absolute top-1 left-1 size-5 text-accent-600 dark:text-accent-400" />{feature.name}</dt>{' '}
                <dd className="inline">{feature.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Bento grid */}
      <div id="how" className="scroll-mt-8 bg-gray-50 py-24 sm:py-32 dark:bg-gray-950/40">
        <div className="mx-auto max-w-2xl px-6 lg:max-w-7xl lg:px-8">
          <h2 className="reveal text-center text-base/7 font-semibold text-accent-600 dark:text-accent-400">Built for Sunday</h2>
          <p className="reveal mx-auto mt-2 max-w-lg text-center text-4xl font-semibold tracking-tight text-balance text-gray-950 sm:text-5xl dark:text-white">Made for the people who serve</p>
          <div className="reveal mt-10 grid gap-4 sm:mt-16 lg:grid-cols-3 lg:grid-rows-2">
            <div className="relative lg:row-span-2">
              <div className="absolute inset-px rounded-lg bg-white lg:rounded-l-4xl dark:bg-gray-800" />
              <div className="relative flex h-full flex-col overflow-hidden rounded-[calc(var(--radius-lg)+1px)] lg:rounded-l-[calc(2rem+1px)]">
                <div className="px-8 pt-8 pb-3 sm:px-10 sm:pt-10 sm:pb-0">
                  <p className="mt-2 text-lg font-medium tracking-tight text-gray-950 max-lg:text-center dark:text-white">On every phone</p>
                  <p className="mt-2 max-w-lg text-sm/6 text-gray-600 max-lg:text-center dark:text-gray-400">Volunteers see their dates, confirm or swap with a tap, and get a reminder before each service. Nothing to install.</p>
                </div>
                <div className="@container relative min-h-120 w-full grow max-lg:mx-auto max-lg:max-w-sm">
                  <div className="absolute inset-x-10 top-10 bottom-0 overflow-hidden rounded-t-[12cqw] border-x-[3cqw] border-t-[3cqw] border-gray-700 bg-gray-900 shadow-2xl dark:shadow-none dark:outline dark:outline-white/20">
                    <Shot name="phone" alt="A volunteer’s dates on Church Hub, on a phone" className="size-full object-cover object-top" />
                  </div>
                </div>
              </div>
              <div className="pointer-events-none absolute inset-px rounded-lg shadow-sm outline outline-black/5 lg:rounded-l-4xl dark:outline-white/15" />
            </div>
            <div className="relative max-lg:row-start-1">
              <div className="absolute inset-px rounded-lg bg-white max-lg:rounded-t-4xl dark:bg-gray-800" />
              <div className="relative flex h-full flex-col overflow-hidden rounded-[calc(var(--radius-lg)+1px)] max-lg:rounded-t-[calc(2rem+1px)]">
                <div className="px-8 pt-8 sm:px-10 sm:pt-10">
                  <p className="mt-2 text-lg font-medium tracking-tight text-gray-950 max-lg:text-center dark:text-white">Every ministry at a glance</p>
                  <p className="mt-2 max-w-lg text-sm/6 text-gray-600 max-lg:text-center dark:text-gray-400">Green, yellow or red on each service tells your pastors where people are missing before Sunday comes.</p>
                </div>
                <div className="flex flex-1 items-center justify-center px-8 max-lg:pt-10 max-lg:pb-12 sm:px-10 lg:pb-2">
                  <TeamDots />
                </div>
              </div>
              <div className="pointer-events-none absolute inset-px rounded-lg shadow-sm outline outline-black/5 max-lg:rounded-t-4xl dark:outline-white/15" />
            </div>
            <div className="relative max-lg:row-start-3 lg:col-start-2 lg:row-start-2">
              <div className="absolute inset-px rounded-lg bg-white dark:bg-gray-800" />
              <div className="relative flex h-full flex-col overflow-hidden rounded-[calc(var(--radius-lg)+1px)]">
                <div className="px-8 pt-8 sm:px-10 sm:pt-10">
                  <p className="mt-2 text-lg font-medium tracking-tight text-gray-950 max-lg:text-center dark:text-white">Safe Kids check-in</p>
                  <p className="mt-2 max-w-lg text-sm/6 text-gray-600 max-lg:text-center dark:text-gray-400">Name labels show allergies and care needs, and children only go home with the matching pickup code.</p>
                </div>
                <div className="flex flex-1 items-center justify-center px-8 max-lg:py-6 lg:pb-6">
                  <img alt="A Kids Ministry name label with an allergy warning and a pickup code" src="/home/label.webp" className="drift w-full max-w-xs rounded-lg shadow-lg ring-1 ring-gray-900/10" />
                </div>
              </div>
              <div className="pointer-events-none absolute inset-px rounded-lg shadow-sm outline outline-black/5 dark:outline-white/15" />
            </div>
            <div className="relative lg:row-span-2">
              <div className="absolute inset-px rounded-lg bg-white max-lg:rounded-b-4xl lg:rounded-r-4xl dark:bg-gray-800" />
              <div className="relative flex h-full flex-col overflow-hidden rounded-[calc(var(--radius-lg)+1px)] max-lg:rounded-b-[calc(2rem+1px)] lg:rounded-r-[calc(2rem+1px)]">
                <div className="px-8 pt-8 pb-3 sm:px-10 sm:pt-10 sm:pb-0">
                  <p className="mt-2 text-lg font-medium tracking-tight text-gray-950 max-lg:text-center dark:text-white">Live classroom board</p>
                  <p className="mt-2 max-w-lg text-sm/6 text-gray-600 max-lg:text-center dark:text-gray-400">See every room’s headcount against capacity as families arrive, with each child’s needs a tap away.</p>
                </div>
                <div className="relative min-h-120 w-full grow">
                  <div className="absolute top-10 right-0 bottom-0 left-10 overflow-hidden rounded-tl-xl bg-gray-900 shadow-2xl outline outline-white/10 dark:bg-gray-900/60 dark:shadow-none">
                    <div className="flex bg-gray-900 outline outline-white/5">
                      <div className="-mb-px flex text-sm/6 font-medium text-gray-400">
                        <div className="border-r border-b border-r-white/10 border-b-white/20 bg-white/5 px-4 py-2 text-white">Live board</div>
                        <div className="border-r border-gray-600/10 px-4 py-2">Rooms</div>
                      </div>
                    </div>
                    <img alt="The Kids live board, with children per room against capacity" src="/home/board-dark.webp" className="w-full object-cover object-left-top" />
                  </div>
                </div>
              </div>
              <div className="pointer-events-none absolute inset-px rounded-lg shadow-sm outline outline-black/5 max-lg:rounded-b-4xl lg:rounded-r-4xl dark:outline-white/15" />
            </div>
          </div>
          <ol className="reveal mx-auto mt-20 grid max-w-4xl gap-8 sm:grid-cols-3">
            {[['Find your church', 'Enter your church’s zip code and choose it.'], ['Create your profile', 'Your name, mobile number and a password.'], ['Get approved', 'A leader at your church lets you in, and you’re on your team.']].map(([t, d], i) => (
              <li key={t} className="grid justify-items-center gap-2 text-center">
                <span className="grid size-10 place-items-center rounded-full bg-accent-600 font-semibold text-white shadow-lg shadow-accent-600/25">{i + 1}</span>
                <p className="font-semibold text-gray-900 dark:text-white">{t}</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Pricing */}
      <div id="pricing" className="relative isolate scroll-mt-8 bg-white py-24 sm:py-32 dark:bg-gray-900">
        <Glow className="-top-3 sm:-top-40" shape="left-1/2 sm:left-[calc(50%-20rem)]" />
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="reveal mx-auto max-w-4xl sm:text-center">
            <h2 className="text-base/7 font-semibold text-accent-600 dark:text-accent-400">Pricing</h2>
            <p className="mt-2 text-5xl font-semibold tracking-tight text-pretty text-gray-900 sm:text-6xl sm:text-balance dark:text-white">One simple price for your church</p>
          </div>
          <p className="reveal mx-auto mt-6 max-w-2xl text-lg font-medium text-pretty text-gray-600 sm:text-center sm:text-xl/8 dark:text-gray-400">
            Every plan includes every feature and unlimited volunteers. Choose the one that fits your church’s size.
          </p>
          <div className="reveal mt-20 flow-root">
            <div className="isolate -mt-16 grid max-w-sm grid-cols-1 gap-y-16 divide-y divide-gray-100 sm:mx-auto lg:-mx-8 lg:mt-0 lg:max-w-none lg:grid-cols-3 lg:divide-x lg:divide-y-0 xl:-mx-4 dark:divide-white/10">
              {TIERS.map((tier: Tier) => (
                <div key={tier.id} className="pt-16 lg:px-8 lg:pt-0 xl:px-14">
                  <h3 id={`tier-${tier.id}`} className="text-base/7 font-semibold text-gray-900 dark:text-white">{tier.name}</h3>
                  <p className="mt-6 flex items-baseline gap-x-1">
                    <span className="text-5xl font-semibold tracking-tight text-gray-900 dark:text-white">${tier.price}</span>
                    <span className="text-sm/6 font-semibold text-gray-600 dark:text-gray-400">/month</span>
                  </p>
                  <p className="mt-3 text-sm/6 text-gray-500 dark:text-gray-400">No payment taken at sign-up</p>
                  <Link to="/start" aria-describedby={`tier-${tier.id}`} className="mt-10 block rounded-md bg-accent-600 px-3 py-2 text-center text-sm/6 font-semibold text-white shadow-xs hover:bg-accent-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 dark:bg-accent-500 dark:shadow-none dark:hover:bg-accent-400">
                    Start with {tier.name}
                  </Link>
                  <p className="mt-10 text-sm/6 font-semibold text-gray-900 dark:text-white">{tier.blurb}</p>
                  <ul role="list" className="mt-6 space-y-3 text-sm/6 text-gray-600 dark:text-gray-300">
                    {INCLUDED.map((feature) => (
                      <li key={feature} className="flex gap-x-3"><CheckCircleIcon aria-hidden="true" className="h-6 w-5 flex-none text-accent-600 dark:text-accent-400" />{feature}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-16 text-center text-sm text-gray-500 dark:text-gray-400">We’ll contact you after you sign up to set up billing.</p>
        </div>
      </div>

      {/* Closing call to action */}
      <div className="px-6 pb-24 sm:pb-32 lg:px-8">
        <div className="reveal relative isolate mx-auto max-w-7xl overflow-hidden rounded-3xl bg-gray-900 px-6 py-20 text-center shadow-2xl sm:px-16 dark:bg-white/5 dark:ring-1 dark:ring-white/10">
          <h2 className="text-4xl font-semibold tracking-tight text-balance text-white sm:text-5xl">Ready for a smoother Sunday?</h2>
          <p className="mx-auto mt-6 max-w-xl text-lg/8 text-pretty text-gray-300">Find your church to join your team, or bring your church to Church Hub in a few minutes.</p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
            <Link to="/join" className="rounded-md bg-white px-3.5 py-2.5 text-sm font-semibold text-gray-900 shadow-xs hover:bg-gray-100">Find your church</Link>
            <Link to="/start" className="text-sm/6 font-semibold text-white">Bring your church <span aria-hidden="true">→</span></Link>
          </div>
          <svg viewBox="0 0 1024 1024" aria-hidden="true" className="aurora absolute top-1/2 left-1/2 -z-10 size-256 -translate-x-1/2 mask-[radial-gradient(closest-side,white,transparent)]">
            <circle r={512} cx={512} cy={512} fill="url(#cta-glow)" fillOpacity="0.7" />
            <defs><radialGradient id="cta-glow"><stop stopColor="var(--color-accent-400)" /><stop offset={1} stopColor="#22d3ee" /></radialGradient></defs>
          </svg>
        </div>
      </div>
    </div>
  );
}

/** A month of services with each ministry's coverage, drawn as dots: green covered, yellow nearly, red short. */
function TeamDots() {
  const tone = ['bg-emerald-500', 'bg-emerald-500', 'bg-amber-400', 'bg-emerald-500', 'bg-rose-500', 'bg-emerald-500', 'bg-amber-400'];
  const days = Array.from({ length: 28 }, (_, i) => i);
  const service = (d: number) => [0, 6, 7, 13, 14, 20, 21, 27].includes(d);
  return (
    <div className="grid w-full max-w-xs grid-cols-7 gap-1.5" aria-hidden="true">
      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="text-center text-[10px] font-semibold text-gray-400">{d}</span>)}
      {days.map((d) => (
        <span key={d} className={`grid aspect-square content-between rounded-md p-1 text-[9px] font-medium ${service(d) ? 'bg-accent-50 text-accent-700 ring-1 ring-accent-600/15 dark:bg-accent-400/10 dark:text-accent-300' : 'text-gray-400'}`} style={{ '--i': d } as CSSProperties}>
          {d + 1}
          {service(d) && <span className="flex gap-0.5">{[0, 1, 2].map((k) => <span key={k} className={`size-1.5 rounded-full ${tone[(d + k * 3) % tone.length]}`} />)}</span>}
        </span>
      ))}
    </div>
  );
}
