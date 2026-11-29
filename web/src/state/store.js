// Everything the page shows, and the only places where it changes.
import { reactive, markRaw } from 'vue';
import {
  languages, findLanguage, loadLanguageShape, plainShape, plainShapes, pageShape, lettersShape, imageShape, loadImage,
  LETTERS_AT_MOST
} from '../lib/shapes.js';
import { languageCorpus, textCorpus, looksLikeCode } from '../lib/corpus.js';
import { readAddress, writeAddress, onAddressChange } from '../lib/urlState.js';
import {
  findLook, lookOnPage, faces, findFace, faceOnPage, runs, findRuns
} from '../lib/look.js';
import { readEdits, withEdit, editsToText, editsFromText } from '../lib/edits.js';
import { examples, findExample } from '../lib/examples.js';
import { findFormat, findArrangement, fillAspect } from '../lib/pages.js';
import { pack, unpack, LINK_AT_MOST } from '../lib/shareLink.js';

export const years = ['2022', '2016'];
const OWN = 'own';
const SAVED_TEXT = 'common-words.text';
const SAVED_ASIDE = 'common-words.aside';
const SAVED_KEPT = 'common-words.kept';
// How many texts of the visitor's own are kept beside the one on screen
const KEEP_TEXTS = 8;
const SAVED_CHOICES = 'common-words.choices';
const SAVED_LOOK = 'common-words.look';
const SAVED_STYLE = 'common-words.style';
const SAVED_EDITS = 'common-words.edits';
// A text larger than this is still drawn, but not kept for the next visit
const KEEP_AT_MOST = 1000000;

export const store = reactive({
  // A language id, or 'own' for the visitor's text
  source: 'js',
  year: years[0],
  // 'loading' | 'ready' | 'error'. The last cloud stays on screen while the next one loads.
  status: 'loading',
  error: '',
  // The words on screen (see lib/corpus.js) and the shape they fill (see lib/shapes.js)
  corpus: null,
  shape: null,
  // The selected word's place in the corpus, or -1 for none: a cloud opens with none.
  // `selectedFrom` says where the choice was made: the camera goes to the word unless it
  // was chosen in the cloud itself.
  selected: -1,
  selectedFrom: 'start',
  hovered: -1,
  // How the cloud is drawn (see lib/look.js): the paper and the inks, the typeface, which
  // way the words run, and which deal of the words this is (0 is the first; another number
  // lays the same words out another way). A visitor's own cloud has its own; the languages
  // share what the visitor chose for them.
  look: 'paper',
  face: faces[0].id,
  runs: runs[0].id,
  deal: 0,
  // What the maker changed about single words of the cloud on screen (see lib/edits.js)
  edits: [],
  // The editor of the visitor's own text is open
  editing: false,
  // The cloud is being made into a thing to save or send: what it is made into and how its
  // surface is used (see lib/pages.js), and what is written with the cloud
  finishing: false,
  format: 'poster',
  arrangement: '',
  lines: { title: '', note: '' },
  // What the page on screen has room for: {words, of}, how many of the words can be read
  // on the finished thing. The scene writes it when it lays the page out.
  page: null,
  // On a phone: the sheet is pulled up over the cloud
  sheetOpen: false,
  own: {
    text: '',
    // The id of a plain shape ('page': the page itself), or 'letters' for what is typed in `letters`
    shape: 'heart',
    letters: '',
    // null: decide from the text (prose loses its common words, code keeps them)
    skipCommon: null,
    image: null,
    imageName: '',
    // What the visitor wrote under their cloud
    title: '',
    note: '',
    // How it is drawn; null follows what the visitor has chosen for the page
    look: null,
    face: null,
    runs: null,
    deal: null,
    // What was changed about single words of it
    edits: [],
    // The visitor's other texts, each with its shape, look and lines, newest first. A text
    // goes here whenever something else takes its place, so that nothing made is lost.
    kept: []
  }
});

// Each load gets the next number; a load that is no longer the last one changes nothing
let lastLoad = 0;
const wordLists = new Map();
// How a cloud is drawn, beside its words and its shape: what can be read of each choice,
// and what it is until someone chooses. The look of every cloud is then the same one, a
// look with colors in it: Riso by day, Syntax in the dark.
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const STYLE = {
  look: { read: (value) => (findLook(value) ? value : null), unset: () => (darkQuery.matches ? 'syntax' : 'riso') },
  face: { read: (value) => (findFace(value) ? value : null), unset: () => faces[0].id },
  runs: { read: (value) => (findRuns(value) ? value : null), unset: () => runs[0].id },
  deal: { read: readDeal, unset: () => 0 }
};
const DEALS = 9999;

function readDeal(value) {
  if (value === null || value === undefined || value === '') return null;
  const deal = Number(value);
  return Number.isInteger(deal) && deal >= 0 && deal <= DEALS ? deal : null;
}

/** The choices that can be read in `data`; null for each that cannot */
function readStyle(data) {
  const style = {};
  for (const key in STYLE) style[key] = STYLE[key].read(data ? data[key] : null);
  return style;
}

// What the visitor chose for the languages, kept for the next visit, and what a link asked
// for, which lasts for this visit
let chosen = readStyle(null);
let linked = readStyle(null);
// The same for the words a visitor changed: of each language, and of the one a link is about
const languageEdits = new Map();
let linkedEdits = null;
// Which words the lines under the cloud were last written for
let linesFor = '';

export function start() {
  restoreOwn();
  const address = readAddress();
  startStyle(address);
  onAddressChange(async () => {
    const now = readAddress();
    if (now.card && receive(await unpack(now.card), now.look)) return;
    showPanel(now.panel, validSource(now.lang));
    const source = validSource(now.lang), year = validYear(now.year);
    const style = readStyle(now);
    for (const key in STYLE) {
      if (style[key] === null || style[key] === store[key]) continue;
      if (source === OWN) store.own[key] = style[key];
      else linked[key] = style[key];
    }
    showStyle(source);
    if (source !== OWN && now.edits) {
      linkedEdits = { lang: source, edits: editsFromText(now.edits) };
      if (source === store.source) store.edits = editsOf(source);
    }
    if (source !== store.source || (source !== OWN && year !== store.year)) open(source, year, now.word);
    else if (!now.word) selectWord(-1, 'address');
    else selectWordByText(now.word, 'address');
  });
  // A cloud that someone sent comes first; a link that cannot be read opens the usual page
  if (address.card) {
    unpack(address.card).then((data) => receive(data, address.look) || open(address.lang, address.year, address.word));
    return;
  }
  // The column opens doing what it was doing: a reload changes nothing
  showPanel(address.panel, validSource(address.lang));
  open(address.lang, address.year, address.word);
}

// The editor belongs to the visitor's own text; a page to save can be made of any cloud
function showPanel(panel, source) {
  store.editing = panel === 'edit' && source === OWN;
  store.finishing = panel === 'save';
  if (store.editing) store.sheetOpen = true;
}

function validSource(id) {
  if (id === OWN) return store.own.text.trim() ? OWN : languages[0].id;
  return findLanguage(id) ? id : languages[0].id;
}

function validYear(year) {
  return years.includes(String(year)) ? String(year) : years[0];
}

function open(source, year, word) {
  source = validSource(source);
  if (source === OWN) return showOwn(word);
  return showLanguage(source, validYear(year), word);
}

// What the address says about the page as it is now
function address(word, step = false) {
  const own = store.source === OWN;
  const style = styleOf(store.source);
  writeAddress(Object.assign(style, {
    lang: store.source,
    year: own ? null : store.year,
    word,
    // The first deal is the one a cloud opens with: it is not written
    deal: style.deal || null,
    // A visitor's own cloud keeps its changes with its text
    edits: own ? null : editsToText(editsOf(store.source)),
    panel: store.editing ? 'edit' : store.finishing ? 'save' : null
  }), step);
}

// What was chosen for `source`, null for each thing nobody chose
function styleOf(source) {
  const style = {};
  for (const key in STYLE) style[key] = source === OWN ? store.own[key] : linked[key] ?? chosen[key];
  return style;
}

function addressNow() {
  const corpus = store.corpus;
  address(corpus && store.selected >= 0 ? corpus.words[store.selected].text : null);
}

/**
 * The word to keep selected when the words change: the one a visitor chose, when the new
 * words have it too. null keeps no word selected.
 */
function wordToKeep() {
  return store.corpus && store.selected >= 0 ? store.corpus.words[store.selected].text : null;
}

export async function showLanguage(id, year = store.year, word = wordToKeep(), step = false) {
  const load = ++lastLoad;
  const language = findLanguage(id);
  store.source = id;
  store.year = year;
  store.editing = false;
  showStyle(id);
  store.status = 'loading';
  store.error = '';
  address(word, step);
  try {
    const [shape, list] = await Promise.all([loadLanguageShape(language), loadWordList(id, year)]);
    if (load !== lastLoad) return;
    show(languageCorpus(language, year, list), shape, word);
  } catch (error) {
    if (load !== lastLoad) return;
    store.status = 'error';
    store.error = `The words of ${language.name} did not load.`;
    console.error(error);
  }
}

export function retry() {
  if (store.source === OWN) showOwn();
  else showLanguage(store.source, store.year);
}

function loadWordList(id, year) {
  const key = `${year}/${id}`;
  if (!wordLists.has(key)) {
    const request = fetch(`static/data/${key}/context.json`).then((response) => {
      if (!response.ok) throw new Error(`${response.status} for ${key}`);
      return response.json();
    });
    // A failed download is tried again the next time
    request.catch(() => wordLists.delete(key));
    wordLists.set(key, request);
  }
  return wordLists.get(key);
}

function show(corpus, shape, word) {
  const index = word ? corpus.words.findIndex((w) => w.text === word) : -1;
  store.edits = editsOf(store.source);
  store.corpus = markRaw(corpus);
  store.shape = markRaw(shape);
  store.status = 'ready';
  store.hovered = -1;
  store.selected = index;
  store.selectedFrom = index >= 0 ? 'kept' : 'start';
  // Under a language's cloud: its name and what was counted. Under a visitor's: their words.
  const key = store.source === OWN ? OWN : `${store.source}/${store.year}`;
  if (key === OWN) store.lines = { title: store.own.title, note: store.own.note };
  else if (key !== linesFor) store.lines = { title: corpus.title, note: corpus.caption };
  linesFor = key;
  addressNow();
}

// ---- The selected word -------------------------------------------------------------------

/** `index` -1 selects no word */
export function selectWord(index, from) {
  const corpus = store.corpus;
  if (!corpus || index < -1 || index >= corpus.words.length) return;
  store.selected = index;
  store.selectedFrom = from;
  addressNow();
}

function selectWordByText(text, from) {
  const index = store.corpus ? store.corpus.words.findIndex((w) => w.text === text) : -1;
  if (index >= 0 && index !== store.selected) selectWord(index, from);
}

// ---- How the cloud is drawn ---------------------------------------------------------------

function startStyle(fromAddress) {
  try {
    // An earlier version kept the look alone
    chosen = readStyle(Object.assign({ look: localStorage.getItem(SAVED_LOOK) }, JSON.parse(localStorage.getItem(SAVED_STYLE) || '{}')));
    const saved = JSON.parse(localStorage.getItem(SAVED_EDITS) || '{}');
    for (const language of languages) {
      const edits = readEdits(saved[language.id]);
      if (edits.length) languageEdits.set(language.id, edits);
    }
  } catch {
    // No storage: what is chosen lives for this visit only
  }
  // A link can say how its cloud is drawn; that is not kept as this visitor's own choice.
  // What it says about a visitor's own cloud, or one that was sent, belongs to that cloud.
  const lang = validSource(fromAddress.lang);
  linked = readStyle(fromAddress.card || lang === OWN ? null : fromAddress);
  if (fromAddress.edits && lang !== OWN) linkedEdits = { lang, edits: editsFromText(fromAddress.edits) };
  showStyle(store.source);
  darkQuery.addEventListener('change', () => showStyle(store.source));
}

/** The page takes the style of what it shows: a visitor's own cloud, or the languages */
function showStyle(source) {
  for (const key in STYLE) {
    const own = source === OWN ? store.own[key] : null;
    store[key] = own ?? linked[key] ?? chosen[key] ?? STYLE[key].unset(source);
  }
  lookOnPage(findLook(store.look));
  faceOnPage(findFace(store.face));
}

/**
 * One choice of how the cloud is drawn: `key` is 'look', 'face', 'runs' or 'deal'. Made on
 * a visitor's own cloud it belongs to that cloud; anywhere else, to the visitor.
 */
export function setStyle(key, value) {
  const valid = STYLE[key] ? STYLE[key].read(value) : null;
  if (valid === null) return;
  if (store.source === OWN) {
    store.own[key] = valid;
    saveOwn();
  } else {
    chosen[key] = valid;
    linked[key] = null;
    saveChosen();
  }
  showStyle(store.source);
  if (store.corpus) addressNow();
}

function saveChosen() {
  try {
    localStorage.setItem(SAVED_STYLE, JSON.stringify(chosen));
    localStorage.removeItem(SAVED_LOOK);
  } catch {
    // Full or forbidden: nothing to do about it
  }
}

/** The same words laid out another way; `by` -1 goes back to the one before */
export function dealAgain(by = 1) {
  setStyle('deal', Math.max(0, Math.min(DEALS, store.deal + by)));
}

// ---- Single words, as the maker wants them -------------------------------------------------

function editsOf(source) {
  if (source === OWN) return store.own.edits;
  if (linkedEdits && linkedEdits.lang === source) return linkedEdits.edits;
  return languageEdits.get(source) || [];
}

/** Changes the word at `index` of the cloud on screen: see withEdit() in lib/edits.js */
export function editWord(index, change) {
  const word = store.corpus && store.corpus.words[index];
  if (word) setEdits(withEdit(store.edits, word.text, change));
}

/** Every word as it was counted again */
export function resetEdits() {
  setEdits([]);
}

function setEdits(edits) {
  if (store.source === OWN) {
    store.own.edits = edits;
    saveOwn();
  } else {
    // Changing what a link showed makes it the visitor's own
    linkedEdits = null;
    if (edits.length) languageEdits.set(store.source, edits);
    else languageEdits.delete(store.source);
    try {
      localStorage.setItem(SAVED_EDITS, JSON.stringify(Object.fromEntries(languageEdits)));
    } catch {
      // Full or forbidden: nothing to do about it
    }
  }
  store.edits = edits;
  if (store.corpus) addressNow();
}

// ---- The visitor's own text ---------------------------------------------------------------

export function editOwn() {
  store.finishing = false;
  store.editing = true;
  store.sheetOpen = true;
  // Nothing written yet: an example shows what this is, and is there to be written over
  if (!store.own.text.trim()) return useExample(examples[0].id);
  return showOwn();
}

export function doneEditing() {
  store.editing = false;
  store.sheetOpen = false;
  if (store.corpus) addressNow();
}

export function setOwnText(text) {
  store.own.text = text;
  saveOwn();
  if (text.trim()) showOwn();
}

export function setOwnShape(id) {
  store.own.shape = id;
  store.own.image = null;
  store.own.imageName = '';
  saveOwn();
  if (store.own.text.trim()) showOwn();
}

/** Letters, a number or an emoji as the shape */
export function setOwnLetters(letters) {
  store.own.letters = [...letters].slice(0, LETTERS_AT_MOST).join('');
  if (store.own.letters.trim()) return setOwnShape('letters');
  // Nothing typed: back to the first plain shape
  if (store.own.shape === 'letters') return setOwnShape('heart');
  saveOwn();
}

export function setSkipCommon(skip) {
  store.own.skipCommon = skip;
  saveOwn();
  if (store.own.text.trim()) showOwn();
}

export function skipsCommon() {
  return store.own.skipCommon === null ? !looksLikeCode(store.own.text) : store.own.skipCommon;
}

/** A picture file becomes the shape. Rejects when the file is not a picture. */
export async function setOwnImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    store.own.image = markRaw(imageShape(image));
    store.own.imageName = file.name;
    if (store.own.text.trim()) showOwn();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The example whose text is in the editor now, if any */
export function exampleInUse() {
  return examples.find((example) => example.text === store.own.text) || null;
}

/** An example's text, shape and look take the place of the visitor's, which are kept */
export function useExample(id) {
  const example = findExample(id);
  if (!example) return;
  keepOwn();
  return replaceOwn({
    text: example.text, shape: example.shape, letters: example.letters || '', look: example.look,
    face: example.face || null
  });
}

/** One of the visitor's kept texts comes back; the one on screen is kept in its place */
export function useKept(index) {
  const piece = store.own.kept[index];
  if (!piece) return;
  store.own.kept.splice(index, 1);
  keepOwn();
  return replaceOwn(piece);
}

// What makes a visitor's cloud, apart from a picture: this is what is kept, and what a
// link carries
function ownPiece() {
  const own = store.own;
  return {
    text: own.text, shape: own.shape, letters: own.letters, skipCommon: own.skipCommon,
    look: own.look, face: own.face, runs: own.runs, deal: own.deal, edits: own.edits,
    title: own.title, note: own.note
  };
}

function readPiece(data) {
  if (!data || typeof data.text !== 'string' || !data.text.trim()) return null;
  return {
    text: data.text.slice(0, KEEP_AT_MOST),
    shape: validShape(data.shape),
    letters: [...String(data.letters || '')].slice(0, LETTERS_AT_MOST).join(''),
    skipCommon: typeof data.skipCommon === 'boolean' ? data.skipCommon : null,
    ...readStyle(data),
    edits: readEdits(data.edits),
    title: String(data.title || '').slice(0, LINE_AT_MOST),
    note: String(data.note || '').slice(0, LINE_AT_MOST)
  };
}

// The shapes of the first version that were a patch for a page: now the page itself
function validShape(id) {
  if (id === 'letters') return id;
  if (id === 'wide' || id === 'square') return 'page';
  return plainShapes.some((shape) => shape.id === id) ? id : plainShapes[0].id;
}

// An example as it came: nobody changed a word of it, nor how it is drawn
function untouchedExample() {
  const example = exampleInUse(), own = store.own;
  if (!example) return false;
  return own.edits.length === 0 && own.look === example.look && own.face === (example.face || null) &&
    own.runs === null && own.deal === null && !own.title && !own.note;
}

// The text on screen is the visitor's work unless it is an example as it came, or already
// kept. It joins the kept ones, and the oldest gives way.
function keepOwn() {
  const own = store.own;
  if (!own.text.trim() || untouchedExample()) return;
  own.kept = [ownPiece(), ...own.kept.filter((piece) => piece.text !== own.text)].slice(0, KEEP_TEXTS);
}

/** The text is taken away, and kept: it can be brought back from the visitor's own texts */
export function clearOwn() {
  keepOwn();
  // What is written next is another piece: it starts with what its shape suggests, not
  // with the choices that were made for this one
  Object.assign(store.own, readStyle(null), { text: '', edits: [], title: '', note: '' });
  saveOwn();
}

function replaceOwn(piece) {
  Object.assign(store.own, { skipCommon: null, title: '', note: '', edits: [] }, readStyle(null), piece, { image: null, imageName: '' });
  saveOwn();
  return showOwn();
}

async function ownShape() {
  const own = store.own;
  if (own.image) return own.image;
  if (own.shape === 'letters') {
    const shape = await lettersShape(own.letters.trim());
    if (shape) return shape;
  }
  if (own.shape === 'page') return pageShape(fillAspect(findFormat(store.format)));
  return plainShape(own.shape);
}

async function showOwn(word = null, step = true) {
  const load = ++lastLoad;
  const corpus = textCorpus(store.own.text, { skipCommon: skipsCommon() });
  if (corpus.words.length === 0) return;
  const shape = await ownShape();
  if (load !== lastLoad) return;
  const stepping = store.source !== OWN;
  store.source = OWN;
  store.error = '';
  showStyle(OWN);
  if (stepping && step) address(null, true);
  // The words of a language say nothing about which word matters in this text
  show(corpus, shape, word === null && !stepping ? wordToKeep() : word);
}

function restoreOwn() {
  try {
    const own = store.own;
    own.text = localStorage.getItem(SAVED_TEXT) || '';
    const choices = JSON.parse(localStorage.getItem(SAVED_CHOICES) || '{}');
    const piece = readPiece(Object.assign({}, choices, { text: own.text || '-' }));
    Object.assign(own, piece, { text: own.text });
    if (typeof choices.format === 'string') store.format = findFormat(choices.format).id;
    if (typeof choices.arrangement === 'string') store.arrangement = choices.arrangement;
    const kept = JSON.parse(localStorage.getItem(SAVED_KEPT) || '[]');
    // The one text an earlier version put aside
    const aside = JSON.parse(localStorage.getItem(SAVED_ASIDE) || 'null');
    own.kept = [...(Array.isArray(kept) ? kept : []), aside].map(readPiece).filter(Boolean).slice(0, KEEP_TEXTS);
  } catch {
    // No storage (a private window): the text lives for this visit only
  }
}

function saveOwn() {
  const own = store.own;
  try {
    if (own.text.length <= KEEP_AT_MOST) localStorage.setItem(SAVED_TEXT, own.text);
    else localStorage.removeItem(SAVED_TEXT);
    localStorage.setItem(SAVED_CHOICES, JSON.stringify(Object.assign(ownPiece(), {
      text: undefined, format: store.format, arrangement: store.arrangement
    })));
    localStorage.setItem(SAVED_KEPT, JSON.stringify(own.kept));
    localStorage.removeItem(SAVED_ASIDE);
  } catch {
    // Full or forbidden: nothing to do about it
  }
}

export const isOwn = () => store.source === OWN;

// ---- A page to save or send ---------------------------------------------------------------

export function finish() {
  if (store.editing) doneEditing();
  store.finishing = true;
  // On a phone the page is the thing to look at: the sheet stays low
  store.sheetOpen = false;
  if (store.corpus) addressNow();
}

export function doneFinishing() {
  store.finishing = false;
  store.sheetOpen = false;
  if (store.corpus) addressNow();
}

/** What the cloud is made into. A cloud whose shape is the page takes the new page's shape. */
export function setFormat(id) {
  store.format = findFormat(id).id;
  saveOwn();
  if (store.source === OWN && store.own.shape === 'page' && !store.own.image) showOwn();
}

/** How the surface of the thing is used: an arrangement of its format */
export function setArrangement(id) {
  const arrangement = findArrangement(findFormat(store.format), id);
  store.arrangement = arrangement ? arrangement.id : '';
  saveOwn();
}

/** What is written under the cloud */
export function setLines(title, note) {
  store.lines = { title, note };
  if (store.source !== OWN) return;
  store.own.title = title;
  store.own.note = note;
  saveOwn();
}

const LINE_AT_MOST = 200;

/**
 * A link that opens the cloud on screen: the cloud itself, not the address of this page,
 * so neither the panel that is open here nor the word that is selected travels with it.
 * Resolves to {link}, or to {problem} when this cloud cannot travel in a link.
 */
export async function shareLink() {
  const page = location.origin + location.pathname + location.search;
  if (store.source !== OWN) {
    const values = new URLSearchParams({ lang: store.source, year: store.year });
    const style = styleOf(store.source);
    for (const key in style) if (style[key]) values.set(key, style[key]);
    if (store.edits.length) values.set('edits', editsToText(store.edits));
    return { link: `${page}#?${values}` };
  }
  const own = store.own;
  if (own.image) return { problem: 'A cloud in the shape of your picture cannot travel in a link. Send the saved picture.' };
  // It travels as it is seen here: with the typeface and the deal on screen
  const card = await pack({
    t: own.text, s: own.shape, l: own.letters, c: own.skipCommon, a: own.title, b: own.note,
    f: store.face, r: store.runs, d: store.deal, e: own.edits
  });
  const link = `${page}#?card=${card}&look=${store.look}`;
  if (link.length > LINK_AT_MOST) return { problem: 'This text is too long to travel in a link. Send the saved picture.' };
  return { link };
}

// A cloud that came in a link takes the place of the visitor's text, which is kept
function receive(data, look) {
  const piece = data && readPiece({
    text: data.t, shape: data.s, letters: data.l, skipCommon: data.c, title: data.a, note: data.b, look,
    face: data.f, runs: data.r, deal: data.d, edits: data.e
  });
  if (!piece || !/[\p{L}]/u.test(piece.text)) return false;
  if (piece.text !== store.own.text) keepOwn();
  Object.assign(store.own, piece, { image: null, imageName: '' });
  saveOwn();
  store.editing = false;
  store.finishing = false;
  // It opens as it was sent: no word marked, and Back does not come here again
  showOwn('', false);
  return true;
}
