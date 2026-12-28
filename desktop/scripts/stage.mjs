// Copies the web code the app serves into desktop/dist/, keeping the repository's layout so the
// ES module imports and engine/designs.js's fetches work unchanged:
//   runtime/ engine/ ui/ maker/ companions/ i18n/ from the repository root, and desktop/app/ as dist/app/.
// Of the two settings menus only the one the app shows is there (app/which-menu.js): what only the other one uses isn't.
// i18n/ holds the languages' tables (app/languages.js); it may not exist yet (English needs none).
// And LICENSES.txt, every license text and credit (tools/licenses.mjs): the settings window shows
// it, and tauri.conf.json also puts it into the installed app as a file of its own.
// Plain Node, no dependencies. Run by `npm run dev` and `npm run build` (tauri.conf.json).
//
//   node scripts/stage.mjs                 into desktop/dist/
//   node scripts/stage.mjs --crates        LICENSES.txt also has the Rust crates in the app
//                                          (crate-licenses.mjs; every build that makes an app)
//   node scripts/stage.mjs --out <folder>  into another folder, new or empty (tests)
//   node scripts/stage.mjs --menu old      with the other menu than the one in app/which-menu.js (tests)

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LICENSES, licenses } from '../../tools/licenses.mjs';
import { MENU } from '../app/which-menu.js';
import { crateLicenses } from './crate-licenses.mjs';

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(desktop, '..');
const out = process.argv.indexOf('--out');
const dist = out > 0 ? resolve(process.argv[out + 1]) : join(desktop, 'dist');
const more = process.argv.includes('--crates') ? crateLicenses() : [];
if (out > 0 && existsSync(dist) && readdirSync(dist).length) throw new Error(`stage: ${dist} isn't empty`);
// What a page loads only for one of the two menus, by the word for it.
const MENUS = { new: ['ui/menu-new.js'], old: ['ui/menu-old.js', 'app/old-menu.js', 'app/old-menu.css'] };
const asked = process.argv.indexOf('--menu'), menu = asked > 0 ? process.argv[asked + 1] : MENU;
if (!Object.hasOwn(MENUS, menu)) throw new Error(`stage: there is no menu "${menu}", only ${Object.keys(MENUS).join(' and ')}`);

const sources = [
  [join(repo, 'runtime'), 'runtime'],
  [join(repo, 'engine'), 'engine'],
  [join(repo, 'ui'), 'ui'],
  [join(repo, 'maker'), 'maker'],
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
// The menu it shows, by its word, and none of the files only the other one uses.
const word = join(dist, 'app/which-menu.js'), says = readFileSync(word, 'utf8'), at = `MENU = '${MENU}'`;
if (says.split(at).length !== 2) throw new Error('stage: app/which-menu.js says it another way than it did');
writeFileSync(word, says.replace(at, `MENU = '${menu}'`));
const either = new Set(Object.values(MENUS).flat()), pages = ['app/settings.js', 'app/drops.js', 'app/overlay.js'];
const other = Object.keys(MENUS).filter(one => one !== menu).flatMap(one => MENUS[one]), stays = comesWith([...pages, ...MENUS[menu]]);
// Neither menu uses the website's separate picker.
for (const file of comesWith([...other, 'ui/menu/picker.js'])) if (!stays.has(file) && /^(ui|app)\//.test(file)) rmSync(join(dist, file));
// These files, the ones they import, and so on. (A file that is there for only one of the menus is named above, and not gone through.)
function comesWith(files) {
  const all = new Set(files);
  for (const file of all) {
    if (!file.endsWith('.js')) continue;
    const code = readFileSync(join(dist, file), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const [, , path] of code.matchAll(/\b(?:from|import)\s*\(?\s*(['"])(\.{1,2}\/[^'"]+)\1/g)) {
      const next = posix.join(posix.dirname(file), path);
      if (!either.has(next)) all.add(next);
    }
  }
  return all;
}
// Overlays can list everyone without fetching everyone's drawing and abilities.
const ids = JSON.parse(readFileSync(join(repo, 'companions/index.json'), 'utf8'));
const catalog = ids.map(id => {
  const { name, group } = JSON.parse(readFileSync(join(repo, 'companions', id, 'design.json'), 'utf8'));
  return { id, name, group: group || 'Others' };
});
writeFileSync(join(dist, 'companions/catalog.json'), JSON.stringify(catalog));
writeFileSync(join(dist, LICENSES), licenses({ more }));
console.log(`stage: copied ${copied.join(' ')} into ${dist}`);
