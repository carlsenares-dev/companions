// Copies the web code the app serves into desktop/dist/, keeping the repository's layout so the
// ES module imports and engine/designs.js's fetches work unchanged:
//   runtime/ engine/ ui/ maker/ companions/ i18n/ from the repository root, and desktop/app/ as dist/app/.
// i18n/ holds the languages' tables (app/languages.js); it may not exist yet (English needs none).
// And LICENSES.txt, every license text and credit (tools/licenses.mjs): the settings window shows
// it, and tauri.conf.json also puts it into the installed app as a file of its own.
// Plain Node, no dependencies. Run by `npm run dev` and `npm run build` (tauri.conf.json).
//
//   node scripts/stage.mjs                 into desktop/dist/
//   node scripts/stage.mjs --crates        LICENSES.txt also has the Rust crates in the app
//                                          (crate-licenses.mjs; every build that makes an app)
//   node scripts/stage.mjs --trials        with the part for trying things (app/trials/), as COMPANIONS_TRIALS=1 in the
//                                          environment does: only for a test version, never for what other people get
//                                          (A build with that in its environment also has what is switched on for it in
//                                          the app itself: src-tauri/src/overlay/space.rs.)
//   node scripts/stage.mjs --out <folder>  into another folder, new or empty (tests)

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LICENSES, licenses } from '../../tools/licenses.mjs';
import { crateLicenses } from './crate-licenses.mjs';

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(desktop, '..');
const out = process.argv.indexOf('--out');
const dist = out > 0 ? resolve(process.argv[out + 1]) : join(desktop, 'dist');
const more = process.argv.includes('--crates') ? crateLicenses() : [];
const trials = process.argv.includes('--trials') || process.env.COMPANIONS_TRIALS === '1';
if (out > 0 && existsSync(dist) && readdirSync(dist).length) throw new Error(`stage: ${dist} isn't empty`);

const sources = [
  [join(repo, 'runtime'), 'runtime'],
  [join(repo, 'engine'), 'engine'],
  [join(repo, 'ui'), 'ui'],
  [join(repo, 'maker'), 'maker'],
  [join(repo, 'companions'), 'companions'],
  [join(repo, 'i18n'), 'i18n', { optional: true }],
  [join(desktop, 'app'), 'app'],
];

// Only what the pages load: no notes, caches or editor files, the standalone picker or the translators' i18n/source/
// (tools/strings.mjs).
const omitted = new Set(['i18n/source', 'ui/menu/picker.js', 'ui/menu/css/picker.js', ...(trials ? [] : ['desktop/app/trials'])].map(file => join(repo, file)));
const served = path => {
  const name = basename(path);
  return !name.startsWith('.') && name !== '__pycache__' && !/\.(md|pyc)$/i.test(name) && !omitted.has(resolve(path));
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
if (trials) {
  const file = join(dist, 'app/has-trials.js'), is = readFileSync(file, 'utf8'), on = is.replace('TRIALS = false', 'TRIALS = true');
  if (on === is) throw new Error('stage: app/has-trials.js says it in another way');
  writeFileSync(file, on);
}
writeFileSync(join(dist, LICENSES), licenses({ more }));
console.log(`stage: copied ${copied.join(' ')} into ${dist}${trials ? ', with the part for trying things' : ''}`);
