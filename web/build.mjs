// Builds the website embed: web/dist/companions.min.js, a classic script (minified, with a source
// map) that holds the engine, the runtime and the page world, and a list of every companion (id,
// name, group); and next to it the folder companions/ with one file per companion (its design and
// the abilities it uses), one with every design (for the pictures and descriptions in menus), one
// with the settings sheet and its menu (web/sheet.js, ui/), one per language (its texts,
// i18n/<code>.json) and the parts they share. The script loads a companion's file only when it's put
// on screen, the designs only when a menu needs them, the menu when the visitor reaches for the
// settings (web/menu.js) and a language only when it's the one in use, so a companion more adds only
// its line in the list and the name of its file (some 25 bytes of gzip). Next to the script also
// goes LICENSES.txt, every license text and credit (tools/licenses.mjs).
// Needs `npm ci` in web/ once (esbuild, pinned in package.json).
//
//   node web/build.mjs                      every companion
//   node web/build.mjs --only clawd,chrome  a smaller build with just these
//   node web/build.mjs --out <file>         write the script somewhere else (its folder next to it)
//
// Prints the gzip size of the script, of the designs and of each companion's part. Fails on any
// esbuild warning, when the script or designs are over their budgets, and when a companion uses what the
// script goes without (WITHOUT_CARE).
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LICENSES, licenses } from '../tools/licenses.mjs';

const WEB = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(WEB, '..');
const BUDGET = 120 * 1000;                       // bytes of gzip for the script, however many companions
// 190.4 kB for 127 companions, plus 40 at that average, rounded up to 255 kB.
// Keep this fixed: adding companions must eventually require a size review.
const DESIGNS_BUDGET = 255 * 1000;
const PARTS = 'companions';                      // the folder next to the script
const MARK = '.companions-build';                // in that folder: it is ours to empty on the next build
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };

let esbuild;
try { esbuild = await import('esbuild'); } catch {
  console.error('esbuild is missing: run `npm ci` in web/ first.');
  process.exit(1);
}

// The companions in the build, in the order of companions/index.json.
const index = JSON.parse(await fs.readFile(path.join(ROOT, 'companions/index.json'), 'utf8'));
const only = arg('--only')?.split(',').map(id => id.trim()).filter(Boolean);
const unknown = only?.filter(id => !index.includes(id)) || [];
if (unknown.length) { console.error(`Not in companions/index.json: ${unknown.join(', ')}`); process.exit(1); }
const ids = only ? index.filter(id => only.includes(id)) : index;
const out = path.resolve(arg('--out') || path.join(WEB, 'dist/companions.min.js'));
const partsDir = path.join(path.dirname(out), PARTS);
if (path.basename(out).toLowerCase() === LICENSES.toLowerCase()) {
  console.error(`--out names the script, and ${LICENSES} is the file with the license texts that goes next to it: give the script another name, like companions.min.js.`);
  process.exit(1);
}

// The version in the file and in package.json must agree.
const pkg = JSON.parse(await fs.readFile(path.join(WEB, 'package.json'), 'utf8'));
const version = (await fs.readFile(path.join(WEB, 'embed.js'), 'utf8')).match(/export const VERSION = '([^']+)'/)?.[1];
if (version !== pkg.version) { console.error(`embed.js says version ${version}, package.json ${pkg.version}.`); process.exit(1); }

const licenseTexts = licenses();                 // (stops here when one is missing)
const readJson = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const designs = {};
for (const id of ids) designs[id] = await readJson(path.join(ROOT, 'companions', id, 'design.json'));
const { abilityNames } = await import(pathToFileURL(path.join(ROOT, 'engine/abilities.js')));
// Two fields of a design need code of their own that only companions people make use (engine/careful.js).
// The website shows none of those yet, so its script has these empty functions instead, which draw every
// design without the fields as ever. One with them would be drawn wrong: it stops the build.
const { carefulFields } = await import(pathToFileURL(path.join(ROOT, 'engine/careful.js')));
const WITHOUT_CARE = 'export const carefulFit = () => null, hangingLimbs = () => [], widestTurn = () => null, carefulSquare = () => null;';
function needsNoCare(id, design) {
  const fields = carefulFields(design);
  if (!fields.length) return;
  console.error(`companions/${id}/design.json uses ${fields.join(' and ')}, which the website's script can't draw: it has an empty stand-in for engine/careful.js (WITHOUT_CARE in web/build.mjs). Take the stand-in and this check out there, or the field out of the design.`);
  process.exit(1);
}
const ABILITIES = path.join(ROOT, 'engine/abilities');
// How far each companion's idle animations reach (engine/idle-reach-data.js) grows with every companion, so the
// script has an empty table, and each companion's file brings its own lines (load, below, adds them).
const { IDLE_REACH } = await import(pathToFileURL(path.join(ROOT, 'engine/idle-reach-data.js')));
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

// One entry per companion (its design, its abilities, the designs they draw) and one with every
// design; each a module of its own.
const entries = {};
for (const id of ids) {
  const names = [...new Set(abilityNames(designs[id]))].sort();
  for (const name of names) await fs.access(path.join(ABILITIES, name + '.js'));
  const extra = {};
  for (const other of await drawnBy(names)) {
    if (other === id) continue;
    extra[other] = designs[other] ?? await readJson(path.join(ROOT, 'companions', other, 'design.json'));
  }
  for (const [name, design] of Object.entries({ [id]: designs[id], ...extra })) needsNoCare(name, design);
  entries[id] = [
    ...names.map((name, i) => `import ability${i} from ${JSON.stringify(`./engine/abilities/${name}.js`)};`),   // (from ROOT: no machine's paths in the output)
    `export const design = ${JSON.stringify(designs[id])};`,
    `export const abilities = { ${names.map((name, i) => `${JSON.stringify(name)}: ability${i}`).join(', ')} };`,
    `export const extra = ${JSON.stringify(extra)};`,
    `export const reach = ${JSON.stringify(reachOf(id, designs[id]))};`,
  ].join('\n');
}
entries.designs = `export default ${JSON.stringify(designs)};`;
// Each language's texts (i18n/<code>.json, those written so far) in two parts of their own: what the
// companions say (`say.*`), loaded at the start, and the menu's texts, loaded with the menu (most of a
// table). A page loads only the language in use (web/languages.js). English is built in.
const { LANGUAGES } = await import(pathToFileURL(path.join(ROOT, 'engine/i18n.js')));
const languages = [];
for (const code of Object.keys(LANGUAGES).filter(code => code !== 'en')) {
  let text;
  try { text = await fs.readFile(path.join(ROOT, 'i18n', code + '.json'), 'utf8'); } catch { continue; }
  let table;
  try { table = JSON.parse(text); } catch (e) { console.error(`i18n/${code}.json is not valid JSON: ${e.message}`); process.exit(1); }
  const said = ([key]) => key.startsWith('say.');
  entries['lang-' + code] = `export default ${JSON.stringify(Object.fromEntries(Object.entries(table).filter(said)))};`;
  entries['lang-' + code + '-menu'] = `export default ${JSON.stringify(Object.fromEntries(Object.entries(table).filter(e => !said(e))))};`;
  languages.push(code);
}

// The settings sheet and its menu: a part of their own (web/menu.js loads it).
entries.menu = "export { createSheet } from './web/sheet.js';";

// Stand-ins for the script's loaders (web/designs.js, languages.js and menu.js), which the build
// of the script replaces with generated ones (below), for engine/careful.js and for the table of reaches.
const loaders = sources => ({
  name: 'companions-loaders',
  setup(b) {
    b.onLoad({ filter: /[\\/]engine[\\/]careful\.js$/ }, () => ({ contents: WITHOUT_CARE, loader: 'js' }));
    b.onLoad({ filter: /[\\/]engine[\\/]idle-reach-data\.js$/ }, () => ({ contents: 'export const IDLE_REACH = {};', loader: 'js' }));
    for (const [name, contents] of Object.entries(sources)) {
      b.onLoad({ filter: new RegExp(String.raw`[\\/]web[\\/]` + name + String.raw`\.js$`) }, () => ({ contents, loader: 'js', resolveDir: WEB }));
    }
  },
});
// The script's own modules: what it holds without any part. The menu's modules that aren't among
// them (in ui/ and web/) go into the menu's part.
const scriptAlone = await build({
  entryPoints: [path.join(WEB, 'embed.js')], format: 'iife', write: false, metafile: true,
  define: { 'import.meta.url': JSON.stringify('about:invalid') },
  plugins: [loaders({
    designs: 'export const catalog = async () => []; export const load = async () => ({}); export const loadPart = async () => null;',
    languages: 'export const loadLanguage = async () => null;',
    menu: 'export const loadMenu = async () => null;',
  })],
});
const inScript = new Set(Object.keys(scriptAlone.metafile.inputs).map(file => path.resolve(file)));
const menuOnly = rel => /^(ui|web)\//.test(rel) && !inScript.has(path.join(ROOT, rel));

// The parts import the engine (core.js, companion.js, ...) from the script, not a copy of their
// own: one engine, one state. Each such import becomes a small module that takes the script's
// own module (it lists them on globalThis under SHARED). The menu's own modules go into its part.
const SHARED = 'companions.modules';
const shared = new Set();                        // the engine's modules the parts use, relative to ROOT
async function exportsOf(file) {
  const r = await esbuild.build({ entryPoints: [file], bundle: false, write: false, metafile: true, format: 'esm', logLevel: 'silent' });
  return Object.values(r.metafile.outputs)[0].exports;
}
const partsPlugin = {
  name: 'companions-parts',
  setup(build) {
    build.onResolve({ filter: /^entry:/ }, a => ({ path: a.path.slice(6), namespace: 'entry' }));
    build.onLoad({ filter: /.*/, namespace: 'entry' }, a => ({ contents: entries[a.path], loader: 'js', resolveDir: ROOT }));
    build.onResolve({ filter: /\.js$/ }, a => {
      if (a.namespace !== 'file' && a.namespace !== 'entry') return null;
      const file = path.resolve(a.resolveDir, a.path);
      if (file.startsWith(ABILITIES + path.sep) || !file.startsWith(ROOT + path.sep)) return null;
      const rel = path.relative(ROOT, file).split(path.sep).join('/');
      if (menuOnly(rel)) return null;
      shared.add(rel);
      return { path: rel, namespace: 'shared' };
    });
    build.onLoad({ filter: /.*/, namespace: 'shared' }, async a => {
      const names = await exportsOf(path.join(ROOT, a.path)), plain = names.filter(n => n !== 'default');
      return {
        loader: 'js',
        contents: [
          `const m = globalThis[Symbol.for(${JSON.stringify(SHARED)})]?.[${JSON.stringify(a.path)}];`,
          `if (!m) throw new Error(${JSON.stringify(`Companions: ${a.path} is missing from the script (an older or newer companions.min.js?)`)});`,
          plain.length ? `export const { ${plain.join(', ')} } = m;` : '',
          names.includes('default') ? 'export default m.default;' : '',
        ].join('\n'),
      };
    });
  },
};

async function build(options) {
  try { return await esbuild.build({ logLevel: 'silent', write: false, target: ['es2020'], platform: 'browser', bundle: true, ...options }); } catch (e) {
    if (!e.errors) throw e;
    for (const text of await esbuild.formatMessages(e.errors, { kind: 'error' })) console.error(text);
    // The script is one classic script: a module can't wait at its top level there.
    if (e.errors.some(m => /top-level await/i.test(m.text))) {
      console.error('A module waits at its top level (await). The embed can\'t contain that: an ability gets another companion\'s design with designFor(id) (engine/abilities.js).');
    }
    process.exit(1);
  }
}
async function noWarnings(...results) {
  const warnings = results.flatMap(r => r.warnings);
  if (!warnings.length) return;
  for (const text of await esbuild.formatMessages(warnings, { kind: 'warning' })) console.error(text);
  console.error(`${warnings.length} warning(s): fix them, or explain them here before allowing them.`);
  process.exit(1);
}

// ---------- the parts ----------
const parts = await build({
  entryPoints: Object.keys(entries).map(name => ({ in: 'entry:' + name, out: name })),
  format: 'esm', splitting: true, outdir: partsDir, entryNames: '[name]-[hash]', chunkNames: 'shared-[hash]',
  minify: true, sourcemap: 'linked', sourcesContent: true, metafile: true, plugins: [partsPlugin],
});
await noWarnings(parts);
// Which file is whose, and what each one imports (to count a companion's whole part).
const files = {}, imports = {};
for (const [file, o] of Object.entries(parts.metafile.outputs)) {
  const rel = path.relative(partsDir, path.resolve(file)).split(path.sep).join('/');
  if (o.entryPoint) files[o.entryPoint.replace(/^entry:/, '')] = rel;
  imports[rel] = o.imports.filter(i => i.kind === 'import-statement').map(i => path.relative(partsDir, path.resolve(i.path)).split(path.sep).join('/'));
}

// ---------- the script ----------
// web/designs.js fetches everything unbundled; in the build it becomes this: the list of every
// companion, and a loader for their files (next to the script). It also lists the engine's modules
// for the parts (see SHARED). The list has only what a page's menu needs before any design is here:
// a description comes with the design (the runtime's catalog() then has it). web/languages.js
// becomes the loader of the languages' parts, and web/menu.js the loader of the menu's.
const catalog = ids.map(id => ({ id, name: designs[id].name, group: designs[id].group || 'Others' }));
const modules = [...shared].sort();
const registry = [
  '// Generated by web/build.mjs: every companion in this build, and where its file is.',
  "import { registerAbilities, registerDesigns } from '../engine/abilities.js';",
  "import { IDLE_REACH } from '../engine/idle-reach-data.js';",
  ...modules.map((rel, i) => `import * as m${i} from ${JSON.stringify('../' + rel)};`),
  `globalThis[Symbol.for(${JSON.stringify(SHARED)})] = { ${modules.map((rel, i) => `${JSON.stringify(rel)}: m${i}`).join(', ')} };`,
  `const CATALOG = ${JSON.stringify(catalog)};`,
  `const FILES = ${JSON.stringify(files)};`,
  // Its files are next to the script: where it was loaded from (also when added by another script).
  `const SRC = document.currentScript?.src || [...document.scripts].map(s => s.src).find(src => /companions[^/]*\\.js([?#]|$)/.test(src));`,
  `const part = name => { if (!SRC) throw new Error('Companions: can\\'t tell where companions.min.js was loaded from.'); return import(new URL(${JSON.stringify(PARTS + '/')} + FILES[name], SRC).href); };`,
  'export const catalog = async () => CATALOG.map(c => ({ ...c }));',
  'export const loadPart = name => (FILES[name] ? part(name) : Promise.resolve(null));',
  'export async function load(ids, { moves = false } = {}) {',
  '  if (!moves) { const all = (await part("designs")).default; return Object.fromEntries(ids.filter(id => all[id]).map(id => [id, all[id]])); }',
  '  const found = {};',
  '  await Promise.all(ids.filter(id => FILES[id]).map(async id => {',
  '    const m = await part(id);',
  '    registerDesigns(m.extra); registerAbilities(m.abilities); Object.assign(IDLE_REACH, m.reach); found[id] = m.design;',
  '  }));',
  '  return found;',
  '}',
].join('\n');
const languageLoader = [
  '// Generated by web/build.mjs: a language\'s texts from its own files next to the script (none: English):',
  '// what the companions say at first, and the menu\'s texts too once the menu is wanted (loadMenuTexts).',
  "import { loadPart } from './designs.js';",
  "import { language, addTexts } from '../engine/i18n.js';",
  'let menuWanted = false;',
  'const menuTexts = async code => { const m = await loadPart("lang-" + code + "-menu"); return m ? m.default : {}; };',
  'export async function loadLanguage(code) {',
  '  const m = await loadPart("lang-" + code);',
  '  if (!m) return null;',
  '  return menuWanted ? { ...m.default, ...(await menuTexts(code)) } : m.default;',
  '}',
  'export async function loadMenuTexts() { menuWanted = true; const code = language(); if (code !== "en") addTexts(code, await menuTexts(code)); }',
].join('\n');
const menuLoader = [
  '// Generated by web/build.mjs: the settings sheet and its menu, from their own file next to the script,',
  '// with the menu\'s texts in the language in use (a menu without them is English).',
  "import { loadPart } from './designs.js';",
  "import { loadMenuTexts } from './languages.js';",
  "export const loadMenu = async () => (await Promise.all([loadPart('menu'), loadMenuTexts().catch(() => {})]))[0];",
].join('\n');
const script = await build({
  entryPoints: [path.join(WEB, 'embed.js')], format: 'iife', outfile: out,
  plugins: [loaders({ designs: registry, languages: languageLoader, menu: menuLoader })],
  minify: true, sourcemap: 'linked', sourcesContent: true,
  banner: { js: `/*! Companions ${version} | code: MIT License, Copyright (c) 2026 Ares Empire | the characters' owners, credits and licenses: see ${LICENSES} */` },
  // engine/abilities.js imports an ability by URL when it isn't registered yet. A companion's file
  // registers every one it needs before it goes on screen, so that import never happens here; a
  // missing one fails loudly instead of fetching from the page.
  define: { 'import.meta.url': JSON.stringify('about:invalid') },
});
await noWarnings(script);

// ---------- writing ----------
await fs.mkdir(path.dirname(out), { recursive: true });
// The folder is emptied first (old files have other names), but only one this build made.
const existing = await fs.readdir(partsDir).catch(() => null);
if (existing?.length) {
  if (!existing.includes(MARK)) { console.error(`${partsDir} exists and wasn't made by this build: move it away first.`); process.exit(1); }
  await fs.rm(partsDir, { recursive: true });
}
await fs.mkdir(partsDir, { recursive: true });
await fs.writeFile(path.join(partsDir, MARK), 'Made by web/build.mjs; emptied on the next build.\n');
for (const file of [...parts.outputFiles, ...script.outputFiles]) await fs.writeFile(file.path, file.contents);
await fs.writeFile(path.join(path.dirname(out), LICENSES), licenseTexts);

// ---------- sizes ----------
const gz = contents => zlib.gzipSync(contents, { level: 9 }).length;
const sizeOf = new Map(parts.outputFiles.filter(f => f.path.endsWith('.js')).map(f => [path.relative(partsDir, f.path).split(path.sep).join('/'), gz(f.contents)]));
const closure = (file, seen = new Set()) => { if (seen.has(file)) return seen; seen.add(file); for (const i of imports[file] || []) closure(i, seen); return seen; };
const partSize = name => [...closure(files[name])].reduce((n, f) => n + (sizeOf.get(f) || 0), 0);
const kB = n => (n / 1000).toFixed(1).padStart(6) + ' kB';
const rel = file => path.relative(process.cwd(), file);
const js = script.outputFiles.find(f => f.path === out), scriptGz = gz(js.contents);
const designsGz = partSize('designs');
const each = ids.map(id => [id, partSize(id)]).sort((a, b) => b[1] - a[1]);
console.log(`${ids.length} companions: ${ids.length === index.length ? 'all of them' : ids.join(', ')}`);
console.log(`${rel(out)}  minified ${kB(js.contents.length)}  gzip ${kB(scriptGz)}  (budget ${kB(BUDGET).trim()})`);
console.log(`${rel(partsDir)}/  ${parts.outputFiles.filter(f => f.path.endsWith('.js')).length} files; the designs ${kB(designsGz).trim()} gzip (budget ${kB(DESIGNS_BUDGET).trim()}), one companion ${kB(each.at(-1)[1]).trim()} to ${kB(each[0][1]).trim()} (${each[0][0]}) with what it shares`);
console.log(`the settings sheet and its menu ${kB(partSize('menu')).trim()} gzip, loaded when the visitor reaches for the settings`);
console.log(`languages besides English: ${languages.length ? languages.map(code => `${code} ${kB(partSize('lang-' + code)).trim()} + ${kB(partSize('lang-' + code + '-menu')).trim()} with the menu`).join(', ') + ' gzip' : 'none yet'}`);
if (scriptGz > BUDGET) { console.error(`The script is over budget by ${kB(scriptGz - BUDGET).trim()}.`); process.exit(1); }
if (designsGz > DESIGNS_BUDGET) {
  console.error(`The designs are over budget by ${kB(designsGz - DESIGNS_BUDGET).trim()}. Reduce their payload or load menu designs per group; raise DESIGNS_BUDGET only after reviewing the size and documenting the new headroom in web/README.md.`);
  process.exit(1);
}
