import { dayName, setupAt } from '@/lib/dates';
import { ROLES, groupInk, groupOf } from '@/lib/roles';
import type { Service } from '@/lib/types';

const FONT = 'Inter, system-ui, sans-serif';
/** Fonts the image uses, so it can wait for them before drawing. */
export const REMINDER_FONTS = [`700 72px Inter`, `600 32px Inter`, `500 28px Inter`];

/**
 * Draws a shareable picture of one service's lineup.
 * nameFor returns who is on a slot, or null when it needs someone.
 */
export function drawReminder(canvas: HTMLCanvasElement, s: Service, nameFor: (role: string) => { name: string; missing: boolean }) {
  const list = ROLES.filter((r) => r in s.slots);
  const W = 1080, P = 48, HEAD = 216, ROW = 92, GAP = 12, FOOT = 76;
  canvas.width = W;
  canvas.height = HEAD + list.length * (ROW + GAP) + FOOT;
  const x = canvas.getContext('2d')!;
  const box = (a: number, b: number, w: number, h: number, r: number, fill: string) => {
    x.fillStyle = fill;
    x.beginPath();
    if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h);
    x.fill();
  };

  x.fillStyle = '#f5f6fa';
  x.fillRect(0, 0, W, canvas.height);
  const g = x.createLinearGradient(0, 0, W, HEAD);
  g.addColorStop(0, '#4f46e5'); g.addColorStop(0.55, '#7c3aed'); g.addColorStop(1, '#0ea5e9');
  x.fillStyle = g;
  x.fillRect(0, 0, W, HEAD - 24);

  x.textBaseline = 'middle';
  x.fillStyle = 'rgba(255,255,255,.75)';
  x.font = `600 32px ${FONT}`;
  x.fillText('Church Hub', P, 62);
  x.fillStyle = '#fff';
  x.font = `700 64px ${FONT}`;
  x.fillText(dayName(s.date), P, 128);
  x.textAlign = 'right';
  x.fillStyle = '#fde68a';
  x.font = `700 48px ${FONT}`;
  x.fillText(`Setup ${setupAt(s.date)}`, W - P, 128);
  x.textAlign = 'left';

  list.forEach((r, i) => {
    const y = HEAD + i * (ROW + GAP);
    const [ink, tint] = groupInk(groupOf(r));
    const { name: full, missing } = nameFor(r);
    box(P, y, W - P * 2, ROW, 18, tint);
    box(P, y, 10, ROW, 5, ink);
    x.fillStyle = ink;
    x.font = `600 30px ${FONT}`;
    x.fillText(r, P + 36, y + ROW / 2);
    // Shrink long names to fit, then cut them short if they still don't.
    let name = full, size = 38;
    const room = W - P * 2 - 340 - 28;
    do { x.font = `600 ${size}px ${FONT}`; size -= 2; } while (x.measureText(name).width > room && size >= 24);
    while (x.measureText(name).width > room && name.length > 1) name = name.slice(0, -2) + '…';
    x.fillStyle = missing ? '#be123c' : '#111827';
    x.fillText(name, P + 340, y + ROW / 2);
  });

  x.fillStyle = '#4b5563';
  x.font = `500 28px ${FONT}`;
  x.fillText('Can’t make it? Please contact your leader.', P, canvas.height - FOOT / 2);
}
