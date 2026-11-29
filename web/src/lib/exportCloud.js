// Draws a page (see pages.js) with its cloud: as a preview, as a large PNG and as an SVG.
// The page says where the cloud goes, once or more, and what is written with it. No word
// is marked on a page. A cloud is drawn in its own typeface: `cloud.face` (see look.js).
import { colorsFor } from './look.js';

const css = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`;

// Where the text origin of each placement goes: [x, y] in the mask's pixels
function origins(cloud) {
  return cloud.placements.map((p) => {
    const word = cloud.atlas.words[p.i];
    const k = p.size / word.ref;
    if (!p.rot) return [p.x - word.bx * k, p.y - word.by * k];
    return [p.x - word.by * k, p.y + (word.bx + word.w0) * k];
  });
}

/** Draws the words of the cloud, `scale` pixels to each of its own, with its corner at x, y */
export function drawCloud(context, cloud, theme, x, y, scale) {
  const colors = colorsFor(cloud, theme);
  const at = origins(cloud);
  context.textBaseline = 'alphabetic';
  context.textAlign = 'left';
  cloud.placements.forEach((p, n) => {
    context.font = cloud.face.font(p.size * scale);
    context.fillStyle = css(colors[n]);
    const px = x + at[n][0] * scale, py = y + at[n][1] * scale;
    if (!p.rot) {
      context.fillText(cloud.atlas.words[p.i].text, px, py);
      return;
    }
    context.save();
    context.translate(px, py);
    context.rotate(-Math.PI / 2);
    context.fillText(cloud.atlas.words[p.i].text, 0, 0);
    context.restore();
  });
}

/** Draws what is written under the cloud, `k` pixels to each pixel of the page */
export function drawTexts(context, page, k) {
  context.textBaseline = 'alphabetic';
  context.textAlign = 'center';
  for (const text of page.texts) {
    context.font = text.font.replace(/[\d.]+px/, text.size * k + 'px');
    context.fillStyle = css(text.color);
    context.fillText(text.text, text.x * k, text.y * k);
  }
  context.textAlign = 'left';
}

/**
 * Draws what is behind the words, `k` pixels to each pixel of the page: the look's paper,
 * or the thing's own color with the paper only where the page asks for it. A bare page
 * has neither.
 */
export function drawPaper(context, page, theme, k) {
  if (page.bare) return;
  context.fillStyle = css(page.ground || theme.paper);
  context.fillRect(0, 0, page.width * k, page.height * k);
  if (!page.ground || !page.panels) return;
  context.fillStyle = css(theme.paper);
  for (const panel of page.panels) {
    context.beginPath();
    context.roundRect(panel.x * k, panel.y * k, panel.width * k, panel.height * k, panel.corner * k);
    context.fill();
  }
}

/** The page as a canvas of its full size. A bare page has no paper: its ground is clear. */
export function pageToCanvas(cloud, theme, page) {
  const canvas = document.createElement('canvas');
  canvas.width = page.width;
  canvas.height = page.height;
  const context = canvas.getContext('2d');
  drawPaper(context, page, theme, 1);
  for (const at of page.clouds) drawCloud(context, cloud, theme, at.x, at.y, at.scale);
  drawTexts(context, page, 1);
  return canvas;
}

/**
 * The page as a PNG file that knows its real size: a printer, or a program that places
 * it, reads how many pixels go to the metre. Resolves to a Blob.
 */
export function pageToPNG(cloud, theme, page) {
  return new Promise((resolve, reject) => {
    pageToCanvas(cloud, theme, page).toBlob(async (blob) => {
      if (!blob) return reject(new Error('The picture is too large for this device'));
      const format = page.format;
      if (page.bare || format.screen) return resolve(blob);
      resolve(withDensity(new Uint8Array(await blob.arrayBuffer()), page.width / (format.width / 1000)));
    }, 'image/png');
  });
}

let crcTable = null;

function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// A PNG says its density in a pHYs chunk, which goes right after the header chunk: 8 bytes
// of signature, then IHDR (4 length + 4 name + 13 data + 4 check)
function withDensity(png, pixelsPerMetre) {
  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);
  view.setUint32(8, Math.round(pixelsPerMetre));
  view.setUint32(12, Math.round(pixelsPerMetre));
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  return new Blob([png.subarray(0, 33), chunk, png.subarray(33)], { type: 'image/png' });
}

/**
 * The page as an SVG, at its real size. Its text stays text: sharp at any size, and it
 * needs the typeface.
 */
export function pageToSVG(cloud, theme, page) {
  const colors = colorsFor(cloud, theme);
  const at = origins(cloud);
  const n2 = (v) => +v.toFixed(2);
  const words = cloud.placements.map((p, n) => {
    const x = n2(at[n][0]), y = n2(at[n][1]);
    const place = p.rot ? `transform="translate(${x} ${y}) rotate(-90)"` : `x="${x}" y="${y}"`;
    return `<text ${place} font-size="${p.size}" fill="${css(colors[n])}">${escapeText(cloud.atlas.words[p.i].text)}</text>`;
  });
  const quoted = (family) => family.replace(/"/g, "'");
  const written = page.texts.map((t) => `<text x="${n2(t.x)}" y="${n2(t.y)}" text-anchor="middle" ` +
    `font-family="${quoted(t.family)}" font-weight="${t.weight}" font-size="${n2(t.size)}" fill="${css(t.color)}">` +
    `${escapeText(t.text)}</text>`);
  const uses = page.clouds.map((c) =>
    `<use href="#cloud" transform="translate(${n2(c.x)} ${n2(c.y)}) scale(${+c.scale.toFixed(5)})"/>`);
  const format = page.format;
  const size = page.bare || format.screen ? '' :
    ` width="${n2(format.width)}mm" height="${n2(format.height)}mm"`;
  return `<svg xmlns="http://www.w3.org/2000/svg"${size} viewBox="0 0 ${page.width} ${page.height}">\n` +
    (page.bare ? '' : `<rect width="100%" height="100%" fill="${css(page.ground || theme.paper)}"/>\n`) +
    (page.ground && page.panels ? page.panels.map((p) => `<rect x="${n2(p.x)}" y="${n2(p.y)}" width="${n2(p.width)}" ` +
      `height="${n2(p.height)}" rx="${n2(p.corner)}" fill="${css(theme.paper)}"/>\n`).join('') : '') +
    `<defs><g id="cloud" font-family="${quoted(cloud.face.stack)}" font-weight="${cloud.face.weight}">\n${words.join('\n')}\n</g></defs>\n` +
    `${uses.join('\n')}\n${written.join('\n')}\n</svg>\n`;
}

function escapeText(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function saveBlob(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
