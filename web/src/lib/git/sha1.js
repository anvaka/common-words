// The name git gives an object: the SHA-1 of what it is ("blob 12", a zero byte) and its bytes

const W = new Int32Array(80);
const block = new Uint8Array(64);
const HEX = Array.from({ length: 256 }, (_, n) => n.toString(16).padStart(2, '0'));

/** The SHA-1 of `parts` (byte arrays) read one after another, as 40 hex letters */
export function sha1(parts) {
  let h0 = 0x67452301, h1 = 0xefcdab89 | 0, h2 = 0x98badcfe | 0, h3 = 0x10325476, h4 = 0xc3d2e1f0 | 0;
  let filled = 0, total = 0;

  function mix(bytes, at) {
    for (let t = 0; t < 16; t++, at += 4) {
      W[t] = (bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3];
    }
    for (let t = 16; t < 80; t++) {
      const x = W[t - 3] ^ W[t - 8] ^ W[t - 14] ^ W[t - 16];
      W[t] = (x << 1) | (x >>> 31);
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let t = 0; t < 80; t++) {
      let f, k;
      if (t < 20) { f = (b & c) | (~b & d); k = 0x5a827999; }
      else if (t < 40) { f = b ^ c ^ d; k = 0x6ed9eba1; }
      else if (t < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc | 0; }
      else { f = b ^ c ^ d; k = 0xca62c1d6 | 0; }
      const next = (((a << 5) | (a >>> 27)) + f + e + k + W[t]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = next;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  for (const part of parts) {
    let at = 0;
    total += part.length;
    if (filled) {
      while (at < part.length && filled < 64) block[filled++] = part[at++];
      if (filled < 64) continue;
      mix(block, 0);
      filled = 0;
    }
    for (; at + 64 <= part.length; at += 64) mix(part, at);
    while (at < part.length) block[filled++] = part[at++];
  }

  // The end of the message: a 1 bit, zeros, and how many bits there were
  block[filled++] = 0x80;
  if (filled > 56) {
    block.fill(0, filled);
    mix(block, 0);
    filled = 0;
  }
  block.fill(0, filled, 56);
  const high = Math.floor(total / 0x20000000), low = (total << 3) >>> 0;
  for (let n = 0; n < 4; n++) {
    block[56 + n] = (high >>> (24 - 8 * n)) & 0xff;
    block[60 + n] = (low >>> (24 - 8 * n)) & 0xff;
  }
  mix(block, 0);

  let name = '';
  for (const h of [h0, h1, h2, h3, h4]) {
    name += HEX[h >>> 24] + HEX[(h >>> 16) & 0xff] + HEX[(h >>> 8) & 0xff] + HEX[h & 0xff];
  }
  return name;
}

/** `length` bytes of `bytes` from `at`, as hex letters */
export function hex(bytes, at, length) {
  let text = '';
  for (let n = 0; n < length; n++) text += HEX[bytes[at + n]];
  return text;
}
