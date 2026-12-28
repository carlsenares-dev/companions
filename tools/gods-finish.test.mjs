// How two gods (or one and Clawd) end a fight (engine/gods-finish.js): one big attack at a time. Mostly the winner's, which hits. Three times in ten
// the one that is losing tries its own first, the other gets away from it, and then comes the winner's. Whoever is struck is knocked out for a moment
// and helped up. With real fights, also in tight places, and cut short at every moment.
//   node --test tools/gods-finish.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { steps } from './lib/ultra-bystanders.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { duelOn, bigAttack } = await import('../engine/duel.js');
const { props } = await import('../engine/stage.js');
const { ability, ultrasOf } = await import('../engine/abilities.js');

const GODS = ['ares', 'zeus', 'poseidon', 'clawd', 'aphrodite', 'apollo', 'artemis', 'bastet', 'hades', 'anubis', 'cupid', 'hermes', 'persephone', 'athena'];
const SMALL = { width: 760, height: 480, size: 3 }, TOP = { id: 'top', kind: 'edge', x1: 760, x2: 1240, y: 430 };
const said = me => me?.design.id;

// A duel between a (who has more hits left, and wins) and b, up to the moment their time is up; then run(saw). `tries`: whether b tries its own
// first (null: as it comes). at: where the two stand, [surface, x] each, and whether they are put there once more right before that.
async function fight(a, b, { tries = null, at = [['floor', 520], ['floor', 970]], screen = {}, surfaces = [], evil = null, more = [] }, run) {
  // (Where nobody is alive an evil one is itself again at once.)
  const world = await live([a, b, ...more], { ...screen, alive: !!evil, surfaces, seed: `${a}, ${b}, ${tries}`, options: { gatherings: 'never' } });
  let closed = false;
  try {
    world.place(a, ...at[0]);
    world.place(b, ...at[1]);
    for (const [i, id] of more.entries()) world.place(id, 'floor', 1400 - i * 150);
    await world.play(250);
    const [A, B] = [a, b].map(world.me);
    if (evil) world.me(evil).evil = { until: Infinity, chased: new Set() };
    world.runtime.commands.startDuel(A, B);
    await world.until(() => duelOn()?.endAt < Infinity);
    const D = duelOn();
    assert.ok(D.gods, 'they fight as equals');
    // (The first of the attacks of one that has several.)
    for (const f of D.f.values()) Object.assign(f, { calm: true, ultra: ultrasOf(f.me.design)[0] });
    await world.until(() => [...D.f.values()].every(f => !f.attack && !f.hurt && !f.heldBy && f.me.anchor && !f.me.moving), 9000);
    if (at[2]) { world.place(a, ...at[0]); world.place(b, ...at[1]); }
    D.f.get(A).hp = 3;
    D.f.get(B).hp = 2;
    if (tries !== null) D.gods.tries = tries;
    D.endAt = world.now;
    const saw = { world, D, A, B, from: world.now, ultras: [], at: [], touched: null, sat: false, popped: false, left: null, lost: false, high: 0, under: false,
      get pause() { return this.at[1] - this.off; } };
    const looks = me => [me.s, me.alpha, me.tint ?? 'its own', me.sink].join(), kinds = me => [...props].filter(p => !before.has(p) && p.owner === me).map(p => p.kind);
    let before = null, own = '';
    world.runtime.on('drawn', () => {
      const U = D.ultra;
      if (U && !saw.ultras.includes(U)) {
        if (saw.ultras.length) saw.left = kinds(saw.ultras[0].by); else { before = new Set(props); own = looks(A); }
        saw.ultras.push(U);
        saw.at.push(world.now - saw.from);
      }
      if (saw.ultras.length === 1 && !U?.on) saw.off ??= world.now - saw.from;
      if (saw.ultras.length === 1 && U?.claimed.has(A)) {
        saw.gone ??= { x: A.x, y: A.y, at: world.now };
        const since = world.now - saw.gone.at;
        if (looks(A) !== own) saw.touched ??= [since, own, looks(A)];
        saw.high = Math.max(saw.high, A.jump);
        saw.went ||= A.jump > 0 || A.moving;
        if (saw.went && A.anchor && !A.moving && !A.jump && !A.rot) saw.lands ??= { x: A.x, y: A.y, after: since };
      }
      if (saw.ultras.length && !D.result) saw.lost ||= ![A, B].every(me => bigAttack()?.includes(me));
      // (Under Aphrodite's paper, or taken out of it.)
      if (U?.on && said(U.by) === 'aphrodite' && U.struck.has(B)) saw.under ||= !!B.pose.sit || B.alpha < 0.5 || D.f.get(B).down;
      saw.sat ||= !!(B.pose.sit && B.anchor && D.f.get(B).down);
      saw.popped ||= saw.ultras.length > 0 && !!D.result && B.alpha === 0;
    });
    saw.close = async () => { closed = true; await world.close(); };
    saw.over = () => !!D.result && !duelOn() && (evil || [A, B].every(me => me.idle && !me.moving));
    return await run(saw);
  } finally { if (!closed) await world.close(); }
}
// All of it.
const ending = (a, b, options) => fight(a, b, options, async saw => {
  const { world, A, B } = saw;
  await world.until(saw.over, 45000);
  saw.time = world.now - saw.from - saw.at[0];           // (from the moment the first one begins)
  assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), []);
  if (options.evil) {                                   // (alive, they go on with their lives)
    if (options.evil === b) await world.until(() => saw.popped && B.alpha === 1, 9000);
    return saw;
  }
  await world.play(1600);
  assert.deepEqual([...props].map(p => p.kind), [], 'nothing is left');
  for (const me of [A, B]) stands(me);
  return saw;
});
function stands(me) {
  const at = said(me);
  assert.ok(me.anchor && !me.moving && me.alpha === 1 && !me.held, `${at} stands somewhere`);
  assert.deepEqual([me.rot, me.jump, me.sink, me.tint ?? null, me.pose.sit && !['sit', 'lounge', 'chair'].includes(me.anchor.rest)].map(v => v || 0), [0, 0, 0, 0, 0], `${at} is upright and has its own colors`);
}

// What has to be true of every end. `b` was struck by a's, once, and by nothing else.
function right(saw, tries, where) {
  const { D, A, B, ultras } = saw, last = ultras.at(-1);
  assert.deepEqual(ultras.map(U => said(U.by)), tries ? [said(B), said(A)] : [said(A)], `${where}: one after the other`);
  assert.deepEqual([...last.struck].map(said), [said(B)], `${where}: the last one hits`);
  assert.deepEqual([said(D.result.winner), said(D.result.loser)], [said(A), said(B)], where);
  assert.equal(saw.lost, false, `${where}: the big attack is about both of them all the while`);
  if (!tries) return;
  const [first] = ultras;
  assert.deepEqual([first.struck.size, !!saw.gone], [0, true], `${where}: the first one hits nobody`);
  assert.equal(saw.touched, null, `${where}: whoever got away is left alone`);
  assert.deepEqual(saw.left, [], `${where}: nothing of the first is left when the second begins`);
  assert.ok(saw.pause <= 900, `${where}: ${saw.pause} ms between the two`);
  assert.ok(saw.lands, `${where}: it comes down on its feet`);
  assert.ok(saw.high > 0 || said(A) === 'hermes', `${where}: it leapt`);
}

for (const [i, a] of GODS.entries()) for (const [j, b] of GODS.entries()) if (a !== b) {
  test(`${a} against ${b}: one big attack, or ${b}'s first, and it goes past`, async t => {
    for (const tries of [false, true]) {
      const at = (i + j) % 2 ? [['floor', 520], ['floor', 970]] : [['floor', 1100], ['floor', 420]];
      const saw = await ending(a, b, { tries, at });
      right(saw, tries, tries ? 'missed first' : 'at once');
      assert.ok(saw.sat, `${b} sits there with stars round its head`);
      assert.equal(saw.D.met, true, `${a} helps it up`);
      t.diagnostic(`${a} over ${b}${tries ? `, after ${b}'s missed` : ''}: ${(saw.time / 1000).toFixed(1)} s in all${tries ? `, the second begins after ${((saw.at[1] - saw.at[0]) / 1000).toFixed(1)} s, ${Math.round(saw.pause)} ms after the first, ${a} is down again ${Math.round(saw.lands.after)} ms after it was asked` : ''}`);
    }
  });
}

const TIGHT = {
  'the winner high up on a window': { at: [['top', 1000], ['floor', 420]], surfaces: [TOP] },
  'the loser high up on a window': { at: [['floor', 420], ['top', 1000]], surfaces: [TOP] },
  'close together': { at: [['floor', 800], ['floor', 890], true] },
  "at the screen's edge": { at: [['floor', 1550], ['floor', 900], true] },
  'on a small screen': { screen: SMALL, at: [['floor', 260], ['floor', 520]] },
  'in the corner of a small screen': { screen: SMALL, at: [['floor', 720], ['floor', 640], true] },
};
for (const [where, place] of Object.entries(TIGHT)) test(`${where}: whoever is meant gets away all the same, or it isn't tried`, async () => {
  for (const [i, b] of GODS.entries()) {
    const a = GODS[(i + 3) % GODS.length], saw = await ending(a, b, { ...place, tries: true });
    // (Over Apollo's sun there is no room up there, so his isn't tried.)
    right(saw, !(b === 'apollo' && where.includes('winner high up')), `${a} from ${b}, ${where}`);
  }
});

test('an evil one that loses pops and is itself again; one that loses to an evil one is knocked out as ever', async () => {
  for (const tries of [false, true]) {
    const saw = await ending('ares', 'zeus', { tries, evil: 'zeus' }), other = await ending('zeus', 'ares', { tries, evil: 'zeus' });
    right(saw, tries, 'an evil Zeus');
    assert.deepEqual([saw.popped, saw.sat, saw.B.evil], [true, false, null], 'it popped, and is itself again');
    right(other, tries, 'against an evil Zeus');
    assert.deepEqual([other.popped, other.sat], [false, true], 'Ares sits there');
  }
});

test('whoever Aphrodite has under her paper goes down only when she lets go, also when one of the two is evil', async () => {
  for (const evil of [null, 'aphrodite', 'zeus']) {
    const saw = await ending('aphrodite', 'zeus', { tries: false, evil });
    right(saw, false, `evil: ${evil}`);
    assert.deepEqual([saw.under, saw.popped, saw.sat], [false, evil === 'zeus', evil !== 'zeus'], `evil: ${evil}`);
  }
});

test('three times in ten the one that is losing tries it first', async () => {
  const draws = Array.from({ length: 4000 }, randomFrom(seedOf('three in ten')));
  assert.ok(Math.abs(draws.filter(r => r < 0.3).length / draws.length - 0.3) < 0.03);
  for (const [value, first] of [[0.02, 'zeus'], [0.29, 'zeus'], [0.31, 'ares'], [0.9, 'ares']]) await fight('ares', 'zeus', {}, async saw => {
    Math.random = () => value;
    await saw.world.until(() => saw.ultras.length, 9000);
    assert.equal(said(saw.ultras[0].by), first, `a roll of ${value}`);
  });
});

test('a big attack that can\'t miss is never tried first', async () => {
  const attack = ability('skybreak'), { clear } = attack;
  delete attack.clear;
  try { right(await ending('ares', 'zeus', { tries: true }), false, 'without a way out'); } finally { attack.clear = clear; }
});

test('Ares still comes between Aphrodite and the last blow, and then she tries nothing of her own: the two end it together', async () => {
  const saw = await ending('zeus', 'aphrodite', { tries: true, more: ['ares'], at: [['floor', 900], ['floor', 620]] });
  assert.deepEqual(saw.ultras.map(U => [said(U.by), said(U.friend)]), [['zeus', undefined], ['aphrodite', 'ares']]);
  assert.deepEqual([!!saw.D.help?.rescue, said(saw.D.result.winner)], [true, 'aphrodite']);
});

test('whether Ares comes is settled before her own attack: once that has missed he doesn\'t turn it over any more', async () => {
  await fight('zeus', 'aphrodite', { tries: true, more: ['ares'], at: [['floor', 700], ['floor', 420]] }, async saw => {
    const { world, D } = saw;
    // (Busy at first, and free by the time the last blow comes.)
    D.canHelp = () => saw.ultras.length > 1;
    await world.until(saw.over, 45000);
    right(saw, true, 'Ares looks on');
    assert.ok(!D.help);
  });
});

const HOWS = {
  'the winner picked up': ({ world, A }) => world.pickUp(said(A)),
  'the loser picked up': ({ world, B }) => world.pickUp(said(B)),
  'the window gone': ({ world }) => { world.screen.surfaces.length = 0; },
  'the winner sent off': ({ world, A }) => { world.runtime.commands.remove(said(A)); },
  'the loser sent off': ({ world, B }) => { world.runtime.commands.remove(said(B)); },
  'the app closed': ({ close }) => close(),
};
test('cut short at any moment of both attacks and of the way out nobody is lost, dark, turned or up in the air', async t => {
  const wide = { ...TOP, x1: 200, x2: 1400 }, names = Object.keys(HOWS);
  for (let i = 0; i < 36; i++) {
    const b = GODS[i % GODS.length], a = GODS[(i + 1 + Math.floor(i / GODS.length)) % GODS.length], how = names[i % names.length], said = `${a} and ${b}, cut ${i}, ${how}`;
    await fight(a, b, { tries: true, surfaces: [wide], at: [['top', 560], ['top', 940], true] }, async saw => {
      const { world, A, B, D } = saw;
      // (The first ones in the middle of the way out, the others spread over all of it.)
      await world.until(() => (i < 12 ? saw.gone && world.now - saw.gone.at >= 40 + i * 75 : saw.ultras.length && world.now - saw.from - saw.at[0] >= (i - 12) * 800) || saw.over(), 45000);
      if (saw.over()) return t.diagnostic(`${said}: over before`);
      let done = null;
      try { done = HOWS[how](saw); } catch (e) { if (!/Nobody to pick up/.test(e.message)) throw e; t.diagnostic(`${said}: not to be had there`); }
      if (how === 'the app closed') { await done; assert.equal(duelOn(), null); return; }
      await world.play(300);
      done?.();
      const here = [A, B].filter(me => world.runtime.inspect.cast.includes(me));
      await world.until(() => !duelOn() && here.every(me => me.idle && !me.moving && me.alpha === 1), 25000);
      await world.play(1600);
      assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), [], said);
      assert.deepEqual([...props].map(p => p.kind), [], said);
      for (const me of here) stands(me);
      assert.ok(D.result, said);
    });
  }
});

test('cut short in the middle of the leap out of the way it comes down from where it is seen', async () => {
  for (const [a, b] of [['poseidon', 'ares'], ['ares', 'zeus'], ['clawd', 'aphrodite'], ['zeus', 'apollo']]) await fight(a, b, { tries: true }, async ({ world, A, B }) => {
    const faults = [];
    // (At the top of it, where the leap itself is slowest and there is the most to lose.)
    let high = 0;
    await world.until(() => { const top = duelOn().ultra?.claimed.has(A) && A.jump > 20 * A.s && A.jump <= high; high = A.jump; return top; }, 20000);
    steps(world, [A], (me, px) => { if (px > 8 * me.s) faults.push(`${a}: ${Math.round(px)} px in a frame`); });
    world.runtime.commands.remove(b);
    await world.until(() => !duelOn() && A.idle && !A.moving, 25000);
    stands(A);
    assert.deepEqual([faults, world.errors.map(String)], [[], []]);
  });
});
