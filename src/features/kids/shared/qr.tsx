import qrcode from 'qrcode-generator';

/** Pickup codes: 4 characters, with no look-alikes (0, O, 1, I, L). */
export const CODE_CHARS = /[^2-9A-HJKMNP-Z]/g;
/** What a QR code holds: the day and one or more pickup codes ("K7QX, R2DM" on a family's pass). */
export const passText = (date: string, codes: string) => `CHURCHOPS:${date}:${codes.toUpperCase().split(/[^0-9A-Z]+/).filter(Boolean).join(',')}`;
/** Reads a scanned pass or label back into its day and codes. */
export const readPass = (raw: string) => {
  const m = raw.match(/^CHURCH(?:OPS|HUB):(\d{4}-\d\d-\d\d):([0-9A-Z]{4}(?:,[0-9A-Z]{4})*)$/);
  return m ? { date: m[1], codes: m[2].split(',') } : null;
};

/** A QR code as an SVG string, which printing and the page both use. */
export function qrSvg(text: string) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

/** A QR code drawn on the page. The code is always shown as digits too, so a pass works without a camera. */
export function Qr({ text, className }: { text: string; className?: string }) {
  // The SVG comes from the QR library and contains only shapes, so it is safe to insert.
  return <span className={className} dangerouslySetInnerHTML={{ __html: qrSvg(text) }} />;
}
