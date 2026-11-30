import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Segmented';
import { AlertIcon, ChurchIcon, SignOutIcon, TeamIcon } from '@/components/ui/icons';
import { ThemePicker } from '@/components/ThemePicker';
import { dayName } from '@/lib/dates';
import { today } from '@/lib/dates';
import { key } from '@/lib/roles';
import { MemberSignIn } from '@/features/auth/MemberSignIn';
import { HomePage } from '@/features/home/HomePage';
import { MonthAgenda } from './components/MonthAgenda';
import { useMember } from './MemberContext';
import { memberApi } from './memberApi';
import { AvailabilityCalendar } from './components/AvailabilityCalendar';
import { Lineup } from './components/Lineup';
import { MyDateCard } from './components/MyDateCard';
import { MyGuides, PasswordCard, ShirtPicker, UsernameCard } from './components/ProfileCards';

/** The volunteer's home: their dates, the lineup, days they can serve, and guides. */
export function MemberPage() {
  const { data, token, loading, signOut, message } = useMember();
  const [tab, setTab] = useState<'schedule' | 'guides'>('schedule');
  // Signed out, the home page explains Church Hub; a sign-in that just expired goes straight back to signing in.
  if (!token || (!data && !loading)) return message ? <MemberSignIn /> : <HomePage />;
  if (!data) return <Loading />;

  const mine = data.months.flatMap((m) => m.services.flatMap((s) => Object.entries(s.slots).filter(([, v]) => v.me).map(([role]) => ({ date: s.date, role }))));
  const upcoming = mine.filter((x) => x.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  const replied = upcoming.filter((x) => data.answers[key(x.date, x.role)] || data.off[x.date]).length;
  const goToUsername = () => {
    setTab('schedule');
    requestAnimationFrame(() => {
      document.getElementById('username')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('username-input')?.focus({ preventScroll: true });
    });
  };

  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 pt-4 pb-16">
      <header className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-linear-to-br from-accent-400 via-accent-600 to-accent-800 text-white shadow-md shadow-accent-500/30"><ChurchIcon /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Church Hub</p>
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

      {!data.username && (
        <div role="alert" className="sticky top-2 z-20 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 shadow-lg ring-1 ring-amber-600/20 dark:bg-amber-400/15 dark:text-amber-100">
          <AlertIcon className="size-5 shrink-0" />
          <span className="min-w-40 flex-1">You don’t have a username yet. Create one to sign in more easily.</span>
          <Button size="sm" variant="primary" className="bg-amber-600 hover:bg-amber-500" onClick={goToUsername}>Create username</Button>
        </div>
      )}

      <Segmented label="View" value={tab} onChange={setTab} options={[{ value: 'schedule', label: 'My schedule' }, { value: 'guides', label: 'Guides' }]} />

      <div key={tab} className="stagger grid gap-5">
        {tab === 'guides' ? <MyGuides /> : (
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
            {data.shirt && <ShirtPicker />}
            <UsernameCard id="username" />
            <PasswordCard />
          </>
        )}
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <div className="size-8 animate-spin rounded-full border-2 border-accent-200 border-t-accent-600" aria-label="Loading" role="status" />
    </div>
  );
}

/** The sign-in page. Once signed in, it goes to the volunteer's home. */
export function SignInPage() {
  const { data, token } = useMember();
  if (token && data) return <Navigate to="/" replace />;
  return <MemberSignIn />;
}
