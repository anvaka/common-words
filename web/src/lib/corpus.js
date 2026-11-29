// A corpus is what the page shows: a list of words with how often each is used, and for
// each word the lines it is used in. The words of a programming language (counted ahead of
// time) and the words of a visitor's own text become the same thing here.
//
// {title, caption, shortCaption, unit, words: [{text, weight, lines: [[line, count], ...]}]}, the most
// used word first; `unit` is what a weight counts ("uses").

import { commonWords } from './commonWords.js';

// What one cloud can hold: the words are drawn once into a texture of a fixed size
export const MAX_WORDS = 1500;
const LINES_PER_WORD = 10;
const WORD = /[\p{L}\p{N}_]+/gu;

export function languageCorpus(language, year, list) {
  const words = list.map((entry) => ({
    text: entry.word,
    weight: entry.useCount,
    lines: sameLinesTogether(entry.context)
  })).filter((w) => w.text && w.weight > 0);
  words.sort((a, b) => b.weight - a.weight);
  if (words.length > MAX_WORDS) words.length = MAX_WORDS;
  return {
    title: language.name,
    unit: 'uses',
    caption: `The ${words.length.toLocaleString('en-US')} most used words in ${language.files} files on GitHub in ${year}, sized by use`,
    shortCaption: `Words of ${language.files} files on GitHub in ${year}, sized by use`,
    words
  };
}

// A line with the word in it twice comes twice in the data
function sameLinesTogether(context) {
  const lines = new Map();
  for (const [line, count] of context) lines.set(line, (lines.get(line) || 0) + count);
  return [...lines].sort((a, b) => b[1] - a[1]).slice(0, LINES_PER_WORD);
}

/**
 * Counts the words of a text. Upper and lower case count as one word, shown the way it is
 * written most often. With `skipCommon`, the most common English words are left out.
 */
export function textCorpus(text, { skipCommon = true } = {}) {
  // word in lower case -> {count, forms: how it is written -> count}
  const counts = new Map();
  let total = 0;
  for (const match of text.matchAll(WORD)) {
    const form = match[0];
    if (/^[\d_]+$/.test(form)) continue;
    const key = form.toLowerCase();
    if (skipCommon && commonWords.has(key)) continue;
    let entry = counts.get(key);
    if (!entry) counts.set(key, entry = { count: 0, forms: new Map() });
    entry.count++;
    entry.forms.set(form, (entry.forms.get(form) || 0) + 1);
    total++;
  }

  const top = [...counts].sort((a, b) => b[1].count - a[1].count || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_WORDS);
  const words = new Map();
  for (const [key, entry] of top) {
    let text = key, most = 0;
    for (const [form, count] of entry.forms) if (count > most) { most = count; text = form; }
    words.set(key, { text, weight: entry.count, lines: [] });
  }

  // The lines of each word: the same line written several times counts once, with its count
  const lineCounts = new Map();
  for (const line of linesOf(text)) lineCounts.set(line, (lineCounts.get(line) || 0) + 1);
  for (const [line, count] of lineCounts) {
    const seen = new Set();
    for (const match of line.matchAll(WORD)) {
      const key = match[0].toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const word = words.get(key);
      if (!word) continue;
      word.lines.push([line, count]);
      if (word.lines.length > 64) keepBest(word.lines);
    }
  }
  for (const word of words.values()) keepBest(word.lines);

  const list = [...words.values()];
  return {
    title: 'Your text',
    unit: 'times',
    caption: list.length === 1 ? 'The one word of your text' : `The ${list.length.toLocaleString('en-US')} most used words of your text, sized by use`,
    shortCaption: 'The words of your text, sized by use',
    words: list,
    total,
    different: counts.size
  };
}

function keepBest(lines) {
  // Array.sort is stable: lines used equally often stay in the order of the text
  lines.sort((a, b) => b[1] - a[1]);
  if (lines.length > LINES_PER_WORD) lines.length = LINES_PER_WORD;
}

// Lines of the text. A very long line (a paragraph of prose) is cut into sentences.
function* linesOf(text) {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.length <= 160) {
      yield line;
      continue;
    }
    // (No lookbehind here: older Safari cannot read a script that has one)
    for (const sentence of line.match(/[^.!?…]+[.!?…]*\s*/g) || [line]) {
      const part = sentence.trim();
      if (part) yield part.length > 400 ? part.slice(0, 400) : part;
    }
  }
}

/** Does this text look like source code? Then its common words are worth keeping. */
export function looksLikeCode(text) {
  const sample = text.slice(0, 20000);
  if (!sample) return false;
  const marks = (sample.match(/[{}();=<>[\]]/g) || []).length;
  return marks / sample.length > 0.025;
}

const WORD_CHARACTER = /[\p{L}\p{N}_]/u;

/**
 * Cuts a line at its first whole use of `word`: {before, word, after}, with the word as the
 * line writes it. `before` is empty and `word` too when the line doesn't have it.
 */
export function cutAtWord(line, word) {
  const haystack = line.toLowerCase(), needle = word.toLowerCase();
  // Changing case can change a string's length in a few scripts; then fall back to an exact search
  const exact = haystack.length !== line.length;
  const source = exact ? line : haystack, target = exact ? word : needle;
  let fallback = -1;
  for (let at = source.indexOf(target); at >= 0; at = source.indexOf(target, at + 1)) {
    const end = at + target.length;
    const startsWord = at === 0 || !WORD_CHARACTER.test(line[at - 1]);
    const endsWord = end >= line.length || !WORD_CHARACTER.test(line[end]);
    // The data counts a word as it is written: prefer the use with the same case
    if (startsWord && endsWord) {
      if (line.slice(at, end) === word) return cut(line, at, end);
      if (fallback < 0) fallback = at;
    }
  }
  if (fallback >= 0) return cut(line, fallback, fallback + target.length);
  return { before: '', word: '', after: line };
}

function cut(line, start, end) {
  return { before: line.slice(0, start), word: line.slice(start, end), after: line.slice(end) };
}
