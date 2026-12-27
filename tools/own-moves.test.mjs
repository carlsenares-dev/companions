// Moves only one companion has, where something about the screen or an earlier run once broke them.
// Runs on the real runtime (tools/lib/live.mjs): node --test tools/own-moves.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, WINDOW } from './lib/live.mjs';
import * as fx from '../engine/particles.js';
import { ability } from '../engine/abilities.js';
import { props } from '../engine/stage.js';
import { arrive, baseOf, travelTo } from '../engine/travel.js';
import { FLOOR } from '../engine/world.js';
import { env } from '../engine/core.js';
import { airSpot } from '../engine/wander.js';
import { sleep } from '../engine/acts.js';
import { worriesOf } from '../engine/abilities/worries.js';
import { lateHello } from '../engine/abilities/latereply.js';
import { saved } from '../engine/abilities/savepoint.js';
import { courting } from '../engine/abilities/cooing.js';
import { breadLine } from '../engine/abilities/crumbs.js';
import { lookingFor } from '../engine/abilities/findpip.js';
import { wideOf } from '../engine/abilities/dolls.js';
import { gently } from '../engine/abilities/gentlefive.js';
import { hello } from '../engine/abilities/nicetomeetyou.js';
import { load, savedSpot } from '../engine/abilities/diskparts.js';
import { lineProp, mapWay } from '../engine/abilities/metroline.js';

// The screen gets lower than Corner is, in the middle of a drift: no room up or down any more.
test('Corner drifting on a screen that gets lower than it is switches off and on somewhere it fits', async () => {
  const world = await live(['corner'], { surfaces: [], width: 850, height: 700, size: 10, seed: 'low' });
  try {
    await world.play(1500);
    const me = world.me('corner');
    world.runtime.commands.run(me, g => ability('cornerdrift').idle(g));
    await world.until(() => me.moving, 4000);
    await world.play(1500);
    Object.assign(world.screen, { width: 850, height: 70 });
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

// The stage drops the props at settlement. The interrupted nap also releases its own record.
for (const [id, kinds, propsOf, waking = false] of [
  ['baku', ['cushion', 'dream'], nap => [nap?.cushion, nap?.dream]],
  ['bit', ['standby'], nap => [nap]],
  ['bit', ['standby'], nap => [nap], true],
  ['hermit-crab', ['slipper', 'slipper', 'slipper', 'slipper'], row => Array.isArray(row) ? row : []],
]) {
  test(`${id} forgets its nap props when interrupted while ${waking ? 'waking' : 'asleep'}`, async t => {
    const world = await live([id]);
    try {
      await world.play(1500);
      world.place(id, 'window', 700);
      const me = world.me(id), kept = [];
      const { set } = WeakMap.prototype;
      const record = t.mock.method(WeakMap.prototype, 'set', function (key, value) {
        if (key === me) kept.push([this, value]);
        return set.call(this, key, value);
      });
      let wake = false;
      try {
        world.runtime.commands.run(me, g => sleep(g, () => wake, { minMs: 0 }));
        await world.until(() => me.sleeping, 10000);
      } finally { record.mock.restore(); }
      const entry = kept.find(([, value]) => {
        const things = propsOf(value);
        return things.length === kinds.length && things.every((prop, i) => props.has(prop) && prop.kind === kinds[i]);
      });
      assert.ok(entry, 'the nap saved its props');
      const [map, value] = entry;
      assert.equal(map.get(me), value);

      if (waking) {
        wake = true;
        await world.until(() => !me.sleeping, 1000);
        assert.ok(props.has(value), 'standby is still lighting back up');
      }
      world.runtime.commands.run(me, async () => {});
      await world.until(() => me.idle && !me.sleeping, 2000);
      assert.ok(propsOf(value).every(prop => !props.has(prop)), 'settlement took the props offstage');
      assert.equal(map.has(me), false, 'the nap no longer retains the props');
      if (id === 'bit') assert.equal(me.tint, null);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  });
}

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

// Bit is a third as big as the other one, or three times as big, in the middle of a window and at its end.
test('those who come over stand beside a friend of any size, not over it', async () => {
  for (const [id, meeting] of [['floppy', saved], ['pigeon', courting], ['pigeon', breadLine], ['matryoshka', lookingFor], ['mantis-shrimp', gently], ['goldfish', hello]]) for (const size of [2, -2]) for (const x of [800, 1440]) {
    const world = await live([id, 'bit'], { size: 4, seed: 'sizes' });
    try {
      const me = world.me(id), bit = world.me('bit'), case_ = `${id} (${meeting.name}) at ${me.s + size}, Bit at ${bit.s - size}, ${x}`;
      me.size = size; bit.size = -size;
      await world.play(1500);
      world.place(id, 'window', x - 100 * (4 + size)); world.place('bit', 'window', x);
      assert.deepEqual([me.s, bit.s], [4 + size, 4 - size]);
      world.runtime.commands.runPair(me, bit, (g, gF) => meeting([g, gF]));
      await world.until(() => me.moving, 8000);
      await world.until(() => !me.moving, 30000);
      await world.play(600);                                    // (some turn to their side view, which is wider)
      const over = Math.min(me.bbox.r, bit.bbox.r) - Math.max(me.bbox.l, bit.bbox.l);
      assert.ok(!me.idle && over <= 0, `${case_}: they stand over each other by ${over} pixels`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

// Its small dolls get out before it leaves, and stand there until it's over there.
test('nobody of Matryoshka is left standing beside the window it leaves', async () => {
  const narrow = { id: 'narrow', kind: 'edge', x1: 600, x2: 720, y: 300 };
  for (const [from, x, to] of [['window', 150, 900], ['window', 1450, 900], ['window', 1450, 1560], ['narrow', 632, 900], ['narrow', 690, 400]]) {
    const world = await live(['matryoshka'], { surfaces: [WINDOW, narrow], seed: 'goes first' });
    try {
      await world.play(1500);
      world.place('matryoshka', from, x);
      const me = world.me('matryoshka'), { x1, x2, y } = from === 'narrow' ? narrow : WINDOW;
      world.runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: to }, g, 'leapin'));
      let seen = 0;
      const last = [];
      const over = () => {
        const set = [...props].find(p => p.kind === 'dolls');
        for (const i of set ? [1, 2, 3] : []) {
          const q = set.list[i], X = me.x + q.x * me.s, wide = wideOf(i), left = X - Math.floor(wide / 2) * me.s, still = Math.abs(X - last[i]) < 0.1;
          last[i] = X;
          if (!still || q.home || q.behind !== null || Math.abs(me.y - me.jump + q.y * me.s - y) > 0.5) continue;
          seen++;
          assert.ok(left >= x1 - 0.5 && left + wide * me.s <= x2 + 0.5, `from ${x} on the ${from} one: doll ${i} stands at ${Math.round(left)} to ${Math.round(left + wide * me.s)}, and it goes from ${x1} to ${x2}`);
        }
        return me.idle;
      };
      await world.until(over, 20000);
      assert.ok(seen > 60, `the small ones were seen standing ${seen} times`);
      assert.deepEqual([baseOf(me.anchor).id, world.errors], ['floor', []]);
    } finally { await world.close(); }
  }
});

test('whoever Clack loads can be grabbed where most of them shows', async () => {
  for (const line of [2, 6]) {
    const world = await live(['floppy', 'bit'], { seed: 'load' });
    try {
      await world.play(1500);
      world.place('floppy', 'window', 400); world.place('bit', 'window', 700);
      await world.play(100);
      const me = world.me('floppy'), bit = world.me('bit'), spot = savedSpot(bit);
      world.place('bit', 'window', 900);
      await world.play(100);
      let at = 0;
      world.runtime.commands.runPair(me, bit, g => load(g, bit, spot, { each: n => { at = n; } }));
      await world.until(() => at === line, 4000);
      await world.play(50);
      const middle = (bit.bbox.l + bit.bbox.r) / 2, shows = line === 2 ? 900 : 700;
      assert.ok(Math.abs(middle - shows) < 10, `at line ${line} of 8 it's grabbed at ${middle}, and shows at ${shows}`);
      world.pickUp('bit')();
      await world.until(() => me.idle && bit.idle, 20000);
      assert.deepEqual([!!bit.tint, baseOf(bit.anchor).id, world.errors], [false, 'window', []]);
    } finally { await world.close(); }
  }
});

test('Coo\'s metro line is worked out again only when an end of it has moved, and drawn as if it were every time', async () => {
  const s = 3, a = { x: 10.4, y: 700 }, keep = env.ctx;
  let way = mapWay(a, { x: 1500.7, y: 320 }), asked = 0, drawn = [];
  const line = lineProp(null, () => ({ ...way, at: u => { asked++; return way.at(u); } }), '#E5484D', s);
  env.ctx = { fillRect: (...box) => { drawn.push(box.join()); } };
  try {
    for (const [from, to, end] of [[0, 0], [0, 0.31], [0, 1], [0.0004, 1], [0.4567, 1], [0.5, 1, { x: 1500.7, y: 330 }], [0.99, 1], [1, 1]]) {
      if (end) way = mapWay(a, end);
      const n = Math.ceil(way.length / (s * 0.5)), expected = new Set();
      for (let i = Math.floor(from * n); i <= to * n; i++) {
        const p = way.at(i / n);
        expected.add([Math.round(a.x + Math.round((p.x - a.x) / s) * s), Math.round(a.y + (Math.round((p.y - a.y) / s) - 2) * s), 2 * s, 2 * s].join());
      }
      asked = 0; drawn = [];
      Object.assign(line, { from, to });
      line.draw();
      assert.deepEqual(drawn, [...expected], `from ${from} to ${to}`);
      if (to && !end) assert.ok(asked < 10, `from ${from} to ${to}: ${asked} points of it looked up`);
    }
  } finally { env.ctx = keep; props.delete(line); }
});
