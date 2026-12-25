// Tux's own moves: it's upright and dressed as before after each of them, nothing is left lying about, nothing of it
// stands past the end of a short window, and who comes out of the egg is somebody who is there.
// Runs on the real runtime (tools/lib/live.mjs): node --test tools/early-tux.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live, WINDOW } from './lib/live.mjs';
import { ability, forgetDesign, registerDesigns } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
import { travelTo } from '../engine/travel.js';

const SHORT = { id: 'short', kind: 'edge', x1: 300, x2: 640, y: 500 }, NARROW = { id: 'narrow', kind: 'edge', x1: 400, x2: 480, y: 500 }, HIGH = { id: 'high', kind: 'edge', x1: 1000, x2: 1300, y: 250 };
const kinds = () => [...props].map(p => p.kind), prop = kind => [...props].find(p => p.kind === kind);
function clean(me) {
  assert.deepEqual(kinds(), []);
  for (const k of ['rot', 'jump', 'bob']) assert.equal(me[k], 0, `${k} is ${me[k]}`);
  assert.ok(!me.moving); assert.ok(!me.pose.swap); assert.ok(!me.pose.variant);
  for (const k of ['armL', 'armR']) assert.equal(me.pose[k], 'side');
  assert.equal(me.pose.legs, 'stand');
}
async function inWorld(ids, options, play) {
  const world = await live(ids, options);
  try { await world.play(1500); await play(world); assert.deepEqual(world.errors, []); } finally { await world.close(); }
}
async function whole(world, name, look = () => {}) {
  const me = world.me('tux');
  world.runtime.on('frame', () => look(me));
  world.runtime.commands.run(me, g => ability(name).idle(g));
  await world.play(300);
  return world.until(() => me.idle, 40000);
}

test('it checks everything, falls over for its feet, and is up again', async () => {
  for (const x of [325, 615]) await inWorld(['tux'], { surfaces: [SHORT], seed: `start ${x}` }, async world => {
    world.place('tux', 'short', x);
    const me = world.me('tux'), at = me.x;
    let lines = 0, lay = false, feet = false;
    await whole(world, 'startsup', () => { lines = Math.max(lines, prop('startscreen')?.lines.filter(l => l.ok).length || 0); lay ||= me.pose.variant === 'slide'; feet ||= !!prop('tuxfeet'); });
    assert.equal(lines, 4); assert.ok(lay && feet);
    assert.equal(me.x, at); clean(me);
  });
});

test('picked up while it looks at its feet, it has them on again', async () => {
  await inWorld(['tux'], { seed: 'feet' }, async world => {
    const me = world.me('tux');
    world.runtime.commands.run(me, g => ability('startsup').idle(g));
    await world.until(() => prop('tuxfeet'), 20000);
    assert.ok(me.pose.swap);
    const drop = world.pickUp('tux');
    await world.play(500);
    drop();
    assert.deepEqual(kinds(), []); assert.equal(me.pose.swap, null);
  });
});

test('the floe takes it up, down and along, always less of it, and it falls when its goal is gone', async () => {
  await inWorld(['tux'], { surfaces: [SHORT, HIGH], seed: 'floe' }, async world => {
    const me = world.me('tux'), at = (id, x) => { world.place('tux', id, x); return { ledge: me.anchor.ledge, dx: me.anchor.dx, rest: 'stand' }; };
    const up = at('high', 1150), floor = at('floor', 900), low = at('short', 470);
    for (const [to, x, y] of [[up, 1150, HIGH.y], [low, 470, SHORT.y], [floor, 900, null]]) {
      const wide = [];
      world.runtime.on('frame', () => { const f = prop('icefloe'); if (f) wide.push(f.ends[1] - f.ends[0]); });
      world.runtime.commands.run(me, g => travelTo(to, g, 'icefloe'));
      await world.play(300);
      await world.until(() => me.idle, 20000);
      assert.equal(me.x, x); if (y) assert.equal(me.y, y);
      assert.ok(wide[0] > 20 && wide.at(-1) < 7 && wide.every((w, i) => !i || w <= wide[i - 1]), `it was ${[...new Set(wide)]} wide`);
      clean(me);
    }
    world.runtime.commands.run(me, g => travelTo(up, g, 'icefloe'));
    await world.until(() => prop('icefloe')?.ends[1] < 13, 10000);
    world.screen.surfaces.pop();
    await world.until(() => me.idle && me.anchor, 20000);
    assert.notEqual(me.anchor.ledge.id, 'high'); clean(me);
  });
});

test('dinner: the friend gets the bow tie, and both are free when one is picked up', async () => {
  for (const who of [null, 'tux', 'clawd']) await inWorld(['tux', 'clawd'], { seed: `dinner ${who}` }, async world => {
    world.place('tux', 'window', 560); world.place('clawd', 'window', 760);
    const me = world.me('tux'), F = world.me('clawd');
    world.runtime.commands.run(me, g => ability('dinnerserved').idle(g));
    await world.until(() => prop('dinner')?.fin === 1, 20000);
    if (who) {
      const drop = world.pickUp(who);
      await world.play(700);
      assert.ok(!prop('dinner'));
      drop();
    } else await world.until(() => { const t = prop('dinner').tie.at; return t && Math.abs(t.x - F.x) < 12 && t.y < F.y - 5 * F.s; }, 10000);
    await world.until(() => me.idle && F.idle && me.anchor && F.anchor, 20000);
    clean(me); assert.equal(F.rot, 0); assert.equal(F.jump, 0);
  });
  await inWorld(['tux'], { surfaces: [NARROW], seed: 'dinner for you' }, async world => {
    world.place('tux', 'narrow', 440);
    let fin = 0;
    await whole(world, 'dinnerserved', () => { fin = Math.max(fin, prop('dinner')?.fin || 0); });
    assert.equal(fin, 1); clean(world.me('tux'));
  });
});

test('the egg and the little one stay on its window; from above where there is no room', async () => {
  for (const [surface, x, ids] of [[SHORT, 325, ['tux']], [SHORT, 615, ['tux']], [NARROW, 440, ['tux']], [SHORT, 470, ['tux', 'duck']]]) await inWorld(ids, { surfaces: [surface], seed: `egg ${x}` }, async world => {
    if (ids[1]) world.place('duck', 'floor', 1200);
    world.place('tux', surface.id, x);
    const me = world.me('tux'), at = me.x, seen = [], out = new Set();
    let high = 0;
    await whole(world, 'eggonfeet', () => {
      const n = prop('eggonfeet');
      if (!n) return;
      if (n.egg.size) { seen.push(me.x + n.egg.x * me.s); high = Math.max(high, n.egg.up); }
      if (n.there) { seen.push(n.c.x); out.add(n.c.design.id); }
    });
    assert.deepEqual([...out], [ids[1] || 'dino']);
    assert.ok(Math.min(...seen) >= surface.x1 + 10 && Math.max(...seen) <= surface.x2 - 10, `at ${x}: from ${Math.min(...seen)} to ${Math.max(...seen)}`);
    assert.equal(high > 30, surface === NARROW);
    assert.equal(me.x, at); clean(me);
  });
});

test('alone, and the T-Rex can\'t be had (a page that lost its file): a very small Tux comes out of the egg', async t => {
  t.after(() => registerDesigns({ dino: designs.dino }));
  await inWorld(['tux'], { surfaces: [WINDOW] }, async world => {
    forgetDesign('dino');
    world.place('tux', WINDOW.id, 800);
    const out = new Set();
    await whole(world, 'eggonfeet', () => { const n = prop('eggonfeet'); if (n?.there) out.add(n.c.design.id); });
    assert.deepEqual([...out], ['tux']);
    clean(world.me('tux'));
  });
});
