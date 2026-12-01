// A repository is read off the page's own thread, so that the page stays quick while a few
// megabytes of code are unpacked and counted. One worker reads one thing and is then let go.
//
// It hears {name, part, through, folder}: `part` is 'files', 'history' or 'pictures' (see read.js);
// `folder` is what was found in a folder of this computer (see folder.js), and without one
// the repository `name` is read from GitHub through the proxy at `through`. It says {news}
// while it reads, and at the end {done} with what it read, or {failed, missing}.

import { NoRepository } from '../git/remote.js';
import { github } from './github.js';
import { onDisk } from './disk.js';
import { readFiles, readHistory, readPictures } from './read.js';

self.onmessage = async ({ data }) => {
  // News comes with every piece that arrives: the page hears it a few times a second
  let told = 0;
  const tell = (news, now = false) => {
    const time = performance.now();
    if (!now && time - told < 80) return;
    told = time;
    self.postMessage({ news });
  };
  try {
    const source = data.folder ? onDisk(data.folder) : github(data.name, data.through);
    const read = { history: readHistory, pictures: readPictures }[data.part] || readFiles;
    self.postMessage({ done: await read(source, data.name, tell) });
  } catch (error) {
    self.postMessage({ failed: error.message, missing: error instanceof NoRepository });
  }
};
