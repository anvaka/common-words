// What the maker changed about single words of a cloud: a word made larger or smaller than
// its count says, a word in the accent ink, a word left out of the picture.
//
// The changes of one cloud are a list of [word, code] pairs, the way they are kept and
// sent. A code is 'a' (accent), 'x' (left out) and a signed number of size steps, any of
// them: 'a', 'x', '+2', 'a-1'. A word that is not in the list is as it was counted.
//
// (A list, and a Map to look things up in: the words of code are often `constructor` or
// `__proto__`, which an object would take for its own.)

// One step makes a word this much taller
export const SIZE_STEP = 1.3;
export const SIZE_STEPS = 8;
const EDITS_AT_MOST = 300;
const CODE = /^(a?)(x?)([+-]\d)?$/;

const PLAIN = { accent: false, out: false, size: 0 };

function readCode(code) {
  const parts = typeof code === 'string' && code ? CODE.exec(code) : null;
  if (!parts) return null;
  const size = Math.max(-SIZE_STEPS, Math.min(SIZE_STEPS, Number(parts[3] || 0)));
  return { accent: !!parts[1], out: !!parts[2], size };
}

function writeCode(edit) {
  return (edit.accent ? 'a' : '') + (edit.out ? 'x' : '') + (edit.size ? (edit.size > 0 ? '+' : '') + edit.size : '');
}

/** A list of changes from anything that was kept or sent: what cannot be read is dropped */
export function readEdits(data) {
  if (!Array.isArray(data)) return [];
  const edits = new Map();
  for (const pair of data) {
    if (!Array.isArray(pair) || typeof pair[0] !== 'string' || !pair[0] || pair[0].length > 200) continue;
    const edit = readCode(pair[1]);
    if (edit && writeCode(edit)) edits.set(pair[0], writeCode(edit));
    if (edits.size >= EDITS_AT_MOST) break;
  }
  return [...edits];
}

/** What was changed about `text`: {accent, out, size} */
export function editOf(edits, text) {
  for (const pair of edits) if (pair[0] === text) return readCode(pair[1]) || PLAIN;
  return PLAIN;
}

/**
 * The list with one word changed. `change` is {size: 1 or -1} (a step), {accent: true} or
 * {out: true} (the other way round each time), or {reset: true}.
 */
export function withEdit(edits, text, change) {
  const edit = Object.assign({}, editOf(edits, text));
  if (change.reset) Object.assign(edit, PLAIN);
  if (change.size) edit.size = Math.max(-SIZE_STEPS, Math.min(SIZE_STEPS, edit.size + change.size));
  if (change.accent) edit.accent = !edit.accent;
  if (change.out) edit.out = !edit.out;
  const code = writeCode(edit);
  const others = edits.filter((pair) => pair[0] !== text);
  if (!code) return others;
  return readEdits([...others, [text, code]]);
}

/** The weight each word is drawn with: its count, changed by its size steps; 0 leaves it out */
export function weightsOf(words, edits) {
  if (edits.length === 0) return words.map((word) => word.weight);
  const map = new Map(edits);
  return words.map((word) => {
    const edit = map.has(word.text) ? readCode(map.get(word.text)) : null;
    if (!edit) return word.weight;
    // Ink area follows the weight, so a step in height is its square in weight
    return edit.out ? 0 : word.weight * Math.pow(SIZE_STEP, 2 * edit.size);
  });
}

/** Which words are in the accent ink: a byte for each word, or null when none is */
export function accentsOf(words, edits) {
  const accented = new Set();
  for (const pair of edits) {
    const edit = readCode(pair[1]);
    if (edit && edit.accent) accented.add(pair[0]);
  }
  if (accented.size === 0) return null;
  const accents = new Uint8Array(words.length);
  words.forEach((word, index) => { if (accented.has(word.text)) accents[index] = 1; });
  return accents;
}

// In an address: 'a+1~function x~var'. No word has a space in it.
export function editsToText(edits) {
  return edits.map((pair) => pair[1] + '~' + pair[0]).join(' ');
}

export function editsFromText(text) {
  if (typeof text !== 'string' || !text) return [];
  return readEdits(text.split(' ').map((part) => {
    const at = part.indexOf('~');
    return at < 0 ? null : [part.slice(at + 1), part.slice(0, at)];
  }));
}
