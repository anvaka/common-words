// Which files of a repository are read, and as what: code, or documentation. A file is told
// by the end of its name.

// [name, the ends of its files' names, the language of this site whose logo it has]
const CODE = [
  ['JavaScript', 'js mjs cjs', 'js'],
  ['React', 'jsx tsx', 'jsx'],
  ['TypeScript', 'ts mts cts'],
  ['CSS', 'css', 'css'],
  ['Sass', 'scss sass'],
  ['Less', 'less'],
  ['HTML', 'html htm', 'html'],
  ['Vue', 'vue'],
  ['Svelte', 'svelte'],
  ['Astro', 'astro'],
  ['Java', 'java', 'java'],
  ['Python', 'py pyi pyx', 'py'],
  ['Lua', 'lua', 'lua'],
  ['PHP', 'php', 'php'],
  ['Ruby', 'rb rake gemspec', 'rb'],
  ['C', 'c'],
  // As where the words of the languages were counted, a .h file is C++
  ['C++', 'cpp cc cxx h hpp hh hxx', 'cpp'],
  ['Perl', 'pl pm', 'pl'],
  ['C#', 'cs', 'cs'],
  ['Scala', 'scala sc', 'scala'],
  ['Go', 'go', 'go'],
  ['SQL', 'sql', 'sql'],
  ['Rust', 'rs', 'rs'],
  ['Lisp', 'lisp lsp', 'lisp'],
  ['Emacs Lisp', 'el'],
  ['Scheme', 'scm ss rkt'],
  ['Clojure', 'clj cljs cljc', 'clj'],
  ['Kotlin', 'kt kts', 'kt'],
  ['CMake', 'cmake', 'cmake'],
  ['Swift', 'swift', 'swift'],
  ['Haskell', 'hs', 'hs'],
  ['Elixir', 'ex exs', 'ex'],
  ['Objective-C', 'm mm', 'objc'],
  ['F#', 'fs fsi fsx', 'fs'],
  ['Elm', 'elm', 'elm'],
  ['PureScript', 'purs', 'purs'],
  ['Pascal', 'pas pp', 'pas'],
  ['R', 'r', 'r'],
  ['Erlang', 'erl hrl', 'erl'],
  ['Vim script', 'vim', 'vim'],
  ['Groovy', 'groovy gradle', 'groovy'],
  ['Shell', 'sh bash zsh fish'],
  ['PowerShell', 'ps1 psm1'],
  ['Dart', 'dart'],
  ['Zig', 'zig'],
  ['Nim', 'nim'],
  ['Julia', 'jl'],
  ['OCaml', 'ml mli'],
  ['Crystal', 'cr'],
  ['D', 'd'],
  ['Fortran', 'f f90 f95 f03'],
  ['Assembly', 's asm'],
  ['Verilog', 'v sv'],
  ['VHDL', 'vhd vhdl'],
  ['GLSL', 'glsl vert frag wgsl'],
  ['Solidity', 'sol'],
  ['Protocol Buffers', 'proto'],
  ['GraphQL', 'graphql gql'],
  ['Terraform', 'tf'],
  ['Nix', 'nix'],
  ['Ada', 'adb ads'],
  ['COBOL', 'cob cbl'],
  ['Visual Basic', 'vb'],
  ['CoffeeScript', 'coffee'],
  ['Haxe', 'hx'],
  ['Gleam', 'gleam'],
  ['Odin', 'odin'],
  ['Tcl', 'tcl'],
  ['Awk', 'awk'],
  ['TeX', 'tex sty']
];
const DOCS = 'md markdown mdx rst txt adoc asciidoc org';

// The end of a file's name -> what kind of file it is: {name, letters, logo, docs}
const kinds = new Map();
for (const [name, ends, logo] of CODE) {
  const kind = { name, letters: ends.split(' ')[0].toUpperCase(), logo: logo || null, docs: false };
  for (const end of ends.split(' ')) kinds.set(end, kind);
}
for (const end of DOCS.split(' ')) kinds.set(end, { name: 'Documentation', letters: end.toUpperCase(), logo: null, docs: true });
const plainDocs = { name: 'Documentation', letters: 'TXT', logo: null, docs: true };

// Directories of what the people of the repository did not write: code they took from
// others, what a program made of theirs, and what their tools keep (a directory whose name
// starts with a dot). It says nothing about how they write.
const NOT_THEIRS = /(^|\/)(\.[^/]*|node_modules|bower_components|vendor|third[_-]?party|dist)\//i;

/** Whether what is in the directory at `path` is read at all */
export function isRead(path) {
  return !NOT_THEIRS.test(path + '/');
}
// What a license says is the same in every repository
const LICENSE = /^(license|licence|copying|notice|patents)\b/i;
const PLAIN_DOCS = /^(readme|changelog|changes|history|news|contributing|authors|todo|faq|install)$/i;

/** What kind of file is at `path`: {name, letters, logo, docs}, or null for one that is not read */
export function kindOf(path) {
  if (NOT_THEIRS.test(path)) return null;
  const name = path.slice(path.lastIndexOf('/') + 1);
  if (LICENSE.test(name)) return null;
  const dot = name.lastIndexOf('.');
  // No end at all, and a name that starts with a dot (.gitignore) has none either
  if (dot <= 0) return PLAIN_DOCS.test(name) ? plainDocs : null;
  return kinds.get(name.slice(dot + 1).toLowerCase()) || null;
}

/**
 * What a repository is written in: the kind of file there are most of among `paths`, code
 * before documentation. A repository that is named after a language it has files of is of
 * that language, whatever most of its files are: facebook/react is React, lua/lua is Lua.
 * `called` is its name ("owner/name", or the name of a folder). Gives {name, letters, logo,
 * named}, `named` when it is the language it is named after; or null when no file is of a
 * kind that is read.
 */
export function mainLanguage(paths, called = '') {
  const tally = new Map();
  let headers = 0;
  for (const path of paths) {
    const kind = kindOf(path);
    if (!kind) continue;
    if (/\.h$/i.test(path)) headers++;
    else tally.set(kind, (tally.get(kind) || 0) + 1);
  }
  // A .h file is of the language whose files are beside it: C or C++
  const c = kinds.get('c'), cpp = kinds.get('cpp');
  const beside = (tally.get(c) || 0) > (tally.get(cpp) || 0) ? c : cpp;
  if (headers) tally.set(beside, (tally.get(beside) || 0) + headers);
  const ranked = [...tally].sort((a, b) => a[0].docs - b[0].docs || b[1] - a[1]);
  if (ranked.length === 0) return null;
  const own = called.slice(called.lastIndexOf('/') + 1).toLowerCase();
  const named = ranked.find(([kind]) => !kind.docs && kind.name.toLowerCase() === own);
  const { name, letters, logo } = (named || ranked[0])[0];
  return { name, letters, logo, named: !!named };
}

// The pictures that a browser can draw
const PICTURE = /\.(svg|png|jpe?g|gif|webp|avif)$/i;
// (What its people took from others is not a picture of theirs)
const TAKEN = /(^|\/)(node_modules|bower_components|vendor|third[_-]?party)\//i;

/**
 * The pictures among `paths`, the likeliest mark of the repository first: the ones that
 * are called a logo or an icon, or by the name of the repository (`called`: "owner/name"),
 * come before the others, and the ones near its top before the ones deep inside.
 */
export function picturesOf(paths, called = '') {
  // (next.js is called next)
  const own = called.slice(called.lastIndexOf('/') + 1).toLowerCase().replace(/\.[a-z]+$/, '');
  const found = [];
  for (const path of paths) {
    if (!PICTURE.test(path) || TAKEN.test(path)) continue;
    const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
    const mark = /logo|icon/.test(name) || (own.length > 1 && name.startsWith(own));
    found.push({ path, mark, depth: path.split('/').length });
  }
  found.sort((a, b) => b.mark - a.mark || a.depth - b.depth || a.path.length - b.path.length || (a.path < b.path ? -1 : 1));
  return found.map((picture) => picture.path);
}

// A file of code is written by people when its lines are short. That is how the words of
// the languages were counted, and it is what leaves out code a program wrote.
export const LINE_AT_MOST = 119;

// The marks between the words of code, as where the words of the languages were counted
// (see data-extract/ignore/index.js): punctuation and operators, and everything that
// cannot be seen. A number is not a word.
const CODE_WORD = /[^,;\t#%$+&^\-`!*/}\\?{()[\]<>|@:"'.=\p{C}\p{Z}]+/gu;
// A line of a license is left out, as it was there
const LICENSE_LINE = new RegExp('(' + [
  '\\blicense', '\\bcopyright holders\\b', '\\bnoninfringement', '\\bwarranty', '\\bwarranties', '\\bmerchantability',
  '\\bfitness', '\\blaw', '\\bfree software\\b', '\\bcopyright', '\\brights', '\\bgnu', '\\bgpl', '\\blgpl', '\\bmit',
  '\\bbsd', '\\bliability', '\\bbusiness interruption', '\\bfranklin st', '\\bmay\\b', '\\bsoftware', '\\bin the hope',
  '\\bpermi', '\\bobtain', '\\bdisclaimer', '\\bdamage', '\\bprocurement', '\\bany later', '\\bany way', '\\bany direct',
  '\\bany kind'
].join('|') + ')');

/** The words of a line of code, as they are written */
export function codeWords(line) {
  if (LICENSE_LINE.test(line.toLowerCase())) return [];
  return (line.match(CODE_WORD) || []).filter((word) => !/^\d+$/.test(word));
}

/** Bytes that are not a text: a picture or a program that has the name of a text */
export function isBinary(bytes) {
  const end = Math.min(bytes.length, 8000);
  for (let n = 0; n < end; n++) if (bytes[n] === 0) return true;
  return false;
}

/** A text without the addresses in it: of pages and of people */
export function withoutAddresses(text) {
  return text.replace(/\b(?:https?:\/\/|www\.)\S+/g, ' ').replace(/\S+@\S+\.\S+/g, ' ');
}

/** The prose of a file of documentation: what is code, markup or an address is taken out */
export function proseOf(text) {
  return withoutAddresses(text
    // Code between fences, and the rows of tables
    .replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, ' ')
    .replace(/^\s*\|.*$/gm, ' ')
    // Where a link leads, and tags
    .replace(/\]\([^)\s]*\)/g, '] ')
    .replace(/<[^>\n]{1,300}>/g, ' '));
}
