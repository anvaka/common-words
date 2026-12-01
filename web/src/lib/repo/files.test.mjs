// Checks what is taken for a repository, which of its files are read, and how their words
// are told apart. Run with `npm test`.
import assert from 'node:assert/strict';
import { repoOf, repoNamed } from './index.js';
import { kindOf, mainLanguage, codeWords, proseOf, picturesOf } from './files.js';
import { wordCounter } from '../count.js';
import { commonInCode } from '../commonCodeWords.js';

for (const address of [
  'https://github.com/facebook/react', 'http://github.com/facebook/react/', 'github.com/facebook/react',
  'https://www.github.com/facebook/react.git', 'git@github.com:facebook/react.git',
  ' https://github.com/facebook/react/tree/main/packages?tab=readme#top '
]) assert.equal(repoOf(address), 'facebook/react', address);
// What a visitor writes is not sent anywhere because it has a slash in it
for (const text of ['and/or', 'facebook/react', 'a letter to github.com/facebook/react', 'https://example.com/a/b', '', 'https://github.com/facebook']) {
  assert.equal(repoOf(text), null, text);
}
assert.equal(repoNamed('facebook/react'), 'facebook/react');
assert.equal(repoNamed('anvaka/ngraph.graph'), 'anvaka/ngraph.graph');
assert.equal(repoNamed('a/b/c'), null);
assert.equal(repoNamed('../..'), null);

assert.equal(kindOf('src/main.rs').name, 'Rust');
assert.equal(kindOf('src/main.rs').logo, 'rs');
assert.equal(kindOf('lib/App.TSX').name, 'React');
assert.equal(kindOf('lib/app.ts').name, 'TypeScript');
assert.equal(kindOf('README').docs, true);
assert.equal(kindOf('docs/guide.md').docs, true);
for (const path of ['node_modules/a/index.js', 'pkg/vendor/x.go', 'LICENSE', 'LICENSE.md', 'logo.png', '.gitignore', 'Makefile', 'package-lock.json']) {
  assert.equal(kindOf(path), null, path);
}

assert.deepEqual(mainLanguage(['a.c', 'b.c', 'a.h', 'b.h', 'c.h', 'x.cpp', 'README.md']), { name: 'C', letters: 'C', logo: null, named: false });
assert.deepEqual(mainLanguage(['a.cc', 'b.cc', 'a.h', 'x.c']), { name: 'C++', letters: 'CPP', logo: 'cpp', named: false });
assert.equal(mainLanguage(['README.md', 'guide.md', 'notes.txt']).letters, 'MD');
assert.equal(mainLanguage(['logo.png']), null);
// A repository named after a language it has files of is of that language
const react = ['a.js', 'b.js', 'c.js', 'd.ts', 'e.tsx'];
assert.equal(mainLanguage(react).name, 'JavaScript');
assert.deepEqual(mainLanguage(react, 'facebook/react'), { name: 'React', letters: 'JSX', logo: 'jsx', named: true });
assert.equal(mainLanguage(react, 'React').name, 'React');
assert.equal(mainLanguage(['a.py', 'b.py'], 'someone/go').name, 'Python');
assert.equal(mainLanguage(['a.tsx', 'b.tsx', 'c.ts']).name, 'React');

assert.deepEqual(codeWords('a+b + 42'), ['a', 'b']);
assert.deepEqual(codeWords('const self_1 = this.$el[0]; // naïve'), ['const', 'self_1', 'this', 'el', 'naïve']);
assert.deepEqual(codeWords(' * Licensed under the Apache License, Version 2.0'), []);

assert.equal(proseOf('Read\n```js\nconst a = 1;\n```\n| a | b |\n<img src="x.png"> the [docs](./guide/intro.md) at https://example.com/x or mail me@example.com.').replace(/\s+/g, ' ').trim(),
  'Read the [docs] at or mail');
// The pictures of a repository: its mark first, then the ones near the top
assert.deepEqual(picturesOf([
  'doc/source/_static/screenshot.png', 'README.md', 'banner.jpg', 'branding/logo/primary/numpylogo.svg',
  'vendor/other/logo.png', 'tools/icons/favicon.ico', 'benchmarks/numpy-big.PNG', 'doc/a.svg'
], 'numpy/numpy'), ['benchmarks/numpy-big.PNG', 'branding/logo/primary/numpylogo.svg', 'banner.jpg', 'doc/a.svg', 'doc/source/_static/screenshot.png']);
assert.deepEqual(picturesOf(['a/next.svg', 'b.png'], 'vercel/next.js'), ['a/next.svg', 'b.png']);

// The same lines, counted once, with and without the common words of code: a word that is
// common in a language as it is written, and a common English word however it is written
const counter = wordCounter({ wordsOf: codeWords });
for (const line of ['return fiber;', 'return fiber;', 'if (fiber) return null;', '// The fiber of This root']) counter.line(line);
assert.deepEqual(counter.result(9, 1).words.map((word) => [word.text, word.weight]),
  [['fiber', 4], ['return', 3], ['The', 1], ['This', 1], ['if', 1], ['null', 1], ['of', 1], ['root', 1]]);
const uncommon = counter.result(9, 1, commonInCode);
assert.deepEqual(uncommon.words.map((word) => [word.text, word.weight]), [['fiber', 4], ['root', 1]]);
assert.deepEqual([uncommon.total, uncommon.different, uncommon.words[0].lines[0][0]], [5, 2, 'return fiber;']);
console.log('files.test: ok');
