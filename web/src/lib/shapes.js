// The shapes a cloud can take: the logo of each programming language (they come with a test
// that says which pixels of the picture words may NOT cover), and for a visitor's own text
// a few plain shapes, anything that can be typed (letters, a number, an emoji), or a picture.

const white = (r, g, b) => r === 0xff && g === 0xff && b === 0xff;
const transparent = (r, g, b, a) => a === 0;
const opaque = (r, g, b, a) => a !== 0;
const transparentOrWhite = (r, g, b, a) => a === 0 || white(r, g, b);

// The languages, the one GitHub had the most code in first: they are in the order of how
// many times their words were written in the files of 2022.
// `files` is what the caption says; the words were counted in files with these extensions
export const languages = [
  { id: 'html', name: 'HTML', files: '.html', image: 'html.png', taken: opaque },
  { id: 'js', name: 'JavaScript', files: '.js', image: 'js.png', taken: (r) => r === 0x32 },
  { id: 'cpp', name: 'C++', files: '.cpp, .cc, .h', image: 'cpp.png', taken: transparentOrWhite },
  { id: 'java', name: 'Java', files: '.java', image: 'java.jpg', taken: (r, g, b) => r !== 0xff && g !== 0xff && b !== 0xff },
  { id: 'css', name: 'CSS', files: '.css', image: 'css_fun.png', taken: opaque },
  { id: 'php', name: 'PHP', files: '.php', image: 'php.png', taken: (r, g, b, a) => a === 0 || (r === 0 && g === 0 && b === 0) },
  { id: 'py', name: 'Python', files: '.py', image: 'py.png', taken: transparent },
  { id: 'go', name: 'Go', files: '.go', image: 'Golang.png', taken: (r, g, b, a) => a === 0 || (r !== 0xff && g !== 0xff && b !== 0xff) },
  { id: 'cs', name: 'C#', files: '.cs', image: 'cs.png', taken: transparentOrWhite },
  { id: 'rb', name: 'Ruby', files: '.rb', image: 'ruby.png', taken: transparentOrWhite },
  { id: 'objc', name: 'Objective-C', files: '.m, .mm', image: 'obj_c.png', taken: opaque },
  { id: 'sql', name: 'SQL', files: '.sql', image: 'sql.png', taken: opaque },
  { id: 'scala', name: 'Scala', files: '.scala', image: 'scala.png', taken: transparent },
  { id: 'rs', name: 'Rust', files: '.rs', image: 'rust.png', taken: white },
  { id: 'pl', name: 'Perl', files: '.pl, .pm', image: 'perl.png', taken: white },
  { id: 'lua', name: 'Lua', files: '.lua', image: 'lua.png', taken: transparent },
  { id: 'swift', name: 'Swift', files: '.swift', image: 'swift.png', taken: white },
  { id: 'erl', name: 'Erlang', files: '.erl', image: 'erlang.png', taken: opaque },
  { id: 'hs', name: 'Haskell', files: '.hs', image: 'haskell.png', taken: transparent },
  { id: 'pas', name: 'Pascal', files: '.pas', image: 'pascal.png', taken: white },
  { id: 'kt', name: 'Kotlin', files: '.kt, .kts', image: 'kotlin.png', taken: transparent },
  { id: 'groovy', name: 'Groovy', files: '.groovy', image: 'groovy.png', taken: (r, g, b) => !(r === 0x33 && g === 0x33 && b === 0x33) },
  { id: 'r', name: 'R', files: '.R', image: 'r.png', taken: transparent },
  { id: 'vim', name: 'Vim script', files: '.vim', image: 'viml.png', taken: (r, g, b) => !white(r, g, b) },
  { id: 'cmake', name: 'CMake', files: '.cmake', image: 'cmake.png', taken: white },
  { id: 'jsx', name: 'React', files: '.jsx', image: 'jsx.png', taken: (r) => r === 0x00 },
  { id: 'fs', name: 'F#', files: '.fs, .fsi', image: 'fsharp.png', taken: transparent },
  { id: 'clj', name: 'Clojure', files: '.clj, .cljs', image: 'clojure.png', taken: white },
  { id: 'ex', name: 'Elixir', files: '.ex, .exs', image: 'elixir.png', taken: transparent },
  { id: 'lisp', name: 'Lisp', files: '.lisp, .lsp', image: 'lisp.png', taken: opaque },
  { id: 'elm', name: 'Elm', files: '.elm', image: 'elm.png', taken: white },
  { id: 'purs', name: 'PureScript', files: '.purs', image: 'purs.png', taken: white }
];

export function findLanguage(id) {
  return languages.find((l) => l.id === id);
}

// Plain shapes, as SVG paths in a box of `width` x `height`. One path serves both the
// little picture on its button and the mask words are laid out in.
export const plainShapes = [
  {
    id: 'heart', name: 'Heart', width: 100, height: 92,
    path: 'M50 90 C22 66 3 48 3 28 C3 13 14 3 27 3 C37 3 46 9 50 19 C54 9 63 3 73 3 C86 3 97 13 97 28 C97 48 78 66 50 90 Z'
  },
  { id: 'circle', name: 'Circle', width: 100, height: 100, path: 'M50 2 A48 48 0 1 1 49.99 2 Z' },
  { id: 'star', name: 'Star', width: 100, height: 96, path: starPath(50, 52, 50, 21) },
  // The page itself: the words fill whatever the cloud is being made into (see pageShape)
  { id: 'page', name: 'Page', width: 100, height: 100, path: 'M10 2 H90 A8 8 0 0 1 98 10 V90 A8 8 0 0 1 90 98 H10 A8 8 0 0 1 2 90 V10 A8 8 0 0 1 10 2 Z' },
  {
    id: 'tree', name: 'Tree', width: 100, height: 112,
    path: 'M50 2 L76 38 H63 L84 68 H69 L94 100 H58 V112 H42 V100 H6 L31 68 H16 L37 38 H24 Z'
  },
  {
    // Three circles and the ground between them, all drawn the same way round
    id: 'cloud', name: 'Cloud', width: 122, height: 76,
    path: 'M8 48 a24 24 0 1 1 48 0 a24 24 0 1 1 -48 0 Z M32 32 a28 28 0 1 1 56 0 a28 28 0 1 1 -56 0 Z ' +
      'M66 48 a24 24 0 1 1 48 0 a24 24 0 1 1 -48 0 Z M32 40 H90 V72 H32 Z'
  },
  { id: 'house', name: 'House', width: 100, height: 96, path: 'M50 3 L97 45 H85 V93 H15 V45 H3 Z' },
  {
    id: 'bubble', name: 'Bubble', width: 110, height: 96,
    path: 'M18 4 H92 A14 14 0 0 1 106 18 V56 A14 14 0 0 1 92 70 H50 L26 93 V70 H18 A14 14 0 0 1 4 56 V18 A14 14 0 0 1 18 4 Z'
  }
];

/** The shape that is typed is drawn in this face: the heaviest one the page has */
export const lettersFont = (size) => `900 ${size}px "Archivo Variable", "Noto Sans", sans-serif`;
export const LETTERS_AT_MOST = 8;

function starPath(cx, cy, outer, inner) {
  let path = '';
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? inner : outer;
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    path += (i ? 'L' : 'M') + (cx + radius * Math.cos(angle)).toFixed(2) + ' ' + (cy + radius * Math.sin(angle)).toFixed(2) + ' ';
  }
  return path + 'Z';
}

const loaded = new Map();

/**
 * Resolves to what the cloud needs to know about a shape: {image, taken, colorFromImage}.
 * `image` is anything a canvas can draw. Every call for the same shape gives the same object.
 */
export function loadLanguageShape(language) {
  if (!loaded.has(language.id)) {
    loaded.set(language.id, loadImage(`static/masks/${language.image}`)
      .then((image) => ({ image, taken: language.taken, colorFromImage: false })));
  }
  return loaded.get(language.id);
}

export function plainShape(id) {
  const key = 'plain:' + id;
  if (!loaded.has(key)) {
    const shape = plainShapes.find((s) => s.id === id) || plainShapes[0];
    const scale = 1500 / Math.max(shape.width, shape.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(shape.width * scale);
    canvas.height = Math.round(shape.height * scale);
    const context = canvas.getContext('2d');
    context.scale(scale, scale);
    context.fill(new Path2D(shape.path));
    // The shape is what is NOT drawn on: where the canvas stayed see-through
    loaded.set(key, { image: canvas, taken: (r, g, b, a) => a < 128, colorFromImage: false });
  }
  return loaded.get(key);
}

/** The page as the shape: a block `aspect` times as wide as it is tall, corners a little rounded */
export function pageShape(aspect) {
  const key = 'page:' + aspect.toFixed(3);
  if (!loaded.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(aspect >= 1 ? 1500 : 1500 * aspect);
    canvas.height = Math.round(aspect >= 1 ? 1500 / aspect : 1500);
    const context = canvas.getContext('2d');
    const inset = 8, corner = 36;
    context.beginPath();
    context.roundRect(inset, inset, canvas.width - 2 * inset, canvas.height - 2 * inset, corner);
    context.fill();
    loaded.set(key, { image: canvas, taken: (r, g, b, a) => a < 128, colorFromImage: false });
  }
  return loaded.get(key);
}

/**
 * What is typed, as a shape: "40", "MOM", "&", or an emoji. Resolves to null when nothing
 * of it can be drawn. An emoji is drawn in color, and then the words take its colors.
 */
export function lettersShape(text) {
  const key = 'letters:' + text;
  if (!loaded.has(key)) loaded.set(key, drawLetters(text));
  return loaded.get(key);
}

async function drawLetters(text) {
  try {
    await document.fonts.load(lettersFont(100), text);
  } catch {
    // Without the face the letters are drawn in what the device has
  }
  const size = 600;
  const probe = document.createElement('canvas');
  const measure = probe.getContext('2d');
  measure.font = lettersFont(size);
  const width = Math.ceil(measure.measureText(text).width) + size;
  // Wide enough for the text and tall enough for any glyph; what is drawn is cut out below
  probe.width = Math.min(8000, width);
  probe.height = size * 2;
  const context = probe.getContext('2d', { willReadFrequently: true });
  context.font = lettersFont(size);
  context.textBaseline = 'alphabetic';
  context.fillText(text, size / 2, size * 1.4);

  const data = context.getImageData(0, 0, probe.width, probe.height).data;
  let left = probe.width, right = -1, top = probe.height, bottom = -1, colored = 0, drawn = 0;
  for (let y = 0, j = 0; y < probe.height; y++) {
    for (let x = 0; x < probe.width; x++, j += 4) {
      if (data[j + 3] < 128) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      drawn++;
      const r = data[j], g = data[j + 1], b = data[j + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) > 40) colored++;
    }
  }
  if (right < left) return null;

  // Cut out, with a little air, at the size every shape has: 1500 on the longer side
  const w = right - left + 1, h = bottom - top + 1;
  const scale = 1460 / Math.max(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale) + 40;
  canvas.height = Math.round(h * scale) + 40;
  canvas.getContext('2d').drawImage(probe, left, top, w, h, 20, 20, canvas.width - 40, canvas.height - 40);
  return { image: canvas, taken: (r, g, b, a) => a < 128, colorFromImage: colored > drawn * 0.05 };
}

/** A visitor's picture: the words take its colors */
export function imageShape(image) {
  return { image, taken: null, colorFromImage: true };
}

export function loadImage(url) {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image);
}
