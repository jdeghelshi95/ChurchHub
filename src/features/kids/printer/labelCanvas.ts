import qrcode from 'qrcode-generator';
import type { LabelDesign } from '../types';
import type { LabelItem } from '../shared/labelItems';
import { DOTS_PER_MM, canvasSize, type Bitmap, type Media } from './qlRaster';

const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';

/** One block of text on a label. */
type Block = {
  text: string;
  /** Font size in mm at full scale. */
  size: number;
  weight: number;
  /** 'fill' prints white on black (allergies), 'line' draws a box around it. */
  box?: 'fill' | 'line';
  /** Lines it may wrap onto. 1 shrinks the text to fit instead. */
  lines?: number;
};

/**
 * Draws one label at 300 dpi: the child's details on the left, and the QR code and pickup code on the right.
 * Allergies, medical needs and food restrictions get their own boxes, wrapping onto more lines when long,
 * and flow under the QR code when they need the width. Text is as large as the label allows.
 * Both the USB printer and the print window print this same picture.
 */
export function drawLabel(item: LabelItem, design: LabelDesign, media: Media): { canvas: HTMLCanvasElement; bitmap: Bitmap } {
  const { width: W, height: H } = canvasSize(media);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  const mm = (n: number) => n * DOTS_PER_MM;
  const short = H <= mm(32);
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, H);
  c.textBaseline = 'top';

  const pad = mm(short ? 1.2 : 2);
  // The QR code and pickup code sit on the right: at the top of a wide label, at the bottom of an upright one,
  // and the full height of a short one. Text beside them is narrower; text above or below uses the full width.
  const upright = H > W * 1.2;
  const codeH = mm(short ? 3.2 : 4.6);
  const qrSize = short ? Math.min(H - pad * 2 - codeH - mm(0.4), mm(22)) : Math.min(mm(24), W * 0.34, H * 0.6);
  const qrX = W - pad - qrSize;
  const qrBlock = qrSize + mm(0.4) + codeH;
  const qrY = short ? (H - qrBlock) / 2 : upright ? H - pad - mm(8) - qrBlock : pad;
  const band = [qrY - mm(1.5), qrY + qrBlock + mm(1.5)];
  const colW = qrX - pad - mm(2.5);
  const widthAt = (y: number, h: number) => (short || (y < band[1] && y + h > band[0]) ? colW : W - pad * 2);

  const { blocks, bottom } = content(item, design, short);
  // Start large and shrink until it fits, so the text fills the label.
  const fitted = layout(c, blocks, bottom, { pad, H, widthAt, start: pad }, design.big ? 1.8 : 1.5, mm);

  // Draw.
  c.fillStyle = '#000';
  drawQr(c, item.qr, qrX, qrY, qrSize);
  c.font = `800 ${codeH}px ${FONT}`;
  c.textAlign = 'center';
  c.fillText(item.code.includes(' ') ? item.code : item.code.split('').join(' '), qrX + qrSize / 2, qrY + qrSize + mm(0.4));
  c.textAlign = 'left';
  for (const p of fitted) {
    c.font = `${p.weight} ${p.px}px ${FONT}`;
    if (p.box === 'fill') { c.fillStyle = '#000'; c.fillRect(pad, p.y, p.w, p.h); c.fillStyle = '#fff'; }
    if (p.box === 'line') { c.lineWidth = mm(0.45); c.strokeStyle = '#000'; c.strokeRect(pad + mm(0.22), p.y + mm(0.22), p.w - mm(0.45), p.h - mm(0.45)); }
    p.lines.forEach((t, i) => c.fillText(t, pad + (p.box ? mm(1.2) : 0), p.y + (p.box ? mm(0.7) : 0) + i * p.px * 1.12));
    c.fillStyle = '#000';
    if (p.rule) c.fillRect(pad, p.y + p.h - mm(0.6), p.w, mm(0.3));
  }

  const px = c.getImageData(0, 0, W, H).data;
  const bitmap: Bitmap = { width: W, height: H, luma: (x, y) => { const i = (y * W + x) * 4; return px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114; } };
  return { canvas, bitmap };
}

/** What a label says, top to bottom, and the small line pinned to its bottom edge. */
function content(item: LabelItem, design: LabelDesign, short: boolean): { blocks: (Block & { rule?: boolean })[]; bottom: Block | null } {
  const blocks: (Block & { rule?: boolean })[] = [];
  if (design.header && !short) blocks.push({ text: design.header.toUpperCase(), size: 2.8, weight: 700, rule: true });
  if (item.kind === 'child') {
    const d = item.d;
    blocks.push({ text: d.name.split(' ')[0].toUpperCase(), size: short ? 7 : 12, weight: 800 });
    const age = design.age && d.age != null ? ` · Age ${d.age}` : '';
    if (short) blocks.push({ text: `${d.name}${age}${design.room ? ` · ${d.room}` : ''}`, size: 2.8, weight: 600 });
    else {
      blocks.push({ text: `${d.name}${age}`, size: 3.6, weight: 500 });
      if (design.room) blocks.push({ text: d.room, size: 4.4, weight: 700 });
    }
    const need = (label: string, v: string | undefined, box: 'fill' | 'line') => v && blocks.push({ text: `${label}: ${v.toUpperCase()}`, size: short ? 2.6 : 3.8, weight: 700, box, lines: short ? 1 : 3 });
    if (design.allergy) need('ALLERGY', d.allergies, 'fill');
    if (design.medical) need('MEDICAL', d.medical, 'line');
    if (design.food) need('FOOD', d.food, 'line');
    const small = [design.parent && `Parent: ${d.parent}`, design.date && d.day, design.footer].filter(Boolean).join(' · ');
    return { blocks, bottom: small ? { text: small, size: short ? 2.2 : 2.9, weight: 500 } : null };
  }
  blocks.push({ text: 'PICKUP PASS', size: short ? 5.5 : 9, weight: 800 });
  blocks.push({ text: item.parent, size: short ? 3 : 4.4, weight: 700 });
  for (const k of item.kids) blocks.push({ text: `${k.name} · ${k.room}`, size: short ? 2.6 : 3.6, weight: 500, lines: short ? 1 : 2 });
  return { blocks, bottom: { text: `${item.day} · Show this to pick up`, size: short ? 2.2 : 2.9, weight: 500 } };
}

type Placed = { lines: string[]; px: number; weight: number; y: number; w: number; h: number; box?: 'fill' | 'line'; rule?: boolean };

/** Places every block at the largest scale that fits the label, cutting long text short only as a last resort. */
function layout(c: CanvasRenderingContext2D, blocks: (Block & { rule?: boolean })[], bottom: Block | null, g: { pad: number; H: number; widthAt: (y: number, h: number) => number; start: number }, top: number, mm: (n: number) => number): Placed[] {
  const MIN = 0.5;
  for (let scale = top; ; scale -= 0.05) {
    const last = scale - 0.05 < MIN;
    const out: Placed[] = [];
    let y = g.start;
    let ok = true;
    const bottomPx = bottom ? mm(bottom.size * Math.max(scale, 0.8)) : 0;
    const limit = g.H - g.pad - (bottom ? bottomPx * 1.15 + mm(0.5) : 0);
    for (const b of blocks) {
      const inner = b.box ? mm(2.4) : 0;
      // Try the full width; if the block would then run beside the QR code, use the narrower column.
      const place = (full: number) => {
        const width = full - inner;
        let px = mm(b.size * scale);
        let lines: string[] | null;
        if ((b.lines || 1) === 1) {
          px = shrink(c, b.text, width, px, b.weight, mm(1.6));
          lines = [last ? clip(c, b.text, width, px, b.weight) : b.text];
        } else {
          lines = wrap(c, b.text, width, px, b.weight, b.lines!);
          if (!lines && last) lines = wrap(c, b.text, width, px, b.weight, b.lines!, true);
        }
        const h = lines ? lines.length * px * 1.12 + (b.box ? mm(1.2) : 0) + (b.rule ? mm(1) : 0) : 0;
        return { lines, px, h, full };
      };
      const wide = g.widthAt(y, 0) === g.widthAt(-1e6, 0) ? place(g.widthAt(-1e6, 0)) : null;
      const p = wide && wide.lines && g.widthAt(y, wide.h) === wide.full ? wide : place(g.widthAt(y, 1e6));
      if (!p.lines) { ok = false; break; }
      out.push({ lines: p.lines, px: p.px, weight: b.weight, y, w: b.box ? Math.min(p.full, measure(c, p.lines, p.px, b.weight) + inner) : p.full, h: p.h, box: b.box, rule: b.rule });
      y += p.h + mm(b.box ? 0.9 : 0.5);
    }
    if (ok && (y <= limit || last)) {
      if (bottom) {
        const width = g.widthAt(g.H - g.pad - bottomPx, bottomPx);
        const px = shrink(c, bottom.text, width, bottomPx, bottom.weight, mm(1.6));
        out.push({ lines: [clip(c, bottom.text, width, px, bottom.weight)], px, weight: bottom.weight, y: g.H - g.pad - px * 1.05, w: width, h: px });
      }
      return out;
    }
  }
}

const setFont = (c: CanvasRenderingContext2D, px: number, weight: number) => { c.font = `${weight} ${px}px ${FONT}`; };
const measure = (c: CanvasRenderingContext2D, lines: string[], px: number, weight: number) => { setFont(c, px, weight); return Math.max(...lines.map((l) => c.measureText(l).width)); };

/** The largest size up to px that fits text on one line, but no smaller than min. */
function shrink(c: CanvasRenderingContext2D, text: string, width: number, px: number, weight: number, min: number) {
  while (px > min && measure(c, [text], px, weight) > width) px -= 2;
  return px;
}

/** Text cut short with an ellipsis so it fits on one line. */
function clip(c: CanvasRenderingContext2D, text: string, width: number, px: number, weight: number) {
  if (measure(c, [text], px, weight) <= width) return text;
  let t = text;
  while (t.length > 1 && measure(c, [t + '…'], px, weight) > width) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

/** Splits text into at most max lines that fit the width, or null if it can't (unless cut, which shortens the last line). */
function wrap(c: CanvasRenderingContext2D, text: string, width: number, px: number, weight: number, max: number, cut = false): string[] | null {
  setFont(c, px, weight);
  const lines: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (c.measureText(next).width <= width) { cur = next; continue; }
    if (cur) lines.push(cur);
    cur = word;
  }
  if (cur) lines.push(cur);
  const fits = lines.length <= max && lines.every((l) => c.measureText(l).width <= width);
  if (fits) return lines;
  if (!cut) return null;
  const kept = lines.slice(0, max);
  kept[max - 1] = clip(c, lines.slice(max - 1).join(' '), width, px, weight);
  return kept.map((l) => clip(c, l, width, px, weight));
}

/**
 * The label as the printer lays it on the tape: turned a quarter turn when it runs along the tape,
 * the same way the USB route turns it. The print window prints this, so both routes match.
 */
export function onTape(canvas: HTMLCanvasElement, media: Media): HTMLCanvasElement {
  if (!media.rotate) return canvas;
  const out = document.createElement('canvas');
  out.width = canvas.height;
  out.height = canvas.width;
  const c = out.getContext('2d')!;
  // A quarter turn counter-clockwise: the label's top edge ends up on the left of the tape.
  c.translate(0, out.height);
  c.rotate(-Math.PI / 2);
  c.drawImage(canvas, 0, 0);
  return out;
}

/** A QR code as solid squares, so it scans cleanly at label size. */
function drawQr(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const cell = Math.floor(size / n);
  const off = Math.floor((size - cell * n) / 2);
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) c.fillRect(x + off + col * cell, y + off + r * cell, cell, cell);
}
