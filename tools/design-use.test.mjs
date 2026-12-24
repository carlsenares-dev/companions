// What comes out of the check of a design (engine/design-check.js) is used as the app uses it: in every skin,
// from all sides and in every pose on a canvas stricter than a browser's, then added to the real runtime,
// beside Bit, where it moves. Whatever was wrong in the file: nothing throws, nothing gets a size or a place
// that isn't a number, no canvas gets huge, and Bit goes on.
//   node --test tools/design-use.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { wearAll, LARGEST, MISSING } from './lib/wear-design.mjs';
import { startLive, design as ours } from './live-runtime.mjs';
import { CAREFUL, FAR_OUT, FULL, HARMFUL, PLAYED, art, harm, largest, plain, tallest } from './lib/hostile-designs.mjs';
import { cleanDesign, COLOR_LETTERS, LIMITS } from '../engine/design-check.js';

const { lookFor, skinsFor } = await import('../engine/skins.js');
const { fits, groundLift, heightOf, makeCompanion, onScreen, reachOf } = await import('../engine/companion.js');
const { env } = await import('../engine/core.js');
const { FARTHEST } = await import('../engine/rig.js');
const { coat } = await import('../engine/abilities/paintover.js');
const { headTop } = await import('../engine/abilities/ontop.js');

const clean = design => cleanDesign(design, { made: true }).design;
const passes = HARMFUL.filter(([, , comes]) => typeof comes !== 'string');
const bodies = {
  'one with legs': plain(), 'one without': plain({ more: { legs: undefined } }), 'one that floats': plain({ more: { legs: { style: 'none', length: 4 } } }), 'one of a single row': plain({ more: { art: ['KKKKKK'], legs: undefined } }),
  'one of a single column': plain({ more: { art: art(1, 6), legs: { cols: [0], color: '#123456' } } }), 'the biggest drawing': plain({ more: { art: art(48, 48) } }), 'one with everything': FULL, 'with animations of its own': PLAYED,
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
      assert.ok(!live.painted(MISSING), `${what}, ${key}: a letter without a color`);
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
  assert.ok(seen.side <= LARGEST && seen.sparks < 500, `${what}: ${JSON.stringify(seen)}`);
  return seen;
}

test('without the check the same values do harm', () => {
  const raw = [{ 'body.legs.splay.reach': [0, 0] }, { 'items.sword.art': ['...', '...'] }, { 'shapes.lean': [NaN, 10, 3], 'body.fit': undefined }, { 'body.eyes.iris': '@+constructor' }, { 'body.side.tail.at': ['x', 0] }, { 'body.arms.gripL': 'constructor' }];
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

test('the tallest there can be, and what a small look or side view throws far out', async () => {
  worn('the tallest', clean(tallest())); worn('stretched by half', clean(tallest({ stretched: true })));
  const all = FAR_OUT.map(([what, more, skins]) => [what, clean(plain({ more: { art: art(48, 48), ...more }, ...(skins && { skins }) }))]);
  for (const [what, design] of [...all, ['resized with care', clean(CAREFUL)]]) worn(what, design, { quick: true });
  await use(...all[0]);
});

test('its box for clicks and the canvas it turns on have an end, whatever is drawn', async () => {
  await start();
  const { runtime, all } = live, far = plain({ more: { behind: [[-5000, -5000, ['K']], [5000, 5000, ['K']]] } });
  await runtime.replaceDesign('made', { ...far, id: 'made' });
  await live.step(4);
  for (const rot of [0, 0.5, Math.PI]) {
    all.made.rot = rot;
    await live.step();
    const { l, r, t, b } = all.made.bbox, most = 2 * FARTHEST * all.made.s + 1;
    assert.ok(all.made.rig.px.some(([c]) => c > 4000), 'it is drawn');
    assert.ok(r - l <= most && b - t <= most, `${r - l} x ${b - t}, turned by ${rot}`);
    assert.deepEqual([live.failed(), live.errors], [[], []]);                                      // (a canvas over LARGEST throws)
  }
});

test('how much room it takes has the same end, and what can\'t be seen takes none', async () => {
  await start();
  const { runtime, all } = live, S = 4;
  const worn = async more => {
    await runtime.replaceDesign('made', { ...clean(plain({ more: { art: art(48, 48), palette: { K: '#123456', g: '#123456' }, opacity: { g: 0.1 }, ...more } })), id: 'made' });
    await live.step(4);
    const me = all.made;
    await live.until(() => me.rig, 'it is drawn');
    return { side: reachOf(me), up: heightOf(me, 1), lift: Math.max(...[0.5, 1.5, 3].map(turn => groundLift(me, turn))), where: onScreen(me, S, 0, env.W), low: fits(me, { kind: 'top', geom: () => ({ room: 120 * S, y: 700, x1: 0, x2: env.W }) }, S) };
  };
  const alone = await worn({});
  // A look of one square, so what's 16 squares outside the drawing is hundreds outside of it.
  const small = far => ({ variants: { a: { art: ['K'], behind: [[-16, 0, [far]], [0, -16, [far]]] } }, cycle: { variants: ['a'], every: 5000 } });
  assert.deepEqual(await worn({ behind: [[-16, 0, ['g']], [0, -16, ['g']], [0, 63, ['g']]] }), alone, 'what can\'t be seen');
  assert.deepEqual(await worn(small('g')), await worn({ variants: { a: { art: ['K'] } }, cycle: { variants: ['a'], every: 5000 } }), 'nor beside a small look');
  const far = await worn(small('K'));
  assert.deepEqual([far.side, far.up, far.low], [FARTHEST, FARTHEST, true]);
  assert.deepEqual(far.where, [FARTHEST * S, env.W - FARTHEST * S], 'it can go to and fro');
});

test('the top of its head is a place, also of a head that doesn\'t say how high it is', () => {
  const head = { cols: [1, 8] }, me = makeCompanion(clean(plain({ more: { head, side: { art: art(10, 10), head } } })), 4);
  for (const view of ['front', 'side']) { me.view = view; const { x, y } = headTop(me); assert.ok(Number.isFinite(x) && Number.isFinite(y), `${view}: ${x}, ${y}`); }
});

test('painted over by a friend, what only its skin draws keeps its color', () => {
  const design = clean(plain({ skins: { one: { label: 'One', colors: { z: '#D8343F' }, extra: { front: [[2, -2, ['zz']]] } } } }));
  for (const key of ['gold', 'red', 'sparkle', 'rainbow', 'lava']) {
    const me = makeCompanion(design, 4);
    me.look = lookFor(design, 'one');
    coat(me, key, 1000).progress = 2;
    for (const tag of ['@z', '@K', '@legs', '@main']) for (let c = -5; c < 5; c++) assert.notEqual(me.look.color(tag, c, -5, 0), MISSING, `${key}: ${tag}`);
  }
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
