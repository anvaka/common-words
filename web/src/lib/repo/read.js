// Reads a repository and counts its words. There are three things to read, and each is
// read only when someone asks for it:
//
// - its pictures, the likeliest of them: one can be the shape of the cloud;
// - its files as they are now, which give the words of its code and of its documentation.
//   The words of the code come twice: all of them, and without the ones that are common
//   in code (see commonCodeWords.js), which are much the same in every repository;
// - its newest commits, which give the words of their messages, and the people who wrote
//   them.
//
// Where the repository is makes no difference here. It is read from a source, which is
// one on GitHub (github.js) or a folder of this computer (disk.js):
//
//   head()                     -> {oid, branch}: the newest commit
//   files(head)                -> [{path, oid}]: the files of that commit, without contents
//   blobs(oids, limits, share) -> [{oid, data}]: the contents of some of them; `limits` is
//                                 {about, within}: about how many bytes they are, and how
//                                 many milliseconds there are; `share` hears how far it is
//   commits(head, limits, n)   -> {list, whole}: the commits from the newest back; `limits`
//                                 is {enough, within}. null where there is no history.
//   links                      -> {file(commit, path), commit(oid)}: where on the web each
//                                 can be seen; null where nowhere
//
// A large repository is read in part: its files in the order of their names in git, which
// is as good as chance, until there is enough text or enough time has passed.

import { wordCounter } from '../count.js';
import { proseWords, linesOf, MAX_WORDS, LINES_PER_WORD } from '../corpus.js';
import { commonWords } from '../commonWords.js';
import { commonInCode } from '../commonCodeWords.js';
import { kindOf, mainLanguage, picturesOf, codeWords, isBinary, proseOf, withoutAddresses, LINE_AT_MOST } from './files.js';

// How much text is enough, in bytes: more of it does not change which words are used most
const ENOUGH = { code: 24e6, docs: 6e6 };
// How much text is asked for at once; the first time a little, to learn how large the
// files are
const BATCH = 6e6, FIRST_BATCH = 1.5e6;
// Files are read for this long, in milliseconds
const PATIENCE = 20000;
// How many commits are enough, and how long they are waited for
const COMMITS = { enough: 20000, within: 10000 };
// How many pictures are read, about how many bytes they are, and how long they are waited for
const PICTURES = { most: 20, about: 6e6, within: 8000 };
// A place in a file as one number: the file's, then the line's
const LINES = 1048576;

const utf8 = new TextDecoder();
const count = (n) => n.toLocaleString('en-US');

/**
 * The words of the files of the repository that is called `name`, read from `source`.
 * `tell` hears how it goes: ({text, share, path}, now), `share` from 0 to 1, or null while
 * nobody knows; `now` for news that must not wait. Resolves to
 * {branch, commit, facts, readings: {code, uncommon, docs}}, each reading a corpus (see
 * corpus.js), or null when the repository has nothing of the kind. `uncommon` is the code
 * without its common words.
 */
export async function readFiles(source, name, tell = () => {}) {
  tell({ text: 'Looking at what is in it', share: null, path: '' }, true);
  const head = await source.head();
  const files = await source.files(head.oid);

  // Every file that will be read, once: the same content under two names is one text
  const byOid = new Map();
  for (const file of files) {
    const kind = kindOf(file.path);
    if (kind && !byOid.has(file.oid)) byOid.set(file.oid, { path: file.path, oid: file.oid, kind });
  }
  const queues = { code: [], docs: [] };
  for (const file of byOid.values()) queues[file.kind.docs ? 'docs' : 'code'].push(file);
  for (const queue of Object.values(queues)) queue.sort((a, b) => (a.oid < b.oid ? -1 : 1));
  const all = { code: queues.code.length, docs: queues.docs.length };
  const read = { code: { files: 0, bytes: 0 }, docs: { files: 0, bytes: 0 } };
  const started = performance.now();
  // How far it is: all the files, enough text or all the time, whichever comes first
  const news = (files, path, now) => tell({
    text: `${count(files)} of ${count(all.code + all.docs)} files`,
    share: Math.min(1, Math.max(files / (all.code + all.docs || 1), read.code.bytes / ENOUGH.code, (performance.now() - started) / PATIENCE)),
    path
  }, now);
  news(0, '', true);

  const code = wordCounter({ wordsOf: codeWords });
  const docs = wordCounter({ wordsOf: proseWords, fold: true, skip: commonWords, once: true });
  const codePaths = [], docPaths = [];

  function take(file, bytes) {
    const part = file.kind.docs ? 'docs' : 'code';
    read[part].files++;
    read[part].bytes += bytes.length;
    if (isBinary(bytes)) return;
    const text = utf8.decode(bytes);
    if (file.kind.docs) {
      const n = docPaths.push(file.path) - 1;
      for (const line of linesOf(proseOf(text))) docs.line(line, n);
      return;
    }
    const n = codePaths.push(file.path) - 1;
    let number = 0;
    for (const raw of text.split('\n')) {
      number++;
      const line = raw.trim();
      if (line && line.length <= LINE_AT_MOST) code.line(line, n * LINES + number);
    }
  }

  let room = FIRST_BATCH;
  for (;;) {
    const left = PATIENCE - (performance.now() - started);
    if (left <= 0) break;
    const batch = [];
    for (const part of ['docs', 'code']) {
      const queue = queues[part], missing = ENOUGH[part] - read[part].bytes;
      if (missing <= 0) queue.length = 0;
      if (queue.length === 0) continue;
      // How large a file is shows only when it arrives: the ones that came say what to expect
      const size = read[part].files ? Math.max(200, read[part].bytes / read[part].files) : 6000;
      // The documentation gets a quarter of the room, the code the rest
      const bytes = Math.min(missing, part === 'docs' ? room / 4 : room);
      batch.push(...queue.splice(0, Math.max(1, Math.ceil(bytes / size))));
    }
    if (batch.length === 0) break;
    const before = read.code.files + read.docs.files;
    // While they are on their way, the count moves with them
    const blobs = await source.blobs(batch.map((file) => file.oid), { about: room, within: left }, (share) => {
      news(before + Math.round(batch.length * share * 0.9), batch[Math.floor((batch.length - 1) * share)].path);
    });
    for (const blob of blobs) {
      const file = byOid.get(blob.oid);
      if (file) take(file, blob.data);
    }
    room = BATCH;
    news(read.code.files + read.docs.files, batch[batch.length - 1].path, true);
  }
  tell({ text: 'Counting the words', share: 1, path: '' }, true);

  const links = source.links;
  const paths = files.map((file) => file.path);
  const facts = {
    files: files.length,
    language: mainLanguage(paths, name),
    pictures: picturesOf(paths, name).length,
    code: { files: read.code.files, of: all.code },
    docs: { files: read.docs.files, of: all.docs }
  };
  // What was read: all of it, or a part
  const from = (part, files, whole) => (read[part].files < all[part]
    ? `${count(read[part].files)} of the ${count(all[part])} ${files} of ${name}`
    : `the ${whole} of ${name}`);
  const lineOfCode = links && ((place) => `${links.file(head.oid, codePaths[Math.floor(place / LINES)])}#L${place % LINES}`);
  const readings = {
    code: corpusOf(code, name, 'uses', lineOfCode, (n) => ({
      caption: `The ${n} most used words in ${from('code', 'files of code', 'code')}, sized by use`,
      shortCaption: `Words of the code of ${name}`
    })),
    uncommon: corpusOf(code, name, 'uses', lineOfCode, (n) => ({
      caption: `The ${n} most used words in ${from('code', 'files of code', 'code')}, without the words common in code`,
      shortCaption: `Words of the code of ${name}`
    }), commonInCode),
    docs: corpusOf(docs, name, 'times', links && ((n) => links.file(head.oid, docPaths[n])), (n) => ({
      caption: `The ${n} most used words in ${from('docs', 'files of documentation', 'documentation')}`,
      shortCaption: `Words of the documentation of ${name}`
    }))
  };
  // Where there is no history, that is known now: nobody has to ask for it to find out
  if (!source.commits) Object.assign(readings, { log: null, people: null });
  return { branch: head.branch, commit: head.oid, facts, readings };
}

/**
 * The words of the newest commits of the repository, and the people who wrote them.
 * Resolves to {branch, commit, facts, readings: {log, people}}.
 */
export async function readHistory(source, name, tell = () => {}) {
  tell({ text: 'Reading the commits', share: null, path: '' }, true);
  const head = await source.head();
  // The list of files says what the repository is written in
  const listing = source.files(head.oid);
  if (!source.commits) {
    const files = await listing;
    return {
      branch: head.branch,
      commit: head.oid,
      facts: { files: files.length, language: mainLanguage(files.map((file) => file.path), name), pictures: picturesOf(files.map((file) => file.path), name).length },
      readings: { log: null, people: null }
    };
  }
  const [{ list, whole }, files] = await Promise.all([
    source.commits(head.oid, COMMITS, (n) => tell({ text: `${count(n)} commits`, share: null, path: '' })),
    listing
  ]);
  tell({ text: `${count(list.length)} commits`, share: 1, path: '' }, true);
  // The newest first
  list.sort((a, b) => b.author.time - a.author.time);

  const log = wordCounter({ wordsOf: proseWords, fold: true, skip: commonWords, once: true });
  // One person writes under several names and addresses. Whoever shares a name or an
  // address with someone is that someone: each name and each address leads to its person.
  const leads = new Map();
  const personOf = (key) => {
    let at = key;
    while (leads.get(at) !== at) at = leads.get(at);
    leads.set(key, at);
    return at;
  };
  const authors = [];
  let written = 0;
  list.forEach((commit, n) => {
    // A commit that joins two branches says so in words that git wrote
    if (commit.parents.length > 1) return;
    written++;
    for (const line of messageLines(commit.message)) log.line(line, n);
    const { name: who, email } = commit.author;
    const keys = [who && 'name ' + who.toLowerCase(), email && 'mail ' + email.toLowerCase()].filter(Boolean);
    if (keys.length === 0) return;
    for (const key of keys) if (!leads.has(key)) leads.set(key, key);
    if (keys.length === 2) leads.set(personOf(keys[1]), personOf(keys[0]));
    authors.push({ key: keys[0], who: who || email.split('@')[0], n });
  });
  // person -> {count, forms: how the name is written -> count, commits: the newest ones}
  const people = new Map();
  for (const { key, who, n } of authors) {
    const lead = personOf(key);
    let person = people.get(lead);
    if (!person) people.set(lead, person = { count: 0, forms: new Map(), commits: [] });
    person.count++;
    person.forms.set(who, (person.forms.get(who) || 0) + 1);
    if (person.commits.length < LINES_PER_WORD) person.commits.push(n);
  }

  const link = source.links ? (n) => source.links.commit(list[n].oid) : () => undefined;
  const subject = (n) => list[n].message.trim().split('\n')[0].trim();
  const which = whole ? `the ${count(written)} commits` : `the last ${count(written)} commits`;
  const names = [...people.values()].sort((a, b) => b.count - a.count).slice(0, MAX_WORDS).map((person) => {
    let text = '', best = 0;
    for (const [form, times] of person.forms) if (times > best) { best = times; text = form; }
    return { text, weight: person.count, lines: person.commits.map((n) => [subject(n), 1, link(n)]) };
  });
  const everyone = names.length === people.size;
  return {
    branch: head.branch,
    commit: head.oid,
    facts: {
      files: files.length,
      language: mainLanguage(files.map((file) => file.path), name),
      pictures: picturesOf(files.map((file) => file.path), name).length,
      commits: written,
      wholeHistory: whole,
      people: people.size
    },
    readings: {
      log: corpusOf(log, name, 'times', link, (n) => ({
        caption: `The ${n} most used words in the messages of ${which} to ${name}`,
        shortCaption: `Words of the commit messages of ${name}`
      })),
      people: names.length === 0 ? null : {
        title: name,
        unit: 'commits',
        caption: `The ${everyone ? '' : count(names.length) + ' most active of the '}${count(people.size)} ` +
          `${people.size === 1 ? 'person' : 'people'} who wrote ${which} to ${name}, sized by commits`,
        shortCaption: `The people who wrote ${name}`,
        words: names,
        total: written,
        different: people.size
      }
    }
  };
}

/**
 * The likeliest pictures of the repository (see picturesOf in files.js). Resolves to
 * {pictures: [{path, data}], of}: the bytes of each that arrived, and how many pictures
 * the repository has in all.
 */
export async function readPictures(source, name) {
  const head = await source.head();
  const files = await source.files(head.oid);
  const oidOf = new Map(files.map((file) => [file.path, file.oid]));
  const all = picturesOf(files.map((file) => file.path), name);
  // The same picture under two names is one picture
  const wanted = new Map();
  for (const path of all) {
    if (!wanted.has(oidOf.get(path))) wanted.set(oidOf.get(path), path);
    if (wanted.size === PICTURES.most) break;
  }
  if (wanted.size === 0) return { pictures: [], of: 0 };
  const blobs = await source.blobs([...wanted.keys()], { about: PICTURES.about, within: PICTURES.within }, () => {});
  const data = new Map(blobs.map((blob) => [blob.oid, blob.data]));
  const pictures = [];
  for (const [oid, path] of wanted) if (data.has(oid)) pictures.push({ path, data: data.get(oid) });
  return { pictures, of: all.length };
}

// The lines of a commit message that its author wrote: the lines git and its tools put
// under it (Signed-off-by: …) are left out
function messageLines(message) {
  const paragraphs = message.replace(/\r/g, '').trim().split(/\n{2,}/);
  const last = paragraphs[paragraphs.length - 1];
  if (paragraphs.length > 1 && last.split('\n').every((line) => /^[A-Za-z][\w-]*: \S|^\(cherry picked from /.test(line))) {
    paragraphs.pop();
  }
  return linesOf(withoutAddresses(paragraphs.join('\n')));
}

// `link` gives where a line is from as an address on the web; null: there is none.
// `without` is words to leave out, where the counter does not say which.
function corpusOf(counter, title, unit, link, captions, without) {
  const { words, total, different } = counter.result(MAX_WORDS, LINES_PER_WORD, without);
  if (words.length === 0) return null;
  for (const word of words) word.lines = word.lines.map(([line, times, place]) => (link ? [line, times, link(place)] : [line, times]));
  return Object.assign({ title, unit, words, total, different }, captions(count(words.length)));
}
