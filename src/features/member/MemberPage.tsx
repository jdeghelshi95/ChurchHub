import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Card, Empty } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Segmented';
import { SignOutIcon, TeamIcon, UserIcon } from '@/components/ui/icons';
import { parentToken } from '@/lib/session';
import { EncounterSignUp, GrowthPath, MyDetails } from './components/GrowthCards';
import { accountApi, type Entered } from '@/features/account/accountApi';
import { memberToken } from '@/lib/storage';
import { ThemePicker } from '@/components/ThemePicker';
import { dayName } from '@/lib/dates';
import { today } from '@/lib/dates';
import { key } from '@/lib/roles';
import { EmailSignIn, GoSignIn } from '@/features/auth/EmailSignIn';
import { storage } from '@/lib/storage';
import { HomePage } from '@/features/home/HomePage';
import { MonthAgenda } from './components/MonthAgenda';
import { useMember } from './MemberContext';
import { memberApi } from './memberApi';
import { AvailabilityCalendar } from './components/AvailabilityCalendar';
import { Lineup } from './components/Lineup';
import { MyDateCard } from './components/MyDateCard';
import { MyGuides, PasswordCard, ShirtPicker } from './components/ProfileCards';
import { ServingTeams } from './components/ServingTeams';

/** The volunteer's home: their dates, the lineup, days they can serve, and guides. */
export function MemberPage() {
  const { data, token, loading, signOut, message } = useMember();
  const [tab, setTab] = useState<Tab>('home');
  // Schedules and guides stay hidden until someone is on a team.
  const onTeam = !!data && (data.teams?.some((t) => t.joined) || data.months.some((m) => m.services.some((s) => Object.values(s.slots).some((v) => v.me))));
  // Someone new, not on any team yet, starts on Serving to pick their teams.
  const [opened, setOpened] = useState(false);
  useEffect(() => { if (data && !opened) { setOpened(true); if (!onTeam && !data.access && !data.home?.parent && !data.home?.pastor && !data.teams?.some((t) => t.requested)) setTab('serving'); } }, [data, opened, onTeam]);
  useEffect(() => { if (!onTeam && (tab === 'schedule' || tab === 'guides')) setTab('home'); }, [onTeam, tab]);
  // Signed out, the home page explains ChurchOps; a sign-in that just expired goes straight back to signing in.
  if (!token || (!data && !loading)) return message ? <GoSignIn message={message} /> : <HomePage />;
  if (!data) return <Loading />;

  const mine = data.months.flatMap((m) => m.services.flatMap((s) => Object.entries(s.slots).filter(([, v]) => v.me).map(([role]) => ({ date: s.date, role }))));
  const upcoming = mine.filter((x) => x.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  const replied = upcoming.filter((x) => data.answers[key(x.date, x.role)] || data.off[x.date]).length;


  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 pt-4 pb-16">
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">{[data.access === 'admin' ? 'Admin' : data.access ? 'Supervisor' : '', data.home?.pastor ? 'Pastor' : '', data.home?.finance ? 'Finance Admin' : '', data.home?.cellLeader ? 'Cell Leader' : '', onTeam ? 'Volunteer' : '', data.home?.parent ? 'Parent' : ''].filter(Boolean).join(' · ') || 'Member'}</p>
          <h1 className="truncate text-xl font-semibold tracking-tight text-gray-900 dark:text-white">{data.me.name}</h1>
        </div>
        <ThemePicker save={(t) => memberApi.setTheme(token, t)} />
        <button type="button" aria-label="Sign out" title="Sign out" onClick={() => signOut()} className="grid size-10 place-items-center rounded-full text-gray-600 transition hover:bg-gray-900/5 dark:text-gray-300 dark:hover:bg-white/10"><SignOutIcon /></button>
      </header>

      {(data.access || data.kids || data.band) && (
        <nav aria-label="My ministries" className="flex flex-wrap gap-2">
          {data.access && <Link to="/leader" className="inline-flex items-center gap-2 rounded-xl bg-accent-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-accent-500"><TeamIcon team="production" className="size-4.5" />Team dashboard</Link>}
          {data.kids && <Link to="/kids" className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-gray-300 hover:bg-gray-50 dark:bg-white/10 dark:text-white dark:ring-white/10"><TeamIcon team="kids" className="size-4.5" />Kids Ministry</Link>}
          {data.band && <Link to="/band" className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-gray-300 hover:bg-gray-50 dark:bg-white/10 dark:text-white dark:ring-white/10"><TeamIcon team="band" className="size-4.5" />Band</Link>}
        </nav>
      )}


      <Segmented label="View" value={tab} onChange={setTab} options={[{ value: 'home', label: 'Home' }, ...(onTeam ? [{ value: 'schedule' as Tab, label: 'My schedule' }] : []), { value: 'serving', label: 'Serving' }, ...(onTeam ? [{ value: 'guides' as Tab, label: 'Guides' }] : []), { value: 'profile', label: 'Profile' }]} />

      <div key={tab} className="stagger grid gap-5">
        {tab === 'home' ? <HomeTab next={upcoming[0]} onTeam={onTeam} go={setTab} /> : tab === 'profile' ? (
          <>
            <GrowthPath />
            <EncounterSignUp />
            <MyDetails />
            <ShirtPicker />
            <PasswordCard />
          </>
        ) : tab === 'serving' ? <ServingTeams /> : tab === 'guides' ? <MyGuides /> : (
          <>
            {!data.shirt && <ShirtPicker />}
            {data.other.length > 0 && (
              <Card title="My other ministries" description="Dates you serve outside Production. You won’t be scheduled in two places on the same day.">
                <ul className="divide-y divide-gray-100 dark:divide-white/5">
                  {data.other.map((x) => <li key={x.date + x.what} className="flex flex-wrap items-center justify-between gap-2 py-2.5"><span className="text-sm font-medium">{dayName(x.date)}</span><Badge tone="g">{x.what}</Badge></li>)}
                </ul>
              </Card>
            )}
            {!data.months.length ? (
              <Card title="No schedule posted yet"><Empty>Check back once your leader posts the next month.</Empty></Card>
            ) : (
              <>
                <Card title="My dates" aside={upcoming.length ? <Badge tone={replied === upcoming.length ? 'g' : 'y'} dot>{replied} of {upcoming.length} answered</Badge> : null}>
                  {upcoming.length ? upcoming.map((x) => <MyDateCard key={key(x.date, x.role)} date={x.date} role={x.role} />) : <Empty>You have no upcoming dates.</Empty>}
                </Card>
                <MonthAgenda months={data.months} />
                <Lineup months={data.months} />
              </>
            )}
            <AvailabilityCalendar />
          </>
        )}
      </div>
    </div>
  );
}

/** Saves the family's sign-in from a fresh "enter" without disturbing the volunteer sign-in already here. */
function openChurchKeepingMember(e: Entered) {
  if (e.parentToken) parentToken.set(e.parentToken);
  if (e.token) memberToken.set(e.token);
}

type Tab = 'home' | 'schedule' | 'serving' | 'guides' | 'profile';

/** The home screen: only what applies to this person. Kids check-in first, then serving, giving and profile. */
function HomeTab({ next, onTeam, go }: { next?: { date: string; role: string }; onTeam: boolean; go: (t: Tab) => void }) {
  const { data, token, patch } = useMember();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!data) return null;
  const unread = data.notifications?.filter((n) => n.unread).length || 0;
  const isParent = !!parentToken.get();
  // Kids check-in: a parent goes straight in; anyone else starts their family first.
  const kids = async () => {
    if (isParent) return location.assign('/parent');
    setBusy(true);
    try { openChurchKeepingMember(await accountApi.startFamily()); location.assign('/parent'); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const tile = 'flex items-center gap-4 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-gray-900/5 transition hover:shadow-md dark:bg-gray-900 dark:ring-white/10';
  return (
    <>
      <button type="button" disabled={busy} onClick={kids} className="group relative flex items-center gap-4 overflow-hidden rounded-3xl bg-linear-to-br from-pink-500 to-rose-600 p-5 text-left text-white shadow-lg shadow-rose-500/30 transition active:scale-[.98] disabled:opacity-70">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20"><TeamIcon team="kids" className="size-8" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold">Kids check-in</span>
          <span className="block text-sm text-white/85">{isParent ? 'Check your children in and see their pickup pass.' : 'Add your children to check them in.'}</span>
        </span>
        <span aria-hidden="true" className="text-2xl transition group-hover:translate-x-1">→</span>
      </button>
      {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
      {!!data.notifications?.length && (
        <section aria-label="Notifications" className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-gray-900/5 dark:bg-gray-900 dark:ring-white/10">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold text-gray-900 dark:text-white">Notifications{unread ? ` (${unread} new)` : ''}</h2>
            {!!unread && <button type="button" className="text-sm font-semibold text-accent-600 dark:text-accent-300" onClick={async () => patch(await memberApi.readNotifications(token!))}>Mark as read</button>}
          </div>
          <ul className="mt-2 grid gap-2">
            {data.notifications.slice(0, 5).map((n) => <li key={n.id} className={`flex gap-2 text-sm ${n.unread ? 'font-medium text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'}`}><span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${n.unread ? 'bg-rose-500' : 'bg-gray-300 dark:bg-white/20'}`} />{n.body}</li>)}
          </ul>
        </section>
      )}
      {data.home?.cellLeader && (
        <Link to="/leading" className={tile}>
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-violet-100 text-xl dark:bg-violet-400/15">🏠</span>
          <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900 dark:text-white">Leadership Panel</span>
            <span className="block text-sm text-gray-500 dark:text-gray-400">This week’s sermon, your cell and its report.</span></span>
        </Link>
      )}
      {data.home?.canMark && (
        <Link to="/roll" className={tile}>
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-amber-100 text-xl dark:bg-amber-400/15">📋</span>
          <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900 dark:text-white">Take attendance</span>
            <span className="block text-sm text-gray-500 dark:text-gray-400">Mark who is at the service you’re serving.</span></span>
        </Link>
      )}
      {onTeam ? (
        <button type="button" onClick={() => go('schedule')} className={tile}>
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-100 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300"><TeamIcon team="production" className="size-6" /></span>
          <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900 dark:text-white">My schedule</span>
            <span className="block text-sm text-gray-500 dark:text-gray-400">{next ? `Next: ${dayName(next.date)} · ${next.role}` : 'No upcoming dates.'}</span></span>
        </button>
      ) : (
        <button type="button" onClick={() => go('serving')} className={tile}>
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-100 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300"><TeamIcon team="production" className="size-6" /></span>
          <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900 dark:text-white">Serve on a team</span>
            <span className="block text-sm text-gray-500 dark:text-gray-400">{data.teams?.some((t) => t.requested) ? 'Your request is waiting for a leader.' : 'Ask to join a team. Your schedule and guides appear once you’re on one.'}</span></span>
        </button>
      )}
      <Link to="/giving" className={tile}>
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-100 text-xl dark:bg-emerald-400/15">💝</span>
        <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900 dark:text-white">Giving</span>
          <span className="block text-sm text-gray-500 dark:text-gray-400">Your giving history and yearly statement.</span></span>
      </Link>
      {data.home?.finance && (
        <Link to="/finance" className={tile}>
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-100 text-xl dark:bg-emerald-400/15">📒</span>
          <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900 dark:text-white">Finance</span>
            <span className="block text-sm text-gray-500 dark:text-gray-400">Record gifts and see the church’s giving.</span></span>
        </Link>
      )}
      <button type="button" onClick={() => go('profile')} className={tile}>
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300"><UserIcon className="size-6" /></span>
        <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900 dark:text-white">My profile</span>
          <span className="block text-sm text-gray-500 dark:text-gray-400">Password and details.</span></span>
      </button>
    </>
  );
}

export function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <div className="size-8 animate-spin rounded-full border-2 border-accent-200 border-t-accent-600" aria-label="Loading" role="status" />
    </div>
  );
}

/** The sign-in page, for everyone. Someone already signed in goes to their home. */
export function SignInPage() {
  const { data, token } = useMember();
  const next = new URLSearchParams(location.search).get('next') || '';
  const [message] = useState(() => { const m = storage.get('signInMessage', sessionStorage) || ''; storage.remove('signInMessage', sessionStorage); return m; });
  if (token && data) return <Navigate to="/" replace />;
  return <EmailSignIn message={message} next={next.startsWith('/') && !next.startsWith('/signin') ? next : ''} />;
}
