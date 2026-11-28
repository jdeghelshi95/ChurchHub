import { useState } from 'react';
import { RoleTag } from '@/components/RoleTag';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { CheckIcon, XIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { ApiError } from '@/lib/api';
import { dt, setupAt } from '@/lib/dates';
import { key } from '@/lib/roles';
import { cn } from '@/lib/cn';
import { useNow } from '@/hooks/useNow';
import { useMember } from '../MemberContext';
import { memberApi } from '../memberApi';
import { verseFor } from '../verses';

/** Time left before a date locks, like "2 days 4 hr", or '' once it has locked. */
function timeLeft(closeAt: number | undefined, now: number) {
  const m = closeAt ? Math.floor((closeAt - now) / 6e4) : 0;
  if (m <= 0) return '';
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d} day${d === 1 ? '' : 's'} ${h} hr` : h ? `${h} hr ${m % 60} min` : `${m} min`;
}

/** One of the volunteer's own dates, with buttons to confirm or say they can't serve. */
export function MyDateCard({ date, role }: { date: string; role: string }) {
  const { data, token, patch, reload } = useMember();
  const toast = useToast();
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!data || !token) return null;

  const k = key(date, role);
  const answer = data.off[date] ? { a: 'no' as const, note: data.answers[k]?.note } : data.answers[k];
  const closeAt = data.closeAt[date];
  const locked = !!closeAt && now >= closeAt;
  const late = locked && answer?.a !== 'no';
  const left = answer ? '' : timeLeft(closeAt, now);
  const d = dt(date);

  const send = async (a: 'yes' | 'no', text = '') => {
    setBusy(true);
    try {
      const r = await memberApi.answer(token, date, role, a, text);
      patch({ answers: r.answers, off: r.off });
      if (r.swapped) {
        toast(r.cover ? `Thanks for letting us know. ${r.cover} has been asked to cover.` : 'Thanks for letting us know. Your leader will find someone.');
        await reload();
      } else toast(text ? 'Note saved.' : a === 'yes' ? 'Thanks. You’re confirmed.' : 'Saved. Your leader can see this.');
    } catch (e) {
      toast((e as Error).message);
      if (e instanceof ApiError && e.status === 409) reload();
    } finally {
      setBusy(false);
    }
  };

  const [verse, ref] = verseFor(date);
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 border-t border-gray-100 py-5 first:border-0 first:pt-0 last:pb-0 dark:border-white/5">
      <div className="w-16 rounded-2xl bg-gray-50 py-2 text-center ring-1 ring-gray-900/5 dark:bg-white/5 dark:ring-white/10">
        <div className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">{d.toLocaleDateString('en-US', { weekday: 'short' })}</div>
        <div className="text-2xl leading-tight font-bold tabular-nums text-gray-900 dark:text-white">{d.getDate()}</div>
        <div className="text-[11px] font-semibold tracking-wide text-gray-500 uppercase">{d.toLocaleDateString('en-US', { month: 'short' })}</div>
      </div>
      <div className="grid content-center justify-items-start gap-1.5">
        <RoleTag role={role} />
        <span className="text-lg font-semibold text-accent-600 dark:text-accent-300">Setup {setupAt(date)}</span>
        {answer ? (
          answer.a === 'yes' ? <Badge tone="g" icon={<CheckIcon className="size-3" />}>Confirmed</Badge> : <Badge tone="r" icon={<XIcon className="size-3" />}>Unable to serve</Badge>
        ) : (
          <Badge tone="y" dot>{left ? `Locks in ${left}` : 'Please confirm'}</Badge>
        )}
      </div>

      <div className="col-span-2 grid gap-3">
        {answer?.a === 'yes' ? (
          <div className="grid gap-2 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-600/10 dark:bg-emerald-400/10 dark:ring-emerald-400/20">
            <p className="font-semibold text-emerald-800 dark:text-emerald-200">😊 Thank you for serving!</p>
            <blockquote className="text-sm text-emerald-900 italic dark:text-emerald-100">“{verse}”<cite className="mt-1 block text-xs font-semibold not-italic">{ref} (NIV)</cite></blockquote>
            {!late && <Button variant="link" className="justify-self-start text-emerald-800 dark:text-emerald-200" disabled={busy} onClick={() => send('no')}>My plans changed and I can’t serve</Button>}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" className="bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500" disabled={busy} onClick={() => send('yes')}><CheckIcon className="size-4" />Confirm</Button>
            <Button variant="secondary" className={cn(answer?.a === 'no' && 'bg-rose-600 text-white ring-rose-600 hover:bg-rose-500 dark:bg-rose-500')} disabled={busy || late} aria-pressed={answer?.a === 'no'} onClick={() => send('no')}><XIcon className="size-4" />Unable to serve</Button>
          </div>
        )}
        {late && answer?.a !== 'yes' && <p className="text-sm text-gray-500 dark:text-gray-400">It’s less than 12 hours before setup, so this date is locked in. If you can’t make it, please contact your leader.</p>}
        {answer?.a === 'no' && (
          <div className="flex gap-2">
            <Input aria-label="Note for your leader" placeholder="Add a note for your leader (optional)" maxLength={200} value={note ?? answer.note ?? ''} onChange={(e) => setNote(e.target.value)} />
            <Button disabled={busy} onClick={() => send('no', note ?? answer.note ?? '')}>Save note</Button>
          </div>
        )}
      </div>
    </div>
  );
}
