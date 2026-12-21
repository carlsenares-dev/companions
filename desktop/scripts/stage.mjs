// Copies the web code the app serves into desktop/dist/, keeping the repository's layout so the
// ES module imports and engine/designs.js's fetches work unchanged:
//   runtime/ engine/ ui/ companions/ i18n/ from the repository root, and desktop/app/ as dist/app/.
// i18n/ holds the languages' tables (app/languages.js); it may not exist yet (English needs none).
// Plain Node, no dependencies. Run by `npm run dev` and `npm run build` (tauri.conf.json).

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(desktop, '..');
const dist = join(desktop, 'dist');

const sources = [
  [join(repo, 'runtime'), 'runtime'],
  [join(repo, 'engine'), 'engine'],
  [join(repo, 'ui'), 'ui'],
  [join(repo, 'companions'), 'companions'],
  [join(repo, 'i18n'), 'i18n', { optional: true }],
  [join(desktop, 'app'), 'app'],
];

// Only what the pages load: no notes, caches or editor files, nor the translators' i18n/source/
// (tools/strings.mjs).
const translators = join(repo, 'i18n', 'source');
const served = path => {
  const name = basename(path);
  return !name.startsWith('.') && name !== '__pycache__' && !/\.(md|pyc)$/i.test(name) && resolve(path) !== translators;
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
const copied = [];
for (const [from, to, { optional = false } = {}] of sources) {
  if (!existsSync(from)) {
    if (optional) continue;
    throw new Error(`stage: missing ${from}`);
  }
  cpSync(from, join(dist, to), { recursive: true, filter: served });
  copied.push(to + '/');
}
// Overlays can list everyone without fetching everyone's drawing and abilities.
const ids = JSON.parse(readFileSync(join(repo, 'companions/index.json'), 'utf8'));
const catalog = ids.map(id => {
  const { name, group } = JSON.parse(readFileSync(join(repo, 'companions', id, 'design.json'), 'utf8'));
  return { id, name, group: group || 'Others' };
});
writeFileSync(join(dist, 'companions/catalog.json'), JSON.stringify(catalog));
console.log(`stage: copied ${copied.join(' ')} into ${dist}`);
