// Reads what a git server sends when it is asked for objects: a pack. A pack is the objects
// one after another, each deflated; an object that is close to another one is sent as what
// is different between the two (a delta).
//
// https://git-scm.com/docs/gitformat-pack

import zlib from 'pako/lib/zlib/inflate.js';
import ZStream from 'pako/lib/zlib/zstream.js';
import { sha1, hex } from './sha1.js';

export const KINDS = [null, 'commit', 'tree', 'blob', 'tag'];
export const DELTA_BY_PLACE = 6, DELTA_BY_NAME = 7;
const Z_FINISH = 4, Z_STREAM_END = 1;

const utf8 = new TextDecoder();
const ascii = new TextEncoder();
// One inflater for every object: a pack has many thousands of them
const stream = new ZStream();
zlib.inflateInit2(stream, 15);
const nothing = new Uint8Array(1);

/**
 * The objects of a pack: [{kind, data, oid}], `kind` one of 'commit', 'tree', 'blob', 'tag',
 * `data` the object's bytes and `oid` its name (40 hex letters). A pack that is not `whole`
 * (the download was stopped) gives the objects that arrived.
 */
export function readPack(pack, whole = true) {
  if (pack.length < 12 || utf8.decode(pack.subarray(0, 4)) !== 'PACK') {
    // A download that stopped before the pack began holds nothing
    if (!whole && pack.length < 12) return [];
    throw new Error('This is not a pack');
  }
  const count = pack[8] * 16777216 + (pack[9] << 16) + (pack[10] << 8) + pack[11];
  const objects = [];
  // Where an object starts in the pack, and its name: a delta names its base either way
  const byPlace = new Map(), byName = new Map();
  let waiting = [];

  function add(kind, data, place) {
    const object = { kind, data, oid: sha1([ascii.encode(`${kind} ${data.length}\0`), data]) };
    objects.push(object);
    byPlace.set(place, object);
    byName.set(object.oid, object);
  }

  function resolve(delta) {
    const base = delta.base === undefined ? byName.get(delta.name) : byPlace.get(delta.base);
    if (!base) return false;
    add(base.kind, applyDelta(base.data, delta.data), delta.place);
    return true;
  }

  let at = 12;
  for (let n = 0; n < count; n++) {
    try {
      at = readObject(at);
    } catch (error) {
      if (whole) throw error;
      break;
    }
  }

  function readObject(at) {
    const place = at;
    const head = readHead(pack, at);
    const { kind, size } = head;
    at = head.at;
    const delta = { place, base: undefined, name: '', data: null };
    if (kind === DELTA_BY_PLACE) delta.base = place - head.back;
    else if (kind === DELTA_BY_NAME) delta.name = head.name;
    const data = new Uint8Array(size);
    at = inflate(pack, at, data);
    if (KINDS[kind]) {
      add(KINDS[kind], data, place);
      return at;
    }
    delta.data = data;
    // The base of a delta is nearly always before it; one that is not waits for it
    if (!resolve(delta)) waiting.push(delta);
    return at;
  }

  while (waiting.length) {
    const still = waiting.filter((delta) => !resolve(delta));
    if (still.length === waiting.length) {
      if (whole) throw new Error('The pack has a delta without its base');
      break;
    }
    waiting = still;
  }
  return objects;
}

/**
 * What stands before an object in a pack, at `at`: {kind, size, back, name, at}. `kind` is
 * a place in KINDS, or one of the two kinds of delta: DELTA_BY_PLACE, whose base starts
 * `back` bytes before it, and DELTA_BY_NAME, whose base is called `name`. `size` is how
 * large what is deflated after it is, and `at` where that starts.
 */
export function readHead(pack, at) {
  let byte = pack[at++];
  const kind = (byte >> 4) & 7;
  let size = byte & 15, scale = 16;
  while (byte & 0x80) {
    byte = pack[at++];
    size += (byte & 0x7f) * scale;
    scale *= 128;
  }
  let back = 0, name = '';
  if (kind === DELTA_BY_PLACE) {
    byte = pack[at++];
    back = byte & 0x7f;
    while (byte & 0x80) {
      byte = pack[at++];
      back = (back + 1) * 128 + (byte & 0x7f);
    }
  } else if (kind === DELTA_BY_NAME) {
    name = hex(pack, at, 20);
    at += 20;
  } else if (!KINDS[kind]) {
    throw new Error('The pack has an object of a kind nobody knows');
  }
  return { kind, size, back, name, at };
}

/** Inflates what starts at `at` into `out`; answers where the next object starts */
export function inflate(pack, at, out) {
  zlib.inflateReset(stream);
  stream.input = pack;
  stream.next_in = at;
  stream.avail_in = pack.length - at;
  stream.output = out.length ? out : nothing;
  stream.next_out = 0;
  stream.avail_out = stream.output.length;
  const status = zlib.inflate(stream, Z_FINISH);
  if (status !== Z_STREAM_END || stream.next_out !== out.length) throw new Error('The pack is damaged');
  return stream.next_in;
}

/** What a delta makes of its base */
export function applyDelta(base, delta) {
  let at = 0;
  function size() {
    let value = 0, scale = 1, byte;
    do {
      byte = delta[at++];
      value += (byte & 0x7f) * scale;
      scale *= 128;
    } while (byte & 0x80);
    return value;
  }
  if (size() !== base.length) throw new Error('A delta does not fit its base');
  const out = new Uint8Array(size());
  let to = 0;
  while (at < delta.length) {
    const step = delta[at++];
    if (step & 0x80) {
      // Copy a run of the base
      let from = 0, length = 0;
      if (step & 1) from = delta[at++];
      if (step & 2) from |= delta[at++] << 8;
      if (step & 4) from |= delta[at++] << 16;
      if (step & 8) from += delta[at++] * 16777216;
      if (step & 16) length = delta[at++];
      if (step & 32) length |= delta[at++] << 8;
      if (step & 64) length |= delta[at++] << 16;
      if (length === 0) length = 0x10000;
      out.set(base.subarray(from, from + length), to);
      to += length;
    } else if (step) {
      // Take the next bytes of the delta itself
      out.set(delta.subarray(at, at + step), to);
      at += step;
      to += step;
    } else {
      throw new Error('A delta has a step nobody knows');
    }
  }
  if (to !== out.length) throw new Error('A delta does not make what it promised');
  return out;
}

/** What a tree (a directory) holds: [{name, oid, kind}], `kind` 'tree', 'blob' or 'other' */
export function readTree(data) {
  const entries = [];
  let at = 0;
  while (at < data.length) {
    const space = data.indexOf(32, at), end = data.indexOf(0, space);
    const mode = utf8.decode(data.subarray(at, space));
    entries.push({
      name: utf8.decode(data.subarray(space + 1, end)),
      oid: hex(data, end + 1, 20),
      // A link or another repository inside this one is neither a directory nor a file
      kind: mode === '40000' ? 'tree' : mode.startsWith('100') ? 'blob' : 'other'
    });
    at = end + 21;
  }
  return entries;
}

/** A commit: {tree, parents, author: {name, email, time}, message}; `time` in seconds */
export function readCommit(data) {
  const text = utf8.decode(data);
  const end = text.indexOf('\n\n');
  const head = end < 0 ? text : text.slice(0, end);
  const commit = { tree: '', parents: [], author: { name: '', email: '', time: 0 }, message: end < 0 ? '' : text.slice(end + 2) };
  for (const line of head.split('\n')) {
    if (line.startsWith('tree ')) commit.tree = line.slice(5);
    else if (line.startsWith('parent ')) commit.parents.push(line.slice(7));
    else if (line.startsWith('author ')) {
      // author Ada Lovelace <ada@example.com> 1700000000 +0100
      const who = /^author (.*?) ?<([^>]*)> (\d+)/.exec(line);
      if (who) commit.author = { name: who[1].trim(), email: who[2].trim(), time: Number(who[3]) };
    }
  }
  return commit;
}
