import { useSyncExternalStore } from 'react';
import { platform } from '@/lib/platform';
import { storage } from '@/lib/storage';
import { encodeJob, readStatus, statusRequest, type Bitmap, type Media, type PrinterStatus } from './qlRaster';

/**
 * A Brother QL label printer plugged into this computer, reached directly over USB from Chrome or Edge.
 * No printer driver is needed, so it works on a Mac that can't see the printer.
 */

const BROTHER = 0x04f9;
const PRINTER_CLASS = 7;
const STORAGE_CLASS = 8;

type State = {
  supported: boolean;
  device: USBDevice | null;
  name: string;
  status: PrinterStatus | null;
  error: string;
  working: boolean;
  /** Labels go straight to this printer instead of through the print window. Saved on this computer. */
  direct: boolean;
};

let state: State = {
  supported: typeof navigator !== 'undefined' && !!navigator.usb,
  device: null,
  name: '',
  status: null,
  error: '',
  working: false,
  direct: storage.get('printDirect') === '1',
};
const listeners = new Set<() => void>();
const set = (change: Partial<State>) => { state = { ...state, ...change }; listeners.forEach((l) => l()); };

let ends: { out: number; in: number | null } | null = null;

/** Opens the printer and claims its printer interface. Explains the usual problems in plain words. */
async function open(d: USBDevice) {
  try {
    if (!d.opened) await d.open();
  } catch {
    throw new Error(platform.windows ? WINDOWS_HELP : 'The computer won’t let the browser open the printer. Quit any Brother app, unplug the printer and plug it back in, then connect again.');
  }
  if (!d.configuration) await d.selectConfiguration(1);
  const ifaces = d.configuration!.interfaces;
  const printer = ifaces.find((i) => i.alternate.interfaceClass === PRINTER_CLASS);
  if (!printer) {
    if (ifaces.some((i) => i.alternate.interfaceClass === STORAGE_CLASS)) {
      throw new Error('The printer is in Editor Lite mode. Press and hold its Editor Lite button until the green light goes off, then connect again.');
    }
    throw new Error('That device isn’t a Brother label printer.');
  }
  try {
    if (!printer.claimed) await d.claimInterface(printer.interfaceNumber);
  } catch {
    throw new Error(platform.windows ? WINDOWS_HELP : 'The computer is already using the printer. Quit P-touch Editor or any other Brother app, unplug the printer and plug it back in, then connect again.');
  }
  const out = printer.alternate.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
  const inn = printer.alternate.endpoints.find((e) => e.direction === 'in');
  if (!out) throw new Error('The printer didn’t offer a way to send labels.');
  ends = { out: out.endpointNumber, in: inn?.endpointNumber ?? null };
  pending = null;
}

/** Windows hands a USB printer to its own driver, which keeps the browser out. */
const WINDOWS_HELP = 'Windows is keeping the printer for Brother’s driver, so the browser can’t reach it. Either print through the print window with Brother’s driver (turn off direct printing), or switch the printer to the WinUSB driver once with Zadig. Both are explained under “Brother QL-600 not printing?”.';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The read waiting for the printer's next answer. A USB read stays open until the printer says something,
 * even after we stop waiting for it, so the next wait must reuse it; a second read would miss that answer.
 * Missing the "printed" answer is what stopped the pickup pass printing after a child's label.
 */
let pending: Promise<PrinterStatus | null> | null = null;

/** Reads one status answer, or null if none arrives in time. */
async function readOnce(d: USBDevice, ms: number): Promise<PrinterStatus | null> {
  if (!ends?.in) return null;
  pending ||= d.transferIn(ends.in, 32)
    .then((r) => (r.data && r.data.byteLength >= 32 ? readStatus(new Uint8Array(r.data.buffer, r.data.byteOffset, 32)) : null))
    .catch(() => null)
    .finally(() => { pending = null; });
  return Promise.race([pending, wait(ms).then(() => null)]);
}

async function send(d: USBDevice, bytes: Uint8Array) {
  // Large jobs go in pieces; the printer reads them as one stream.
  for (let i = 0; i < bytes.length; i += 16_384) await d.transferOut(ends!.out, bytes.slice(i, i + 16_384));
}

/** Asks the printer for its status: the roll loaded and any errors. */
export async function checkPrinter() {
  const d = state.device;
  if (!d) return null;
  try {
    await send(d, statusRequest());
    let s: PrinterStatus | null = null;
    for (let i = 0; i < 3 && !s; i++) s = await readOnce(d, 1500);
    set({ status: s, error: s ? '' : 'The printer didn’t answer. Check it’s turned on.' });
    return s;
  } catch (e) {
    set({ error: (e as Error).message });
    return null;
  }
}

async function use(d: USBDevice) {
  set({ working: true, error: '' });
  try {
    await open(d);
    set({ device: d, name: d.productName || 'Brother label printer' });
    await checkPrinter();
  } catch (e) {
    set({ device: null, error: (e as Error).message });
  } finally {
    set({ working: false });
  }
}

/** Shows the browser's list of Brother USB devices so someone can pick the printer. The browser remembers the choice. */
export async function connectPrinter() {
  if (!navigator.usb) return;
  try {
    const d = await navigator.usb.requestDevice({ filters: [{ vendorId: BROTHER }] });
    await use(d);
    if (state.device) setDirect(true);
  } catch (e) {
    // Closing the list without picking isn't an error worth showing.
    if ((e as Error).name !== 'NotFoundError') set({ error: (e as Error).message });
  }
}

/** Reconnects to a printer this browser was already allowed to use, without asking. */
export async function reconnectPrinter() {
  if (!navigator.usb || state.device || state.working) return;
  const d = (await navigator.usb.getDevices()).find((x) => x.vendorId === BROTHER);
  if (d) await use(d);
}

export async function forgetPrinter() {
  const d = state.device;
  set({ device: null, status: null, name: '' });
  setDirect(false);
  try { await d?.close(); await d?.forget?.(); } catch { /* already gone */ }
}

export function setDirect(on: boolean) {
  storage.set('printDirect', on ? '1' : '0');
  set({ direct: on });
}

/** Sends labels to the printer and waits for it to say they printed. Throws with the printer's own reason if not. */
export async function printDirect(labels: Bitmap[], media: Media) {
  const d = state.device;
  if (!d) throw new Error('The label printer isn’t connected. Connect it on the Print station page.');
  set({ working: true });
  try {
    // One complete job per label, waiting for each to finish: the same pattern as Brother's own tools,
    // and a problem (like the roll running out) stops at the label it happened on.
    for (const label of labels) {
      await send(d, encodeJob([label], media));
      const until = Date.now() + 10_000;
      let done = false;
      while (!done && Date.now() < until) {
        const s = await readOnce(d, 1500);
        if (!s) continue;
        set({ status: s });
        if (s.state === 'error') throw new Error(s.errors[0] || 'The printer reported a problem.');
        if (s.state === 'printed') done = true;
      }
      if (!done) throw new Error('The printer didn’t confirm the label printed. Check it, then print again from the Printed list.');
    }
  } finally {
    set({ working: false });
  }
}

if (state.supported) {
  navigator.usb!.addEventListener('disconnect', (e) => {
    if ((e as USBConnectionEvent).device === state.device) set({ device: null, status: null, error: 'The printer was unplugged.' });
  });
  navigator.usb!.addEventListener('connect', () => { reconnectPrinter(); });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
/** The printer's current state, for showing on screen. */
export const usePrinter = () => useSyncExternalStore(subscribe, () => state);
export const printerState = () => state;

/**
 * Whether labels can print on this device: straight to a connected printer, or through the print window
 * on a computer with a printer driver. Phones and tablets without a connected printer can't, so their labels
 * wait for the print station instead.
 */
export const printsOnThisDevice = () => (state.direct && !!state.device) || !platform.mobile;
