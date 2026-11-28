import qrcode from 'qrcode-generator';

/** What a pickup pass's QR code holds: the day and the family's code. */
export const passText = (date: string, code: string) => `CHURCHHUB:${date}:${code}`;
/** Reads a scanned pass back into its day and code. */
export const readPass = (raw: string) => {
  const m = raw.match(/^CHURCHHUB:(\d{4}-\d\d-\d\d):(\d{4})$/);
  return m ? { date: m[1], code: m[2] } : null;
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
