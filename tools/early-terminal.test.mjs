// The own moves of Termi, Foldi and Ticki: what each of them could leave behind or get wrong without anybody noticing.
// Runs on the real runtime (tools/lib/live.mjs): node --test tools/early-terminal.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, WINDOW } from './lib/live.mjs';
import { can, ownIdle } from '../engine/catalog.js';
import { ability } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
import { travelTo, baseOf } from '../engine/travel.js';
import { FLOOR, discoverLedges } from '../engine/world.js';
import { hooks } from '../engine/acts.js';
import { env } from '../engine/core.js';
import { spawnPest } from '../engine/pests.js';
import { commandLine } from '../engine/abilities/commandline.js';
import { calledOn, remote } from '../engine/abilities/remotecontrol.js';
import { filed } from '../engine/abilities/filefriend.js';
import { halted } from '../engine/abilities/stopwatch.js';

const OWN = { terminal: ['typeaway', 'cursorloose', 'pipeworks', 'remotecontrol'], explorer: ['bottomless', 'secondcopy', 'filefriend'], clock: ['tentoten', 'windup', 'latecuckoo', 'stopwatch'] };
const WAY = { terminal: 'lettertrain', explorer: 'zipparcel', clock: 'beforeitleft' };
const GENERAL = ['jetpack', 'hook', 'wormhole', 'skywindows', 'parachute'];
const all = Object.entries(OWN).flatMap(([id, moves]) => moves.map(move => [id, move]));
const things = me => [...props].filter(p => p.owner === me).map(p => p.kind);

// Everything of a companion a move of these changes, as it is with nothing going on.
const asIs = me => ({ time: me.pose.time, swap: me.pose.swap ?? null, variant: me.pose.variant ?? null, tint: me.tint ?? null, blinks: me.nextBlink !== Infinity,
  alpha: me.alpha, sink: me.sink ?? 0, jump: me.jump, bob: me.bob, rot: me.rot, bw: me.shape.bw, bh: me.shape.bh, leg: me.shape.leg, s: me.s, things: things(me) });
const still = async (world, me, before, what) => {
  await world.until(() => me.anchor && me.idle && !me.moving, 30000);
  await world.play(700);
  assert.deepEqual(asIs(me), before, what);
};

test('each has its own ways and keeps the general ones', async () => {
  const world = await live(Object.keys(OWN), { seed: 'ways' });
  try {
    await world.play(500);
    for (const id of Object.keys(OWN)) {
      const me = world.me(id);
      for (const move of OWN[id]) assert.ok(ownIdle(me.design).includes(move) && ability(move)?.idle, `${id}: ${move}`);
      for (const way of [WAY[id], ...GENERAL]) assert.ok(can(me, way), `${id}: ${way}`);
    }
    assert.ok(ownIdle(designs.clock).includes('alarm') && designs.clock.moves.sleep === 'alarm' && designs.clock.moves.attack === 'alarm', 'the alarm stays');
  } finally { await world.close(); }
});

// Nobody else is there: the version for one plays to its end.
test('alone, each of their moves plays to its end and leaves nothing', async () => {
  for (const [id, move] of all) {
    const world = await live([id], { seed: `alone ${move}` });
    try {
      await world.play(1500);
      world.place(id, 'window', 800);
      const me = world.me(id), before = asIs(me);
      let moved = 0;
      world.runtime.on('frame', () => { if (things(me).length || me.jump || me.pose.time !== undefined) moved++; });
      world.runtime.commands.run(me, g => ability(move).idle(g));
      await world.play(100);
      const took = await world.until(() => me.idle, 40000);
      assert.ok(took > 3000 && took < 21000 && moved > 30, `${move}: ${took} ms, something to see in ${moved} frames`);
      await still(world, me, before, move);
      assert.deepEqual(world.errors, [], move);
    } finally { await world.close(); }
  }
});

// Picked up at any moment: its cursor, its body, its colors and the right time are back.
test('picked up in the middle of it, they are themselves again', async () => {
  for (const [id, move] of all) {
    const world = await live([id], { seed: `picked ${move}` });
    try {
      await world.play(1500);
      const me = world.me(id);
      for (const ms of [700, 2300, 4100, 6500]) {
        world.place(id, 'window', 800);
        await world.play(300);
        const before = asIs(me);
        world.runtime.commands.run(me, g => ability(move).idle(g));
        await world.play(ms);
        if (me.idle) break;
        const drop = world.pickUp(id);
        await world.play(400);
        drop();
        await still(world, me, before, `${move}, picked up after ${ms} ms`);
      }
      assert.deepEqual(world.errors, [], move);
    } finally { await world.close(); }
  }
});

// At both ends of a window hardly wider than they are, and at both ends of a wide one.
test('they stay on their window, however short it is', async () => {
  const short = { id: 'short', kind: 'edge', x1: 600, x2: 680, y: 400 };
  for (const [id, move] of all) for (const [on, x] of [['short', 628], ['short', 652], ['window', 130], ['window', 1470]]) {
    const world = await live([id], { surfaces: [WINDOW, short], seed: `ends ${move}` });
    try {
      await world.play(1500);
      world.place(id, on, x);
      const me = world.me(id), { x1, x2, y } = on === 'short' ? short : WINDOW;
      let out = 0;
      world.runtime.on('frame', () => { out = Math.max(out, x1 - me.x, me.x - x2, Math.abs(me.y - y)); });
      world.runtime.commands.run(me, g => ability(move).idle(g));
      await world.play(100);
      await world.until(() => me.idle, 40000);
      assert.ok(out < 1, `${move} on ${on} at ${x}: ${Math.round(out)} pixels off it`);
      assert.equal(baseOf(me.anchor).id, on);
      assert.deepEqual(world.errors, [], move);
    } finally { await world.close(); }
  }
});

// With a friend of any size, whole and with the friend picked up in the middle.
test('a friend gets everything back', async () => {
  for (const [id, scene] of [['terminal', remote], ['explorer', filed], ['clock', halted]]) for (const friend of ['clawd', 'gopher']) for (const cut of [null, 2600, 5200, 7800]) {
    const world = await live([id, friend], { seed: `${id} ${friend}` });
    try {
      await world.play(1500);
      world.place(id, 'window', 700); world.place(friend, 'window', 860);
      await world.play(300);
      const me = world.me(id), F = world.me(friend), before = [asIs(me), asIs(F)], what = `${scene.name} with ${friend}, ${cut ?? 'whole'}`;
      assert.ok(hooks.playWith(me, [F], scene), what);          // (as a move asks a friend: over for both when one of them has to go)
      if (cut) {
        await world.play(cut);
        if (F.alpha > 0.5 && F.bbox && !F.sink) { const drop = world.pickUp(friend); await world.play(400); drop(); } else world.runtime.setOnScreen(id, false);
        await still(world, F, before[1], what);
      } else {
        await world.until(() => me.idle && F.idle, 60000);
        await still(world, F, before[1], what);
        await still(world, me, before[0], what);
        assert.ok(baseOf(F.anchor).id === 'window' && Math.abs(F.x - 860) < 30 * F.s, `${what}: they stand at ${F.x}`);
      }
      assert.deepEqual(world.errors, [], what);
    } finally { await world.close(); }
  }
});

test('a long line stays on the screen, and so does a name the font cannot write', async () => {
  assert.equal(calledOn({ design: { name: 'Mister Extraordinarily Long' } }).length <= 12, true);
  assert.equal(calledOn({ design: { name: '漢字' } }), 'YOU');
  assert.equal(calledOn({ design: { name: 'Clawd' } }), 'CLAWD');
  for (const [width, x] of [[1600, 110], [1600, 1490], [320, 160]]) {
    const world = await live(['terminal'], { width, surfaces: [{ ...WINDOW, x1: 0, x2: width }], seed: 'line' });
    try {
      await world.play(1500);
      world.place('terminal', 'window', x);
      const me = world.me('terminal'), line = commandLine(me);
      line.k = 1;
      for (const text of ['HOP', 'MISTER EXTR.: SPIN 9', 'A'.repeat(200)]) {
        line.write(text);
        await world.play(100);
        assert.ok(line.box.x >= 0 && line.box.x + line.box.w <= width && line.box.end <= width, `${text.slice(0, 20)} on ${width} at ${x}: ${line.box.x} to ${line.box.x + line.box.w}`);
      }
      line.done();
      assert.equal(me.pose.swap, null);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('they get where they are going, up and down, and are themselves over there', async () => {
  for (const [id, way] of Object.entries(WAY)) for (const [from, x, to, dx] of [['floor', 300, 'window', 900], ['window', 1300, 'floor', 200], ['window', 1300, 'short', 40]]) {
    const world = await live([id], { surfaces: [WINDOW, { id: 'short', kind: 'edge', x1: 300, x2: 380, y: 260 }], seed: `goes ${way}` });
    try {
      await world.play(1500);
      world.place(id, from, x);
      const me = world.me(id), before = asIs(me);
      const ledge = to === 'floor' ? FLOOR : discoverLedges().find(l => l.id === to);
      world.runtime.commands.run(me, g => travelTo({ ledge, dx, rest: 'stand' }, g, way));
      await world.play(100);
      const took = await world.until(() => me.idle, 20000), what = `${way} from ${from} to ${to}`;
      assert.ok(took < 9000, `${what}: ${took} ms`);
      assert.equal(baseOf(me.anchor).id, to, what);
      await still(world, me, before, what);
      assert.deepEqual(world.errors, [], what);
    } finally { await world.close(); }
  }
});

// The second Ticki stands on the window it's going to. The one it's on moves meanwhile, and it stays on it.
test('Ticki, about to leave, stays on its window when that moves, and its double goes with it when it is picked up', async () => {
  const world = await live(['clock'], { seed: 'before' });
  try {
    await world.play(1500);
    world.place('clock', 'window', 1200);
    const me = world.me('clock');
    world.runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: 200, rest: 'stand' }, g, 'beforeitleft'));
    await world.play(900);
    assert.ok(things(me).includes('otherTicki'));
    world.screen.surfaces = [{ ...WINDOW, y: 440 }];
    await world.play(300);
    assert.equal(Math.round(me.y), 440);
    const drop = world.pickUp('clock');
    await world.play(400);
    assert.deepEqual(things(me).filter(k => k === 'otherTicki'), []);
    drop();
    await world.until(() => me.idle && me.anchor, 20000);
    assert.equal(me.pose.time, undefined);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('a bug is filed at either end of a window, and nothing of it is left', async () => {
  for (const x of [140, 800, 1460]) {
    const world = await live(['explorer'], { seed: `bug ${x}` });
    try {
      await world.play(1500);
      world.place('explorer', 'window', x);
      const me = world.me('explorer'), before = asIs(me);
      let mite = null, out = 0;
      world.runtime.on('frame', () => { out = Math.max(out, WINDOW.x1 - me.x, me.x - WINDOW.x2); });
      world.runtime.commands.run(me, async g => { mite = spawnPest(g, me.anchor, 'bug'); await ability('filedunder').attack(g, mite); });
      await world.play(100);
      await world.until(() => me.idle, 20000);
      assert.ok(mite && !mite.alive && !props.has(mite) && out < 1, `at ${x}`);
      await still(world, me, before, `at ${x}`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('in a duel Foldi puts its letter on whoever it has filed, not on one it has missed', async () => {
  const drawn = prop => { const { ctx } = env; let n = 0; env.ctx = { fillRect() { n++; } }; try { prop.drawFront(0); } finally { env.ctx = ctx; } return n; };
  for (const mode of ['held', 'off']) {
    const world = await live(['explorer', 'clawd'], { seed: 'letter' });
    try {
      await world.play(1500);
      world.place('explorer', 'window', 700); world.place('clawd', 'window', 780);
      const me = world.me('explorer'), F = world.me('clawd');
      let seen = 0, on = 0;
      world.runtime.on('frame', () => { const label = [...props].find(p => p.kind === 'fileLabel'); if (label) { seen++; on += drawn(label); } });
      world.runtime.commands.run(me, g => ability('filedunder').attack(g, { foe: F, mode, x: F.x, y: F.y, s: F.s, alpha: 1, alive: true, ledge: null }));
      await world.play(100);
      await world.until(() => me.idle, 20000);
      assert.ok(seen); assert.equal(on > 0, mode === 'held', mode);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('a friend that is put somewhere else while it is in the folder stays there, in one piece', async () => {
  const HIGH = { id: 'high', kind: 'edge', x1: 900, x2: 1300, y: 360 }, world = await live(['explorer', 'clawd'], { surfaces: [WINDOW, HIGH], seed: 'filed' });
  try {
    await world.play(1500);
    const me = world.me('explorer'), F = world.me('clawd');
    for (const after of [200, 1200, 4000]) {
      world.place('explorer', 'window', 500); world.place('clawd', 'window', 600);
      const before = [me, F].map(asIs);
      assert.ok(hooks.playWith(me, [F], filed));
      await world.until(() => F.moving && F.anchor && !F.dest && me.pose.variant, 9000);
      await world.play(after);
      world.place('clawd', 'high', 1100);
      await world.until(() => { assert.deepEqual([F.x, F.y, F.moving], [1100, HIGH.y, false]); return me.idle && F.idle; }, 20000);
      assert.equal(F.anchor.ledge.id, 'high');
      await still(world, me, before[0], `Foldi, after ${after} ms`); await still(world, F, before[1], `the friend, after ${after} ms`);
    }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
