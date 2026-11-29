import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Badge } from '@/components/ui/Badge';
import { Empty } from '@/components/ui/Card';
import { XIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import { liveRoomApi } from '../kidsApi';
import { CareControls } from '../shared/CareControls';
import { DIAPER_LABEL, fmtPhone, timeOf, type RoomDetail as Detail } from '../types';

type Filter = 'all' | 'allergy' | 'dietary' | 'special' | 'care';

/** One classroom from the live board: every child in it right now and what teachers need to know. */
export function RoomDetail({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const load = useCallback(() => liveRoomApi(roomId).then(setData, (e) => setError(e.message)), [roomId]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 5000);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => { clearInterval(t); removeEventListener('keydown', esc); };
  }, [load, onClose]);

  const kids = data?.kids || [];
  const special = (k: Detail['kids'][number]) => !!(k.notes || k.medical || k.bottle || k.diapers !== 'no');
  const shown = kids.filter((k) => filter === 'all' || (filter === 'allergy' ? k.allergies || k.medical : filter === 'dietary' ? k.food || k.bottle : filter === 'special' ? special(k) : k.care));
  const counts: Record<Filter, number> = { all: kids.length, allergy: kids.filter((k) => k.allergies || k.medical).length, dietary: kids.filter((k) => k.food || k.bottle).length, special: kids.filter(special).length, care: kids.filter((k) => k.care).length };
  const chips: [Filter, string][] = [['all', 'Everyone'], ['allergy', 'Allergies & medical'], ['dietary', 'Dietary'], ['special', 'Special requests'], ['care', 'Needs a parent']];

  // Drawn on the page body, so the entrance animations of the page around it can't box it in.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={data?.room.name || 'Classroom'} className="fixed inset-0 z-50 flex justify-end bg-gray-950/50 backdrop-blur-sm" onClick={onClose}>
      <div className="animate-rise flex h-full w-full max-w-xl flex-col overflow-hidden bg-gray-50 shadow-2xl dark:bg-gray-950" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3 border-b border-gray-200 bg-white px-5 py-4 dark:border-white/10 dark:bg-gray-900">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold">{data?.room.name || 'Loading…'}</h2>
            {data && <p className="text-sm text-gray-500">{kids.length} here now{data.room.cap ? ` of ${data.room.cap}` : ''} · Ages {data.room.min}–{data.room.max} · updated {timeOf(data.updated)}</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-10 place-items-center rounded-full hover:bg-gray-100 dark:hover:bg-white/10"><XIcon className="size-5" /></button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto border-b border-gray-200 bg-white px-5 py-3 [scrollbar-width:none] dark:border-white/10 dark:bg-gray-900">
          {chips.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
              className={cn('shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition', filter === k ? 'bg-accent-600 text-white ring-accent-600' : 'text-gray-600 ring-gray-200 hover:bg-gray-50 dark:text-gray-300 dark:ring-white/10')}>
              {l} <span className="tabular-nums opacity-70">{counts[k]}</span>
            </button>
          ))}
        </div>
        <ul className="flex-1 space-y-3 overflow-y-auto p-5">
          {error && <Empty>{error}</Empty>}
          {shown.map((k) => (
            <li key={k.kidId} className={cn('grid gap-2 rounded-2xl bg-white p-4 shadow-sm ring-1 dark:bg-gray-900', k.care ? 'ring-2 ring-amber-400' : 'ring-gray-900/5 dark:ring-white/10')}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold">{k.name}</p>
                  <p className="text-xs text-gray-500">{k.age != null ? `Age ${k.age} · ` : ''}in at {timeOf(k.inAt)} · code {k.code}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {k.allergies && <Badge tone="r">Allergy: {k.allergies}</Badge>}
                {k.medical && <Badge tone="r">Medical: {k.medical}</Badge>}
                {k.food && <Badge tone="o">Dietary: {k.food}</Badge>}
                {k.bottle && <Badge tone="y">Bottle: {k.bottle}</Badge>}
                {k.diapers !== 'no' && <Badge tone="y">{DIAPER_LABEL[k.diapers]}</Badge>}
              </div>
              {k.notes && <p className="rounded-xl bg-gray-50 px-3 py-2 text-sm dark:bg-white/5"><span className="font-semibold">Special request:</span> {k.notes}</p>}
              <p className="text-xs text-gray-500">Parent: <b className="font-medium text-gray-700 dark:text-gray-300">{k.parent}</b>{k.phone ? <> · <a className="font-medium text-accent-600" href={`tel:${k.phone}`}>{fmtPhone(k.phone)}</a></> : ''}{k.pickup ? ` · may also pick up: ${k.pickup}` : ''}</p>
              <CareControls kidId={k.kidId} care={k.care} diapers={k.diapers !== 'no'} after={load} />
            </li>
          ))}
          {data && !shown.length && <Empty>{kids.length ? 'Nobody here matches this filter.' : 'Nobody is in this room right now.'}</Empty>}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
