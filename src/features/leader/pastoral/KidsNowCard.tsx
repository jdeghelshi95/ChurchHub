import { Link } from 'react-router';
import { Card } from '@/components/ui/Card';
import { TeamIcon } from '@/components/ui/icons';
import { LiveBoard, useLive } from '@/features/kids/stations/LiveBoard';

/**
 * Live Kids Ministry counts on the pastoral overview. It only appears on service days, once someone
 * has checked in, and only for people allowed to see it.
 */
export function KidsNowCard() {
  const { data } = useLive(15_000);
  if (!data || !data.totals.in) return null;
  return (
    <Card
      title={<span className="flex items-center gap-2"><TeamIcon team="kids" className="size-5 text-fuchsia-500" />Kids right now</span>}
      description={`${data.totals.here} here now in ${data.rooms.filter((r) => r.here).length} classes · ${data.totals.out} picked up`}
      aside={<Link to="/station/board" className="text-sm font-semibold text-accent-600 hover:underline">Open live board</Link>}
    >
      <LiveBoard data={data} compact />
    </Card>
  );
}
