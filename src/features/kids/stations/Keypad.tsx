import { cn } from '@/lib/cn';

/** A large number pad for touch screens. Typing on a keyboard works too, through the page's own key handler. */
export function Keypad({ onDigit, onBack, onClear, className }: { onDigit: (d: string) => void; onBack: () => void; onClear?: () => void; className?: string }) {
  const key = 'grid h-16 place-items-center rounded-2xl bg-white text-2xl font-semibold text-gray-900 shadow-sm ring-1 ring-gray-900/5 transition select-none active:scale-95 active:bg-gray-100 sm:h-20 sm:text-3xl dark:bg-white/10 dark:text-white dark:ring-white/10 dark:active:bg-white/20';
  return (
    <div className={cn('grid grid-cols-3 gap-3', className)}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} type="button" className={key} onClick={() => onDigit(d)}>{d}</button>)}
      {onClear ? <button type="button" className={cn(key, 'text-base sm:text-lg')} onClick={onClear}>Clear</button> : <span />}
      <button type="button" className={key} onClick={() => onDigit('0')}>0</button>
      <button type="button" className={cn(key, 'text-base sm:text-lg')} aria-label="Delete" onClick={onBack}>⌫</button>
    </div>
  );
}
