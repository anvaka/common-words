// Writes web/src/lib/commonCodeWords.js: the words that are among the most used of any of
// the languages of the site, from the lists the site shows. Run it again when the lists
// change: node data-extract/commonCodeWords.mjs
import fs from 'node:fs';

const YEAR = '2022', MOST = 100;
const lists = new URL(`../web/public/static/data/${YEAR}/`, import.meta.url);
const words = new Set();
const languages = fs.readdirSync(lists).filter((name) => fs.existsSync(new URL(`${name}/context.json`, lists)));
for (const language of languages) {
  const list = JSON.parse(fs.readFileSync(new URL(`${language}/context.json`, lists), 'utf8'));
  list.sort((a, b) => b.useCount - a.useCount);
  for (const { word } of list.slice(0, MOST)) words.add(word);
}

const lines = [];
let line = '';
for (const word of [...words].sort()) {
  if (/[\s'\\]/.test(word)) throw new Error('A word that cannot be written in the list: ' + word);
  if (line && line.length + word.length + 1 > 96) {
    lines.push(line);
    line = '';
  }
  line += (line ? ' ' : '') + word;
}
lines.push(line);

fs.writeFileSync(new URL('../web/src/lib/commonCodeWords.js', import.meta.url), `// The common words of code: the ${MOST} most used words of each of the ${languages.length} languages of this site
// in ${YEAR}, ${words.size} words together. A cloud of a repository can be about what is left without
// them, as a cloud of prose is about what is left without the common words of English.
// Written by data-extract/commonCodeWords.mjs: change it there.
import { commonWords } from './commonWords.js';

const words = new Set((
${lines.map((text, n) => `  '${text}${n < lines.length - 1 ? " ' +" : "'"}`).join('\n')}
).split(' '));

/**
 * What a cloud of code leaves out when it leaves out the common words: a word that is
 * common in some language as it is written, and a common English word (code has comments)
 * however it is written. It answers has(word), as a set does.
 */
export const commonInCode = {
  has: (word) => words.has(word) || commonWords.has(word.toLowerCase())
};
`);
console.log(`${words.size} words of ${languages.length} languages`);
