// Whoever is taken out of a duel, or put somewhere else, belongs to itself from that moment on: no light of a blow stays on it, and nothing takes it
// back to where it was. And how a duel with help ends for each of them: down once, and glad or dazed as somebody drew it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { leaningOf } from './lib/our-plays.mjs';
import { duelOn } from '../engine/duel.js';
import { hooks } from '../engine/hooks.js';
import { FLOOR } from '../engine/world.js';

const small = .5, god = .5001;          // (what is thrown as a duel begins: with four wins Byte helps Bit, and which of the two wins)
async function match({ pair = ['zeus', 'bit'], extras = ['byte'], roll = god, evil = null, at = [310, 1320], ends = true }, check) {
  const ids = [...pair, ...extras], storage = new Map([['gods.wins', '4']]);
  const world = await live(ids, { storage, surfaces: [], alive: !!evil, options: { gatherings: 'never' } });
  try {
    const all = ids.map(world.me), [A, B, H] = all;
    ids.forEach((id, i) => world.place(id, 'floor', [740, 930, ...at][i]));
    await world.play(330);
    if (evil) world.me(evil).evil = { until: Infinity, chased: new Set(), calmDown() {} };
    const random = Math.random;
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
  ['just hit by the friend that came', { roll: small }, D => D.help?.hit],
  ['in the attack of two', { pair: ['ares', 'bit'], roll: small }, D => D.ultra?.friend],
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
for (const [how, put] of Object.entries(elsewhere)) test(`put somewhere else in the middle of it, it stays there: ${how}`, async () => {
  for (const [name, options, when, wait] of [
    ['in the plain part', { extras: [], ends: false }, () => true, 1500],
    ['in a big attack', {}, D => D.ultra?.on, 3000],
    ['in an attack of two', { pair: ['ares', 'bit'], roll: small }, D => D.ultra?.friend, 4500],
  ]) for (let i = 0; i < 2 + (options.extras?.length ?? 1); i++) await match(options, async ({ world, D, all, still, commands }) => {
    await world.until(() => when(D), 20000);
    await world.play(wait);
    const me = all[i], was = [];
    assert.ok(Math.abs(me.x - 1400) > 250);
    put(commands, me);
    for (let k = 0; k < 40; k++) { was.push(Math.round(me.x)); await world.frame(); }
    if (how === 'held there') world.send({ type: 'up', pointerId: 1 });
    await still();
    assert.deepEqual([...new Set(was)], [1400], `${me.design.id} ${name}`);
    assert.ok(me.x === 1400 && me.anchor && !me.moving, `${me.design.id} ${name}`);
  });
});

test('called away in the middle of a jump, one comes down from where it was seen', async () => {
  let high = 0;
  for (let at = 1000; at < 3400; at += 160) await match({ extras: [], ends: false }, async ({ world, B, still, commands }) => {
    await world.play(at);
    const feet = () => B.y - B.jump + B.bob, before = feet();
    if (before > 860) return;
    high++;
    commands.run(B, async () => {});
    await world.frame();
    assert.ok(Math.abs(feet() - before) < 32, `${at} ms: from ${before} to ${feet()}`);
    await still();
  });
  assert.ok(high >= 3, `${high} up in the air`);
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
    assert.equal(D.help.me, H);
    assert.ok(D.help.hit && D.ultra.struck.has(H));
    assert.ok(D.result.winner === A && D.result.ko);
    assert.deepEqual(did, ['stands', 'sits', 'gone', 'stands']);
    assert.ok(!H.pose.sit && !H.tint);
  });
});

test('Bit and Byte leave the last blow to one of them while Ares can come to Aphrodite, and he does', async () => {
  for (const [near, comes] of [[430, true], [null, false]]) await match({ pair: ['bit', 'aphrodite'], extras: near ? ['byte', 'ares'] : ['byte'], roll: small, at: [310, near] },
    async ({ world, D, A, B, storage, still }) => {
      let two = false;
      world.runtime.on('drawn', () => { two ||= D.ultra?.friend === world.me('byte'); });
      await still();
      assert.deepEqual([two, !!D.help?.rescue, D.result.winner], comes ? [false, true, B] : [true, false, A]);
      assert.equal(storage.get('gods.wins'), comes ? '4' : '0');
    });
});

function drawn(runtime, me, as) {
  const { play: { times, ...play }, ...file } = leaningOf(me.design, 'idle');
  runtime.setOwn(me.design.id, { animations: [{ ...file, play: { ...play, as, name: 'My ' + as } }] });
  runtime.setCompanion(me.design.id, { plays: { [as]: play.id } });
}
for (const [name, options, winner] of [
  ['a god beats one with a friend', {}, 0],
  ['one beats a god with a friend', { roll: small }, 1],
  ['the two beat a god together', { pair: ['ares', 'bit'], roll: small }, 1],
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
    assert.equal(D.result.winner, win);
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

test('the friend gone before it could help it up, the one that lost gets up by itself, also out of its own way of lying there', async () => {
  for (const own of [false, true]) await match({}, async ({ world, D, B, H, still, commands }) => {
    if (own) drawn(world.runtime, B, 'lose');
    await world.until(() => D.ultra?.struck.has(H) && !D.ultra.on, 20000);
    commands.remove(H.design.id);
    const from = world.now;
    await world.until(() => D.result, 3000);
    assert.ok(world.now - from < 1200);
    await still();
    assert.ok(!B.pose.sit && !B.pose.variant && B.anchor && !B.tint);
  });
});
