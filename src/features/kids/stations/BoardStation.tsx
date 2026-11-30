import { Link } from 'react-router';
import { Card, Empty, PageHeader } from '@/components/ui/Card';
import { Loading } from '@/features/member/MemberPage';
import { hasStaffAuth } from '@/lib/session';
import { LiveBoard, useLive } from './LiveBoard';
import { StationFrame } from './StationFrame';

/** The live board, full screen, for a TV in the hallway or the leader's tablet. Supervisors can open it too. */
export function BoardStation() {
  const { data, error } = useLive();
  if (!hasStaffAuth()) return <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-4"><Card title="Live board" description="Sign in on this device first."><Link to="/signin" className="text-sm font-semibold text-accent-600">Sign in</Link></Card></div>;
  if (!data) return error ? <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-4"><Card title="Live board" description={error} /></div> : <Loading />;
  return <StationFrame title="Live board" wide><LiveBoard data={data} big /></StationFrame>;
}

/** The live board inside the Kids dashboard. */
export function LivePage() {
  const { data, error } = useLive();
  return (
    <>
      <PageHeader title="Live board" description="How many children are in each class right now. It updates by itself every few seconds." actions={<Link to="/station/board" className="rounded-xl px-3 py-2 text-sm font-semibold text-accent-600 hover:bg-accent-50 dark:hover:bg-white/5">Open full screen</Link>} />
      {data ? <LiveBoard data={data} /> : error ? <Card><Empty>{error}</Empty></Card> : <Card><Empty>Loading…</Empty></Card>}
    </>
  );
}
