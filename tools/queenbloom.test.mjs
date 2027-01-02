// The flower in a real fight, including the handoff to the duel at the landing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { scene } from './lib/ultra-bystanders.mjs';
import { props } from '../engine/stage.js';

const flower = () => [...props].find(p => p.kind === 'queenbloom');
const at = (world, ms) => world.until(() => flower()?.t >= ms, 12000);

test('a god on a window clears the rising bud, alone or with Persephone on the same ledge', async () => {
  const { live } = await import('./lib/live.mjs');
  const { findWay, getAway } = await import('../engine/getaway.js');
  const { spanOf } = await import('../engine/companion.js');
  const { default: move } = await import('../engine/abilities/queenbloom.js');
  const { squares } = await import('./fights/squares.mjs');
  const shelves = [[760, 480], [1920, 1080]].flatMap(([width, height]) => [0.12, 0.3, 0.4, 0.6, 0.88].map(level =>
    ({ width, height, level, size: width === 760 ? (level === 0.12 ? 2 : 3) : 4, id: 'ares', from: 0.5 })));
  // Very large companions on a small screen, where a short one's somersault just reaches the top.
  for (const level of [0.43, 0.45]) shelves.push({ width: 760, height: 480, level, size: 6, id: 'clawd', from: 0.3 });
  for (const { width, height, level, size, id, from } of shelves) for (const both of [false, true]) {
    const edge = { id: 'shelf', kind: 'edge', x1: 10, x2: width - 10, y: Math.round(level * height) };
    const world = await live(['persephone', id], { width, height, size, surfaces: [edge] });
    try {
      const A = world.me('persephone'), B = world.me(id), side = both ? -1 : 1;
      world.place('persephone', both ? edge.id : 'floor', width * (both ? 0.85 : 0.15));
      world.place(id, edge.id, width * (both ? 1 - from : from));
      await world.play(200);
      const place = { x: B.x, y: B.y }, half = Math.max(...spanOf(B).map(Math.abs)) * B.s;
      const kit = { span: (_, ledge) => ({ g: ledge.geom(), lo: edge.x1 + half, hi: edge.x2 - half }),
        ledges: [], crowded: () => false, face() {}, drop() { assert.fail('lost the window'); } };
      const way = findWay(B, A, place, move.clear(A, B).filter(o => o.side === side), kit);
      assert.ok(way, `${width} at ${level}, side ${side}`);
      let done = false, escape, frames = 0;
      world.runtime.commands.runPair(A, B, async (a, b) => {
        await move.ultra(a, [B], () => assert.fail('struck after escape'), (_, ms) => {
          escape = getAway(b, A, place, way, ms, kit);
          escape.catch(() => {});
          return place;
        });
        await escape;
        done = true;
      });
      await world.until(() => {
        const bud = flower()?.list[0].bloom;
        // The leap can peak before the first petal breaks through the floor.
        if (escape && B.moving && !B.anchor) {
          const top = Math.min(...[...squares(B, world.now)].map(k => k - Math.round(k / 10000) * 10000));
          assert.ok(top >= 0, `${id} ${level}: ${-top} squares above the screen`);
        }
        if (bud?.size >= 0.1) {
          // Even the longest petal in full swing fits inside this radius.
          assert.equal(bud.x, place.x);
          assert.ok(side * (B.x - bud.x) > half + 36 * bud.size);
          frames++;
        }
        return done;
      }, 6000);
      assert.ok(frames > 30 && B.anchor?.ledge.id === edge.id);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('the root stays where it grew while the head chews and leans', async () => {
  await scene('persephone', async ({ world }) => {
    await at(world, 6100);
    const main = flower().list[0], root = main.bloom.root.x;
    while (flower().t < 7400) {
      await world.frame();
      assert.equal(main.bloom.root.x, root);
    }
  });
});

for (const evil of [false, true]) test(`only after the spit does the ${evil ? 'evil' : 'friendly'} opponent go down`, async () => {
  await scene('persephone', async ({ world, D, B, C, E }) => {
    await at(world, 6200);
    assert.equal(D.friendly, !evil);
    assert.equal(!!B.evil, evil);
    assert.equal(D.ultra.struck.size, 3);
    while (flower().t < 8360) {
      assert.equal(D.f.get(B).down, false);
      for (const o of [B, C, E]) {
        assert.equal(o.alpha, 1, o.design.id);
        assert.equal(o.sink > 0, flower().t < 7410, o.design.id);
        assert.equal(o.pose.sit, false, o.design.id);
      }
      await world.frame();
    }
    await world.until(() => evil ? !B.alpha : D.f.get(B).down, 3000);
    await world.until(() => !C.alpha && !E.alpha, 3000);
    assert.deepEqual(world.errors.map(String), []);
  }, { prepare({ runtime, B }) {
    if (!evil) return;
    // With life switched off the runtime ends the spell before the duel begins.
    runtime.setOptions({ alive: true });
    B.evil = { until: Infinity, chased: new Set() };
  } });
});

for (const [where, ms, who] of [
  ['near an edge', 4400, 'B'], ['in flight', 7790, 'B'], ['below the window', 4540, 'C'],
  ['called away', 4600, 'E'], ['a watcher in flight', 7790, 'C'],
]) test(`the fall starts at the last visible feet, ${where}`, async () => {
  await scene('persephone', async ({ world, runtime, ...cast }) => {
    await at(world, ms);
    const o = cast[who], { x, y } = o.hit;
    if (who === 'E') runtime.commands.run(o, async () => {});
    else runtime.setOnScreen('persephone', false);
    for (let k = 0; k < 4; k++) {
      await world.frame();
      assert.ok(o.alpha && o.hit && Math.abs(o.hit.x - x) < 30 && Math.abs(o.hit.y - y) < 65,
        `from ${x},${y} to ${o.hit?.x},${o.hit?.y}`);
    }
    assert.deepEqual(world.errors.map(String), []);
  }, { during({ world }) { world.place('bit', 'floor', 48); } });
});

for (const [id, ms] of [['bit', 6832], ['persephone', 8000]]) {
  test(`losing ${id} mid-ride lets the watchers fall without a late knockout`, async () => {
    await scene('persephone', async ({ world, runtime, D, C, E }) => {
      await at(world, ms);
      assert.ok([C, E].every(o => D.ultra.struck.has(o) && !o.anchor));
      runtime.setOnScreen(id, false);
      await world.until(() => {
        for (const o of [C, E]) assert.equal(o.alpha, 1, `${o.design.id} popped after the duel ended`);
        return D.result?.off && [C, E].every(o => o.idle && o.anchor);
      }, 8000);
      for (const o of [C, E]) assert.ok(!o.rot && !o.sink && !o.moving);
      assert.deepEqual(world.errors.map(String), []);
    });
  });
}

test('flowers shrink on the window after their guest pops', async () => {
  await scene('persephone', async ({ world, C, A }) => {
    await at(world, 8700);
    const x = Math.round(C.x + 10 * A.s), y = Math.round(C.y);
    const { env } = await import('../engine/core.js');
    const pen = env.ctx, fill = pen.fillRect, stalks = [];
    pen.fillRect = function (l, top, w, h) {
      if (l === x && top + h === y && w === h) stalks.push(h);
      return fill.call(this, l, top, w, h);
    };
    try {
      await at(world, 9100);
      assert.ok(stalks.includes(A.s));
      await at(world, 9510);
      assert.equal(C.alpha, 0);
      stalks.length = 0;
      await world.play(96);
      assert.ok(stalks.some(h => h > 0 && h < A.s), String(stalks));
      await world.until(() => !flower());
      stalks.length = 0;
      await world.play(96);
      assert.deepEqual(stalks, []);
    } finally { pen.fillRect = fill; }
  });
});

test('closing a window just before landing leaves the passenger in flight', async () => {
  await scene('persephone', async ({ world, C }) => {
    await at(world, 8290);
    const y = C.hit.y;
    world.screen.surfaces.length = 0;
    await world.play(48);
    assert.ok(C.hit.y >= y && C.hit.y - y < 80, `from ${y} to ${C.hit.y}`);
    await world.until(() => !C.alpha, 7000);                  // (it comes down in a way of its own first)
    assert.deepEqual(world.errors.map(String), []);
  });
});

test('a guest lowered in front of its own window leaves clicks to that window', async () => {
  const { live } = await import('./lib/live.mjs');
  const { coveredAt } = await import('../engine/cover.js');
  const { ultraOnce } = await import('../engine/fights.js');
  const top = { id: 'edge', kind: 'edge', ownerId: 'desk', x1: 80, x2: 1500, y: 170 };
  const world = await live(['persephone', 'bit'], { layered: true, surfaces: [top],
    occluders: [{ id: 'desk', z: 1, l: 70, r: 1510, t: 170, b: 870 }] });
  try {
    world.place('persephone', top.id, 380);
    world.place('bit', top.id, 1030);
    await world.play(200);
    const B = world.me('bit');
    world.runtime.commands.runPair(world.me('persephone'), B, (a, b) => ultraOnce(a, b));
    await at(world, 4540);
    const { x, y } = B.hit;
    assert.ok(y > top.y + 100);
    assert.ok(coveredAt(B, x, y - 5 * B.s));
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});

test('both friends ride until landing and Byte still helps Bit up', async () => {
  const { live } = await import('./lib/live.mjs');
  const { duelOn } = await import('../engine/duel.js');
  const { rollFor } = await import('./lib/rolls.mjs');
  const world = await live(['persephone', 'bit', 'byte'], { storage: new Map([['gods.wins', '4']]), options: { gatherings: 'never' } });
  try {
    const [A, B, H] = ['persephone', 'bit', 'byte'].map(world.me);
    world.place('persephone', 'floor', 740);
    world.place('bit', 'floor', 930);
    world.place('byte', 'floor', 310);
    await world.play(250);
    const random = Math.random;
    Math.random = () => rollFor({ pair: null, help: true, big: true }, { wins: 4, god: 'persephone' });
    world.runtime.commands.startDuel(A, B);
    await world.until(duelOn, 2000);
    Math.random = random;
    const D = duelOn();
    await world.until(() => Number.isFinite(D.endAt), 6000);
    for (const f of D.f.values()) f.hp = 3;
    D.endAt = world.now;
    await at(world, 6450);
    assert.ok(D.help?.me === H);
    while (flower().t < 8360) {
      for (const o of [B, H]) assert.ok(!o.pose.sit && !o.anchor && o.moving && o.alpha === 1, o.design.id);
      await world.frame();
    }
    await world.until(() => D.result && [A, B, H].every(me => me.idle), 36000);
    assert.ok(D.ultra.struck.has(H) && D.help.up && H.anchor && !H.moving);
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});
