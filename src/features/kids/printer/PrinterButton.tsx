import { useEffect, useState } from 'react';
import { PrinterIcon, XIcon } from '@/components/ui/icons';
import { cn } from '@/lib/cn';
import type { LabelDesign } from '../types';
import { PrinterCard } from './PrinterCard';
import { reconnectPrinter, usePrinter } from './usbPrinter';

/**
 * A small printer status button for a station's header. Tapping it opens the printer settings,
 * so staff can connect or check the printer without leaving the station.
 */
export function PrinterButton({ design, onUseRoll }: { design?: LabelDesign; onUseRoll?: (sizeId: string) => void }) {
  const p = usePrinter();
  const [open, setOpen] = useState(false);
  useEffect(() => { reconnectPrinter(); }, []);
  const problem = !!p.status?.errors.length || !!p.error;
  const label = !p.supported ? 'Print station' : p.device ? (problem ? 'Printer needs attention' : 'Printer ready') : 'No printer';
  const tone = !p.supported ? 'text-gray-500' : p.device && !problem ? 'text-emerald-600 dark:text-emerald-400' : problem ? 'text-rose-600' : 'text-amber-600 dark:text-amber-400';

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium hover:bg-gray-900/5 dark:hover:bg-white/10', tone)}>
        <PrinterIcon className="size-4" /><span className="hidden sm:inline">{label}</span>
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Label printer" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-gray-950/60 p-4 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="animate-toast relative w-full max-w-lg">
            <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="absolute top-3 right-3 z-10 grid size-9 place-items-center rounded-full hover:bg-gray-200 dark:hover:bg-white/10"><XIcon className="size-4" /></button>
            <PrinterCard design={design} onUseRoll={onUseRoll} compact />
          </div>
        </div>
      )}
    </>
  );
}
