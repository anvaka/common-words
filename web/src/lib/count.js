// Counts the words of lines of text, and finds for each of the most used words the lines it
// is used in most. A visitor's own text and everything that is read of a repository are
// counted here.
//
// Equal lines are kept once, with how many times they came. The words are counted when
// everything has been read, once for each different line: a text of many equal lines (code
// has many) costs little.

/**
 * `wordsOf(line)` gives the words of a line as they are written. With `fold`, upper and
 * lower case count as one word, shown the way it is written most often. `skip` is a set of
 * words (in lower case) to leave out. With `once`, a line that is written again adds no
 * words: it is the same thing said again (a heading that every page has), not more of it.
 */
export function wordCounter({ wordsOf, fold = false, skip = null, once = false }) {
  // line -> its place in `times` and `sources`
  const places = new Map();
  const times = [], sources = [];
  const keyOf = fold ? (form) => form.toLowerCase() : (form) => form;
  // word -> {count, forms: how it is written -> count}, of every word there is. Counted
  // once for all the answers that are asked for.
  let counts = null;

  function counted() {
    if (counts) return counts;
    counts = new Map();
    for (const [line, place] of places) {
      const weight = once ? 1 : times[place];
      for (const form of wordsOf(line)) {
        const key = keyOf(form);
        let entry = counts.get(key);
        if (!entry) counts.set(key, entry = { count: 0, forms: fold ? new Map() : null });
        entry.count += weight;
        if (fold) entry.forms.set(form, (entry.forms.get(form) || 0) + weight);
      }
    }
    return counts;
  }

  return {
    /** One line. `source` says where it is from; of equal lines the first one's is kept. */
    line(text, source = 0) {
      const place = places.get(text);
      if (place === undefined) {
        places.set(text, times.length);
        times.push(1);
        sources.push(source);
      } else {
        times[place]++;
      }
      counts = null;
    },

    /**
     * {words, total, different}: the `most` most used words, the most used first, each
     * {text, weight, lines: [[line, times, source], ...]} with its `linesPerWord` most
     * written lines; how many words were counted, and how many different ones. `without`
     * is the words to leave out this time, where they are not the ones of `skip`: the same
     * lines can be asked about with and without them.
     */
    result(most, linesPerWord, without = skip) {
      const kept = [];
      let total = 0;
      for (const entry of counted()) {
        if (without && without.has(entry[0])) continue;
        kept.push(entry);
        total += entry[1].count;
      }
      const different = kept.length;
      const top = kept.sort((a, b) => b[1].count - a[1].count || (a[0] < b[0] ? -1 : 1)).slice(0, most);
      const words = new Map();
      for (const [key, entry] of top) {
        let text = key, best = 0;
        if (fold) for (const [form, count] of entry.forms) if (count > best) { best = count; text = form; }
        words.set(key, { text, weight: entry.count, lines: [] });
      }

      const keepBest = (lines) => {
        // Array.sort is stable: lines written equally often stay in the order they came
        lines.sort((a, b) => b[1] - a[1]);
        if (lines.length > linesPerWord) lines.length = linesPerWord;
      };
      const seen = new Set();
      for (const [line, place] of places) {
        seen.clear();
        for (const form of wordsOf(line)) {
          const key = keyOf(form);
          if (seen.has(key)) continue;
          seen.add(key);
          const word = words.get(key);
          if (!word) continue;
          word.lines.push([line, times[place], sources[place]]);
          if (word.lines.length > 64) keepBest(word.lines);
        }
      }
      for (const word of words.values()) keepBest(word.lines);
      return { words: [...words.values()], total, different };
    }
  };
}
