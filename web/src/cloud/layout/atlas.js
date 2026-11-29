// Draws every word once, at one reference size, into a single canvas, and reads it back
// with one getImageData. The result serves two purposes:
//
// - the layout needs to know which pixels of each word have ink (`ink`), so that smaller
//   words can go inside and between the letters of larger ones;
// - the renderer uses the same picture (`coverage`) as its first, coarse texture.
//
// Each word gets its tight ink rectangle and the offset of that rectangle from the text
// origin (alphabetic baseline). Both scale linearly with the font size, so nothing here
// has to be measured again for other sizes.

const WIDTH = 4096;
const MAX_HEIGHT = 4096;
// Pixels kept clear around each word, so that smaller copies of the texture (mipmaps)
// don't pick up the neighbours
const GAP = 6;

/**
 * `texts`: unique strings. `font(size)`: the CSS font for a size in pixels. `reference`: font size in pixels;
 * it is lowered when the words don't fit into the largest texture.
 *
 * Returns {ink, coverage, width, height, reference, words}, where words[i] is
 * {text, ax, ay, w0, h0, ref, bx, by}: the ink rectangle (ax, ay, w0, h0) inside the atlas
 * and its offset (bx, by) from the text origin.
 */
export function createAtlas(texts, font, reference = 64) {
  const canvas = document.createElement('canvas');
  let cells;
  let height;
  for (;;) {
    ({ cells, height } = arrange(canvas, texts, font, reference));
    if (height <= MAX_HEIGHT || reference <= 16) break;
    reference = Math.floor(reference * Math.sqrt(MAX_HEIGHT / height) * 0.97);
  }
  height = Math.min(height, MAX_HEIGHT);

  canvas.width = WIDTH;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.font = font(reference);
  context.textBaseline = 'alphabetic';
  context.fillStyle = '#000';
  for (const cell of cells) context.fillText(cell.text, cell.ox, cell.oy);

  const data = context.getImageData(0, 0, WIDTH, height).data;
  const coverage = new Uint8Array(WIDTH * height);
  const ink = new Uint8Array(WIDTH * height);
  for (let i = 0, j = 3; i < coverage.length; i++, j += 4) {
    const alpha = data[j];
    coverage[i] = alpha;
    if (alpha >= 128) ink[i] = 1;
  }

  const words = cells.map((cell) => {
    let x0 = cell.w, y0 = cell.h, x1 = -1, y1 = -1;
    const yEnd = Math.min(cell.h, height - cell.cy);
    for (let y = 0; y < yEnd; y++) {
      const row = (cell.cy + y) * WIDTH + cell.cx;
      for (let x = 0; x < cell.w; x++) {
        if (!ink[row + x]) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    // A word without ink (spaces, control characters) takes no room
    if (x1 < 0) return { text: cell.text, ax: 0, ay: 0, w0: 0, h0: 0, ref: reference, bx: 0, by: 0 };
    return {
      text: cell.text,
      ax: cell.cx + x0,
      ay: cell.cy + y0,
      w0: x1 - x0 + 1,
      h0: y1 - y0 + 1,
      ref: reference,
      bx: cell.cx + x0 - cell.ox,
      by: cell.cy + y0 - cell.oy
    };
  });

  return { ink, coverage, width: WIDTH, height, reference, words };
}

function arrange(canvas, texts, font, reference) {
  const context = canvas.getContext('2d');
  context.font = font(reference);
  const cells = [];
  let cx = 0, cy = 0, shelf = 0;
  for (const text of texts) {
    const m = context.measureText(text);
    const left = Math.ceil(m.actualBoundingBoxLeft) + GAP;
    const right = Math.ceil(m.actualBoundingBoxRight) + GAP;
    const ascent = Math.ceil(m.actualBoundingBoxAscent) + GAP;
    const descent = Math.ceil(m.actualBoundingBoxDescent) + GAP;
    const w = Math.min(WIDTH, left + right), h = ascent + descent;
    if (cx + w > WIDTH) {
      cx = 0;
      cy += shelf;
      shelf = 0;
    }
    cells.push({ text, cx, cy, w, h, ox: cx + left, oy: cy + ascent });
    cx += w;
    if (h > shelf) shelf = h;
  }
  return { cells, height: cy + shelf };
}
