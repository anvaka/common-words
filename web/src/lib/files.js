// A text this long takes about a second to count on a phone; more is cut
const LARGEST_TEXT = 3000000;

/** Resolves to {text, cut}: the file's text, and whether only its first part was read */
export async function readTextFile(file) {
  const cut = file.size > LARGEST_TEXT;
  const text = await (cut ? file.slice(0, LARGEST_TEXT) : file).text();
  // A file that is not text is full of characters that mean nothing
  const sample = text.slice(0, 4000);
  let odd = 0;
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if (code === 0xfffd || (code < 32 && code !== 9 && code !== 10 && code !== 13)) odd++;
  }
  if (sample.length && odd / sample.length > 0.05) throw new Error('Not a text file');
  return { text, cut };
}

export const isPicture = (file) => file.type.startsWith('image/');
