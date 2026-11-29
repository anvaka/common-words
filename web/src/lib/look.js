// How the cloud looks: its typeface, how its words run, and the looks a visitor can choose
// from. A look is a paper and a few inks; the page around the cloud and the saved picture
// take the same look.
//
// A cloud has two layers (see cloud/layout/cloud.js). The words themselves are in the
// look's inks. The ground, the copies that fill the shape around them, is in the same inks
// taken most of the way to the paper: it gives the shape, and stays behind the words.

// The typefaces: one voice each. `font(size)` is the CSS font at a size in pixels. A script
// a face cannot write is written in the fallback.
const FALLBACK = '"Noto Sans", sans-serif';
export const faces = [
  { id: 'narrow', name: 'Narrow', family: '"Archivo Narrow"', weight: 600 },
  { id: 'poster', name: 'Poster', family: 'Anton', weight: 400 },
  { id: 'serif', name: 'Serif', family: '"Playfair Display"', weight: 700 },
  { id: 'round', name: 'Round', family: 'Nunito', weight: 800 },
  { id: 'hand', name: 'Hand', family: 'Caveat', weight: 700 },
  { id: 'mono', name: 'Mono', family: '"JetBrains Mono"', weight: 700 }
].map((face) => Object.assign(face, {
  stack: `${face.family}, ${FALLBACK}`,
  font: (size) => `${face.weight} ${size}px ${face.family}, ${FALLBACK}`
}));

export function findFace(id) {
  return faces.find((face) => face.id === id);
}

/** The page writes the selected word in the cloud's own face */
export function faceOnPage(face) {
  const root = document.documentElement;
  root.style.setProperty('--cloud', face.stack);
  root.style.setProperty('--cloud-weight', face.weight);
}

// Which way the words run: mostly across, with a word standing where that lets it be
// larger; all across; or as many standing as lying.
export const runs = [
  { id: 'mixed', name: 'Mixed' },
  { id: 'across', name: 'Horizontal' },
  { id: 'both', name: 'Half vertical' }
];

export function findRuns(id) {
  return runs.find((run) => run.id === id);
}

const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
const hex = (c) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// `inks`: the colors of the words, the strongest first.
// `tones`: the inks are tones of one color, and a paler tone is only for larger words, so
//   that no small word fades. Without it every ink can be on any word.
// `text`: what the page around the cloud is written in.
// `marker`, `markerInk`: the selected word, and what is written on it.
// `accent`: the ink of the words the maker picked out. It is none of the look's own inks.
export const looks = [
  { id: 'paper', name: 'Paper', paper: '#ffffff', text: '#0f1720', tones: true,
    inks: ['#0f1720', '#44546b', '#8793a5'], marker: '#ffe24a', markerInk: '#0f1720', accent: '#d9342b' },
  { id: 'night', name: 'Night', paper: '#0e1217', text: '#edf0f4', tones: true,
    inks: ['#edf0f4', '#a9b4c3', '#6e7a8a'], marker: '#ffe24a', markerInk: '#0f1720', accent: '#ff7a59' },
  { id: 'blueprint', name: 'Blueprint', paper: '#123a7c', text: '#f1f6ff', tones: true,
    inks: ['#ffffff', '#b5cdf7', '#7fa3e6'], marker: '#ffe24a', markerInk: '#0c2452', accent: '#ffd166' },
  { id: 'syntax', name: 'Syntax', paper: '#1b1d2a', text: '#e6e8f2',
    inks: ['#e6e8f2', '#7fb4ff', '#f2a65a', '#8fd694', '#e58bb5'], marker: '#ffe24a', markerInk: '#1b1d2a', accent: '#ff5c5c' },
  { id: 'riso', name: 'Riso', paper: '#f7f1e3', text: '#1d2433',
    inks: ['#1d2433', '#e2452f', '#1f55b8'], marker: '#ffd21f', markerInk: '#1d2433', accent: '#0a8f6c' },
  { id: 'rose', name: 'Rose', paper: '#fff4f3', text: '#4a1023',
    inks: ['#a50f3c', '#d83a6c', '#4a1023', '#ee7f9c'], marker: '#ffd21f', markerInk: '#4a1023', accent: '#b47f00' },
  { id: 'gold', name: 'Gold', paper: '#101a30', text: '#f3ead2',
    inks: ['#f0c14b', '#f3ead2', '#b98f35'], marker: '#ffffff', markerInk: '#101a30', accent: '#ff8a6a' },
  { id: 'holly', name: 'Holly', paper: '#fbf7ec', text: '#17301f',
    inks: ['#0f6b3a', '#c3262c', '#17301f'], marker: '#ffd21f', markerInk: '#17301f', accent: '#a87400' }
];

export function findLook(id) {
  return looks.find((look) => look.id === id);
}

function luminance(c) {
  const linear = c.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

// A paler tone is for words of at least this many units
const TONE_FROM = [0, 10, 26, 40, 60];
// A word in the color of a picture has at least this contrast against the paper
const PICTURE_INK = 2.4;
// How strong the ground is: the contrast of its inks against the paper. Every ink is taken
// towards the paper until it has this contrast, so the ground is even, and paler than
// any word. (An ink that is paler than this already is taken a little further.)
const GROUND = 2;

/** How far apart two colors are for the eye: 1 (the same) to 21 (black on white) */
export const contrast = (a, b) => {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

function toHsl([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (l > 0.5 ? 2 - max - min : max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function fromHsl([h, s, l]) {
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const part = (t) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [part(h + 1 / 3), part(h), part(h - 1 / 3)];
}

/**
 * The color, made lighter or darker (never another hue) until it can be read on the
 * paper: until their contrast is at least `least`
 */
function readable(color, paper, least) {
  if (contrast(color, paper) >= least) return color;
  const [h, s, l] = toHsl(color);
  const end = luminance(paper) < 0.3 ? 1 : 0;
  let low = 0, high = 1;
  for (let i = 0; i < 12; i++) {
    const t = (low + high) / 2;
    if (contrast(fromHsl([h, s, l + (end - l) * t]), paper) >= least) high = t;
    else low = t;
  }
  return fromHsl([h, s, l + (end - l) * high]);
}

function groundOf(color, paper) {
  const target = Math.min(GROUND, 1 + (contrast(color, paper) - 1) * 0.6);
  let low = 0, high = 1;
  for (let i = 0; i < 12; i++) {
    const t = (low + high) / 2;
    if (contrast(mix(color, paper, t), paper) > target) low = t;
    else high = t;
  }
  return mix(color, paper, high);
}

const themes = new Map();

/** What the cloud needs of a look: colors as [r, g, b], 0 to 1 */
export function themeFor(look) {
  if (!themes.has(look.id)) {
    const paper = rgb(look.paper), marker = rgb(look.marker);
    const dark = luminance(paper) < 0.3;
    themes.set(look.id, {
      id: look.id,
      dark,
      paper,
      text: rgb(look.text),
      inks: look.inks.map((color, n) => ({
        color: rgb(color), ground: groundOf(rgb(color), paper), from: look.tones ? TONE_FROM[n] : 0
      })),
      accent: { color: rgb(look.accent), ground: groundOf(rgb(look.accent), paper) },
      marker,
      markerInk: rgb(look.markerInk),
      hover: mix(paper, marker, dark ? 0.3 : 0.4)
    });
  }
  return themes.get(look.id);
}

/** The page takes the look too: the column, the links and the caption share the cloud's paper */
export function lookOnPage(look) {
  const theme = themeFor(look);
  const { paper, text, marker } = theme;
  const root = document.documentElement;
  const set = (name, color) => root.style.setProperty(name, hex(color));
  set('--paper', paper);
  set('--ink', text);
  set('--ink-2', mix(text, paper, 0.26));
  set('--muted', mix(text, paper, theme.dark ? 0.4 : 0.36));
  set('--rule', mix(text, paper, theme.dark ? 0.84 : 0.87));
  set('--marker', marker);
  set('--marker-ink', theme.markerInk);
  set('--accent', theme.accent.color);
  set('--marker-pale', mix(paper, marker, theme.dark ? 0.3 : 0.45));
  root.style.setProperty('--shadow', theme.dark ? 'rgba(0, 0, 0, 0.5)' : 'rgba(15, 23, 32, 0.12)');
  root.style.colorScheme = theme.dark ? 'dark' : 'light';
  root.style.background = look.paper;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = look.paper;
}

/**
 * The color of every placement of a cloud: [r, g, b] each. A shape that is a visitor's
 * picture gives each word the picture's color under it. A word the maker picked out
 * (`cloud.accent`, a byte for each word) is in the accent ink, and so are its copies.
 */
export function colorsFor(cloud, theme) {
  const { placements, atlas, scale } = cloud;
  const colors = new Array(placements.length);
  for (let n = 0; n < placements.length; n++) {
    const p = placements[n];
    if (cloud.accent && cloud.accent[p.i]) {
      colors[n] = p.round ? theme.accent.ground : theme.accent.color;
      continue;
    }
    if (cloud.pixels) {
      colors[n] = pictureColor(cloud, p, atlas.words[p.i], theme);
      continue;
    }
    const size = p.size / scale;
    let allowed = 0;
    while (allowed + 1 < theme.inks.length && size >= theme.inks[allowed + 1].from) allowed++;
    // The same word gets the same ink every time: a small hash of its place in the list
    const pick = ((p.i * 2654435761 + p.round * 40503) >>> 0) % (allowed + 1);
    colors[n] = p.round ? theme.inks[pick].ground : theme.inks[pick].color;
  }
  return colors;
}

function pictureColor(cloud, p, word, theme) {
  const k = p.size / word.ref;
  const w = (p.rot ? word.h0 : word.w0) * k, h = (p.rot ? word.w0 : word.h0) * k;
  const x = Math.min(cloud.width - 1, Math.max(0, Math.round(p.x + w / 2)));
  const y = Math.min(cloud.height - 1, Math.max(0, Math.round(p.y + h / 2)));
  const j = (y * cloud.width + x) * 4;
  const color = [cloud.pixels[j] / 255, cloud.pixels[j + 1] / 255, cloud.pixels[j + 2] / 255];
  // Lighter or darker where the picture is too close to the paper to be read on it
  const ink = readable(color, theme.paper, PICTURE_INK);
  return p.round ? groundOf(ink, theme.paper) : ink;
}
