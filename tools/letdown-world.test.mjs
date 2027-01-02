// The shared way down (engine/abilities/letdown.js) in a world that changes meanwhile, or that has no good edge to step off at.
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { designs, ways } from './lib/ways-down.mjs';
import { fallDown, travelTo } from '../engine/travel.js';
import { discoverLedges, FLOOR } from '../engine/world.js';
import { arrive } from '../engine/companion.js';
import { unseen } from '../engine/cover.js';

const some = (...ids) => ids.filter(id => ways[id]);
const surface = (id, y, x1 = 150, x2 = 1050) => ({ id, kind: 'edge', ownerId: id, x1, x2, y, sit: false });
async function world(id, surfaces, play, { occluders } = {}) {
  const live = await startLive({ designs: { [id]: designs[id] ?? design(id) }, options: { gatherings: 'never', alive: false, companions: [id] }, surfaces, occluders });
  if (occluders) live.screen.layered = true;
  try {
    const me = live.all[id];
    await live.until(() => me.anchor && !me.moving);
    await live.step(3);
    await play(live, me);
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
}

for (const id of some('lull', 'clock', 'ferris', 'floppy', 'clawd')) test(id + ' is down soon after the window right under it closes', () =>
  world(id, [surface('mid', 440), surface('low', 780)], async (live, me) => {
    let fell = false;
    live.runtime.commands.run(me, async g => { Object.assign(me, { x: 600, y: 140, anchor: null }); fell = true; await fallDown(g); });
    await live.until(() => fell && me.y > 425);
    live.screen.surfaces = [surface('low', 780)];
    assert.ok(await live.until(() => me.y >= 780, 180), `still at ${Math.round(me.y)} of 780 after 6 s`);
  }));

// A trip from a window down to the floor, looked at every frame. How long it walked along the window first, in its own pixels.
async function trip(id, { x1 = 0, x2 = 1200, from, to, occluders, look, way = ways[id] }) {
  let walked = 0;
  await world(id, [surface('top', 300, x1, x2), ...(occluders ? [surface('front', 240, 600, 1150)] : [])], async (live, me) => {
    let going = false, done = false;
    live.runtime.commands.run(me, async g => {
      arrive(me, { ledge: discoverLedges().find(l => l.id === 'top'), dx: from - x1, rest: 'stand' });
      going = true;
      await travelTo({ ledge: FLOOR, dx: to, rest: 'stand' }, g, way);
      done = true;
    });
    for (let k = 0; k < 1800 && !done; k++) {
      await live.step();
      if (!going) continue;
      if (me.y === 300) walked = Math.max(walked, Math.abs(me.x - from) / me.s);
      look?.(me);
    }
    assert.ok(done, id + ' got there');
    assert.equal(me.x, to);
  }, { occluders });
  return walked;
}

for (const id of some('duo', 'clawd', 'duck', 'zombie')) test(id + ' steps off a window as wide as the screen without leaving the screen', async () => {
  for (const [from, to] of [[200, 60], [1000, 1140], [120, 400]]) await trip(id, { from, to, look(me) {
    const half = me.shapes.normal.bw / 2 * me.s;
    assert.ok(me.x >= half * 0.6 && me.x <= 1200 - half * 0.6, `${from} to ${to}: at ${Math.round(me.x)}`);
  } });
});

for (const id of some('clawd', 'excel', 'lull', 'duck')) test(id + ' steps off where it shows, not behind the window in front', async () => {
  const occluders = [{ id: 'top', l: 100, r: 1100, t: 300, b: 650, z: 1 }, { id: 'front', l: 600, r: 1150, t: 240, b: 690, z: 2 }];
  let hidden = 0;
  await trip(id, { x1: 100, x2: 1100, from: 400, to: 800, occluders, look(me) { if (unseen(me)) hidden++; } });
  assert.ok(hidden <= 6, hidden + ' frames out of sight');
});

// (flutter.js and leapdown.js have courses of their own.) To a spot beside the window, and to one under it.
for (const [id, way] of [['chicken', 'flutter'], ['neko', 'leapdown']]) test(`${id} goes down over the end of the window (${way}), not through it`, { skip: process.env.ONLY && 'only some' }, async () => {
  for (const to of [900, 620]) {
    let over = null;
    await trip(id, { x1: 300, x2: 700, from: 600, to, way, look(me) { if (over === null && me.y > 300 + 2 * me.s) over = me.x; } });
    assert.ok(over > 700, `to ${to}: it went under the window's top at ${Math.round(over)}, and that ends at 700`);
  }
});

test('no long walk to an edge first', async () => {
  for (const id of some('clawd', 'zombie')) assert.ok(await trip(id, { x1: 20, x2: 1180, from: 600, to: 620 }) <= 80);
});

for (const id of some('clawd', 'sheep', 'hedgehog')) test(id + ' stays on a window dragged on as it lands', () =>
  world(id, [surface('win', 560, 300, 900)], async (live, me) => {
    let going = false;
    live.runtime.commands.run(me, async g => { Object.assign(me, { x: 500, y: 200, anchor: null }); going = true; await fallDown(g, {}); });
    while (!going || me.y < 560) await live.step(1, 16);
    let x1 = 300, y = 560;
    const beside = me.x - x1;
    for (let k = 0; k < 180; k++) {
      if (k < 44) { x1 += 8; y -= 6; live.screen.surfaces = [surface('win', y, x1, x1 + 600)]; }
      await live.step(1, 16);
      assert.ok(Math.abs(me.x - x1 - beside) <= 9 && Math.abs(me.y - y) <= 7, `frame ${k}: ${Math.round(me.x - x1 - beside)} beside, ${Math.round(me.y - y)} off`);
    }
  }));
