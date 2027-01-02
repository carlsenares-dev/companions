import test from 'node:test';
import assert from 'node:assert/strict';
import { live, ids } from './lib/live.mjs';
import { randomFrom } from '../preview/gallery/random.js';
import { doing, during } from '../engine/records.js';
import { wait } from '../engine/core.js';
import { onItsWay, setOut } from '../engine/mode-steps.js';
import { discoverLedges } from '../engine/world.js';
import * as fx from '../engine/particles.js';
import { ability } from '../engine/abilities.js';
import { goesAway } from '../runtime/keep-free.js';
import { can } from '../engine/catalog.js';
import { modeOf } from '../engine/modes.js';
import { spotPoint } from '../engine/companion.js';
import { planExit } from '../runtime/edges.js';

let start = 100000;
async function screen(mode, body, id = 'clawd', own) {
  const w = await live([id], { start: start += 100000, seed: 'screens', options: { mode, looks: { [id]: { mode: own } } } });
  try {
    const { commands, inspect } = w.runtime, me = w.me(id);
    await w.until(() => me.idle);
    w.place(id, 'floor', 160);
    await w.frame();
    return await body(w, me, commands, inspect.cast);
  } finally { await w.close(); assert.deepEqual(w.errors.map(String), []); }
}

const snapshot = me => [me.gen, me.idle, me.anchor, me.atHome, me.x, me.y, me.alpha, { ...me.pose }, doing(me)];
function settled(me, cast) {
  assert.equal(cast.filter(o => o === me).length, 1);
  assert.ok(me.idle && !me.moving && me.alpha === 1 && me.anchor && spotPoint(me, me.anchor));
  assert.ok(me.x >= 0 && me.x <= 1600 && me.y >= 0 && me.y <= 900);
}

test('Ambient declines before touching a visible or hidden companion', async () => {
  await screen('wild', async (w, me, c, cast) => {
    assert.equal(modeOf(me), 'ambient');
    for (const away of [false, true]) {
      if (away) goesAway(me);
      const before = snapshot(me);
      const pending = c.leave('clawd', 'left');
      assert.deepEqual(snapshot(me), before);
      assert.equal(await pending, null);
      assert.ok(cast.includes(me));
    }
  }, 'clawd', 'ambient');
});

test('a loud outside leg and a loud approach both refuse before standing up', async () => {
  await screen('relaxed', async (w, me, c) => {
    assert.ok(can(me, 'beeline'));
    for (const [surface, side] of [['floor', 'right'], ['window', 'bottom']]) {
      w.place('bee', surface, 700);
      const plan = planExit(me, side, false);
      assert.equal((plan.approach || plan.leg).name, 'beeline');
      assert.equal(plan.size, 'big');
      const before = snapshot(me), left = c.leave('bee', side);
      assert.equal(me.gen, before[0]);
      assert.deepEqual(snapshot(me), before);
      assert.equal(await left, null);
    }
  }, 'bee');
});

// ---------- to make room: `quiet` ----------
// (Its mode, or its way in this mode, keeps it. What it does where nothing keeps it is the same as ever.)
for (const [mode, id, surface, side] of [['ambient', 'clawd', 'floor', 'left'], ['ambient', 'clawd', 'window', 'top'], ['relaxed', 'bee', 'floor', 'right'], ['relaxed', 'bee', 'window', 'bottom']])
  test(`asked to make room, ${id} goes with a puff from the ${surface} over the ${side} in ${mode}, and comes in on the other screen`, async () => {
    await screen(mode, async (w, me, c, cast) => {
      w.place(id, surface, 700);
      assert.equal(await c.leave(id, side), null);
      assert.ok(cast.includes(me));
      const { x, y } = me, drawn = fx.count();
      assert.deepEqual(await c.leave(id, side, { quiet: true }), { x, y });
      assert.ok(!cast.includes(me) && !w.runtime.getOptions().companions.includes(id));
      assert.ok(fx.count() > drawn, 'without a puff');
      const comes = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[side];
      assert.ok(c.enter(id, { side: comes }));
      await w.until(() => me.idle, 20000);
      settled(me, cast);
    }, id);
  });

test('asked to make room, one whose mode and way let it go goes over the edge as ever', async () => {
  await screen('lively', async (w, me, c, cast) => {
    const left = c.leave('clawd', 'left', { quiet: true });
    assert.equal(doing(me).kind, 'crossing');
    await w.until(() => !cast.includes(me), 30000);
    assert.ok((await left).x < 0);
  });
});

test('called back on the way out, it stays where it has come to, also when that came while nothing moved', async () => {
  await screen('lively', async (w, me, c, cast) => {
    for (const quiet of [false, true]) {
      w.place('clawd', 'floor', 700);
      const left = c.leave('clawd', 'left', { quiet });
      await w.until(() => me.moving && me.x < 600, 20000);
      w.runtime.pause();
      c.stays();
      assert.equal(await left, null);
      w.runtime.resume();
      await w.until(() => me.idle, 20000);
      settled(me, cast);
      assert.ok(me.x > 300, `it stopped at ${me.x}`);
    }
    // Nobody else hears of it, and it can go the next time.
    const before = snapshot(me);
    c.stays();
    assert.deepEqual(snapshot(me), before);
    const left = c.leave('clawd', 'left');
    await w.until(() => !cast.includes(me), 30000);
    assert.ok((await left).x < 0);
    c.stays();
    assert.ok(!cast.includes(me));
  });
});

test('asked to make room, one that has nowhere to stay goes as it is, out of sight', async () => {
  await screen('wild', async (w, me, c, cast) => {
    goesAway(me);
    const drawn = fx.count();
    assert.ok(await c.leave('clawd', 'left', { quiet: true }));
    assert.ok(!cast.includes(me));
    assert.equal(fx.count(), drawn);
  }, 'clawd', 'ambient');
});

// Each of these is busy with something, whoever asks and whatever for.
const BUSY = {
  'asleep': me => { me.sleeping = true; return () => { me.sleeping = false; }; },
  'in the hand': (me, c, w) => w.pickUp('clawd'),
  'being written to': (me, c) => { c.setBusy('clawd', true); return () => c.setBusy('clawd', false); },
  'evil': me => { me.evil = {}; return () => { me.evil = null; }; },
  'in the middle of something': (me, c) => { let on = true; c.run(me, async g => { while (on) await wait(16, g); }); return () => { on = false; }; },
};
for (const [what, begins] of Object.entries(BUSY)) test(`one that is ${what} stays, also when it is asked to make room`, async () => {
  await screen('ambient', async (w, me, c, cast) => {
    const over = begins(me, c, w);
    const before = snapshot(me);
    assert.equal(await c.leave('clawd', 'left', { quiet: true }), null);
    assert.deepEqual(snapshot(me), before);
    assert.ok(cast.includes(me));
    over();
    await w.until(() => me.idle && !me.held, 20000);
    assert.ok(await c.leave('clawd', 'left', { quiet: true }), 'and then it goes');
  });
});

test('while somebody else has the turn, one asked to make room waits for that', async () => {
  const w = await live(['bee', 'clawd'], { start: start += 100000, seed: 'screens', options: { mode: 'lively' } });
  try {
    const { commands: c, inspect: { cast } } = w.runtime, [me, other] = ['bee', 'clawd'].map(w.me);
    await w.until(() => me.idle && other.idle);
    w.place('bee', 'floor', 700);
    let on = true;
    c.run(other, g => during(g, { id: 'game', turn: true, size: 'big', asked: false }, async () => { while (on) await wait(16, g); }));
    await w.frame();
    assert.equal(await c.leave('bee', 'right', { quiet: true }), null);
    assert.ok(cast.includes(me));
    on = false;
    await w.until(() => other.idle);
    const left = c.leave('bee', 'right', { quiet: true });
    await w.until(() => !cast.includes(me), 30000);
    assert.ok(await left);
  } finally { await w.close(); assert.deepEqual(w.errors.map(String), []); }
});

test('between two steps of a far trip in Ambient nobody makes room, and the trip goes on', async () => {
  const STAIRS = [{ id: 'low', kind: 'edge', x1: 300, x2: 800, y: 700 }, { id: 'middle', kind: 'edge', x1: 620, x2: 1100, y: 520 }, { id: 'high', kind: 'edge', x1: 1000, x2: 1500, y: 350 }];
  const w = await live(['bit'], { start: start += 100000, seed: 'steps', size: 3, surfaces: STAIRS, options: { mode: 'ambient' } });
  try {
    const { commands: c, inspect: { cast } } = w.runtime, me = w.me('bit');
    await w.until(() => me.anchor && !me.moving);
    w.place('bit', 'floor', 120);
    const high = discoverLedges().find(l => l.id === 'high');
    let over = false;
    c.run(me, async g => { try { await setOut(g, { ledge: high, dx: 300, rest: 'stand' }); } finally { over = true; } });
    await w.until(() => over && me.idle);
    assert.ok(onItsWay(me), 'it rests on its way');
    assert.equal(await c.leave('bit', 'left', { quiet: true }), null);
    assert.ok(cast.includes(me) && onItsWay(me), 'being asked doesn’t end it');
    w.pass(6 * 60000);                                         // (a trip that takes this long is given up)
    await w.frame();
    assert.ok(!onItsWay(me));
    assert.ok(await c.leave('bit', 'left', { quiet: true }));
  } finally { await w.close(); assert.deepEqual(w.errors.map(String), []); }
});

test('the approach uses its admitted way even after standing up', async () => {
  await screen('lively', async (w, me, c, cast) => {
    w.place('clawd', 'window', 520);
    me.pose.sit = true;
    const left = c.leave('clawd', 'bottom'), outer = doing(me);
    assert.ok(outer && !outer.asked && outer.turn?.owner === outer);
    await w.until(() => doing(me)?.trip || outer.over, 10000);
    assert.equal(doing(me)?.trip?.way, outer.approach.way);
    await w.until(() => !cast.includes(me), 30000);
    assert.ok(await left);
  });
});

test('losing the selected flight before takeoff cancels the crossing', async () => {
  await screen('lively', async (w, me, c, cast) => {
    assert.equal(planExit(me, 'top', false).leg.name, 'todosteps');
    const left = c.leave('clawd', 'top');
    assert.equal(doing(me).kind, 'crossing');
    me.does = { ...me.does, todosteps: false };
    await w.until(() => me.idle, 3000);
    assert.equal(await left, null);
    settled(me, cast);
  });
});

test('every design can leave over every edge in Lively and Wild and without a mode', async () => {
  const failures = [];
  const top = { ziggy: 'hop', snail: 'wallclimb', raccoon: 'scramble', 'sticky-note': 'stickclimb', gingerbread: 'wallrun' };
  for (const mode of ['lively', 'wild', null]) for (const id of ids) {
    for (const side of ['top', 'left', 'bottom', 'right']) {
      const label = [mode ?? 'plain', id, side].join(' ');
      await screen(mode, async (w, me, c, cast) => {
        if (side === 'right') w.place(id, 'floor', 1440);
        const way = planExit(me, side, false)?.leg?.name;
        if (mode && side === 'top' && top[id]) assert.equal(way, top[id]);
        let answer;
        c.leave(id, side).then(at => { answer = at; });
        for (let i = 0; i < 400 && answer === undefined; i++) await w.frame(100);
        assert.ok(answer && !cast.includes(me), 'stopped at ' + [me.x, me.y] + (way ? ' via ' + way : ''));
      }, id).catch(error => failures.push(label + ' ' + error.message));
    }
  }
  assert.deepEqual(failures, []);
});

// Each side runs in a fresh host. At the removal frame ownership has
// already passed, even if the answer reaches the host one tick later.
async function course(mode, side, entering, cut = Infinity) {
  return screen(mode, async (w, me, c, cast) => {
    // Startup draws the event timers only with a mode.
    Math.random = randomFrom(927);
    let answer, frame = 0, stayed;
    const points = [];
    const distance = () => side === 'left' ? me.x : side === 'right' ? 1600 - me.x :
      side === 'top' ? me.y - me.jump + me.bob : 900 - (me.y - me.jump + me.bob);
    let drawn = distance(), limit;
    w.runtime.on('draw', () => { drawn = distance(); });
    if (entering) {
      w.runtime.setOnScreen('clawd', false);
      assert.ok(c.enter('clawd', { side }));
      assert.equal(c.enter('clawd', { side }), false);
    } else {
      if (side === 'right') w.place('clawd', 'floor', 1440);
      c.leave('clawd', side).then(at => { answer = at; });
    }
    while (frame < 1200) {
      if (frame === cut) {
        stayed = cast.includes(me);
        // The last drawing and the next step can straddle the command.
        if (stayed && !entering) limit = Math.min(drawn, distance());
        assert.ok(c.setMode('ambient'));
      }
      if (entering ? me.idle : answer !== undefined && (!cast.includes(me) || me.idle)) break;
      await w.frame(40);
      if (limit != null) assert.ok(distance() >= limit, 'a stopped crossing moved toward ' + side + ' at frame ' + frame);
      points.push([me.x, me.y, me.alpha]);
      frame++;
    }
    assert.ok(frame < 1200, side + ' did not settle');
    if (entering || stayed) {
      if (!entering) assert.equal(answer, null);
      settled(me, cast);
    } else {
      assert.ok(answer && !cast.includes(me));
      c.setMode('ambient');
      assert.ok(!cast.includes(me));
    }
    return points;
  });
}
for (const side of ['left', 'right', 'top', 'bottom']) for (const entering of [false, true]) {
  test((entering ? 'enter ' : 'leave ') + side + ' with a change every tenth frame', async () => {
    const plain = await course(null, side, entering);
    const normal = await course('lively', side, entering);
    if (!entering && side === 'top') {
      // Without a mode the floor anchor pulls Clawd down between hops.
      // Compare timing and endpoints, and require it to keep each step.
      const horizontal = ([x, , alpha]) => [x, alpha];
      assert.deepEqual(normal.map(horizontal), plain.map(horizontal));
      assert.deepEqual(normal[0], plain[0]);
      assert.deepEqual(normal.at(-1), plain.at(-1));
      assert.ok(normal.at(-1)[1] < 0);
      assert.ok(normal.every(([, y], i) => y <= plain[i][1] && (!i || y <= normal[i - 1][1])));
    } else assert.deepEqual(normal, plain);
    for (let frame = 0; frame <= normal.length; frame += 10) await course('lively', side, entering, frame);
  });
}

test('the ordinary top and side arrivals use the enabled flight', async t => {
  await screen('wild', async (w, me, c, cast) => {
    const down = t.mock.method(ability('flutterdown'), 'travel');
    for (const side of ['top', 'left']) {
      const before = down.mock.callCount();
      w.runtime.setOnScreen('camelia', false);
      assert.ok(c.enter('camelia', { side }));
      await w.until(() => me.idle, 15000);
      settled(me, cast);
      assert.ok(down.mock.callCount() > before);
    }
  }, 'camelia');
});

for (const mode of ['ambient', 'relaxed']) test(mode + ' receives quietly from every edge', async t => {
  await screen('wild', async (w, me, c, cast) => {
    assert.equal(modeOf(me), mode);
    assert.ok(can(me, 'flutterdown'));
    const down = t.mock.method(ability('flutterdown'), 'travel');
    for (const side of ['top', 'left', 'right', 'bottom']) {
      w.runtime.setOnScreen('camelia', false);
      assert.ok(c.enter('camelia', { side }));
      if (side === 'top') {
        await w.until(() => me.fall);
        assert.equal(me.fall.own, false);
        w.screen.surfaces = [];
      }
      await w.until(() => me.idle, 15000);
      settled(me, cast);
      assert.equal(down.mock.callCount(), 0);
    }
  }, 'camelia', mode);
});

for (const [side, x] of [['left', 48], ['bottom', 800], ['top', 800]]) {
  test('an Ambient arrival from ' + side + ' leaves a sleeper its place', async t => {
    const w = await live(['clawd', 'bit'], { start: start += 100000, surfaces: [], options: { mode: 'ambient' } });
    t.after(async () => { await w.close(); assert.deepEqual(w.errors.map(String), []); });
    const me = w.me('clawd'), other = w.me('bit');
    await w.until(() => me.idle && other.idle);
    w.runtime.setOnScreen('clawd', false);
    w.place('bit', 'floor', x);
    other.sleeping = true;
    const before = other.gen;
    assert.ok(w.runtime.commands.enter('clawd', { side }));
    await w.until(() => me.idle, 15000);
    settled(me, w.runtime.inspect.cast);
    assert.ok(Math.abs(me.x - x) >= 20 * me.s);
    assert.ok(other.sleeping && other.x === x && other.gen === before);
  });
}

test('hold, drop and Appear still work on an Ambient destination', async () => {
  await screen('ambient', async (w, me, c, cast) => {
    const off = () => w.runtime.setOnScreen('clawd', false);
    off();
    assert.ok(c.hold('clawd', { x: 400, y: 120, pointerId: 1 }));
    await w.frame();
    assert.ok(me.held);
    off();
    assert.ok(c.drop('clawd', { x: 400, y: 120 }));
    await w.until(() => me.idle && !me.held);
    settled(me, cast);
    off();
    w.runtime.setOnScreen('clawd', true);
    await w.until(() => me.idle);
    settled(me, cast);
  });
});
