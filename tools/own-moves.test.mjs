// Moves only one companion has, where something about the screen or an earlier run once broke them.
// Runs on the real runtime (tools/lib/live.mjs): node --test tools/own-moves.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, WINDOW } from './lib/live.mjs';
import * as fx from '../engine/particles.js';
import { ability } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
import { arrive } from '../engine/travel.js';
import { airSpot } from '../engine/wander.js';
import { sleep } from '../engine/acts.js';
import { worriesOf } from '../engine/abilities/worries.js';
import { lateHello } from '../engine/abilities/latereply.js';

// The screen gets lower than Corner is, in the middle of a drift: no room up or down any more.
test('Corner drifting on a screen that gets lower than it is switches off and on somewhere it fits', async () => {
  const world = await live(['corner'], { surfaces: [], width: 850, height: 700, size: 10, seed: 'low' });
  try {
    await world.play(1500);
    const me = world.me('corner');
    world.runtime.commands.run(me, g => ability('cornerdrift').idle(g));
    await world.until(() => me.moving, 4000);
    await world.play(1500);
    Object.assign(world.screen, { width: 850, height: 90 });
    let most = 0;
    const busy = await world.until(() => { most = Math.max(most, fx.count()); return me.idle; }, 40000);
    assert.ok(busy < 4000, `it was stuck for ${busy} ms`);
    assert.ok(most < 400, `${most} particles at once`);
    assert.ok(me.anchor && !me.moving);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// The hut's jump onto a pest that keeps away from it: over it in the air, not on the spot.
test('the hut on chicken legs sails over to the pest it sits down on', async () => {
  const world = await live(['chicken-hut'], { seed: 'hut' });
  try {
    await world.play(1500);
    world.place('chicken-hut', 'window', 700);
    const me = world.me('chicken-hut'), aloft = [];
    world.runtime.on('frame', () => { if (me.jump > 2 * me.s && me.pose.legs === 'spread') aloft.push(me.x); });
    world.runtime.commands.run(me, async g => {
      const x = me.x + 140, y = me.y, mite = { x, y, s: me.s, alive: true, colors: ['#FF0000'], ledge: me.anchor.ledge, look: {}, dir: 1 };
      try { await ability('hutsit').attack(g, mite); } catch (e) { if (!aloft.length) throw e; }
    });
    await world.play(1800);
    const drawn = new Set(aloft.map(Math.round));
    assert.ok(drawn.size > 10, `in the air it was drawn only at x ${[...drawn]}`);
    assert.ok(Math.max(...aloft) > 800, `it got no further than ${Math.max(...aloft)} in the air`);
  } finally { await world.close(); }
});

// A nap in the frog's pond or the bee's flower is interrupted; the next one is somewhere with no room for that,
// or, the bee's, up in the air.
async function napTwice(id, key, second) {
  const world = await live([id], { surfaces: [WINDOW, { id: 'narrow', kind: 'edge', x1: 400, x2: 480, y: 300 }], seed: `nap ${id}` });
  try {
    await world.play(1500);
    world.place(id, 'window', 800);
    const me = world.me(id), there = () => [...props].filter(p => p.kind === key).length;
    world.runtime.showMe.run(id, 'nap');
    await world.until(() => there() && me.sleeping, 15000);
    const drop = world.pickUp(id);
    await world.play(500);
    drop();
    await world.until(() => me.idle && me.anchor, 20000);
    second(world, me);
    world.runtime.showMe.run(id, 'nap');
    await world.until(() => me.sleeping, 15000);
    for (let k = 0; k < 40; k++) {
      await world.play(100);
      assert.equal(there(), 0, `a ${key} where there's no room for it`);
      assert.deepEqual({ sink: me.sink, jump: me.jump, rot: me.rot }, { sink: 0, jump: 0, rot: 0 }, `${id} sleeps as if it were in the last one`);
    }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
}
test('a frog napping where no pond fits doesn\'t sink into the one of its last nap', () => napTwice('frog', 'pond', world => world.place('frog', 'narrow', 440)));
test('a bee napping up in the air doesn\'t hang upside down in the flower of her last nap', () => napTwice('bee', 'petalbed', (world, me) => arrive(me, airSpot(me, 900, 250))));

// Made bigger in the middle of a heave, Lodger was past the place it was going to, and went on for ever.
test('Lodger gets where it is going, whatever size it is made on the way', async () => {
  for (const ms of [500, 700, 900, 1100, 1300]) {
    const world = await live(['hermit-crab'], { size: 3, seed: 'heave' });
    try {
      await world.play(1500);
      world.place('hermit-crab', 'floor', 400);
      const me = world.me('hermit-crab'), ledge = me.anchor.ledge;
      world.runtime.commands.run(me, g => ability('lug').walk(ledge, 449, g));
      await world.play(ms);
      world.runtime.setOptions({ size: 8 });
      let far = 0;
      const busy = await world.until(() => { far = Math.max(far, me.x); return me.idle; }, 20000);
      assert.ok(busy < 9000 && far < 520, `resized ${ms} ms into it: busy for ${busy} ms, as far as ${Math.round(far)}`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// What a sleeper changed about itself for the night is put back when it's picked up, too.
test('picked up asleep, Unread and Lodger are awake all over', async () => {
  for (const [id, asleep] of [['unread', me => worriesOf(me).sign === 'moon'], ['hermit-crab', me => me.pose.swap?.Y === 'n']]) {
    const world = await live([id], { seed: id });
    try {
      await world.play(1500);
      world.place(id, 'window', 700);
      const me = world.me(id);
      if (id === 'hermit-crab') me.pose.form = 'cottage';
      world.runtime.commands.run(me, g => sleep(g, () => false));
      await world.until(() => me.sleeping, 30000);
      assert.ok(asleep(me), `${id} looks asleep`);
      const drop = world.pickUp(id);
      await world.play(600);
      drop();
      await world.play(3000);
      assert.ok(!asleep(me), `${id} still looks asleep`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// Switched off, Lag takes its late answer along.
test('Lag, switched off and on again, has no old answer left to give', async () => {
  const world = await live(['lag', 'bit'], { width: 1900, seed: 'late' });
  try {
    await world.play(1500);
    world.place('lag', 'window', 700); world.place('bit', 'window', 860);
    const [lag, bit] = [world.me('lag'), world.me('bit')];
    world.runtime.commands.runPair(lag, bit, (gL, gB) => lateHello([gL, gB]));
    await world.until(() => lag.idle && bit.idle, 60000);
    world.runtime.setOnScreen('lag', false);
    await world.play(1000);
    world.runtime.setOnScreen('lag', true);
    let said = 0;
    world.runtime.on('frame', () => { if ([...props].some(p => p.owner === lag && p.kind === 'speech')) said++; });
    await world.play(45000);
    assert.equal(said, 0);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
