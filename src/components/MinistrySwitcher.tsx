import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { TEAMS, type TeamId } from '@/lib/roles';
import { cn } from '@/lib/cn';
import { CheckIcon, ChevronDownIcon, TeamIcon } from './ui/icons';

/** Where each ministry's dashboard lives. */
export const MINISTRY_PATH: Record<TeamId, string> = { production: '/leader', kids: '/kids', band: '/band', diaconado: '/diaconado' };

/** A menu for moving between ministry dashboards. Shown to admins. */
export function MinistrySwitcher({ active }: { active: TeamId }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const go = useNavigate();
  const cur = TEAMS.find((t) => t.id === active)!;

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full bg-gray-900/5 py-2 pr-2.5 pl-3 text-sm font-semibold text-gray-900 transition hover:bg-gray-900/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15">
        <TeamIcon team={active} className="size-4.5 text-accent-600 dark:text-accent-400" />
        <span className="max-sm:sr-only">{cur.name}</span>
        <ChevronDownIcon className={cn('size-4 text-gray-400 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" aria-label="Switch ministry" className="animate-toast absolute top-12 right-0 z-40 w-56 overflow-hidden rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-gray-900/10 dark:bg-gray-800 dark:ring-white/10">
          {TEAMS.map((t) => (
            <button key={t.id} type="button" role="menuitem" aria-current={t.id === active} onClick={() => { setOpen(false); go(MINISTRY_PATH[t.id as TeamId]); }}
              className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition', t.id === active ? 'bg-accent-50 text-accent-700 dark:bg-accent-400/10 dark:text-accent-300' : 'text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-white/5')}>
              <TeamIcon team={t.id as TeamId} className="size-5" />
              <span className="flex-1">{t.name}</span>
              {t.id === active && <CheckIcon className="size-4" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
