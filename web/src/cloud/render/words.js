// Draws the words of a cloud on a w-gl scene: one quad per word, all in one draw call.
//
// Text comes from two textures:
//
// - The coarse level: every word once, at one size (the atlas the layout already made).
//   It is always there, so the cloud can be drawn the moment it is laid out, and at any zoom.
// - The sharp level: the words that are on the screen, drawn again by the browser at
//   exactly the size they have on the screen, whenever the camera comes to rest. A quad of
//   the sharp level sits on whole device pixels, so each pixel of the text is one pixel of
//   the screen: what you see at rest is the browser's own text rendering.
//
// While the camera moves, the words of the last sharp level are stretched (they are still
// sharper than the coarse level when zoomed in), and the others come from the coarse level.
//
// Both textures hold coverage only. Color is per word, so themes and highlights never need
// new text.
import { Element } from 'w-gl';

// Floats per word: rect (4), the rect it starts from (4), coarse texture rect (4), color (3),
// quarter turn (1), which word of the list it is (1), when it starts to move (1)
const STATIC_STRIDE = 18;
const COLOR_OFFSET = 12;
// Seconds a word takes to get to its place when a new cloud replaces the old one, and the
// seconds over which the words that were not in the old cloud start to appear, largest first
const MOVE_TIME = 0.5;
const STAGGER_TIME = 0.45;
// Floats per word: sharp texture rect (4), size on screen in device pixels (2)
const SHARP_STRIDE = 6;
// Words smaller than this on screen (font size, device pixels) stay on the coarse level
const SHARP_MIN_FONT = 3.5;
// The camera has to stand still for this long before the sharp level is drawn
const REST_DELAY = 140;
// Milliseconds of text drawing per frame while a sharp level is being made
const SLICE = 7;
// Pixels of the coarse level drawn around each word's ink box (see setCloud)
const EDGE = 1;

const VERTEX = `#version 300 es
precision highp float;
uniform mat4 uMvp;
uniform vec2 uResolution;
// 1 while the camera is exactly where the sharp level was drawn for
uniform float uSnap;
// Size of things on screen now, relative to when the sharp level was drawn
uniform float uSharpZoom;
uniform float uSelectedWord;
uniform float uHoverWord;
// Seconds since this cloud replaced the previous one
uniform float uTime;
uniform float uMoveTime;

in vec2 aCorner;
in vec4 aRect;    // x, y, width, height: the word's ink, in the layout's units (y goes down)
in vec4 aFrom;    // the same, where the word was in the previous cloud (or a point: it grows)
in vec2 aWord;    // the word's place in the list, and the second it starts to move
in vec4 aCoarse;  // left, top, right, bottom in the coarse texture
in vec4 aStyle;   // r, g, b, and: 1 when the word is turned a quarter counterclockwise, plus 2 for a copy in the ground
in vec4 aSharp;   // left, top, right, bottom in the sharp texture
in vec2 aOnScreen; // the ink's size in device pixels when the sharp level was drawn (0: not in it)

out vec2 vCoarse;
out vec2 vSharp;
out float vUseSharp;
out vec3 vColor;
out float vSelected;

void main() {
  float t = clamp((uTime - aWord.y) / uMoveTime, 0.0, 1.0);
  t = 1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t);
  vec4 rect = mix(aFrom, aRect, t);
  vec2 at = vec2(rect.x + aCorner.x * rect.z, -(rect.y + aCorner.y * rect.w));
  gl_Position = uMvp * vec4(at, 0.0, 1.0);

  bool sharp = aOnScreen.x > 0.0;
  if (sharp && uSnap > 0.5) {
    // On whole device pixels, so that the text maps texel to pixel
    vec4 origin = uMvp * vec4(aRect.x, -aRect.y, 0.0, 1.0);
    vec2 pixel = floor((origin.xy / origin.w * 0.5 + 0.5) * uResolution + 0.5);
    pixel += vec2(aCorner.x * aOnScreen.x, -aCorner.y * aOnScreen.y);
    gl_Position = vec4(pixel / uResolution * 2.0 - 1.0, 0.0, 1.0);
  }

  // The coarse level keeps every word upright; a turned word reads it sideways
  vec2 corner = mod(aStyle.w, 2.0) > 0.5 ? vec2(1.0 - aCorner.y, aCorner.x) : aCorner;
  vCoarse = mix(aCoarse.xy, aCoarse.zw, corner);
  vSharp = mix(aSharp.xy, aSharp.zw, aCorner);
  // The sharp level has no smaller copies of itself: zoomed far out, the coarse one looks better
  vUseSharp = sharp && uSharpZoom > 0.6 ? 1.0 : 0.0;
  vColor = aStyle.rgb;
  // The selected word is on the marker; its copies in the ground get the paler one
  bool copy = aStyle.w > 1.5;
  vSelected = abs(aWord.x - uSelectedWord) < 0.5 ? (copy ? 0.5 : 1.0) : (abs(aWord.x - uHoverWord) < 0.5 ? 0.5 : 0.0);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D uCoarseTexture;
uniform sampler2D uSharpTexture;
uniform vec3 uMarker;
uniform vec3 uMarkerInk;
uniform vec3 uHover;

in vec2 vCoarse;
in vec2 vSharp;
in float vUseSharp;
in vec3 vColor;
in float vSelected;

out vec4 color;

void main() {
  float ink = vUseSharp > 0.5 ? texture(uSharpTexture, vSharp).a : texture(uCoarseTexture, vCoarse).a;
  if (vSelected > 0.75) {
    // The selected word sits on a marker
    color = vec4(mix(uMarker, uMarkerInk, ink), 1.0);
    return;
  }
  if (vSelected > 0.25) {
    // The word under the pointer, and the copies of the selected word: a paler marker, own ink
    color = vec4(mix(uHover, vColor, ink), 1.0);
    return;
  }
  if (ink <= 0.0) discard;
  color = vec4(vColor, ink);
}`;

/**
 * `scene`: a w-gl scene created with {version: 2}.
 *
 * `options.font(size)` gives the CSS font for a size in pixels, the same one the atlas was
 * drawn with; a cloud that has its own typeface says so itself, as `cloud.font`.
 *
 * Returns {setCloud, setColors, setTheme, select, hover, pick, boxOf, bounds, stats, dispose}.
 */
export function createWordsLayer(scene, options = {}) {
  const gl = scene.getGL();
  if (!gl.createVertexArray) throw new Error('This page needs WebGL 2');

  const font = options.font || ((size) => `${size}px sans-serif`);
  const theme = {
    marker: [1, 0.886, 0.29],
    markerInk: [0.06, 0.09, 0.125],
    hover: [1, 0.96, 0.72]
  };
  const maxTexture = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));

  const program = createProgram(gl, VERTEX, FRAGMENT);
  const uniforms = {};
  ['uMvp', 'uResolution', 'uSnap', 'uSharpZoom', 'uSelectedWord', 'uHoverWord', 'uTime', 'uMoveTime',
    'uCoarseTexture', 'uSharpTexture', 'uMarker', 'uMarkerInk', 'uHover']
    .forEach((name) => { uniforms[name] = gl.getUniformLocation(program, name); });

  const vao = gl.createVertexArray();
  const cornerBuffer = gl.createBuffer();
  const staticBuffer = gl.createBuffer();
  const sharpBuffer = gl.createBuffer();
  const coarseTexture = createTexture(gl, true);
  const sharpTexture = createTexture(gl, false);
  // A 1x1 sharp texture, so that sampling it is always valid
  gl.bindTexture(gl.TEXTURE_2D, sharpTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  bindAttributes();

  // The canvas where the sharp level is drawn before it goes to its texture
  const sharpCanvas = document.createElement('canvas');
  const sharpContext = sharpCanvas.getContext('2d');

  let cloud = null;
  let count = 0;
  let sharpData = new Float32Array(0);
  let selected = -1;
  let hovered = -1;
  // While the words of a new cloud move to their places: when it started, and its frame
  let moveStarted = 0;
  let moveLength = 0;
  let moveFrame = 0;
  // Device pixels per layout unit when the sharp level was drawn (0: there is none)
  let sharpScale = 0;
  // The camera the sharp level was drawn for, to know when the view is exactly there
  let sharpCamera = null;
  let restTimer = 0;
  let building = null;
  let disposed = false;

  const stats = { words: 0, sharpWords: 0, sharpMs: 0, sharpPixels: 0, sharpBuilds: 0 };

  const element = new Element();
  element.draw = draw;
  scene.appendChild(element);
  scene.on('transform', onCameraMoved);
  window.addEventListener('resize', onCameraMoved);

  return { setCloud, setColors, setTheme, select, hover, pick, boxOf, bounds, stats, dispose, sharpenNow };

  /**
   * `cloud`: {atlas, placements, colors, scale, width, height, font}: placements as layoutCloud()
   * returns them, colors[n] = [r, g, b] (0 to 1) of placement n, and the mask's size and
   * its pixels per layout unit.
   *
   * With `animate`, words that were in the previous cloud move from where they were, and
   * the others grow in their places, largest first.
   */
  function setCloud(newCloud, animate = false) {
    const before = animate ? placesOf(cloud) : null;
    cloud = newCloud;
    cancelBuild();
    const { atlas, placements, colors, scale } = cloud;
    count = placements.length;
    selected = -1;
    hovered = -1;
    stats.words = count;

    const data = new Float32Array(count * STATIC_STRIDE);
    const halfWidth = cloud.width / scale / 2, halfHeight = cloud.height / scale / 2;
    for (let n = 0; n < count; n++) {
      const p = placements[n];
      const word = atlas.words[p.i];
      const k = p.size / word.ref;
      // The quad is the word's ink plus EDGE pixels of the coarse level on every side: the
      // ink box is where letters are at least half there, and their soft edge goes past it
      const edge = EDGE * k / scale;
      const inkWidth = word.w0 * k / scale + 2 * edge, inkHeight = word.h0 * k / scale + 2 * edge;
      const o = n * STATIC_STRIDE;
      // The cloud's middle is the scene's origin
      data[o] = p.x / scale - edge - halfWidth;
      data[o + 1] = p.y / scale - edge - halfHeight;
      data[o + 2] = p.rot ? inkHeight : inkWidth;
      data[o + 3] = p.rot ? inkWidth : inkHeight;
      data[o + 8] = (word.ax - EDGE) / atlas.width;
      data[o + 9] = (word.ay - EDGE) / atlas.height;
      data[o + 10] = (word.ax + word.w0 + EDGE) / atlas.width;
      data[o + 11] = (word.ay + word.h0 + EDGE) / atlas.height;
      data[o + 12] = colors[n][0];
      data[o + 13] = colors[n][1];
      data[o + 14] = colors[n][2];
      data[o + 15] = (p.rot ? 1 : 0) + (p.round ? 2 : 0);
      data[o + 16] = p.i;

      // Where it comes from: its old place, when the old cloud had this word the same way
      // up in the same round; otherwise its own middle, from which it grows
      const was = before && before.get(word.text + '\n' + p.round);
      if (was && was[4] === data[o + 15]) {
        data[o + 4] = was[0];
        data[o + 5] = was[1];
        data[o + 6] = was[2];
        data[o + 7] = was[3];
        data[o + 17] = 0;
      } else if (animate) {
        data[o + 4] = data[o] + data[o + 2] / 2;
        data[o + 5] = data[o + 1] + data[o + 3] / 2;
        data[o + 17] = STAGGER_TIME * n / count;
      } else {
        data[o + 4] = data[o];
        data[o + 5] = data[o + 1];
        data[o + 6] = data[o + 2];
        data[o + 7] = data[o + 3];
      }
    }
    cloud.rects = data;

    gl.bindBuffer(gl.ARRAY_BUFFER, staticBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

    sharpData = new Float32Array(count * SHARP_STRIDE);
    gl.bindBuffer(gl.ARRAY_BUFFER, sharpBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, sharpData, gl.DYNAMIC_DRAW);
    sharpScale = 0;
    sharpCamera = null;

    gl.bindTexture(gl.TEXTURE_2D, coarseTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, atlas.width, atlas.height, 0, gl.ALPHA, gl.UNSIGNED_BYTE, atlas.coverage);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);

    cancelAnimationFrame(moveFrame);
    moveLength = animate ? (MOVE_TIME + STAGGER_TIME) * 1000 : 0;
    moveStarted = performance.now();
    if (moveLength) moveFrame = requestAnimationFrame(keepMoving);
    else scheduleSharp();
    scene.renderFrame();
  }

  function isMoving() {
    return moveLength > 0;
  }

  function keepMoving() {
    if (disposed) return;
    scene.renderFrame();
    if (performance.now() - moveStarted < moveLength) {
      moveFrame = requestAnimationFrame(keepMoving);
      return;
    }
    moveLength = 0;
    scheduleSharp();
  }

  /** text + round -> [x, y, width, height, turned] of every word of a cloud */
  function placesOf(aCloud) {
    const places = new Map();
    if (!aCloud || !aCloud.rects) return places;
    const { placements, atlas, rects } = aCloud;
    for (let n = 0; n < placements.length; n++) {
      const o = n * STATIC_STRIDE;
      places.set(atlas.words[placements[n].i].text + '\n' + placements[n].round,
        [rects[o], rects[o + 1], rects[o + 2], rects[o + 3], rects[o + 15]]);
    }
    return places;
  }

  /** New colors for the words that are drawn: colors[n] = [r, g, b] of placement n */
  function setColors(colors) {
    if (!cloud) return;
    cloud.colors = colors;
    const data = cloud.rects;
    for (let n = 0; n < count; n++) {
      const o = n * STATIC_STRIDE + COLOR_OFFSET;
      data[o] = colors[n][0];
      data[o + 1] = colors[n][1];
      data[o + 2] = colors[n][2];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, staticBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    scene.renderFrame();
  }

  /** {marker, markerInk, hover}: [r, g, b] each, 0 to 1 */
  function setTheme(colors) {
    Object.assign(theme, colors);
    scene.renderFrame();
  }

  /** Where the word `index` of the list is drawn first (its largest copy), or null */
  function boxOf(index) {
    if (!cloud) return null;
    const rects = cloud.rects;
    for (let n = 0; n < count; n++) {
      if (cloud.placements[n].i !== index) continue;
      const o = n * STATIC_STRIDE;
      return { left: rects[o], right: rects[o] + rects[o + 2], top: -rects[o + 1], bottom: -rects[o + 1] - rects[o + 3] };
    }
    return null;
  }

  /** The cloud's box in the scene: {left, right, top, bottom} with y up */
  function bounds() {
    if (!cloud) return null;
    const halfWidth = cloud.width / cloud.scale / 2, halfHeight = cloud.height / cloud.scale / 2;
    return { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight };
  }

  /** Marks the word `index` of the list, and more quietly its copies in the ground (-1: none) */
  function select(index) {
    if (index === selected) return;
    selected = index;
    scene.renderFrame();
  }

  /** The same with the paler marker, for the word under the pointer */
  function hover(index) {
    if (index === hovered) return;
    hovered = index;
    scene.renderFrame();
  }

  /**
   * The word under a point of the page: its place in the list, or -1. Words nest (a small one inside the letters of
   * a large one), so the smallest box under the point wins. A point that misses every word
   * takes the nearest one within `reach` CSS pixels.
   */
  function pick(clientX, clientY, reach = 12) {
    if (!cloud) return -1;
    const point = scene.getSceneCoordinate(clientX, clientY);
    if (!point) return -1;
    const x = point[0], y = -point[1];
    const reachUnits = reach * scene.getPixelRatio() / pixelsPerUnit();
    const rects = cloud.rects;
    let best = -1, bestArea = Infinity;
    let near = -1, nearDistance = reachUnits;
    for (let n = 0; n < count; n++) {
      const o = n * STATIC_STRIDE;
      const dx = Math.max(rects[o] - x, 0, x - rects[o] - rects[o + 2]);
      const dy = Math.max(rects[o + 1] - y, 0, y - rects[o + 1] - rects[o + 3]);
      if (dx === 0 && dy === 0) {
        const area = rects[o + 2] * rects[o + 3];
        if (area < bestArea) { bestArea = area; best = n; }
      } else if (best < 0) {
        const distance = Math.hypot(dx, dy);
        if (distance < nearDistance) { nearDistance = distance; near = n; }
      }
    }
    const found = best >= 0 ? best : near;
    return found < 0 ? -1 : cloud.placements[found].i;
  }

  function draw(_gl, drawContext) {
    if (!cloud || !count) return;
    const scale = pixelsPerUnit();
    const atRest = sharpCamera && !isMoving() && sameCamera(sharpCamera, drawContext);

    gl.useProgram(program);
    gl.uniformMatrix4fv(uniforms.uMvp, false, element.modelViewProjection);
    gl.uniform2f(uniforms.uResolution, drawContext.width, drawContext.height);
    gl.uniform1f(uniforms.uSnap, atRest ? 1 : 0);
    gl.uniform1f(uniforms.uSharpZoom, sharpScale ? scale / sharpScale : 0);
    gl.uniform1f(uniforms.uSelectedWord, selected);
    gl.uniform1f(uniforms.uHoverWord, hovered === selected ? -1 : hovered);
    gl.uniform1f(uniforms.uTime, isMoving() ? (performance.now() - moveStarted) / 1000 : 1e6);
    gl.uniform1f(uniforms.uMoveTime, MOVE_TIME);
    gl.uniform3fv(uniforms.uMarker, theme.marker);
    gl.uniform3fv(uniforms.uMarkerInk, theme.markerInk);
    gl.uniform3fv(uniforms.uHover, theme.hover);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, coarseTexture);
    gl.uniform1i(uniforms.uCoarseTexture, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, sharpTexture);
    gl.uniform1i(uniforms.uSharpTexture, 1);
    gl.activeTexture(gl.TEXTURE0);

    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    gl.bindVertexArray(null);
  }

  // ---- The sharp level -------------------------------------------------------------------

  function onCameraMoved() {
    cancelBuild();
    scheduleSharp();
  }

  function scheduleSharp() {
    clearTimeout(restTimer);
    restTimer = setTimeout(startBuild, REST_DELAY);
  }

  /** Draws the sharp level right away (for measurements) */
  function sharpenNow() {
    clearTimeout(restTimer);
    startBuild();
  }

  function cancelBuild() {
    if (building) cancelAnimationFrame(building.frame);
    building = null;
  }

  function startBuild() {
    if (disposed || !cloud || !count) return;
    if (isMoving()) return scheduleSharp();
    cancelBuild();
    const drawContext = scene.getDrawContext();
    const scale = pixelsPerUnit();
    const view = visibleBox();
    const { placements, rects } = cloud;

    // The words on screen that are large enough to gain from it, tallest first: that is both
    // the order that packs best into shelves and the order that matters most if room runs out
    const wanted = [];
    for (let n = 0; n < count; n++) {
      const o = n * STATIC_STRIDE;
      const x = rects[o], y = rects[o + 1], w = rects[o + 2], h = rects[o + 3];
      if (x > view.right || x + w < view.left || y > view.bottom || y + h < view.top) continue;
      const fontSize = placements[n].size / cloud.scale * scale;
      if (fontSize < SHARP_MIN_FONT) continue;
      wanted.push({ n, width: w * scale, height: h * scale });
    }
    wanted.sort((a, b) => b.height - a.height);

    // Shelves, as tall as their first word
    const atlasWidth = maxTexture, atlasMaxHeight = maxTexture;
    const jobs = [];
    let shelfX = 0, shelfY = 0, shelfHeight = 0;
    for (const item of wanted) {
      // A word larger than the texture is drawn smaller and stretched
      const fit = Math.min(1, (atlasWidth - 2) / item.width, (atlasMaxHeight - 2) / item.height);
      const cellWidth = Math.ceil(item.width * fit) + 2, cellHeight = Math.ceil(item.height * fit) + 2;
      if (shelfX + cellWidth > atlasWidth) {
        shelfX = 0;
        shelfY += shelfHeight;
        shelfHeight = 0;
      }
      if (shelfY + cellHeight > atlasMaxHeight) break;
      jobs.push({ n: item.n, x: shelfX + 1, y: shelfY + 1, fit, width: item.width, height: item.height });
      shelfX += cellWidth;
      if (cellHeight > shelfHeight) shelfHeight = cellHeight;
    }
    const atlasHeight = Math.max(1, shelfY + shelfHeight);

    sharpCanvas.width = atlasWidth;
    sharpCanvas.height = atlasHeight;
    sharpContext.textBaseline = 'alphabetic';
    sharpContext.fillStyle = '#000';

    building = {
      jobs, next: 0, scale, atlasWidth, atlasHeight,
      camera: rememberCamera(drawContext),
      started: performance.now(), drawing: 0, frame: 0
    };
    building.frame = requestAnimationFrame(continueBuild);
  }

  function continueBuild() {
    const b = building;
    if (!b) return;
    const sliceStart = performance.now();
    const { placements, atlas } = cloud;
    while (b.next < b.jobs.length && performance.now() - sliceStart < SLICE) {
      const job = b.jobs[b.next++];
      const p = placements[job.n];
      const word = atlas.words[p.i];
      const fontSize = p.size / cloud.scale * b.scale * job.fit;
      const k = fontSize / word.ref;
      sharpContext.font = (cloud.font || font)(fontSize);
      // The cell starts EDGE (scaled) pixels before the ink, as the quad does
      const inkX = job.x + EDGE * k, inkY = job.y + EDGE * k;
      if (!p.rot) {
        sharpContext.fillText(word.text, inkX - word.bx * k, inkY - word.by * k);
      } else {
        sharpContext.save();
        sharpContext.translate(inkX - word.by * k, inkY + (word.bx + word.w0) * k);
        sharpContext.rotate(-Math.PI / 2);
        sharpContext.fillText(word.text, 0, 0);
        sharpContext.restore();
      }
    }
    b.drawing += performance.now() - sliceStart;
    if (b.next < b.jobs.length) {
      b.frame = requestAnimationFrame(continueBuild);
      return;
    }
    finishBuild(b);
  }

  function finishBuild(b) {
    building = null;
    sharpData.fill(0);
    for (const job of b.jobs) {
      const o = job.n * SHARP_STRIDE;
      sharpData[o] = job.x / b.atlasWidth;
      sharpData[o + 1] = job.y / b.atlasHeight;
      sharpData[o + 2] = (job.x + job.width * job.fit) / b.atlasWidth;
      sharpData[o + 3] = (job.y + job.height * job.fit) / b.atlasHeight;
      sharpData[o + 4] = job.width;
      sharpData[o + 5] = job.height;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, sharpBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, sharpData);
    gl.bindTexture(gl.TEXTURE_2D, sharpTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sharpCanvas);

    sharpScale = b.scale;
    sharpCamera = b.camera;
    stats.sharpWords = b.jobs.length;
    stats.sharpMs = b.drawing;
    stats.sharpPixels = b.atlasWidth * b.atlasHeight;
    stats.sharpBuilds += 1;
    scene.renderFrame();
    if (options.onSharp) options.onSharp(stats);
  }

  // ---- Camera ---------------------------------------------------------------------------

  /** Device pixels per layout unit at the plane of the words */
  function pixelsPerUnit() {
    const drawContext = scene.getDrawContext();
    const distance = drawContext.view.position[2];
    return drawContext.height / (2 * distance * Math.tan(drawContext.fov / 2));
  }

  /** What the camera sees, in layout units (y goes down) */
  function visibleBox() {
    const drawContext = scene.getDrawContext();
    const [x, y, distance] = drawContext.view.position;
    const halfHeight = distance * Math.tan(drawContext.fov / 2);
    const halfWidth = halfHeight * drawContext.width / drawContext.height;
    return { left: x - halfWidth, right: x + halfWidth, top: -y - halfHeight, bottom: -y + halfHeight };
  }

  function rememberCamera(drawContext) {
    const p = drawContext.view.position;
    return { x: p[0], y: p[1], z: p[2], width: drawContext.width, height: drawContext.height };
  }

  function sameCamera(camera, drawContext) {
    const p = drawContext.view.position;
    return camera.x === p[0] && camera.y === p[1] && camera.z === p[2] &&
      camera.width === drawContext.width && camera.height === drawContext.height;
  }

  // ---- WebGL ----------------------------------------------------------------------------

  function bindAttributes() {
    gl.bindVertexArray(vao);

    gl.bindBuffer(gl.ARRAY_BUFFER, cornerBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0]), gl.STATIC_DRAW);
    attribute('aCorner', 2, 0, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, staticBuffer);
    const stride = STATIC_STRIDE * 4;
    attribute('aRect', 4, stride, 0, 1);
    attribute('aFrom', 4, stride, 16, 1);
    attribute('aCoarse', 4, stride, 32, 1);
    attribute('aStyle', 4, stride, 48, 1);
    attribute('aWord', 2, stride, 64, 1);

    gl.bindBuffer(gl.ARRAY_BUFFER, sharpBuffer);
    const sharpStride = SHARP_STRIDE * 4;
    attribute('aSharp', 4, sharpStride, 0, 1);
    attribute('aOnScreen', 2, sharpStride, 16, 1);

    gl.bindVertexArray(null);
  }

  function attribute(name, size, stride, offset, divisor) {
    const location = gl.getAttribLocation(program, name);
    if (location < 0) return;
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(location, divisor);
  }

  function dispose() {
    disposed = true;
    clearTimeout(restTimer);
    cancelAnimationFrame(moveFrame);
    cancelBuild();
    scene.off('transform', onCameraMoved);
    window.removeEventListener('resize', onCameraMoved);
    scene.removeChild(element);
    gl.deleteBuffer(cornerBuffer);
    gl.deleteBuffer(staticBuffer);
    gl.deleteBuffer(sharpBuffer);
    gl.deleteTexture(coarseTexture);
    gl.deleteTexture(sharpTexture);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
  }
}

function createTexture(gl, mipmaps) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function createProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error('Could not link the words program: ' + gl.getProgramInfoLog(program));
  }
  return program;
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error('Could not compile a words shader: ' + gl.getShaderInfoLog(shader));
  }
  return shader;
}
