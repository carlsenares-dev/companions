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

// `base`: the folder that all of them go into. `documents`: somebody's own documents, when one file may be saved there for a
// moment, else null.
export function placesIn(base, { documents = null } = {}) {
  const locked = new Set(), strange = `companions-live-test-${process.pid}.companion.json`;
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
    // From here on nothing new can be written into that folder. The files in it can still be written to. Returns
    // whether it is so: the system's administrator may write anywhere on a Mac.
    lock(folder) {
      locked.add(folder);
      if (process.platform === 'win32') execFileSync('icacls', [folder, '/deny', `${EVERYBODY}:${NEW_FILES}`], { stdio: 'ignore' });
      else fs.chmodSync(folder, 0o555);
      const probe = path.join(folder, 'probe');
      try { fs.writeFileSync(probe, ''); } catch { return true; }
      fs.rmSync(probe);
      return false;
    },
    unlock(folder) { if (locked.delete(folder)) allow(folder); },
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
