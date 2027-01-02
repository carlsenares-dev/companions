// The website's script brings the bugs and glitches (engine/pestkinds.js) only when the first one is due (web/pests-later.js): when
// they're asked for, what a companion does until they're here, whose bug still comes then, and what happens when they can't be had.
// Run: node --test tools/pests-later.test.mjs
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { design, startLive as startHere } from './live-runtime.mjs';
import { answer, pickUp, website } from './lib/comes-later.mjs';
import * as here from '../engine/pestkinds.js';
import { attackOf } from '../engine/acts.js';

const ROOT = new URL('..', import.meta.url).href;
// Once they're here they stay. So each test gets engine and runtime of its own: a module that is imported with "?own=1" passes
// that on to all it imports. It has the website's stand-in, and the loader of the script's files is this test's. With "?own=app1"
// it has them from the start, as an app does.
const LOADER = 'data:text/javascript,export const loadPart = name => globalThis.loadPestsPart(name);';
registerHooks({ resolve(specifier, context, next) {
  if (specifier === './designs.js' && context.parentURL?.startsWith(ROOT + 'web/pests-later.js?own=')) return { url: LOADER, format: 'module', shortCircuit: true };
  const found = next(specifier, context), own = context.parentURL && new URL(context.parentURL).search;
  if (!own?.startsWith('?own=') || !found.url.startsWith(ROOT)) return found;
  return { ...found, url: (found.url === ROOT + 'engine/pestkinds.js' && !own.includes('app') ? ROOT + 'web/pests-later.js' : found.url) + own };
} });

const warn = console.warn, random = Math.random;
let live = null, warnings = [], worlds = 0;
console.warn = (...words) => { warnings.push(words.join(' ')); };
process.on('exit', () => { console.warn = warn; });
afterEach(async () => { await live?.stop(); live = null; warnings = []; Math.random = random; });

// Companions on a pretend page whose life is only going about, resting and bugs; the person is there all the time, so nobody naps. asked: what the script asked for, answered with
// arrive() or fail(). bugs(true): from now on the next thing each of them does is a bug, bugs('glitch'): a glitch, bugs(false):
// something else. came: whose each pest was that there has been, kinds: what each was. TURN: frames after which every one of them has
// had another turn.
const QUIET = Object.fromEntries(['sunglasses', 'chair', 'think', 'babies', 'wander', 'pointer', 'fight.duel', 'fight.evil', 'party.host', 'party.join',
  'basketball.throw', 'basketball.catch'].map(id => [id, false]));
const TURN = 450, MINUTE = Math.ceil(60 * 1000 / 33);
async function page(ids = ['duck'], { app = false } = {}) {
  const own = `?own=${app ? 'app' : ''}${++worlds}`, asked = [], came = new Map();
  globalThis.loadPestsPart = name => new Promise((resolve, reject) => { asked.push({ name, resolve, reject }); });
  const { startLive } = await import('./live-runtime.mjs' + own), { props } = await import('../engine/stage.js' + own);
  const real = await import('../engine/pestkinds.js' + own);        // (this one is the real one: it's asked for from here)
  const designs = Object.fromEntries(ids.map(id => { const own = design(id); return [id, { ...own, moves: { ...own.moves, idle: [], travel: [], sleep: undefined } }]; }));
  live = await startLive({ designs, saved: Object.fromEntries(ids.map(id => ['companion.' + id, JSON.stringify({ does: QUIET })])), options: { companions: ids } });
  live.runtime.on('frame', () => { live.input({ type: 'idle', ms: 0 }); for (const prop of props) if (prop.kind === 'pest' && !came.has(prop)) came.set(prop, prop.owner?.design.id); });
  // (How likely each thing is: nextThings in engine/acts.js. The pests are the last ones there, the glitch after the bug, and what is
  // under 0.98 is none.)
  const seeded = Math.random, bugs = what => { Math.random = () => (what === 'glitch' ? 0.999 : what ? 0.99 : 0.98 * seeded()); };
  bugs(false);
  return { asked, came: () => [...came.values()].sort(), kinds: () => [...came.keys()].map(prop => prop.type), left: () => [...props].filter(prop => prop.kind === 'pest').length, bugs, real,
    arrive: () => asked.at(-1).resolve(real), fail: () => asked.at(-1).reject(new Error('404')) };
}
// What a Show me that plays to its end came to.
async function ended(shown) {
  let said = null;
  shown.then(a => { said = a; });
  await live.until(() => said, 6000);
  return said;
}
const clean = () => assert.deepEqual([live.errors, live.failed()], [[], []]);
const played = { played: true, reason: null };

test('in an app they are here from the start, and a bug that is due comes at once', async () => {
  assert.equal(here.pestsReady(), true);
  assert.equal(await here.bringPests(), true);
  const { bugs, came, asked } = await page(['duck'], { app: true });
  bugs(true);
  assert.ok(await live.until(() => came().length, TURN), 'with its first turn');
  assert.equal(asked.length, 0);
  clean();
});

test('nobody asks for them before one is due', async () => {
  const { asked, came } = await page();
  await live.step(20 * TURN);
  assert.deepEqual([asked.length, came(), warnings], [0, [], []]);
  clean();
});

test('the first bug waits for its file, its companion goes on living meanwhile, and then the bug comes once', async () => {
  const { asked, bugs, arrive, came, left } = await page(), { duck } = live.all, at = new Set();
  bugs(true);
  assert.ok(await live.until(() => asked.length, TURN));
  assert.deepEqual(asked.map(a => a.name), ['pests']);
  await live.step(2 * TURN);
  assert.deepEqual([asked.length, came()], [1, []], 'asked once, however many are due while it loads');
  bugs(false);
  for (let i = 0; i < 4 * TURN; i++) { await live.step(); at.add(Math.round(duck.x)); }
  assert.ok(at.size > 20, 'it goes about');
  assert.deepEqual(came(), []);
  arrive();
  assert.ok(await live.until(() => came().length, 2 * TURN), 'the one that waited comes');
  assert.ok(await live.until(() => !left(), 900), 'and is dealt with as ever');
  await live.step(6 * TURN);
  assert.deepEqual([came(), asked.length, warnings], [['duck'], 1, []], 'no other one comes for it');
  clean();
});

test('what is due stays what it is, whatever else falls due while it loads', async () => {
  for (const [first, then, kind] of [[true, 'glitch', 'bug'], ['glitch', true, 'glitch']]) {
    const { asked, bugs, arrive, kinds } = await page();
    bugs(first);
    assert.ok(await live.until(() => asked.length, TURN));
    bugs(then);
    await live.step(3 * TURN);
    bugs(false);
    arrive();
    await live.step(6 * TURN);
    assert.deepEqual([kinds(), asked.length], [[kind], 1]);
    clean();
    await live.stop();
  }
});

test('two that are to meet one while it loads ask once, and each meets its own', async () => {
  const { asked, bugs, arrive, came } = await page(['duck', 'bit']);
  bugs(true);
  assert.ok(await live.until(() => asked.length, TURN));
  await live.step(2 * TURN);
  bugs(false);
  arrive();
  await live.step(6 * TURN);
  assert.deepEqual([came(), asked.length, warnings], [['bit', 'duck'], 1, []]);
  clean();
});

for (const [what, take] of [
  ['picked up', async () => { const letGo = await pickUp(live, 'duck'); await live.step(30); letGo(); }],
  ['sent off', async () => { live.runtime.setOnScreen('duck', false); await live.step(60); live.runtime.setOnScreen('duck', true); }],
  ['taken for a Show me', async () => { assert.deepEqual(await ended(live.runtime.showMe.play('duck', 'near')), played); }],
]) {
  test(`one ${what} while its bug's file loads meets none when it is here`, async () => {
    const { asked, bugs, arrive, came } = await page();
    bugs(true);
    assert.ok(await live.until(() => asked.length, TURN));
    bugs(false);
    await take();
    arrive();
    await live.step(6 * TURN);
    assert.deepEqual([came(), asked.length, warnings], [[], 1, []]);
    bugs(true);
    assert.ok(await live.until(() => came().length, 2 * TURN), 'the next one that is due comes');
    clean();
  });
}

test('one that is gone for good when the file comes meets none, and nothing is left of its bug', async () => {
  const { asked, bugs, arrive, came, left } = await page(['duck', 'bit']);
  bugs(true);
  assert.ok(await live.until(() => asked.length, TURN));
  await live.step(2 * TURN);
  bugs(false);
  live.runtime.setOnScreen('duck', false);
  arrive();
  await live.step(6 * TURN);
  assert.deepEqual([came(), left(), live.cast.map(me => me.design.id)], [['bit'], 0, ['bit']]);
  clean();
});

test('where they can\'t be had there are no bugs and everything else goes on; it is said once, and tried again ten minutes later', async () => {
  const { asked, bugs, arrive, fail, came } = await page(), { duck } = live.all, at = new Set();
  let frames = 0;                                                    // since it failed last
  live.runtime.on('frame', () => { frames++; });
  const until = minutes => live.step(minutes * MINUTE - frames);
  bugs(true);
  assert.ok(await live.until(() => asked.length, TURN));
  fail(); frames = 0;
  await live.step(10 * TURN);
  assert.equal(asked.length, 1, 'not with every bug that is due');
  bugs(false);
  for (let i = 0; i < 4 * TURN; i++) { await live.step(); at.add(Math.round(duck.x)); }
  assert.ok(at.size > 20, 'it goes about');
  assert.deepEqual(await ended(live.runtime.showMe.play('duck', 'near')), played);
  bugs(true);
  await until(9.9);
  assert.equal(asked.length, 1, 'not before ten minutes have gone by');
  await live.until(() => asked.length > 1, 2 * TURN);
  assert.equal(asked.length, 2, 'then it asks again');
  fail(); frames = 0;
  await until(9.9);
  assert.deepEqual([asked.length, came(), warnings.length], [2, [], 1]);
  assert.match(warnings[0], /no bugs for now.*404/);
  await live.until(() => asked.length > 2, 2 * TURN);
  assert.equal(asked.length, 3);
  arrive();
  assert.ok(await live.until(() => came().length, 2 * TURN), 'and once they are here one comes');
  assert.equal(warnings.length, 1);
  clean();
});

test('a Show me of a bug, a glitch or an attack on one waits until they are here, and then plays', async () => {
  for (const [id, key, kind] of [['duck', 'pests:bug', 'bug'], ['duck', 'pests:glitch', 'glitch'], ['bit', 'attack.pixelfight.squash', 'bug']]) {
    const { asked, arrive, came } = await page([id]);
    assert.ok(live.runtime.showMe.list(id).some(entry => entry.key === key), key);
    const shown = live.runtime.showMe.play(id, key);
    await live.step(100);
    assert.deepEqual([asked.map(a => a.name), came()], [['pests'], []], key);
    arrive();
    assert.ok(await live.until(() => came().length, 300), key);
    assert.equal([...live.runtime.inspect.props].find(prop => prop.kind === 'pest').type, kind);
    assert.deepEqual([await ended(shown), asked.length, warnings], [played, 1, []]);
    clean();
    await live.stop();
  }
});

test('other Show me\'s don\'t ask for them, nor does a duel, whose attacks are the same', async () => {
  const { asked, came } = await page(['bit', 'ares']);
  for (const key of ['near', 'dance.bounce', 'nap', 'fight.duel']) assert.deepEqual(await ended(live.runtime.showMe.play('bit', key)), played, key);
  assert.deepEqual([asked.length, came(), warnings], [0, [], []]);
  clean();
});

test('a bug that is due and a Show me of one that are asked for while it loads bring it once; where it can\'t be had the Show me says so', async () => {
  const { asked, bugs, arrive, fail, came } = await page(['duck', 'bit']);
  bugs(true);
  assert.ok(await live.until(() => asked.length, TURN));
  bugs(false);
  const shown = live.runtime.showMe.play('bit', 'pests:bug');
  await live.step(30);
  assert.equal(asked.length, 1);
  fail();
  assert.deepEqual(await answer(live, shown), { played: false, reason: 'failed' });
  assert.deepEqual([came(), warnings.length], [[], 1]);
  const again = live.runtime.showMe.play('bit', 'pests:bug');
  await live.step(5);
  assert.equal(asked.length, 2, 'a Show me asks again at once');
  arrive();
  assert.ok(await live.until(() => came().includes('bit'), 300));
  assert.deepEqual(await ended(again), played);
  clean();
});

test('destroyed while it loads: nothing is left, nothing comes of it afterwards, and a Show me that waited says so', async () => {
  const { asked, bugs, arrive, came, left } = await page(['duck', 'bit']);
  bugs(true);
  assert.ok(await live.until(() => asked.length, TURN));
  let said = null;
  live.runtime.showMe.play('bit', 'pests:bug').then(a => { said = a; });
  await live.step(5);
  await live.runtime.destroy();
  await live.step(5);
  assert.deepEqual(said, { played: false, reason: 'paused' });
  arrive();
  await live.step(4 * TURN);
  assert.deepEqual([came(), left(), asked.length, warnings], [[], 0, 1, []]);
  clean();
});

test('a file that fails to come after the end says nothing of an error, either', async () => {
  const { asked, bugs, fail, left } = await page();
  bugs(true);
  assert.ok(await live.until(() => asked.length, TURN));
  await live.runtime.destroy();
  fail();
  await live.step(20);
  assert.deepEqual([left(), live.errors, warnings.length <= 1], [0, [], true]);
});

test('the website has one copy of them, in a file nobody else brings, and a bug of that file meets a companion on the script\'s own stage', async t => {
  const { parts, files, script, text, holding, takeModules } = await website(t);
  const its = files.find(name => /^pests-[A-Z0-9]{8}\.js$/.test(name));
  assert.deepEqual(await holding('engine/pestkinds.js'), ['companions/' + its]);
  assert.deepEqual(await holding('engine/pests.js'), ['c.js'], 'what an attack does with one is in the script alone');
  assert.ok(script.includes('pests,' + its.slice(-11, -3)), 'the script knows its name');
  assert.deepEqual(files.filter(name => name !== its && text.get(name).includes(its)), [], 'nobody else brings it');
  await takeModules();
  const brought = await import(pathToFileURL(path.join(parts, its)));
  assert.notEqual(brought.spawnPest, here.spawnPest, '(the build\'s own, not the repository\'s)');
  live = await startHere({ designs: { duck: design('duck') }, options: { companions: ['duck'], alive: false } });
  const { props } = live.runtime.inspect, { duck } = live.all;
  await live.until(() => duck.anchor && duck.idle);
  for (const type of ['bug', 'glitch']) {
    let pest = null, over = false;
    live.runtime.commands.run(duck, async g => { pest = brought.spawnPest(g, duck.anchor, type); await brought.pestAppears(g, pest); await attackOf(duck)(g, pest); over = true; });
    assert.ok(await live.until(() => pest && props.has(pest)), type);
    assert.ok(await live.until(() => over, 900), type);
    assert.deepEqual([pest.alive, props.has(pest)], [false, false], type);
  }
  clean();
});
