// Checks the prototype core against brute force: (1) the incremental repair of S equals a
// full rebuild, (2) findLargestFit returns the true largest fitting size, (3) nothing overlaps.
import { createSpace, occupy, findLargestFit, mulberry32 } from './space.js';
const rnd = mulberry32(7);
let failures = 0;
for (let trial = 0; trial < 300; trial++) {
  const W = 20 + (rnd() * 60 | 0), H = 20 + (rnd() * 60 | 0);
  const occ = new Uint8Array(W * H);
  const density = rnd() * 0.08;
  for (let i = 0; i < occ.length; i++) occ[i] = rnd() < density ? 1 : 0;
  const space = createSpace(occ, W, H);
  for (let step = 0; step < 12; step++) {
    // brute-force largest k such that box (a*k) x (b*k) fits somewhere
    const a = 1 + (rnd() * 4 | 0), b = 1 + (rnd() * 3 | 0), top = 12;
    const boxW = new Int32Array(top + 2), boxH = new Int32Array(top + 2);
    for (let k = 0; k <= top + 1; k++) { boxW[k] = a * k + 1; boxH[k] = b * k + 1; }
    const free = (x, y, w, h) => { if (x + w > W || y + h > H) return false; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (occ[yy * W + xx]) return false; return true; };
    let truth = 0;
    for (let k = top; k >= 1 && !truth; k--) for (let y = 0; y < H && !truth; y++) for (let x = 0; x < W; x++) if (free(x, y, boxW[k], boxH[k])) { truth = k; break; }
    const best = { k: 0, x: 0, y: 0 };
    findLargestFit(space, boxW, boxH, 0, top, rnd, best, 4);
    if (best.k !== truth) { failures++; console.log('size mismatch', { trial, step, got: best.k, truth }); }
    if (best.k > 0) {
      if (!free(best.x, best.y, boxW[best.k], boxH[best.k])) { failures++; console.log('overlap', trial, step); }
      // occupy a random subset of the box (like glyph ink), then compare with a full rebuild
      const x0 = best.x, y0 = best.y, x1 = x0 + boxW[best.k] - 1, y1 = y0 + boxH[best.k] - 1;
      occupy(space, x0, y0, x1, y1, (S) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (rnd() < 0.5) { S[y * W + x] = 0; occ[y * W + x] = 1; } });
      const fresh = createSpace(occ, W, H);
      for (let i = 0; i < W * H; i++) if (fresh.S[i] !== space.S[i]) { failures++; console.log('repair mismatch', trial, step, i % W, (i / W) | 0, fresh.S[i], space.S[i]); break; }
      // limits must never fall below the truth: a fresh table holds the loosest valid limits
      for (let o = 0; o < 2; o++) for (let i = 0; i < fresh.limit[o][0].length; i++) if (space.limit[o][0][i] > fresh.limit[o][0][i]) { failures++; console.log('limit above fresh maximum', trial, step); break; }
    }
  }
}
console.log(failures === 0 ? 'core OK: 300 random masks x 12 placements, repair == rebuild, largest fit == brute force' : `FAILURES: ${failures}`);
