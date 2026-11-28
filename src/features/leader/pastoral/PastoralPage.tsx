import { useState } from 'react';
import { Card, Empty } from '@/components/ui/Card';
import { thisMonth, today } from '@/lib/dates';
import { TEAMS, type TeamId } from '@/lib/roles';
import { useLeaderData } from '../LeaderContext';
import { DayAgenda } from './DayAgenda';
import { OverviewHero } from './OverviewHero';
import { TeamCalendar } from './TeamCalendar';
import { TeamCards } from './TeamCards';

/** How every ministry team is doing, on one page. */
export function PastoralPage() {
  const { data, sel } = useLeaderData();
  const [month, setMonth] = useState(thisMonth());
  const [filter, setFilter] = useState<TeamId | ''>('');
  const [picked, setPicked] = useState<string | null>(null);
  const now = today();

  const totals = sel.teamTotals();
  let upcoming = 0, covered = 0, missing = 0;
  for (const s of sel.allServices()) {
    if (s.date < now) continue;
    const tones = TEAMS.map((t) => sel.teamDay(s, t.id as TeamId)).filter((t) => t.n).map((t) => t.tone);
    if (!tones.length) continue;
    upcoming++;
    if (tones.every((t) => t === 'g')) covered++;
    if (tones.some((t) => t === 'o' || t === 'r')) missing++;
  }
  const seen = Object.values(totals).reduce((a, o) => [a[0] + o.P + o.T, a[1] + o.P + o.T + o.M], [0, 0]);

  // Show the picked day if it is in this month, else today or the month's next service, else its last.
  const days = sel.allServices().filter((s) => s.date.startsWith(month) && TEAMS.some((t) => (!filter || t.id === filter) && sel.teamDay(s, t.id as TeamId).n)).map((s) => s.date).sort();
  const selected = picked && days.includes(picked) ? picked : days.find((d) => d >= now) || days[days.length - 1] || null;
  const service = selected ? sel.serviceOn(selected) : undefined;

  return (
    <>
      <OverviewHero upcoming={upcoming} covered={covered} missing={missing} showUp={seen[1] ? Math.round((seen[0] / seen[1]) * 100) : null} />
      <TeamCards totals={totals} filter={filter} onFilter={setFilter} />
      <Card>
        <TeamCalendar sel={sel} month={month} onMonth={(m) => { setMonth(m); setPicked(null); }} filter={filter} onFilter={setFilter} selected={selected} onSelect={setPicked} />
        {service ? <DayAgenda sel={sel} service={service} filter={filter} attendance={data.attendance} /> : <Empty>No services this month.</Empty>}
      </Card>
    </>
  );
}
