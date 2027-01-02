// Whoever is taken out of a duel, or put somewhere else, belongs to itself from that moment on: no light of a blow stays on it, and nothing takes it
// back to where it was. And how a duel with help ends for each of them: down once, and glad or dazed as somebody drew it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { leaningOf } from './lib/our-plays.mjs';
import { bodyHeight, feet, scene } from './lib/ultra-bystanders.mjs';
import { tick } from '../engine/core.js';
import { duelOn } from '../engine/duel.js';
import { hooks } from '../engine/hooks.js';
import { spotPoint } from '../engine/companion.js';
import { FLOOR } from '../engine/world.js';
import { rollFor } from './lib/rolls.mjs';

// What is settled as a duel begins, with four wins: Byte comes to Bit, and the god ends it with its big attack or a blow; or the two do theirs together.
const BIG = { pair: null, help: true, big: true }, BLOW = { ...BIG, big: false }, TWO = { pair: 'hits' };
async function match({ pair = ['zeus', 'bit'], extras = ['byte'], wants = BIG, evil = null, at = [310, 1320], ends = true }, check) {
  const ids = [...pair, ...extras], storage = new Map([['gods.wins', '4']]);
  const world = await live(ids, { storage, surfaces: [], alive: !!evil, options: { gatherings: 'never' } });
  try {
    const all = ids.map(world.me), [A, B, H] = all;
    ids.forEach((id, i) => world.place(id, 'floor', [740, 930, ...at][i]));
    await world.play(330);
    if (evil) world.me(evil).evil = { until: Infinity, chased: new Set(), calmDown() {} };
    const random = Math.random;
    const roll = rollFor(wants, { wins: 4, god: pair.find(id => id !== 'bit') });
    Math.random = () => roll;
    try {
      world.runtime.commands.startDuel(A, B);
      await world.until(duelOn, 2500);
    } finally { Math.random = random; }
    const D = duelOn();
    await world.until(() => Number.isFinite(D.endAt), 6000);
    if (ends) {
      for (const f of D.f.values()) f.hp = 3;
      D.endAt = world.now;
    }
    const still = () => world.until(() => D.result && world.runtime.inspect.cast.every(me => me.idle), 40000);
    await check({ world, D, A, B, H, all, storage, still, commands: world.runtime.commands });
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
}

// ---------- taken out of it ----------
const lit = me => me.tint && `${me.design.id} still has a tint`;
for (const [name, options, when] of [
  ['struck by a god with a friend beside it', {}, D => D.ultra?.struck.size],
  ['just hit by the friend that came', { wants: BLOW }, D => D.help?.hit],
  ['in the attack of two', { pair: ['ares', 'bit'], wants: TWO }, D => D.ultra?.friend],
]) test(`nobody keeps a light of the blow: ${name}`, async () => {
  for (const [who, how] of [[0, 'hand'], [1, 'hand'], [2, 'hand'], [0, 'off'], [1, 'off'], [2, 'run']]) await match(options, async ({ world, D, all, still, commands }) => {
    await world.until(() => when(D), 20000);
    await world.play(48);
    const me = all[who], { gen } = me;
    let drop;
    if (how === 'hand') drop = world.pickUp(me.design.id);
    if (how === 'run') commands.run(me, async () => {});
    if (how === 'off') commands.remove(me.design.id);
    assert.notEqual(me.gen, gen);
    await world.play(400);
    assert.ok(!me.tint, `${how}: ${lit(me)}`);
    drop?.();
    await still();
    assert.deepEqual(all.map(lit).filter(Boolean), [], `${me.design.id}: ${how}`);
  });
});

const elsewhere = {
  'let go of there'(commands, me) { commands.drop(me.design.id, { x: 1400, y: 140 }); },
  'sent off and back in at once'(commands, me) { commands.remove(me.design.id); commands.enter(me.design.id, { spot: { ledge: FLOOR, dx: 1400, rest: 'stand' } }); },
  'held there'(commands, me) { commands.hold(me.design.id, { x: 1400, y: 140, pointerId: 1 }); },
};
// (Also when it had something else to do right before: then the duel has let go of it before it is put there.)
for (const [how, put] of Object.entries(elsewhere)) for (const clicked of [false, true]) test(`put somewhere else in the middle of it, it stays there: ${how}${clicked ? ', clicked before' : ''}`, async () => {
  for (const [name, options, when, wait] of [
    ['in the plain part', { extras: [], ends: false }, () => true, 1500],
    ['in a big attack', {}, D => D.ultra?.on, 3000],
    ['in an attack of two', { pair: ['ares', 'bit'], wants: TWO }, D => D.ultra?.friend, 4500],
  ]) for (let i = 0; i < 2 + (options.extras?.length ?? 1); i++) await match(options, async ({ world, D, all, still, commands }) => {
    await world.until(() => when(D), 20000);
    await world.play(wait);
    const me = all[i], says = `${me.design.id} ${name}`, was = [];
    assert.ok(Math.abs(me.x - 1400) > 250);
    if (clicked) commands.run(me, async () => {});
    put(commands, me);
    const top = feet(me);
    for (let k = 0; k < 40; k++) {
      was.push(Math.round(me.x));
      assert.ok(feet(me) >= top - 6, `${says}: after ${k} frames it is ${top - feet(me)} higher than where it was put`);
      await world.frame();
    }
    if (how === 'held there') world.send({ type: 'up', pointerId: 1 });
    await still();
    assert.deepEqual([...new Set(was)], [1400], says);
    assert.ok(me.x === 1400 && me.anchor && !me.moving, says);
  });
});

// In the middle of a leap it is on its way somewhere: Byte, over to Bit, whom it helps up.
const leaps = async (world, D, H) => {
  await world.until(() => D.ultra && !D.ultra.on && H.jump > 100 && H.dest && !H.anchor, 30000);
  assert.ok(H.moving && Math.abs(spotPoint(H, H.dest).x - 1400) > 250);
};
const low = { x: 1400, y: 850 };            // (its feet a little below the floor: there is nothing to fall)
for (const [how, put] of Object.entries({
  'let go of there'(world, me) { world.runtime.commands.drop(me.design.id, low); },
  'let go of twice'(world, me) { world.runtime.commands.drop(me.design.id, { x: 200, y: 200 }); world.runtime.commands.drop(me.design.id, low); },
  'held and let go of there'(world, me) { world.runtime.commands.hold(me.design.id, { ...low, pointerId: 1 }); world.send({ type: 'up', pointerId: 1 }); },
})) test(`put down in the middle of a leap and given something else to do in the same moment, it doesn't go on to where it was leaping: ${how}`, async () => {
  await match({}, async ({ world, D, H, still, commands }) => {
    await leaps(world, D, H);
    put(world, H);
    commands.run(H, async () => {});
    const was = new Set();
    for (let k = 0; k < 40; k++) { was.add(Math.round(H.x)); await world.frame(); }
    await still();
    assert.deepEqual([[...was], H.x, H.y, H.anchor?.ledge.id], [[1400], 1400, FLOOR.geom().y, 'floor']);
  });
});

test('sent off in the middle of a leap and in again from below, it stays under the edge until it comes in', async () => {
  await match({}, async ({ world, D, H, still, commands }) => {
    await leaps(world, D, H);
    commands.remove(H.design.id);
    commands.enter(H.design.id, { side: 'bottom', at: .88 });
    const below = feet(H), was = [];
    assert.ok(below > world.screen.height, `${below}`);
    for (let k = 0; k < 10; k++) { was.push(feet(H)); await world.frame(); }
    assert.deepEqual([...new Set(was)], [below]);
    await still();
    assert.equal(H.anchor?.ledge.id, 'floor');
  });
});

test('whoever watches and is put right below a window while a big attack has it up in the air comes down from there, not from over it', async () => {
  let up = 0;
  const lifts = async (g, [, C]) => {
    const { gen } = C;
    while (true) { if (C.gen === gen) up = C.jump = 160; await tick(g); }
  };
  await scene('ares', async ({ world, runtime, C, floorY }) => {
    await world.play(100);
    assert.deepEqual([up, C.y], [160, 460]);
    const at = 520, was = [];
    runtime.commands.drop(C.design.id, { x: C.x, y: at - bodyHeight(C) });
    for (let k = 0; k < 330; k++) { was.push(feet(C)); await world.frame(); }   // (the duck takes about 4 seconds, in its bubble)
    assert.ok(Math.min(...was) >= at - 6, `it goes up to ${Math.min(...was)}`);
    assert.deepEqual([C.anchor?.ledge.id, C.y], ['floor', floorY]);
  }, { ultra: lifts });
});

test('with one of the two picked up as they clap hands, there is no star and no heart between them', async () => {
  for (const taken of [true, false]) await match({ pair: ['zeus', 'ares'], extras: [] }, async ({ world, D, A, B }) => {
    await world.until(() => D.met === true, 30000);
    const right = A.x > B.x ? A : B, left = A === right ? B : A, sparks = [], old = hooks.effectBehind;
    hooks.effectBehind = (x, y, ...rest) => { sparks.push(x); return old?.(x, y, ...rest); };
    try {
      const drop = taken && world.pickUp(right.design.id);
      if (taken) world.send({ type: 'move', pointerId: 1, x: 1460, y: 180 });
      await world.play(600);
      if (drop) drop();
    } finally { hooks.effectBehind = old; }
    const between = sparks.filter(x => x > left.x + 20 && x < (taken ? 1440 : right.x - 20));
    assert.equal(between.length > 0, !taken, `${between.length} between them`);
  });
});

// ---------- how it ends with help ----------
test('an evil one that loses to a god goes down once, though a friend is there to help it', async () => {
  await match({ evil: 'bit' }, async ({ world, D, A, B, H }) => {
    const did = [];
    await world.until(() => {
      const is = B.alpha < .5 ? 'gone' : B.pose.sit ? 'sits' : 'stands';
      if (D.ultra?.struck.has(B) && did.at(-1) !== is) did.push(is);
      return D.result && !B.evil && B.alpha === 1;
    }, 40000);
    assert.ok(D.help.me === H);
    assert.ok(D.help.hit && D.ultra.struck.has(H));
    assert.ok(D.result.winner === A && D.result.ko);
    assert.deepEqual(did, ['stands', 'sits', 'gone', 'stands']);
    assert.ok(!H.pose.sit && !H.tint);
  });
});

test('Bit and Byte leave Aphrodite alone while Ares could come to her, and she wins', async () => {
  for (const [near, could] of [[430, true], [null, false]]) await match({ pair: ['bit', 'aphrodite'], extras: near ? ['byte', 'ares'] : ['byte'], wants: TWO, at: [310, near] },
    async ({ world, D, A, B, storage, still }) => {
      let two = false;
      world.runtime.on('drawn', () => { two ||= D.ultra?.friend === world.me('byte'); });
      await still();
      assert.deepEqual([two, D.result.winner], could ? [false, B] : [true, A]);
      assert.equal(storage.get('gods.wins'), could ? '5' : '0');
    });
});

function drawn(runtime, me, as) {
  const { play: { times, ...play }, ...file } = leaningOf(me.design, 'idle');
  runtime.setOwn(me.design.id, { animations: [{ ...file, play: { ...play, as, name: 'My ' + as } }] });
  runtime.setCompanion(me.design.id, { plays: { [as]: play.id } });
}
for (const [name, options, winner] of [
  ['a god beats one with a friend', {}, 0],
  ['a god beats one with a friend by a blow', { wants: BLOW }, 0],
  ['the two beat a god together', { pair: ['ares', 'bit'], wants: TWO }, 1],
]) test(`${name}: both show their own way to win and to lose, once, and nobody waits long for it`, async () => {
  const took = [];
  for (const own of [false, true]) await match(options, async ({ world, D, A, B, H, still }) => {
    const places = new Set(), [win, lose] = winner ? [B, A] : [A, B], shown = new Map([[win, []], [lose, []]]);
    if (own) { drawn(world.runtime, win, 'win'); drawn(world.runtime, lose, 'lose'); }
    world.runtime.on('drawn', now => {
      for (const [me, times] of shown) if (me.pose.variant?.startsWith('my-')) times.push(now);
      if (shown.get(lose).at(-1) === now) places.add([Math.round(lose.x), Math.round(lose.y - lose.jump + lose.bob)].join());
    });
    const from = world.now;
    await still();
    took.push(world.now - from);
    assert.equal(D.result.winner?.design.id, win.design.id);
    assert.ok(D.help.me === H && D.result.assisted);
    assert.equal(places.size, own ? 1 : 0, `it lies where it is: ${[...places]}`);
    // (In one go: no second time, and nothing between.)
    for (const [me, times] of shown) {
      assert.equal(times.length > 60, own, `${me.design.id}: ${times.length} frames`);
      for (let i = 1; i < times.length; i++) assert.ok(times[i] - times[i - 1] < 40, `${me.design.id} again after ${times[i] - times[i - 1]} ms`);
    }
  });
  assert.ok(took[1] - took[0] < 1600, `${took[1] - took[0]} ms longer`);
});

test('the friend gone before it could help it up, the one that lost shows its own way of lying there until then and gets up by itself', async () => {
  await match({}, async ({ world, D, B, H, still, commands }) => {
    let lay = 0;
    drawn(world.runtime, B, 'lose');
    world.runtime.on('drawn', () => { if (B.pose.variant?.startsWith('my-')) lay++; });
    await world.until(() => D.ultra?.struck.has(H) && !D.ultra.on, 20000);
    commands.remove(H.design.id);
    const from = world.now;
    await world.until(() => D.result, 3000);
    assert.ok(world.now - from < 1200);
    await still();
    assert.ok(lay > 20, `${lay} frames`);
    assert.ok(!B.pose.sit && !B.pose.variant && B.anchor && !B.tint);
  });
});
