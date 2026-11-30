import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Switch } from '@/components/ui/Field';
import { CheckIcon, PrinterIcon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { LABEL_SIZES } from '../../../../shared/labels.js';
import type { LabelDesign } from '../types';
import { printLabels } from '../shared/print';
import { passText } from '../shared/qr';
import { dayName, today } from '@/lib/dates';
import { platform } from '@/lib/platform';
import { checkPrinter, connectPrinter, forgetPrinter, reconnectPrinter, setDirect, usePrinter } from './usbPrinter';

const rollName = (id: string | null) => {
  const s = LABEL_SIZES.find((x) => x.id === id);
  return s ? `${s.roll} · ${s.name}` : null;
};

/**
 * Connects this computer to a Brother QL label printer over USB, shows the roll loaded and any problem,
 * and prints a test label. Once connected, labels print straight to it with no print window and no driver.
 */
/** The label design used when a station has none loaded yet, like the kiosk before anyone checks in. */
export const BASIC_DESIGN: LabelDesign = { header: '', footer: '', age: true, room: true, allergy: true, medical: true, food: true, parent: false, date: true, big: false };

/** Why this device can't print straight to the printer, and what to do instead. */
function noUsbAdvice() {
  if (platform.ios) return 'iPhones and iPads can’t print to a USB label printer: Apple doesn’t let any app or browser reach it. Labels from this device print at the print station. Run the print station on a Mac, Windows PC, Chromebook or Android tablet that’s plugged into the printer.';
  if (platform.mobile) return 'This browser can’t reach a USB printer. Open Church Hub in Chrome to connect the printer through a USB-C or OTG adapter, or let labels print at the print station.';
  return 'Printing straight to a Brother label printer needs Chrome or Microsoft Edge. In this browser, labels open in the print window and use Brother’s printer driver.';
}

export function PrinterCard({ design = BASIC_DESIGN, onUseRoll, compact }: { design?: LabelDesign; onUseRoll?: (sizeId: string) => void; compact?: boolean }) {
  const p = usePrinter();
  const toast = useToast();
  const [testing, setTesting] = useState(false);
  useEffect(() => { reconnectPrinter(); }, []);

  const test = async () => {
    setTesting(true);
    try {
      const day = dayName(today());
      await printLabels([
        { kind: 'child', code: '4821', qr: passText(today(), '4821'), d: { name: 'Mateo Rivera', age: 5, room: 'Preschool', allergies: 'Peanuts', medical: 'Inhaler', food: 'Vegetarian', parent: 'Ana Rivera', day } },
        { kind: 'pass', code: '4821', qr: passText(today(), '4821'), parent: 'Ana Rivera', day, kids: [{ name: 'Mateo Rivera', room: 'Preschool' }] },
      ], design);
      toast(p.direct && p.device ? 'Test label and pickup pass sent to the printer.' : 'Test label and pickup pass opened in the print window.');
    } catch (e) {
      toast(`The test label didn’t print: ${(e as Error).message}`);
    } finally {
      setTesting(false);
    }
  };

  if (!p.supported) {
    return (
      <Card title="Label printer" description={noUsbAdvice()}>
        {!platform.mobile && <Button onClick={test} disabled={testing}><PrinterIcon className="size-4.5" />Print a test label</Button>}
      </Card>
    );
  }

  const loaded = p.status?.mediaId ?? null;
  const mismatch = loaded && design.size && loaded !== design.size;
  return (
    <Card
      title="Label printer"
      description={compact ? undefined : `Connect a Brother QL label printer (QL-600, QL-700, QL-800 and similar) plugged into this ${platform.mobile ? 'tablet through a USB-C or OTG adapter' : 'computer by USB'}. Labels then print straight to it, with no driver and no print window.`}
      aside={p.device ? <Badge tone={p.status?.errors.length ? 'r' : 'g'} dot>{p.status?.errors.length ? 'Needs attention' : 'Connected'}</Badge> : <Badge tone="n" dot>Not connected</Badge>}
    >
      {p.device ? (
        <div className="grid gap-4">
          <div className="grid gap-1 rounded-xl bg-gray-50 p-3 text-sm dark:bg-white/5">
            <p><b>{p.name}</b></p>
            <p className="text-gray-600 dark:text-gray-300">Roll loaded: <b>{rollName(loaded) || p.status?.media || 'checking…'}</b></p>
            {p.status?.errors.map((e) => <p key={e} className="font-medium text-rose-600">{e}</p>)}
            {p.status && !loaded && p.status.media !== 'No roll' && <p className="text-amber-700">This roll isn’t one the label design supports. Load a DK-2205, DK-1201, DK-1209, DK-1202 or DK-2210 roll.</p>}
          </div>
          {mismatch && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-600/20 dark:bg-amber-400/10 dark:text-amber-200">
              <span className="min-w-0 flex-1">The label design is set to {rollName(design.size || null)}. Direct printing uses the roll that’s loaded.</span>
              {onUseRoll && <Button size="sm" onClick={() => onUseRoll(loaded)}>Match the design to this roll</Button>}
            </div>
          )}
          <Switch label="Print straight to this printer" description="Labels go to the printer with no print window." checked={p.direct} onChange={(e) => setDirect(e.target.checked)} />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={test} disabled={testing || p.working}><PrinterIcon className="size-4.5" />{testing ? 'Printing…' : 'Print a test label and pass'}</Button>
            <Button onClick={() => checkPrinter()} disabled={p.working}>Check printer</Button>
            <Button variant="ghost" onClick={() => forgetPrinter()}>Disconnect</Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          <ol className="grid gap-1.5 text-sm text-gray-600 dark:text-gray-300">
            <li>1. Plug the printer into this {platform.mobile ? 'tablet (a USB-C or OTG adapter may be needed)' : 'computer'} and turn it on.</li>
            <li>2. If the green <b>Editor Lite</b> light is on, hold that button until it goes off.</li>
            <li>3. Tap Connect and pick the Brother printer in the list.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => connectPrinter()} disabled={p.working}><CheckIcon className="size-4.5" />{p.working ? 'Connecting…' : 'Connect the label printer'}</Button>
            {!platform.mobile && <Button onClick={test} disabled={testing}>Print a test label in the print window</Button>}
          </div>
        </div>
      )}
      {p.error && <p role="alert" className="mt-3 text-sm font-medium text-rose-600">{p.error}</p>}
    </Card>
  );
}
