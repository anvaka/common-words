// A visitor's own cloud as a link: the text, its shape and what is written under it travel
// in the address itself, after the #, so nothing is stored anywhere and no server sees it.
// The text is compressed where the browser can do that.

// A link longer than this is cut by some messengers and mail programs
export const LINK_AT_MOST = 8000;

const canCompress = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function through(stream, bytes) {
  const writer = stream.writable.getWriter();
  writer.write(bytes);
  writer.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

/** Any JSON value as a short string that is safe in an address: 'z…' compressed, 'u…' plain */
export async function pack(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  if (canCompress) {
    try {
      return 'z' + toBase64Url(await through(new CompressionStream('deflate-raw'), bytes));
    } catch {
      // An older browser that knows the stream but not this format: send it plain
    }
  }
  return 'u' + toBase64Url(bytes);
}

/** The value a string from pack() holds, or null when it cannot be read */
export async function unpack(packed) {
  try {
    let bytes = fromBase64Url(packed.slice(1));
    if (packed[0] === 'z') bytes = await through(new DecompressionStream('deflate-raw'), bytes);
    else if (packed[0] !== 'u') return null;
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}
