// What a page's script brings with it, read from the sources.
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url), read = file => readFileSync(new URL(file, root), 'utf8');

// The files a script imports with its first lines, and what those import, itself too. Not what it asks for later with
// import(). (The app's build puts desktop/app beside engine/ and runtime/: desktop/scripts/stage.mjs.)
export function importedBy(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, from] of read(file).matchAll(/^(?:import|export)\b[^'"\n(]*(?:\bfrom )?['"](\.[^'"\n]+\.js)['"]/gm)) {
    importedBy(new URL(from, new URL(file, root)).href.slice(root.href.length).replace(/^desktop\/(?!app\/)/, ''), seen);
  }
  return seen;
}
// The scripts in a folder that make a runtime.
export const makersOf = folder => readdirSync(new URL(folder, root)).filter(name => name.endsWith('.js')).map(name => `${folder}/${name}`)
  .filter(file => /^import \{[^}]*\bcreateRuntime\b/m.test(read(file)));
