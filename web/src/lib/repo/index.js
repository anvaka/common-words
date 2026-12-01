// A visitor's text can be the address of a repository on GitHub, and a visitor can give the
// page a folder of their computer. Then the cloud is made of what is in the repository,
// read four ways: the words of its code, of its documentation and of its commit messages,
// and the people who wrote it.
//
// The page reads the repository itself. One on GitHub is read with git's own protocol (see
// git/remote.js); a page may not talk to github.com, so the requests go through a proxy
// that passes them on, and that listens to this site only. A folder is read where it is
// (see folder.js and git/local.js), and nothing of it goes anywhere. The picture of whoever
// owns a repository on GitHub, which its cloud can take the shape of, is asked of GitHub
// itself (see picture.js).

const PROXY = 'https://git-cors-proxy.anvaka-git-proxy.workers.dev';

// What can be read of a repository. `part` is what has to be fetched for it (see read.js).
export const readings = [
  { id: 'code', name: 'Code', part: 'files' },
  { id: 'docs', name: 'Docs', part: 'files' },
  { id: 'log', name: 'Commits', part: 'history' },
  { id: 'people', name: 'People', part: 'history' }
];

export function findReading(id) {
  return readings.find((reading) => reading.id === id);
}

const OWNER = '[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})', NAME = '[A-Za-z0-9._-]{1,100}';
const ADDRESS = new RegExp(`^(?:(?:https?://)?(?:www\\.)?github\\.com/|git@github\\.com:)(${OWNER})/(${NAME})(?:[/?#].*)?$`, 'i');
const SHORT = new RegExp(`^(${OWNER})/(${NAME})$`);

/**
 * The repository that a text is the address of, as "owner/name"; null for any other text.
 * https://github.com/owner/name (and anything under it) and git@github.com:owner/name.git
 * are addresses. Nothing else is: what a visitor writes stays on the page unless it says
 * github.com itself.
 */
export function repoOf(text) {
  return named(text, ADDRESS);
}

/** The repository that a link to this page names: an address, or plain owner/name */
export function repoNamed(value) {
  return named(value, ADDRESS) || named(value, SHORT);
}

function named(text, form) {
  const address = String(text || '').trim();
  if (!address || address.length > 300 || /\s/.test(address)) return null;
  const found = form.exec(address);
  if (!found) return null;
  const name = found[2].replace(/\.git$/i, '');
  return name && name !== '.' && name !== '..' ? `${found[1]}/${name}` : null;
}

/**
 * The repository `name` ("owner/name") on GitHub as something to read: {key, name}. A
 * folder of this computer is one too, with its `contents` (see openFolder in folder.js).
 */
export function onGitHub(name) {
  return { key: name.toLowerCase(), name };
}

// "key part" -> {promise, listeners, stop}: what was read, or is being read
const read = new Map();

/**
 * Lets go of what is still being read of any repository but the one with `key` (null: of
 * every one): the visitor has moved on, and a large repository is not read for nobody.
 */
export function readOnly(key) {
  for (const [what, reading] of read) if (reading.stop && !(key && what.startsWith(key + ' '))) reading.stop();
}

/**
 * Reads one `part` ('files', 'history' or 'pictures') of the repository `repo`, once:
 * asking again gives the same answer. `tell` hears how the reading goes: {text, share, path} (see
 * read.js). Resolves to what read.js resolves to; rejects with an error that says why not,
 * `missing` on it when there is no such repository.
 */
export function readRepo(repo, part, tell = () => {}) {
  const key = repo.key + ' ' + part;
  const known = read.get(key);
  if (known) {
    known.listeners.add(tell);
    return known.promise;
  }
  const listeners = new Set([tell]);
  const reading = { promise: null, listeners, stop: null };
  reading.promise = new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    const end = () => {
      worker.terminate();
      listeners.clear();
      reading.stop = null;
    };
    const fail = (message, missing = false) => {
      end();
      reject(Object.assign(new Error(message), { missing }));
    };
    reading.stop = () => fail('Nobody waits for it any more');
    worker.onmessage = ({ data }) => {
      if (data.news) {
        for (const listener of listeners) listener(data.news);
        return;
      }
      if (data.done) {
        end();
        resolve(data.done);
      } else {
        fail(data.failed, data.missing);
      }
    };
    worker.onerror = (event) => fail(event.message || 'The repository could not be read');
    // A folder is looked into first (see folder.js): the worker gets what was found
    Promise.resolve(repo.contents).then(
      (folder) => reading.stop && worker.postMessage({ name: repo.name, part, through: PROXY, folder }),
      () => reading.stop && fail('The browser did not let the page look into the folder')
    );
  });
  // What failed is read again the next time it is asked for
  reading.promise.catch(() => read.delete(key));
  read.set(key, reading);
  return reading.promise;
}
