// A picture as the shape of a repository's cloud. It comes by itself in the picture of the
// organization that owns it on GitHub, which for most projects is their mark: the cube of
// numpy, the wheel of kubernetes. The picture of a person is a person, and no cloud is
// made in the shape of one. A visitor can also choose one of the pictures that are in the
// repository.
//
// A picture has a shape when it has a ground: what is see-through in it, or else the color
// of its corners, when they are of one color. The shape is everything that is not ground.
// A photograph has no ground, and gives no shape.

// GitHub says who an owner is and where their picture is, and gives it in no more than
// this size
const OWNERS = 'https://api.github.com/users/';
const LARGEST = 460;
// It is waited for this long, in milliseconds: the cloud does not wait for a picture
const PATIENCE = 4000;
// A see-through ground is at least this share of a picture
const SEE_THROUGH = 0.02;
// Corners are of one color when no channel of theirs is further apart than this, and a
// pixel is of that color when none of its channels is further from it than that
const SAME_CORNERS = 24, SAME_COLOR = 40;
// A shape is at least this share of its picture
const LEAST = 0.01;
// The longer side of the shape, as of every shape, and the air around it
const SIDE = 1500, AIR = 20;
// A picture is looked at in this size on its longer side, at least and at most: a drawing
// of a few points is drawn larger, and a photograph of millions is not read whole
const LOOKED_AT = [512, 1024];
// How a file of a picture is called for a browser, by the end of its name
const KINDS = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' };

const known = new Map();

/**
 * Resolves to the picture of `owner` as a shape: {image, taken, colorFromImage, thumb},
 * `thumb` a small picture of it for a button. Resolves to null when the owner is a person,
 * when the picture has no shape, or when it did not come. Asked again, it gives the same
 * shape.
 */
export function ownerPicture(owner) {
  const key = owner.toLowerCase();
  if (!known.has(key)) {
    known.set(key, within(PATIENCE, load(owner)).catch(() => {
      // What did not come is asked for again the next time
      known.delete(key);
      return null;
    }));
  }
  return known.get(key);
}

async function load(owner) {
  const answer = await fetch(OWNERS + encodeURIComponent(owner));
  if (!answer.ok) throw new Error(`${answer.status} for the owner`);
  const { avatar_url: address, type } = await answer.json();
  if (type !== 'Organization' || !address) return null;
  const image = new Image();
  // Its pixels are read, which a page may do only with a picture that is asked for so
  image.crossOrigin = 'anonymous';
  image.src = address + (address.includes('?') ? '&' : '?') + 's=' + LARGEST;
  await image.decode();
  return shapeOf(image);
}

function within(time, promise) {
  return Promise.race([promise, new Promise((resolve, reject) => setTimeout(() => reject(new Error('It did not come in time')), time))]);
}

/**
 * The pictures of a repository as its reader gave them ([{path, data}], see readPictures
 * in read.js), for a visitor to choose from: [{path, thumb, file}], `thumb` a small
 * picture for a button and `file` what pictureShape() makes a shape of. One that the
 * browser cannot draw is left out.
 */
export async function picturesFrom(read) {
  const pictures = [];
  for (const { path, data } of read) {
    const file = new Blob([data], { type: KINDS[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] || '' });
    try {
      pictures.push({ path, file, thumb: small(await drawn(file, [48, 96])) });
    } catch {
      // Not a picture after all: a pointer to one that is kept elsewhere, or a broken file
    }
  }
  return pictures;
}

/**
 * A file of a picture as a shape. Where the picture has no ground, the shape is guessed
 * the way a visitor's own picture is (see createMask in cloud/layout/mask.js).
 */
export async function pictureShape(file) {
  const canvas = await drawn(file, LOOKED_AT);
  return shapeOf(canvas) || { image: canvas, taken: null, colorFromImage: true };
}

// The picture in `file` on a canvas, its longer side within `sizes`: [least, most]
async function drawn(file, [least, most]) {
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height) throw new Error('A picture without a size');
    const scale = Math.min(most, Math.max(least, Math.max(width, height))) / Math.max(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    // (A picture that the page may not read the pixels of fails here, not later)
    context.getImageData(0, 0, 1, 1);
    return canvas;
  } finally {
    URL.revokeObjectURL(address);
  }
}

// A small picture of what is on a canvas, as an address a button can show
function small(canvas, side = 64) {
  const fit = Math.min(1, side / Math.max(canvas.width, canvas.height));
  const little = document.createElement('canvas');
  little.width = Math.max(1, Math.round(canvas.width * fit));
  little.height = Math.max(1, Math.round(canvas.height * fit));
  const context = little.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(canvas, 0, 0, little.width, little.height);
  return little.toDataURL('image/png');
}

/** The shape in a picture (see above), or null when it has none. `image` is anything a canvas can draw. */
export function shapeOf(image) {
  const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
  if (!width || !height) return null;
  const own = document.createElement('canvas');
  own.width = width;
  own.height = height;
  const context = own.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  const ground = groundOf(pixels.data, width, height);
  if (!ground) return null;

  // The ground becomes see-through, and what is left says where the shape is
  const data = pixels.data;
  let left = width, right = -1, top = height, bottom = -1, drawn = 0;
  for (let y = 0, j = 0; y < height; y++) {
    for (let x = 0; x < width; x++, j += 4) {
      if (ground(data[j], data[j + 1], data[j + 2], data[j + 3])) {
        data[j + 3] = 0;
        continue;
      }
      drawn++;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (drawn < width * height * LEAST) return null;
  context.putImageData(pixels, 0, 0);

  // Cut out, with a little air, at the size every shape has
  const w = right - left + 1, h = bottom - top + 1;
  const scale = (SIDE - 2 * AIR) / Math.max(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale) + 2 * AIR;
  canvas.height = Math.round(h * scale) + 2 * AIR;
  const cut = canvas.getContext('2d');
  cut.imageSmoothingQuality = 'high';
  cut.drawImage(own, left, top, w, h, AIR, AIR, canvas.width - 2 * AIR, canvas.height - 2 * AIR);

  return { image: canvas, taken: (r, g, b, a) => a < 128, colorFromImage: true, thumb: small(canvas) };
}

/**
 * The test that says which pixels of a picture are ground: (r, g, b, a) -> true. null when
 * it has none. `data` is its pixels, four bytes each.
 */
export function groundOf(data, width, height) {
  let seeThrough = 0;
  for (let j = 3; j < data.length; j += 4) if (data[j] < 128) seeThrough++;
  if (seeThrough > width * height * SEE_THROUGH) return (r, g, b, a) => a < 128;

  // The corners, a little way in: the very edge of a picture is often a line around it
  const x = Math.round(width * 0.02), y = Math.round(height * 0.02);
  const corners = [[x, y], [width - 1 - x, y], [x, height - 1 - y], [width - 1 - x, height - 1 - y]].map(([cx, cy]) => {
    const j = (cy * width + cx) * 4;
    return [data[j], data[j + 1], data[j + 2]];
  });
  const apart = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
  for (const corner of corners) if (apart(corner, corners[0]) > SAME_CORNERS) return null;
  const color = [0, 1, 2].map((n) => (corners[0][n] + corners[1][n] + corners[2][n] + corners[3][n]) / 4);
  return (r, g, b, a) => a < 128 || apart([r, g, b], color) <= SAME_COLOR;
}
