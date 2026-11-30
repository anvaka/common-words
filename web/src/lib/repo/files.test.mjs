// Checks what is taken for a repository, which of its files are read, and how their words
// are told apart. Run with `npm test`.
import assert from 'node:assert/strict';
import { repoOf, repoNamed } from './index.js';
import { kindOf, mainLanguage, codeWords, proseOf } from './files.js';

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
assert.equal(kindOf('lib/App.TSX').name, 'TypeScript');
assert.equal(kindOf('README').docs, true);
assert.equal(kindOf('docs/guide.md').docs, true);
for (const path of ['node_modules/a/index.js', 'pkg/vendor/x.go', 'LICENSE', 'LICENSE.md', 'logo.png', '.gitignore', 'Makefile', 'package-lock.json']) {
  assert.equal(kindOf(path), null, path);
}

assert.deepEqual(mainLanguage(['a.c', 'b.c', 'a.h', 'b.h', 'c.h', 'x.cpp', 'README.md']), { name: 'C', letters: 'C', logo: null });
assert.deepEqual(mainLanguage(['a.cc', 'b.cc', 'a.h', 'x.c']), { name: 'C++', letters: 'CPP', logo: 'cpp' });
assert.equal(mainLanguage(['README.md', 'guide.md', 'notes.txt']).letters, 'MD');
assert.equal(mainLanguage(['logo.png']), null);

assert.deepEqual(codeWords('a+b + 42'), ['a', 'b']);
assert.deepEqual(codeWords('const self_1 = this.$el[0]; // naïve'), ['const', 'self_1', 'this', 'el', 'naïve']);
assert.deepEqual(codeWords(' * Licensed under the Apache License, Version 2.0'), []);

assert.equal(proseOf('Read\n```js\nconst a = 1;\n```\n| a | b |\n<img src="x.png"> the [docs](./guide/intro.md) at https://example.com/x or mail me@example.com.').replace(/\s+/g, ' ').trim(),
  'Read the [docs] at or mail');
console.log('files.test: ok');
