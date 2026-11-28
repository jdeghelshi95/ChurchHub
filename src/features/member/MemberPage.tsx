import { useState } from 'react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Segmented } from '@/components/ui/Segmented';
import { AlertIcon, ChurchIcon } from '@/components/ui/icons';
import { today } from '@/lib/dates';
import { key } from '@/lib/roles';
import { MemberSignIn } from '@/features/auth/MemberSignIn';
import { useMember } from './MemberContext';
import { AvailabilityCalendar } from './components/AvailabilityCalendar';
import { Lineup } from './components/Lineup';
import { MyDateCard } from './components/MyDateCard';
import { MyGuides, ShirtPicker, UsernameCard } from './components/ProfileCards';

/** The volunteer's home: their dates, the lineup, days they can serve, and guides. */
export function MemberPage() {
  const { data, token, loading, signOut } = useMember();
  const [tab, setTab] = useState<'schedule' | 'guides'>('schedule');
  if (!token || (!data && !loading)) return <MemberSignIn />;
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
        <span className="grid size-11 place-items-center rounded-2xl bg-linear-to-br from-indigo-500 via-violet-500 to-sky-400 text-white shadow-md shadow-indigo-500/30"><ChurchIcon /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Church Hub</p>
          <h1 className="truncate text-xl font-semibold tracking-tight text-gray-900 dark:text-white">{data.me.name}</h1>
        </div>
        {data.access && <Link to="/leader" className="rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500">Team dashboard</Link>}
        <Button variant="ghost" size="sm" onClick={() => signOut()}>Sign out</Button>
      </header>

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
            {!data.months.length ? (
              <Card title="No schedule posted yet"><Empty>Check back once your leader posts the next month.</Empty></Card>
            ) : (
              <>
                <Card title="My dates" aside={upcoming.length ? <Badge tone={replied === upcoming.length ? 'g' : 'y'} dot>{replied} of {upcoming.length} answered</Badge> : null}>
                  {upcoming.length ? upcoming.map((x) => <MyDateCard key={key(x.date, x.role)} date={x.date} role={x.role} />) : <Empty>You have no upcoming dates.</Empty>}
                </Card>
                <Lineup months={data.months} />
              </>
            )}
            <AvailabilityCalendar />
            {data.shirt && <ShirtPicker />}
            <UsernameCard id="username" />
          </>
        )}
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <div className="size-8 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" aria-label="Loading" role="status" />
    </div>
  );
}
