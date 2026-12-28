// Folders for the files that the live test has the app save (the part `files` in checks.mjs), all of them in one folder of the
// test's own, and what is in them afterwards.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EVERYBODY = '*S-1-1-0', NEW_FILES = '(WD)';   // (icacls: the group whatever the language, and the right to add a file)

// What is in a file, a character for each byte, so that two texts are the same only when the bytes are. Null when there is none.
export function bytesOf(file) {
  try { return fs.readFileSync(file, 'latin1'); } catch { return null; }
}

// The files in a folder. None when it isn't there or can't be read.
function filesIn(folder) {
  try { return fs.readdirSync(folder, { withFileTypes: true }).filter(one => one.isFile()).map(one => one.name).sort(); } catch { return []; }
}

// `base`: the folder that all of them go into. `documents`: somebody's own documents, when one file may be saved there for a
// moment, else null. `usual`: somebody's own folders, where a file can end up that doesn't go where it should. Only the names in
// them are read.
export function placesIn(base, { documents = null, usual = [] } = {}) {
  const locked = new Set(), strange = `companions-live-test-${process.pid}.companion.json`;
  const were = new Map();                    // folder -> the names of the files that were in it before the test saved any
  const remember = folder => { if (!were.has(folder)) were.set(folder, new Set(filesIn(folder))); };
  usual.forEach(remember);
  const allow = folder => {
    if (process.platform === 'win32') execFileSync('icacls', [folder, '/remove:d', EVERYBODY], { stdio: 'ignore' });
    else fs.chmodSync(folder, 0o755);
  };
  const places = {
    // { folder, name }: a file with that name is nobody's. Null when there is no such folder, or when it is there already.
    documents: documents && fs.existsSync(documents) && !fs.existsSync(path.join(documents, strange)) ? { folder: documents, name: strange } : null,
    // An empty folder.
    fresh(name) {
      const folder = path.join(base, name);
      fs.mkdirSync(base, { recursive: true });
      fs.mkdirSync(folder);
      return folder;
    },
    names: folder => fs.readdirSync(folder).sort(),
    read: (folder, name) => bytesOf(path.join(folder, name)),
    write: (folder, name, text) => fs.writeFileSync(path.join(folder, name), text, 'latin1'),
    // Whether a new file can be put into that folder, tried with one that is gone afterwards. (On Windows another program tries
    // it. Node opens every file as a backup program does, and one that was started from Git's shell by an administrator may do
    // that anywhere. The app opens its files as any program does.)
    takesNew(folder) {
      const probe = path.join(folder, 'probe');
      try {
        if (process.platform === 'win32') execFileSync('cmd.exe', ['/d', '/c', `type nul > "${probe}"`], { stdio: 'ignore', windowsVerbatimArguments: true });
        else fs.writeFileSync(probe, '');
      } catch { return false; }
      fs.rmSync(probe);
      return true;
    },
    // From here on nothing new can be written into that folder. The files in it can still be written to. Returns
    // whether it is so: the system's administrator may write anywhere on a Mac.
    lock(folder) {
      locked.add(folder);
      if (process.platform === 'win32') execFileSync('icacls', [folder, '/deny', `${EVERYBODY}:${NEW_FILES}`], { stdio: 'ignore' });
      else fs.chmodSync(folder, 0o555);
      return !places.takesNew(folder);
    },
    unlock(folder) { if (locked.delete(folder)) allow(folder); },
    // The system's window shows that folder. It counts as one of the usual ones from then on, when it is a whole path (it can
    // be a name only) and none of the test's own.
    opensIn(folder) { if (path.isAbsolute(folder) && !`${folder}${path.sep}`.startsWith(base + path.sep)) remember(folder); },
    lookedIn: () => [...were.keys()],
    // The files in the usual folders that weren't there before and whose name begins with one of `starts`: { folder, name }.
    strays: starts => [...were].flatMap(([folder, names]) => filesIn(folder).filter(name => !names.has(name) && starts.some(start => name.startsWith(start))).map(name => ({ folder, name }))),
    // Takes them away, and returns where they were.
    clearStrays: starts => places.strays(starts).map(({ folder, name }) => {
      const file = path.join(folder, name);
      fs.rmSync(file, { force: true, maxRetries: 5, retryDelay: 200 });
      return file;
    }),
    // Nothing stays outside the test's folder, not even what an app that is gone left half written (`.companions-<its
    // process>-<number>.tmp`, src-tauri/src/save_as.rs), and nothing in it stays locked.
    clearDocuments(app) {
      if (!places.documents) return;
      const { folder, name } = places.documents;
      for (const one of fs.readdirSync(folder)) if (one === name || one.startsWith(`.companions-${app}-`)) fs.rmSync(path.join(folder, one), { force: true });
    },
    end() { for (const folder of [...locked]) places.unlock(folder); },
  };
  return places;
}
