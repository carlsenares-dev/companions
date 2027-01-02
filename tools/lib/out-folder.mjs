// A folder for a tool's output (`--out`), emptied before each run without ever deleting what someone
// else put there.
import fs from 'node:fs';
import path from 'node:path';

// (Its name starts with a dot: uploads of the folder leave it out.)
const MARK = '.companions-output';

// Makes the folder, or empties it when a tool of this repository made it. Throws when there is
// anything else in it. Returns its full path. `keep`: what such a tool left in it stays, for one that goes on there.
export function freshFolder(folder, { keep = false } = {}) {
  const dir = path.resolve(folder);
  if (fs.existsSync(dir)) {
    if (!fs.statSync(dir).isDirectory()) throw new Error(`${dir} is a file. Name a new or an empty folder.`);
    const inside = fs.readdirSync(dir);
    if (inside.length && !inside.includes(MARK)) throw new Error(`${dir} has files in it that this tool did not make. Name a new or an empty folder.`);
    if (!keep) for (const name of inside) if (name !== MARK) fs.rmSync(path.join(dir, name), { recursive: true, force: true });
  }
  fs.mkdirSync(dir, { recursive: true });
  // (Only where there is none: what lies there under that name may be a link to somebody's file.)
  if (!fs.lstatSync(path.join(dir, MARK), { throwIfNoEntry: false })) fs.writeFileSync(path.join(dir, MARK), 'A tool of the Companions repository made this folder. It deletes everything in it when it runs again.\n', { flag: 'wx' });
  return dir;
}
