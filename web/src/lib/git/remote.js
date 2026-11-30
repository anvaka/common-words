// Talks to a git server the way git itself does over HTTP ("smart HTTP", protocol version 2):
// asks what the newest commit is, and asks for objects. The server can be told to leave
// things out (`filter`) and how far back to go (`deepen`), so that a repository is never
// downloaded whole.
//
// https://git-scm.com/docs/protocol-v2

import { readPack } from './pack.js';

const utf8 = new TextDecoder();
const FLUSH = '0000', DELIMITER = '0001';

// How long a server has to begin its answer, in milliseconds
const PATIENCE = 30000;

const line = (text) => (text.length + 5).toString(16).padStart(4, '0') + text + '\n';

export class NoRepository extends Error {}

/**
 * A repository at `url` (https://github.com/owner/name). `through` is the address of a proxy
 * that passes the requests on: a page cannot talk to github.com itself.
 */
export function remote(url, through = '') {
  const address = (through ? through.replace(/\/$/, '') + '/' : '') + url.replace(/\/$/, '').replace(/\.git$/, '') + '.git/git-upload-pack';

  // Resolves to {packets, whole}; not whole when the answer was cut
  async function ask(command, lines, onBytes, atMost = Infinity, within = 0) {
    const body = line('command=' + command) + line('object-format=sha1') + DELIMITER + lines.map(line).join('') + FLUSH;
    // A server that does not begin to answer is not waited for
    const started = performance.now();
    const patience = new AbortController();
    const timer = setTimeout(() => patience.abort(), within ? Math.min(within, PATIENCE) : PATIENCE);
    let response;
    try {
      response = await fetch(address, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-git-upload-pack-request', 'Git-Protocol': 'version=2' },
        body,
        signal: patience.signal
      });
    } catch (error) {
      // Out of the time it was given: nothing arrived
      if (patience.signal.aborted && within) return { packets: [], whole: false };
      throw new Error(patience.signal.aborted ? 'The server is slow to answer' : 'The server cannot be reached', { cause: error });
    } finally {
      clearTimeout(timer);
    }
    // GitHub asks for a password when there is no such repository, or it is private
    if (response.status === 401 || response.status === 404) throw new NoRepository('No public repository at ' + url);
    if (!response.ok) throw new Error(`The server answered ${response.status}`);
    const answer = await bytesOf(response, onBytes, atMost, within ? Math.max(1, within - (performance.now() - started)) : 0);
    return { packets: packets(answer.bytes), whole: answer.whole };
  }

  return {
    url,

    /** The newest commit: {oid, branch}. Rejects with NoRepository when nothing is there. */
    async head() {
      for (const packet of (await ask('ls-refs', ['symrefs', 'ref-prefix HEAD'])).packets) {
        if (!packet.data) continue;
        const found = /^([0-9a-f]{40}) HEAD(?: symref-target:refs\/heads\/(\S+))?/.exec(utf8.decode(packet.data));
        if (found) return { oid: found[1], branch: found[2] || '' };
      }
      throw new NoRepository('The repository at ' + url + ' is empty');
    },

    /**
     * The objects that `wants` (names of objects) need: {objects: [{kind, data, oid}], whole}.
     * `deepen` is how many commits back to go, `filter` what to leave out ('blob:none': no
     * file contents, 'tree:0': commits alone). `onBytes` hears how many bytes have arrived.
     * The download stops after `atMost` bytes, or `within` milliseconds of asking: then
     * the answer is not `whole`, and holds what arrived.
     */
    async objects({ wants, deepen = 0, filter = '', atMost = Infinity, within = 0 }, onBytes) {
      const lines = ['no-progress', 'ofs-delta', ...wants.map((oid) => 'want ' + oid)];
      if (deepen) lines.push('deepen ' + deepen);
      if (filter) lines.push('filter ' + filter);
      lines.push('done');
      const parts = [];
      let size = 0, inPack = false;
      const answer = await ask('fetch', lines, onBytes, atMost, within);
      for (const packet of answer.packets) {
        if (!packet.data) continue;
        const data = packet.data;
        if (!inPack) {
          const text = utf8.decode(data);
          if (text.startsWith('ERR ')) throw new Error(text.slice(4).trim());
          inPack = text === 'packfile\n';
          continue;
        }
        // In the pack's part every packet says what it carries: 1 the pack, 2 news, 3 an error
        if (data[0] === 3) throw new Error(utf8.decode(data.subarray(1)).trim());
        if (data[0] !== 1) continue;
        parts.push(data.subarray(1));
        size += data.length - 1;
      }
      if (!inPack) {
        // An answer that was cut before its pack began holds nothing
        if (!answer.whole) return { objects: [], whole: false };
        throw new Error('The server sent no objects');
      }
      const pack = new Uint8Array(size);
      let at = 0;
      for (const part of parts) {
        pack.set(part, at);
        at += part.length;
      }
      return { objects: readPack(pack, answer.whole), whole: answer.whole };
    }
  };
}

async function bytesOf(response, onBytes, atMost, within) {
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0, whole = true;
  // Stopping makes the read that is waiting end
  const stop = () => {
    whole = false;
    reader.cancel().catch(() => {});
  };
  const timer = within ? setTimeout(stop, within) : 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
    if (onBytes) onBytes(size);
    if (size >= atMost) {
      stop();
      break;
    }
  }
  clearTimeout(timer);
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return { bytes, whole };
}

// What the server says comes in packets: four hex letters of length, then that many bytes.
// A length under four is a mark between the parts of an answer.
function packets(bytes) {
  const list = [];
  let at = 0;
  while (at + 4 <= bytes.length) {
    const length = parseInt(utf8.decode(bytes.subarray(at, at + 4)), 16);
    if (Number.isNaN(length)) throw new Error('The server did not answer in git');
    if (length < 4) {
      list.push({ data: null });
      at += 4;
    } else {
      // (The last packet of an answer that was cut is shorter than it says)
      list.push({ data: bytes.subarray(at + 4, at + length) });
      at += length;
    }
  }
  return list;
}
