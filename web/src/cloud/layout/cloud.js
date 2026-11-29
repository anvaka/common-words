// Lays out weighted words inside a shape, in two layers.
//
// The words themselves, once each. Font size follows the weight: size = top * (weight /
// largest weight) ^ gamma. A word smaller than `minSize` is not there to be read, so `top`
// is set by the words that can be: the first K of the list share `density` of the shape's
// free area, with K as large as it can be while the last of them is still `minSize` tall.
// The words after them are tried at `minSize`, and a word that has no room at its size
// shrinks down to `minSize` before it is left out.
//
// Then the ground: fill rounds repeat the words in the room that is left, down to
// `fillMin`. A copy is never larger than `echo` of the word itself, nor than the copy
// before it, so the ground reads as an echo of the words and not as more of them. It
// gives the shape its edge. `round` of a placement says which layer it is in: 0 is the
// word itself, anything else is ground.
//
// The weights are what the maker made of the counts (see lib/edits.js): a word of weight 0
// is left out, and the words are placed heaviest first whatever their order in the list.
import { createSpace, layoutWords } from './space.js';

const DEFAULTS = {
  // Share of the free area the words ask for
  density: 0.6,
  // 0.5: ink area is proportional to the weight
  gamma: 0.5,
  // Smallest font size of a word, in mask pixels
  minSize: 2,
  // Pixels kept clear around a word: at least `padding`, or `paddingRatio` of its font size
  padding: 1,
  paddingRatio: 0.08,
  // The ground. How many times, at most, the words are repeated; the smallest font size of
  // a copy; and how large the first copy of a word may be next to the word itself. It
  // stops when nothing fits any more, at `maxWords` placements, or after `maxMs` milliseconds.
  fillRounds: 0,
  fillMin: 2,
  echo: 0.62,
  maxWords: 12000,
  maxMs: 300,
  // Another seed deals the same words another way
  seed: 42,
  // Which way the words run: 'mixed' (across, standing where that is larger), 'across', 'both'
  turn: 'mixed'
};

/**
 * `mask`: {occupied, width, height, free} (see mask.js). `atlas`: see atlas.js; its words are
 * in the same order as `weights`.
 *
 * Returns {placements, top, firstPass, ms}; placements[n] is {i, size, x, y, rot, round}: word
 * `i` at font size `size`, the top left corner of its ink at (x, y) on the mask, turned a
 * quarter counterclockwise when `rot`. The first `firstPass` placements are the words
 * themselves, largest weight first; a word that found no room is not among them.
 */
export function layoutCloud(mask, atlas, weights, options = {}) {
  const o = Object.assign({}, DEFAULTS, options);
  const started = performance.now();

  // Heaviest first; words of the same weight stay in the order of the list
  const order = weights.map((weight, i) => i).filter((i) => weights[i] > 0).sort((a, b) => weights[b] - weights[a]);
  const largest = order.length ? weights[order[0]] : 1;
  const words = atlas.words.map((w, i) => {
    const share = weights[i] > 0 ? Math.pow(weights[i] / largest, o.gamma) : 0;
    return { ax: w.ax, ay: w.ay, w0: w.w0, h0: w.h0, ref: w.ref, share, target: 0 };
  });
  // The largest word is as large as the words that can be read let it be
  let top = 0, unitArea = 0;
  for (let k = 0; k < order.length; k++) {
    const w = words[order[k]];
    unitArea += (w.w0 / w.ref) * (w.h0 / w.ref) * w.share * w.share;
    const fits = Math.sqrt(o.density * mask.free / (unitArea || 1));
    if (k > 0 && fits * w.share < o.minSize) break;
    top = fits;
  }
  for (const i of order) words[i].target = Math.max(o.minSize, Math.round(top * words[i].share));

  const space = createSpace(mask.occupied, mask.width, mask.height);
  const common = {
    padding: o.padding, paddingRatio: o.paddingRatio, order, rotate: o.turn !== 'across', both: o.turn === 'both'
  };

  // The heaviest word lies, whichever way the others run: it is the one read first
  let placements = layoutWords(space, atlas.ink, atlas.width, words, Object.assign({
    seed: o.seed, minSize: o.minSize, level: order.length ? order[0] : -1
  }, common));
  for (const p of placements) p.round = 0;
  const firstPass = placements.length;

  // The size a copy of each word may have: an echo of the word, and then never more than
  // the copy before it. A word that found no room for itself can still be in the ground.
  const sizes = new Map(order.map((i) => [i, words[i].target]));
  for (const p of placements) sizes.set(p.i, p.size);
  for (const [i, size] of sizes) sizes.set(i, size * o.echo);
  const ground = Object.assign({ minSize: o.fillMin }, common);
  for (let round = 1; round <= o.fillRounds; round++) {
    const more = layoutWords(space, atlas.ink, atlas.width, words, Object.assign({
      seed: o.seed + round,
      sizeOf: (i) => (sizes.has(i) ? Math.max(o.fillMin, Math.round(sizes.get(i))) : 0)
    }, ground));
    if (more.length === 0) break;
    for (const p of more) {
      p.round = round;
      sizes.set(p.i, p.size);
    }
    // A word that found no room at all will not find any later
    const placedNow = new Set(more.map((p) => p.i));
    for (const i of [...sizes.keys()]) if (!placedNow.has(i)) sizes.delete(i);
    placements = placements.concat(more);
    if (placements.length >= o.maxWords || performance.now() - started > o.maxMs) break;
  }

  return { placements, top, firstPass, ms: performance.now() - started };
}
