import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Card } from '@/components/ui/Card';
import { Loading } from '@/features/member/MemberPage';
import { KidsProvider, useKidsRaw } from '../staff/KidsContext';
import { PickupPanel } from '../staff/components/PickupPanel';
import { DeskPage } from '../staff/pages/DeskPage';
import { StationPage } from '../staff/pages/StationPage';
import { StationFrame } from './StationFrame';

/** Stations a volunteer runs. They load the Kids Team's data, so they need a signed-in team member. */
function Staffed({ title, children }: { title: string; children: ReactNode }) {
  return <KidsProvider><Gate title={title}>{children}</Gate></KidsProvider>;
}
function Gate({ title, children }: { title: string; children: ReactNode }) {
  const { data, error } = useKidsRaw();
  if (!data) {
    if (!error) return <Loading />;
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-4">
        <Card title={title} description={error}><Link to="/" className="text-sm font-semibold text-accent-600">Sign in</Link></Card>
      </div>
    );
  }
  return <StationFrame title={title}><div className="stagger grid gap-5">{children}</div></StationFrame>;
}

/** A volunteer at a table helps families find their profile, check in and get labels. */
export const DeskStation = () => <Staffed title="Check-in desk"><DeskPage /></Staffed>;
/** A volunteer at the door releases children only when the parent's code matches. */
export const PickupStation = () => <Staffed title="Pickup"><PickupPanel big /></Staffed>;
/** The computer with the label printer, printing every check-in on its own. */
export const PrintStation = () => <Staffed title="Print station"><StationPage /></Staffed>;
