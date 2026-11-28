import { useEffect, useRef, useState } from 'react';
import { THEMES, applyTheme, currentTheme } from '@/lib/theme';
import { cn } from '@/lib/cn';
import { CheckIcon, PaletteIcon } from './ui/icons';
import { useToast } from './ui/Toast';

/**
 * A button that opens the colour swatches. save is called with the picked theme so it can be stored
 * on the person's profile; without it the choice is kept on this device only.
 */
export function ThemePicker({ save }: { save?: (theme: string) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(currentTheme());
  const box = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    const sync = () => setTheme(currentTheme());
    window.addEventListener('themechange', sync);
    return () => window.removeEventListener('themechange', sync);
  }, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const pick = (id: string) => {
    applyTheme(id);
    if (save) save(id).then(() => toast('Colour saved to your profile.'), () => toast('Colour saved on this device.'));
    else toast('Colour saved on this device.');
  };

  return (
    <div ref={box} className="relative">
      <button type="button" aria-label="Colour theme" aria-expanded={open} onClick={() => setOpen(!open)} className="grid size-10 place-items-center rounded-full text-gray-600 transition hover:bg-gray-900/5 hover:text-accent-600 dark:text-gray-300 dark:hover:bg-white/10">
        <PaletteIcon />
      </button>
      {open && (
        <div className="animate-toast absolute top-12 right-0 z-40 w-56 rounded-2xl bg-white p-3 shadow-xl ring-1 ring-gray-900/10 dark:bg-gray-800 dark:ring-white/10">
          <p className="mb-2 text-xs font-medium text-gray-500 dark:text-gray-400">Colour theme</p>
          <div className="grid grid-cols-4 gap-2">
            {THEMES.map((t) => (
              <button key={t.id} type="button" aria-label={t.label} title={t.label} aria-pressed={theme === t.id} onClick={() => pick(t.id)}
                className={cn('grid aspect-square place-items-center rounded-full text-white transition hover:scale-110', theme === t.id && 'ring-2 ring-gray-900 ring-offset-2 dark:ring-white dark:ring-offset-gray-800')}
                style={{ background: t.color }}>
                {theme === t.id && <CheckIcon className="size-4" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
