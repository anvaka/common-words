<template>
  <section class="editor finish" aria-label="Save or share the cloud">
    <div class="editor-head">
      <h2>Save or share</h2>
      <button type="button" class="button" @click="doneFinishing">Done</button>
    </div>

    <h3>Format</h3>
    <div class="formats">
      <button type="button" v-for="format in tiles" :key="format.id" class="shape format"
        :class="{ chosen: format.id === store.format }" :aria-pressed="format.id === store.format"
        @click="setFormat(format.id)">
        <span class="page-box" aria-hidden="true"><i class="page-icon" :class="{ bare: !format.icon }" :style="format.icon"></i></span>
        <span>{{ format.name }}</span>
      </button>
    </div>
    <div class="segments" v-if="arrangements.length > 1" role="group" aria-label="Layout">
      <button type="button" v-for="arrangement in arrangements" :key="arrangement.id"
        :class="{ chosen: arrangement.id === arranged }" :aria-pressed="arrangement.id === arranged"
        @click="setArrangement(arrangement.id)">{{ arrangement.name }}</button>
    </div>
    <p class="note with-link" role="status">
      <span>{{ sizeNote }}</span>
      <span class="note-links"><button type="button" class="link" @click="$emit('save', 'svg')">Save as SVG</button></span>
    </p>

    <div class="finish-save">
      <button type="button" class="button primary" @click="$emit('save', 'png')">Save picture</button>
      <template v-if="format.print">
        <!-- One control in one place: it asks for the print, waits, and then is the link to it -->
        <a class="button order" v-if="order === 'ready'" :href="orderLink" target="_blank" rel="noopener"
          @click="onOrderLink">Open on Zazzle</a>
        <button type="button" class="button order" v-else :disabled="order === 'busy'" @click="orderPrint">
          {{ order === 'busy' ? 'Preparing…' : 'Order a print' }}
        </button>
      </template>
    </div>
    <p class="note order-note" v-if="format.print" role="status">{{ orderNote }}</p>

    <template v-if="!bare">
      <h3>Caption</h3>
      <input type="text" class="field title-field" :value="store.lines.title" maxlength="200"
        aria-label="Title" placeholder="Title" autocomplete="off"
        @focus="store.sheetOpen = true" @input="setLines($event.target.value, store.lines.note)">
      <input type="text" class="field" :value="store.lines.note" maxlength="200"
        aria-label="Second line" placeholder="Second line (optional)" autocomplete="off"
        @focus="store.sheetOpen = true" @input="setLines(store.lines.title, $event.target.value)">
    </template>

    <h3>Share a link</h3>
    <div class="link-row">
      <input type="text" class="field" readonly :value="link" aria-label="The link" @focus="$event.target.select()">
      <button type="button" class="button" :disabled="!link" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
      <button type="button" class="button" v-if="canShare" :disabled="!link" @click="send">Share</button>
    </div>
    <p class="note" role="status">{{ linkNote }}</p>
  </section>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { store, isOwn, doneFinishing, setFormat, setArrangement, setLines, shareLink } from '../state/store.js';
import { formats, findFormat, findArrangement } from '../lib/pages.js';
import { printLink, LINK_LASTS_MS } from '../lib/printShop.js';

defineEmits(['save']);
// `picture()` gives the page as it would be saved, as a canvas
const props = defineProps({ picture: { type: Function, required: true } });

// A little page in the proportions of each thing
const tiles = formats.map((format) => {
  if (format.bare) return { id: format.id, name: format.name, icon: null };
  const k = 26 / Math.max(format.width, format.height);
  return {
    id: format.id,
    name: format.name,
    icon: { width: Math.round(format.width * k) + 'px', height: Math.round(format.height * k) + 'px' }
  };
});

const format = computed(() => findFormat(store.format));
const bare = computed(() => !!format.value.bare);
// A cloud whose shape is the page has the page to itself: there is nothing to arrange
const fills = computed(() => isOwn() && store.own.shape === 'page' && !store.own.image);
const arrangements = computed(() => (fills.value ? [] : format.value.arrangements || []));
const arranged = computed(() => {
  const arrangement = findArrangement(format.value, store.arrangement);
  return arrangement ? arrangement.id : '';
});

// What will be saved, at its real size. When the thing is too small for every word to be
// read on it, how many can be.
const sizeNote = computed(() => {
  const made = format.value;
  const n = (v) => v.toLocaleString('en-US');
  if (made.bare) return `Transparent background · ${n(made.pixels)} px`;
  const said = `${made.size} · ${n(made.pixels)} × ${n(Math.round(made.pixels * made.height / made.width))} px`;
  const page = store.page;
  if (!page || page.words >= page.of) return said;
  return `${said} · ${n(page.words)} of ${n(page.of)} words readable ${made.read}`;
});

// ---- A real print -----------------------------------------------------------------------

// 'idle', 'busy' (the picture is on its way to the print shop), 'ready' or 'failed'
const order = ref('idle');
// The page of the print shop where this very picture can be ordered, and when it was made
const orderLink = ref('');
let orderedAt = 0;
let lastOrder = 0;

// The picture that was sent is of the page as it was: any change asks for a new one
watch(() => [
  store.corpus, store.shape, store.look, store.face, store.runs, store.deal, store.edits, store.lines,
  store.format, store.arrangement
], () => {
  lastOrder++;
  order.value = 'idle';
  orderLink.value = '';
});

const orderNote = computed(() => {
  if (order.value === 'busy') return 'Sending the picture to Zazzle…';
  if (order.value === 'ready') return 'Ready. Choose the size and pay on Zazzle.';
  if (order.value === 'failed') return 'Could not reach the print shop. Try again.';
  return 'Printed and shipped by Zazzle. Ordering sends them this picture.';
});

async function orderPrint() {
  if (order.value === 'busy') return;
  const request = ++lastOrder;
  order.value = 'busy';
  try {
    // A moment for the button to say what is going on, before the page is drawn at full size
    await new Promise((done) => setTimeout(done, 30));
    const canvas = props.picture();
    if (!canvas) throw new Error('No picture yet');
    const link = await printLink(format.value.print, canvas);
    if (request !== lastOrder) return;
    orderLink.value = link;
    orderedAt = Date.now();
    order.value = 'ready';
    // Where the browser lets a page open a tab this long after the tap, the visitor goes
    // straight there; everywhere the button has become the link itself
    window.open(link, '_blank', 'noopener');
    recordOrder();
  } catch (error) {
    if (request !== lastOrder) return;
    order.value = 'failed';
    console.error(error);
  }
}

// The address of the stored picture runs out: after that the link is made again
function onOrderLink(event) {
  if (Date.now() - orderedAt < LINK_LASTS_MS) return recordOrder();
  event.preventDefault();
  orderPrint();
}

function recordOrder() {
  if (typeof window.gtag === 'function') {
    window.gtag('event', 'click', { event_category: 'Outbound Link', event_label: 'print: ' + store.format });
  }
}

// ---- The link ---------------------------------------------------------------------------

const link = ref('');
const problem = ref('');
const copied = ref(false);
const canShare = typeof navigator.share === 'function';
let lastLink = 0;
let copiedTimer = 0;

watch(() => [
  store.source, store.year, store.selected, store.look, store.face, store.runs, store.deal, store.edits, store.lines,
  store.own.text, store.own.shape, store.own.letters, store.own.image, store.own.skipCommon
], async () => {
  const request = ++lastLink;
  const made = await shareLink();
  if (request !== lastLink) return;
  link.value = made.link || '';
  problem.value = made.problem || '';
  copied.value = false;
}, { immediate: true });

const linkNote = computed(() => {
  if (problem.value) return problem.value;
  if (copied.value) return 'Copied.';
  return isOwn() ? 'Your text is in the link, not on a server.' : 'Opens this cloud, live and zoomable.';
});

async function copy(event) {
  try {
    await navigator.clipboard.writeText(link.value);
  } catch {
    // No clipboard here: the link is selected, ready to be copied by hand
    const field = event.target.parentNode.querySelector('input');
    field.focus();
    field.select();
    return;
  }
  copied.value = true;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => { copied.value = false; }, 4000);
}

async function send() {
  try {
    await navigator.share({ title: store.lines.title || document.title, url: link.value });
  } catch {
    // The visitor closed the share sheet
  }
}
</script>
