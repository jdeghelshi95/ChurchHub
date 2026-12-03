import { TeamNeeds } from '@/features/calendar/TeamNeeds';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Stat, StatGrid } from '@/components/ui/Stat';
import { dayName, setupAt, today } from '@/lib/dates';
import { ROLES, teamOf } from '@/lib/roles';
import { useLeaderData } from '@/features/leader/LeaderContext';
import { SlotRow, SlotSelect } from '@/features/leader/components/common';

/**
 * Diaconado: ushers, greeters, offering and communion. Its roles live in the same month schedule as
 * Production, so volunteers confirm their dates the same way and nobody is booked twice on one day.
 */
export function DiaconadoPage() {
  const { data, sel, isAdmin } = useLeaderData();
  const now = today();
  const services = sel.allServices().filter((s) => s.date >= now && ROLES.some((r) => r in s.slots && teamOf(r) === 'diaconado')).sort((a, b) => a.date.localeCompare(b.date));
  const team = data.people.filter((p) => Object.keys(p.roles).some((g) => ['Usher', 'Greeter', 'Offering', 'Communion'].includes(g)));
  let ok = 0, wait = 0, short = 0;
  for (const s of services) {
    const t = sel.teamDay(s.date, 'diaconado');
    ok += t.ok; wait += t.wait; short += t.open + t.cant;
  }
  return (
    <>
      <PageHeader title="Diaconado" description="Ushers, greeters, offering and communion at each upcoming service. Volunteers confirm their dates on their own page, just like Production." />
      <TeamNeeds team="diaconado" />
      <StatGrid>
        <Stat label="Upcoming services" value={services.length} />
        <Stat label="Confirmed" value={ok} />
        <Stat label="Waiting on replies" value={wait} />
        <Stat label="Missing people" value={short} />
      </StatGrid>
      {services.map((s) => {
        const t = sel.teamDay(s.date, 'diaconado');
        return (
          <Card key={s.date} title={dayName(s.date)} description={`Setup ${setupAt(s.date)}`} aside={<Badge tone={t.tone} dot>{t.open + t.cant ? `${t.open + t.cant} missing` : t.wait ? `${t.wait} waiting` : 'All confirmed'}</Badge>}>
            <div className="grid gap-1.5">
              {ROLES.filter((r) => r in s.slots && teamOf(r) === 'diaconado').map((r) => {
                const st = sel.slotStatus(s, r);
                return (
                  <SlotRow key={r} role={r} status={<Badge tone={st.tone} dot>{st.label}</Badge>}>
                    {isAdmin ? <SlotSelect service={s} role={r} /> : <span className="text-sm">{sel.nameOf(s.slots[r]) || 'Open'}</span>}
                  </SlotRow>
                );
              })}
            </div>
          </Card>
        );
      })}
      {!services.length && <Card><Empty>No upcoming services yet. Months are created on the Production schedule.</Empty></Card>}
      <Card title="Team" description={`${team.length} volunteer${team.length === 1 ? '' : 's'} with a Diaconado role.`} aside={isAdmin ? <Link to="/leader/roles" className="text-sm font-semibold text-accent-600 hover:underline">Manage roles</Link> : undefined}>
        <div className="flex flex-wrap gap-1.5">
          {team.map((p) => <Badge key={p.id} tone="n" className="text-[13px]">{p.name}</Badge>)}
        </div>
        {!team.length && <Empty>Nobody has a Diaconado role yet. Add Usher, Greeter, Offering or Communion on the Roles page.</Empty>}
      </Card>
    </>
  );
}
