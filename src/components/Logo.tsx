import { ChurchIcon } from './ui/icons';
import { cn } from '@/lib/cn';

/** The ChurchOps mark: the church icon on a rounded tile in the accent colour. */
export function BrandMark({ className = 'size-9', icon = 'size-5' }: { className?: string; icon?: string }) {
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-xl bg-linear-to-br from-accent-400 via-accent-600 to-accent-800 text-white shadow-md shadow-accent-500/30', className)}>
      <ChurchIcon className={icon} />
    </span>
  );
}

/** The ChurchOps wordmark: "Church" in the text colour, "Ops" in the accent colour. */
export function Wordmark({ className = 'text-lg' }: { className?: string }) {
  return (
    <span className={cn('font-bold tracking-tight text-gray-900 dark:text-white', className)}>
      Church<span className="text-accent-600 dark:text-accent-400">Ops</span>
    </span>
  );
}

/** The ChurchOps logo: the mark beside the wordmark. Used in the navbar, the dashboards and the footer. */
export function Brand({ className, size = 'md' }: { className?: string; size?: 'sm' | 'md' | 'lg' }) {
  const s = { sm: ['size-7 rounded-lg', 'size-4', 'text-base'], md: ['size-9', 'size-5', 'text-lg'], lg: ['size-12 rounded-2xl', 'size-7', 'text-2xl'] }[size];
  return (
    <span role="img" aria-label="ChurchOps" className={cn('inline-flex items-center gap-2.5', className)}>
      <BrandMark className={s[0]} icon={s[1]} />
      <Wordmark className={s[2]} />
    </span>
  );
}

/** The stacked logo, for places with room: the mark above the wordmark. */
export function Logo({ className }: { className?: string }) {
  return (
    <span role="img" aria-label="ChurchOps" className={cn('inline-grid justify-items-center gap-3', className)}>
      <BrandMark className="size-16 rounded-3xl" icon="size-9" />
      <Wordmark className="text-3xl" />
    </span>
  );
}
