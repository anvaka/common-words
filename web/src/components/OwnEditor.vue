<template>
  <section class="editor" aria-label="Your own text">
    <div class="editor-head">
      <h2>Make your own</h2>
      <button type="button" class="button primary" @click="doneEditing">Done</button>
    </div>

    <textarea v-model="text" spellcheck="false" aria-label="Your text" :class="{ address: repo }"
      placeholder="Paste or type anything here: a letter, a speech, a chapter, your notes. Or the address of a repository on GitHub. Or drop a folder of code on the page."></textarea>
    <!-- How far the reading of a repository is: always there, so that nothing below moves -->
    <div class="reading" v-if="repo" :class="{ busy: repo.status === 'reading' }" aria-hidden="true">
      <i :class="{ unknown: progress === null }" :style="progress === null ? null : { transform: `scaleX(${progress})` }"></i>
    </div>
    <p class="note with-link" role="status">
      <span>{{ note }}</span>
      <span class="note-links">
        <button type="button" class="link" v-if="text" @click="clearOwn">Clear</button>
        <button type="button" class="link" @click="textFile.click()">Open a file</button>
        <button type="button" class="link" v-if="canChooseFolder" @click="openFolderOfCode">Open a folder</button>
      </span>
    </p>

    <!-- A repository can be read several ways -->
    <template v-if="repo">
      <div class="segments" role="group" aria-label="What is read of the repository">
        <button type="button" v-for="reading in readings" :key="reading.id" :class="{ chosen: reading.id === store.own.read }"
          :aria-pressed="reading.id === store.own.read" :disabled="repo.facts.has && repo.facts.has[reading.id] === false"
          @click="setOwnRead(reading.id)">{{ reading.name }}</button>
      </div>
      <p class="note read-note" :class="{ busy: repo.status === 'reading' }">{{ readNote }}</p>
      <!-- It is there for the other readings too, unseen: nothing below moves -->
      <label class="check" :class="{ away: store.own.read !== 'code' }">
        <input type="checkbox" :checked="skipsCommon()" @change="setSkipCommon($event.target.checked)">
        <span>Leave out common words <small>if, return, the…</small></span>
      </label>
    </template>
    <label class="check" v-else>
      <input type="checkbox" :checked="skipsCommon()" @change="setSkipCommon($event.target.checked)">
      <span>Leave out common words <small>the, and, of…</small></span>
    </label>

    <template v-if="kept.length">
      <h3>Your texts</h3>
      <div class="examples">
        <button type="button" v-for="(piece, index) in kept" :key="index" class="example"
          @click="useKept(index)">
          <!-- A piece of its paper with its shape in its ink. The card itself is plain: on
               this page a filled button is a chosen one. -->
          <span class="example-paper" aria-hidden="true" :style="{ background: piece.look.paper, color: piece.look.inks[0] }">
            <svg v-if="piece.shape" :viewBox="`0 0 ${piece.shape.width} ${piece.shape.height}`"><path :d="piece.shape.path" /></svg>
            <span v-else class="example-letters">{{ piece.letters }}</span>
          </span>
          <span class="example-name">{{ piece.name }}</span>
        </button>
      </div>
    </template>

    <h3>Or start from an example</h3>
    <div class="examples">
      <button type="button" v-for="example in cards" :key="example.id" class="example"
        :class="{ chosen: example.id === inUse }" :aria-pressed="example.id === inUse" @click="useExample(example.id)">
        <span class="example-paper" aria-hidden="true" :style="{ background: example.look.paper, color: example.look.inks[0] }">
          <svg v-if="example.shape" :viewBox="`0 0 ${example.shape.width} ${example.shape.height}`"><path :d="example.shape.path" /></svg>
          <span v-else class="example-letters">{{ example.letters }}</span>
        </span>
        <span class="example-name">{{ example.name }}</span>
      </button>
    </div>

    <h3>Shape</h3>
    <div class="shapes">
      <!-- A repository comes in the picture of whoever owns it, or in the shape of the
           language it is written in -->
      <button type="button" class="shape" v-if="picture" :class="{ chosen: pictureChosen }" :aria-pressed="pictureChosen"
        :title="`The picture of ${picture.of} on GitHub`" @click="setOwnShape('owner')">
        <img :src="picture.thumb" alt="" aria-hidden="true">
        <span>Owner</span>
      </button>
      <button type="button" class="shape" v-if="repo" :class="{ chosen: logoChosen }" :aria-pressed="logoChosen"
        @click="setOwnShape('language')">
        <span class="shape-letters" aria-hidden="true" :style="lettersSize">{{ language ? language.letters : '{ }' }}</span>
        <span>Language</span>
      </button>
      <button type="button" v-for="shape in plainShapes" :key="shape.id" class="shape"
        :class="{ chosen: !store.own.image && store.own.shape === shape.id }"
        :aria-pressed="!store.own.image && store.own.shape === shape.id" @click="setOwnShape(shape.id)">
        <svg :viewBox="`0 0 ${shape.width} ${shape.height}`" aria-hidden="true"><path :d="shape.path" /></svg>
        <span>{{ shape.name }}</span>
      </button>
      <button type="button" class="shape" :class="{ chosen: store.own.image }" :aria-pressed="!!store.own.image"
        @click="pictureFile.click()">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <path d="M14 18 H86 A6 6 0 0 1 92 24 V76 A6 6 0 0 1 86 82 H14 A6 6 0 0 1 8 76 V24 A6 6 0 0 1 14 18 Z M16 72 L38 46 L54 64 L66 52 L84 72 Z M68 30 A7 7 0 1 0 68.01 30 Z" fill-rule="evenodd" />
        </svg>
        <span>Picture</span>
      </button>
      <button type="button" class="shape" :class="{ chosen: lettersChosen }" :aria-pressed="lettersChosen" @click="chooseLetters">
        <span class="shape-letters" aria-hidden="true">A&amp;</span>
        <span>Letters</span>
      </button>
    </div>
    <label class="letters" :class="{ chosen: lettersChosen }">
      <span>Letters</span>
      <input type="text" ref="lettersField" :value="store.own.letters" :maxlength="LETTERS_AT_MOST * 2" placeholder="40, MOM, &amp;, an emoji"
        autocomplete="off" autocapitalize="characters" spellcheck="false" @input="onLetters">
    </label>
    <p class="note" v-if="shapeNote">{{ shapeNote }}</p>

    <!-- The pictures that are in the repository: any of them can be the shape -->
    <template v-if="picturesIn">
      <p class="note with-link" v-if="!pictures">
        <button type="button" class="link" @click="findPictures">Choose from the {{ picturesIn === 1 ? 'picture' : n(picturesIn) + ' pictures' }} in the repository</button>
      </p>
      <p class="note" v-else-if="pictures.status === 'reading'" role="status">Looking at the pictures in the repository…</p>
      <p class="note with-link" v-else-if="pictures.status === 'error'" role="status">
        <span>The pictures did not come.</span>
        <span class="note-links"><button type="button" class="link" @click="findPictures">Try again</button></span>
      </p>
      <template v-else>
        <h3>Pictures in the repository</h3>
        <div class="pictures">
          <button type="button" v-for="(picture, index) in pictures.list" :key="picture.path" class="picture"
            :class="{ chosen: store.own.image && store.own.imageName === picture.path }"
            :aria-pressed="!!store.own.image && store.own.imageName === picture.path"
            :title="picture.path" :aria-label="picture.path" @click="setOwnPicture(index)">
            <img :src="picture.thumb" alt="">
          </button>
        </div>
        <p class="note" v-if="pictures.list.length === 0">None of them can be drawn here.</p>
        <p class="note" v-else-if="pictures.of > pictures.list.length">The {{ pictures.list.length }} likeliest of its {{ n(pictures.of) }} pictures.</p>
      </template>
    </template>

    <input type="file" ref="textFile" accept=".txt,.md,.csv,.json,.html,.xml,text/*" hidden @change="openText">
    <input type="file" ref="pictureFile" accept="image/*" hidden @change="openPicture">
  </section>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import {
  store, isOwn, doneEditing, setOwnText, setOwnShape, setOwnLetters, setOwnImage, setSkipCommon, skipsCommon,
  setOwnRead, setOwnFolder, useExample, useKept, exampleInUse, clearOwn, repoShapeShown, findPictures, setOwnPicture
} from '../state/store.js';
import { repoOf, readings } from '../lib/repo/index.js';
import { canChooseFolder, chooseFolder, openFolder } from '../lib/repo/folder.js';
import { plainShapes, LETTERS_AT_MOST } from '../lib/shapes.js';
import { examples } from '../lib/examples.js';
import { findLook } from '../lib/look.js';
import { MAX_WORDS } from '../lib/corpus.js';
import { readTextFile } from '../lib/files.js';

const text = ref(store.own.text);
const textFile = ref(null);
const pictureFile = ref(null);
const lettersField = ref(null);
const problem = ref('');
let timer = 0;
let lettersTimer = 0;

// Each example is shown in its own paper and ink, with its own shape
const cards = examples.map((example) => ({
  id: example.id,
  name: example.name,
  look: findLook(example.look),
  shape: plainShapes.find((shape) => shape.id === example.shape) || null,
  letters: example.letters || ''
}));
// The visitor's own texts that something else took the place of: each comes back with a tap
const kept = computed(() => store.own.kept.map((piece) => {
  // A repository is called by its name, and stands in its braces
  const repo = repoOf(piece.text);
  const typed = piece.shape === 'letters' || piece.shape === 'logo';
  return {
    name: piece.title.trim() || (repo ? repo.split('/')[1] : piece.text.trim().split(/\s+/).slice(0, 3).join(' ')).slice(0, 22),
    look: findLook(piece.look) || findLook(store.look),
    shape: typed ? null : plainShapes.find((shape) => shape.id === piece.shape) || plainShapes[0],
    letters: piece.shape === 'logo' ? '{ }' : piece.letters
  };
}));
const inUse = computed(() => {
  const example = exampleInUse();
  return example ? example.id : null;
});
const lettersChosen = computed(() => !store.own.image && store.own.shape === 'letters');

// The repository that the text is the address of, when one is there
const repo = computed(() => (store.repo && store.repo.status !== 'missing' ? store.repo : null));
const language = computed(() => (repo.value && repo.value.facts.language) || null);
const logoChosen = computed(() => repoShapeShown() === 'language');
// The picture of whoever owns it, when there is one with a shape: {of, thumb}
const picture = computed(() => (repo.value && repo.value.facts.picture) || null);
const pictureChosen = computed(() => repoShapeShown() === 'owner');
// How many pictures the repository has, and the ones the visitor asked to see
const picturesIn = computed(() => (repo.value && repo.value.facts.pictures) || 0);
const pictures = computed(() => (repo.value && store.pictures && store.pictures.key === repo.value.key ? store.pictures : null));
// The letters of a language are as large as the tile has room for: JS, or SVELTE
const lettersSize = computed(() => ({ fontSize: Math.min(20, 54 / (language.value ? language.value.letters.length : 3)) + 'px' }));
// How much of it has arrived, 0 to 1; null while nobody knows
const progress = computed(() => {
  if (!repo.value || repo.value.status !== 'reading') return 0;
  const news = repo.value.progress;
  return news ? news.share : null;
});

// The cloud follows the typing, a moment after the last key. A repository is read from far
// away, and a half-typed address is the address of another one: an address that is being
// typed waits until the typing has plainly stopped. One that arrives whole (pasted,
// dropped) has nothing to wait for.
const SOON = 250, STOPPED = 700;
watch(text, (value, before) => {
  if (value === store.own.text) return;
  clearTimeout(timer);
  const typed = Math.abs(value.length - before.length) <= 1;
  timer = setTimeout(() => setOwnText(value), typed && repoOf(value) ? STOPPED : SOON);
});
// A file dropped on the page, or an example, arrives through the store
watch(() => store.own.text, (value) => {
  if (value === text.value) return;
  clearTimeout(timer);
  text.value = value;
});

onBeforeUnmount(() => {
  clearTimeout(timer);
  clearTimeout(lettersTimer);
  if (text.value !== store.own.text) setOwnText(text.value);
});

// The Letters tile leads to the field where they are typed
function chooseLetters() {
  if (store.own.letters.trim()) setOwnShape('letters');
  lettersField.value.focus();
}

function onLetters(event) {
  const value = event.target.value;
  clearTimeout(lettersTimer);
  lettersTimer = setTimeout(() => setOwnLetters(value), 250);
}

const n = (value) => value.toLocaleString('en-US');

const note = computed(() => {
  if (problem.value) return problem.value;
  if (store.repo && store.repo.status === 'missing') return `No public repository at github.com/${store.repo.name}.`;
  if (repo.value) return repoNote(repo.value);
  const corpus = store.corpus;
  if (!isOwn() || !corpus || !text.value.trim()) return 'The cloud is drawn as you type. Nothing leaves this page.';
  if (corpus.different > MAX_WORDS) return `${n(corpus.different)} different words. The ${n(MAX_WORDS)} most used are drawn.`;
  return `${n(corpus.different)} different ${corpus.different === 1 ? 'word' : 'words'}.`;
});

// What the page is doing with the repository, or what it found there
function repoNote({ name, local, status, facts }) {
  if (status === 'error') return store.error;
  if (status === 'reading') return local ? `Reading ${name} on this computer…` : `Reading ${name} from GitHub…`;
  // A folder is read where it is: nothing of it left the page
  return `${n(facts.files)} ${facts.files === 1 ? 'file' : 'files'}${facts.language ? ' · ' + facts.language.name : ''}${local ? ' · read on this computer' : ''}`;
}

// What is arriving; then, what the words on screen were counted in
const readNote = computed(() => {
  const corpus = store.corpus;
  if (!repo.value) return '';
  if (repo.value.status === 'reading') {
    const news = repo.value.progress;
    return news ? `${news.text}  ${news.path}` : '';
  }
  if (repo.value.status !== 'ready' || !isOwn() || !corpus || !corpus.repo) return '';
  const { facts } = repo.value;
  const words = `${n(corpus.different)} different ${store.own.read === 'people' ? 'people' : 'words'}`;
  const drawn = corpus.different > MAX_WORDS ? `; the ${n(MAX_WORDS)} ${store.own.read === 'people' ? 'most active' : 'most used'} are drawn` : '';
  // Of the files there are numbers; the rest was read in the commits
  const part = facts.code && (store.own.read === 'code' || store.own.read === 'docs') ? facts[store.own.read] : null;
  if (part && part.files < part.of) return `${words} in ${n(part.files)} of its ${n(part.of)} files, taken by chance${drawn}.`;
  if (part) return `${words} in ${n(part.files)} ${part.files === 1 ? 'file' : 'files'}${drawn}.`;
  return `${words} in ${facts.wholeHistory ? 'all' : 'the last'} ${n(facts.commits)} commits${drawn}.`;
});

const shapeNote = computed(() => {
  // Only where the choice does something that cannot be seen at once
  if (store.own.image) return `${store.own.imageName}. Pictures with a clear outline on a plain background work best.`;
  if (pictureChosen.value) return `The picture of ${picture.value.of} on GitHub.`;
  if (store.own.shape === 'page' && !lettersChosen.value) return 'Fills the whole poster, card, mug or screen you save it as.';
  return '';
});

// A folder of code, chosen where the browser lets one be chosen
async function openFolderOfCode() {
  const folder = await chooseFolder();
  if (folder) setOwnFolder(openFolder(folder));
}

async function openText(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  problem.value = '';
  try {
    const read = await readTextFile(file);
    text.value = read.text;
    if (read.cut) problem.value = 'Large file. Only the beginning was used.';
  } catch {
    problem.value = 'Could not read that file as text.';
  }
}

async function openPicture(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  problem.value = '';
  try {
    await setOwnImage(file);
  } catch {
    problem.value = 'Could not read that file as a picture.';
  }
}
</script>
