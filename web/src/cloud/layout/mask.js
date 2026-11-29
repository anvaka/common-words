// Turns an image into the shape words are laid out in.

/**
 * Returns {occupied, width, height, free, colors, scale}:
 * - `occupied`: one byte per pixel, 1 where words may not go
 * - `free`: how many pixels are left for words
 * - `colors`: the image's own RGBA pixels at the same size (to color words from the image)
 * - `scale`: mask pixels per pixel of the layout's own units (see `detail` below)
 *
 * `taken(r, g, b, a)` says whether a pixel is outside the shape. When it is missing, the
 * shape is guessed: the opaque part of an image that has transparency, otherwise its dark part.
 *
 * The image is resized so that its longer side is `size` units, and then drawn `detail`
 * times larger: a larger mask has room for more and smaller words, in the same units.
 */
export function createMask(image, { taken, size = 1500, detail = 1 } = {}) {
  const unit = size / Math.max(image.width, image.height);
  // Images that come with their own test keep their own pixels: the test may look for exact colors
  const scale = taken ? detail : unit * detail;
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingEnabled = !taken;
  context.drawImage(image, 0, 0, width, height);
  const colors = context.getImageData(0, 0, width, height).data;

  const test = taken || guessShape(colors);
  const occupied = new Uint8Array(width * height);
  let free = 0;
  for (let i = 0, j = 0; i < occupied.length; i++, j += 4) {
    if (test(colors[j], colors[j + 1], colors[j + 2], colors[j + 3])) occupied[i] = 1;
    else free++;
  }

  return { occupied, width, height, free, colors, scale: detail };
}

function guessShape(colors) {
  let seeThrough = 0;
  let brightness = 0;
  const pixels = colors.length / 4;
  for (let j = 0; j < colors.length; j += 4) {
    if (colors[j + 3] < 128) seeThrough++;
    brightness += luminance(colors[j], colors[j + 1], colors[j + 2]);
  }
  // An image with a see-through background: the shape is what is drawn
  if (seeThrough > pixels * 0.02) return (r, g, b, a) => a < 128;

  // Otherwise the shape is the part of the picture that is darker than average. It is a
  // guess: it suits a dark drawing on a light background, and a photo gets its dark areas.
  const average = brightness / pixels;
  return (r, g, b) => luminance(r, g, b) > average;
}

function luminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
