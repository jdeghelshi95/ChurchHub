import type { SVGProps } from 'react';
import type { TeamId } from '@/lib/roles';

type IconProps = SVGProps<SVGSVGElement> & { className?: string };
const make = (paths: React.ReactNode, viewBox = '0 0 20 20', strokeWidth = 1.7) =>
  function Icon({ className = 'size-5', ...rest }: IconProps) {
    return (
      <svg className={className} viewBox={viewBox} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
        {paths}
      </svg>
    );
  };

export const CheckIcon = make(<path d="M4 10.5 8 14.5 16 5.5" />, undefined, 2.2);
export const XIcon = make(<path d="M5 5l10 10M15 5 5 15" />, undefined, 2.2);
export const ArrowRightIcon = make(<path d="M3 10h13M11 5l5 5-5 5" />, undefined, 2);
export const ChevronLeftIcon = make(<path d="M12 4.5 6.5 10l5.5 5.5" />, undefined, 2);
export const ChevronRightIcon = make(<path d="m8 4.5 5.5 5.5L8 15.5" />, undefined, 2);
export const ChevronDownIcon = make(<path d="m5 7.5 5 5 5-5" />, undefined, 2);
export const RefreshIcon = make(<path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6M16.5 3.5v3.5H13" />);
export const AlertIcon = make(<path d="M10 3 2 17h16zM10 8.5v3.5M10 14.6v.01" />, undefined, 2);
export const ChurchIcon = make(<path d="M10 2.5v4M8 4.5h4M4 17.5V10l6-3.5 6 3.5v7.5M8.5 17.5v-3.5a1.5 1.5 0 0 1 3 0v3.5M2.5 17.5h15" />);
export const OverviewIcon = make(<path d="M3 3h5.5v5.5H3zM11.5 3H17v5.5h-5.5zM3 11.5h5.5V17H3zM11.5 11.5H17V17h-5.5z" />);
export const CalendarIcon = make(<><rect x="3" y="4.5" width="14" height="12.5" rx="2" /><path d="M3 8.5h14M7 2.5v4M13 2.5v4" /></>);
export const ClipboardIcon = make(<><path d="M7 3.5h6v2.5H7z" /><path d="M13 4.5h2a1 1 0 0 1 1 1V17a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1h2" /><path d="m7.5 12 2 2 3.5-4" /></>);
export const CogIcon = make(<><circle cx="10" cy="10" r="2.6" /><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" /></>);
export const PlayIcon = make(<><rect x="2.5" y="4" width="15" height="12" rx="2.5" /><path d="m8.5 7.5 4 2.5-4 2.5z" /></>);
export const UserIcon = make(<><circle cx="10" cy="7" r="3.2" /><path d="M3.5 17c.9-3 3.4-4.6 6.5-4.6s5.6 1.6 6.5 4.6" /></>);

const TEAM_PATHS: Record<TeamId, React.ReactNode> = {
  media: <><rect x="1.5" y="4.5" width="9" height="7" rx="1.5" /><path d="M10.5 7.2 14.5 5v6l-4-2.2" /></>,
  kids: <><circle cx="8" cy="8" r="6.2" /><path d="M5.6 9.6c.6.9 1.4 1.4 2.4 1.4s1.8-.5 2.4-1.4M6 6.2v.4M10 6.2v.4" /></>,
  worship: <><path d="M6 12.2V3.6l7-1.6v8.6" /><circle cx="4.3" cy="12.2" r="1.8" /><circle cx="11.3" cy="10.6" r="1.8" /></>,
  diaconado: <path d="M8 13.6S2.2 10.2 2.2 6.2A2.9 2.9 0 0 1 8 4.9a2.9 2.9 0 0 1 5.8 1.3c0 4-5.8 7.4-5.8 7.4z" />,
};
/** The icon for one ministry team. */
export function TeamIcon({ team, className = 'size-4', strokeWidth = 1.7 }: { team: TeamId; className?: string; strokeWidth?: number }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {TEAM_PATHS[team]}
    </svg>
  );
}
