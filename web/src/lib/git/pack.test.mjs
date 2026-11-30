// Checks the pack reader against git itself: makes a small repository, lets git pack it, and
// asks git for every object the reader found. Run with `npm test`; needs git.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readPack, readTree, readCommit } from './pack.js';
import { sha1 } from './sha1.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-test-'));
const env = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Ada Lovelace', GIT_AUTHOR_EMAIL: 'ada@example.com', GIT_AUTHOR_DATE: '1700000000 +0100',
  GIT_COMMITTER_NAME: 'Ada Lovelace', GIT_COMMITTER_EMAIL: 'ada@example.com', GIT_COMMITTER_DATE: '1700000000 +0100',
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null'
};
const git = (args, input) => execFileSync('git', args, { cwd: dir, env, input, maxBuffer: 1 << 28 });

try {
  assert.equal(sha1([new TextEncoder().encode('abc')]), 'a9993e364706816aba3e25717850c26c9cd0d89d');
  assert.equal(sha1([new Uint8Array(0)]), 'da39a3ee5e6b4b0d3255bfef95601890afd80709');
  // More than one block, in two parts that meet inside a block
  const long = new TextEncoder().encode('The quick brown fox jumps over the lazy dog. '.repeat(40));
  const whole = execFileSync('git', ['hash-object', '--stdin'], { input: long }).toString().trim();
  const head = new TextEncoder().encode(`blob ${long.length}\0`);
  assert.equal(sha1([head, long.subarray(0, 100), long.subarray(100)]), whole);

  git(['init', '-q']);
  // Files that are nearly the same from commit to commit, so that git stores them as deltas
  const lines = Array.from({ length: 800 }, (_, n) => `const value${n} = compute(${n}, "a line that is long enough to be worth pointing at");`);
  fs.mkdirSync(path.join(dir, 'src/deep'), { recursive: true });
  for (let step = 0; step < 4; step++) {
    lines[step * 150] = `// changed in step ${step}`;
    fs.writeFileSync(path.join(dir, 'src/main.js'), lines.join('\n'));
    fs.writeFileSync(path.join(dir, 'src/deep/other.js'), lines.slice(100).join('\n') + step);
    fs.writeFileSync(path.join(dir, 'empty.txt'), '');
    fs.writeFileSync(path.join(dir, 'ünï cödé.md'), '# Words\n');
    git(['add', '-A']);
    git(['commit', '-q', '-m', `step ${step}\n\nA body.\n\nSigned-off-by: Ada <ada@example.com>`]);
  }
  const names = git(['rev-list', '--objects', '--all']).toString().trim().split('\n').map((line) => line.slice(0, 40));

  for (const how of ['--delta-base-offset', '--no-reuse-delta']) {
    const pack = new Uint8Array(git(['pack-objects', '--stdout', '--revs', how], 'HEAD\n'));
    const objects = readPack(pack);
    assert.deepEqual(objects.map((object) => object.oid).sort(), [...names].sort());
    for (const object of objects) {
      assert.deepEqual(Buffer.from(object.data), git(['cat-file', object.kind, object.oid]), `${object.kind} ${object.oid}`);
    }

    // git did use deltas: otherwise this checks less than it says
    fs.writeFileSync(path.join(dir, 'test.pack'), pack);
    git(['index-pack', 'test.pack']);
    const deltas = git(['verify-pack', '-v', 'test.idx']).toString().split('\n').filter((line) => line.split(/\s+/).length === 7);
    assert.ok(deltas.length > 0, 'the pack has deltas');

    // A pack whose download stopped gives the objects that arrived
    const part = readPack(pack.subarray(0, Math.floor(pack.length / 2)), false);
    assert.ok(part.length > 0 && part.length < objects.length);
    assert.throws(() => readPack(pack.subarray(0, Math.floor(pack.length / 2))));

    const newest = git(['rev-parse', 'HEAD']).toString().trim();
    const commit = readCommit(objects.find((object) => object.oid === newest).data);
    assert.deepEqual(commit.author, { name: 'Ada Lovelace', email: 'ada@example.com', time: 1700000000 });
    assert.equal(commit.parents.length, 1);
    assert.ok(commit.message.startsWith('step 3\n\nA body.'));
    const tree = readTree(objects.find((object) => object.oid === commit.tree).data);
    assert.deepEqual(tree.map((entry) => [entry.name, entry.kind]), [['empty.txt', 'blob'], ['src', 'tree'], ['ünï cödé.md', 'blob']]);
  }
  console.log('pack.test: ok');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
