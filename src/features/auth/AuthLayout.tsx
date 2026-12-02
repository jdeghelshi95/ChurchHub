import type { ReactNode } from 'react';

/**
 * Every sign-in and sign-up screen, in the Tailwind UI split layout: the form on the left, and on large screens
 * a ChurchOps panel on the right with a real screenshot of the app. The first sign-in screen shows the full logo.
 */
export function AuthLayout({ title, subtitle, children, footer }: { title?: ReactNode; subtitle: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] bg-white dark:bg-gray-900">
      <div className="flex flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:flex-none lg:px-20 xl:px-24">
        <div className="stagger mx-auto w-full max-w-sm lg:w-96">
          <div>
            {title && <h1 className="text-2xl/9 font-bold tracking-tight text-gray-900 dark:text-white">{title}</h1>}
            <p className={`${title ? 'mt-2' : 'mt-6'} text-sm/6 text-gray-500 dark:text-gray-400`}>{subtitle}</p>
          </div>
          <div className="mt-10">{children}</div>
          {footer && <div className="mt-10 grid justify-items-center gap-3 border-t border-gray-200 pt-6 dark:border-white/10">{footer}</div>}
        </div>
      </div>
      <div className="relative hidden w-0 flex-1 overflow-hidden bg-gray-900 lg:block">
        <div aria-hidden="true" className="absolute inset-0 -z-0">
          <div className="aurora absolute -top-40 -left-20 size-[36rem] rounded-full bg-accent-500/40 blur-3xl" />
          <div className="aurora absolute -right-32 bottom-0 size-[32rem] rounded-full bg-cyan-400/25 blur-3xl" />
          <div className="home-grid absolute inset-0" />
        </div>
        <div className="relative flex h-full flex-col justify-center gap-10 px-16 py-20 xl:px-24">
          <div className="max-w-lg">
            <p className="text-lg font-bold tracking-tight text-white">Church<span className="text-accent-300">Ops</span></p>
            <p className="mt-3 text-4xl font-semibold tracking-tight text-balance text-white">Every team, every Sunday, in one place.</p>
            <p className="mt-4 text-lg/8 text-gray-300">Schedules for every ministry, safe Kids check-in, and a clear view for your pastors.</p>
          </div>
          <img alt="" src="/home/dashboard-dark.webp" className="drift-slow w-[52rem] max-w-none rounded-xl shadow-2xl ring-1 ring-white/10" />
        </div>
      </div>
    </div>
  );
}
