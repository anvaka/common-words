// Checks the reading of a folder of this computer against git itself: makes a small
// repository (some of it packed, some of it not), reads it the way the page reads a folder
// that was dropped on it, and asks git for the same. Run with `npm test`; needs git.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { localObjects } from '../git/local.js';
import { readFolder } from './folder.js';
import { onDisk } from './disk.js';
import { readFiles, readHistory } from './read.js';

/** A directory of the disk as folder.js reads one */
export function ofPath(at) {
  const stat = fs.statSync(at);
  return {
    name: path.basename(at),
    directory: stat.isDirectory(),
    file: () => fs.openAsBlob(at),
    list: async () => fs.readdirSync(at).filter((name) => !fs.lstatSync(path.join(at, name)).isSymbolicLink()).map((name) => ofPath(path.join(at, name)))
  };
}

// As a script it checks; as a module it only lends ofPath
if (process.argv[1] === new URL(import.meta.url).pathname) await check();

async function check() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'disk-test-'));
  const env = {
    ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_AUTHOR_NAME: 'Ada Lovelace', GIT_AUTHOR_EMAIL: 'ada@example.com',
    GIT_COMMITTER_NAME: 'Ada Lovelace', GIT_COMMITTER_EMAIL: 'ada@example.com'
  };
  const git = (args, more = {}) => execFileSync('git', args, { cwd: dir, env: { ...env, ...more }, maxBuffer: 1 << 28 });
  const write = (name, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  };
  try {
    git(['init', '-q', '-b', 'trunk']);
    const lines = Array.from({ length: 600 }, (_, n) => `const value${n} = compute(${n}, "a line that is long enough to be worth pointing at");`);
    for (let step = 0; step < 6; step++) {
      lines[step * 90] = `// changed in step ${step}`;
      write('src/main.js', lines.join('\n'));
      write('src/deep/other.js', lines.slice(100).join('\n') + step);
      write('README.md', `# Words\n\nThe wonderful reader of repositories, step ${step}.\n`);
      write('node_modules/theirs/index.js', 'const notOurs = 1;');
      write('.tools/kept.js', 'const notOursEither = 1;');
      git(['add', '-A']);
      const who = step % 2 ? { GIT_AUTHOR_NAME: 'Grace Hopper', GIT_AUTHOR_EMAIL: 'grace@example.com' } : {};
      git(['commit', '-q', '-m', `wonderful step ${step}`], { ...who, GIT_AUTHOR_DATE: `${1700000000 + step * 60} +0000`, GIT_COMMITTER_DATE: `${1700000000 + step * 60} +0000` });
      // The first commits go into a pack, with deltas; the last ones stay files of their own
      if (step === 3) git(['gc', '-q', '--aggressive']);
    }
    assert.ok(fs.readdirSync(path.join(dir, '.git/objects/pack')).some((name) => name.endsWith('.pack')), 'some of it is packed');

    const contents = await readFolder(ofPath(dir));
    assert.equal(contents.git.head, git(['rev-parse', 'HEAD']).toString().trim());
    assert.equal(contents.git.branch, 'trunk');
    assert.ok(contents.git.loose.size > 0 && contents.git.packs.length > 0);

    // Every object, as git has it
    const objects = localObjects(contents.git);
    const names = git(['rev-list', '--objects', '--all']).toString().trim().split('\n').map((line) => line.slice(0, 40));
    for (const oid of names) {
      const object = await objects.get(oid);
      assert.deepEqual(Buffer.from(object.data), git(['cat-file', object.kind, oid]), oid);
    }
    assert.equal(await objects.get('0'.repeat(40)), null);
    // One that is too large is not unpacked
    const large = git(['rev-parse', 'HEAD:src/main.js']).toString().trim();
    assert.equal(await objects.get(large, 1000), null);
    assert.ok(await objects.get(large, 1e6));

    const source = onDisk(contents);
    const files = await readFiles(source, 'words');
    assert.equal(files.facts.files, 5);
    assert.equal(files.facts.language.name, 'JavaScript');
    assert.deepEqual(files.facts.code, { files: 2, of: 2 });
    assert.equal(files.readings.code.words.find((word) => word.text === 'compute').weight, 594 + 496);
    assert.equal(files.readings.code.words[0].lines[0].length, 2, 'a line of a folder has no address');
    assert.ok(files.readings.docs.words.some((word) => word.text === 'wonderful'));
    const history = await readHistory(source, 'words');
    assert.equal(history.facts.commits, 6);
    assert.equal(history.facts.wholeHistory, true);
    assert.deepEqual(history.readings.people.words.map((word) => [word.text, word.weight]).sort(), [['Ada Lovelace', 3], ['Grace Hopper', 3]]);
    assert.equal(history.readings.log.words.find((word) => word.text === 'wonderful').weight, 6);

    // A branch that is a line in the file of all of them, and a repository without a
    // working copy
    git(['pack-refs', '--all']);
    assert.equal((await readFolder(ofPath(dir))).git.head, contents.git.head);
    assert.equal((await readFolder(ofPath(path.join(dir, '.git')))).git.head, contents.git.head);

    // Without git, the folder is the files that are in it
    fs.rmSync(path.join(dir, '.git'), { recursive: true });
    const plain = await readFolder(ofPath(dir));
    assert.deepEqual(plain.files.map((file) => file.path).sort(), ['README.md', 'src/deep/other.js', 'src/main.js']);
    const read = await readFiles(onDisk(plain), 'words');
    assert.equal(read.readings.code.total, files.readings.code.total);
    assert.deepEqual(read.readings.log, null);
    assert.deepEqual((await readHistory(onDisk(plain), 'words')).readings, { log: null, people: null });
    console.log('disk.test: ok');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
