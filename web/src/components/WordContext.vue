<template>
  <section class="context" :class="{ preview: word && !picked }" aria-label="A word and the lines it is used in">
    <div class="picked" v-if="word">
      <span class="picked-main">
        <span class="picked-word" :title="word.text">{{ word.text }}</span>
        <button type="button" class="unpick" v-if="picked" aria-label="Unselect the word" title="Unselect (Esc)"
          @click="selectWord(-1, 'panel')">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4 L12 12 M12 4 L4 12" /></svg>
        </button>
      </span>
      <span class="picked-facts">
        <span><b>{{ word.weight.toLocaleString('en-US') }}</b> {{ unit }}</span>
        <span>rank {{ shown + 1 }}</span>
      </span>
    </div>
    <div class="picked" v-else></div>
    <!-- What the maker can do with the selected word in the picture. The row is always
         there, so that nothing below moves. -->
    <div class="word-actions" v-if="picked && edit.out">
      <span>Removed from the picture</span>
      <button type="button" class="choice" @click="editWord(shown, { out: true })">Put back</button>
    </div>
    <div class="word-actions" v-else-if="picked" role="group" aria-label="The word in the picture">
      <button type="button" class="choice" aria-label="Make the word smaller"
        :disabled="edit.size <= -SIZE_STEPS" @click="editWord(shown, { size: -1 })">A−</button>
      <button type="button" class="choice" aria-label="Make the word larger"
        :disabled="edit.size >= SIZE_STEPS" @click="editWord(shown, { size: 1 })">A+</button>
      <button type="button" class="choice accent" :class="{ chosen: edit.accent }" :aria-pressed="edit.accent"
        @click="editWord(shown, { accent: true })"><i aria-hidden="true"></i>Accent</button>
      <button type="button" class="choice" @click="editWord(shown, { out: true })">Remove</button>
      <button type="button" class="link" v-if="edit.size || edit.accent"
        @click="editWord(shown, { reset: true })">Reset</button>
    </div>
    <!-- No word selected: the one under the pointer is shown, or the most used one -->
    <div class="word-actions" v-else-if="store.corpus">
      <template v-if="store.edits.length">
        <span>{{ store.edits.length }} {{ store.edits.length === 1 ? 'word' : 'words' }} changed</span>
        <button type="button" class="link" @click="resetEdits">Reset all</button>
      </template>
      <template v-else>
        <span class="wide-only">Click a word to resize, color or remove it.</span>
        <span class="narrow-only">Tap a word to resize, color or remove it.</span>
      </template>
    </div>
    <div class="word-actions" v-else></div>
    <!-- Always ten lines tall, so that nothing below moves when the word changes -->
    <ol class="lines" v-if="word">
      <li v-for="n in 10" :key="n" class="line" :title="lines[n - 1] ? lines[n - 1].text : null">
        <!-- A line that was read somewhere a browser can go is a link to that place -->
        <component :is="lines[n - 1].link ? 'a' : 'div'" v-if="lines[n - 1]" class="line-parts"
          :class="{ plain: !lines[n - 1].word }" :href="lines[n - 1].link" :target="lines[n - 1].link ? '_blank' : null"
          :rel="lines[n - 1].link ? 'noopener' : null">
          <span class="before"><span>{{ lines[n - 1].before }}</span></span>
          <mark>{{ lines[n - 1].word }}</mark>
          <span class="after">{{ lines[n - 1].after }}</span>
          <span class="times">{{ lines[n - 1].times }}</span>
        </component>
      </li>
    </ol>
    <div class="lines" v-else></div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { store, selectWord, editWord, resetEdits } from '../state/store.js';
import { editOf, SIZE_STEPS } from '../lib/edits.js';
import { cutAtWord } from '../lib/corpus.js';

// The selected word; with none selected, the word under the pointer, or else the most used
// one: the column always shows how a word is used
const picked = computed(() => !!store.corpus && store.selected >= 0);
const shown = computed(() => {
  if (!store.corpus || store.corpus.words.length === 0) return -1;
  if (store.selected >= 0) return store.selected;
  return store.hovered >= 0 && store.hovered < store.corpus.words.length ? store.hovered : 0;
});
const word = computed(() => (shown.value >= 0 ? store.corpus.words[shown.value] : null));
// What the maker changed about the word
const edit = computed(() => editOf(store.edits, word.value ? word.value.text : ''));
// "1 time", "2 times"
const unit = computed(() => {
  if (!store.corpus || !word.value) return '';
  return word.value.weight === 1 ? store.corpus.unit.replace(/s$/, '') : store.corpus.unit;
});

// Every line is cut at the word, so that the word stands in one column down the lines
const lines = computed(() => {
  if (!word.value) return [];
  return word.value.lines.map(([text, count, link]) => {
    const parts = cutAtWord(text, word.value.text);
    return {
      text,
      link: link || null,
      before: parts.before,
      word: parts.word,
      after: parts.after,
      // A line of the visitor's own text is mostly there once: no need to say so ten times
      times: count > 1 || store.corpus.unit === 'uses' ? count.toLocaleString('en-US') : ''
    };
  });
});
</script>
