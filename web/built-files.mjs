// A build writes its folder again each time, and nearly always the same as before. What holds the same already is left
// alone, so that a build costs the disk only what changed. What is in the files decides, never their names or times:
// a file somebody changed, or a build that was stopped while it wrote, is put right.
import fs from 'node:fs/promises';
import path from 'node:path';

// Writes the file, and its folder where there is none. false: it held the same already.
export async function put(file, contents) {
  const data = Buffer.from(contents), old = await fs.stat(file).catch(() => null);
  if (old?.isFile() && old.size === data.length && data.equals(await fs.readFile(file))) return false;
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, data);
  return true;
}

// Takes everything out of the folder but these files (whole paths), and folders none of them is in. Before the new ones are written:
// where a disk takes a.js and A.js for one file, a new one would otherwise go with the old name.
export async function keepOnly(folder, files) {
  const kept = new Set();
  for (let file of files) for (file = path.resolve(file); !kept.has(file) && file !== path.dirname(file); file = path.dirname(file)) kept.add(file);
  async function clear(dir) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(error => { if (error.code === 'ENOENT') return []; throw error; })) {
      const at = path.join(dir, entry.name);
      if (!kept.has(at)) await fs.rm(at, { recursive: true });
      else if (entry.isDirectory()) await clear(at);
    }
  }
  await clear(path.resolve(folder));
}
