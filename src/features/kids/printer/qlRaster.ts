// Brother QL raster commands, for printing labels straight to a QL-600 (or QL-500/570/700/800) over USB.
// Follows Brother's raster command reference as implemented by the open-source brother_ql driver, with the
// QL-600 treated like the QL-700: 300 dpi, 720-dot lines (90 bytes), no compression, auto-cut.
// It has no browser code, so it can be checked byte for byte against brother_ql (see README).

/** A DK roll as the printer sees it. across is the printable width in dots; lines is the length for die-cut labels. */
export type Media = {
  id: string;
  kind: 'endless' | 'diecut';
  /** Tape width and label length in mm, as the printer reports and expects them (length 0 when continuous). */
  tapeW: number;
  tapeL: number;
  across: number;
  lines: number;
  rightMargin: number;
  feedMargin: number;
  /** The label design is drawn wider than tall, so it turns 90° to run along the tape. */
  rotate: boolean;
  /** For continuous rolls: how long each label is, in mm. */
  lengthMm?: number;
};

/** The DK rolls the label design supports, by the ids in shared/labels.js. */
export const MEDIA: Record<string, Media> = {
  c62: { id: 'c62', kind: 'endless', tapeW: 62, tapeL: 0, across: 696, lines: 0, rightMargin: 12, feedMargin: 35, rotate: true, lengthMm: 100 },
  c29: { id: 'c29', kind: 'endless', tapeW: 29, tapeL: 0, across: 306, lines: 0, rightMargin: 6, feedMargin: 35, rotate: true, lengthMm: 90 },
  d1201: { id: 'd1201', kind: 'diecut', tapeW: 29, tapeL: 90, across: 306, lines: 991, rightMargin: 6, feedMargin: 0, rotate: true },
  d1209: { id: 'd1209', kind: 'diecut', tapeW: 62, tapeL: 29, across: 696, lines: 271, rightMargin: 12, feedMargin: 0, rotate: false },
  d1202: { id: 'd1202', kind: 'diecut', tapeW: 62, tapeL: 100, across: 696, lines: 1109, rightMargin: 12, feedMargin: 0, rotate: true },
};

/**
 * The roll set up for a label design. On a 62 mm roll the label can also stand upright (tall), with the text
 * running across the tape instead of along it.
 */
export function mediaFor(sizeId: string | undefined, tall?: boolean): Media {
  const m = MEDIA[sizeId || 'c62'] || MEDIA.c62;
  if (!tall || m.tapeW !== 62 || !m.rotate) return m;
  return { ...m, rotate: false };
}

/** The size of one label as it comes out of the printer, in mm: the tape's width, and how long the label is. */
export function pageSize(m: Media) {
  return { w: m.tapeW, h: m.kind === 'diecut' ? m.tapeL : m.lengthMm || 40 };
}

export const DOTS_PER_MM = 300 / 25.4;
const LINE_DOTS = 720;
const LINE_BYTES = LINE_DOTS / 8;

/**
 * The size to draw a label at, in dots, before it is turned to run along the tape.
 * Continuous rolls take the length set for the label; die-cut labels have a fixed size.
 */
export function canvasSize(m: Media) {
  const length = m.kind === 'diecut' ? m.lines : Math.round((m.lengthMm || 40) * DOTS_PER_MM);
  return m.rotate ? { width: length, height: m.across } : { width: m.across, height: length };
}

/** A drawn label: its size, and how dark each pixel is (0 black to 255 white). */
export type Bitmap = { width: number; height: number; luma: (x: number, y: number) => number };

/** Pixels darker than this print. brother_ql's default threshold of 70% works out to the same cut-off. */
const INK_BELOW = 180;

/** Turns one drawn label into raster lines: rotated onto the tape, placed at the printable edge, and mirrored. */
function rasterLines(b: Bitmap, m: Media): Uint8Array[] {
  // After turning, x runs across the tape (0..across) and y along it.
  const across = m.rotate ? b.height : b.width;
  const length = m.rotate ? b.width : b.height;
  if (across !== m.across) throw new Error(`The label is ${across} dots across, but this roll needs ${m.across}.`);
  if (m.kind === 'diecut' && length !== m.lines) throw new Error(`The label is ${length} dots long, but this roll needs ${m.lines}.`);
  // Turning 90° counter-clockwise, like brother_ql: the new pixel (x, y) comes from the old (W - 1 - y, x).
  const at = m.rotate ? (x: number, y: number) => b.luma(b.width - 1 - y, x) : b.luma;
  const left = LINE_DOTS - across - m.rightMargin;
  const rows: Uint8Array[] = [];
  for (let y = 0; y < length; y++) {
    const row = new Uint8Array(LINE_BYTES);
    for (let x = 0; x < across; x++) {
      if (at(x, y) >= INK_BELOW) continue;
      // The printer expects each line mirrored left to right.
      const dot = LINE_DOTS - 1 - (left + x);
      row[dot >> 3] |= 0x80 >> (dot & 7);
    }
    rows.push(row);
  }
  return rows;
}

/** Everything the printer needs to print these labels, one after another, cutting after each. */
export function encodeJob(labels: Bitmap[], m: Media): Uint8Array {
  const out: number[] = [];
  const push = (...bytes: number[]) => { for (const b of bytes) out.push(b); };
  // Clear anything half-received, then start fresh.
  for (let i = 0; i < 200; i++) out.push(0);
  push(0x1b, 0x40);
  labels.forEach((b, page) => {
    const rows = rasterLines(b, m);
    push(0x1b, 0x69, 0x53); // status request
    // Media and quality: type, width and length are given, high quality, and the number of lines.
    const n = rows.length;
    push(0x1b, 0x69, 0x7a, 0x80 | 0x02 | 0x04 | 0x08 | 0x40, m.kind === 'diecut' ? 0x0b : 0x0a, m.tapeW, m.tapeL, n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff, page === 0 ? 0 : 1, 0);
    push(0x1b, 0x69, 0x4d, 0x40); // auto cut on
    push(0x1b, 0x69, 0x41, 0x01); // cut after every label
    push(0x1b, 0x69, 0x4b, 0x08); // cut at the end
    push(0x1b, 0x69, 0x64, m.feedMargin & 0xff, (m.feedMargin >> 8) & 0xff); // margin
    for (const row of rows) { push(0x67, 0x00, LINE_BYTES); for (const b of row) out.push(b); }
    // Form feed between labels, and print-and-finish after the last.
    push(page === labels.length - 1 ? 0x1a : 0x0c);
  });
  return Uint8Array.from(out);
}

/** The bytes that ask the printer how it is: it answers with 32 bytes of status. */
export function statusRequest(): Uint8Array {
  const out = new Uint8Array(200 + 5);
  out.set([0x1b, 0x40, 0x1b, 0x69, 0x53], 200);
  return out;
}

export type PrinterStatus = {
  /** The roll loaded, matched to one the label design supports, if it is one of those. */
  mediaId: string | null;
  media: string;
  errors: string[];
  /** 'ready', 'printed' after a job finishes, or 'error'. */
  state: 'ready' | 'printed' | 'error' | 'busy';
};

const ERRORS_1 = ['There’s no roll in the printer.', 'The labels have run out.', 'The cutter is jammed.', '', 'The printer is busy.', 'The printer is off.', '', ''];
const ERRORS_2 = ['The roll needs replacing.', 'The printer’s memory is full.', 'Something went wrong talking to the printer.', '', 'The cover is open.', '', 'The labels can’t feed. The roll may have run out.', 'The printer has a system error. Turn it off and on.'];

/** Reads the printer's 32-byte status answer. */
export function readStatus(d: Uint8Array): PrinterStatus {
  if (d.length < 32 || d[0] !== 0x80 || d[1] !== 0x20 || d[2] !== 0x42) throw new Error('The printer answered in a way this page doesn’t understand.');
  const errors: string[] = [];
  for (let i = 0; i < 8; i++) {
    if (d[8] & (1 << i) && ERRORS_1[i]) errors.push(ERRORS_1[i]);
    if (d[9] & (1 << i) && ERRORS_2[i]) errors.push(ERRORS_2[i]);
  }
  const width = d[10], type = d[11], length = d[17];
  const mediaId = Object.values(MEDIA).find((m) => m.tapeW === width && (type === 0x0a ? m.kind === 'endless' : type === 0x0b && m.kind === 'diecut' && m.tapeL === length))?.id || null;
  const media = type === 0x00 ? 'No roll' : `${width} mm ${type === 0x0a ? 'continuous roll' : `× ${length} mm labels`}`;
  const state = d[18] === 0x02 || errors.length ? 'error' : d[18] === 0x01 ? 'printed' : d[19] === 0x01 ? 'busy' : 'ready';
  return { mediaId, media, errors, state };
}
