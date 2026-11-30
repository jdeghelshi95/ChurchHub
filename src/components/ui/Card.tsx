import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

// The Tailwind UI panel: white with a soft shadow, and a fine outline in dark mode.
export const cardClass = 'rounded-lg bg-white shadow-sm outline outline-gray-900/5 dark:bg-gray-800/50 dark:shadow-none dark:-outline-offset-1 dark:outline-white/10';

type CardProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  title?: ReactNode;
  description?: ReactNode;
  /** Shown at the right of the title, like a count or a button. */
  aside?: ReactNode;
};

/** A white panel with an optional title row. Most page sections are one card. */
export function Card({ title, description, aside, className, children, ...rest }: CardProps) {
  return (
    <section className={cn(cardClass, 'min-w-0 px-4 py-5 sm:p-6', className)} {...rest}>
      {(title || aside) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            {title && <h2 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h2>}
            {description && <p className="mt-2 max-w-2xl text-sm text-gray-500 dark:text-gray-400">{description}</p>}
          </div>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

/** A page's heading and short explanation. */
export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 px-1">
      <div className="min-w-0">
        <h1 className="text-2xl/7 font-bold text-gray-900 sm:truncate sm:text-3xl sm:tracking-tight dark:text-white">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-gray-500 dark:text-gray-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-2 text-sm text-gray-500 dark:text-gray-400">{children}</p>;
}
