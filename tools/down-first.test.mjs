// One that is in the air when something else begins for it (somebody clicks it, its settings change) comes down first, the way it falls.
// Nobody is on the next surface from one frame to the next. So it is when it does something with others.   node --test tools/down-first.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { discoverLedges } from '../engine/world.js';
import { arrive, travelTo } from '../engine/travel.js';
import { duelOn } from '../engine/duel.js';

// A window in front, higher up, over a part of another one.
const HIGH = { id: 'high', z: 2, l: 200, t: 200, r: 800, b: 500 }, LOW = { id: 'low', z: 1, l: 100, t: 420, r: 1100, b: 760 };
const edge = ({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 });
const FAR = 75;                                            // px in a frame: none falls or leaps faster than that here
const seen = me => me.y - (me.jump || 0);

async function onTheHighOne(id, run) {
  const live = await startLive({ designs: { [id]: design(id) }, options: { gatherings: 'never', alive: false, companions: [id] }, surfaces: [HIGH, LOW].map(edge), occluders: [LOW, HIGH] });
  const me = live.all[id], { runtime, step, until, screen } = live;
  try {
    await step(3);
    runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'high:top'), dx: 300, rest: 'stand' }, g));
    await step(2);
    assert.ok(await until(() => me.anchor?.ledge.ownerId === 'high' && !me.moving && me.idle), 'it gets there');
    await step(3);
    Object.assign(screen, { occluders: [LOW], surfaces: [edge(LOW)] });       // the window is closed
    await run({ ...live, me });
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}
// So many frames, none with a jump in it. What it did in them: the heights it was at.
async function calmly({ me, step }, frames) {
  const at = [seen(me)];
  for (let i = 0; i < frames; i++) { await step(); at.push(seen(me)); assert.ok(Math.abs(at.at(-1) - at.at(-2)) < FAR, `from ${at.at(-2)} to ${at.at(-1)} in frame ${i}`); }
  return at;
}

for (const id of ['bit', 'clawd', 'dino']) for (const after of [1, 3, 9]) {
  test(`${id}, clicked ${after} frames after its window went, falls to the next one`, () => onTheHighOne(id, async live => {
    const { me, input } = live;
    const before = await calmly(live, after);
    const pointer = { x: me.x, y: seen(me) - 3 * me.s, pointerId: 1, button: 0 };
    input({ type: 'down', ...pointer }); input({ type: 'up', ...pointer });
    const at = await calmly(live, 260);
    // (From the moment its window went: whoever falls fast is nearly down by the ninth frame.)
    assert.ok([...before, ...at.slice(1)].filter(y => y > HIGH.t + 20 && y < LOW.t - 20).length > 2, 'it is seen on its way');
    assert.ok(me.anchor?.ledge.ownerId === 'low' || me.moving, 'and got there');
  }));
}

test('one that is told something new while it falls falls on, and does it then', () => onTheHighOne('bit', async live => {
  const { me, runtime } = live;
  await calmly(live, 8);
  let where = null;
  runtime.commands.run(me, async () => { where = [me.anchor?.ledge.ownerId, seen(me)]; });
  const at = await calmly(live, 120);
  assert.deepEqual(where, ['low', LOW.t]);
  assert.ok(at.some(y => y > HIGH.t + 20 && y < LOW.t - 20));
}));

// ---------- with others ----------
// Clawd flies from the lower window to the higher one, where that is far above, and Bit stands on the lower one.
const TOP = { id: 'top', z: 1, l: 700, t: 200, r: 1150, b: 400 }, WIDE = { id: 'wide', z: 1, l: 50, t: 600, r: 1150, b: 780 };
async function oneInTheAir(run) {
  const live = await startLive({ designs: { clawd: design('clawd'), bit: design('bit') }, options: { gatherings: 'never', alive: false, companions: ['clawd', 'bit'] }, surfaces: [TOP, WIDE].map(edge), occluders: [TOP, WIDE] });
  const { clawd, bit } = live.all, { runtime, step, until } = live, on = id => discoverLedges().find(l => l.id === `${id}:top`);
  try {
    await step(3);
    for (const [me, x] of [[clawd, 150], [bit, 400]]) runtime.commands.run(me, async () => arrive(me, { ledge: on('wide'), dx: x - WIDE.l, rest: 'stand' }));
    await step(20);
    runtime.commands.run(clawd, g => travelTo({ ledge: on('top'), dx: 200, rest: 'stand' }, g, 'jetpack'));
    assert.ok(await until(() => clawd.moving && clawd.y < 420, 300), 'it is up in the air');
    await run({ ...live, clawd, bit });
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}
// So many frames, or until `done`: none in which one of them is somewhere else all at once.
async function together(step, all, frames, done = () => false) {
  for (let i = 0; i < frames && !done(); i++) {
    const was = all.map(me => [me.x, seen(me)]);
    await step();
    all.forEach((me, k) => { const far = Math.hypot(me.x - was[k][0], seen(me) - was[k][1]); assert.ok(far < FAR, `${me.design.id} went ${Math.round(far)} px in frame ${i}`); });
  }
}

test('asked into something with another one while it is in the air, it comes down first, and the other one waits', () => oneInTheAir(async ({ clawd, bit, runtime, step }) => {
  let begun = null;
  const { x } = bit;
  runtime.commands.runPair(clawd, bit, async () => { begun = [clawd, bit].map(me => [me.anchor?.ledge.ownerId, me.moving]); });
  await together(step, [clawd, bit], 400, () => begun);
  assert.deepEqual([begun, bit.x], [[['wide', false], ['wide', false]], x]);
}));

test('so it does for a duel that Show me asks for', () => oneInTheAir(async ({ clawd, bit, runtime, step }) => {
  runtime.showMe.play('clawd', 'fight.duel', { with: 'bit' });
  await together(step, [clawd, bit], 600, () => duelOn());
  assert.ok(duelOn()?.fighters.includes(clawd) && clawd.anchor && bit.anchor, 'the duel is on');
}));

test('when the other one is taken away meanwhile it comes down, and nothing begins', () => oneInTheAir(async ({ clawd, bit, runtime, step, until }) => {
  let begun = false;
  runtime.commands.runPair(clawd, bit, async () => { begun = true; });
  await step(4);
  assert.ok(clawd.moving, 'it is on its way down');
  runtime.commands.run(bit, async () => {});
  await together(step, [clawd, bit], 400, () => clawd.idle);
  assert.deepEqual([begun, clawd.idle, bit.idle, clawd.anchor?.ledge.ownerId], [false, true, true, 'wide']);
}));
