// Label sizes for Brother QL printers (QL-600, QL-700, QL-800 and similar), by the DK roll loaded.
// w and h are the printed page in millimetres, as the browser sends it. The API and the web app both use this list.
export const LABEL_SIZES = [
  { id: 'c62', roll: 'DK-2205', name: '62 mm continuous roll (100 mm long, sideways)', w: 100, h: 62 },
  { id: 'd1201', roll: 'DK-1201', name: '29 × 90 mm address labels', w: 90, h: 29 },
  { id: 'd1209', roll: 'DK-1209', name: '29 × 62 mm small address labels', w: 62, h: 29 },
  { id: 'd1202', roll: 'DK-1202', name: '62 × 100 mm shipping labels', w: 100, h: 62 },
  { id: 'c29', roll: 'DK-2210', name: '29 mm continuous roll', w: 90, h: 29 },
];
export const DEFAULT_LABEL_SIZE = 'c62';
export const labelSize = (id) => LABEL_SIZES.find((s) => s.id === id) || LABEL_SIZES.find((s) => s.id === DEFAULT_LABEL_SIZE);
