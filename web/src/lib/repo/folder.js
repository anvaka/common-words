// A folder of this computer that the visitor gave the page: dropped on it, or chosen. The
// page looks into it here and hands what it found to the reader (see disk.js). Nothing of
// it is sent anywhere.
//
// A folder with a .git in it is a repository, and is read from there: the files of its
// newest commit, and its history. Any other folder is read as the files that are in it.
//
// Browsers have two ways to give a page a folder. Both are read as a `directory`:
// {name, directory, list(), file()}, where list() resolves to what is in it (each one like
// it) and file() to the File of one that is not a directory.

import { kindOf, isRead } from './files.js';

// A folder with more in it than this is not looked through to its end
const LOOK_AT_MOST = 300000;

/** The folder among what was dropped, as a directory; null when no folder was dropped */
export function droppedFolder(dataTransfer) {
  for (const item of dataTransfer.items || []) {
    const entry = item.kind === 'file' && item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
    if (entry && entry.isDirectory) return ofEntry(entry);
  }
  return null;
}

/** Whether this browser lets a visitor choose a folder (all of them let one be dropped) */
export const canChooseFolder = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

/** The folder the visitor chooses, as a directory; null when they choose none */
export async function chooseFolder() {
  try {
    return ofHandle(await window.showDirectoryPicker());
  } catch {
    return null;
  }
}

function ofEntry(entry) {
  return {
    name: entry.name,
    directory: entry.isDirectory,
    file: () => new Promise((resolve, reject) => entry.file(resolve, reject)),
    async list() {
      const reader = entry.createReader(), all = [];
      // A browser gives the entries a few at a time, and none when there are no more
      for (;;) {
        const some = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        if (some.length === 0) return all;
        for (const one of some) all.push(ofEntry(one));
      }
    }
  };
}

function ofHandle(handle) {
  return {
    name: handle.name,
    directory: handle.kind === 'directory',
    file: () => handle.getFile(),
    async list() {
      const all = [];
      for await (const one of handle.values()) all.push(ofHandle(one));
      return all;
    }
  };
}

let folders = 0;

/**
 * The folder as something the page can read (see readRepo in index.js): {key, name,
 * contents}. `contents` resolves to what was found in it, for the reader.
 */
export function openFolder(directory) {
  const contents = readFolder(directory);
  // Whoever reads it hears why it could not be looked into
  contents.catch(() => {});
  return { key: 'folder ' + ++folders, name: directory.name.replace(/\.git$/, '') || 'folder', contents };
}

/** What is in the folder: {git: {head, branch, packs, loose}}, or {files: [{path, file}]} */
export async function readFolder(directory) {
  const top = await directory.list();
  const named = (name) => top.find((entry) => entry.name === name);
  const inside = named('.git');
  // A repository without a working copy is all there is in its folder
  const kept = inside && inside.directory ? await inside.list() : named('HEAD') && named('objects') ? top : null;
  const git = kept && await readGit(kept);
  if (git) return { git };

  const waiting = [];
  let looked = 0;
  await (async function walk(entries, under) {
    for (const entry of entries) {
      if (++looked > LOOK_AT_MOST) return;
      const path = under + entry.name;
      if (!entry.directory) {
        if (kindOf(path)) waiting.push(entry.file().then((file) => ({ path, file })));
      } else if (isRead(path)) {
        await walk(await entry.list(), path + '/');
      }
    }
  })(top, '');
  return { files: await Promise.all(waiting) };
}

// What git keeps: the newest commit, and where the objects are. null when this is not a
// repository that can be read (it has no commit yet, or keeps its branches some other way):
// then the folder is read as files.
async function readGit(kept) {
  const named = (name) => kept.find((entry) => entry.name === name);
  const textOf = async (entry) => (await (await entry.file()).text()).trim();
  const head = named('HEAD'), objects = named('objects');
  if (!head || head.directory || !objects || !objects.directory) return null;

  // HEAD names a commit, or the branch whose newest commit it is
  let oid = await textOf(head), branch = '';
  const ref = /^ref: (\S+)/.exec(oid);
  if (ref) {
    branch = ref[1].replace(/^refs\/heads\//, '');
    oid = await (async () => {
      // A branch is a file of its own, or a line in the file of all of them
      let list = kept, entry = null;
      for (const name of ref[1].split('/')) {
        entry = list && list.find((one) => one.name === name);
        if (!entry) break;
        list = entry.directory ? await entry.list() : null;
      }
      if (entry && !entry.directory) return textOf(entry);
      const packed = named('packed-refs');
      const line = packed && (await textOf(packed)).split('\n').find((one) => one.endsWith(' ' + ref[1]));
      return line ? line.split(' ')[0] : '';
    })();
  }
  if (!/^[0-9a-f]{40}$/.test(oid)) return null;

  const loose = new Map(), packs = [], waiting = [];
  await Promise.all((await objects.list()).map(async (entry) => {
    if (!entry.directory) return;
    const files = await entry.list();
    if (/^[0-9a-f]{2}$/.test(entry.name)) {
      // An object that is a file of its own: its name is the directory's and the file's
      for (const one of files) {
        if (/^[0-9a-f]{38}$/.test(one.name)) waiting.push(one.file().then((file) => loose.set(entry.name + one.name, file)));
      }
    } else if (entry.name === 'pack') {
      for (const index of files) {
        const pack = index.name.endsWith('.idx') && files.find((one) => one.name === index.name.slice(0, -4) + '.pack');
        if (pack) waiting.push(Promise.all([index.file(), pack.file()]).then(([index, pack]) => packs.push({ index, pack })));
      }
    }
  }));
  await Promise.all(waiting);
  return { head: oid, branch, packs, loose };
}
