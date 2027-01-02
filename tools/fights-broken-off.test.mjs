// A duel that is broken off (the window closes, one of them gets something else to do) leaves each of the two a place of its own, whatever
// was going on in it just then: whoever falls comes down beside the other one, never inside it.
//   node --test tools/fights-broken-off.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { overlap } from './fights/squares.mjs';
import { spanOf } from '../engine/companion.js';
import { comeDownApart } from '../engine/apart.js';
import { loadAbilities } from '../engine/abilities.js';
import { duel } from '../engine/fights.js';

await loadAbilities(designs);
const WINDOW = { width: 760, height: 480, size: 5, surfaces: [{ id: 'w', kind: 'edge', x1: 40, x2: 720, y: 280 }] };
const OUT = {
  'the window closes': world => { world.screen.surfaces = []; },
  'the first one has something else to do': (world, a) => { world.runtime.commands.run(a, async () => {}); },
  'the second one has something else to do': (world, a, b) => { world.runtime.commands.run(b, async () => {}); },
};
const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const down = me => !!me.anchor && me.idle && !me.moving && me.jump < 2;

// A duel of these two, broken off `at` ms after it began: how many pixels they are inside each other once both are down.
async function brokenOff([a, b], how, at, { where = [300, 460], screen = WINDOW } = {}) {
  const world = await live([a, b], { ...screen, surfaces: screen.surfaces.map(s => ({ ...s })), seed: `broken off:${a}:${b}:${at}` }), says = `${a} and ${b}, ${how} after ${at} ms`;
  try {
    world.place(a, 'w', where[0]); world.place(b, 'w', where[1]);
    await world.play(100);
    const A = world.me(a), B = world.me(b), from = world.now;
    let over = false;
    world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await duel(gA, gB, { shown: true, alone: true, hits: [9, 9] }); } finally { over = true; } });
    await world.until(() => over || world.now - from >= at, 60000);
    if (over) return null;
    const apart = B.x - A.x;
    OUT[how](world, A, B);
    // (One that was in the middle of a leap when the window went may fight on where it came down.)
    try { await world.until(() => down(A) && down(B), 4000); } catch { assert.ok(!over, `${says}: nobody comes to rest`); return null; }
    await world.play(250);                                     // (sooner than two that stand over each other are asked to make room: apart.js)
    assert.deepEqual(world.errors.map(String), [], says);
    return { says, A, B, world, air: Math.round(Math.abs(A.x - B.x)), deep: overlap(A, B, world.now).n, was: Math.round(apart) };
  } finally { await world.close(); }
}

test('a duel broken off at any moment leaves each of them a place of its own', async () => {
  const wrong = [], CASES = [
    ['ares', 'santa', 'the window closes', [6617, 7134, 8403, 11129]], ['bit', 'otter', 'the window closes', [4850, 6460, 8530]],
    ['bit', 'otter', 'the first one has something else to do', [7840, 11520]], ['bit', 'otter', 'the second one has something else to do', [4390, 6690]],
    ['zeus', 'hades', 'the first one has something else to do', [8530]], ['voxel', 'cerberus', 'the window closes', [8070]],
    ['snowman', 'pig', 'the window closes', [2780, 5310]], ['snowman', 'pig', 'the first one has something else to do', [2780, 6000, 7840]],
  ];
  // (Those, and some more: whatever goes on in a duel by then is a little different with every change to an attack.)
  for (const [a, b] of [['ares', 'santa'], ['unicorn', 'bee']]) CASES.push([a, b, 'the window closes', Array.from({ length: 40 }, (_, i) => 1500 + i * 211)]);
  let n = 0;
  for (const [a, b, how, moments] of CASES) for (const at of moments) {
    const q = await brokenOff([a, b], how, at);
    if (!q) continue;
    n++;
    if (q.deep) wrong.push(`${q.says}: ${q.deep} squares, ${q.air} px from each other, ${q.was} px before`);
  }
  assert.ok(n >= 60, `${n} broken off`);
  assert.deepEqual(wrong, []);
});

test('whoever is moved for that comes down where there is room, on a narrow window at the edge of the screen, too', async () => {
  const edge = { ...WINDOW, surfaces: [{ id: 'w', kind: 'edge', x1: 510, x2: 760, y: 150 }, { id: 'below', kind: 'edge', x1: 520, x2: 760, y: 400 }] }, wrong = [];
  for (const [a, b] of [['bit', 'byte'], ['ares', 'santa']]) for (let at = 1500; at < 6000; at += 311) {
    const q = await brokenOff([a, b], 'the window closes', at, { where: [580, 690], screen: edge });
    if (!q) continue;
    for (const me of [q.A, q.B]) if (me.x - half(me) < -1 || me.x + half(me) > 761) wrong.push(`${q.says}: ${me.design.id} at ${Math.round(me.x)}`);
    if (q.deep) wrong.push(`${q.says}: ${q.deep} squares, at ${Math.round(q.A.x)} and ${Math.round(q.B.x)}`);
  }
  assert.deepEqual(wrong, []);
});

test('two left standing over each other are asked to make room at the next look, not after seconds', async () => {
  const world = await live(['bit', 'byte'], { ...WINDOW, seed: 'parted', alive: true });
  try {
    world.place('bit', 'w', 400); world.place('byte', 'w', 402);
    const a = world.me('bit'), b = world.me('byte');
    await world.until(() => [a, b].every(me => me.idle && me.living === me.gen), 4000);
    comeDownApart(a, b);
    const from = world.now;
    await world.until(() => [a, b].some(me => me.aside || me.staysUntil > world.now), 4000);     // (it is asked, or has gone at once)
    assert.ok(world.now - from <= 900, `${world.now - from} ms`);
  } finally { await world.close(); }
});
