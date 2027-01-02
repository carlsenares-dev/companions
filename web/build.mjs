// Builds the website embed: web/dist/companions.min.js, a classic script (minified, with a source
// map) that holds the engine, the runtime and the page world, and a list of every companion (id,
// name, group); and next to it the folder companions/ with one file per companion (its design and
// the abilities it uses), one per group of companions with their designs alone (for the pictures and
// descriptions in menus; a large group has two), one
// with the settings sheet and its menu (web/sheet.js, ui/), one with the fights (engine/fights.js), one
// with parties and games (engine/together.js), one with what plays a Show me (runtime/showme-play.js), one with the snow a page can ask for (web/snow.js), two per language (its texts, i18n/<code>.json) and the parts they
// share, and a folder per companion with the still pictures of its moves (companions/<id>/stills.png and .json).
// The script loads a companion's file only when it's put on screen, the designs only when a menu needs them, the
// menu when the visitor reaches for the settings (web/menu.js), the still pictures of one companion when its tab Moves opens there
// (ui/menu/stills.js), the fights, parties and games when one is due
// (runtime/fights.js, together.js), what plays a Show me with the first one or the menu (runtime/showme.js), the snow with the first Companions.snow() and a language only when it's the one in use, so a companion more adds only its line
// in the list (some 15 bytes of gzip). Next to the script also
// goes LICENSES.txt, every license text and credit (tools/licenses.mjs).
// Needs `npm ci` in web/ once (esbuild, pinned in package.json).
//
//   node web/build.mjs                      every companion
//   node web/build.mjs --only clawd,chrome  a smaller build with just these
//   node web/build.mjs --out <file>         write the script somewhere else (its folder next to it)
//
// Prints the gzip size of the script, of the designs and of each companion's part. Fails on any
// esbuild warning and when the script or designs are over their budgets.
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WEATHER_PLAYS } from '../engine/weather-options.js';
import { LICENSES, licenses } from '../tools/licenses.mjs';
import { airborne, ownTravel } from '../engine/catalog.js';
import { keepOnly, put } from './built-files.mjs';
import { packedTimes } from './packed-times.mjs';
import { ABILITIES, ROOT, WITHOUT_CARE, WITHOUT_OWN, WITHOUT_SHAKE, companionIds, companionParts, designFiles, fileWith, languageParts, madeParts } from './parts.mjs';

const WEB = path.dirname(fileURLToPath(import.meta.url));
const BUDGET = 122400;                          // bytes of gzip for the script, however many companions (why it is that: web/README.md)
// (GitHub's Node 24 packs it about 0.8 kB larger than Node 26 does: what counts is what it says there.)
// The designs, bytes of gzip: all of them come when the settings first open, and 300 kB take a second and a half at 1.6 Mbit/s. One file, with
// what it imports, is what the first picture of a group costs. (The numbers behind both: web/README.md.)
const DESIGNS_BUDGET = 300 * 1000, DESIGNS_FILE_BUDGET = 45 * 1000;
const PARTS = 'companions';                      // the folder next to the script
const MARK = '.companions-build';                // in that folder: it is ours to empty on the next build
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };

let esbuild;
try { esbuild = await import('esbuild'); } catch {
  console.error('esbuild is missing: run `npm ci` in web/ first.');
  process.exit(1);
}

// The companions in the build, in the order of companions/index.json.
const index = await companionIds();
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
// Four fields of a design need code of their own (engine/careful.js), and few companions have one of them: the script has
// WITHOUT_CARE instead (web/parts.mjs).
const CARE = 'engine/careful.js';
// What the snow of a page brings (web/snow.js), and what of it the script has something in its place for that passes on to it.
const SNOW_LATER = { 'runtime/weather': 'createWeatherSlot, WEATHER_GONE', 'runtime/things': 'createThings', 'runtime/strike': 'createStrikes', 'runtime/work': 'createWork' };
// What no website has, or not from the start, and the script something in its place that answers the runtime.
const LEFT_OUT = {
  // The weather, and things to grab, hits on a companion and when the person last worked, which only the weather asks for: until a page
  // wants its snow (web/snow-later.js).
  ...Object.fromEntries(Object.entries(SNOW_LATER).map(([file, made]) => [file, `export { ${made} } from './snow-later.js';`])),
  // Windows whose top edge goes past the top of the screen, bars that slide in, and edges in more than one piece: a page's surfaces have none of it.
  'runtime/over-top': 'export const createOverTop = () => ({ watch() {}, remember() {}, level: (me, y) => y, placeOn: () => null, async rideUp() {} });',
  'runtime/shake': WITHOUT_SHAKE,
  // No transfers between monitors. Exact placements enter at their spot. A visiting companion's
  // walk off the side belongs to the Show me player (COPIED).
  'runtime/edges': 'export const SIDES = new Set(), leaveOver = () => {}, placeOutside = leaveOver, comeIn = leaveOver, planExit = leaveOver;',
  'engine/thrown': 'export const tumble = async () => {};',
  'engine/edges': "export * from './cut-edges.js';",
  // (Of the weather's choices only which plays a Show me can ask for. The menu and the snow have a copy of the real ones: COPIED.)
  'engine/weather-options': `export const WEATHER_PLAYS = ${JSON.stringify(WEATHER_PLAYS)};`,
  // Where a bubble goes that has to be read: only the snowball's (as any other bubble then: engine/speech.js).
  'engine/hint': 'export const hintAt = () => ({ way: null }), stayAt = hintAt, withButton = box => box, drawButton = () => {};',
  // Windows that lie over each other, and over whoever is on them (`layered` in a host's world): a page has none.
  'engine/cover': `export const lookBehind = () => {}, leavesAll = () => {}, hiding = () => undefined, thingBehind = () => [], coversOn = thingBehind,
  drawnIn = () => null, cut = (ids, draw) => draw(), coveredAt = () => false, unseen = () => false, hiddenOn = () => false, cutOff = () => false, boxesLeft = (me, boxes) => boxes, without = box => [box], showsWholeAt = () => true;`,
  'runtime/sight': 'export const comesOut = () => false, intoSight = async () => false;',
  // Companions kept off text and controls (`keepFree` in a host's world): a page says itself where they may stay (`busy`, `floor.rest`).
  'engine/occupied': 'export const lookAt = () => {}, keepsFree = () => false, covers = keepsFree, clearFloor = () => null;',
  'engine/keep-free': 'export const goesFrom = (me, is) => is, clear = (me, ledge, y, s, lo, hi) => [[lo, hi]];',
  'runtime/keep-free': 'export const isAway = () => false, mayComeBack = isAway, nowhere = isAway, goesAway = isAway, hideAway = null, backAgain = null, comesBack = null;',
  // Skins and animations somebody made come from the files a host keeps, and no website keeps any (web/parts.mjs).
  'runtime/follow-own': WITHOUT_OWN,
  // Why somebody doesn't do something by itself is said by the app's menu.
  'runtime/why-not': 'export const createWhyNot = null;',
};
// The colors a person chose (engine/paint.js): a part of their own for whoever has some (runtime/paint.js asks for it), and
// along with the menu, where they are chosen. The script has PAINT_LATER in its place. Clothes (engine/clothes.js), which few wear, are
// with them both times, and the script has CLOTHES_LATER in their place.
const PAINT = 'engine/paint.js', PAINT_LATER = path.join(WEB, 'paint-later.js'), CLOTHES = 'engine/clothes.js', CLOTHES_LATER = path.join(WEB, 'clothes-later.js');
const CHOSEN = `export * as paint from './${PAINT}'; export * as clothes from './${CLOTHES}';`;
// One module per companion (its design, its abilities, the designs they draw, its idle animations' reach), those with the
// designs alone, and two per language: web/parts.mjs. The script itself has an empty table of reaches, and each companion's
// file brings its own lines (load, below, adds them). A page loads only the language in use (web/languages.js).
const { designs, entries } = await companionParts(ids);
delete entries.designs;                          // (all of them in one, for Try it on our site. Here they are in several: designs-0, designs-1, ...)
const inFiles = designFiles(designs), DESIGNS_PART = 'designs-';
const { languages, entries: languageEntries } = await languageParts();
// All other parts. A companion of the same name would lose its file to one of them, so that stops the build.
function addPart(name, source) {
  if (Object.hasOwn(entries, name)) throw new Error(`A companion has the name of another part of the script: ${name}. Give that part another one (web/build.mjs).`);
  entries[name] = source;
}
for (const [name, source] of Object.entries(languageEntries)) addPart(name, source);
inFiles.forEach(({ source }, n) => addPart(DESIGNS_PART + n, source));

// What the menu has for other hosts (ui/menu/has.js): companions of one's own, their files, and which of them a click opens it for. The
// website's sheet has no way to any of it, so its file has these in their place. (One whose name isn't there any more stops the build, and
// esbuild does when one of these lacks something that is imported.)
const MENU_WITHOUT = {
  'ui/made.js': 'export const createMadeMenu = () => null;',
  'ui/files.js': 'export const takeDrops = () => () => {};',
  'ui/menu/pages/make.js': 'export const make = () => null;',
  'ui/menu/css/make.js': "export default '';",
  'ui/menu/pages/clicks.js': "export const clicks = () => null, clicksSay = () => '';",
  // (The website has the modes as they come: ui/menu/pages/everyone.js.)
  'ui/menu/mode-ticks.js': 'export const changeable = () => false;',
  'ui/menu/pages/everyone-modes.js': 'export const everyoneByMode = () => null;',
  'ui/menu/css/everyone-modes.js': "export default '';",
  'ui/menu/pages/moves-modes.js': 'export const movesByMode = () => null, listed = () => null;',
  'ui/menu/css/moves-modes.js': "export default '';",
};
for (const file of Object.keys(MENU_WITHOUT)) await fs.access(path.join(ROOT, file)).catch(() => { console.error(`${file} isn't there, and web/build.mjs has something in its place (MENU_WITHOUT).`); process.exit(1); });

addPart('colors', CHOSEN);
addPart('modes', "export { createEvents } from './runtime/mode-events.js'; export { naps, modeWait, quietOne, rhythm, losesRoll } from './engine/mode-rules.js'; export * as records from './engine/records.js'; export { trips } from './engine/mode-trips.js';");
// The settings sheet and its menu (web/menu.js loads it).
addPart('menu', `export { createSheet } from './web/sheet.js'; ${CHOSEN}`);
// The fights, what companions play together, and what plays a Show me: a part of their own each (the runtime asks for it when a
// duel, a party or a game is due, or somebody asks for a Show me: runtime/fights.js, together.js, showme.js). Nobody else may
// import any of them, neither in the script nor in a companion's file, or it would load with that: such a build stops, with what
// to do instead. (Not noticed: an import with ?x, or one by way of runtime/fights-source.js, together-source.js or showme-source.js.)
const DUE = {
  'engine/fights.js': { part: 'fights', instead: "Who duels is in engine/duel.js, and an evil one's calmDown in its me.evil." },
  'engine/together.js': { part: 'together', instead: 'Who has a party on is in engine/party.js (partyOn), and a dance or a game begins by way of the runtime.' },
  'runtime/showme-play.js': { part: 'showme', instead: 'What there is to show is in runtime/showme.js, and one is played by way of the runtime (showMe.play).' },
};
for (const [file, { part }] of Object.entries(DUE)) addPart(part, `export * from './${file}';`);
const relative = file => path.relative(ROOT, file).split(path.sep).join('/');
const notYours = ({ importer, resolveDir, path: file }) => {
  const rel = relative(path.resolve(resolveDir, file)), due = Object.hasOwn(DUE, rel) && DUE[rel];
  return !due || importer === due.part ? null
    : { errors: [{ text: `Only runtime/${due.part}.js brings ${rel}, once it's due: imported here it would load with this file. ${due.instead}` }] };
};
// The sky windows (engine/skywindows.js), for whoever goes that way: the script has SKY_LATER in their place.
const SKY = 'engine/skywindows.js', SKY_LATER = path.join(WEB, 'sky-later.js');
addPart('sky', `export * from './${SKY}';`);
// What sunglasses are made of (engine/sunglasses.js), for whoever puts some on: the script has GLASSES_LATER in its place.
const GLASSES = 'engine/sunglasses.js', GLASSES_LATER = path.join(WEB, 'sunglasses-later.js');
addPart('sunglasses', `export * from './${GLASSES}';`);
// The bugs and glitches (engine/pestkinds.js), for whoever meets one: the script has PESTS_LATER in their place.
const PESTS = 'engine/pestkinds.js', PESTS_LATER = path.join(WEB, 'pests-later.js');
addPart('pests', `export * from './${PESTS}';`);
// Pointer play comes with the first invitation. The helpers also serve abilities
// that run without a pointer invitation, including in the separately built parts.
const POINTER = 'engine/pointer-play.js', POINTER_LATER = path.join(WEB, 'pointer-later.js');
const POINTER_MOVES = 'engine/pointer-moves.js';
addPart('pointer', "export { play } from './engine/pointer-play.js';");
addPart('pointer-moves', "export * from './engine/pointer-moves.js';");
// What only a page's own script asks for (web/on-demand.js). The companions it brings itself are built apart from all the
// others: their moves are files of their own, and built together with the companions' files they would split those into
// more and smaller ones, which every page would pay for. So a move can be there twice, on a page that has both.
const made = await madeParts();
addPart('made', made.entry);
// Only those that float wander through open air. A page's own designs can float too.
for (const name of [...ids.filter(id => airborne(designs[id])), 'made']) {
  entries[name] += "\nexport * as flight from './engine/wander.js';";
}
// The general ways to travel but the sky windows: the script has WAYS_LATER in the place of engine/generalways.js, and the file
// of a companion that can go by them brings them (`ways`). A rescue may also take one in place of a louder way of its own.
const GENERAL = 'engine/generalways.js', WAYS_LATER = path.join(WEB, 'ways-later.js'), THEIRS = 'jetpackTo, parachuteTo, hookTo, wormholeTo, wormholeEnds';
for (const name of [...ids.filter(id => !ownTravel(designs[id]).length), 'made', 'modes']) {
  entries[name] += `\nimport { ${THEIRS} } from './${GENERAL}';\nexport const ways = { ${THEIRS} };`;
}
// Who has babies brings them (engine/babies.js): the script has BABIES_LATER in their place.
const BABIES = 'engine/babies.js', BABIES_LATER = path.join(WEB, 'babies-later.js');
for (const id of ids.filter(id => designs[id].babies)) entries[id] += `\nexport * as babies from './${BABIES}';`;
addPart('directed', "export * from './web/directed.js';");
addPart('snow', "export * from './web/snow.js';");

// Stand-ins for the script's loaders (web/designs.js, languages.js, menu.js and on-demand.js, runtime/fights-source.js,
// together-source.js, showme-source.js and paint-source.js), which the build of the script replaces with generated ones (below), for engine/careful.js and
// engine/paint.js, clothes.js, skywindows.js, sunglasses.js, pestkinds.js, pointer-play.js, generalways.js and babies.js, for what is LEFT_OUT and for the table of reaches.
// Both passes see the same runtime. The website has no editor or monitor
// transfers, and only needs the jetpack the companions actually use.
const scriptDefines = { 'import.meta.url': JSON.stringify('about:invalid'), 'import.meta.companionsEmbed': 'true', 'import.meta.companionsModes': 'true' };
const loaders = sources => ({
  name: 'companions-loaders',
  setup(b) {
    b.onResolve({ filter: /[\\/]mode-(rules|trips|events)\.js$/ }, () => ({ path: path.join(WEB, 'modes-later.js') }));
    b.onResolve({ filter: /[\\/]records\.js$/ }, a => (path.resolve(a.resolveDir, a.path) === path.join(ROOT, 'engine/records.js') ? { path: path.join(WEB, 'records-later.js') } : null));
    b.onResolve({ filter: /[\\/]wander\.js$/ }, a => (a.importer === path.join(ROOT, 'engine/acts.js') ? { path: path.join(WEB, 'wander-later.js') } : null));
    b.onResolve({ filter: /[\\/]paint\.js$/ }, a => (path.resolve(a.resolveDir, a.path) === path.join(ROOT, PAINT) ? { path: PAINT_LATER } : null));
    b.onResolve({ filter: /[\\/]clothes\.js$/ }, a => (path.resolve(a.resolveDir, a.path) === path.join(ROOT, CLOTHES) ? { path: CLOTHES_LATER } : null));
    b.onResolve({ filter: /[\\/]skywindows\.js$/ }, a => (path.resolve(a.resolveDir, a.path) === path.join(ROOT, SKY) ? { path: SKY_LATER } : null));
    b.onResolve({ filter: /[\\/]sunglasses\.js$/ }, a => (path.resolve(a.resolveDir, a.path) === path.join(ROOT, GLASSES) ? { path: GLASSES_LATER } : null));
    b.onResolve({ filter: /[\\/]pestkinds\.js$/ }, a => (path.resolve(a.resolveDir, a.path) === path.join(ROOT, PESTS) ? { path: PESTS_LATER } : null));
    b.onResolve({ filter: /[\\/]pointer-play\.js$/ }, a => (path.resolve(a.resolveDir, a.path) === path.join(ROOT, POINTER) ? { path: POINTER_LATER } : null));
    b.onResolve({ filter: /[\\/]generalways\.js$/ }, a => (path.resolve(a.resolveDir, a.path) === path.join(ROOT, GENERAL) ? { path: WAYS_LATER } : null));
    b.onResolve({ filter: /[\\/]babies\.js$/ }, a => (path.resolve(a.resolveDir, a.path) === path.join(ROOT, BABIES) ? { path: BABIES_LATER } : null));
    b.onResolve({ filter: /[\\/](fights|together|showme-play)\.js$/ }, notYours);
    b.onLoad({ filter: /[\\/]engine[\\/]careful\.js$/ }, () => ({ contents: WITHOUT_CARE, loader: 'js' }));
    // (What the script lists for the parts of one of its modules.)
    b.onResolve({ filter: /^taken:/ }, a => ({ path: a.path.slice(6), namespace: 'taken' }));
    b.onLoad({ filter: /.*/, namespace: 'taken' }, a => ({ contents: `export { ${taken.get(a.path).join(', ')} } from ${JSON.stringify('../' + a.path)};`, loader: 'js', resolveDir: WEB }));
    b.onLoad({ filter: /[\\/]engine[\\/]idle-reach-data\.js$/ }, () => ({ contents: 'export const IDLE_REACH = {};', loader: 'js' }));
    for (const [name, contents] of Object.entries({ ...LEFT_OUT, ...sources })) {
      b.onLoad({ filter: new RegExp(String.raw`[\\/]` + name.replace('/', String.raw`[\\/]`) + String.raw`\.js$`) }, () => ({ contents, loader: 'js', resolveDir: WEB }));
    }
  },
});
// The script's own modules: what it holds without any part. What only parts use goes into theirs (the menu's own modules,
// what the engine has for player skins, engine/plays.js): into a file several of them share where it's more than one, so
// it's there once too.
const scriptAlone = await build({
  entryPoints: [path.join(WEB, 'embed.js')], format: 'iife', write: false, metafile: true,
  define: scriptDefines,
  plugins: [loaders({
    'web/designs': 'export const catalog = async () => []; export const load = async () => ({}); export const loadPart = async () => null;',
    'web/languages': 'export const loadLanguage = async () => null;',
    'web/menu': 'export const loadMenu = async () => null;',
    'web/on-demand': 'export const loadMade = async () => null; export const loadDirected = async () => null; export const loadSnow = async () => null; export { loadSnow as weather };',
    'runtime/fights-source': 'export default async () => null;',
    'runtime/together-source': 'export default async () => null;',
    'runtime/showme-source': 'export default async () => null;',
    'runtime/paint-source': 'export default async () => null;',
  })],
});
const inScript = new Set(Object.keys(scriptAlone.metafile.inputs).map(file => path.resolve(file)));
inScript.add(path.join(ROOT, 'engine/records.js'));   // the parts take the stand-in by the real module's name
inScript.add(path.join(ROOT, POINTER));

// The parts import the engine (core.js, companion.js, ...) from the script, not a copy of their
// own: one engine, one state. Each such import becomes a small module that takes the script's
// own module (it lists them on globalThis under SHARED), with those of its names that any part uses.
const SHARED = 'companions.modules';
// For these the parts bring their own code, including the real modules behind the script's stand-ins.
const COPIED = new Set(['engine/building.js', 'engine/clickable.js', 'engine/made-name.js', 'engine/play-pictures.js', 'engine/weather-options.js', 'engine/wander.js', 'runtime/edges.js',
  ...Object.keys(SNOW_LATER).map(name => name + '.js')]);
// What a companion's own way with snow needs (abilities/insnow.js). It has none here (readDesign in web/parts.mjs), but one that does
// something else, too, is in its file all the same: of this only the question whether it snows is asked then.
const WITHOUT_SNOW = `export const isSnowy = () => false;
export { nothing as snowUnder, nothing as pinned, nothing as flakeFalls, nothing as snowOn, nothing as lumpPx, nothing as onHead };
const nothing = () => null;`;
// The engine's modules the parts use, relative to ROOT, each with the names they use of it. Known from a first build of the parts, in which a name is
// what a call answers that nobody would miss (PURE): so of all names of a module only those are left in what comes out that something there uses.
let taken = null;
let pointerMovesFile;
const ASKS = 'companionsTakes', PURE = '/* @__PURE__ */';
// What most companions take. esbuild makes a file for each group of parts that take the same, so the few lines for each of these were a file
// of their own, a dozen requests for a page with one companion. Here they import each other: whoever takes one loads them all, in one file.
const TOGETHER = new Set(['clock', 'core', 'stage', 'particles', 'companion', 'acts', 'travel', 'world', 'catalog', 'activity', 'props', 'arms', 'pixels', 'rig', 'speech',
  'block-shape', 'edges', 'color', 'lost'].map(name => `engine/${name}.js`));
// The script and desktop hosts use these themselves. Leaving them out of both sides of
// the table lets esbuild drop their code where unused and flag any new import in a part.
const PRIVATE = {
  'engine/travel.js': 'parachuteTo fallOn placeGone tooHighUp catches goesTo',
  'engine/props.js': 'castlePixels chairPixels bedBackPixels blanketPixels CHAIR_SEAT DRINK ITEMS ZED',
  'engine/pointer.js': 'pointerInput resetPointer travelled',
  'engine/world.js': 'FLOOR_WEIGHT anywhereByHand castleDoorX castleScale discoverWalls hopLimits inHops initWorld pillWallX refreshWorld standing viewport wallOf windowOf writing',
  'engine/acts.js': 'SLEEP_AFTER SLEEP_AFTER_IN_SNOW aliveLoop answer anyPlace boxesAhead closest isOver placeAside restBox restless stayLoop stepAside updateBabies',
  'engine/companion.js': 'LEAN_ROT fitsHere fitsWearing followRest goesByHand',
  'engine/core.js': 'faultOf ledBy startRun',
  'engine/rig.js': 'answersAsBefore buildToKeep isNear squareAt',
  'engine/arms.js': 'armsInView forBoth nearColumn rowOfArm rowsOut',
  'engine/outfits.js': 'clothesOf drawOutfit hatHeight hatRow',
  'engine/skins.js': 'holdSkins skinEffects',
  'engine/abilities.js': 'BUILT_IN forgetDesign importMoves loadAbilities loadWanted',
};
async function exportsOf(file) {
  const r = await esbuild.build({ entryPoints: [file], bundle: false, write: false, metafile: true, format: 'esm', logLevel: 'silent' });
  return Object.values(r.metafile.outputs)[0].exports;
}
// The menu names one folder for all strips and indexes. Changing either changes
// the address of both, including for a tab that hasn't opened Moves yet.
const pictures = new Map(), stamp = createHash('sha256');
for (const id of ids) {
  for (const name of ['stills.png', 'stills.json']) {
    const contents = await fs.readFile(path.join(ROOT, 'companions', id, name)).catch(e => { if (e.code !== 'ENOENT') throw e; });
    if (!contents) continue;
    pictures.set(`${id}/${name}`, contents);
    stamp.update(`${id}/${name}:${contents.length}:`).update(contents);
  }
}
const pictureFolder = 'stills-' + stamp.digest('hex').slice(0, 20);
const besideTheParts = source => {
  const [before, after, ...more] = source.split("'../../companions/'");
  if (after === undefined || more.length) { console.error("ui/menu/stills.js names the companions' folder another way than web/build.mjs expects."); process.exit(1); }
  return `${before}'./${pictureFolder}/'${after}`;
};
// isTogether: with TOGETHER in one file. (Not for a part that is built apart from the companions: it would get them all for the two it takes.)
const partsPlugin = isTogether => ({
  name: 'companions-parts',
  setup(build) {
    build.onResolve({ filter: /^entry:/ }, a => ({ path: a.path.slice(6), namespace: 'entry' }));
    build.onLoad({ filter: /.*/, namespace: 'entry' }, a => ({ contents: entries[a.path], loader: 'js', resolveDir: ROOT }));
    // Load recovery and third-companion moves only for duels that can use them.
    // If it cannot be loaded the ordinary duel can still go ahead.
    build.onLoad({ filter: /[\\/]engine[\\/]fight-help-source\.js$/ }, a => ({
      contents: "export default moves => import('./fight-help.js').then(m => m.default(moves), () => null);",
      loader: 'js', resolveDir: path.dirname(a.path),
    }));
    // What the player skins fight with, loaded with the first duel one of them is in.
    build.onLoad({ filter: /[\\/]abilities[\\/]playerweapons-source\.js$/ }, a => ({
      contents: "export const bringWeapons = () => import('./playerweapons.js').then(m => m.weapons);", loader: 'js', resolveDir: path.dirname(a.path),
    }));
    // And their duel with two beds.
    build.onLoad({ filter: /[\\/]abilities[\\/]playerbedfight-source\.js$/ }, a => ({
      contents: "export const bringBeds = () => import('./playerbedfight.js').then(m => m.bedfight);", loader: 'js', resolveDir: path.dirname(a.path),
    }));
    build.onLoad({ filter: /[\\/]engine[\\/]fight-times\.js$/ }, async () => ({ contents: packedTimes((await import('../engine/fight-times.js')).TIMES), loader: 'js' }));
    build.onLoad({ filter: /[\\/]abilities[\\/]insnow\.js$/ }, () => ({ contents: WITHOUT_SNOW, loader: 'js' }));
    build.onLoad({ filter: /[\\/]web[\\/]made-moves\.js$/ }, () => ({ contents: made.moves, loader: 'js', resolveDir: ROOT }));
    // Objects and animations with things in them are only files of the app's so far. Whoever checks a companion that a page brings itself
    // (web/made.js) has the table of all kinds of files, but needs none of what reads those two.
    build.onLoad({ filter: /[\\/]engine[\\/]scene-file\.js$/ }, () => ({ contents: 'export const objectParts = () => null, sceneParts = objectParts, withNames = objectParts;', loader: 'js' }));
    build.onLoad({ filter: /[\\/]ui[\\/].*\.js$/ }, a => (Object.hasOwn(MENU_WITHOUT, relative(a.path)) ? { contents: MENU_WITHOUT[relative(a.path)], loader: 'js' } : null));
    build.onLoad({ filter: /[\\/]ui[\\/]menu[\\/]stills\.js$/ }, async a => ({ contents: besideTheParts(await fs.readFile(a.path, 'utf8')), loader: 'js', resolveDir: path.dirname(a.path) }));
    build.onResolve({ filter: /\.js$/ }, a => {
      if (a.namespace !== 'file' && a.namespace !== 'entry') return null;
      const file = path.resolve(a.resolveDir, a.path);
      if (file.startsWith(ABILITIES + path.sep) || !file.startsWith(ROOT + path.sep)) return null;
      const rel = relative(file), no = notYours(a);
      if (no) return no;
      if (rel === 'engine/records.js' && a.namespace === 'entry' && a.importer === 'modes') return null;
      if (rel === POINTER && a.namespace === 'entry' && a.importer === 'pointer') return null;
      if (rel === POINTER_MOVES && pointerMovesFile) return { path: './' + pointerMovesFile, external: true };
      if (!inScript.has(file) || rel === CARE || COPIED.has(rel)) return null;   // (the script has only empty functions for CARE)
      return { path: rel, namespace: 'shared', sideEffects: isTogether && TOGETHER.has(rel) };
    });
    build.onResolve({ filter: /^together$/, namespace: 'shared' }, () => ({ path: 'together', namespace: 'together' }));
    build.onLoad({ filter: /.*/, namespace: 'together' }, () => ({ contents: [...TOGETHER].filter(rel => taken.has(rel)).map(rel => `import ${JSON.stringify(rel)};`).join('\n'), loader: 'js' }));
    build.onResolve({ filter: /.*/, namespace: 'together' }, a => ({ path: a.path, namespace: 'shared' }));
    build.onLoad({ filter: /.*/, namespace: 'shared' }, async a => {
      // (Those nobody uses stay a call in the second build, too: they may still be named in an import.)
      const names = taken?.get(a.path) ?? [], plain = names.filter(n => n !== 'default');
      const skip = PRIVATE[a.path]?.split(' ');
      const asked = (await exportsOf(path.join(ROOT, a.path))).filter(n => !skip?.includes(n) && !names.includes(n)).map(n => {
        const asks = `${PURE} ${ASKS}(${JSON.stringify(a.path)}, ${JSON.stringify(n)});`;
        return n === 'default' ? `export default ${asks}` : `export const ${n} = ${asks}`;
      });
      return names.length === 0 ? { loader: 'js', contents: asked.join('\n') } : {
        loader: 'js',
        contents: [
          isTogether && TOGETHER.has(a.path) ? "import 'together';" : '',
          `const m = globalThis[Symbol.for(${JSON.stringify(SHARED)})]?.[${JSON.stringify(a.path)}];`,
          `if (!m) throw new Error(${JSON.stringify(`Companions: ${a.path} is missing from the script (an older or newer companions.min.js?)`)});`,
          plain.length ? `export const { ${plain.join(', ')} } = m;` : '',
          names.includes('default') ? 'export default m.default;' : '',
          ...asked,
        ].join('\n'),
      };
    });
  },
});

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
const WRITTEN = { minify: true, sourcemap: 'linked', sourcesContent: true, metafile: true };
const buildParts = (names, chunkNames, more = WRITTEN, isTogether = false) => build({
  entryPoints: names.map(name => ({ in: 'entry:' + name, out: name })),
  format: 'esm', splitting: true, outdir: partsDir, entryNames: '[name]-[hash]', chunkNames, ...more, plugins: [partsPlugin(isTogether)],
});
const uses = new Map();
for (const { text } of (await buildParts(Object.keys(entries), 'shared-[hash]', {})).outputFiles) {
  for (const [, file, name] of text.matchAll(new RegExp(String.raw`\b${ASKS}\("([^"]+)", "([^"]+)"\)`, 'g'))) uses.set(file, (uses.get(file) ?? new Set()).add(name));
}
taken = new Map([...uses].map(([file, names]) => [file, [...names].sort()]));
// (What plays a Show me, too: it takes other things from the script than the companions do, and would split what they share for that.)
// Separately built parts, including snow and made designs, import this same file.
const pointerMoves = await buildParts(['pointer-moves'], 'shared-[hash]');
pointerMovesFile = path.basename(pointerMoves.outputFiles.find(file => file.path.endsWith('.js')).path);
const apart = ['made', 'directed', 'showme', 'snow', 'pointer'];
const parts = [pointerMoves, await buildParts(Object.keys(entries).filter(name => name !== 'pointer-moves' && !apart.includes(name)), 'shared-[hash]', WRITTEN, true)];
for (const name of apart) parts.push(await buildParts([name], name + '-[name]-[hash]'));
await noWarnings(...parts);
const inParts = file => path.relative(partsDir, path.resolve(file)).split(path.sep).join('/');
const outputs = parts.flatMap(part => Object.entries(part.metafile.outputs)).map(([file, o]) => [inParts(file), o]);
const builtAs = new Map(outputs.filter(([, o]) => o.entryPoint?.startsWith('entry:')).map(([file, o]) => [o.entryPoint.slice(6), file]));   // (else it's a move of `made`)
// The companions' files all get the same letters in their names, made from everybody's, and so do those with the designs: the script has
// those once, however many files there are. (A change to one of them gives all of its kind a new address.) Nothing imports these files; each
// names only its map.
const renamed = new Map();                       // the name a file was built with, without its ending, and the one it gets
function sameLetters(names) {
  const theirs = names.map(name => builtAs.get(name)), letters = BigInt('0x' + createHash('sha256').update([...theirs].sort().join()).digest('hex')).toString(36).slice(0, 8).toUpperCase();
  names.forEach((name, i) => renamed.set(theirs[i].slice(0, -3), `${name}-${letters}`));
  return letters;
}
const companionLetters = sameLetters(ids), designLetters = sameLetters(inFiles.map((file, n) => DESIGNS_PART + n));
const nameOf = file => { const [, name, ending] = file.match(/^(.*?)(\.js(?:\.map)?)?$/); return (renamed.get(name) ?? name) + (ending ?? ''); };
const partFiles = parts.flatMap(part => part.outputFiles).map(file => {
  const was = inParts(file.path), name = was.replace(/\.js(\.map)?$/, '');
  if (!renamed.has(name)) return file;
  const text = file.text.replaceAll(name, renamed.get(name));
  return { path: path.join(partsDir, nameOf(was)), text, contents: Buffer.from(text) };
});
for (const { path: file, text } of partFiles) if (file.endsWith('.js') && text.includes(ASKS)) throw new Error(`${file} uses a name that the script doesn't list (web/build.mjs, taken).`);
// Which file is whose, and what each one imports (to count a companion's whole part).
const files = {}, imports = {};
for (const [name, file] of builtAs) files[name] = nameOf(file);
for (const [file, o] of outputs) {
  imports[nameOf(file)] = o.imports.filter(i => i.kind === 'import-statement').map(i => i.external ? path.basename(i.path) : inParts(i.path));
  for (const { path: to } of o.imports) if (renamed.has(inParts(to).slice(0, -3))) throw new Error(`${file} imports ${inParts(to)}, which gets another name (web/build.mjs, sameLetters).`);
}

// ---------- the script ----------
// web/designs.js fetches everything unbundled; in the build it becomes this: the list of every
// companion, and a loader for their files (next to the script). It also lists the engine's modules
// for the parts (see SHARED). The list has only what a page's menu needs before any design is here:
// a description comes with the design (the runtime's catalog() then has it). web/languages.js
// becomes the loader of the languages' parts, and web/menu.js the loader of the menu's.
// It is written as one text, a row per companion: id, name, number of the file with its design (GROUPS has the group of each). (As objects,
// with the files in a list of their own, it was a tenth of the script's minified size.) The other parts follow, name and letters.
const lettersOf = name => files[name].match(/^(.*)-([A-Z0-9]{8})\.js$/)?.[1] === name ? files[name].slice(-11, -3) : null;
const table = rows => rows.map(row => {
  if (row.some(cell => cell === null || /[,;]/.test(cell))) throw new Error(`This doesn't fit into the script's table: ${row.join(' | ')} (web/build.mjs).`);
  return row.join(',');
}).join(';');
const catalog = table(ids.map(id => [id, designs[id].name, fileWith(id, inFiles)]));
const others = table(Object.keys(files).filter(name => name !== 'pointer-moves' && !ids.includes(name) && !name.startsWith(DESIGNS_PART)).map(name => [name, lettersOf(name)]));
const modules = [...taken.keys()].sort();
// The files take the same objects and functions for the whole run. Only modules with
// changing exports (and those replaced in the script) need a module namespace.
function sharedEntry(rel, i) {
  const live = ['engine/stage.js', 'engine/block-shape.js'].includes(rel) || Object.hasOwn(LEFT_OUT, rel.slice(0, -3));
  const value = live ? 'm' + i : '{' + taken.get(rel).map(name => `${name}:m${i}.${name}`).join(',') + '}';
  return JSON.stringify(rel) + ':' + value;
}
const registry = [
  '// Generated by web/build.mjs: every companion in this build, and where its file is.',
  "import { registerAbilities, registerDesigns } from '../engine/abilities.js';",
  "import { IDLE_REACH } from '../engine/idle-reach-data.js';",
  "import { takeFlight } from './wander-later.js';",
  "import { runningScript, scriptsOf } from './dom.js';",
  "import { takeWays } from './ways-later.js';",
  "import { takeBabies } from './babies-later.js';",
  `import { takeCare } from '../${CARE}';`,
  ...modules.map((rel, i) => `import * as m${i} from ${JSON.stringify('taken:' + rel)};`),
  // (Made when the first file is asked for: this module is there before some of the engine's are done, travel.js for one, and what
  // they have at that moment would be missing in the files. ??=: a second copy of the script on the page doesn't run, so the files go
  // on taking the first one's.)
  `const share = () => { globalThis[Symbol.for(${JSON.stringify(SHARED)})] ??= { ${modules.map(sharedEntry).join(', ')} }; };`,
  `const GROUPS = ${JSON.stringify(inFiles.map(({ group }) => group))}, FILES = {}, DESIGNS = {}, file = (name, letters) => { FILES[name] = name + '-' + letters + '.js'; };`,
  `const CATALOG = ${JSON.stringify(catalog)}.split(';').map(row => { const [id, name, n] = row.split(','); file(id, '${companionLetters}'); file(DESIGNS[id] = '${DESIGNS_PART}' + n, '${designLetters}'); return { id, name, group: GROUPS[n] }; });`,
  `for (const row of ${JSON.stringify(others)}.split(';')) file(...row.split(','));`,
  // Its files are next to the script: where it was loaded from (also when added by another script).
  `const SRC = runningScript(document)?.src ?? (() => {
    let found;
    for (const { src } of scriptsOf(document)) {
      try { if (!/^companions.*\\.js$/.test(new URL(src).pathname.split('/').pop())) continue; }
      catch { continue; }
      if (found && found !== src) return;
      found = src;
    }
    return found;
  })();`,
  // (What a file brings along for the script: `care`, engine/careful.js, `flight`, engine/wander.js, `ways`, engine/generalways.js,
  // `babies`, engine/babies.js, and `reach`, lines for the table of reaches.)
  // Safari, and Chrome until late in 2026, keep an address that failed once as failed until the page is loaded again. So the next try has
  // another one. (Only after a failure, and the same for all who asked before it: what did come is never run twice.)
  'const tried = {};',
  `async function part(name) { if (!SRC) throw new Error('Companions: can\\'t tell where companions.min.js was loaded from.'); share(); const n = tried[name] ?? 0, m = await import(new URL(${JSON.stringify(PARTS + '/')} + FILES[name] + (n ? '?again=' + n : ''), SRC).href).catch(e => { if (n === (tried[name] ?? 0)) tried[name] = n + 1; throw e; }); if (m.care) takeCare(m.care); if (m.flight) takeFlight(m.flight); if (m.ways) takeWays(m.ways); if (m.babies) takeBabies(m.babies); Object.assign(IDLE_REACH, m.reach); return m; }`,
  'export const catalog = async () => CATALOG.map(c => ({ ...c }));',
  'export const loadPart = async name => (FILES[name] ? part(name) : null);',
  // Without `moves` only the files that hold these designs, side by side. (Asked for once for each companion: the browser loads a file once.)
  'export async function load(ids, { moves = false } = {}) {',
  '  const found = {};',
  '  await Promise.all(ids.filter(id => DESIGNS[id]).map(async id => {',
  '    const m = await part(moves ? id : DESIGNS[id]);',
  '    if (!moves) { found[id] = m.default[id]; return; }',
  '    registerDesigns(m.extra); registerAbilities(m.abilities); found[id] = m.design;',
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
// (Both bring what was chosen in this way. The clothes first: takePaint tells the runtime that all of it is here.)
const TAKES = [`import { takePaint } from '../${PAINT}';`, `import { takeClothes } from '../${CLOTHES}';`, 'const take = ({ paint, clothes }) => { takeClothes(clothes); takePaint(paint); };'];
const menuLoader = [
  '// Generated by web/build.mjs: the settings sheet and its menu, from their own file next to the script,',
  '// with the menu\'s texts in the language in use (a menu without them is English).',
  "import { loadPart } from './designs.js';",
  "import { loadMenuTexts } from './languages.js';",
  ...TAKES,
  "export const loadMenu = async () => { const [menu] = await Promise.all([loadPart('menu'), loadMenuTexts().catch(() => {})]); take(menu); return menu; };",
].join('\n');
const dueLoader = part => [
  '// Generated by web/build.mjs: the fights, what companions play together, or what plays a Show me, from its own file next to the script.',
  "import { loadPart } from './designs.js';",
  `export default () => loadPart('${part}');`,
].join('\n');
const paintLoader = [
  '// Generated by web/build.mjs: the colors a person chose and clothes, from their own file next to the script.',
  "import { loadPart } from './designs.js';",
  ...TAKES,
  "export default async () => take(await loadPart('colors'));",
].join('\n');
const onDemandLoader = [
  '// Generated by web/build.mjs: what only a page\'s own script asks for, each from its own file next to the script.',
  "import { loadPart } from './designs.js';",
  "export const loadMade = () => loadPart('made');",
  "export const loadDirected = () => loadPart('directed');",
  "export const loadSnow = () => loadPart('snow');",
  'export { loadSnow as weather };',
].join('\n');
const script = await build({
  entryPoints: [path.join(WEB, 'embed.js')], format: 'iife', outfile: out, metafile: true,
  plugins: [loaders({ 'web/designs': registry, 'web/languages': languageLoader, 'web/menu': menuLoader, 'web/on-demand': onDemandLoader, 'runtime/fights-source': dueLoader('fights'), 'runtime/together-source': dueLoader('together'),
    'runtime/showme-source': dueLoader('showme'), 'runtime/paint-source': paintLoader })],
  minify: true, sourcemap: 'linked', sourcesContent: true,
  banner: { js: `/*! Companions ${version} | code: AGPL-3.0-only, Copyright (c) 2026 Ares Empire, source: https://github.com/carlsenares-dev/companions | the characters' owners, credits and licenses: see ${LICENSES} */` },
  // engine/abilities.js imports an ability by URL when it isn't registered yet. A companion's file
  // registers every one it needs before it goes on screen, so that import never happens here; a
  // missing one fails loudly instead of fetching from the page.
  define: scriptDefines,
});
await noWarnings(script);

// ---------- writing ----------
// A map says where each source is, seen from the map. For a script written to a folder outside the repository that would name the
// folders of this computer: it says the same as for one in web/dist, each with its whole path in the repository (../../web/embed.js).
// (What a plugin made has a name with a colon, and no file.)
function mapOf(file) {
  const map = JSON.parse(file.text), from = path.dirname(file.path), up = path.relative(path.join(WEB, 'dist', path.relative(path.dirname(out), from)), ROOT);
  map.sources = map.sources.map(source => (!/^[\w-]+:/.test(source) ? path.join(up, path.relative(ROOT, path.resolve(from, source))).split(path.sep).join('/') : source));
  return JSON.stringify(map);
}
// Files that hold the same already stay as they are, and what an earlier build left is taken out (old files have other names), but only
// in a folder this build made.
const existing = await fs.readdir(partsDir).catch(() => null);
if (existing?.length && !existing.includes(MARK)) { console.error(`${partsDir} exists and wasn't made by this build: move it away first.`); process.exit(1); }
const written = new Map([[path.join(partsDir, MARK), 'Made by web/build.mjs; emptied on the next build.\n'], [path.join(path.dirname(out), LICENSES), licenseTexts]]);
for (const file of [...partFiles, ...script.outputFiles]) written.set(file.path, file.path.endsWith('.map') ? mapOf(file) : file.contents);
for (const [file, contents] of pictures) written.set(path.join(partsDir, pictureFolder, file), contents);
await keepOnly(partsDir, written.keys());
for (const [file, contents] of written) await put(file, contents);

// ---------- sizes ----------
const gz = contents => zlib.gzipSync(contents, { level: 9 }).length;
const sizeOf = new Map(partFiles.filter(f => f.path.endsWith('.js')).map(f => [path.relative(partsDir, f.path).split(path.sep).join('/'), gz(f.contents)]));
const closure = (file, seen = new Set()) => { if (seen.has(file)) return seen; seen.add(file); for (const i of imports[file] || []) closure(i, seen); return seen; };
// (One without a size would count as nothing, and its budget would never stop it.)
function sizeOfFile(file) {
  if (!sizeOf.has(file)) throw new Error(`The build wrote no file called ${file}, so its size can't be counted (web/build.mjs).`);
  return sizeOf.get(file);
}
const partSize = (...names) => [...names.reduce((seen, name) => closure(files[name], seen), new Set())].reduce((n, file) => n + sizeOfFile(file), 0);
const kB = n => (n / 1000).toFixed(1).padStart(6) + ' kB';
const rel = file => path.relative(process.cwd(), file);
const js = script.outputFiles.find(f => f.path === out), scriptGz = gz(js.contents);
console.log(`Script gzip: ${scriptGz} bytes, ${BUDGET - scriptGz} left`);
if (BUDGET - scriptGz < 100) {
  const { inputs } = Object.values(script.metafile.outputs).find(o => o.entryPoint);
  const largest = Object.entries(inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput);
  console.log('Largest sources in the script (minified bytes before gzip)');
  for (const [file, { bytesInOutput }] of largest.slice(0, 12)) console.log(bytesInOutput, file);
}
const designsGz = partSize(...inFiles.map((file, n) => DESIGNS_PART + n));
const designsEach = inFiles.map(({ group, ids }, n) => ({ group, ids, size: partSize(DESIGNS_PART + n) })).sort((a, b) => b.size - a.size);
const each = ids.map(id => [id, partSize(id)]).sort((a, b) => b[1] - a[1]);
console.log(`${ids.length} companions: ${ids.length === index.length ? 'all of them' : ids.join(', ')}`);
console.log(`${rel(out)}  minified ${kB(js.contents.length)}  gzip ${kB(scriptGz)}  (budget ${kB(BUDGET).trim()})`);
console.log(`${rel(partsDir)}/  ${sizeOf.size} files; one companion ${kB(each.at(-1)[1]).trim()} to ${kB(each[0][1]).trim()} (${each[0][0]}) with what it shares`);
console.log(`the designs ${kB(designsGz).trim()} gzip (budget ${kB(DESIGNS_BUDGET).trim()}) in ${inFiles.length} files, one of them up to ${kB(designsEach[0].size).trim()} with what it shares (${designsEach[0].group}; budget ${kB(DESIGNS_FILE_BUDGET).trim()}), all loaded when the settings open`);
console.log(`the settings sheet and its menu ${kB(partSize('menu')).trim()} gzip, loaded when the visitor reaches for the settings`);
console.log(`the still pictures of their moves ${kB([...pictures.values()].reduce((n, file) => n + file.length, 0)).trim()} for all of them, one companion's loaded with its tab Moves`);
console.log(`the colors a person chose and clothes ${kB(partSize('colors')).trim()} gzip, loaded with a companion that has some`);
console.log(`the size and draw rules ${kB(partSize('modes')).trim()} gzip, loaded when starting with a mode`);
console.log(`the fights ${kB(partSize('fights')).trim()} gzip with what they share, loaded when one is due`);
console.log(`parties, dancing and file basketball ${kB(partSize('together')).trim()} gzip, loaded when one is due`);
console.log(`what plays a Show me ${kB(partSize('showme')).trim()} gzip with what it shares, loaded with the first one or the menu`);
console.log(`what sunglasses are made of ${kB(partSize('sunglasses')).trim()} gzip, loaded when somebody puts some on`);
console.log(`the sky windows ${kB(partSize('sky')).trim()} gzip, loaded when somebody would go that way`);
console.log(`the bugs and glitches ${kB(partSize('pests')).trim()} gzip, loaded when the first one is due`);
console.log(`the pointer play ${kB(partSize('pointer')).trim()} gzip with its helpers, loaded with the first invitation`);
console.log(`the companions a page brings itself ${kB(partSize('made')).trim()} gzip and the moves each has, loaded with the first one`);
console.log(`a place or a party a page asks for ${kB(partSize('directed')).trim()} gzip, loaded with the first of them`);
console.log(`the snow ${kB(partSize('snow')).trim()} gzip, loaded when a page wants it`);
console.log(`two building a snowman on a page ${kB([...sizeOf].find(([file]) => file.startsWith('directed-scene-'))[1]).trim()} gzip, loaded with the first one`);
console.log(`languages besides English: ${languages.length ? languages.map(code => `${code} ${kB(partSize('lang-' + code)).trim()} + ${kB(partSize('lang-' + code + '-menu')).trim()} with the menu`).join(', ') + ' gzip' : 'none yet'}`);
if (scriptGz > BUDGET) { console.error(`The script is over budget by ${kB(scriptGz - BUDGET).trim()}.`); process.exit(1); }
if (designsGz > DESIGNS_BUDGET) {
  console.error(`The designs are over budget by ${kB(designsGz - DESIGNS_BUDGET).trim()}: the settings would open too late on a slow line (web/README.md has the times). Make them smaller, or have the menu wait for fewer of them.`);
  process.exit(1);
}
for (const { group, ids, size } of designsEach) if (size > DESIGNS_FILE_BUDGET) {
  console.error(`The file with the designs of ${group} (${ids[0]} to ${ids.at(-1)}) is over budget by ${kB(size - DESIGNS_FILE_BUDGET).trim()} with what it shares: one of them is very large, or DESIGNS_IN_ONE in web/parts.mjs is.`);
  process.exit(1);
}
