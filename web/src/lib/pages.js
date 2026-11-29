// What a cloud can be made into: a thing of a real size, read from a real distance. The
// thing comes first: the cloud is laid out for it (see planPage), not pasted on it.
//
// `width`, `height`: millimetres. `pixels`: the width of the saved picture.
// `distance`: how far the eye is, in millimetres. The smallest type that can be read from
//   there follows (see floorOf), and with it how many words the thing has room for.
// `arrangements`: the ways its surface can be used. Each is a list of zones, in shares of
//   the page: {x, y, width, height, holds}, where `holds` is 'cloud', 'lines' (what is
//   written with the cloud) or 'all' (the cloud with the lines under it). A zone that
//   holds lines takes the cloud when nothing is written. The lines under a cloud are set
//   at its middle, or at each place in `linesAt` (shares of the page's width) when the
//   zone is seen from more than one side.
// `fill`: the zone the cloud takes when its shape is the page itself.
// `guides`: what belongs to the thing and not to the picture. The proof shows it; the
//   saved picture does not have it.
// `finest`: the smallest type its printing holds, in millimetres, when that is coarser than
//   what the eye could read.
// `ground`: the thing's own color, [r, g, b] from 0 to 1, when the picture does not cover
//   it edge to edge. The look's paper is then not printed: the words go straight on the
//   thing, and a look whose inks cannot be read on it brings its paper as a panel behind
//   each zone.
// `print`: the product it can be ordered as (see printShop.js): {product, image}.
// `bare`: not a page at all: the cloud alone on a clear ground, `pixels` on its longer side.
import { contrast } from './look.js';

const INCH = 25.4;
const whole = (margin, ratio = 1) => ({ x: margin, y: margin * ratio, width: 1 - 2 * margin, height: 1 - 2 * margin * ratio });
const under = (zone) => [{ id: 'under', name: 'Lines under it', zones: [Object.assign({ holds: 'all' }, zone)] }];

// A mug's wrap leaves a gap at the handle, so the strip covers about 324 of the 360 degrees.
// A side is what is seen from one place: about a third of the way round, a quarter turn
// from the handle.
const MUG_SIDES = [{ x: 0.042, y: 0.09, width: 0.36, height: 0.82 }, { x: 0.598, y: 0.09, width: 0.36, height: 0.82 }];

export const formats = [
  {
    // 3,500 pixels wide: a larger canvas than about 16.7 million pixels cannot be made on an iPhone
    id: 'poster', name: 'Poster', size: '18 × 24 in', width: 18 * INCH, height: 24 * INCH, pixels: 3500, distance: 600,
    read: 'from a step away', arrangements: under(whole(0.07, 0.75)), fill: whole(0.07, 0.75),
    // The customer can choose another size, the paper and a frame on the product's page
    print: { product: '256889621547455028', image: 'image1' }
  },
  {
    id: 'card', name: 'Card', size: '5 × 7 in', width: 5 * INCH, height: 7 * INCH, pixels: 3000, distance: 350,
    read: 'in the hand', arrangements: under(whole(0.08, 5 / 7)), fill: whole(0.08, 5 / 7)
  },
  {
    id: 'square', name: 'Square', size: '12 × 12 in', width: 12 * INCH, height: 12 * INCH, pixels: 3600, distance: 500,
    read: 'from a step away', arrangements: under(whole(0.07)), fill: whole(0.07)
  },
  {
    // The lock screen keeps its top third for the clock, and its foot for two buttons
    id: 'phone', name: 'Phone', size: 'Lock screen', width: 71.2, height: 71.2 * 2796 / 1290, pixels: 1290, distance: 380,
    read: 'in the hand', screen: true,
    arrangements: under({ x: 0.07, y: 0.35, width: 0.86, height: 0.5 }), fill: { x: 0.07, y: 0.35, width: 0.86, height: 0.5 },
    guides: 'phone'
  },
  {
    id: 'mug', name: 'Mug', size: '9 × 3.8 in wrap', width: 9 * INCH, height: 9 * INCH * 1150 / 2700, pixels: 2700, distance: 400,
    read: 'at arm\'s length',
    // Dye pressed into a glaze spreads a little, and the print stops short of the rim and the handle
    finest: 2.5, ground: [1, 1, 1],
    print: { product: '168739066664861503', image: 'map' },
    arrangements: [
      { id: 'both', name: 'Both sides', zones: MUG_SIDES.map((zone) => Object.assign({ holds: 'all' }, zone)) },
      {
        id: 'split', name: 'Cloud + caption',
        zones: [Object.assign({ holds: 'cloud' }, MUG_SIDES[0]), Object.assign({ holds: 'lines' }, MUG_SIDES[1])]
      }
    ],
    // A cloud that runs round the mug is seen from both sides: each gets the lines
    fill: { x: 0.03, y: 0.08, width: 0.94, height: 0.84, linesAt: MUG_SIDES.map((side) => side.x + side.width / 2) },
    guides: 'mug'
  },
  { id: 'cloud', name: 'Cloud only', bare: true, pixels: 4000 }
];

export function findFormat(id) {
  return formats.find((format) => format.id === id) || formats[0];
}

export function findArrangement(format, id) {
  const all = format.arrangements || [];
  return all.find((arrangement) => arrangement.id === id) || all[0] || null;
}

// Type is read when it is at least this tall for each unit of distance to the eye: about
// 5 pt at arm's length. A font size, not an x-height.
const READABLE = 0.0044;
// The ground may go smaller than what is read, but not to dust
const GROUND_FLOOR = 0.4;
// On a screen the camera comes as close as it likes, so words may be this small (in the
// shape's own pixels)
export const ON_SCREEN = { minSize: 2, fillMin: 2 };

/** The smallest type that reads on a thing, in millimetres: what the eye and the printing both allow */
export const floorOf = (format) => Math.max(format.distance * READABLE, format.finest || 0);

// Inks need at least this contrast against the thing itself to go on it without their paper
const INK_ON_GROUND = 3;

/** Width to height of the room a cloud has when its shape is the page itself */
export function fillAspect(format) {
  if (format.bare) return 1.5;
  return (format.fill.width * format.width) / (format.fill.height * format.height);
}

const NOTE_FAMILY = '"Archivo Variable", system-ui, -apple-system, "Segoe UI", sans-serif';
const noteFont = (size) => `500 ${size}px ${NOTE_FAMILY}`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

let ruler = null;

function widthOf(text, font) {
  if (!ruler) ruler = document.createElement('canvas').getContext('2d');
  ruler.font = font;
  return ruler.measureText(text).width;
}

/**
 * Where everything goes on a page, before the cloud is laid out:
 * {width, height, clouds: [{x, y, scale}], texts, minSize, fillMin, bare, format, ground, panels}.
 * `ground` is the thing's own color where the look's paper is not printed (else null), and
 * `panels` the boxes that get the paper all the same: [{x, y, width, height, corner}].
 *
 * `shape` is {width, height}: the box the cloud is laid out in. `fills` says that the shape
 * is the page itself. `lines` is {title, note}: what is written with the cloud; the title
 * is in the cloud's own typeface, `face`.
 *
 * `scale` is how many pixels of the page one of the shape's own pixels takes, and `minSize`
 * the smallest font size, in the shape's pixels, that can be read on the finished thing:
 * the cloud for this page is laid out with it. Each text is {text, x, y, size, font,
 * family, weight, color} with x its middle and y its baseline.
 */
export function planPage(format, { arrangement, shape, fills, lines, theme, face }) {
  if (format.bare) {
    const scale = format.pixels / Math.max(shape.width, shape.height);
    return {
      format, bare: true, width: Math.round(shape.width * scale), height: Math.round(shape.height * scale),
      clouds: [{ x: 0, y: 0, scale }], texts: [], minSize: ON_SCREEN.minSize, fillMin: ON_SCREEN.fillMin
    };
  }
  const perMm = format.pixels / format.width;
  const width = format.pixels, height = Math.round(format.height * perMm);
  const floor = floorOf(format) * perMm;
  const title = (lines.title || '').trim(), note = (lines.note || '').trim();
  const written = !!(title || note);
  const zones = fills ? [Object.assign({ holds: 'all' }, format.fill)] : findArrangement(format, arrangement).zones;

  const ground = format.ground || null;
  const panels = ground && contrast(theme.inks[0].color, ground) < INK_ON_GROUND ? [] : null;
  const texts = [];
  const places = [];
  let scale = Infinity;
  for (const zone of zones) {
    const box = { x: zone.x * width, y: zone.y * height, width: zone.width * width, height: zone.height * height };
    if (panels) {
      const air = 0.035 * height;
      const left = Math.max(0, box.x - air), top = Math.max(0, box.y - air);
      panels.push({
        x: left, y: top, width: Math.min(width, box.x + box.width + air) - left,
        height: Math.min(height, box.y + box.height + air) - top, corner: 0.04 * height
      });
    }
    const base = Math.min(box.width, box.height);
    if (zone.holds === 'lines' && written) {
      texts.push(...setAlone(box, title, note, floor, theme, face));
      continue;
    }
    const middles = zone.linesAt ? zone.linesAt.map((x) => x * width) : [box.x + box.width / 2];
    const below = zone.holds === 'all' && written ? setUnder(box.width / middles.length * 0.92, base, title, note, floor, theme, face) : null;
    const taken = below ? below.height + 0.045 * base : 0;
    scale = Math.min(scale, box.width / shape.width, (box.height - taken) / shape.height);
    places.push({ box, below, taken, middles });
  }

  const clouds = places.map(({ box, below, taken, middles }) => {
    const cloudWidth = shape.width * scale, cloudHeight = shape.height * scale;
    // Cloud and lines together sit a little above the middle, where the eye expects them
    const top = box.y + (box.height - cloudHeight - taken) * 0.44;
    if (below) for (const middle of middles) texts.push(...below.place(middle, top + cloudHeight + taken - below.height));
    return { x: box.x + (box.width - cloudWidth) / 2, y: top, scale };
  });
  const minSize = Math.max(ON_SCREEN.minSize, Math.ceil(floor / scale));
  return {
    format, bare: false, width, height, clouds, texts, ground, panels,
    minSize, fillMin: Math.max(ON_SCREEN.fillMin, Math.round(minSize * GROUND_FLOOR))
  };
}

/**
 * Breaks a text into at most `most` lines no wider than `width`, as large as `size` when
 * that fits and never smaller than `least` unless nothing else does. Returns {lines, size}.
 */
function setLine(text, font, size, least, width, most = 3) {
  const wide = (words, at) => widthOf(words, font(at));
  if (wide(text, size) <= width) return { lines: [text], size };
  const shrunk = size * width / wide(text, size);
  if (shrunk >= least) return { lines: [text], size: shrunk };
  // Too long for one line at a size that reads: it is broken where the words allow
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const longer = line ? line + ' ' + word : word;
    if (line && wide(longer, least) > width && lines.length < most - 1) {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }
  lines.push(line);
  const widestOf = (set) => Math.max(...set.map((l) => wide(l, least)));
  // The same number of lines, of about the same length, when that fits too: no last
  // line of one word
  const even = balanced(words, lines.length);
  const set = widestOf(even) <= width ? even : lines;
  const widest = widestOf(set);
  return { lines: set, size: widest > width ? least * width / widest : least };
}

const titleInk = (theme) => theme.inks[0].color;
const noteInk = (theme) => mix(theme.text, theme.paper, 0.25);

function stack(parts, between) {
  let height = 0;
  for (const part of parts) height += part.lines.length * part.size * part.leading;
  height += parts.length > 1 ? between : 0;
  return {
    height,
    place(middle, top) {
      const texts = [];
      let y = top;
      parts.forEach((part, n) => {
        if (n) y += between;
        for (const text of part.lines) {
          // The baseline sits four fifths down the line
          texts.push({
            text, x: middle, y: y + part.size * (part.leading - 0.2), size: part.size, font: part.font(part.size),
            family: part.family, weight: part.weight, color: part.color
          });
          y += part.size * part.leading;
        }
      });
      return texts;
    }
  };
}

// The lines under a cloud: a title in the cloud's own face and a smaller note. Their size
// belongs to the page, so that it is the same on every page of one kind; neither goes
// below what can be read.
function setUnder(width, base, title, note, floor, theme, face) {
  const noteSize = Math.max(0.023 * base, 1.2 * floor);
  const parts = [];
  if (title) {
    const set = setLine(title, face.font, 2.5 * noteSize, 1.6 * noteSize, width);
    parts.push(Object.assign(set, { leading: 1.08, font: face.font, family: face.stack, weight: face.weight, color: titleInk(theme) }));
  }
  if (note) {
    const set = setLine(note, noteFont, noteSize, Math.min(noteSize, 1.2 * floor), width);
    parts.push(Object.assign(set, { leading: 1.3, font: noteFont, family: NOTE_FAMILY, weight: 500, color: noteInk(theme) }));
  }
  return stack(parts, 0.02 * base);
}

// The lines with a zone to themselves: as large as the zone lets the title be
function setAlone(box, title, note, floor, theme, face) {
  const first = title || note, second = title ? note : '';
  const words = first.split(/\s+/);
  const width = box.width * 0.92;
  let best = null;
  for (let count = 1; count <= Math.min(3, words.length); count++) {
    const lines = balanced(words, count);
    const widest = Math.max(...lines.map((line) => widthOf(line, face.font(100))));
    // The stack of lines, and the note under it, have to fit the height too
    const size = Math.min(100 * width / widest, box.height * (second ? 0.56 : 0.8) / (count * 1.08), box.height * 0.3);
    if (!best || size > best.size * 1.04) best = { lines, size };
  }
  const parts = [Object.assign(best, {
    size: Math.max(best.size, Math.min(1.6 * floor, best.size * 2)), leading: 1.08,
    font: face.font, family: face.stack, weight: face.weight, color: titleInk(theme)
  })];
  if (second) {
    const size = Math.max(1.2 * floor, best.size * 0.3);
    const set = setLine(second, noteFont, size, 1.2 * floor, width, 4);
    parts.push(Object.assign(set, { leading: 1.3, font: noteFont, family: NOTE_FAMILY, weight: 500, color: noteInk(theme) }));
  }
  const set = stack(parts, best.size * 0.35);
  return set.place(box.x + box.width / 2, box.y + (box.height - set.height) * 0.46);
}

/** `words` in `count` lines of about the same length */
function balanced(words, count) {
  if (count === 1) return [words.join(' ')];
  const total = words.join(' ').length;
  const lines = [];
  let line = [];
  let used = 0;
  words.forEach((word, n) => {
    line.push(word);
    used += word.length + 1;
    const left = words.length - n - 1, open = count - lines.length - 1;
    // A line is closed when it has its share of the letters, or when each word that is
    // left is needed to give the lines that are left one word each
    if (open > 0 && left > 0 && (used >= total * (lines.length + 1) / count || left === open)) {
      lines.push(line.join(' '));
      line = [];
    }
  });
  if (line.length) lines.push(line.join(' '));
  return lines;
}

/**
 * Draws what belongs to the thing and not to the picture, on the proof: `k` pixels of the
 * proof to each pixel of the page. `ink` is [r, g, b], 0 to 1.
 */
export function drawGuides(context, page, k, ink) {
  const kind = page.format && page.format.guides;
  if (!kind) return;
  const width = page.width * k, height = page.height * k;
  const color = (alpha) => `rgba(${ink.map((v) => Math.round(v * 255)).join(',')},${alpha})`;
  context.save();
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  if (kind === 'phone') {
    context.fillStyle = color(0.5);
    context.font = `500 ${height * 0.021}px ${NOTE_FAMILY}`;
    context.fillText('Monday 14 June', width / 2, height * 0.125);
    context.font = `700 ${height * 0.105}px ${NOTE_FAMILY}`;
    context.fillText('9:41', width / 2, height * 0.225);
    context.fillStyle = color(0.28);
    const dot = height * 0.027;
    for (const x of [0.17, 0.83]) {
      context.beginPath();
      context.arc(width * x, height * 0.915, dot, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = color(0.5);
    context.fillRect(width * 0.32, height * 0.978, width * 0.36, Math.max(2, height * 0.006));
  } else if (kind === 'mug') {
    // The two ends of the wrap meet at the handle; the middle is the far side
    context.strokeStyle = color(0.3);
    context.fillStyle = color(0.5);
    context.lineWidth = 1;
    context.setLineDash([4, 4]);
    context.beginPath();
    context.moveTo(width / 2, height * 0.06);
    context.lineTo(width / 2, height * 0.94);
    context.stroke();
    const size = Math.max(9, height * 0.034);
    context.font = `500 ${size}px ${NOTE_FAMILY}`;
    const wide = context.measureText('handle').width + size;
    for (const [x, turn] of [[size * 0.9, -1], [width - size * 0.9, 1]]) {
      context.save();
      context.translate(x, height / 2);
      context.rotate(turn * Math.PI / 2);
      // On the mug's own color, also where a panel of the picture comes this far
      if (page.ground) {
        context.fillStyle = `rgb(${page.ground.map((v) => Math.round(v * 255)).join(',')})`;
        context.fillRect(-wide / 2, -size * 0.7, wide, size * 1.4);
        context.fillStyle = color(0.5);
      }
      context.fillText('handle', 0, size * 0.35);
      context.restore();
    }
  }
  context.restore();
}
