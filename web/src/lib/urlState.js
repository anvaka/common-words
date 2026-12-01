// What is shown lives in the address, after the #, so that every view has a link:
// #?lang=js&year=2022&word=length&look=riso. Links of the older site (#?lang=js) keep working.
// Without `word` no word is selected. `look`, `face`, `runs` and
// `deal` say how the cloud is drawn, and `edits` what was changed about single words of a
// language (see lib/edits.js). `card` holds a visitor's own cloud that someone sent (see
// shareLink.js); it is read once and then leaves the address. `panel` says what the column
// is doing: 'edit' (the visitor's own text) or 'save'. `repo` is a repository on GitHub
// (owner/name) whose words are shown, `read` what is read of it (see lib/repo/index.js), and
// `with` is 'common' when the common words of its code are counted too: they are left out
// until someone asks for them. (Older links say `without=common`, which is how it is now.)

const READ = ['lang', 'year', 'word', 'look', 'face', 'runs', 'deal', 'edits', 'card', 'panel', 'repo', 'read', 'with'];
const WRITTEN = READ.filter((key) => key !== 'card');

export function readAddress() {
  const hash = location.hash.replace(/^#\??/, '');
  const values = new URLSearchParams(hash || location.search);
  const address = {};
  for (const key of READ) address[key] = values.get(key);
  return address;
}

/** With `step`, the browser's Back returns to the address before this one */
export function writeAddress(state, step = false) {
  const values = new URLSearchParams();
  for (const key of WRITTEN) {
    const value = state[key];
    if (value === undefined || value === null) continue;
    if (value !== '') values.set(key, value);
  }
  const hash = '#?' + values.toString();
  if (hash === location.hash) return;
  const address = location.pathname + location.search + hash;
  if (step) history.pushState(null, '', address);
  else history.replaceState(null, '', address);
}

export function onAddressChange(listener) {
  window.addEventListener('hashchange', listener);
  window.addEventListener('popstate', listener);
}
