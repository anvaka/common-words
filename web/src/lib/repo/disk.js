// A folder of this computer as something to read (see read.js for what that is): a git
// repository, read from what git keeps of it, or a folder of files without one. The page
// reads it itself, and nothing of it is sent anywhere.

import { localObjects } from '../git/local.js';
import { readTree, readCommit } from '../git/pack.js';
import { sha1 } from '../git/sha1.js';

// A file larger than this was not written by a person
const FILE_AT_MOST = 4e6;
const ascii = new TextEncoder();

/** `contents` is what folder.js found in the folder: {git}, or {files} where no git is */
export function onDisk(contents) {
  return contents.git ? repository(contents.git) : plainFolder(contents.files);
}

// The files are those of the newest commit, as git has them: what is not committed, and
// what git was told to ignore, is not read
function repository({ head, branch, packs, loose }) {
  const objects = localObjects({ packs, loose });
  const commitOf = async (oid) => {
    const object = await objects.get(oid);
    return object && object.kind === 'commit' ? Object.assign(readCommit(object.data), { oid }) : null;
  };

  return {
    head: async () => ({ oid: head, branch }),

    async files(head) {
      const commit = await commitOf(head);
      if (!commit) throw new Error('Its newest commit is not in the folder');
      const files = [];
      async function walk(oid, directory) {
        const tree = await objects.get(oid);
        // (A copy that was made without all of its objects has no more to give)
        if (!tree || tree.kind !== 'tree') return;
        for (const entry of readTree(tree.data)) {
          if (entry.kind === 'tree') await walk(entry.oid, directory + entry.name + '/');
          else if (entry.kind === 'blob') files.push({ path: directory + entry.name, oid: entry.oid });
        }
      }
      await walk(commit.tree, '');
      return files;
    },

    async blobs(wants, { within }, onShare) {
      const started = performance.now();
      // In the order of their places on the disk, neighbours are read together
      const placed = await Promise.all(wants.map(async (oid) => ({ oid, place: await objects.place(oid) })));
      placed.sort((a, b) => a.place - b.place);
      const found = [];
      for (let n = 0; n < placed.length; n++) {
        if (performance.now() - started > within) break;
        const object = await objects.get(placed[n].oid, FILE_AT_MOST);
        if (object && object.kind === 'blob') found.push(object);
        onShare((n + 1) / placed.length);
      }
      return found;
    },

    // From the newest commit back, the newer of those that wait first
    async commits(head, { enough, within }, tell) {
      const started = performance.now();
      const first = await commitOf(head);
      if (!first) throw new Error('Its newest commit is not in the folder');
      const seen = new Set([head]), waiting = [first], list = [];
      let whole = true;
      while (waiting.length) {
        if (list.length >= enough || performance.now() - started > within) {
          whole = false;
          break;
        }
        let newest = 0;
        for (let n = 1; n < waiting.length; n++) if (waiting[n].author.time > waiting[newest].author.time) newest = n;
        const commit = waiting[newest];
        waiting[newest] = waiting[waiting.length - 1];
        waiting.pop();
        list.push(commit);
        for (const oid of commit.parents) {
          if (seen.has(oid)) continue;
          seen.add(oid);
          const parent = await commitOf(oid);
          // (A copy that was made without its whole history ends here)
          if (parent) waiting.push(parent);
          else whole = false;
        }
        if (list.length % 250 === 0) tell(list.length);
      }
      return { list, whole };
    },

    links: null
  };
}

// A folder without git: its files are what is in it. A file is called by the hash of its
// path, so that a part of them, taken in the order of their names, is taken by chance.
function plainFolder(files) {
  const byOid = new Map(files.map(({ path, file }) => [sha1([ascii.encode(path)]), { path, file }]));
  return {
    head: async () => ({ oid: '', branch: '' }),
    files: async () => [...byOid].map(([oid, { path }]) => ({ path, oid })),

    async blobs(wants, { within }, onShare) {
      const started = performance.now();
      const found = [];
      for (let n = 0; n < wants.length; n++) {
        if (performance.now() - started > within) break;
        const { file } = byOid.get(wants[n]);
        if (file.size <= FILE_AT_MOST) found.push({ oid: wants[n], kind: 'blob', data: new Uint8Array(await file.arrayBuffer()) });
        onShare((n + 1) / wants.length);
      }
      return found;
    },

    // There is no history to read
    commits: null,
    links: null
  };
}
