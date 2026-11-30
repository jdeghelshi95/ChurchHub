import { useState, type FormEvent, type ReactNode } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { PageHeader, cardClass } from '@/components/ui/Card';
import { Field, Input } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { TIERS } from '../../../../shared/tiers.js';
import { useLeaderData } from '../LeaderContext';

type Tier = { id: string; name: string; price: number; blurb: string };
const STATUS = { active: ['Active', 'g'], pending: ['Pending billing', 'y'], paused: ['Paused', 'r'] } as const;

/** One settings section, as in Tailwind UI: the heading and explanation on the left, the form on the right. */
function Section({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-8 gap-y-6 py-10 first:pt-2 md:grid-cols-3">
      <div>
        <h2 className="text-base/7 font-semibold text-gray-900 dark:text-white">{title}</h2>
        <p className="mt-1 text-sm/6 text-gray-500 dark:text-gray-400">{description}</p>
      </div>
      <div className="md:col-span-2">{children}</div>
    </div>
  );
}

/** The church's own settings for its admins: its name and location, and its Church Hub subscription. */
export function ChurchSettingsPage() {
  const { data, act } = useLeaderData();
  const org = data.org!;
  const [f, setF] = useState({ name: org.name, address: org.address || '', city: org.city, state: org.state, zip: org.zip });
  const [choosing, setChoosing] = useState(false);
  const tier = TIERS.find((t: Tier) => t.id === org.tier) as Tier | undefined;
  const requested = TIERS.find((t: Tier) => t.id === org.requestedTier) as Tier | undefined;
  const [label, tone] = STATUS[org.status || 'active'];

  const save = (e: FormEvent) => { e.preventDefault(); act({ action: 'setChurch', ...f }, 'Church details saved.'); };

  return (
    <>
      <PageHeader title="Church settings" description="Your church’s details and its Church Hub subscription. Only admins see this page." />
      <div className="divide-y divide-gray-200 dark:divide-white/10">
        <Section title="Church details" description="People find your church by these when they sign up, so keep the city, state and zip code current.">
          <form onSubmit={save} className="grid max-w-xl grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-6">
            <div className="col-span-full"><Field label="Church name" htmlFor="cs-name"><Input id="cs-name" required maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field></div>
            <div className="col-span-full"><Field label="Street address" htmlFor="cs-address"><Input id="cs-address" autoComplete="street-address" maxLength={100} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field></div>
            <div className="sm:col-span-3"><Field label="City" htmlFor="cs-city"><Input id="cs-city" autoComplete="address-level2" maxLength={60} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field></div>
            <div className="sm:col-span-1"><Field label="State" htmlFor="cs-state"><Input id="cs-state" autoComplete="address-level1" maxLength={20} placeholder="TX" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><Field label="Zip code" htmlFor="cs-zip"><Input id="cs-zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={f.zip} onChange={(e) => setF({ ...f, zip: e.target.value.replace(/\D/g, '') })} /></Field></div>
            <div className="col-span-full"><Button variant="primary" type="submit">Save</Button></div>
          </form>
        </Section>

        <Section title="Subscription" description="Your Church Hub plan. Church Hub confirms plan changes and sets up billing with you.">
          <div className={cn(cardClass, 'max-w-xl')}>
            <div className="px-4 py-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">{tier ? `${tier.name} · $${tier.price}/month` : 'Your plan'}</h3>
                <Badge tone={tone} dot>{label}</Badge>
              </div>
              <div className="mt-2 max-w-xl text-sm text-gray-500 dark:text-gray-400">
                <p>{tier?.blurb} Every plan includes every feature and unlimited volunteers.</p>
                {requested && <p className="mt-2 font-medium text-amber-700 dark:text-amber-300">You asked to move to {requested.name} (${requested.price}/month). Church Hub will confirm it with you.</p>}
              </div>
              {choosing ? (
                <fieldset className="mt-5 grid gap-2">
                  <legend className="sr-only">Choose a plan</legend>
                  {TIERS.map((t: Tier) => (
                    <button key={t.id} type="button" disabled={t.id === org.tier && !requested}
                      onClick={() => { act({ action: 'requestPlan', tier: t.id }, t.id === org.tier ? 'Plan change cancelled.' : `Asked to move to ${t.name}.`); setChoosing(false); }}
                      className="flex items-center justify-between gap-4 rounded-md p-3 text-left text-sm ring-1 ring-gray-200 hover:bg-gray-50 disabled:opacity-60 dark:ring-white/10 dark:hover:bg-white/5">
                      <span><b className="text-gray-900 dark:text-white">{t.name}</b> <span className="text-gray-500 dark:text-gray-400">· {t.blurb}</span></span>
                      <span className="font-semibold whitespace-nowrap text-gray-900 dark:text-white">${t.price}/mo{t.id === org.tier ? ' · current' : ''}</span>
                    </button>
                  ))}
                  <Button variant="ghost" className="justify-self-start" onClick={() => setChoosing(false)}>Cancel</Button>
                </fieldset>
              ) : (
                <div className="mt-5"><Button variant="primary" onClick={() => setChoosing(true)}>Change plan</Button></div>
              )}
            </div>
          </div>
        </Section>
      </div>
    </>
  );
}
