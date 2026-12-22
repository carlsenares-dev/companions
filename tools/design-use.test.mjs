// What comes out of the check of a design (engine/design-check.js) is used as the app uses it: in every skin,
// from all sides and in every pose on a canvas stricter than a browser's, then added to the real runtime,
// beside Bit, where it moves. Whatever was wrong in the file: nothing throws, nothing gets a size or a place
// that isn't a number, no canvas gets huge, and Bit goes on.
//   node --test tools/design-use.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { wearAll, LARGEST } from './lib/wear-design.mjs';
import { startLive, design as ours } from './live-runtime.mjs';
import { FULL, HARMFUL, art, harm, largest, plain } from './lib/hostile-designs.mjs';
import { cleanDesign, COLOR_LETTERS, LIMITS } from '../engine/design-check.js';

const { lookFor, skinsFor } = await import('../engine/skins.js');
const { makeCompanion, reachOf } = await import('../engine/companion.js');

const clean = design => cleanDesign(design, { made: true }).design;
const passes = HARMFUL.filter(([, , comes]) => typeof comes !== 'string');
const bodies = {
  'one with legs': plain(), 'one without': plain({ more: { legs: undefined } }), 'one that floats': plain({ more: { legs: { style: 'none', length: 4 } } }), 'one of a single row': plain({ more: { art: ['KKKKKK'], legs: undefined } }),
  'one of a single column': plain({ more: { art: art(1, 6), legs: { cols: [0], color: '#123456' } } }), 'the biggest drawing': plain({ more: { art: art(48, 48) } }), 'one with everything': FULL,
};

// In the runtime, one after the other in the place of the last, so Bit sees them all. (Only once wearAll is
// done: both use the engine's one clock.)
let live = null;
afterEach(async () => { await live?.stop(); live = null; });
async function start() {
  live = await startLive({ designs: { bit: ours('bit') }, options: { companions: ['bit'], alive: false, gatherings: 'never' }, surfaces: [] });
  await live.step(30);
  await live.runtime.addDesign({ ...plain(), id: 'made' });
  await live.runtime.setOnScreen('made', true);
  await live.step(30);
}
// Its moves, each for so many frames at most. Returns those it couldn't do: [key, why].
async function use(what, design, { frames = 60 } = {}) {
  if (!live) await start();
  const { runtime, all, cast } = live, id = 'made';
  await runtime.replaceDesign(id, { ...design, id });
  await live.step(4);
  for (const look of skinsFor(design)) {
    runtime.setCompanion(id, { skin: look });
    for (const face of [1, -1]) { all[id].face = face; await live.step(); }
  }
  const { travel = [], idle = [] } = design.moves, keys = new Set(runtime.showMe.list(id).map(e => e.key)), refused = [];
  for (const key of ['near', 'pests:bug', 'nap', travel[0], idle[0], 'jetpack']) {
    if (!keys.has(key)) continue;
    let done = false;
    runtime.showMe.play(id, key).then(({ played, reason }) => { done = true; if (!played && reason !== 'replaced') refused.push([key, reason]); });
    for (let i = 0; i < frames && !done; i++) {
      await live.step();
      for (const v of Object.values(all[id].bbox || {})) assert.ok(Number.isFinite(v), `${what}, ${key}: its box`);
    }
  }
  assert.deepEqual([live.failed(), live.errors, cast.map(c => c.design.id).sort()], [[], [], ['bit', id]], what);
  const box = all.bit.bbox;
  await live.step(2);
  assert.ok(all.bit.bbox && all.bit.bbox !== box, `${what}: Bit is still drawn`);
  return refused;
}

function worn(what, design, options) {
  let seen;
  try { seen = wearAll(design, options); } catch (e) { throw new Error(`${what}: ${e.stack}`); }
  assert.ok(seen.side <= LARGEST && seen.reach < 100 && seen.sparks < 500, `${what}: ${JSON.stringify(seen)}`);
  return seen;
}

test('without the check the same values do harm', () => {
  const raw = [{ 'body.legs.splay.reach': [0, 0] }, { 'items.sword.art': ['...', '...'] }, { 'shapes.lean': [NaN, 10, 3], 'body.fit': undefined }, { 'body.eyes.iris': '@+constructor' }, { 'body.behind': [[1e6, 0, ['K']]] }, { 'body.side.tail.at': ['x', 0] }, { 'body.arms.grip': 'constructor' }];
  worn('all fields', FULL, { quick: false });
  for (const changes of raw) assert.throws(() => wearAll(harm(changes)), Error, JSON.stringify(changes));
});

test('each kind of body, and all fields at once', async () => {
  const all = Object.entries(bodies).map(([what, design]) => [what, clean(design)]);
  for (const [what, design] of all) worn(what, design);
  for (const [what, design] of all) assert.deepEqual(await use(what, design, { frames: 900 }), [], what);
});

test('what is left of each harmful file', async () => {
  const all = passes.map(([what, changes]) => [what, clean(harm(changes))]);
  for (const [what, design] of all) worn(what, design, { quick: true });
  for (const [what, design] of all) await use(what, design);
});

test('three wrong values at once', async () => {
  const all = [];
  for (let i = 0; i < passes.length; i++) {
    const three = [0, 7, 19].map(k => passes[(i + k) % passes.length]), what = three.map(([name]) => name).join(', ');
    let design;
    try { design = clean(three.reduce((all, [, changes]) => harm(changes, all), FULL)); } catch (e) { assert.equal(e.name, 'DesignError', `${what}: ${e.stack}`); continue; }
    worn(what, design, { quick: true });
    all.push([what, design]);
  }
  assert.ok(all.length > passes.length / 2);
  for (const [what, design] of all.filter((_, i) => i % 5 === 0)) await use(what, design);
});

test('the largest there can be', async t => {
  const design = clean(largest({ letters: COLOR_LETTERS.slice(0, LIMITS.letters) }));
  const { squares } = worn('the largest', design);
  assert.ok(squares > LIMITS.squares / 2 && squares <= LIMITS.squares, `${squares} squares in a frame`);
  // Every skin worn for the first time: under a quarter of a second for all, or twice that on a slow computer.
  const times = [];
  for (let i = 0; i < 3; i++) {
    const again = structuredClone(design), start = process.cpuUsage(), me = makeCompanion(again, 4);
    for (const key of skinsFor(again)) { me.look = lookFor(again, key); reachOf(me); }
    const { user, system } = process.cpuUsage(start);        // (its own time, on a busy computer too)
    times.push((user + system) / 1000);
  }
  t.diagnostic(`every skin for the first time: ${times.map(Math.round).join(', ')} ms`);
  assert.ok(Math.min(...times) < 500, `${times.map(Math.round)} ms`);
  await use('the largest', design);
});
