<template>
  <div class="app" :class="{ 'sheet-open': store.sheetOpen, editing: store.editing, finishing: store.finishing, dropping, waiting: !!reading }" @pointerdown="closeMenus"
    @dragenter.prevent="dropping = true" @dragover.prevent @dragleave="onDragLeave" @drop.prevent="onDrop">
    <header class="source">
      <label class="pick title">
        <span class="pick-text">{{ title }}</span>
        <select :value="store.source" aria-label="Words of" @change="onSource">
          <optgroup label="Most used words in">
            <option v-for="language in languages" :key="language.id" :value="language.id">{{ language.name }}</option>
          </optgroup>
          <optgroup label="Yours">
            <option value="own">{{ repo ? repo.name : 'Your text…' }}</option>
          </optgroup>
        </select>
      </label>
      <label class="pick" v-if="!isOwn()">
        <span class="pick-text">{{ store.year }}</span>
        <select :value="store.year" aria-label="Year the words were counted" @change="showLanguage(store.source, $event.target.value)">
          <option v-for="year in years" :key="year" :value="year">{{ year }}</option>
        </select>
      </label>
      <template v-else>
        <!-- A repository can be read several ways -->
        <label class="pick" v-if="repo">
          <span class="pick-text">{{ findReading(store.own.read).name }}</span>
          <select :value="store.own.read" aria-label="What is read of the repository" @change="setOwnRead($event.target.value)">
            <option v-for="reading in readings" :key="reading.id" :value="reading.id"
              :disabled="repo.facts.has && repo.facts.has[reading.id] === false">{{ reading.name }}</option>
          </select>
        </label>
        <button type="button" class="link" v-if="!store.editing" @click="editOwn">Edit</button>
      </template>

      <nav class="links" aria-label="Page">
        <!-- On a visitor's own cloud "Edit", beside its name, is the way in -->
        <button type="button" class="link strong" v-if="!isOwn()" @click="editOwn">
          <span class="wide-only">Make your own</span><span class="narrow-only">Create</span>
        </button>
        <details class="menu" ref="lookMenu">
          <summary class="link">Style</summary>
          <div class="menu-list style">
            <h3>Colors</h3>
            <div class="looks">
              <button type="button" v-for="look in looks" :key="look.id" class="look" :class="{ chosen: look.id === store.look }"
                :style="{ background: look.paper, color: look.text }" :aria-pressed="look.id === store.look"
                @click="setStyle('look', look.id)">
                <span>{{ look.name }}</span>
                <span class="inks" aria-hidden="true"><i v-for="ink in look.inks" :key="ink" :style="{ background: ink }"></i></span>
              </button>
            </div>
            <h3>Typeface</h3>
            <div class="faces">
              <button type="button" v-for="face in faces" :key="face.id" class="face" :class="{ chosen: face.id === store.face }"
                :aria-pressed="face.id === store.face" @click="setStyle('face', face.id)">
                <span class="face-sample" aria-hidden="true" :style="{ fontFamily: face.stack, fontWeight: face.weight }">Aa</span>
                <span>{{ face.name }}</span>
              </button>
            </div>
            <h3>Direction</h3>
            <div class="segments" role="group" aria-label="Word direction">
              <button type="button" v-for="run in runs" :key="run.id" :class="{ chosen: run.id === store.runs }"
                :aria-pressed="run.id === store.runs" @click="setStyle('runs', run.id)">{{ run.name }}</button>
            </div>
            <div class="deal">
              <button type="button" class="button" @click="dealAgain(1)">Shuffle</button>
              <button type="button" class="link" :disabled="store.deal === 0" @click="dealAgain(-1)">Undo</button>
            </div>
          </div>
        </details>
        <button type="button" class="link" :class="{ current: store.finishing }" :aria-current="store.finishing ? 'page' : null"
          @click="finish">Save</button>
        <a class="link wide-only" href="https://github.com/anvaka/common-words">About</a>
      </nav>
    </header>

    <main class="stage">
      <cloud-scene ref="scene" />
      <p class="caption" v-if="caption">
        <span class="wide-only">{{ caption.long }}</span><span class="narrow-only">{{ caption.short }}</span>
      </p>
      <p class="trouble" v-if="store.status === 'error'" role="alert">
        {{ store.error }} <button type="button" class="link strong" @click="retry">Try again</button>
      </p>
      <!-- A repository takes a moment to read: what is being read, and how far it is, stands
           where its cloud will be -->
      <div class="reading-card" v-if="reading" role="status">
        <h2>{{ reading.name }}</h2>
        <p>{{ reading.local ? 'Read on this computer. Nothing is sent anywhere.' : 'Read from GitHub' }}</p>
        <div class="reading-bar" :class="{ unknown: reading.share === null }" aria-hidden="true">
          <i :style="reading.share === null ? null : { transform: `scaleX(${reading.share})` }"></i>
        </div>
        <p class="reading-step" aria-hidden="true">{{ reading.text }}</p>
        <p class="reading-path" aria-hidden="true"><bdi>{{ reading.path }}</bdi></p>
      </div>
      <p class="drop-here" aria-hidden="true">Drop a text file, a picture, or a folder of code</p>
    </main>

    <aside class="sheet" ref="sheet">
      <button type="button" class="grip" :aria-expanded="store.sheetOpen"
        :aria-label="store.sheetOpen ? 'Back to the cloud' : 'Show all words'" @click="toggleSheet"
        @pointerdown="onGripDown" @pointermove="onGripMove"></button>
      <own-editor v-if="store.editing" />
      <finish-panel v-else-if="store.finishing" :picture="pagePicture" @save="save" />
      <template v-else>
        <word-context />
        <word-index />
      </template>
    </aside>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import {
  store, years, isOwn, showLanguage, editOwn, retry, setOwnText, setOwnImage, setOwnFolder, setOwnRead, setStyle,
  dealAgain, selectWord, finish, doneFinishing
} from './state/store.js';
import { readings, findReading } from './lib/repo/index.js';
import { droppedFolder, openFolder } from './lib/repo/folder.js';
import { languages, findLanguage } from './lib/shapes.js';
import { looks, faces, runs } from './lib/look.js';
import { readTextFile, isPicture } from './lib/files.js';
import CloudScene from './components/CloudScene.vue';
import WordContext from './components/WordContext.vue';
import WordIndex from './components/WordIndex.vue';
import OwnEditor from './components/OwnEditor.vue';
import FinishPanel from './components/FinishPanel.vue';

const scene = ref(null);
const sheet = ref(null);
const lookMenu = ref(null);
const dropping = ref(false);

// The repository that the visitor's text is the address of, when one is there
const repo = computed(() => (store.repo && store.repo.status !== 'missing' ? store.repo : null));
const title = computed(() => (!isOwn() ? findLanguage(store.source).name : repo.value ? repo.value.name : 'Your text'));
// The repository that is being read now, and how far the reading is: {name, local, text,
// share, path}, `share` from 0 to 1 or null while nobody knows
const reading = computed(() => {
  if (!isOwn() || store.status !== 'loading' || !repo.value || repo.value.status !== 'reading') return null;
  const { name, local, progress } = repo.value;
  return Object.assign({ name, local, text: 'Starting', share: null, path: '' }, progress);
});
// While words are on their way the caption says so, in the same place
const caption = computed(() => {
  if (reading.value) return null;
  if (store.status === 'loading') {
    const loading = `Loading the words of ${title.value}…`;
    return { long: loading, short: loading };
  }
  if (!store.corpus) return null;
  // A visitor's cloud is captioned with what they wrote under it
  const written = [store.own.title, store.own.note].map((line) => line.trim()).filter(Boolean).join(' · ');
  if (isOwn() && written && !store.editing) return { long: written, short: written };
  // The words of a language are sized by use, until the visitor says otherwise
  const changed = store.edits.length ? ', with your changes' : '';
  return { long: store.corpus.caption + changed, short: store.corpus.shortCaption + changed };
});

function onSource(event) {
  const value = event.target.value;
  if (value === 'own') {
    editOwn();
    // Until there is a text, the select keeps saying what is on screen
    event.target.value = store.source;
    return;
  }
  // A word the visitor chose stays selected, when the other language has it too
  showLanguage(value, store.year, undefined, true);
}

// ---- Menus, and the Esc key -----------------------------------------------------------

const menus = () => [lookMenu.value].filter((menu) => menu && menu.open);

// A press anywhere outside an open menu closes it
function closeMenus(event) {
  for (const menu of menus()) if (!menu.contains(event.target)) menu.open = false;
}

// Esc closes what is open; with nothing open it unselects the word
function onKey(event) {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  const open = menus();
  if (open.length) {
    for (const menu of open) menu.open = false;
    return;
  }
  if (event.target.closest && event.target.closest('input, textarea, select')) return;
  if (store.finishing) doneFinishing();
  else if (!store.editing) selectWord(-1, 'key');
}

onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));

const pagePicture = () => scene.value.pagePicture();

function save(kind) {
  if (kind === 'png') scene.value.savePNG();
  else scene.value.saveSVG();
}

// ---- The sheet, on a phone ------------------------------------------------------------

function toggleSheet() {
  if (gripMoved) return;
  store.sheetOpen = !store.sheetOpen;
}

// Pulling the grip up or down does the same as tapping it
let gripStart = null;
let gripMoved = false;

function onGripDown(event) {
  gripStart = event.clientY;
  gripMoved = false;
  event.target.setPointerCapture(event.pointerId);
}

function onGripMove(event) {
  if (gripStart === null || !event.buttons && event.pointerType === 'mouse') return;
  const moved = event.clientY - gripStart;
  if (Math.abs(moved) < 24) return;
  store.sheetOpen = moved < 0;
  gripStart = null;
  gripMoved = true;
}

// A closed sheet always shows its top
watch(() => store.sheetOpen, (open) => {
  if (!open && sheet.value) sheet.value.scrollTop = 0;
});

// ---- Files dropped on the page --------------------------------------------------------

function onDragLeave(event) {
  if (!event.relatedTarget) dropping.value = false;
}

async function onDrop(event) {
  dropping.value = false;
  // A folder is a repository, or the files of one: it is read where it is
  const folder = droppedFolder(event.dataTransfer);
  if (folder) {
    setOwnFolder(openFolder(folder));
    editOwn();
    return;
  }
  const file = event.dataTransfer.files[0];
  if (!file) {
    const dropped = event.dataTransfer.getData('text/plain');
    if (dropped) {
      setOwnText(dropped);
      editOwn();
    }
    return;
  }
  try {
    if (isPicture(file)) await setOwnImage(file);
    else setOwnText((await readTextFile(file)).text);
    editOwn();
  } catch {
    // Not a text and not a picture: nothing changes
  }
}
</script>
