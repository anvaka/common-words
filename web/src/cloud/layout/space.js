// Core placement step of the proposed design. Pure typed-array code: no DOM, no canvas,
// so the same file runs on the main thread, in a Web Worker, or in Node.
//
// One table answers every question the layout asks:
//
//   S[y * W + x] = side of the largest completely free square whose top-left corner is (x, y)
//                  (0 when the pixel itself is occupied)
//
// A bw x bh box is free at (x, y) exactly when squares of side m = min(bw, bh) fit at every
// step of m along its long side, so a fit test is ceil(long / short) + 1 array reads.
// Occupying pixels only ever shrinks S, and only for pixels up-left of the change, so the
// table is repaired locally after each word.
//
// To keep searches away from places that cannot help, the mask is cut into BLOCK x BLOCK
// pixel blocks, and every block keeps, for a few box shapes ("1 square", "2 squares in a
// row", "3 squares", ...), an upper limit on the square side at which that shape still fits
// there. The limit starts at the largest S in the block and is lowered whenever a search
// goes through the block and finds no room. It stays true for as long as the block is left
// alone, because space only ever fills up. A word that is n-and-a-bit squares long skips
// every block that has no room for n squares of its height. Blocks are grouped SUPER x SUPER
// into super-blocks that keep the largest limit of their members, so whole regions are
// skipped with one comparison.

const BLOCK = 8;
const SUPER_BITS = 2, SUPER = 1 << SUPER_BITS; // blocks per super-block side
const SHAPES = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32]; // squares in a row

function shapeOf(long, short) {
  let j = 0;
  while (j + 1 < SHAPES.length && SHAPES[j + 1] * short <= long) j++;
  return j;
}

export function createSpace(occupied, W, H) {
  const S = new Uint16Array(W * H);
  // Classic "maximal square" dynamic program, bottom-right to top-left.
  for (let y = H - 1; y >= 0; y--) {
    const row = y * W;
    for (let x = W - 1; x >= 0; x--) {
      const i = row + x;
      if (occupied[i]) { S[i] = 0; continue; }
      if (x === W - 1 || y === H - 1) { S[i] = 1; continue; }
      const a = S[i + 1], b = S[i + W], c = S[i + W + 1];
      S[i] = 1 + (a < b ? (a < c ? a : c) : (b < c ? b : c));
    }
  }
  const BW = Math.ceil(W / BLOCK), BH = Math.ceil(H / BLOCK);
  const SW = Math.ceil(BW / SUPER), SH = Math.ceil(BH / SUPER);
  const space = {
    S, W, H, BW, BH, SW, SH,
    // limit[orientation][shape][block]: no run of SHAPES[shape] squares with a side larger
    // than this fits in the block (orientation 0: runs along x, 1: runs along y).
    limit: [0, 1].map(() => SHAPES.map(() => new Uint16Array(BW * BH))),
    // superLimit[orientation][shape][super-block]: at least the largest limit of its blocks.
    superLimit: [0, 1].map(() => SHAPES.map(() => new Uint16Array(SW * SH))),
    // Boxes [w, h] known to fit nowhere at all; so does every box at least as wide and tall.
    failed: [],
    stats: newStats(),
  };
  refreshBlocks(space, 0, 0, W - 1, H - 1);
  return space;
}

export function cloneSpace(space) {
  const copy = (t) => t.map(o => o.map(a => a.slice()));
  return { ...space, S: space.S.slice(), limit: copy(space.limit), superLimit: copy(space.superLimit), failed: space.failed.map(f => f.slice()), stats: newStats() };
}

function newStats() { return { fitTests: 0, repaired: 0, sweeps: 0, blocksScanned: 0, probesHit: 0, findMs: 0, occupyMs: 0 }; }

// Resets the limits of the blocks under the pixel rectangle [x0..x1] x [y0..y1], and of the
// blocks right of and below it, to the largest S among each block's anchors. Only anchors
// where S steps up count (see `sweep`), and whether S steps up at a block's first column or
// row depends on the pixel just outside it - hence the neighbours.
function refreshBlocks(space, x0, y0, x1, y1) {
  const { S, W, H, BW, BH, SW, limit, superLimit } = space;
  const bx0 = Math.floor(x0 / BLOCK), bx1 = Math.min(BW - 1, Math.floor((x1 + 1) / BLOCK));
  const by0 = Math.floor(y0 / BLOCK), by1 = Math.min(BH - 1, Math.floor((y1 + 1) / BLOCK));
  for (let by = by0; by <= by1; by++) {
    const yEnd = Math.min(H, (by + 1) * BLOCK);
    for (let bx = bx0; bx <= bx1; bx++) {
      const xEnd = Math.min(W, (bx + 1) * BLOCK);
      let maxWide = 0, maxTall = 0;
      for (let y = by * BLOCK; y < yEnd; y++) {
        for (let x = bx * BLOCK, i = y * W + x; x < xEnd; x++, i++) {
          const s = S[i];
          if (s > maxWide && (x === 0 || S[i - 1] < s)) maxWide = s;
          if (s > maxTall && (y === 0 || S[i - W] < s)) maxTall = s;
        }
      }
      const b = by * BW + bx, sb = (by >> SUPER_BITS) * SW + (bx >> SUPER_BITS);
      for (let j = 0; j < SHAPES.length; j++) {
        limit[0][j][b] = maxWide; limit[1][j][b] = maxTall;
        if (superLimit[0][j][sb] < maxWide) superLimit[0][j][sb] = maxWide;
        if (superLimit[1][j][sb] < maxTall) superLimit[1][j][sb] = maxTall;
      }
    }
  }
}

// Is the bw x bh box with top-left corner (x, y) completely free?
function fits(S, W, H, x, y, bw, bh) {
  if (x + bw > W || y + bh > H) return false;
  const i = y * W + x;
  if (bw >= bh) {
    const last = i + bw - bh;
    for (let j = i; j < last; j += bh) if (S[j] < bh) return false;
    return S[last] >= bh;
  }
  const step = bw * W, last = i + (bh - bw) * W;
  for (let j = i; j < last; j += step) if (S[j] < bw) return false;
  return S[last] >= bw;
}

// Same test, but reports how far it got: the number of squares of side min(bw, bh), laid
// end to end from (x, y) along the box's long side, that are free - or -1 when the whole box is.
function reach(S, W, H, x, y, bw, bh) {
  const i = y * W + x;
  let n = 0;
  if (bw >= bh) {
    const last = i + bw - bh, rowEnd = i - x + W - bh; // last index in this row where a square can start
    for (let j = i; j < last; j += bh, n++) if (j > rowEnd || S[j] < bh) return n;
    return last <= rowEnd && S[last] >= bh ? -1 : n;
  }
  const step = bw * W, last = i + (bh - bw) * W, end = S.length;
  for (let j = i; j < last; j += step, n++) if (j >= end || S[j] < bw) return n;
  return last < end && S[last] >= bw ? -1 : n;
}

// Finds the largest size index k in (floor, top] at which the box boxW[k] x boxH[k] fits
// somewhere, and where. boxW / boxH must be non-decreasing in k. Fills `best` ({k, x, y})
// or leaves it untouched when nothing above `floor` fits.
//
// 1. Sizes already known to fit nowhere are dropped from the top of the range.
// 2. A handful of random probes at the top size (cheap; it scatters the early, large words).
// 3. One sweep over the blocks that keeps raising the bar as it finds fits.
export function findLargestFit(space, boxW, boxH, floor, top, rnd, best, probes = 16) {
  const { S, W, H, failed, stats } = space;
  if (top > floor && isKnownToFail(failed, boxW[top], boxH[top])) {
    let lo = floor, hi = top; // lo: not known to fail (or the floor), hi: known to fail
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (isKnownToFail(failed, boxW[mid], boxH[mid])) hi = mid; else lo = mid; }
    top = lo;
  }
  if (top <= floor) return best;

  const tw = boxW[top], th = boxH[top];
  if (tw <= W && th <= H) {
    for (let n = 0; n < probes; n++) {
      const x = (rnd() * (W - tw + 1)) | 0, y = (rnd() * (H - th + 1)) | 0;
      if (fits(S, W, H, x, y, tw, th)) { stats.probesHit++; best.k = top; best.x = x; best.y = y; return best; }
    }
  }

  sweep(space, boxW, boxH, floor, top, rnd, best);
  return best;
}

// One sweep over the blocks: finds the largest k in (from, top] whose box fits somewhere and
// records it in `best`. The bar starts at from + 1 and rises with every fit found, and a
// block is entered only if it may have room for the shape at the current bar.
function sweep(space, boxW, boxH, from, top, rnd, best) {
  const { S, W, H, BW, BH, SW, SH, failed, stats } = space;
  stats.sweeps++;
  let k = from;
  let nw = boxW[k + 1], nh = boxH[k + 1], need = nw < nh ? nw : nh;
  // An anchor whose left neighbour (upper neighbour for a tall box) has an S at least as
  // large can be skipped: any box that fits here also fits one pixel over. So the sweep only
  // tests the anchors where S steps up. They hug the edges of what is already placed.
  const wide = nw >= nh, back = wide ? 1 : W, o = wide ? 0 : 1;
  let shape = shapeOf(wide ? nw : nh, need);
  let limit = space.limit[o][shape], superLimit = space.superLimit[o][shape];
  // Super-blocks, and the blocks inside each, are visited in a pseudo-random order (a
  // stride co-prime with the count visits each one exactly once).
  const nSupers = SW * SH, perSuper = SUPER * SUPER;
  let stride = 1 + ((rnd() * (nSupers - 1)) | 0);
  while (gcd(stride, nSupers) !== 1) stride++;
  const innerStride = 1 + 2 * ((rnd() * (perSuper >> 1)) | 0);
  let sb = (rnd() * nSupers) | 0, c = (rnd() * perSuper) | 0;
  let tests = 0, scanned = 0;
  for (let n = 0; n < nSupers; n++, sb += stride) {
    if (sb >= nSupers) sb -= nSupers;
    if (superLimit[sb] < need) continue;
    const bx0 = (sb % SW) * SUPER, by0 = ((sb / SW) | 0) * SUPER;
    const kBefore = k;
    let largest = 0; // largest limit met among this super-block's members
    for (let m = 0; m < perSuper; m++, c = (c + innerStride) & (perSuper - 1)) {
      const bx = bx0 + (c & (SUPER - 1)), by = by0 + (c >> SUPER_BITS);
      if (bx >= BW || by >= BH) continue;
      const b = by * BW + bx;
      if (limit[b] < need) { if (limit[b] > largest) largest = limit[b]; continue; }
      scanned++;
      let roomForShape = false; // did anything in this block have room for the bare shape?
      const xEnd = Math.min(W, (bx + 1) * BLOCK), yEnd = Math.min(H, (by + 1) * BLOCK);
      for (let y = by * BLOCK; y < yEnd; y++) {
        for (let x = bx * BLOCK, i = y * W + x; x < xEnd; x++, i++) {
          const s = S[i];
          if (s < need || (i >= back && S[i - back] >= s && (back === W || x > 0))) continue;
          tests++;
          let squares = reach(S, W, H, x, y, nw, nh);
          while (squares < 0) {
            k++; best.k = k; best.x = x; best.y = y;
            if (k === top) { stats.fitTests += tests; stats.blocksScanned += scanned; return k; }
            nw = boxW[k + 1]; nh = boxH[k + 1]; need = nw < nh ? nw : nh;
            shape = shapeOf(wide ? nw : nh, need);
            limit = space.limit[o][shape]; superLimit = space.superLimit[o][shape];
            squares = reach(S, W, H, x, y, nw, nh);
          }
          if (squares >= SHAPES[shape]) roomForShape = true;
        }
      }
      // Lessons are only drawn while the bar stood still for the whole super-block.
      if (k === kBefore) {
        if (!roomForShape) limit[b] = need - 1;
        if (limit[b] > largest) largest = limit[b];
      }
    }
    if (k === kBefore) superLimit[sb] = largest;
  }
  stats.fitTests += tests; stats.blocksScanned += scanned;
  rememberFailure(failed, nw, nh); // the sweep completed: the next size up fits nowhere
  return k;
}

function gcd(a, b) { while (b) { const t = a % b; a = b; b = t; } return a; }

function isKnownToFail(failed, w, h) {
  for (let n = 0; n < failed.length; n++) if (failed[n][0] <= w && failed[n][1] <= h) return true;
  return false;
}

function rememberFailure(failed, w, h) {
  let keep = 0;
  for (let n = 0; n < failed.length; n++) if (!(failed[n][0] >= w && failed[n][1] >= h)) failed[keep++] = failed[n];
  failed.length = keep;
  failed.push([w, h]);
}

// Marks pixels as occupied and repairs S. `mark(S, W)` must zero the newly occupied pixels,
// all of which lie inside [x0..x1] x [y0..y1].
//
// Repair runs right-to-left, bottom-to-top from the box's bottom-right corner. A row stops
// as soon as a cell keeps its value, lies left of every newly occupied pixel, and everything
// it could still depend on in the row below is unchanged; the whole repair stops at the first
// row above the box in which nothing changed.
export function occupy(space, x0, y0, x1, y1, mark) {
  const { S, W, H, stats } = space;
  mark(S, W);
  let repaired = 0;
  let prevLeft = W + 1; // leftmost changed x in the row below (W + 1: nothing changed)
  let minX = x0, minY = y0;
  for (let y = y1; y >= 0; y--) {
    let rowLeft = W + 1;
    const row = y * W, inBox = y >= y0;
    if (!inBox && prevLeft > W) break;
    for (let x = x1; x >= 0; x--) {
      const i = row + x;
      const old = S[i];
      let changed = false;
      if (old !== 0) {
        let v = 1;
        if (x < W - 1 && y < H - 1) {
          const a = S[i + 1], b = S[i + W], c = S[i + W + 1];
          v = 1 + (a < b ? (a < c ? a : c) : (b < c ? b : c));
        }
        if (v !== old) { S[i] = v; changed = true; rowLeft = x; }
      } else if (inBox && x >= x0) {
        changed = true; // possibly a newly occupied pixel: treat as changed
        rowLeft = x;
      }
      repaired++;
      if (!changed && x + 1 < prevLeft && (!inBox || x < x0)) break;
    }
    if (rowLeft < minX) minX = rowLeft;
    if (rowLeft <= W) minY = y;
    prevLeft = rowLeft;
  }
  stats.repaired += repaired;
  refreshBlocks(space, minX, minY, x1, y1);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The placement loop.
//
// words[i] = { ax, ay, w0, h0, ref, target } where (ax, ay, w0, h0) is the word's tight ink
// rectangle inside the `ink` atlas (one byte per pixel, non-zero = ink, `stride` pixels per
// row), rasterised once at font size `ref`; `target` is the font size it should get.
// Every word is placed at the largest integer font size in [minSize, target] that fits,
// horizontal preferred over rotated at equal size. Clearance around a word at font size k is
// max(padding, round(k * paddingRatio)) pixels. Returns one record per placed word:
// { i, size, x, y, rot } with (x, y) the top-left of the ink rectangle on the mask.
//
// `order` lists the words to place, in the order they are placed (all of them, as they
// come, without it). `rotate: false` keeps every word horizontal. With `both`, a word is
// as likely to prefer standing as lying; the word `level` lies all the same.
export function layoutWords(space, ink, stride, words, opts = {}) {
  const {
    padding = 3, paddingRatio = 0, minSize = 2, rotate = true, both = false, level = -1, order = null,
    seed = 42, sizeOf = null, probes = 16
  } = opts;
  const placed = [];
  let maxTarget = 0;
  for (const w of words) if (w.target > maxTarget) maxTarget = w.target;
  const hW = new Int32Array(maxTarget + 2), hH = new Int32Array(maxTarget + 2), pad = new Int32Array(maxTarget + 2);
  for (let k = 0; k < pad.length; k++) pad[k] = Math.max(padding, Math.round(k * paddingRatio));
  const best = { k: 0, x: 0, y: 0 }, bestV = { k: 0, x: 0, y: 0 };
  const count = order ? order.length : words.length;
  for (let n = 0; n < count; n++) {
    const i = order ? order[n] : n;
    const w = words[i];
    const top = Math.min(maxTarget, sizeOf ? sizeOf(i) : w.target);
    if (top < minSize || w.w0 === 0) continue;
    for (let k = minSize; k <= top + 1; k++) {
      hW[k] = Math.ceil(w.w0 * k / w.ref) + 2 * pad[k];
      hH[k] = Math.ceil(w.h0 * k / w.ref) + 2 * pad[k];
    }
    // Each word draws from its own random stream, so the words ahead of an edit stay put.
    const rnd = mulberry32(seed * 7919 + i * 104729 + 1);
    // The way the word would rather be, and the other way when that lets it be larger
    const stands = rotate && both && i !== level && rnd() < 0.5;
    const t0 = performance.now();
    best.k = minSize - 1;
    findLargestFit(space, stands ? hH : hW, stands ? hW : hH, minSize - 1, top, rnd, best, probes);
    let rot = stands, hit = best;
    if (rotate && best.k < top) {
      bestV.k = best.k;
      findLargestFit(space, stands ? hW : hH, stands ? hH : hW, best.k, top, rnd, bestV, probes);
      if (bestV.k > best.k) { rot = !stands; hit = bestV; }
    }
    const t1 = performance.now();
    space.stats.findMs += t1 - t0;
    if (hit.k < minSize) continue;
    const k = hit.k, tw = hW[k] - 2 * pad[k], th = hH[k] - 2 * pad[k];
    const X = hit.x + pad[k], Y = hit.y + pad[k];
    const outW = rot ? th : tw, outH = rot ? tw : th;
    occupy(space, X, Y, X + outW - 1, Y + outH - 1, (S, W) => stampInk(S, W, ink, stride, w, k, X, Y, tw, th, rot));
    space.stats.occupyMs += performance.now() - t1;
    placed.push({ i, size: k, x: X, y: Y, rot });
  }
  return placed;
}

// Scales the word's reference bitmap to font size k and zeroes S under its ink. A target
// pixel is ink when any source pixel it covers is ink, so thin strokes survive downscaling.
function stampInk(S, W, ink, stride, w, k, X, Y, tw, th, rot) {
  const inv = w.ref / k;
  for (let ty = 0; ty < th; ty++) {
    const sy0 = Math.min(w.h0 - 1, Math.floor(ty * inv)), sy1 = Math.min(w.h0, Math.max(sy0 + 1, Math.ceil((ty + 1) * inv)));
    for (let tx = 0; tx < tw; tx++) {
      const sx0 = Math.min(w.w0 - 1, Math.floor(tx * inv)), sx1 = Math.min(w.w0, Math.max(sx0 + 1, Math.ceil((tx + 1) * inv)));
      let on = false;
      for (let sy = sy0; sy < sy1 && !on; sy++) {
        const base = (w.ay + sy) * stride + w.ax;
        for (let sx = sx0; sx < sx1; sx++) if (ink[base + sx]) { on = true; break; }
      }
      if (on) S[rot ? (Y + tw - 1 - tx) * W + X + ty : (Y + ty) * W + X + tx] = 0;
    }
  }
}
