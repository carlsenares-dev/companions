// The website's script goes without the jetpack, the parachute, the grappling hook and the wormhole (engine/generalways.js): it has
// web/ways-later.js in their place, and the files for modes and for companions a page brings itself ("made") have the real ones. Which file has
// what, that such a companion goes by each of them with the script's own engine, how its falls end, and what is when that file can't be
// had. (In a browser: "the general ways" in web/check.mjs.)
// Run: node --test tools/ways-later.test.mjs
import { afterEach, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { design } from './live-runtime.mjs';
import { ownTravel, possible } from '../engine/catalog.js';
import * as real from '../engine/generalways.js';
import { buildWith } from './lib/build-with.mjs';
import { PLAYED } from './lib/hostile-designs.mjs';

const ROOT = new URL('..', import.meta.url).href, SHARED = Symbol.for('companions.modules');
const FOUR = ['jetpack', 'hook', 'wormhole', 'parachute'], MINE = 'my-robin0000001', mine = { ...PLAYED, id: MINE };

// ---------- the website's files ----------
const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'ways-later-'))), parts = path.join(folder, 'companions'), script = path.join(folder, 'companions.min.js');
process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
let files = [], madeFile = null;
before(() => {
  execFileSync(process.execPath, ['web/build.mjs', '--out', script], { cwd: fileURLToPath(ROOT), stdio: ['ignore', 'ignore', 'inherit'] });
  files = readdirSync(parts).filter(name => name.endsWith('.js'));
  const [one, ...more] = files.filter(name => /^made-[A-Z0-9]{8}\.js$/.test(name));
  assert.deepEqual([!!one, more], [true, []]);
  madeFile = path.join(parts, one);
});
// The repository's files that are in one of them as they are (not something in their place).
function wholeIn(file) {
  const { sources, sourcesContent } = JSON.parse(readFileSync(file + '.map', 'utf8'));
  return sources.map(source => source.replace(/^(\.\.\/)+/, '')).filter((source, i) => {
    const its = new URL(source, ROOT);
    return !source.includes(':') && existsSync(its) && readFileSync(its, 'utf8') === sourcesContent[i];
  });
}

// ---------- worlds ----------
// What came stays. So each test has an engine and a runtime of its own: a module that is imported with "?own=1" passes that on to
// all it imports, also those of the built files. It has the website's stand-in, but not with "?own=real1".
const PARTS = pathToFileURL(parts + path.sep).href;
registerHooks({ resolve(specifier, context, next) {
  const found = next(specifier, context), own = context.parentURL && new URL(context.parentURL).search;
  if (!own?.startsWith('?own=') || !(found.url.startsWith(ROOT) || found.url.startsWith(PARTS))) return found;
  return { ...found, url: (found.url === ROOT + 'engine/generalways.js' && !own.includes('real') ? ROOT + 'web/ways-later.js' : found.url) + own };
} });

let live = null, worlds = 0;
afterEach(async () => { await live?.stop(); live = null; delete globalThis[SHARED]; });

const HIGH = { id: 'high', z: 3, l: 200, t: 160, r: 800, b: 420 }, SIDE = { id: 'side', z: 2, l: 850, t: 380, r: 1190, b: 700 };
const view = windows => ({ occluders: windows, surfaces: windows.map(({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 })) });
// Clawd on a page with two windows. add(does): a companion of the page's own comes as on the website, from the built file.
async function page(windows = [HIGH, SIDE], ids = ['clawd']) {
  const own = `?own=${++worlds}`, load = file => import(`../${file}${own}`);
  const { startLive } = await import('./live-runtime.mjs' + own);
  live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), options: { companions: ids, alive: false, gatherings: 'never' }, ...view(windows) });
  const { props } = await load('engine/stage.js'), travel = await load('engine/travel.js'), { discoverLedges, floorY } = await load('engine/world.js'), { runtime } = live;
  async function add(does = {}) {
    const modules = globalThis[SHARED] = {};
    for (const file of files) for (const [, name] of readFileSync(path.join(parts, file), 'utf8').matchAll(/\?\.\["((?:engine|runtime)\/[\w/-]+\.js)"\]/g)) modules[name] ??= await load(name);
    const file = await import(pathToFileURL(madeFile).href + own);
    (await load('web/ways-later.js')).takeWays(file.ways);                      // (as the script does: part() in web/build.mjs)
    assert.equal(await file.createMade({ runtime: () => runtime, starting: () => null, paint: null }).add(mine), true);
    runtime.setCompanion(MINE, { does: { ...Object.fromEntries(mine.moves.travel.map(way => [way, false])), ...does } });
    runtime.setOnScreen(MINE, true);
    const me = live.all[MINE];
    assert.ok(await live.until(() => me.anchor && !me.moving && me.idle), 'it is there');
    return me;
  }
  const show = async (id, way, each = () => {}) => {
    let answer = null;
    runtime.showMe.play(id, way).then(a => { answer = a; });
    await live.until(() => { each(); return answer; }, 1500);
    return answer;
  };
  const goes = (me, id, dx, how) => runtime.commands.run(me, g => travel.travelTo({ ledge: discoverLedges().find(l => l.id === `${id}:top`), dx, rest: 'stand' }, g, how));
  return { runtime, props, floorY, add, show, goes, put: list => Object.assign(live.screen, view(list)) };
}
const LOOKS = {
  jetpack: me => me.pose.pack === 'jetNew', parachute: me => me.chute === 1,
  hook: (me, props) => [...props].some(p => p.kind === 'hook' && p.owner === me && p.hook), wormhole: (me, props) => [...props].some(p => p.kind === 'wormhole' && p.owner === me && p.open > 0.5),
};

// ---------- which file has what ----------
test('only made companions and modes bring the general ways and their drawings', () => {
  for (const module of ['engine/generalways.js', 'engine/way-art.js']) {
    const has = files.filter(file => wholeIn(path.join(parts, file)).includes(module));
    assert.deepEqual(has.sort(), [path.basename(madeFile), files.find(name => name.startsWith('modes-'))]);
    assert.ok(!wholeIn(script).includes(module));
  }
  const inScript = wholeIn(script), stateless = ['engine/clickable.js', 'engine/made-name.js', 'engine/wander.js'];    // (COPIED in web/build.mjs)
  assert.deepEqual([inScript.includes('engine/generalways.js'), inScript.includes('web/ways-later.js'), inScript.includes('engine/travel.js')], [false, true, true]);
  for (const file of files.filter(name => name.startsWith('made-'))) assert.deepEqual(wholeIn(path.join(parts, file)).filter(name => inScript.includes(name) && !stateless.includes(name)), [], file);
  assert.doesNotMatch(readFileSync(madeFile, 'utf8'), /jetOld/, 'nor is the first jetpack in it, which is only for comparing');
});

test('one of ours that could go by one of them brings them in its file, by the names the script hands on', async t => {
  const ids = JSON.parse(readFileSync(new URL('companions/index.json', ROOT), 'utf8'));
  // (None can today. The build goes by whether one has ways of its own.)
  assert.deepEqual(ids.filter(id => ownTravel(design(id)).length && FOUR.some(way => possible(design(id), way))), []);
  const walker = { ...design('bit'), id: 'walker', name: 'Walker' };
  walker.moves = { ...walker.moves, travel: [] };
  assert.ok(FOUR.every(way => possible(walker, way)));
  const { parts: its, files: all, fileOf, sources } = buildWith(t, [walker], ['bit', 'walker']);
  assert.ok(!sources('c.js').includes('engine/generalways.js'));
  const modules = globalThis[SHARED] = {};
  for (const file of all) for (const [, name] of readFileSync(path.join(its, file), 'utf8').matchAll(/\?\.\["((?:engine|runtime)\/[\w/-]+\.js)"\]/g)) modules[name] ??= await import('../' + name);
  const waysOf = async name => (await import(pathToFileURL(path.join(its, fileOf(name))))).ways, { takeWays, jetpackOldTo, ...handed } = await import('../web/ways-later.js');
  assert.equal(await waysOf('bit'), undefined);
  for (const name of ['walker', 'made']) assert.deepEqual(Object.keys(await waysOf(name)).sort(), Object.keys(handed).sort(), name);
  assert.deepEqual([typeof takeWays, jetpackOldTo], ['function', null]);
  assert.deepEqual(Object.keys(real).sort(), [...Object.keys(handed), 'jetpackOldTo'].sort(), 'everything the real one has');
});

test('travel.js and generalways.js import each other: whichever comes first, every way is there', async () => {
  for (const [own, ...order] of [['?own=real1', 'travel', 'generalways'], ['?own=real2', 'generalways', 'travel']]) {
    for (const name of order) await import(`../engine/${name}.js${own}`);
    const { WAYS, parachuteTo, wormholeEnds } = await import('../engine/travel.js' + own), its = await import('../engine/generalways.js' + own);
    assert.deepEqual([WAYS.jetpack, WAYS.jetpackOld, WAYS.parachute, WAYS.hook, WAYS.wormhole, parachuteTo, wormholeEnds],
      [its.jetpackTo, its.jetpackOldTo, its.parachuteTo, its.hookTo, its.wormholeTo, its.parachuteTo, its.wormholeEnds], order.join());
    assert.ok(Object.values(WAYS).every(way => typeof way === 'function'));
  }
});

// ---------- the companions a page brings itself ----------
test('one that a page brings after a while goes by each of the four, on the page\'s own stage, and ends where it wanted to', async () => {
  const { add, show, props } = await page();
  await live.step(300);
  const me = await add(Object.fromEntries(FOUR.map(way => [way, true])));
  for (const way of [...FOUR, ...FOUR]) {
    let seen = false;
    const answer = await show(MINE, way, () => { seen ||= LOOKS[way](me, props); });
    assert.deepEqual([answer, seen], [{ played: true, reason: null }, true], way);
    assert.ok(await live.until(() => me.idle && me.anchor), way);
    assert.deepEqual([[...props].filter(p => p.owner === me).length, me.pose.pack ?? null, me.chute, me.alpha, me.rot], [0, null, 0, 1, 0], `${way}: nothing is left of it`);
  }
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});

// It stands on the high window with only its parachute on, and that window closes.
async function falling(windows) {
  const world = await page([HIGH, ...windows]), me = await world.add({ parachute: true, jetpack: false, hook: false, wormhole: false, skywindows: false });
  world.goes(me, 'high', 300, 'hop');
  assert.ok(await live.until(() => me.idle && me.anchor?.ledge.ownerId === 'high'), 'it is up there');
  world.put(windows);
  assert.ok(await live.until(() => me.chute === 1 && me.y > 300, 200), 'its parachute is open');
  return { ...world, me, where: () => me.anchor && !me.moving && (me.anchor.ledge.ownerId ?? 'floor') };
}
const LOW = { id: 'low', z: 1, l: 100, t: 640, r: 840, b: 790 };
test('a window that comes up under its open parachute catches it, and it folds up there', async () => {
  const { me, put, where, show } = await falling([LOW]);
  let t = 730;
  for (; t > 260; t -= 45) { put([LOW, { id: 'mid', z: 2, l: 150, t, r: 900, b: t + 200 }]); await live.step(); }
  assert.ok(await live.until(where));
  assert.deepEqual([where(), me.y, me.jump, me.fall ?? null, me.chute], ['mid', t + 45, 0, null, 0]);
  assert.ok(await live.until(() => me.idle));
  assert.equal((await show(MINE, 'jetpack')).played, true, 'and it goes on from there');
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});
test('the window it comes down to closes under its open parachute: it goes on down to the floor', async () => {
  const { me, put, where, floorY } = await falling([LOW]);
  put([]);
  assert.ok(await live.until(where));
  assert.deepEqual([where(), me.y, me.chute, me.fall ?? null], ['floor', floorY(), 0, null]);
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});
test('taken by hand under its open parachute, and let go of again', async () => {
  const { runtime, me, where } = await falling([LOW]);
  runtime.commands.hold(MINE, { x: me.x, y: me.y - 20, pointerId: 1 });
  await live.step(5);
  assert.deepEqual([me.held, me.chute], [true, 0]);
  live.input({ type: 'move', pointerId: 1, x: 500, y: 300 });
  await live.step(3);
  live.input({ type: 'up', pointerId: 1, x: 500, y: 300 });
  assert.ok(await live.until(() => where() && me.idle));
  assert.deepEqual([where(), me.y, me.chute], ['low', 640, 0]);
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});

// ---------- without them ----------
test('as long as they aren\'t here nobody misses them: ours go and fall their own ways, and a Show me of one of the four says no', async () => {
  const { show, put, props } = await page([HIGH, SIDE], ['clawd', 'bit', 'spark']);
  for (const id of ['clawd', 'bit', 'spark']) {
    for (const way of FOUR) assert.deepEqual(await show(id, way), { played: false, reason: 'unknown' }, `${id}: ${way}`);
    for (let i = 0; i < 3; i++) assert.equal((await show(id, 'far')).played, true, id);
  }
  put([]);
  await live.step(3);
  assert.ok(await live.until(() => live.cast.every(me => me.anchor && !me.moving && me.idle)));
  assert.deepEqual([live.cast.map(me => me.anchor.ledge.ownerId ?? 'floor'), [...props].length], [['floor', 'floor', 'floor'], 0]);
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});

test('the script itself: every way has its name from the start, and "made" that can\'t be had leaves no companion that would need one', async t => {
  // (The page is not started here: that takes a browser.)
  // Its own tag is asked for by the document's getters (web/dom.js).
  const { document } = globalThis, its = Object.getPrototypeOf(document), tag = { src: pathToFileURL(script).href, dataset: { autostart: 'false' } };
  Object.setPrototypeOf(document, Object.create(its, { currentScript: { get: () => tag }, scripts: { get: () => [tag] } }));
  t.after(() => { delete globalThis.Companions; Object.setPrototypeOf(document, its); });
  vm.runInThisContext(readFileSync(script, 'utf8'), { filename: script, importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
  const { Companions } = globalThis, modules = () => globalThis[SHARED];
  renameSync(madeFile, madeFile + '.away');
  try { await assert.rejects(Companions.addDesign(mine), /made-/); } finally { renameSync(madeFile + '.away', madeFile); }
  // There are no ways, and there is nobody for them. The names are there all the same: web/directed.js goes by those.
  const { WAYS, wormholeEnds } = modules()['engine/travel.js'], me = { shapes: { normal: { bh: 10, leg: 3, bw: 10 } }, s: 4, x: 0, y: 0 }, nowhere = { ledge: { geom: () => null }, dx: 0 };
  assert.deepEqual(Object.keys(WAYS), ['jetpack', 'parachute', 'hook', 'wormhole', 'hop', 'skywindows']);
  assert.throws(() => wormholeEnds(me, nowhere, null), TypeError);
  // Once it can be had, the next one comes, and they with it.
  assert.equal(await Companions.addDesign(mine), true);
  assert.deepEqual(wormholeEnds(me, nowhere, null), { here: null, there: null });
});
