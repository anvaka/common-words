// Reads the objects of a repository that is on this computer: what git keeps in the
// `objects` directory of a .git folder. An object is either a file of its own, deflated, or
// it is in a pack, and then an index beside the pack says where.
//
// Nothing is read whole: a pack can be larger than the memory of the page. An object is
// found in the index and read from its place in the pack, a piece of the file at a time.
//
// https://git-scm.com/docs/gitformat-pack

import { readHead, inflate, applyDelta, KINDS, DELTA_BY_PLACE } from './pack.js';

// A pack is read in pieces of this many bytes, and the last pieces that were read are kept:
// an object and what it is a delta of are near one another
const PIECE = 262144, PIECES = 96;
const INDEX = 0xff744f63;
const utf8 = new TextDecoder();

/**
 * The objects of a repository on disk. `packs` is [{index, pack}], both files (File or
 * Blob); `loose` maps the name of an object that is a file of its own to that file.
 * Answers {get(oid), place(oid)}.
 */
export function localObjects({ packs = [], loose = new Map() }) {
  // The indexes are opened when the first object is asked for
  let opened = null;
  const open = () => opened || (opened = Promise.all(packs.map(async ({ index, pack }) => ({
    index: readIndex(await index.arrayBuffer()),
    bytes: pieces(pack)
  }))));

  async function find(oid) {
    const name = fromHex(oid);
    const all = await open();
    for (let n = 0; n < all.length; n++) {
      const at = all[n].index.find(name);
      if (at >= 0) return { pack: all[n], n, at };
    }
    return null;
  }

  // The object that starts at `at` of a pack. A delta leads to its base, which can be a
  // delta too: the chain is followed down, then made whole from its end.
  async function inPack(pack, at, largest) {
    const deltas = [];
    let base;
    for (;;) {
      const { head, data } = await inflated(pack.bytes, at, deltas.length ? Infinity : largest);
      if (!data) return null;
      if (KINDS[head.kind]) {
        base = { kind: KINDS[head.kind], data };
        break;
      }
      // A delta says first how large its base is, then how large what it makes
      if (deltas.length === 0 && sizeAfter(data) > largest) return null;
      deltas.push(data);
      if (head.kind === DELTA_BY_PLACE) {
        at -= head.back;
      } else {
        base = await get(head.name);
        if (!base) throw new Error('A delta is without its base');
        break;
      }
    }
    let data = base.data;
    for (let n = deltas.length - 1; n >= 0; n--) data = applyDelta(data, deltas[n]);
    return { kind: base.kind, data };
  }

  /**
   * The object called `oid`: {kind, data, oid}. null when the repository does not have it,
   * or when it is larger than `largest` bytes: that one is not unpacked.
   */
  async function get(oid, largest = Infinity) {
    const file = loose.get(oid);
    // (Deflated, it is smaller than it is: one that is too large even so is not opened)
    const object = file
      ? file.size > largest ? null : await looseObject(file)
      : await find(oid).then((found) => found && inPack(found.pack, found.at, largest));
    return object && object.data.length <= largest ? Object.assign(object, { oid }) : null;
  }

  return {
    get,
    /** Where `oid` is, as a number: objects read in the order of their places are read fast */
    async place(oid) {
      if (loose.has(oid)) return -1;
      const found = await find(oid);
      return found ? found.n * 2 ** 44 + found.at : -1;
    }
  };
}

// Reads the pieces of `file`: bytes(from, length) resolves to {bytes, at}, the `length`
// bytes from `from` on (fewer at the end of the file) starting at `at` of `bytes`
function pieces(file) {
  const kept = new Map();
  function piece(n) {
    let known = kept.get(n);
    // Asked for again: it becomes the last one to be let go
    if (known) kept.delete(n);
    else known = file.slice(n * PIECE, (n + 1) * PIECE).arrayBuffer().then((buffer) => new Uint8Array(buffer));
    kept.set(n, known);
    if (kept.size > PIECES) kept.delete(kept.keys().next().value);
    return known;
  }
  return async function bytes(from, length) {
    const to = Math.min(file.size, from + length);
    const first = Math.floor(from / PIECE), last = Math.floor(Math.max(from, to - 1) / PIECE);
    if (first === last) return { bytes: await piece(first), at: from - first * PIECE };
    // Something large is read once, and does not push out what is kept
    if (last - first > 8) return { bytes: new Uint8Array(await file.slice(from, to).arrayBuffer()), at: 0 };
    const out = new Uint8Array(to - from);
    for (let n = first; n <= last; n++) {
      const start = Math.max(from, n * PIECE), end = Math.min(to, (n + 1) * PIECE);
      out.set((await piece(n)).subarray(start - n * PIECE, end - n * PIECE), start - from);
    }
    return { bytes: out, at: 0 };
  };
}

// What is deflated at `at` of a pack, with what stands before it: {head, data}; `data` is
// null for an object that is whole and larger than `largest`
async function inflated(bytes, at, largest) {
  let part = await bytes(at, 4096);
  const head = readHead(part.bytes, part.at);
  if (KINDS[head.kind] && head.size > largest) return { head, data: null };
  // Deflated bytes are never more than this, however badly they were deflated
  const before = head.at - part.at, size = head.size;
  const need = before + size + (size >> 3) + (size >> 6) + 64;
  if (need > part.bytes.length - part.at) part = await bytes(at, need);
  const data = new Uint8Array(size);
  inflate(part.bytes, part.at + before, data);
  return { head, data };
}

// How large what a delta makes is: the second of the two numbers it starts with
function sizeAfter(delta) {
  let at = 0, value = 0;
  for (let which = 0; which < 2; which++) {
    let scale = 1, byte;
    value = 0;
    do {
      byte = delta[at++];
      value += (byte & 0x7f) * scale;
      scale *= 128;
    } while (byte & 0x80);
  }
  return value;
}

// The index of a pack (version 2): the names of its objects in order, and where each starts
function readIndex(buffer) {
  const view = new DataView(buffer), bytes = new Uint8Array(buffer);
  if (buffer.byteLength < 1032 || view.getUint32(0) !== INDEX || view.getUint32(4) !== 2) {
    throw new Error('The index of a pack is of a kind this page does not read');
  }
  // After the first 8 bytes: for each first byte of a name, how many names are not after it
  const upTo = (first) => (first < 0 ? 0 : view.getUint32(8 + first * 4));
  const count = upTo(255);
  const names = 1032, places = names + count * 24, far = places + count * 4;
  return {
    /** Where the object whose name is the 20 bytes `name` starts in the pack; -1: not here */
    find(name) {
      let low = upTo(name[0] - 1), high = upTo(name[0]) - 1;
      while (low <= high) {
        const middle = (low + high) >> 1;
        let order = 0;
        for (let n = 0, at = names + middle * 20; n < 20 && !order; n++) order = bytes[at + n] - name[n];
        if (order === 0) {
          const place = view.getUint32(places + middle * 4);
          // A place past 2 GB is kept in a table of its own
          return place < 0x80000000 ? place : Number(view.getBigUint64(far + (place - 0x80000000) * 8));
        }
        if (order < 0) low = middle + 1;
        else high = middle - 1;
      }
      return -1;
    }
  };
}

// An object that is a file of its own: its kind and size in words, a zero, then its bytes,
// all of it deflated
async function looseObject(file) {
  const stream = file.stream().pipeThrough(new DecompressionStream('deflate'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const end = bytes.indexOf(0);
  const kind = utf8.decode(bytes.subarray(0, end)).split(' ')[0];
  if (end < 0 || !KINDS.includes(kind)) throw new Error('An object of the repository is damaged');
  return { kind, data: bytes.subarray(end + 1) };
}

function fromHex(oid) {
  const bytes = new Uint8Array(20);
  for (let n = 0; n < 20; n++) bytes[n] = parseInt(oid.substr(n * 2, 2), 16);
  return bytes;
}
