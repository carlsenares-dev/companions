// Every file in engine/abilities/ loads without a browser, every ability has a label for the menu, and
// every import names a file that is there. Run it after adding, renaming or deleting an ability:
//   node --test tools/abilities.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = fileURLToPath(new URL('../engine/abilities/', import.meta.url));
const files = (await readdir(DIR)).filter(f => f.endsWith('.js')).sort();

// Some modules make a canvas while they load.
const noCanvas = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {} }) });
globalThis.document ??= { createElement: noCanvas };
globalThis.window ??= { devicePixelRatio: 1 };

const IMPORTS = [
  /^\s*(?:import|export)\b[^;'"]*?\bfrom\s*['"]([^'"]+)['"]/gm,   // import ... from '...', export ... from '...'
  /^\s*import\s*['"]([^'"]+)['"]/gm,                              // import '...'
  /\bimport\(\s*['"]([^'"]+)['"]/g,                               // import('...')
];
const importsOf = code => IMPORTS.flatMap(re => [...code.matchAll(re)].map(m => m[1]));

// The names in a folder as they are written: macOS and Windows would also find a file whose upper and
// lower case is different, the website's server wouldn't.
const folders = new Map();
async function isThere(file) {
  const dir = path.dirname(file);
  if (!folders.has(dir)) folders.set(dir, new Set(await readdir(dir).catch(() => [])));
  return folders.get(dir).has(path.basename(file));
}

test('every ability imports only files that exist', async () => {
  assert.ok(files.length > 0, 'no ability files found');
  const wrong = [];
  for (const f of files) {
    for (const from of importsOf(await readFile(path.join(DIR, f), 'utf8'))) {
      if (!from.startsWith('.') || !await isThere(path.resolve(DIR, from))) wrong.push(`${f}: ${from}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('every ability loads and has a label', async () => {
  const wrong = [];
  for (const f of files) {
    try {
      const module = await import(pathToFileURL(path.join(DIR, f)).href);
      const { default: ability } = module;
      if (ability) {
        if (typeof ability.label !== 'string' || !ability.label.trim()) wrong.push(`${f}: no label`);
      } else if (!Object.keys(module).length) wrong.push(`${f}: exports nothing`);   // (a helper has no default export)
    } catch (e) {
      wrong.push(`${f}: ${e.message}`);
    }
  }
  assert.deepEqual(wrong, []);
});

// A word the menu's big picture doesn't know would be left out there without a sound, and the move would come to nothing in it.
const NEEDS = ['up', 'down', 'sky', 'ledge', 'floor', 'across', 'bare', 'kin', 'fits'];
test('what a move says it needs is said in words the menu’s big picture knows', async () => {
  const wrong = [];
  let asked = 0;
  for (const f of files) {
    const { needs } = (await import(pathToFileURL(path.join(DIR, f)).href)).default ?? {};
    if (!needs || typeof needs === 'function') continue;     // (one that works it out from who plays it: scene-show.test.mjs plays it)
    asked++;
    const words = Object.keys(needs);
    if (!words.length) wrong.push(`${f}: nothing`);
    wrong.push(...words.filter(word => !NEEDS.includes(word)).map(word => `${f}: ${word}`));
  }
  assert.ok(asked >= 7, `only ${asked} of them say it`);
  assert.deepEqual(wrong, []);
});
