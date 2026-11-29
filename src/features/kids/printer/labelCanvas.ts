import qrcode from 'qrcode-generator';
import type { LabelDesign } from '../types';
import type { LabelItem } from '../shared/labelItems';
import { DOTS_PER_MM, canvasSize, type Bitmap, type Media } from './qlRaster';

const FONT = 'Inter, "Helvetica Neue", Arial, sans-serif';

/**
 * Draws one label at 300 dpi for direct printing, in the same layout as the printed page:
 * the child's details on the left, and the QR code with the pickup code on the right.
 */
export function drawLabel(item: LabelItem, design: LabelDesign, media: Media): { canvas: HTMLCanvasElement; bitmap: Bitmap } {
  const { width: W, height: H } = canvasSize(media);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  const mm = (n: number) => n * DOTS_PER_MM;
  const short = H <= mm(30);
  // Text and the QR code grow with the label: a 62 mm tall label prints everything half as big again.
  const grow = short ? 0.85 : Math.min(1.5, Math.max(1, H / mm(40)));
  const scale = (design.big ? 1.2 : 1) * grow;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#000';
  c.strokeStyle = '#000';
  c.textBaseline = 'top';

  const pad = mm(short ? 1.5 : 2.5);
  // The QR code and pickup code on the right.
  const codeH = mm(short ? 3.8 : 4.6 * grow);
  const qrSize = Math.min(mm(22 * grow), H - pad * 2 - codeH - mm(1));
  const qrX = W - pad - qrSize;
  const qrY = Math.max(pad, (H - qrSize - codeH - mm(1)) / 2);
  drawQr(c, item.qr, qrX, qrY, qrSize);
  c.font = `800 ${codeH}px ${FONT}`;
  c.textAlign = 'center';
  c.fillText(item.code.split('').join(' '), qrX + qrSize / 2, qrY + qrSize + mm(1));
  c.textAlign = 'left';

  // Text on the left, top to bottom, stopping before the bottom edge.
  const textW = qrX - pad * 2;
  let y = pad;
  const line = (text: string, sizeMm: number, weight = 500, box = false) => {
    if (!text) return;
    const size = fit(c, text, textW - (box ? mm(2) : 0), mm(sizeMm * scale), weight);
    if (y + size > H - pad) return;
    c.font = `${weight} ${size}px ${FONT}`;
    if (box) {
      const w = Math.min(textW, c.measureText(text).width + mm(2));
      c.lineWidth = mm(0.5);
      c.strokeRect(pad, y, w, size + mm(1));
      c.fillText(text, pad + mm(1), y + mm(0.6));
      y += size + mm(1.8);
    } else {
      c.fillText(text, pad, y);
      y += size * 1.18;
    }
  };

  if (design.header && !short) {
    line(design.header.toUpperCase(), 2.6, 700);
    c.fillRect(pad, y - mm(0.4), textW, mm(0.3));
    y += mm(0.8);
  }
  if (item.kind === 'child') {
    const d = item.d;
    line(d.name.split(' ')[0].toUpperCase(), short ? 6.5 : 7.5, 800);
    line(`${d.name}${design.age && d.age != null ? ` · Age ${d.age}` : ''}`, 3.1);
    if (design.room) line(d.room, 3.2, 700);
    if (design.allergy && d.allergies) line(`ALLERGY: ${d.allergies.toUpperCase()}`, 2.9, 700, true);
    if (design.medical && d.medical) line(`MEDICAL: ${d.medical.toUpperCase()}`, 2.9, 700, true);
    if (design.parent) line(`Parent: ${d.parent}`, 2.5);
    if (design.date) line(d.day, 2.5);
    if (design.footer) line(design.footer, 2.5);
  } else {
    line('PICKUP PASS', short ? 5 : 5.5, 800);
    line(item.parent, 3.1, 700);
    for (const k of item.kids) line(`${k.name} · ${k.room}`, 2.9);
    line(`${item.day} · Show this to pick up`, 2.5);
  }

  const px = c.getImageData(0, 0, W, H).data;
  const bitmap: Bitmap = { width: W, height: H, luma: (x, y) => { const i = (y * W + x) * 4; return px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114; } };
  return { canvas, bitmap };
}

/** The largest font size up to max that fits text in width. */
function fit(c: CanvasRenderingContext2D, text: string, width: number, max: number, weight: number) {
  let size = max;
  c.font = `${weight} ${size}px ${FONT}`;
  while (size > 12 && c.measureText(text).width > width) {
    size -= 2;
    c.font = `${weight} ${size}px ${FONT}`;
  }
  return size;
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
