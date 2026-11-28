import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Status colours used across the app: green, yellow, orange, red, neutral, and blue for information. */
export type Tone = 'g' | 'y' | 'o' | 'r' | 'n' | 'b';

export const TONE_BADGE: Record<Tone, string> = {
  g: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/20',
  y: 'bg-amber-50 text-amber-800 ring-amber-600/25 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-400/20',
  o: 'bg-orange-50 text-orange-700 ring-orange-600/20 dark:bg-orange-400/10 dark:text-orange-300 dark:ring-orange-400/20',
  r: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-400/10 dark:text-rose-300 dark:ring-rose-400/20',
  n: 'bg-gray-50 text-gray-600 ring-gray-500/20 dark:bg-gray-400/10 dark:text-gray-300 dark:ring-gray-400/20',
  b: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-400/10 dark:text-indigo-300 dark:ring-indigo-400/25',
};
export const TONE_DOT: Record<Tone, string> = {
  g: 'bg-emerald-500', y: 'bg-amber-400', o: 'bg-orange-500', r: 'bg-rose-500', n: 'bg-gray-400', b: 'bg-indigo-500',
};
export const TONE_SOLID: Record<Tone, string> = {
  g: 'bg-emerald-500 text-white', y: 'bg-amber-400 text-amber-950', o: 'bg-orange-500 text-white', r: 'bg-rose-500 text-white',
  n: 'bg-gray-300 text-gray-700 dark:bg-gray-600 dark:text-gray-100', b: 'bg-indigo-500 text-white',
};

export function Badge({ tone = 'n', dot, icon, className, children }: { tone?: Tone; dot?: boolean; icon?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset', TONE_BADGE[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', TONE_DOT[tone])} />}
      {icon}
      {children}
    </span>
  );
}

export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return <span className={cn('inline-block size-2 rounded-full', TONE_DOT[tone], className)} />;
}
