// The website's script brings the sky windows (engine/skywindows.js) only when somebody would go that way (web/sky-later.js):
// when they're asked for, how a companion gets there meanwhile, and what happens when they can't be had.
// Run: node --test tools/sky-later.test.mjs
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { design } from './live-runtime.mjs';
import * as here from '../engine/skywindows.js';

const ROOT = new URL('..', import.meta.url).href;
// Once they're here they stay. So each test gets engine and runtime of its own: a module that is imported with "?own=1" passes
// that on to all it imports. It has the website's stand-in, and the loader of the script's files is this test's.
const LOADER = 'data:text/javascript,export const loadPart = name => globalThis.loadSkyPart(name);';
registerHooks({ resolve(specifier, context, next) {
  if (specifier === './designs.js' && context.parentURL?.startsWith(ROOT + 'web/sky-later.js?own=')) return { url: LOADER, format: 'module', shortCircuit: true };
  const found = next(specifier, context), own = context.parentURL && new URL(context.parentURL).search;
  if (!own?.startsWith('?own=') || !found.url.startsWith(ROOT)) return found;
  return { ...found, url: (found.url === ROOT + 'engine/skywindows.js' ? ROOT + 'web/sky-later.js' : found.url) + own };
} });

const warn = console.warn;
let live = null, warnings = [], worlds = 0;
console.warn = (...words) => { warnings.push(words.join(' ')); };
process.on('exit', () => { console.warn = warn; });
afterEach(async () => { await live?.stop(); live = null; warnings = []; });

// A duck without its bubble on a pretend page, with an edge far above it, that may go by nothing but sky windows. asked: what the script asked
// for, answered with arrive() or fail(). show(key): a Show me ("far": off to that edge), and whether sky windows were seen.
const ONLY_SKY = { jetpack: false, hook: false, wormhole: false, parachute: false };
async function page(does = ONLY_SKY) {
  const own = `?own=${++worlds}`, asked = [];
  globalThis.loadSkyPart = name => new Promise((resolve, reject) => { asked.push({ name, resolve, reject }); });
  const { startLive } = await import('./live-runtime.mjs' + own), { props } = await import('../engine/stage.js' + own);
  const real = await import('../engine/skywindows.js' + own);        // (this one is the real one: it's asked for from here)
  const duck = design('duck');
  live = await startLive({ designs: { duck: { ...duck, moves: { ...duck.moves, travel: [] }, does } },
    surfaces: [{ id: 'shelf', kind: 'edge', ownerId: 'page', weight: 1, x1: 700, x2: 1150, y: 300 }], options: { companions: ['duck'], alive: false, size: 4 } });
  async function show(key) {
    let answer = null, sky = false;
    live.runtime.showMe.play('duck', key).then(a => { answer = a; });
    await live.until(() => { sky ||= [...props].some(prop => prop.kind === 'skywindows'); return answer; }, 1500);
    return { ...answer, sky };
  }
  return { asked, show, arrive: () => asked.at(-1).resolve(real), fail: () => asked.at(-1).reject(new Error('404')) };
}
const played = sky => ({ played: true, reason: null, sky });

test('in an app they are here from the start', async () => {
  assert.equal(here.skyReady(), true);
  assert.equal(await here.bringSky(), true);
});

test('nobody asks for them who goes another way', async () => {
  const { asked, show } = await page({ skywindows: false });
  for (let i = 0; i < 4; i++) assert.deepEqual(await show('far'), played(false));
  assert.equal(asked.length, 0);
});

test('the first who would go by them asks once and gets there another way; once they are here it goes by them', async () => {
  const { asked, show, arrive } = await page();
  assert.equal(asked.length, 0, 'not at the start');
  for (let i = 0; i < 3; i++) assert.deepEqual(await show('far'), played(false), 'on its way without them');
  assert.deepEqual(asked.map(a => a.name), ['sky'], 'asked once, however long it takes');
  arrive();
  await live.step(2);
  assert.deepEqual(await show('far'), played(true));
  assert.deepEqual([asked.length, live.errors, live.failed(), warnings], [1, [], [], []]);
});

test('a Show me of them waits until they are here, and then plays', async () => {
  const { asked, show, arrive } = await page();
  const shown = show('skywindows');
  await live.step(100);
  assert.equal(asked.length, 1);
  arrive();
  assert.deepEqual(await shown, played(true));
  assert.deepEqual([asked.length, live.errors, live.failed(), warnings], [1, [], [], []]);
});

test('where they can\'t be had everybody goes on without them, a Show me says so, and the next one asks again', async () => {
  const { asked, show, arrive, fail } = await page();
  assert.deepEqual(await show('far'), played(false));
  fail();
  await live.step(2);
  assert.deepEqual(await show('far'), played(false));
  assert.equal(asked.length, 1, 'a trip soon after doesn\'t ask again');
  await live.step(10 * 60 * 1000 / 33);
  assert.deepEqual(await show('far'), played(false));
  assert.equal(asked.length, 2, 'one ten minutes later does');
  fail();
  await live.step(2);
  const shown = show('skywindows');
  await live.step(2);
  fail();
  assert.deepEqual(await shown, { played: false, reason: 'failed', sky: false });
  assert.deepEqual([asked.length, live.errors, live.failed(), warnings.length], [3, [], [], 1]);
  assert.match(warnings[0], /no sky windows for now.*404/);
  const again = show('skywindows');
  await live.step(2);
  arrive();
  assert.deepEqual(await again, played(true));
});
