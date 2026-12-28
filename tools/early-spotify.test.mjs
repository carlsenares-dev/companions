// What Spoti, Disco and Painty do by themselves and with a friend: what it leaves behind when it's over or cut short,
// at the ends of a short window, with nobody about, and that a friend gets its own color back.
// On the real runtime (tools/lib/live.mjs): node --test tools/early-spotify.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, WINDOW } from './lib/live.mjs';
import { ability } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
import { travelTo } from '../engine/travel.js';
import { discoverLedges } from '../engine/world.js';
import { can } from '../engine/catalog.js';
import { hooks } from '../engine/hooks.js';
import { itsTurn } from '../engine/abilities/nowandthen.js';
import { together } from '../engine/abilities/sharedbuds.js';
import { knighted } from '../engine/abilities/newrole.js';
import { borrowed } from '../engine/abilities/pipette.js';

const IDLES = {
  spotify: ['onelongnote', 'onegroove', 'notechoir', 'sharedbuds'],
  discord: ['typesforages', 'playsitself', 'newrole'],
  paint: ['onegap', 'paintsback', 'pipette'],
};
const each = Object.entries(IDLES).flatMap(([id, moves]) => moves.map(move => [id, move]));
const SHORT = { id: 'short', kind: 'edge', x1: 600, x2: 720, y: 400 };

const mine = me => [...props].filter(p => p.owner === me).map(p => p.kind);
// It stands there as it always does, with nothing of the move left on it or round it.
function plain(me, what) {
  assert.deepEqual(mine(me), [], `${what}: left behind`);
  assert.deepEqual({ rot: me.rot, jump: me.jump, bob: me.bob, alpha: me.alpha, variant: me.pose.variant ?? null, arms: [me.pose.armL, me.pose.armR], legs: me.pose.legs },
    { rot: 0, jump: 0, bob: 0, alpha: 1, variant: null, arms: ['side', 'side'], legs: 'stand' }, what);
}
const start = (world, id, move) => { const me = world.me(id); world.runtime.commands.run(me, g => ability(move).idle(g)); return me; };

for (const [id, move] of each) {
  test(`${id} ${move}: alone, from start to end`, async () => {
    const world = await live([id], { seed: move });
    try {
      await world.play(1200);
      world.place(id, 'window', 800);
      const me = start(world, id, move), own = me.look, x = me.x;
      let most = 0;
      await world.play(100);
      const ms = await world.until(() => { most = Math.max(most, mine(me).length); return me.idle; }, 20000);
      assert.ok(most > 0 && ms > 5000, `there was something to see: ${most} at once, ${ms} ms`);
      plain(me, move);
      assert.ok(Math.abs(me.x - x) < 1, `it ends where it began: ${x}, ${me.x}`);
      if (move !== 'newrole') assert.equal(me.look, own, 'in its own colors');      // (its new role stays on a while)
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });

  test(`${id} ${move}: cut short at any moment`, async () => {
    const world = await live([id], { seed: `cut ${move}` });
    try {
      await world.play(1200);
      for (let ms = 700; ms < 12000; ms += 1130) {
        world.place(id, 'window', 800);
        const me = start(world, id, move);
        const own = me.look.coat?.own || me.look;
        await world.play(ms);
        world.runtime.commands.run(me, async () => {});
        await world.play(400);
        plain(me, `${move} after ${ms} ms`);
        assert.equal(me.look.coat?.own || me.look, own, `in its own colors after ${ms} ms`);
      }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });

  test(`${id} ${move}: at both ends of a short window`, async () => {
    const world = await live([id], { surfaces: [WINDOW, SHORT], seed: `short ${move}` });
    try {
      await world.play(1200);
      for (const x of [SHORT.x1 + 34, SHORT.x2 - 34]) {
        world.place(id, 'short', x);
        const me = start(world, id, move), half = me.shapes.normal.bw / 2 * me.s;
        await world.play(100);
        await world.until(() => {
          assert.ok(me.x - half >= SHORT.x1 - 1 && me.x + half <= SHORT.x2 + 1 && me.y === SHORT.y, `it stays up there: ${me.x}, ${me.y}`);
          for (const p of props) if (p.owner === me && p.ledge) assert.ok(p.ledge.geom().x1 + p.dx > SHORT.x1 && p.ledge.geom().x1 + p.dx < SHORT.x2, `${p.kind} stands on the window`);
          assert.ok(!mine(me).includes('easel'), 'no easel where it has no room');
          return me.idle;
        }, 20000);
        plain(me, move);
      }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });
}

// With a friend: over for both, whoever is taken away and whenever.
for (const [id, move, scene, busy] of [['spotify', 'sharedbuds', together, 'earphones'], ['discord', 'newrole', knighted, 'hammer'], ['paint', 'pipette', borrowed, 'dropper']]) {
  test(`${id} ${move}: with a friend, asked to`, async () => {
    const world = await live([id, 'clawd'], { seed: `friend ${move}` });
    try {
      await world.play(1200);
      world.place(id, 'window', 600); world.place('clawd', 'window', 800);
      const friend = world.me('clawd'), own = friend.look, me = start(world, id, move);
      let coated = false, near = Infinity;
      await world.until(() => mine(me).includes(busy), 9000);
      assert.equal(friend.idle, false, 'the friend is in it');
      await world.until(() => { coated ||= friend.look !== own; near = Math.min(near, Math.abs(me.x - friend.x)); return me.idle && friend.idle; }, 30000);
      assert.ok(near < 35 * me.s, `they stand together: ${near}`);
      plain(me, move); plain(friend, `${move}, the friend`);
      if (move === 'pipette') { assert.ok(coated, 'its color was gone'); assert.equal(friend.look, own, 'and it has it back'); }
      if (move === 'newrole') { assert.ok(friend.look.coat, 'a new color'); await world.play(20000); assert.equal(friend.look, own, 'for a while'); }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });

  test(`${id} ${move}: the friend is taken away in the middle of it`, async () => {
    const world = await live([id, 'clawd'], { seed: `taken ${move}` });
    try {
      await world.play(1200);
      for (let ms = 1500; ms < 11000; ms += 1900) for (const taken of ['clawd', id]) {
        world.place(id, 'window', 600); world.place('clawd', 'window', 800);
        const me = world.me(id), friend = world.me('clawd'), own = o => o.look.coat?.own || o.look, looks = [own(me), own(friend)];
        assert.ok(hooks.playWith(me, [friend], scene), 'they get together');
        await world.play(ms);
        const drop = world.pickUp(taken);
        await world.play(500);
        assert.deepEqual([own(me), own(friend)], looks, `their own colors, ${taken} taken after ${ms} ms`);
        assert.deepEqual([...mine(me), ...mine(friend)].filter(k => k !== 'speech'), [], `left behind, ${taken} taken after ${ms} ms`);
        drop();
        await world.until(() => me.idle && friend.idle && me.anchor && friend.anchor, 20000);
        plain(me, `${taken} taken after ${ms} ms`); plain(friend, `the friend, ${taken} taken after ${ms} ms`);
      }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });
}

test('the color finds the gap, and the second time it stays in the wall', async () => {
  const world = await live(['paint'], { seed: 'gap' });
  try {
    await world.play(1200);
    world.place('paint', 'window', 800);
    const me = start(world, 'paint', 'onegap'), PINK = '#FF6FAE';
    const easel = () => [...props].find(p => p.kind === 'easel'), pink = () => easel().cells.flat().filter(c => c === PINK).length;
    await world.until(easel, 3000);
    const all = easel().w * easel().h;
    await world.until(() => pink() === all, 12000);
    await world.until(() => pink() === 0, 9000);
    let last = 0;
    await world.until(() => { if (easel()) last = pink(); return !easel(); }, 12000);
    assert.ok(last > 15 && last < 60, `${last} of ${all} squares are the wall's color`);
    assert.equal(me.idle || mine(me).length === 0, true);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// Their own ways to travel, and the general ones beside them.
for (const [id, way] of [['discord', 'dothop'], ['paint', 'paintdoor']]) {
  test(`${id} ${way}: gets there, up and down, and the general ways stay on`, async () => {
    const world = await live([id], { surfaces: [WINDOW, SHORT], seed: way });
    try {
      await world.play(1200);
      const me = world.me(id);
      for (const w of [way, 'jetpack', 'hook', 'wormhole', 'skywindows', 'parachute']) assert.ok(can(me, w), `${w} is on`);
      for (const [from, x, to, dx] of [['floor', 300, 'window', 900], ['window', 1465, 'floor', 60], ['short', 690, 'window', 40], ['window', 140, 'short', 60]]) {
        world.place(id, from, x);
        const goal = discoverLedges().find(l => l.id === to), here = discoverLedges().find(l => l.id === from).geom();
        world.runtime.commands.run(me, g => travelTo({ ledge: goal, dx, rest: 'stand' }, g, way));
        await world.play(100);
        let doors = 0;
        const ms = await world.until(() => {
          for (const p of props) if (p.kind === 'door') {
            const q = p.at();
            if (q && me.alpha === 1 && !doors) { doors++; assert.ok(q.x - p.w / 2 * q.s >= here.x1 && q.x + p.w / 2 * q.s <= here.x2, `the door it leaves by is on its surface: ${q.x}`); }
          }
          return me.idle;
        }, 12000);
        const q = goal.geom();
        assert.ok(Math.abs(me.x - (q.x1 + dx)) < 1 && Math.abs(me.y - q.y) < 1, `${from} to ${to}: it's there`);
        assert.ok(ms < 7500, `${ms} ms`);
        plain(me, `${from} to ${to}`);
      }
      // Cut short on the way it's somewhere, in one piece.
      for (let ms = 300; ms < 6000; ms += 700) {
        world.place(id, 'floor', 300);
        world.runtime.commands.run(me, g => travelTo({ ledge: discoverLedges().find(l => l.id === 'window'), dx: 900, rest: 'stand' }, g, way));
        await world.play(ms);
        world.runtime.commands.run(me, async () => {});
        await world.until(() => me.idle && me.anchor, 9000);
        plain(me, `cut short after ${ms} ms`);
      }
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });
}

test('something long waits its turn by itself, and is always due when asked to', async () => {
  const world = await live(['spotify']);
  try {
    const me = { idle: true };
    assert.equal(itsTurn(me, 'song', 5, 10), true);
    assert.equal(itsTurn(me, 'song', 5, 10), false);
    assert.equal(itsTurn(me, 'another', 5, 10), true);
    await world.play(4 * 60000);
    assert.equal(itsTurn(me, 'song', 5, 10), false);
    assert.equal(itsTurn({ ...me, idle: false }, 'song', 5, 10), true);
    me.idle = false;
    assert.equal(itsTurn(me, 'song', 5, 10), true);
    me.idle = true;
    await world.play(10 * 60000);
    assert.equal(itsTurn(me, 'song', 5, 10), true);
  } finally { await world.close(); }
});

// Painty paints its door on a window that is moved while it does: it goes on painting that door and leaves by it, and
// when the window is closed it falls.
test('paint paintdoor: the window it leaves moves, or closes, while it paints', async () => {
  for (const change of ['side', 'up', 'gone']) {
    const world = await live(['paint'], { surfaces: [WINDOW, SHORT], seed: `door ${change}` });
    try {
      await world.play(1200);
      const me = world.me('paint'), q = world.screen.surfaces[0], goal = discoverLedges().find(l => l.id === 'short');
      world.place('paint', 'window', 1000);
      world.runtime.commands.run(me, g => travelTo({ ledge: goal, dx: 60, rest: 'stand' }, g, 'paintdoor'));
      await world.until(() => [...props].some(p => p.kind === 'door'), 5000);
      await world.play(400);
      if (change === 'side') { q.x1 -= 90; q.x2 -= 90; } else if (change === 'up') q.y -= 140; else world.screen.surfaces.shift();
      let last = null;
      await world.until(() => {
        const door = [...props].find(p => p.kind === 'door'), at = door?.at();
        if (at && me.alpha === 1 && at.y === q.y) last = Math.hypot(me.x - at.x, me.y - at.y);
        return me.idle && me.anchor && !me.moving;
      }, 15000);
      if (change === 'gone') assert.equal(me.anchor.ledge.id, 'floor');
      else { assert.equal(me.anchor.ledge.id, 'short'); assert.ok(last < 3 * me.s, `${last} from its door when it goes through it`); }
      plain(me, change);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});
