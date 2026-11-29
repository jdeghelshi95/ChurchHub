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
export const SignOutIcon = make(<path d="M8.5 3.5H5.5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3M12.5 6.5l3.5 3.5-3.5 3.5M16 10H8" />);
export const PaletteIcon = make(<><path d="M10 2.5a7.5 7.5 0 1 0 0 15c1.2 0 1.7-.8 1.7-1.7 0-1.2-.8-1.7 0-2.5.5-.5 1.2-.4 2.1-.4a3.7 3.7 0 0 0 3.7-3.8c0-3.7-3.3-6.6-7.5-6.6z" /><circle cx="6.5" cy="9.5" r=".8" /><circle cx="8.8" cy="6.3" r=".8" /><circle cx="12.5" cy="6.5" r=".8" /></>);
export const QrIcon = make(<><rect x="3" y="3" width="5" height="5" rx="1" /><rect x="12" y="3" width="5" height="5" rx="1" /><rect x="3" y="12" width="5" height="5" rx="1" /><path d="M12 12h2v2h-2zM15 15h2v2h-2zM12 16v1M16 12h1" /></>);
export const PrinterIcon = make(<><path d="M5.5 7.5V3h9v4.5M5.5 14H4a1.5 1.5 0 0 1-1.5-1.5V9A1.5 1.5 0 0 1 4 7.5h12A1.5 1.5 0 0 1 17.5 9v3.5A1.5 1.5 0 0 1 16 14h-1.5" /><rect x="5.5" y="11.5" width="9" height="5.5" rx="1" /></>);
export const ChatIcon = make(<path d="M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H8l-3.5 3v-3H4A1.5 1.5 0 0 1 2.5 13V6A1.5 1.5 0 0 1 4 4.5z" />);
export const ChartIcon = make(<path d="M3 17h14M5.5 14V9M10 14V5M14.5 14v-3" />, undefined, 2);
export const UserIcon = make(<><circle cx="10" cy="7" r="3.2" /><path d="M3.5 17c.9-3 3.4-4.6 6.5-4.6s5.6 1.6 6.5 4.6" /></>);

// Production: a computer. Kids: a teacher with two children. Band: a keyboard. Diaconado: a person in a suit.
const TEAM_PATHS: Record<TeamId, React.ReactNode> = {
  production: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  kids: <><circle cx="12" cy="5.5" r="2.5" /><path d="M7.5 20v-5a4.5 4.5 0 0 1 9 0v5" /><circle cx="4.5" cy="13" r="1.7" /><path d="M2 20v-1.5a2.6 2.6 0 0 1 3.5-2.4" /><circle cx="19.5" cy="13" r="1.7" /><path d="M22 20v-1.5a2.6 2.6 0 0 0-3.5-2.4" /></>,
  band: <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7.5 18v-5M12 18v-5M16.5 18v-5" /><path d="M6.5 6v7h2V6M11 6v7h2V6M15.5 6v7h2V6" fill="currentColor" strokeWidth={1} /></>,
  diaconado: <><circle cx="12" cy="6" r="3" /><path d="M5 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2" /><path d="M12 13.5l-1.3 2 1.3 3.5 1.3-3.5z" fill="currentColor" strokeWidth={1} /><path d="M9.3 13.3 12 16l2.7-2.7" /></>,
};
/** The icon for one ministry team. */
export function TeamIcon({ team, className = 'size-4', strokeWidth = 1.7 }: { team: TeamId; className?: string; strokeWidth?: number }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {TEAM_PATHS[team]}
    </svg>
  );
}
