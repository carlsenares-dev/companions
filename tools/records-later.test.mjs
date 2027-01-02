import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { getEventListeners } from 'node:events';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { setImmediate, setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { test } from 'node:test';
import * as real from '../engine/records.js';
import * as page from '../web/records-later.js';
import { buildWith } from './lib/build-with.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { Canvas } from './recording/canvas.mjs';

test('the website records module exports the same names as the engine', () => {
  assert.deepEqual(Object.keys(page), Object.keys(real));
});

test('ordinary page runs keep their decisions, wake requests and cleanup timing', () => {
  const me = { gen: 2, wakeRequest: { id: 'alarm' } }, other = { gen: 4 };
  const g = { me, n: 2 }, next = { me, n: 3 }, friend = { me: other, n: 4 };
  const what = { id: 'travel' }, decision = page.admit(me, what, [other], { by: other, asked: true });
  assert.equal(page.admit(me, decision), decision);
  assert.deepEqual(decision, { what, by: other, asked: true, members: [me, other] });
  decision.what.id = 'route';
  assert.deepEqual([page.open([g], decision), page.doing(me)], [undefined, undefined]);
  const wake = [];
  page.apart([g, friend], (who, request) => wake.push([who, request]));
  assert.deepEqual(wake, [[me, me.wakeRequest], [other, undefined]]);
  const answer = Promise.resolve();
  assert.equal(page.during(g, decision, token => { assert.equal(token, g); return answer; }), answer);
  page.settling(g);
  assert.equal(page.cleans(g), true);
  page.settling(next);
  assert.equal(page.cleans({ ...next, began: g.n }), false);
  assert.equal(page.cleans(next), true);
});

// What the made-up page is listened to on. Node 26 ends only the last of several listeners with the same signal once it has cleaned up its memory
// (a browser ends them all: web/check.mjs counts them after a stop), so this one sees to their end itself.
class Target extends EventTarget {
  addEventListener(type, fn, options) {
    const { signal, ...rest } = Object(options);
    if (signal?.aborted) return;
    super.addEventListener(type, fn, typeof options === 'boolean' ? options : rest);
    signal?.addEventListener('abort', () => this.removeEventListener(type, fn, options), { once: true });
  }
}
test('a built embed waits for mode records and starts normally if the file is unavailable', async t => {
  // The page supplies a canvas and a floor. The bundle runs its own startup, part loading,
  // runtime and frame loop against them.
  const { parts, fileOf } = buildWith(t, [], ['bit'], tree => {
    const replace = (file, from, to) => {
      const path = join(tree, 'web', file), source = readFileSync(path, 'utf8');
      assert.ok(source.includes(from), file);
      writeFileSync(path, source.replace(from, to));
    };
    replace('dom.js', 'export function reading(doc) {', `export const reading = () => ({
      body: doc => doc.body, documentElement: doc => doc.documentElement
    });
    function browserReading(doc) {`);
    replace('overlay.js', 'export function createOverlay(', `export const createOverlay = () => globalThis.modePage.overlay;
    function browserOverlay(`);
    replace('page-world.js', 'export function createPageWorld(', `export const createPageWorld = () => globalThis.modePage.world;
    function browserWorld(`);
  });
  const script = join(dirname(parts), 'c.js'), part = pathToFileURL(join(parts, fileOf('modes'))).href;
  const tag = { src: pathToFileURL(script).href, dataset: { autostart: 'false' } };
  const doc = Object.assign(new Target(), { readyState: 'complete', documentElement: { lang: 'en' }, createElement: () => new Canvas() });
  Object.setPrototypeOf(doc, Object.create(Target.prototype, {
    currentScript: { get: () => tag },
    scripts: { get: () => [tag] },
  }));
  const noop = () => {}, canvas = Object.assign(new Canvas(), { addEventListener: noop });
  const frames = new Map(), errors = [];
  const requested = Promise.withResolvers();
  let serial = 0, time = performance.now(), attempts = 0, network = 'ready';
  const globals = {
    document: doc, window: new Target(), matchMedia: () => ({ matches: false }),
    modePage: {
      overlay: { canvas, targets: Object.assign(new Target(), { ownerDocument: doc }), setHidden: noop,
        label: noop, dropThings: noop, setRegions: noop, destroy: noop },
      world: { snapshot: () => ({ viewport: { width: 900, height: 600, dpr: 1 } }),
        subscribe: () => noop, asked: () => false, quiet: () => false, layout: noop, destroy: noop },
    },
    requestAnimationFrame: fn => { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame: id => frames.delete(id),
  };
  const saved = Object.fromEntries(Object.keys(globals).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  t.mock.method(console, 'error', (...args) => {
    if (!args.some(arg => typeof arg === 'string' && arg.includes('ExperimentalWarning'))) errors.push(args);
  });
  const loader = registerHooks({
    resolve(specifier, context, next) {
      const found = next(specifier, context);
      if (found.url.split('?')[0] !== part) return found;
      attempts++;
      requested.resolve();
      return { ...found, url: part + '?attempt=' + attempts };
    },
    load(url, context, next) {
      if (url.split('?')[0] !== part) return next(url, context);
      if (network === 'missing') throw Error('unavailable');
      const found = next(url, context);
      return { ...found, source: 'await globalThis.modeDownload;\n' + found.source };
    },
  });
  const shared = Symbol.for('companions.modules'), embed = Symbol.for('companions.embed');
  t.after(async () => {
    try { await globalThis.Companions?.destroy(); }
    finally {
      loader.deregister();
      for (const name of [shared, embed, 'Companions', 'modeDownload']) delete globalThis[name];
      for (const [name, descriptor] of Object.entries(saved)) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else delete globalThis[name];
      }
    }
  });
  vm.runInThisContext(readFileSync(script, 'utf8'), { filename: script, importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
  const api = globalThis.Companions, modules = () => globalThis[shared], cast = () => modules()['engine/companion.js'].cast;
  const mode = () => modules()['engine/modes.js'].screenMode.mode;
  const start = opts => api.start({ companions: ['bit'], settingsButton: false, language: 'en', ...opts });
  async function drawn(count = 10) {
    let pictures = 0;
    const off = api.on('frame', () => pictures++);
    for (let i = 0; i < count; i++) {
      const callbacks = [...frames.values()]; frames.clear();
      for (const frame of callbacks) frame(time += 34);
      await setImmediate();
    }
    off();
    assert.ok(pictures > 0, 'the runtime drew a frame');
    assert.deepEqual(cast().map(me => me.design.id), ['bit']);
    assert.ok(cast()[0].alpha > 0, 'Bit is visible');
    assert.deepEqual(errors, []);
  }

  // Include startup and teardown. Compare call sites as well as values:
  // two draws interchanged must fail even with a fixed generator.
  t.mock.method(performance, 'now', () => time);
  async function trace(opts) {
    const random = Math.random, next = randomFrom(seedOf('ordinary page')), draws = [];
    time = 100000;
    Math.random = function draw() {
      const holder = {}, value = next();
      Error.captureStackTrace(holder, draw);
      draws.push([time, holder.stack.split('\n').slice(1, 3), value]);
      return value;
    };
    try {
      await start(opts);
      assert.equal(mode(), null);
      assert.equal(api.setMode('lively'), false);
      await drawn(300);
      await api.destroy();
      assert.ok(draws.length);
      return draws;
    } finally { Math.random = random; }
  }
  const ordinary = await trace({});
  const download = Promise.withResolvers();
  globalThis.modeDownload = download.promise;
  const starting = start({ mode: 'ambient' });
  try {
    await Promise.race([requested.promise, starting]);
    assert.equal(attempts, 1, 'the page requested its mode');
    assert.deepEqual(cast(), [], 'the first companion waits for the records');
  } finally { download.resolve(); }
  await starting;
  assert.equal(mode(), 'ambient');
  assert.equal(modules()['engine/core.js'].why(cast()[0], 'fight.evil'), false, 'the first run has real admission rules');
  await drawn();
  const changes = [];
  const off = api.on('mode', name => changes.push(name));
  assert.equal(api.setMode('relaxed'), true);
  assert.equal(mode(), 'relaxed');
  assert.deepEqual(changes, ['relaxed']);
  off();
  await api.destroy();

  network = 'missing';
  assert.deepEqual(await trace({ mode: 'ambient' }), ordinary);
  assert.equal(attempts, 2);

  network = 'stalled';
  const late = Promise.withResolvers(), timer = new AbortController();
  globalThis.modeDownload = late.promise;
  try {
    await Promise.race([
      start({ mode: 'ambient' }),
      delay(5000, null, { signal: timer.signal }).then(() => assert.fail('startup waited for a file that never came')),
    ]);
    assert.equal(attempts, 3);
    assert.equal(mode(), null, 'a stalled download leaves normal pace');
    await drawn();
  } finally { timer.abort(); late.resolve(); }
  await setImmediate();
  assert.equal(api.setMode('lively'), false);
  assert.equal(mode(), null);
  await api.destroy();

  await setImmediate();
  assert.deepEqual(await trace({}), ordinary);
  assert.equal(attempts, 3, 'an ordinary page never requests modes');
  for (const target of [doc, globalThis.window, globalThis.modePage.overlay.targets]) for (const type of ['pointerdown', 'pointermove', 'pointerup', 'keydown'])
    assert.equal(getEventListeners(target, type).length, 0, `nobody listens for ${type} after the last stop`);
});
