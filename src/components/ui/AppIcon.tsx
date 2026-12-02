import type { ComponentType, SVGProps } from 'react';
import { cn } from '@/lib/cn';

const TINT = {
  blue: 'from-sky-400 to-blue-600', indigo: 'from-indigo-400 to-indigo-600', purple: 'from-violet-400 to-purple-600', pink: 'from-pink-400 to-rose-500',
  red: 'from-rose-400 to-red-600', orange: 'from-amber-400 to-orange-500', green: 'from-emerald-400 to-green-600', teal: 'from-teal-300 to-cyan-600', gray: 'from-gray-400 to-gray-600',
} as const;
export type Tint = keyof typeof TINT;

/** An app-style icon: a rounded gradient tile with a white glyph, a soft top highlight and a tinted shadow. */
export function AppIcon({ icon: Icon, tint = 'blue', className = 'size-12' }: { icon: ComponentType<SVGProps<SVGSVGElement>>; tint?: Tint; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('relative grid shrink-0 place-items-center rounded-[28%] bg-linear-to-b text-white shadow-md ring-1 ring-black/5', TINT[tint], className)}>
      <span className="absolute inset-0 rounded-[28%] bg-linear-to-b from-white/30 to-transparent to-55%" />
      <Icon className="relative size-[55%] drop-shadow-sm" />
    </span>
  );
}
