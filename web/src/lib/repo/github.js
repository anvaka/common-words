// A repository on GitHub as something to read (see read.js for what that is). Nothing is
// cloned: the server is asked for the list of files without their contents, then for the
// contents of the files that are wanted, and for commits alone, without their files.

import { remote } from '../git/remote.js';
import { readTree, readCommit } from '../git/pack.js';

// No answer to one request is larger than this
const ANSWER_AT_MOST = 24e6;
// Text is deflated on its way: it arrives in about this many times fewer bytes
const DEFLATED = 3.5;
// How the server is asked for commits. It can only be told how many steps back to go, and
// in a history with many branches a step back is many commits, which a server can take
// minutes to collect. So it is asked for a few steps first, and for `further` times more
// while its answers are quick and there are not enough commits yet: it is never asked for
// much more than it has just shown it can give. A download also ends by size and by time,
// and going further gets less time than the first answer, since there are commits to show
// already.
const COMMITS = { steps: 50, further: 4, quick: 1500, atMost: 16e6, within: 10000, withinFurther: 5000 };

/** The repository `name` ("owner/name"), asked for through the proxy at `through` */
export function github(name, through) {
  const repo = remote('https://github.com/' + name, through);
  const page = 'https://github.com/' + name;
  return {
    head: () => repo.head(),

    // The server sends the directories, and no file contents
    async files(head) {
      const { objects } = await repo.objects({ wants: [head], deepen: 1, filter: 'blob:none' });
      const byOid = new Map(objects.map((object) => [object.oid, object]));
      const commit = byOid.get(head);
      if (!commit) throw new Error('The server did not send the newest commit');
      const files = [];
      (function walk(oid, directory) {
        const tree = byOid.get(oid);
        if (!tree) return;
        for (const entry of readTree(tree.data)) {
          if (entry.kind === 'tree') walk(entry.oid, directory + entry.name + '/');
          else if (entry.kind === 'blob') files.push({ path: directory + entry.name, oid: entry.oid });
        }
      })(readCommit(commit.data).tree, '');
      return files;
    },

    async blobs(wants, { about, within }, onShare) {
      const answer = await repo.objects({ wants, atMost: ANSWER_AT_MOST, within }, (bytes) => onShare(Math.min(1, bytes / (about / DEFLATED))));
      return answer.objects.filter((object) => object.kind === 'blob');
    },

    async commits(head, { enough }, tell) {
      let list = [], whole = false;
      for (let deepen = COMMITS.steps; ; deepen *= COMMITS.further) {
        const asked = performance.now();
        const answer = await repo.objects({
          wants: [head], filter: 'tree:0', deepen, atMost: COMMITS.atMost,
          within: list.length ? COMMITS.withinFurther : COMMITS.within
        });
        const commits = answer.objects.filter((object) => object.kind === 'commit');
        // A deeper answer that was cut can hold less than the one before it
        if (commits.length <= list.length) break;
        list = commits.map((object) => Object.assign(readCommit(object.data), { oid: object.oid }));
        tell(list.length);
        // It is all of them when no commit that came has a parent that did not
        const have = new Set(commits.map((object) => object.oid));
        whole = answer.whole && list.every((commit) => commit.parents.every((oid) => have.has(oid)));
        if (whole || !answer.whole || list.length >= enough || performance.now() - asked > COMMITS.quick) break;
      }
      if (list.length === 0) throw new Error('The commits did not arrive in time');
      return { list, whole };
    },

    links: {
      file: (commit, path) => `${page}/blob/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`,
      commit: (oid) => `${page}/commit/${oid}`
    }
  };
}
