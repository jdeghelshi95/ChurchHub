import type { ReactNode } from 'react';
import { ChurchIcon } from '@/components/ui/icons';
import { cardClass } from '@/components/ui/Card';
import { Logo } from '@/components/Logo';

/** The centred card used by every sign-in screen. The landing page shows the full logo instead of a title. */
export function AuthLayout({ title, subtitle, children, footer, logo }: { title?: ReactNode; subtitle: ReactNode; children: ReactNode; footer?: ReactNode; logo?: boolean }) {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-12">
      <div aria-hidden="true" className="blob pointer-events-none absolute -top-24 left-1/2 size-[32rem] -translate-x-1/2 rounded-full bg-accent-400/20 blur-3xl dark:bg-accent-500/15" />
      <div aria-hidden="true" className="blob pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-sky-300/20 blur-3xl dark:bg-sky-500/10" />
      <div className="stagger relative w-full max-w-sm">
        <div className="mb-8 text-center">
          {logo ? <Logo className="mx-auto w-48" /> : (
            <>
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-linear-to-br from-accent-400 via-accent-600 to-accent-800 text-white shadow-lg shadow-accent-500/30">
                <ChurchIcon className="size-7" />
              </span>
              <h1 className="mt-5 text-2xl font-semibold tracking-tight text-gray-900 dark:text-white">{title}</h1>
            </>
          )}
          <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>
        </div>
        <div className={`${cardClass} p-6`}>{children}</div>
        {footer && <div className="mt-6 grid justify-items-center gap-3">{footer}</div>}
      </div>
    </div>
  );
}
