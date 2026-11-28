import { useCountUp } from '@/hooks/useCountUp';

/** The gradient banner at the top of the pastoral view, with headline numbers. */
export function OverviewHero({ upcoming, covered, missing, showUp }: { upcoming: number; covered: number; missing: number; showUp: number | null }) {
  return (
    <section className="relative min-w-0 overflow-hidden rounded-3xl bg-linear-to-br from-accent-800 via-accent-600 to-accent-400 p-5 text-white shadow-xl shadow-accent-600/20 sm:p-7">
      <div aria-hidden="true" className="blob pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-white/20 blur-3xl" />
      <div aria-hidden="true" className="blob pointer-events-none absolute -bottom-20 -left-10 size-56 rounded-full bg-sky-300/30 blur-3xl" />
      <div className="relative">
        <p className="text-sm font-medium text-white/80">Pastoral overview</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{upcoming ? `${covered} of ${upcoming} upcoming services are fully covered` : 'No upcoming services yet'}</h1>
        <p className="mt-2 max-w-xl text-sm text-white/80">Every team’s icon sits on each service day in its status colour. Upcoming days show whether each role is filled and confirmed. Past days show the attendance score.</p>
        <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <HeroStat label="Upcoming services" value={upcoming} />
          <HeroStat label="Every team covered" value={covered} />
          <HeroStat label="Missing people" value={missing} />
          <HeroStat label="Show-up, 90 days" value={showUp} suffix="%" />
        </dl>
      </div>
    </section>
  );
}

function HeroStat({ label, value, suffix = '' }: { label: string; value: number | null; suffix?: string }) {
  const shown = useCountUp(value ?? 0);
  return (
    <div className="rounded-xl bg-white/10 p-3 ring-1 ring-white/20 backdrop-blur-sm">
      <dd className="text-2xl font-semibold tracking-tight tabular-nums">{value === null ? '—' : shown + suffix}</dd>
      <dt className="mt-0.5 text-xs text-white/80">{label}</dt>
    </div>
  );
}
