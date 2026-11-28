import type { ReactNode } from 'react';
import { useCountUp } from '@/hooks/useCountUp';
import { cardClass } from './Card';
import { cn } from '@/lib/cn';

/** A row of headline numbers. */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn(cardClass, 'grid grid-cols-2 divide-gray-100 overflow-hidden sm:grid-cols-4 sm:divide-x dark:divide-white/5', className)}>{children}</dl>;
}

export function Stat({ label, value, suffix = '', tone }: { label: ReactNode; value: number | null; suffix?: string; tone?: string }) {
  const shown = useCountUp(value ?? 0);
  return (
    <div className="px-4 py-4 sm:px-5">
      <dt className="text-xs font-medium text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className={cn('mt-1 text-2xl font-semibold tracking-tight tabular-nums text-gray-900 dark:text-white', tone)}>{value === null ? '—' : shown + suffix}</dd>
    </div>
  );
}
