// Whoever plays none of the animations somebody made does, frame by frame, the very same as with no file at all: two films of a
// companion that lives by itself and is asked for things, everything that is drawn written down (tools/lib/logged-canvas.mjs).
// Picks and switches for files that aren't here change nothing in it, nor do files that nobody picked, or those of another one.
//   node --test tools/own-plays-films-from-outside.test.mjs          (WHO=dog,snowman for others)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as breathe } from 'node:timers/promises';
import { LoggedCanvas, drawnSoFar, emptyLog } from './lib/logged-canvas.mjs';

class Canvas extends LoggedCanvas { style = {}; addEventListener() {} removeEventListener() {} }
globalThis.document = { createElement: () => new Canvas() };   // (before the engine, which makes some as it loads)
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
const { createRuntime } = await import('../runtime/index.js'), { randomFrom, seedOf } = await import('../preview/gallery/random.js');
const { momentsOf, madeId } = await import('./lib/our-plays.mjs');

const WHO = process.env.WHO?.split(',') ?? ['bit', 'bee', 'snowman', 'terminal', 'clawd'];
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)));
const WINDOWS = [{ id: 'a', l: 120, t: 420, r: 620, b: 640, z: 3 }, { id: 'b', l: 640, t: 300, r: 1120, b: 560, z: 4 }], KEYS = ['nap', 'pests:bug', 'near', 'far', 'dance.sway'];

// A minute of its own, then what it's asked for. saved: what its settings hold at the start. does(runtime, i): before frame i.
async function film(id, { saved = null, does = () => {} } = {}) {
  let time = 1000, n = 0;
  const { random } = Math, frames = new Map(), said = [], other = id === 'duck' ? 'bit' : 'duck', text = new Map(saved ? [[`companion.${id}`, JSON.stringify(saved)]] : []), consoleError = console.error;
  console.error = error => { said.push(String(error?.stack ?? error)); };
  Math.random = randomFrom(seedOf(id));
  emptyLog();
  const runtime = await createRuntime({ canvas: new Canvas(300, 150, { counts: true }), designs: { [id]: read(id), [other]: read(other), cactus: read('cactus') }, options: { companions: [id, other], size: 4, activity: 'lively' },
    clock: { now: () => time, requestFrame: cb => { frames.set(++n, cb); return n; }, cancelFrame: which => frames.delete(which) }, storage: { get: key => text.get(key) ?? null, set: (key, value) => text.set(key, value) },
    world: { snapshot: () => ({ viewport: { width: 1200, height: 800, dpr: 1 }, occluders: WINDOWS, surfaces: WINDOWS.map(({ id: which, l, r, t }) => ({ id: `${which}:top`, ownerId: which, kind: 'edge', x1: l, x2: r, y: t })) }) } });
  const seen = [], step = async () => { does(runtime, seen.length); time += 33; const now = [...frames.values()]; frames.clear(); for (const cb of now) cb(time); await breathe(); seen.push(drawnSoFar()); };
  try {
    runtime.start();
    for (let i = 0; i < 1200; i++) await step();
    runtime.setOptions({ alive: false });
    for (const key of KEYS) { let over = false; runtime.showMe.play(id, key).then(() => { over = true; }); for (let i = 0; i < 900 && !over; i++) await step(); }
    assert.deepEqual(said, []);
    return seen;
  } finally {
    const gone = runtime.destroy();
    for (let i = 0; i < 20; i++) { time += 33; const now = [...frames.values()]; frames.clear(); for (const cb of now) cb(time); await breathe(); }
    await gone;
    Math.random = random; console.error = consoleError;
  }
}
const same = (got, whole, what) => { const at = whole.findIndex((frame, i) => frame !== got[i]); assert.ok(at < 0 && got.length === whole.length, `${what}: another picture from frame ${at} on (${whole.length} and ${got.length} frames)`); };

for (const id of WHO) test(`${id} without an animation that plays: every frame is as without any file`, async () => {
  const files = momentsOf(read(id)), some = Object.values(files).filter(({ play }) => !['idle', 'dance'].includes(play.as)), strangers = Object.values(momentsOf(read('cactus')));
  const plays = Object.fromEntries(some.map(({ play }) => [play.as, play.id])), whole = await film(id);
  assert.ok(new Set(whole).size > 1000, 'there is something to see');
  same(await film(id), whole, 'the same once more');
  same(await film(id, { saved: { plays, does: { [`${id}.${madeId(4)}`]: false } } }), whole, 'picked and switched off, and no file is here');
  same(await film(id, { does: (runtime, i) => { if (i % 50 === 7) runtime.setOwn(id, i % 100 === 7 ? { animations: [] } : { skins: [], animations: [] }); } }), whole, 'empty lists');
  const comeAndGo = (runtime, i) => { if (i % 40 === 9) runtime.setOwn(id, { animations: some.slice(i / 40 % 4) }); }, set = settings => (runtime, i) => { if (i % 90 === 11) runtime.setCompanion(id, settings); };
  same(await film(id, { does: comeAndGo }), whole, 'files come and go that nobody picked');
  // (Settings that are set again can show by themselves, in the middle of a move: so that is what these are compared with.)
  same(await film(id, { does: (...at) => { comeAndGo(...at); set({ plays: {} })(...at); } }), await film(id, { does: set({}) }), 'and none is picked, again and again');
  same(await film(id, { does: (runtime, i) => { if (i % 60 === 5) runtime.setOwn('cactus', { animations: strangers.slice(i / 60 % 4) }); if (i === 20) runtime.setCompanion('cactus', { plays: { walk: madeId(1), sleep: madeId(2) } }); } }), whole, 'files of one that isn\'t on the screen');
});
