import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { DEFAULT_LABEL_SIZE, labelSize as findSize } from '../../../../shared/labels.js';
import type { LabelDesign } from '../types';
import { drawLabel } from '../printer/labelCanvas';
import { MEDIA } from '../printer/qlRaster';
import { printDirect, printerState } from '../printer/usbPrinter';
import type { LabelItem } from './labelItems';
import { Qr } from './qr';

const labelSize = (id?: string | null) => findSize(id) as { id: string; roll: string; name: string; w: number; h: number };

let root: Root | null = null;

/**
 * Draws something into the hidden print area and opens the print window. Only the print area prints.
 * With a label size, each page is exactly one label of that size with no margins, which label printers
 * like the Brother QL-600 need; without one (the door poster) it prints on a normal page.
 */
export function printNode(node: ReactNode, sizeId?: string | null) {
  const el = document.getElementById('print-root')!;
  const size = sizeId === null ? null : labelSize(sizeId);
  let style = document.getElementById('print-page') as HTMLStyleElement | null;
  if (!style) { style = document.createElement('style'); style.id = 'print-page'; document.head.append(style); }
  style.textContent = size ? `@page { size: ${size.w}mm ${size.h}mm; margin: 0; }` : '@page { size: auto; margin: 12mm; }';
  root ||= createRoot(el);
  flushSync(() => root!.render(size ? <LabelPages sizeId={size.id}>{node}</LabelPages> : node));
  return new Promise<void>((done) => setTimeout(() => { window.print(); done(); }, 60));
}

/** Sizes the labels inside it to one roll. Short labels (29 mm) use a tighter layout; tall ones (62 mm) print bigger. Also used for the on-screen preview. */
export function LabelPages({ sizeId, children, preview }: { sizeId?: string; children: ReactNode; preview?: boolean }) {
  const s = labelSize(sizeId);
  return (
    <div className={`labels${s.h <= 30 ? ' short' : s.h >= 55 ? ' tall' : ''}${preview ? ' preview' : ''}`} style={{ '--lw': `${s.w}mm`, '--lh': `${s.h}mm` } as React.CSSProperties}>
      {children}
    </div>
  );
}

export type LabelData = { name: string; age?: number; room: string; allergies?: string; medical?: string; parent: string; day: string; code: string; qr: string };

/** One child's label. What it shows comes from the label design on the Rooms and labels page. */
export function ChildLabel({ o, d }: { o: LabelDesign; d: LabelData }) {
  return (
    <div className={`label${o.big ? ' big' : ''}`}>
      {o.header && <div className="lhead">{o.header}</div>}
      <div>
        <div className="lname">{d.name.split(' ')[0].toUpperCase()}</div>
        <div>{d.name}{o.age && d.age != null ? ` · Age ${d.age}` : ''}</div>
        {o.room && <div><b>{d.room}</b></div>}
        {o.allergy && d.allergies && <div className="lwarn">ALLERGY: {d.allergies.toUpperCase()}</div>}
        {o.medical && d.medical && <div className="lwarn">MEDICAL: {d.medical.toUpperCase()}</div>}
        {o.parent && <div className="lsmall">Parent: {d.parent}</div>}
        {o.date && <div className="lsmall">{d.day}</div>}
        {o.footer && <div className="lsmall">{o.footer}</div>}
      </div>
      <div className="lcode"><Qr text={d.qr} /><b>{d.code}</b></div>
    </div>
  );
}

/** Labels drawn as a printable page, for the print window. */
export function LabelItems({ items, design }: { items: LabelItem[]; design: LabelDesign }) {
  return (
    <>
      {items.map((it, i) => it.kind === 'child' ? (
        <ChildLabel key={i} o={design} d={{ ...it.d, age: it.d.age ?? undefined, code: it.code, qr: it.qr }} />
      ) : (
        <div key={i} className={`label${design.big ? ' big' : ''}`}>
          {design.header && <div className="lhead">{design.header}</div>}
          <div>
            <div className="lname" style={{ fontSize: '16pt' }}>PICKUP PASS</div>
            <div><b>{it.parent}</b></div>
            {it.kids.map((k, j) => <div key={j}>{k.name} · {k.room}</div>)}
            <div className="lsmall">{it.day} · Show this to pick up</div>
          </div>
          <div className="lcode"><Qr text={it.qr} /><b>{it.code}</b></div>
        </div>
      ))}
    </>
  );
}

/**
 * Prints labels. With a Brother printer connected over USB and direct printing on, they go straight to it
 * on the roll it reports (no print window); otherwise they open in the browser's print window at the
 * label size chosen on Rooms and labels. Throws if the printer reports a problem.
 */
export async function printLabels(items: LabelItem[], design: LabelDesign) {
  if (!items.length) return;
  const p = printerState();
  if (p.direct && p.device) {
    const media = MEDIA[p.status?.mediaId || design.size || DEFAULT_LABEL_SIZE] || MEDIA[DEFAULT_LABEL_SIZE];
    await printDirect(items.map((it) => drawLabel(it, design, media).bitmap), media);
    return;
  }
  await printNode(<LabelItems items={items} design={design} />, design.size);
}
