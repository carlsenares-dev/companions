// Nobody in a duel strikes at the air: whoever strikes up close goes all the way to one that moves on meanwhile, lets it be when that is too
// far off, chops once with its sword, and a blow goes past close by whoever got out of its way. Whole duels in the real runtime, by chance.
// Run: node --test tools/fights-reach.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, live } from './lib/live.mjs';
import { watcher } from './fights/blow-watch.mjs';
const { duelOn } = await import('../engine/duel.js');
const { env } = await import('../engine/core.js');
const { attackWith } = await import('../engine/acts.js');

const WINDOW = { id: 'window', kind: 'edge', x1: 60, x2: 1860, y: 560 };
// Clawd and Termi with their own attacks, or with the sword in place of those, which is what companions have that people make themselves.
const OWN = { clawd: designs.clawd, terminal: designs.terminal };
const withSwords = on => { for (const [id, own] of Object.entries(OWN)) designs[id] = on ? { ...own, moves: { ...own.moves, attack: 'sword' } } : own; };
// A duel of these two, watched from its beginning; each(what, it) after every frame, until it says that it has seen enough. swords: Clawd and Termi have
// the sword in it.
async function duel(a, b, seed, each = () => false, { swords = false } = {}) {
  withSwords(swords);
  const world = await live([a, b], { surfaces: [WINDOW], width: 1920, height: 1080, size: 6, seed: `reach:${seed}`, options: { gatherings: 'never' } });
  try {
    world.place(a, 'window', 760); world.place(b, 'window', 1130);
    await world.play(300);
    const pair = [a, b].map(world.me), watch = watcher(), t0 = world.now, it = { world, pair, watch, D: null };
    world.runtime.commands.startDuel(...pair);
    for (;;) {
      await world.frame();
      watch.frame();
      it.D ??= duelOn();
      if (it.D && await each(it)) break;
      if (world.now - t0 > 1500 && pair.every(me => me.idle)) break;
      assert.ok(world.now - t0 < 90000, 'it never ends');
    }
    assert.deepEqual(world.errors.map(String), []);
    return watch.attacks();
  } finally { await world.close(); withSwords(false); }
}
// Clawd and Termi with the sword. The first attack with it that is meant to land on one that stands there, in the first duel that has one:
// then(it), with who strikes (me) and whom (foe), its attack (S), and shift(px) to put the other one so much further off.
async function withSword(seeds, then) {
  let n = 0;
  for (const seed of seeds) await duel('clawd', 'terminal', seed, async it => {
    const { D, pair, world } = it, me = pair.find(q => D.f.get(q).attack?.id === 'own'), foe = pair.find(q => q !== me), S = me && D.f.get(me).attack;
    if (!S || S.fate !== 'hit' || S.connected || D.f.get(foe).doing !== 'measures' || Math.abs(foe.x - 960) > 420) return false;
    const toward = Math.sign(foe.x - me.x);
    n++;
    await then({ ...it, me, foe, S, one: it.watch.attacks().at(-1), seed, shift: px => world.place(foe.design.id, foe.anchor.ledge.id, foe.x + toward * px * env.S), frame: async () => { await world.frame(); it.watch.frame(); } });
    return true;
  }, { swords: true });
  return n;
}
const rest = me => ({ hold: me.pose.hold ?? null, grip: me.pose.grip ?? null, armR: me.pose.armR, armL: me.pose.armL, rot: Math.round(me.rot * 100) / 100 + 0, jump: Math.round(me.jump) + 0 });
const RESTS = { hold: null, grip: null, armR: 'side', armL: 'side', rot: 0, jump: 0 };

test('one that moves on while the other winds up is followed all the way, and struck', async () => {
  for (const px of [8, 14, 20]) {
    const n = await withSword([1, 2, 3, 4, 5, 6], async ({ me, S, one, shift, frame, seed }) => {
      for (let k = 0; k < 5; k++) await frame();
      shift(px);
      let last = me.x, fastest = 0;
      for (let k = 0; k < 150 && !S.done; k++) { await frame(); fastest = Math.max(fastest, Math.abs(me.x - last) / env.S); last = me.x; }
      assert.equal(one.blows.length, 1, `${px} further, duel ${seed}: ${JSON.stringify(one)}`);
      assert.ok(one.blows[0].gap <= 5 && one.blows[0].lands, `${px} further, duel ${seed}: ${JSON.stringify(one.blows)}`);
      assert.ok(fastest < 9, `${fastest} pixels in a frame is no dash any more`);
    });
    assert.ok(n >= 3, `${n} attacks`);
  }
});

// (Not by a leap: it may run faster for a moment, and an attack whose other one is suddenly too far off for that is broken off.)
test('one that moves on while the other dashes at it is run after at a pace one can follow', async () => {
  for (const px of [6, 12, 18, 40, 65]) {
    let struck = 0;
    const n = await withSword([1, 2, 3, 4, 5, 6], async ({ me, S, one, shift, frame, seed }) => {
      const x0 = me.x, says = `${px} further, duel ${seed}`;
      for (let k = 0; Math.abs(me.x - x0) < 11 * env.S; k++) { if (S.done || k > 90) return; await frame(); }
      shift(px);
      let last = me.x, fastest = 0;
      for (let k = 0; k < 150 && !S.done; k++) { await frame(); fastest = Math.max(fastest, Math.abs(me.x - last) / env.S); last = me.x; }
      assert.ok(fastest < 9, `${says}: ${fastest.toFixed(1)} pixels in one frame`);
      assert.ok(one.blows.every(b => b.gap <= 11) && (one.blows.length || S.broken), `${says}: ${JSON.stringify(one.blows)}`);
      struck += one.blows.length;
    });
    assert.ok(n >= 3, `${n} attacks`);
    assert.ok(px > 12 || struck, `${px} further: nobody gets there`);
  }
});

test('nobody strikes at one that is off: it puts its weapon down, looks after it, and attacks again soon', async () => {
  for (const [when, wait] of [['as it winds up', () => true], ['with its sword drawn', me => me.pose.hold === 'swordUp']]) {
    let again = 0;
    const n = await withSword([1, 2, 3, 4, 5, 6], async ({ world, D, me, foe, S, one, shift, frame, seed }) => {
      const says = `${when}, duel ${seed}`;
      for (let k = 0; k < 3 || !wait(me); k++) { await frame(); assert.ok(k < 80 && !S.done, says); }
      shift(70);
      for (let k = 0; k < 60 && !S.done; k++) await frame();
      assert.deepEqual([one.blows, !!S.broken, S.missed], [[], true, undefined], says);
      for (let k = 0; k < 16; k++) await frame();
      if (!D.f.get(me).attack && !['is hit', 'gets out of the way'].includes(D.f.get(me).doing)) assert.deepEqual({ ...rest(me), rot: Math.abs(me.rot) < 0.1 ? 0 : me.rot }, RESTS, says);
      const from = world.now;
      while (!D.over && !D.result && world.now - from < 6000 && !(D.f.get(me).attack && D.f.get(me).attack !== S)) await frame();
      again += !!D.f.get(me).attack && D.f.get(me).attack !== S;
      assert.ok(foe.anchor || foe.moving);
    });
    assert.ok(n >= 3 && again >= n - 1, `${when}: ${again} of ${n} attacked again`);
  }
});

test('one taken up or away in the middle of the longer step keeps nothing of it, and nor does the other one', async () => {
  for (const how of ['hand', 'the other one off', 'called off']) for (const at of [1, 4, 8, 12]) {
    const n = await withSword([2, 3], async ({ world, D, me, foe, shift, frame, seed }) => {
      const says = `${how}, ${at} frames into it, duel ${seed}`, x0 = me.x;
      for (let k = 0; k < 5; k++) await frame();
      shift(18);
      for (let k = 0; Math.abs(me.x - x0) < 1; k++) { await frame(); assert.ok(k < 60, says); }
      for (let k = 0; k < at; k++) await frame();
      let drop = null;
      if (how === 'hand') drop = world.pickUp(me.design.id);
      else if (how === 'called off') world.runtime.commands.run(me, async () => {});
      else world.runtime.commands.remove(foe.design.id);
      await world.play(300);
      drop?.();
      await world.until(() => me.idle && (how === 'the other one off' || foe.idle), 20000);
      await world.play(300);
      for (const q of how === 'the other one off' ? [me] : [me, foe]) assert.deepEqual(rest(q), RESTS, `${q.design.id}: ${says}`);
      assert.ok(D.over && me.anchor && !me.moving, says);
    });
    assert.ok(n >= 1, `${how}: no such attack`);
  }
});

test('the sword comes down once in a duel, and twice on a pest', async () => {
  const chops = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) for (const one of await duel('clawd', 'terminal', seed, undefined, { swords: true })) if (one.id === 'own') chops.push(one.blows.length);
  assert.ok(chops.length >= 8, `${chops.length} attacks`);
  assert.deepEqual(chops.filter(n => n > 1), []);
  // (Not one of the pests there are: only what an attack asks of one.)
  withSwords(true);
  const world = await live(['clawd']);
  try {
    world.place('clawd', 'window', 700);
    let hit = 0, blows = 0, over = false;
    const me = world.me('clawd'), pest = { x: me.x + 80, y: me.y, s: me.s, ledge: null, alive: true, get hit() { return hit; }, set hit(v) { if (v && !hit) blows++; hit = v; }, die() {} };
    world.runtime.commands.run(me, async g => { await attackWith('sword')(g, pest); over = true; });
    await world.until(() => over, 6000);
    assert.deepEqual([blows, pest.alive], [2, false]);
  } finally { await world.close(); withSwords(false); }
});

test('a blow goes past right beside whoever got out of its way, and hardly one falls far from anybody', async () => {
  const PAIRS = [['clawd', 'duck'], ['terminal', 'clawd'], ['loose-shadow', 'clawd'], ['voxel', 'terminal']], blows = [];
  for (const swords of [false, true]) for (const [a, b] of PAIRS) for (const seed of [1, 2, 3, 4, 5]) {
    for (const one of await duel(a, b, seed, undefined, { swords })) if (one.close && !one.reach) for (const [i, blow] of one.blows.entries()) if ((blow.kind === 'blow' || !i) && !blow.held && !blow.down && blow.seen) blows.push({ ...blow, id: one.id !== 'own' ? one.id : swords && OWN[one.by] ? 'sword' : one.by, way: one.way, fate: one.fate, seed });
  }
  const far = blows.filter(b => b.gap > 11), of = f => blows.filter(f), says = list => list.map(b => `${b.id}, ${b.way ?? b.fate}: ${b.gap}`);
  assert.ok(blows.length > 100, `${blows.length} blows`);
  assert.ok(far.length <= blows.length * 0.08, `${far.length} of ${blows.length}: ${says(far)}`);
  assert.deepEqual(says(of(b => b.gap > 20)), []);
  // (Both of Clawd's moves from close by and Termi's are among them.)
  for (const id of ['tick', 'last', 'enter']) assert.ok(of(b => b.id === id).length >= 3, `${id}: ${of(b => b.id === id).length}`);
  for (const way of ['back', 'over', 'through']) {
    const its = of(b => b.way === way && (b.id !== 'duck' || way !== 'back'));
    assert.ok(its.length, `nobody got out of the way like this: ${way}`);
    assert.deepEqual(says(its.filter(b => b.gap > 14.5)), [], way);
  }
  // (The sword, back out of its way: it goes past in front of it and doesn't touch it.)
  const swords = of(b => b.way === 'back' && b.id === 'sword');
  assert.ok(swords.length >= 3, `${swords.length} swords`);
  assert.deepEqual(says(swords.filter(b => b.gap > 9 || b.near < 0.5)), []);
});
