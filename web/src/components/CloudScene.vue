<template>
  <div class="plate" ref="plate">
    <canvas ref="canvas" class="scene" :class="{ 'stepped-back': steppedBack }"
      aria-label="Word cloud. Drag to move, scroll or pinch to zoom, tap a word to see how it is used."></canvas>
    <button type="button" class="whole" :class="{ shown: !fitted }" :tabindex="fitted ? -1 : 0"
      :aria-hidden="fitted" @click="fit(true)">Whole cloud</button>
    <!-- The page the cloud is being made into, over the live cloud -->
    <div class="proof" :class="{ bare: findFormat(store.format).bare }" v-if="store.finishing" ref="proofBox"><canvas ref="proof"></canvas></div>
    <pre v-if="debug" class="numbers">{{ numbers }}</pre>
    <button v-if="debug" type="button" class="speed" :disabled="testing" @click="speedTest">Speed test</button>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { createScene } from 'w-gl';
import { store, selectWord } from '../state/store.js';
import { createMask } from '../cloud/layout/mask.js';
import { createAtlas } from '../cloud/layout/atlas.js';
import { layoutCloud } from '../cloud/layout/cloud.js';
import { createWordsLayer } from '../cloud/render/words.js';
import { runSpeedTest } from '../cloud/speedTest.js';
import { findLook, findFace, themeFor, colorsFor } from '../lib/look.js';
import { weightsOf, accentsOf } from '../lib/edits.js';
import { drawCloud, drawPaper, drawTexts, pageToCanvas, pageToPNG, pageToSVG, saveBlob } from '../lib/exportCloud.js';
import { findFormat, planPage, drawGuides, ON_SCREEN } from '../lib/pages.js';

// How many times, at most, the words are repeated in the ground. A long list fills its
// shape in a few rounds; a list of three words needs many, and a single word needs a round
// for every copy. The layout also stops by the clock: sooner on the screen, where a
// visitor is typing, than for a page that is about to be saved.
const FILL_ROUNDS = 200;
const FILL_COPIES = 2400;
const SCREEN_MS = 300;
const PAGE_MS = 1200;
// A word the camera goes to is shown at least this tall (CSS pixels), and takes at most
// this share of the room
const READABLE = 28;
const LARGEST_SHARE = 0.6;

const plate = ref(null);
const canvas = ref(null);
const proofBox = ref(null);
const proof = ref(null);
// The camera shows the whole cloud, as fit() left it
const fitted = ref(true);
const debug = new URLSearchParams(location.search).has('fps');
const numbers = ref('');
const testing = ref(false);

const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

let scene = null;
let layer = null;
let theme = themeFor(findLook(store.look));
// What is drawn now, and the corpus and shape it was made from
let cloud = null;
let shownCorpus = null;
let shownShape = null;
// What else it was made from: {face, runs, deal, weights}. A change that leaves these as
// they are (a word in the accent ink) moves no word.
let shownMake = null;
let atlas = null;
let atlasFor = null;
const masks = new WeakMap();
let lastBuild = 0;
let timings = {};
let lastTest = null;
// The camera is being moved by this component, not by the visitor
let ownMove = false;
let flight = 0;
let press = null;
// The cloud laid out for the page that is being made, and what it was made for
let pageCloud = null;
let pageCloudFor = null;
// That cloud as it was last drawn for the proof: {canvas, cloud, theme, scale}
let proofLayer = null;

onMounted(() => {
  scene = createScene(canvas.value, {
    version: 2,
    allowRotation: false,
    allowPinchRotation: false,
    // Distances of the camera from the words: from very close to well past the whole cloud
    minZoom: 12,
    maxZoom: 9000,
    wglContextOptions: { antialias: false, alpha: false }
  });
  layer = createWordsLayer(scene, { onSharp: showNumbers });
  applyTheme();

  scene.on('transform', onCameraMoved);
  const element = canvas.value;
  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('pointerup', onPointerUp);
  element.addEventListener('pointercancel', onPointerCancel);
  element.addEventListener('pointermove', onPointerMove);
  element.addEventListener('pointerleave', onPointerLeave);
  element.addEventListener('wheel', stopFlight, { passive: true });
  window.addEventListener('resize', onResize);
  cover = covered();

  rebuild();
});

onBeforeUnmount(() => {
  cancelAnimationFrame(flight);
  window.removeEventListener('resize', onResize);
  if (layer) layer.dispose();
  if (scene) scene.dispose();
});

watch(() => [store.corpus, store.shape, store.face, store.runs, store.deal, store.edits], remake);
watch(() => store.selected, onSelected);
watch(() => store.look, () => {
  theme = themeFor(findLook(store.look));
  if (scene) applyTheme();
});
// After the page has its canvas
watch(() => [store.finishing, store.format, store.arrangement, store.lines, store.look], drawProof, { flush: 'post' });
watch(() => store.editing, () => {
  if (layer && shownCorpus === store.corpus) layer.select(marked());
});
// The sheet went to another stop: a cloud that was whole in the room is whole in the new one
let cover = 0;
watch(() => [store.sheet, store.selected < 0, store.editing, store.finishing], () => {
  const now = covered();
  if (now === cover) return;
  cover = now;
  if (fitted.value) fit(true);
}, { flush: 'post' });
watch(() => store.hovered, (index) => {
  if (layer && shownCorpus === store.corpus) layer.hover(index);
});

defineExpose({ fit, savePNG, saveSVG, pagePicture });

// ---- The cloud ------------------------------------------------------------------------

// A repository takes a while to read. The cloud that is still on screen steps back while
// it is read, until the new one is drawn or the page says that there will be none.
const steppedBack = ref(false);
const beingRead = () => !!(store.repo && store.repo.status === 'reading');
watch(beingRead, (reading) => {
  if (reading) steppedBack.value = true;
});
watch(() => store.status, (status) => {
  if (status === 'error') steppedBack.value = false;
});
// (Or the visitor has cleared the address: nothing is on its way)
watch(() => store.repo, (repo) => {
  if (!repo) steppedBack.value = false;
});

// What the maker chose changes the cloud: mostly the words are laid out again, but a word
// that only changes its ink stays where it is
function remake() {
  const corpus = store.corpus;
  const same = cloud && shownMake && corpus === shownCorpus && store.shape === shownShape &&
    store.face === shownMake.face && store.runs === shownMake.runs && store.deal === shownMake.deal;
  if (!same) return rebuild();
  const weights = weightsOf(corpus.words, store.edits);
  if (weights.some((weight, i) => weight !== shownMake.weights[i])) return rebuild();
  const accent = accentsOf(corpus.words, store.edits);
  // (`of` is shared by the cloud of the screen and the cloud of the page)
  cloud.of.accent = accent;
  cloud.accent = accent;
  if (pageCloud) pageCloud.accent = accent;
  proofLayer = null;
  layer.setColors(colorsFor(cloud, theme));
  drawProof();
}

async function rebuild() {
  const corpus = store.corpus, shape = store.shape;
  if (!scene || !corpus || !shape) return;
  const build = ++lastBuild;
  const face = findFace(store.face);
  const make = { face: face.id, runs: store.runs, deal: store.deal, weights: weightsOf(corpus.words, store.edits) };
  const accent = accentsOf(corpus.words, store.edits);
  // The typeface has to be there before words are measured, for every script the words use
  const texts = corpus.words.map((w) => w.text);
  try {
    await document.fonts.load(face.font(64), texts.join(' '));
  } catch {
    // Without it the words are drawn in the fallback face
  }
  if (build !== lastBuild) return;

  timings = {};
  let t = performance.now();
  let mask = masks.get(shape.image);
  if (!mask) {
    mask = createMask(shape.image, { taken: shape.taken });
    masks.set(shape.image, mask);
    timings.shape = performance.now() - t;
  }

  if (!atlasFor || atlasFor.corpus !== corpus || atlasFor.face !== face) {
    t = performance.now();
    atlas = createAtlas(texts, face.font, 64);
    atlasFor = { corpus, face };
    timings.text = performance.now() - t;
  }

  cloud = layout({ corpus, shape, mask, face, make, accent }, ON_SCREEN, SCREEN_MS);
  timings.layout = cloud.ms;

  const newShape = shape !== shownShape;
  // Words that were there move to their new places, the others grow in, largest first
  layer.setCloud(cloud, !calmQuery.matches);
  // (The old words can be drawn again while the new ones are read, in the look that the
  // new ones will have: they stay back)
  steppedBack.value = beingRead();
  shownCorpus = corpus;
  shownShape = shape;
  shownMake = make;
  layer.select(marked());
  if (newShape || fitted.value) fit(false);
  showNumbers();
  drawProof();
}

/**
 * The words of `of.corpus` in `of.shape`, as the maker made them (`of.make`, `of.accent`),
 * none smaller than `sizes` says: {minSize, fillMin}
 */
function layout(of, sizes, maxMs) {
  const { corpus, shape, mask, face, make } = of;
  const result = layoutCloud(mask, atlas, make.weights, {
    minSize: sizes.minSize,
    fillMin: sizes.fillMin,
    fillRounds: Math.max(FILL_ROUNDS, Math.ceil(FILL_COPIES / corpus.words.length)),
    // Apart from the seeds of the fill rounds
    seed: 42 + make.deal * 1009,
    turn: make.runs,
    maxMs
  });
  const made = {
    of,
    atlas,
    face,
    font: face.font,
    accent: of.accent,
    placements: result.placements,
    scale: mask.scale,
    width: mask.width,
    height: mask.height,
    firstPass: result.firstPass,
    ms: result.ms,
    pixels: shape.colorFromImage ? mask.colors : null
  };
  made.colors = colorsFor(made, theme);
  return made;
}

// While a visitor writes their own text the cloud is the work itself: nothing is marked
function marked() {
  return store.editing ? -1 : store.selected;
}

function onSelected(index) {
  if (!layer || shownCorpus !== store.corpus) return;
  layer.select(marked());
  if (index >= 0 && (store.selectedFrom === 'index' || store.selectedFrom === 'address')) goToWord(index);
}

function applyTheme() {
  scene.setClearColor(theme.paper[0], theme.paper[1], theme.paper[2], 1);
  layer.setTheme({ marker: theme.marker, markerInk: theme.markerInk, hover: theme.hover });
  if (cloud) layer.setColors(colorsFor(cloud, theme));
  scene.renderFrame();
}

// ---- The camera -----------------------------------------------------------------------

/** The part of the canvas that is free of the page's own things, in CSS pixels */
function room() {
  const style = getComputedStyle(plate.value);
  const inset = (name) => parseFloat(style.getPropertyValue(name)) || 0;
  const width = canvas.value.clientWidth, height = canvas.value.clientHeight;
  const top = inset('--room-top'), bottom = inset('--room-bottom') + covered(), side = inset('--room-side');
  return {
    width: Math.max(50, width - 2 * side),
    height: Math.max(50, height - top - bottom),
    // How far the room's middle is below the canvas's middle
    down: (top - bottom) / 2,
    canvasHeight: height
  };
}

// How much of the canvas is under the sheet (on a phone it runs down to the edge of the
// screen, and the sheet stands over its lower part): the plate is padded by as much
function covered() {
  return parseFloat(getComputedStyle(plate.value).paddingBottom) || 0;
}

/** Where the camera has to be to show `box` (scene units, y up) in the middle of the room */
function cameraFor(box, unitsPerPixel) {
  const r = room();
  const drawContext = scene.getDrawContext();
  return {
    x: (box.left + box.right) / 2,
    y: (box.top + box.bottom) / 2 + r.down * unitsPerPixel,
    z: unitsPerPixel * r.canvasHeight / 2 / Math.tan(drawContext.fov / 2)
  };
}

function unitsPerPixelNow() {
  const drawContext = scene.getDrawContext();
  return drawContext.view.position[2] * 2 * Math.tan(drawContext.fov / 2) / canvas.value.clientHeight;
}

function fit(animated) {
  const box = layer && layer.bounds();
  if (!box) return;
  const r = room();
  const unitsPerPixel = Math.max((box.right - box.left) / r.width, (box.top - box.bottom) / r.height);
  flyTo(cameraFor(box, unitsPerPixel), animated, () => { fitted.value = true; });
}

function goToWord(index) {
  const box = layer.boxOf(index);
  if (!box) return;
  const r = room();
  const width = box.right - box.left, height = box.top - box.bottom;
  const now = unitsPerPixelNow();
  // Zoom in until the word can be read, out until it leaves room around it
  const readable = Math.min(width, height) / READABLE;
  const whole = Math.max(width / (r.width * LARGEST_SHARE), height / (r.height * LARGEST_SHARE));
  const unitsPerPixel = Math.max(Math.min(now, readable), whole);

  if (unitsPerPixel === now) {
    // Nothing to zoom: move only when the word is not fully in the room
    const camera = scene.getDrawContext().view.position;
    const middle = cameraFor(box, now);
    const freeX = (r.width - width / now) / 2 * now, freeY = (r.height - height / now) / 2 * now;
    if (Math.abs(camera[0] - middle.x) <= freeX && Math.abs(camera[1] - middle.y) <= freeY) return;
  }
  fitted.value = false;
  flyTo(cameraFor(box, unitsPerPixel), true);
}

function flyTo(target, animated, done) {
  stopFlight();
  const view = scene.getDrawContext().view;
  const from = { x: view.position[0], y: view.position[1], z: view.position[2] };
  if (!animated || calmQuery.matches) {
    moveCamera(target.x, target.y, target.z);
    if (done) done();
    return;
  }
  const started = performance.now(), length = 520;
  const step = (now) => {
    const linear = Math.min(1, (now - started) / length);
    const t = linear < 0.5 ? 4 * linear * linear * linear : 1 - Math.pow(-2 * linear + 2, 3) / 2;
    // Distance changes by ratio, so that zooming feels even; the middle moves with what
    // is left of the zoom, so the target does not swing across the screen
    const z = from.z * Math.pow(target.z / from.z, t);
    const share = target.z === from.z ? t : (z - from.z) / (target.z - from.z);
    moveCamera(from.x + (target.x - from.x) * share, from.y + (target.y - from.y) * share, z);
    if (linear < 1) {
      flight = requestAnimationFrame(step);
      return;
    }
    flight = 0;
    if (done) done();
  };
  flight = requestAnimationFrame(step);
}

function stopFlight() {
  cancelAnimationFrame(flight);
  flight = 0;
}

function moveCamera(x, y, distance) {
  const view = scene.getDrawContext().view;
  view.position[0] = x;
  view.position[1] = y;
  view.position[2] = distance;
  view.orientation[0] = 0;
  view.orientation[1] = 0;
  view.orientation[2] = 0;
  view.orientation[3] = 1;
  view.update();
  ownMove = true;
  scene.getCameraController().setViewBox();
  ownMove = false;
}

function onCameraMoved() {
  if (!ownMove) fitted.value = false;
}

function onResize() {
  // After w-gl has given the canvas its new size
  requestAnimationFrame(() => {
    if (fitted.value) fit(false);
    drawProof();
  });
}

// ---- Pointer --------------------------------------------------------------------------

// A press that barely moved is a tap; anything else is the camera's. A tap on a word
// selects it; a tap on the selected word, or on the paper, selects none.
function onPointerDown(e) {
  stopFlight();
  press = { x: e.clientX, y: e.clientY, id: e.pointerId };
}

function onPointerUp(e) {
  if (!press || press.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  press = null;
  if (moved >= 10 || !cloud) return;
  const index = layer.pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 4 : 16);
  selectWord(index === store.selected ? -1 : index, 'cloud');
}

function onPointerCancel() {
  press = null;
}

function onPointerMove(e) {
  if (e.pointerType !== 'mouse' || e.buttons || !cloud) return;
  const index = layer.pick(e.clientX, e.clientY, 4);
  store.hovered = index;
  canvas.value.style.cursor = index >= 0 ? 'pointer' : 'grab';
}

function onPointerLeave() {
  store.hovered = -1;
}

// ---- The page to save or send ----------------------------------------------------------

// The thing the cloud is being made into comes first: it says where the cloud goes and how
// small a word may be on it, and the cloud is laid out again for that.
function page() {
  const format = findFormat(store.format);
  const plan = planPage(format, {
    arrangement: store.arrangement,
    shape: cloud,
    fills: store.source === 'own' && store.own.shape === 'page' && !store.own.image,
    lines: store.lines,
    theme,
    face: cloud.face
  });
  const key = plan.minSize + '/' + plan.fillMin;
  if (!pageCloud || pageCloudFor.cloud !== cloud || pageCloudFor.key !== key) {
    // The screen's own cloud serves when the page asks for nothing else
    const same = plan.minSize === ON_SCREEN.minSize && plan.fillMin === ON_SCREEN.fillMin;
    pageCloud = same ? cloud : layout(cloud.of, plan, PAGE_MS);
    pageCloudFor = { cloud, key };
  }
  // A word the maker left out is not one of the words of the picture
  store.page = { words: pageCloud.firstPass, of: cloud.of.make.weights.filter((weight) => weight > 0).length };
  return plan;
}

/** Draws the page as it will be saved, as large as the stage lets it be */
function drawProof() {
  const box = proofBox.value, target = proof.value;
  if (!store.finishing || !box || !target || !cloud || shownCorpus !== store.corpus) return;
  const made = page();
  const style = getComputedStyle(box);
  const pad = (side) => parseFloat(style['padding' + side]) || 0;
  const k = Math.min(
    (box.clientWidth - pad('Left') - pad('Right')) / made.width,
    (box.clientHeight - pad('Top') - pad('Bottom')) / made.height
  );
  const width = Math.max(1, Math.round(made.width * k)), height = Math.max(1, Math.round(made.height * k));
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  target.style.width = width + 'px';
  target.style.height = height + 'px';
  target.width = Math.round(width * ratio);
  target.height = Math.round(height * ratio);

  // Thousands of words are drawn once, and again only when the cloud, its look or its size
  // on the page changes: typing a line under it moves nothing
  const pixels = target.width / made.width;
  const scale = made.clouds[0].scale * pixels;
  if (!proofLayer || proofLayer.cloud !== pageCloud || proofLayer.theme !== theme || Math.abs(proofLayer.scale - scale) > 1e-6) {
    const layer = document.createElement('canvas');
    layer.width = Math.ceil(pageCloud.width * scale);
    layer.height = Math.ceil(pageCloud.height * scale);
    drawCloud(layer.getContext('2d'), pageCloud, theme, 0, 0, scale);
    proofLayer = { canvas: layer, cloud: pageCloud, theme, scale };
  }
  const context = target.getContext('2d');
  drawPaper(context, made, theme, pixels);
  for (const at of made.clouds) context.drawImage(proofLayer.canvas, Math.round(at.x * pixels), Math.round(at.y * pixels));
  drawTexts(context, made, pixels);
  // The marks of the thing are read on the thing's own color
  const light = made.ground && made.ground[0] + made.ground[1] + made.ground[2] > 1.5;
  drawGuides(context, made, pixels, made.ground ? (light ? [0.2, 0.2, 0.2] : [0.9, 0.9, 0.9]) : theme.text);
}

function fileName(extension) {
  const said = store.lines.title.trim() || (store.corpus ? store.corpus.title : 'words');
  const name = said.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'words';
  return `${name}-${store.format}.${extension}`;
}

async function savePNG() {
  if (!cloud) return;
  const made = page();
  saveBlob(await pageToPNG(pageCloud, theme, made), fileName('png'));
}

/** The page as it would be saved, as a canvas of its full size; null when there is no cloud yet */
function pagePicture() {
  if (!cloud) return null;
  const made = page();
  return pageToCanvas(pageCloud, theme, made);
}

function saveSVG() {
  if (!cloud) return;
  const made = page();
  saveBlob(new Blob([pageToSVG(pageCloud, theme, made)], { type: 'image/svg+xml' }), fileName('svg'));
}

// ---- Numbers, with ?fps in the address ------------------------------------------------

function showNumbers() {
  if (!cloud) return;
  const ms = (v) => (v === undefined ? '-' : v.toFixed(0) + ' ms');
  const s = layer.stats;
  window.cloudStats = {
    words: cloud.placements.length, firstPass: cloud.firstPass, timings,
    sharp: Object.assign({}, s), test: lastTest
  };
  if (!debug) return;
  let text = `${cloud.placements.length.toLocaleString('en-US')} words drawn (${cloud.firstPass} once)` +
    ` · layout ${ms(timings.layout)} · text ${ms(timings.text)} · shape ${ms(timings.shape)}` +
    `\nsharp level: ${s.sharpWords.toLocaleString('en-US')} words in ${ms(s.sharpMs)}`;
  if (lastTest) {
    text += ` · ${lastTest.fps.toFixed(0)} fps, slowest frame ${lastTest.worst.toFixed(0)} ms, ` +
      `${lastTest.slow} of ${lastTest.frames} frames late`;
  }
  numbers.value = text;
}

async function speedTest() {
  testing.value = true;
  fit(false);
  lastTest = await runSpeedTest(scene, moveCamera, layer.bounds());
  window.lastTest = lastTest;
  fit(false);
  testing.value = false;
  showNumbers();
}
</script>
