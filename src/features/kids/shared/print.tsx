import { useMemo, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import type { LabelDesign } from '../types';
import { drawLabel, onTape } from '../printer/labelCanvas';
import { MEDIA, mediaFor, pageSize } from '../printer/qlRaster';
import { printDirect, printerState } from '../printer/usbPrinter';
import type { LabelItem } from './labelItems';

let root: Root | null = null;

/**
 * Draws something into the hidden print area and opens the print window. Only the print area prints.
 * With a page size, each page is exactly one label of that size with no margins, which label printers
 * like the Brother QL-600 need; without one (the door poster) it prints on a normal page.
 */
export function printNode(node: ReactNode, page: { w: number; h: number } | null) {
  const el = document.getElementById('print-root')!;
  let style = document.getElementById('print-page') as HTMLStyleElement | null;
  if (!style) { style = document.createElement('style'); style.id = 'print-page'; document.head.append(style); }
  style.textContent = page ? `@page { size: ${page.w}mm ${page.h}mm; margin: 0; }` : '@page { size: auto; margin: 12mm; }';
  root ||= createRoot(el);
  flushSync(() => root!.render(node));
  return new Promise<void>((done) => setTimeout(() => { window.print(); done(); }, 60));
}

/**
 * Prints labels. With a Brother printer connected over USB and direct printing on, they go straight to it
 * on the roll it reports (no print window). Otherwise they open in the print window, one label per page,
 * each page the tape's width by the label's length, so Brother's driver prints them at full size the right
 * way round. Both routes print the same picture. Throws if the printer reports a problem.
 */
export async function printLabels(items: LabelItem[], design: LabelDesign) {
  if (!items.length) return;
  const p = printerState();
  if (p.direct && p.device) {
    const roll = p.status?.mediaId && MEDIA[p.status.mediaId] ? p.status.mediaId : design.size;
    const media = mediaFor(roll, design.tall);
    await printDirect(items.map((it) => drawLabel(it, design, media).bitmap), media);
    return;
  }
  const media = mediaFor(design.size, design.tall);
  const page = pageSize(media);
  const pictures = items.map((it) => onTape(drawLabel(it, design, media).canvas, media).toDataURL());
  await printNode(
    <div className="tape">{pictures.map((src, i) => <img key={i} src={src} alt="" style={{ width: `${page.w}mm`, height: `${page.h}mm` }} />)}</div>,
    page,
  );
}

/** A label drawn on screen at real size, the way it reads once it's off the roll. */
export function LabelPreview({ item, design }: { item: LabelItem; design: LabelDesign }) {
  const media = mediaFor(design.size, design.tall);
  const src = useMemo(() => drawLabel(item, design, media).canvas.toDataURL(), [item, design, media]);
  const page = pageSize(media);
  const [w, h] = media.rotate ? [page.h, page.w] : [page.w, page.h];
  return <img src={src} alt="Label preview" className="max-w-none rounded-md bg-white shadow-md ring-1 ring-gray-900/10" style={{ width: `${w}mm`, height: `${h}mm` }} />;
}
