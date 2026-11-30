import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { ErrorText, Field, Input } from '@/components/ui/Field';
import { ChurchIcon } from '@/components/ui/icons';
import { accountApi, placeOf, type OrgCard } from './accountApi';

/** Search for a church by zip code, city or state (or its name), then pick it from the results. */
export function FindChurch({ onPick, pickLabel = 'Choose', exclude = [], zipFirst = false }: { onPick: (o: OrgCard) => void; pickLabel?: string; exclude?: string[]; zipFirst?: boolean }) {
  const [more, setMore] = useState(!zipFirst);
  const [q, setQ] = useState({ zip: '', city: '', state: '', name: '' });
  const [found, setFound] = useState<OrgCard[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const search = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { setFound((await accountApi.search(q)).orgs); } catch (er) { setError((er as Error).message); setFound(null); } finally { setBusy(false); }
  };
  const list = found?.filter((o) => !exclude.includes(o.id));

  return (
    <div className="grid gap-4">
      <form className="grid gap-3" onSubmit={search}>
        {more ? (
          <>
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
              <Field label="Zip code" htmlFor="fc-zip"><Input id="fc-zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} value={q.zip} onChange={(e) => setQ({ ...q, zip: e.target.value.replace(/\D/g, '') })} /></Field>
              <Field label="City" htmlFor="fc-city"><Input id="fc-city" autoComplete="address-level2" maxLength={60} value={q.city} onChange={(e) => setQ({ ...q, city: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3">
              <Field label="State" htmlFor="fc-state"><Input id="fc-state" autoComplete="address-level1" maxLength={20} placeholder="TX" value={q.state} onChange={(e) => setQ({ ...q, state: e.target.value })} /></Field>
              <Field label="Church name (optional)" htmlFor="fc-name"><Input id="fc-name" maxLength={60} value={q.name} onChange={(e) => setQ({ ...q, name: e.target.value })} /></Field>
            </div>
          </>
        ) : (
          <Field label="Zip code" htmlFor="fc-zip">
            <Input id="fc-zip" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder="78701" autoFocus className="text-center text-2xl tracking-[.3em] tabular-nums"
              value={q.zip} onChange={(e) => setQ({ ...q, zip: e.target.value.replace(/\D/g, '') })} />
          </Field>
        )}
        <ErrorText>{error}</ErrorText>
        <Button type="submit" variant={zipFirst ? 'primary' : undefined} disabled={busy || (!more && q.zip.length < 3)}>{busy ? 'Searching…' : 'Search'}</Button>
        {!more && <Button variant="link" onClick={() => setMore(true)}>Search by city, state or name instead</Button>}
      </form>
      {list && (
        <div className="grid gap-2" aria-live="polite">
          {list.length ? list.map((o) => (
            <div key={o.id} className="flex items-center gap-3 rounded-xl bg-gray-50 p-3 ring-1 ring-gray-900/5 dark:bg-white/5 dark:ring-white/10">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-100 text-accent-700 dark:bg-accent-400/15 dark:text-accent-300"><ChurchIcon className="size-5" /></span>
              <div className="min-w-0 flex-1"><p className="font-semibold">{o.name}</p><p className="text-xs text-gray-500">{placeOf(o) || 'Location not listed'}</p></div>
              <Button size="sm" variant="primary" onClick={() => onPick(o)}>{pickLabel}</Button>
            </div>
          )) : <p className="text-sm text-gray-500">No churches found there. Try just the state, or a nearby city. If your church isn’t on Church Hub yet, ask a leader there.</p>}
        </div>
      )}
    </div>
  );
}
