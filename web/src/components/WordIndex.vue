<template>
  <section class="index" aria-label="All words">
    <div class="find">
      <input type="search" v-model="query" placeholder="Find a word" aria-label="Find a word"
        autocomplete="off" autocapitalize="off" spellcheck="false" @focus="store.sheet = 'full'"
        @keydown.down.prevent="step(1)" @keydown.up.prevent="step(-1)" @keydown.enter.prevent="chooseFirst">
    </div>
    <p class="nothing" v-if="rows.length === 0 && store.corpus">No match for “{{ query }}”</p>
    <ol class="rows" ref="list" @pointerleave="store.hovered = -1">
      <li v-for="row in rows" :key="row.index">
        <button type="button" class="row" :class="{ chosen: row.index === store.selected, over: row.index === store.hovered, out: row.edit.out, accent: row.edit.accent }"
          :style="{ '--share': row.share }" :aria-current="row.index === store.selected ? 'true' : null"
          @click="choose(row.index)" @pointerenter="hover($event, row.index)">
          <span class="rank">{{ row.index + 1 }}</span>
          <span class="word"><span>{{ row.text }}</span><i class="resized" v-if="row.resized" aria-label="resized">{{ row.resized }}</i></span>
          <span class="count">{{ row.count }}</span>
        </button>
      </li>
    </ol>
  </section>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { store, selectWord } from '../state/store.js';
import { editOf } from '../lib/edits.js';

const query = ref('');
const list = ref(null);

const all = computed(() => {
  const words = store.corpus ? store.corpus.words : [];
  const largest = words.length ? words[0].weight : 1;
  return words.map((word, index) => {
    const edit = editOf(store.edits, word.text);
    return row(word, index, largest, edit);
  });
});

// A row says what the maker did with its word: left out, in the accent ink, larger or smaller
function row(word, index, largest, edit) {
  return {
    index,
    edit,
    resized: edit.out || !edit.size ? '' : (edit.size > 0 ? '↑' : '↓') + Math.abs(edit.size),
    text: word.text,
    lower: word.text.toLowerCase(),
    count: word.weight.toLocaleString('en-US'),
    // The rule under a row is as long as the word is used: the list draws its own chart
    share: (word.weight / largest).toFixed(4)
  };
}

const rows = computed(() => {
  const wanted = query.value.trim().toLowerCase();
  if (!wanted) return all.value;
  // Words that start with it first, then words that have it inside
  const starts = [], inside = [];
  for (const row of all.value) {
    const at = row.lower.indexOf(wanted);
    if (at === 0) starts.push(row);
    else if (at > 0) inside.push(row);
  }
  return starts.concat(inside);
});

// Another list of words: the search of the old one means nothing here
watch(() => store.corpus, () => { query.value = ''; });

// The selected row stays in sight: when the word is chosen somewhere else, and when the
// list gets less room (a selected word opens over it)
watch(() => [store.selected, store.corpus], async () => {
  await nextTick();
  keepInSight();
});
const room = new ResizeObserver(keepInSight);
onMounted(() => room.observe(list.value));
onBeforeUnmount(() => room.disconnect());

function keepInSight() {
  const box = list.value;
  const row = box && box.querySelector('.chosen');
  if (!row || box.scrollHeight <= box.clientHeight) return;
  const top = row.offsetTop - box.offsetTop, bottom = top + row.offsetHeight;
  if (top < box.scrollTop) box.scrollTop = top;
  else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight;
}

function choose(index) {
  selectWord(index, 'index');
  store.sheet = 'rest';
}

function hover(event, index) {
  if (event.pointerType === 'mouse') store.hovered = index;
}

function chooseFirst() {
  if (rows.value.length) choose(rows.value[0].index);
}

/** Arrow keys in the search field walk through the rows that are listed */
function step(by) {
  const at = rows.value.findIndex((row) => row.index === store.selected);
  const next = rows.value[Math.max(0, Math.min(rows.value.length - 1, at + by))];
  if (next) selectWord(next.index, 'index');
}
</script>
