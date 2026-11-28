import { cn } from '@/lib/cn';
import type { TeamId } from '@/lib/roles';
import { TONE_SOLID, type Tone } from './ui/Badge';
import { TeamIcon } from './ui/icons';

const SIZE = {
  xs: ['size-4 sm:size-[18px]', 'size-2.5 sm:size-[11px]'],
  sm: ['size-6', 'size-3.5'],
  md: ['size-7', 'size-4'],
  lg: ['size-11', 'size-6'],
} as const;

/** A team's icon inside a circle filled with its status colour. */
export function TeamGlyph({ team, tone, size = 'xs', title }: { team: TeamId; tone: Tone; size?: keyof typeof SIZE; title?: string }) {
  const [box, icon] = SIZE[size];
  return (
    <span title={title} className={cn('glyph grid shrink-0 place-items-center rounded-full shadow-sm', box, TONE_SOLID[tone])}>
      <TeamIcon team={team} className={icon} strokeWidth={2} />
    </span>
  );
}
