import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Card, Empty } from '@/components/ui/Card';
import { Field, Input, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/cn';
import type { FinanceBoard, Gift, MyGiving } from '@/lib/types';
import { useMember } from './MemberContext';
import { memberApi } from './memberApi';

const money = (n: number) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD' });
const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const METHOD = { cash: 'Cash', check: 'Check', card: 'Card', ach: 'Bank' } as Record<string, string>;

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 pt-4 pb-16">
      <Link to="/" className="text-sm font-semibold text-accent-600 hover:text-accent-500 dark:text-accent-300 print:hidden">← Home</Link>
      <h1 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-white">{title}</h1>
      {children}
    </div>
  );
}

function GiftRows({ gifts, withName, onUndo }: { gifts: Gift[]; withName?: boolean; onUndo?: (g: Gift) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto sm:-mx-6">
      <table className="min-w-full divide-y divide-gray-200 dark:divide-white/10">
        <thead><tr>{['Date', ...(withName ? ['From'] : []), 'Fund', 'How', 'Amount', ...(onUndo ? [''] : [])].map((h) => <th key={h} scope="col" className="px-3 py-2 text-left text-sm font-semibold text-gray-900 first:pl-4 sm:first:pl-6 dark:text-white">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-gray-100 dark:divide-white/5">
          {gifts.map((g) => (
            <tr key={g.id} className={cn(g.status === 'refunded' && 'text-gray-400 line-through')}>
              <td className="py-2 pr-3 pl-4 text-sm whitespace-nowrap text-gray-700 sm:pl-6 dark:text-gray-300">{day(g.date)}</td>
              {withName && <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{g.name || 'Anonymous'}{g.note ? <span className="block text-xs text-gray-500 dark:text-gray-400">{g.note}</span> : null}</td>}
              <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">{g.fund}</td>
              <td className="px-3 py-2 text-sm text-gray-700 dark:text-gray-300">{METHOD[g.method] || g.method}</td>
              <td className="px-3 py-2 text-sm font-medium whitespace-nowrap text-gray-900 tabular-nums dark:text-white">{money(g.amount)}</td>
              {onUndo && <td className="px-3 py-2 text-right">{g.status === 'succeeded' && (g.method === 'cash' || g.method === 'check') && <button type="button" className="text-xs font-semibold text-rose-600 no-underline" onClick={() => onUndo(g)}>Undo</button>}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A member's own giving: give online once it's switched on, their history, and a statement for each year. */
export function GivingPage() {
  const { token, signedIn, data } = useMember();
  const toast = useToast();
  const [g, setG] = useState<MyGiving | null>(null);
  const [error, setError] = useState('');
  const [f, setF] = useState({ amount: '', fund: 'General' });
  const [year, setYear] = useState(String(new Date().getFullYear()));
  useEffect(() => { if (token) memberApi.giving(token).then(setG, (e) => setError((e as Error).message)); }, [token]);
  if (!signedIn || !token) return <Shell title="Giving"><Empty>Please <Link className="font-semibold text-accent-600" to="/signin?next=/giving">sign in</Link>.</Empty></Shell>;
  if (error) return <Shell title="Giving"><Empty>{error}</Empty></Shell>;
  if (!g) return <Shell title="Giving"><Empty>Loading…</Empty></Shell>;
  const give = async (e: FormEvent) => {
    e.preventDefault();
    try { location.assign((await memberApi.giveOnline(token, Number(f.amount), f.fund)).url); } catch (err) { toast((err as Error).message); }
  };
  const years = [...new Set([String(new Date().getFullYear()), ...Object.keys(g.years)])].sort().reverse();
  const inYear = g.gifts.filter((x) => x.date.startsWith(year) && x.status === 'succeeded');
  return (
    <Shell title="Giving">
      <Card title="Give" className="print:hidden">
        {g.online === 'on' ? (
          <form onSubmit={give} className="flex flex-wrap items-end gap-3">
            <div className="w-36"><Field label="Amount ($)" htmlFor="gv-amount"><Input id="gv-amount" type="number" min={1} step="0.01" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field></div>
            <div className="w-44"><Field label="Fund" htmlFor="gv-fund"><Select id="gv-fund" value={f.fund} onChange={(e) => setF({ ...f, fund: e.target.value })}>{g.funds.map((x) => <option key={x}>{x}</option>)}</Select></Field></div>
            <Button type="submit" variant="primary">Give now</Button>
          </form>
        ) : <Empty>Online giving is coming soon. For now, gifts given at church are recorded here by the finance team.</Empty>}
      </Card>
      <Card title={`${year} giving statement`} description={`${data?.me.name || ''}${g.church ? ` · ${g.church}` : ''}`}
        aside={<div className="flex gap-2 print:hidden"><Select className="w-28" aria-label="Year" value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</Select><Button onClick={() => window.print()}>Print</Button></div>}>
        {inYear.length === 0 ? <Empty>No gifts recorded for {year}.</Empty> : <GiftRows gifts={inYear} />}
        <p className="mt-4 text-base font-semibold text-gray-900 dark:text-white">Total for {year}: {money(g.years[year] || 0)}</p>
      </Card>
    </Shell>
  );
}

/** The Finance Admin's ledger: totals by fund, recording cash and check gifts, and the state of online giving. */
export function FinancePage() {
  const { token, signedIn } = useMember();
  const toast = useToast();
  const [b, setB] = useState<FinanceBoard | null>(null);
  const [error, setError] = useState('');
  const blank = { personId: '', amount: '', fund: 'General', method: 'cash', date: new Date().toLocaleDateString('en-CA'), note: '' };
  const [f, setF] = useState(blank);
  const [q, setQ] = useState('');
  useEffect(() => {
    if (!token) return;
    (new URLSearchParams(location.search).has('connected') ? memberApi.connectCheck(token) : memberApi.finance(token)).then(setB, (e) => setError((e as Error).message));
  }, [token]);
  if (!signedIn || !token) return <Shell title="Finance"><Empty>Please <Link className="font-semibold text-accent-600" to="/signin?next=/finance">sign in</Link>.</Empty></Shell>;
  if (error) return <Shell title="Finance"><Empty>{error}</Empty></Shell>;
  if (!b) return <Shell title="Finance"><Empty>Loading…</Empty></Shell>;
  const run = async (p: Promise<FinanceBoard>, done: string) => { try { setB(await p); toast(done); return true; } catch (e) { toast((e as Error).message); return false; } };
  const save = async (e: FormEvent) => { e.preventDefault(); if (await run(memberApi.recordGift(token, { ...f, amount: Number(f.amount) }), 'Gift recorded.')) setF({ ...blank, date: f.date, method: f.method, fund: f.fund }); };
  const shown = b.gifts.filter((g) => `${g.name} ${g.fund} ${g.note}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Shell title="Finance">
      <Card title="Online giving">
        {b.online === 'on' ? <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">On. Members can give by card or bank, straight to the church’s own Stripe account.</p>
          : b.online === 'connect' ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 text-sm text-gray-700 dark:text-gray-300">Connect the church’s Stripe account to start taking gifts online.</p>
              <Button variant="primary" onClick={async () => { try { location.assign((await memberApi.connectStart(token)).url); } catch (e) { toast((e as Error).message); } }}>Connect Stripe</Button>
            </div>
          ) : <p className="text-sm text-gray-700 dark:text-gray-300">Not switched on yet. It turns on once the payment keys are added. Until then, record gifts by hand below.</p>}
      </Card>
      <Card title="Totals">
        {b.totals.length === 0 ? <Empty>No gifts recorded yet.</Empty> : (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {b.totals.map((t) => <div key={t.fund} className="rounded-xl bg-gray-50 p-3 dark:bg-white/5"><dt className="text-xs text-gray-500 dark:text-gray-400">{t.fund}</dt><dd className="text-lg font-semibold text-gray-900 tabular-nums dark:text-white">{money(t.month)}</dd><dd className="text-xs text-gray-500 dark:text-gray-400">this month · {money(t.year)} this year</dd></div>)}
          </dl>
        )}
      </Card>
      <Card title="Record a gift" description="Cash and checks given at church.">
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-6">
          <div className="sm:col-span-3"><Field label="From" htmlFor="fn-person"><Select id="fn-person" value={f.personId} onChange={(e) => setF({ ...f, personId: e.target.value })}><option value="">Anonymous</option>{b.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field></div>
          <div className="sm:col-span-1"><Field label="Amount ($)" htmlFor="fn-amount"><Input id="fn-amount" type="number" min={0.01} step="0.01" inputMode="decimal" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field></div>
          <div className="sm:col-span-2"><Field label="Date" htmlFor="fn-date"><Input id="fn-date" type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field></div>
          <div className="sm:col-span-2"><Field label="Fund" htmlFor="fn-fund"><Select id="fn-fund" value={f.fund} onChange={(e) => setF({ ...f, fund: e.target.value })}>{b.funds.map((x) => <option key={x}>{x}</option>)}</Select></Field></div>
          <div className="sm:col-span-1"><Field label="How" htmlFor="fn-method"><Select id="fn-method" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="cash">Cash</option><option value="check">Check</option></Select></Field></div>
          <div className="sm:col-span-3"><Field label="Note" htmlFor="fn-note"><Input id="fn-note" maxLength={200} placeholder="Check number, envelope…" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field></div>
          <div className="sm:col-span-6"><Button type="submit" variant="primary">Record gift</Button></div>
        </form>
      </Card>
      <Card title="Gifts" aside={<Input className="w-52" type="search" placeholder="Search" aria-label="Search gifts" value={q} onChange={(e) => setQ(e.target.value)} />}>
        {shown.length === 0 ? <Empty>Nothing here yet.</Empty> : <GiftRows gifts={shown} withName onUndo={(g) => { if (confirm(`Undo the ${money(g.amount)} gift from ${g.name || 'Anonymous'}?`)) run(memberApi.voidGift(token, g.id), 'Gift undone.'); }} />}
      </Card>
    </Shell>
  );
}
