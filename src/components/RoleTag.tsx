import { cn } from '@/lib/cn';
import { groupLabel, groupOf, groupTone } from '@/lib/roles';
import { ArrowRightIcon } from './ui/icons';

/** A coloured label for a role, like "Camera 2". mine marks the viewer's own role. */
export function RoleTag({ role, mine, className }: { role: string; mine?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', groupTone(groupOf(role)), mine && 'ring-2', className)}>
      {mine && <ArrowRightIcon className="size-3" />}
      {role}
    </span>
  );
}

/** A coloured label for a group a volunteer signs up for, like "Cameras 1–3". */
export function GroupTag({ group, className }: { group: string; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset', groupTone(group), className)}>{groupLabel(group)}</span>;
}
