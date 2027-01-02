// The ways down while the window one starts from is dragged along: everybody gets there, and nobody goes down through the window,
// wherever its end is by then. (The shared way down in other worlds: letdown-world.test.mjs.)
//   node --test tools/letdown-moved.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, ids, live } from './lib/live.mjs';
import { ability, loadAbilities } from '../engine/abilities.js';
import { ownTravel } from '../engine/catalog.js';
import { travelTo } from '../engine/travel.js';
import { discoverLedges, FLOOR } from '../engine/world.js';

const edge = (id, x1, x2, y) => ({ id, kind: 'edge', ownerId: id, x1, x2, y });
const TOP = edge('top', 300, 700, 300), GOAL = edge('goal', 70, 1100, 640);

// On the window at x = 600, and off by `way`: to x on the floor, or on the lower window `goal`.
async function off(id, way, { goal = false, x }, play) {
  const w = await live([id], { width: 1200, height: 900, size: 4, surfaces: goal ? [TOP, GOAL] : [TOP] });
  try {
    const me = w.me(id);
    await w.until(() => me.anchor && !me.moving); await w.play(100); w.place(id, 'top', 600);
    let began = false;
    w.runtime.commands.run(me, async g => {
      const ledge = goal ? discoverLedges().find(l => l.id === 'goal') : FLOOR;
      began = true; await travelTo({ ledge, dx: goal ? x - GOAL.x1 : x, rest: 'stand' }, g, way);
    });
    await w.until(() => began);
    await play(w, me);
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
}

await loadAbilities(Object.values(designs));
const down = ids.flatMap(id => ownTravel(designs[id]).filter(way => ability(way)?.down).map(way => [id, way]));
for (const [id, way] of [...down, ['ziggy', 'scramble']]) test(`${id} (${way}) reaches a window after the one it came from has been dragged below it`, () =>
  off(id, way, { goal: true, x: 620 }, async (w, me) => {
    await w.play(14 * 16);
    w.screen.surfaces = [{ ...TOP, y: 700 }, GOAL];
    await w.play(18000);
    assert.deepEqual([me.x, me.y, me.anchor?.ledge.id, me.moving], [620, 640, 'goal', false]);
  }));

for (const [id, way] of [['chicken', 'flutter'], ['wolpertinger', 'flutter'], ['baby-dragon', 'flutter']]) test(`${id} (${way}) doesn't get there in one jump then`, () =>
  off(id, way, { goal: true, x: 620 }, async (w, me) => {
    await w.play(14 * 16);
    w.screen.surfaces = [{ ...TOP, y: 700 }, GOAL];
    await w.play(32);
    let most = 0;
    for (let k = 0; k < 600; k++) { const { x, y } = me; await w.play(16); most = Math.max(most, Math.hypot(me.x - x, me.y - y)); }
    assert.ok(most < 60, `${Math.round(most)} pixels from one frame to the next`);
  }));

// The first frame in which it is 8 pixels below the window's top: where it is then, and where the window ends.
const through = async (w, me) => { await w.until(() => me.y > w.screen.surfaces[0].y + 8); return [Math.round(me.x), w.screen.surfaces[0].x2]; };
const courses = [['neko', 'leapdown'], ['cerberus', 'leapdown'], ['ziggy', 'leapdown'], ['chicken', 'flutter'], ['wolpertinger', 'flutter'], ['baby-dragon', 'flutter']];
for (const [id, way] of courses) test(`${id} (${way}) clears the side when going far under the window it came from`, () =>
  off(id, way, { x: 100 }, async (w, me) => { const [x, end] = await through(w, me); assert.ok(x > end, `when 8 px down, its x was ${x}, and the window ends at ${end}`); }));

for (const [id, way] of courses.slice(0, 3)) for (const [dx, dy] of [[100, 0], [0, 100], [-60, 40]]) test(`${id} (${way}) clears the side of a window moved by ${dx}, ${dy} while it crouches`, () =>
  off(id, way, { x: 620 }, async (w, me) => {
    let x0 = me.x, still = 0;
    await w.until(() => { still = me.x === x0 ? still + 1 : 0; x0 = me.x; return x0 > 660 && still === 8; });       // (at the end of the window, and not walking any more)
    assert.equal(me.y, TOP.y, 'it has not leapt yet');
    w.screen.surfaces = [{ ...TOP, x1: TOP.x1 + dx, x2: TOP.x2 + dx, y: TOP.y + dy }];
    const [x, end] = await through(w, me);
    assert.ok(x > end, `when 8 px down, its x was ${x}, and the window ends at ${end}`);
  }));
