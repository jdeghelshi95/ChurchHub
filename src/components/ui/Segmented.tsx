import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type SegmentOption<T extends string> = { value: T; label: ReactNode; icon?: ReactNode; title?: string };

/**
 * A row of choices with a highlight that slides to the selected one.
 * "pill" is a filled control, "underline" is a tab row with a moving underline.
 */
export function Segmented<T extends string>({
  options, value, onChange, label, variant = 'pill', className, hideLabelsOnMobile,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  variant?: 'pill' | 'underline';
  className?: string;
  /** Show only icons on small screens, for options that have one. */
  hideLabelsOnMobile?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  const [animate, setAnimate] = useState(false);

  // Measure the selected option, so the highlight can sit under it.
  useLayoutEffect(() => {
    const el = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !row.current) return;
    const measure = () => setBox({ x: el.offsetLeft, w: el.offsetWidth });
    measure();
    // Keep the selected option visible when the row scrolls sideways.
    const r = row.current;
    if (el.offsetLeft < r.scrollLeft || el.offsetLeft + el.offsetWidth > r.scrollLeft + r.clientWidth) r.scrollTo({ left: el.offsetLeft - 24, behavior: 'smooth' });
    const ro = new ResizeObserver(measure);
    ro.observe(r);
    return () => ro.disconnect();
  }, [value, options.length]);
  // Only slide after the first placement, so it doesn't fly in from the left on load.
  useLayoutEffect(() => {
    if (box && !animate) requestAnimationFrame(() => setAnimate(true));
  }, [box, animate]);

  const pill = variant === 'pill';
  return (
    <div
      ref={row}
      role="group"
      aria-label={label}
      className={cn(
        'relative flex overflow-x-auto [scrollbar-width:none]',
        pill ? 'gap-1 rounded-xl bg-gray-900/5 p-1 dark:bg-white/5' : 'gap-5 border-b border-gray-200 dark:border-white/10',
        className,
      )}
    >
      {box && (
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute left-0',
            pill ? 'top-1 bottom-1 rounded-lg bg-white shadow-sm ring-1 ring-gray-900/5 dark:bg-gray-700 dark:ring-white/10' : 'bottom-0 h-0.5 rounded-full bg-indigo-500 dark:bg-indigo-400',
            animate && 'transition-[transform,width] duration-400 ease-[cubic-bezier(.3,.8,.2,1)] motion-reduce:transition-none',
          )}
          style={{ width: box.w, transform: `translateX(${box.x}px)` }}
        />
      )}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            title={o.title}
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative z-10 flex flex-[1_0_auto] items-center justify-center gap-1.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-indigo-500',
              pill ? 'rounded-lg px-3 py-1.5 font-medium' : 'flex-none py-2.5',
              on
                ? pill ? 'text-gray-900 dark:text-white' : 'font-semibold text-indigo-600 dark:text-indigo-300'
                : 'font-medium text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200',
            )}
          >
            {o.icon}
            <span className={cn(hideLabelsOnMobile && !!o.icon && 'sr-only sm:not-sr-only')}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
