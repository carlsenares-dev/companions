// What belongs to each companion and to each language, as the source of a small module of its own: for a build
// that gives each a file, so a page loads only what it uses (web/build.mjs). Imports in these sources are relative
// to the repository's folder (ROOT).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abilityNames } from '../engine/abilities.js';
import { carefulFields } from '../engine/careful.js';
import { LANGUAGES } from '../engine/i18n.js';
import { IDLE_REACH } from '../engine/idle-reach-data.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { PLANS } from '../engine/plans.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ABILITIES = path.join(ROOT, 'engine/abilities');

// A companion's design. Its own ways with snow ("weather" in its moves) only for a host with weather (`snow`): the script for websites
// has none (LEFT_OUT in web/build.mjs), and what they need would load with it for nothing.
async function readDesign(id, { snow = false } = {}) {
  const design = JSON.parse(await fs.readFile(path.join(ROOT, 'companions', id, 'design.json'), 'utf8'));
  if (design.id !== id) throw new Error(`companions/${id}/design.json has the id ${design.id}: it has to be the folder's name, as in companions/index.json.`);
  if (!snow) delete design.moves?.weather;
  return design;
}

// Every companion there is, in the order of companions/index.json.
export const companionIds = async () => JSON.parse(await fs.readFile(path.join(ROOT, 'companions/index.json'), 'utf8'));

// How far a companion's idle animations reach: its own lines of engine/idle-reach-data.js. That table grows with every
// companion, so a script that loads them one by one has an empty one, and each companion's file brings its lines.
const reachOf = (id, { plan }) => Object.fromEntries([plan, id].filter(key => IDLE_REACH[key]).map(key => [key, IDLE_REACH[key]]));

// What engine/rig.js uses of engine/careful.js, for the few designs with one of its fields. A file with such a design
// brings it along as `care`, for a script that goes without (web/build.mjs).
export const CARE_USES = ['carefulFit', 'carefulSquare', 'clockHands', 'hangingLimbs', 'headLimb', 'neckOf', 'widestTurn'];
// What such a script has in place of engine/careful.js: empty functions, which draw every design without those fields as ever.
// takeCare() puts what a file brings in their place.
export const WITHOUT_CARE = `export let ${CARE_USES.map(name => `${name} = () => ${['clockHands', 'hangingLimbs'].includes(name) ? '[]' : 'null'}`).join(', ')};
export const takeCare = care => { ({ ${CARE_USES.join(', ')} } = care); };`;
// Skins and animations somebody made for a companion (runtime/follow-own.js) come from the files a host keeps, and no website
// keeps any: the script for websites has this instead. (Once one of them does, it goes there. Fitting them to a design takes 5 kB.)
export const WITHOUT_OWN = `import { playsFor } from '../engine/plays-here.js';
export const followOwn = ({ all }) => ({ lay: (id, design) => ({ design }), keep() {}, tell() {}, forget() {},
  chosen(id) { const me = all[id]; playsFor(me.design)?.settingsChanged(me); }, fault() {}, colors() {}, blocks() {}, setIn: () => false,
  base: id => all[id]?.design ?? null, state: () => ({ again: {}, gone: [], rests: [] }),
  set() { throw new Error("setOwn isn't in the website's script (web/build.mjs)."); } });`;
// A window that a person drags too quickly shakes off whoever is on it (runtime/shake.js), but only where the host tells how it goes (`look` in
// runtime/README.md). A page has no such window, and Try it on our site doesn't tell of its own: both have this instead.
export const WITHOUT_SHAKE = 'export const createShake = () => ({ see() {}, step() {}, braces: () => () => {}, carries: () => false, clear() {} });';
const CARE = [`import { ${CARE_USES.join(', ')} } from './engine/careful.js';`, `export const care = { ${CARE_USES.join(', ')} };`];
const careFor = designs => (designs.some(design => carefulFields(design).length) ? CARE : []);

// A design as source. One with animations of its own ("plays") has them among its moves, and brings the code that plays them
// (engine/plays.js, and what only that needs): a script that loads companions one by one goes without (engine/plays-here.js).
const hasPlays = design => design.plays?.length > 0;
const playsCodeFor = designs => (designs.some(hasPlays) ? ["import { withPlays } from './engine/plays.js';"] : []);
const sourceOf = design => (hasPlays(design) ? `withPlays(${JSON.stringify(design)})` : JSON.stringify(design));
const sourcesOf = designs => `{ ${Object.entries(designs).map(([id, design]) => `${JSON.stringify(id)}: ${sourceOf(design)}`).join(', ')} }`;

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
export async function companionParts(ids, { snow = false } = {}) {
  const designs = {}, entries = {};
  for (const id of ids) designs[id] = await readDesign(id, { snow });
  for (const id of ids) {
    const names = [...new Set(abilityNames(designs[id]))].sort();                      // includes attacks with a friend
    for (const name of names) await fs.access(path.join(ABILITIES, name + '.js'));
    const extra = {};
    for (const other of await drawnBy(names)) {
      if (other === id) continue;
      extra[other] = designs[other] ?? await readDesign(other, { snow });
    }
    const drawn = [designs[id], ...Object.values(extra)];
    entries[id] = [
      ...names.map((name, i) => `import ability${i} from ${JSON.stringify(`./engine/abilities/${name}.js`)};`),   // (from ROOT: no machine's paths in the output)
      ...playsCodeFor(drawn),
      `export const design = ${sourceOf(designs[id])};`,
      `export const abilities = { ${names.map((name, i) => `${JSON.stringify(name)}: ability${i}`).join(', ')} };`,
      `export const extra = ${sourcesOf(extra)};`,
      `export const reach = ${JSON.stringify(reachOf(id, designs[id]))};`,
      ...careFor(drawn),
    ].join('\n');
  }
  if (Object.hasOwn(entries, 'designs')) throw new Error('A companion is called designs, like the part with every design.');
  entries.designs = designsSource(designs);
  return { designs, entries };
}
const designsSource = designs => [...playsCodeFor(Object.values(designs)), `export default ${sourcesOf(designs)};`, ...careFor(Object.values(designs))].join('\n');

// The same designs in several files: one for each group of companions, and where that would get larger than DESIGNS_IN_ONE, the rest of the
// group is in another. { group, ids, source } for each, in the order of the list, so one more at the end of a group moves nobody to another file.
// How large a file gets is counted by what its texts come to, each text once: about 1.6 times what gzip makes of it, so some 40 kB at the most.
// (Not by gzip itself. It packs a little differently from one version of Node to the next, and somebody would be in another file there.)
const DESIGNS_IN_ONE = 60 * 1000;
export function designFiles(designs, most = DESIGNS_IN_ONE) {
  const files = [];
  for (const [group, theirs] of Map.groupBy(Object.values(designs), design => design.group || 'Others')) {
    let file = null;
    for (const design of theirs) {
      const texts = new Set(JSON.stringify(design).split('"'));
      const newIn = had => [...texts].reduce((size, text) => size + (had.has(text) ? 0 : text.length + 1), 0);
      if (!file || file.size + newIn(file.texts) > most) files.push(file = { group, designs: {}, texts: new Set(), size: 0 });
      file.size += newIn(file.texts);
      for (const text of texts) file.texts.add(text);
      file.designs[design.id] = design;
    }
  }
  return files.map(({ group, designs }) => ({ group, ids: Object.keys(designs), source: designsSource(designs) }));
}
// The number of the file with this one's design, for a script that asks for just that file. So it has to be in one, and in no other.
export function fileWith(id, files) {
  const those = files.flatMap(({ ids }, n) => (ids.includes(id) ? [n] : []));
  if (those.length !== 1) throw new Error(`The design of ${id} is in ${those.length} of the files with designs, and has to be in exactly one (designFiles in web/parts.mjs).`);
  return those[0];
}

// For the companions a page brings itself (web/made.js): the entry, which brings engine/careful.js along for those with one
// of its fields, and the module that has every move they can have (web/made-moves.js), each in a file that loads with the
// first companion that uses it.
export async function madeParts() {
  const files = await fs.readdir(ABILITIES);
  const all = [...Object.keys(MADE_MOVES), ...Object.values(PLANS).flatMap(plan => abilityNames(plan.adds))];
  const names = [...new Set(all)].filter(name => files.includes(name + '.js')).sort();       // (the others are the engine's own styles)
  const extra = Object.fromEntries(await Promise.all((await drawnBy(names)).map(async id => [id, await readDesign(id)])));
  const reach = Object.assign({}, ...Object.keys(PLANS).map(plan => reachOf(plan, {})));
  return { entry: ["export { createMade } from './web/made.js';", `export const reach = ${JSON.stringify(reach)};`, ...CARE].join('\n'), moves: [
    "import { ability, abilityNames, registerAbilities, registerDesigns } from './engine/abilities.js';",
    `const MOVES = { ${names.map(name => `${JSON.stringify(name)}: () => import(${JSON.stringify(`./engine/abilities/${name}.js`)})`).join(', ')} };`,
    `registerDesigns(${JSON.stringify(extra)});`,
    'export async function bringMoves(design) {',
    '  const names = abilityNames(design).filter(name => !ability(name)), found = await Promise.all(names.map(name => MOVES[name]()));',
    '  registerAbilities(Object.fromEntries(names.map((name, i) => [name, found[i].default])));',
    '}',
  ].join('\n') };
}

// Each language's texts (i18n/<code>.json, those written so far) in two parts of their own: what the
// companions say and the settings button (`say.*` and `menu.tray.settings`, the entry lang-<code>), loaded at the start, and the rest of the menu (lang-<code>-menu),
// loaded with the menu (most of a table). English is built in. The names of the things to put into an animation are in neither: no
// website has the editor for that.
export async function languageParts() {
  const languages = [], entries = {};
  for (const code of Object.keys(LANGUAGES).filter(code => code !== 'en')) {
    let text;
    try { text = await fs.readFile(path.join(ROOT, 'i18n', code + '.json'), 'utf8'); } catch { continue; }
    let table;
    try { table = JSON.parse(text); } catch (e) { throw new Error(`i18n/${code}.json is not valid JSON: ${e.message}`); }
    const texts = Object.entries(table).filter(([key]) => !/^object(Group)?\./.test(key));
    const said = ([key]) => key.startsWith('say.') || key === 'menu.tray.settings';
    entries['lang-' + code] = `export default ${JSON.stringify(Object.fromEntries(texts.filter(said)))};`;
    entries['lang-' + code + '-menu'] = `export default ${JSON.stringify(Object.fromEntries(texts.filter(e => !said(e))))};`;
    languages.push(code);
  }
  return { languages, entries };
}
