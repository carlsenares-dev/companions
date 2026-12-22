// What belongs to each companion and to each language, as the source of a small module of its own: for a build
// that gives each a file, so a page loads only what it uses (web/build.mjs). Imports in these sources are relative
// to the repository's folder (ROOT).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abilityNames } from '../engine/abilities.js';
import { LANGUAGES } from '../engine/i18n.js';
import { IDLE_REACH } from '../engine/idle-reach-data.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ABILITIES = path.join(ROOT, 'engine/abilities');

const readDesign = async id => JSON.parse(await fs.readFile(path.join(ROOT, 'companions', id, 'design.json'), 'utf8'));

// Every companion there is, in the order of companions/index.json.
export const companionIds = async () => JSON.parse(await fs.readFile(path.join(ROOT, 'companions/index.json'), 'utf8'));

// How far a companion's idle animations reach: its own lines of engine/idle-reach-data.js. That table grows with every
// companion, so a script that loads them one by one has an empty one, and each companion's file brings its lines.
const reachOf = (id, { plan }) => Object.fromEntries([plan, id].filter(key => IDLE_REACH[key]).map(key => [key, IDLE_REACH[key]]));

// The other companions' designs a companion's abilities draw (designFor('id') in them, or in the
// helpers they import): they go into its file, so Hades brings Cerberus along.
async function drawnBy(names) {
  const seen = new Set(), found = new Set();
  const visit = async file => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = await fs.readFile(file, 'utf8');
    for (const m of text.matchAll(/designFor\(\s*['"]([\w-]+)['"]\s*\)/g)) found.add(m[1]);
    for (const m of text.matchAll(/from\s+'\.\/([\w-]+\.js)'/g)) await visit(path.join(path.dirname(file), m[1]));
  };
  for (const name of names) await visit(path.join(ABILITIES, name + '.js'));
  return [...found];
}

// One entry per companion (its design, its abilities, the designs they draw) and one with every design (`designs`).
// `check(id, design)` sees every design an entry holds, a companion's own and those it brings along.
export async function companionParts(ids, { check = () => {} } = {}) {
  const designs = {}, entries = {};
  for (const id of ids) designs[id] = await readDesign(id);
  for (const id of ids) {
    const names = [...new Set(abilityNames(designs[id]))].sort();
    for (const name of names) await fs.access(path.join(ABILITIES, name + '.js'));
    const extra = {};
    for (const other of await drawnBy(names)) {
      if (other === id) continue;
      extra[other] = designs[other] ?? await readDesign(other);
    }
    for (const [name, design] of Object.entries({ [id]: designs[id], ...extra })) check(name, design);
    entries[id] = [
      ...names.map((name, i) => `import ability${i} from ${JSON.stringify(`./engine/abilities/${name}.js`)};`),   // (from ROOT: no machine's paths in the output)
      `export const design = ${JSON.stringify(designs[id])};`,
      `export const abilities = { ${names.map((name, i) => `${JSON.stringify(name)}: ability${i}`).join(', ')} };`,
      `export const extra = ${JSON.stringify(extra)};`,
      `export const reach = ${JSON.stringify(reachOf(id, designs[id]))};`,
    ].join('\n');
  }
  entries.designs = `export default ${JSON.stringify(designs)};`;
  return { designs, entries };
}

// Each language's texts (i18n/<code>.json, those written so far) in two parts of their own: what the
// companions say (`say.*`, the entry lang-<code>), loaded at the start, and the menu's texts (lang-<code>-menu),
// loaded with the menu (most of a table). English is built in.
export async function languageParts() {
  const languages = [], entries = {};
  for (const code of Object.keys(LANGUAGES).filter(code => code !== 'en')) {
    let text;
    try { text = await fs.readFile(path.join(ROOT, 'i18n', code + '.json'), 'utf8'); } catch { continue; }
    let table;
    try { table = JSON.parse(text); } catch (e) { throw new Error(`i18n/${code}.json is not valid JSON: ${e.message}`); }
    const said = ([key]) => key.startsWith('say.');
    entries['lang-' + code] = `export default ${JSON.stringify(Object.fromEntries(Object.entries(table).filter(said)))};`;
    entries['lang-' + code + '-menu'] = `export default ${JSON.stringify(Object.fromEntries(Object.entries(table).filter(e => !said(e))))};`;
    languages.push(code);
  }
  return { languages, entries };
}
