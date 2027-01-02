// How two fight: they answer what they see coming, keep the distance each of them wants, pay for a miss, and stay friends.
// Whole duels in the real runtime, by chance. Run: node --test tools/fights-moves.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, ids } from './lib/live.mjs';

const { duelOn } = await import('../engine/duel.js');
const { env } = await import('../engine/core.js');
const { spanOf } = await import('../engine/companion.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { attackStyle } = await import('../engine/catalog.js');
const { TIMES } = await import('../engine/fight-times.js');
const fx = await import('../engine/particles.js');
const { props } = await import('../engine/stage.js');

const WINDOWS = [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }];
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const gap = (a, b) => (Math.abs(a.x - b.x) - wide(a) - wide(b)) / env.S;

// A duel of these two from its beginning until both are done with it; each(D, A, B, now) after every frame.
async function duel(a, b, seed, each, { at = [300, 760], evil = false } = {}) {
  const world = await live([a, b], { surfaces: WINDOWS, width: 1920, height: 1080, size: 6, seed: `moves:${seed}`, alive: evil, options: { gatherings: 'never' } });
  try {
    world.place(a, 'left', at[0]); world.place(b, 'left', at[1]);
    await world.play(200);
    const [A, B] = [a, b].map(world.me);
    if (evil) A.evil = { until: Infinity, chased: new Set() };
    world.runtime.commands.startDuel(A, B);
    let D = null;
    const t0 = world.now;
    await world.until(() => { D ??= duelOn(); if (D) each(D, A, B, world.now); return world.now - t0 > 1500 && A.idle && B.idle; }, 90000);
    assert.deepEqual(world.errors.map(String), []);
    return { D, A, B, ms: world.now - t0 };
  } finally { await world.close(); }
}

// Every attack of a duel: whose, when it began and was over, whether it hit, and whether the other got out of its way.
function attacksOf(list) {
  return (D, A, B, now) => {
    for (const me of [A, B]) {
      const at = D.f.get(me).attack, foe = D.f.get(me === A ? B : A);
      let one = list.find(q => q.at === at);
      if (at && !one) { one = { at, by: me, from: now, to: now, way: null }; list.push(one); }
      if (one) { one.to = now; if (foe.dodging) one.way = at.way; }
    }
  };
}
const PAIRS = [['bit', 'chrome'], ['clawd', 'cerberus'], ['snowman', 'jack-o-lantern'], ['bee', 'dino'], ['fox', 'android'], ['cat', 'frog'], ['ares', 'artemis'], ['duck', 'gopher']];

test('the time every attack takes is known, so that it can be answered', async () => {
  await loadAbilities(designs);
  const wanted = new Set(ids.flatMap(id => { const style = attackStyle(designs[id]); return ability(style)?.moves?.filter(m => m.duel !== 0).map(m => `${style}.${m.id}`) ?? [style]; }));   // (duel 0: never in one)
  assert.deepEqual([...wanted].filter(name => !TIMES[name]), [], 'node tools/fights/times.mjs --write');
  for (const [name, [first, all]] of Object.entries(TIMES)) assert.ok(first > 0 && all >= first, name);
});

// (With a pest it may take its time. In a duel an attack has a shorter way: `mite.foe`.)
test('nobody waits long for the first blow of an attack, and none goes on long after it', () => {
  const list = Object.entries(TIMES);
  assert.deepEqual(list.filter(([, [first]]) => first > 2900).map(([name, [first]]) => `${name}: ${first} ms`), []);
  // (The box, which is a stretchy net: two blows from the two sides, and the one that sends the other one up and down again. The mace: up to three landings, and the other one can answer each.)
  const longer = { 'playerfight.box': 4000, 'playerfight.mace': 3900 };
  assert.deepEqual(list.filter(([name, [first, all]]) => all - first > (longer[name] ?? 2800)).map(([name, [first, all]]) => `${name}: ${all - first} ms after it`), []);
});

// An attack of this one on Clawd, by itself: `each` hears of it every frame. (x: where Clawd stands; this one stands at 700.)
async function attack(id, move, fate, each, x = 1050) {
  const { attackOnce } = await import('../engine/fights.js');
  const world = await live([id, 'clawd'], { surfaces: [{ id: 'w', kind: 'edge', x1: 100, x2: 1820, y: 700 }], width: 1920, height: 1080, size: 6, seed: `attack:${id}:${move}:${fate}` });
  try {
    world.place(id, 'w', 700); world.place('clawd', 'w', x);
    await world.play(100);
    const [me, foe] = [id, 'clawd'].map(world.me);
    let show = null, over = false;
    world.runtime.commands.runPair(me, foe, async (gA, gB) => { try { await attackOnce(gA, gB, { move, fate, began: q => { show = q.S; } }); } finally { over = true; } });
    await world.until(() => { if (show) each(show, me, foe); return over; }, 15000);
    assert.deepEqual(world.errors.map(String), []);
    return { show, me, foe };
  } finally { await world.close(); }
}

// (A second blow at nobody, and an attack from afar is broken off where it is: the wave, the kraken, the brush would be gone at once.)
test('what comes from afar and strikes nobody goes back as it came', async () => {
  const { CREATURES } = await import('../engine/abilities/seacall.js'), { default: seacall } = await import('../engine/abilities/seacall.js'), call = seacall.attack;
  try {
    for (const [name] of CREATURES) {
      seacall.attack = (g, mite) => call.call(seacall, g, mite, name);
      const { show } = await attack('poseidon', 'seacall', 'out', () => {});
      assert.deepEqual([show.connected ?? false, show.misses], [false, 1], name);
    }
  } finally { seacall.attack = call; }
  for (const [id, move] of [['poseidon', 'tidalwave'], ['poseidon', 'charybdis'], ['paint', 'own'], ['dog', 'own']]) {
    const { show } = await attack(id, move, 'out', () => {});
    assert.deepEqual([show.connected ?? false, show.misses], [false, 1], `${id}, ${move}`);
  }
});

test('who is thrown head over heels goes over once and comes down the right way up', async () => {
  for (const id of ['pinocchio', 'dog', 'cat']) {
    const turned = [];
    await attack(id, 'own', 'hit', (show, me, foe) => { if (show.mode === 'held') turned.push(Math.abs(foe.rot)); });
    assert.ok(Math.max(...turned) > 5.5 && Math.max(...turned) < 2 * Math.PI, `${id}: ${Math.max(...turned)}`);
    assert.equal(turned.at(-1), 0, id);
  }
});

test('who comes out of something goes on turning from how it was stuck there, lands on its feet, and is never tiny', async () => {
  const round = rot => Math.abs(rot - Math.round(rot / (2 * Math.PI)) * 2 * Math.PI);
  for (const id of ['recycle-bin', 'hamster', 'cat', 'axolotl']) {
    const seen = [];
    const { foe } = await attack(id, 'own', 'hit', (show, me, it) => { if (show.mode === 'held') seen.push([it.rot, it.s]); }, 860);
    // (The last turn before it stands: hardly anything is left of it.)
    const last = seen.findLast(([rot]) => rot !== 0);
    assert.ok(last && round(last[0]) < 0.6, `${id} lands turned by ${last && round(last[0]).toFixed(2)}, ${seen.length} pictures`);
    assert.ok(Math.min(...seen.map(([, s]) => s)) >= foe.s * 0.3, `${id}: ${Math.min(...seen.map(([, s]) => s))} of ${foe.s}`);
  }
});

test('a good part of the attacks is dodged, whoever dodged isn\'t hit, and most hits after a miss are the other\'s', async () => {
  const all = [];
  let after = 0, others = 0;
  for (const [a, b] of PAIRS) for (const seed of [1, 2]) {
    const list = [];
    await duel(a, b, seed, attacksOf(list));
    all.push(...list);
    for (const [i, one] of list.entries()) {
      const next = list[i + 1];
      if (!one.at.missed || !next?.at.connected) continue;
      after++; others += next.by !== one.by;
    }
  }
  const dodged = all.filter(q => q.way), hit = all.filter(q => q.at.connected);
  assert.ok(dodged.length >= all.length * 0.2, `${dodged.length} of ${all.length} dodged`);
  assert.ok(hit.length >= all.length * 0.3, `${hit.length} of ${all.length} hit`);
  assert.deepEqual(dodged.filter(q => q.at.connected).map(q => `${q.by.design.id}: ${q.way}, meant to be ${q.at.fate}`), []);
  assert.ok(after > 5 && others >= after * 0.6, `${others} of ${after} hits after a miss were the other's`);
});

test('one that shoots gets its distance back from one that is right on it, and shoots again from there', async () => {
  let caught = 0, back = 0, far = 0, shots = 0;
  for (const [a, b] of [['artemis', 'ares'], ['snowman', 'cat'], ['frog', 'fox']]) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    let since = null;                                                      // (over 72 duels about 0.68 of the shots)
    const list = [], look = attacksOf(list), from = new Map();
    await duel(a, b, seed, (D, A, B, now) => {
      look(D, A, B, now);
      for (const q of list) if (!from.has(q)) from.set(q, gap(A, B));
      if (D.over) return;
      if (since === null && gap(A, B) < 9 && Math.abs(A.y - B.y) < 24) { since = now; caught++; }
      else if (since !== null && (gap(A, B) > 24 || Math.abs(A.y - B.y) > 24)) { since = null; back++; }
      else if (since !== null && now - since > 4000) since = null;
    }, { at: [400, 560] });
    for (const q of list) if (q.by.design.id === a) { shots++; if (from.get(q) > 14) far++; }
  }
  assert.ok(caught > 8 && back >= caught * 0.6, `${back} of ${caught} times`);
  assert.ok(far >= shots * 0.6, `${far} of ${shots} shots from a distance`);
});

test('two that shoot don\'t stay where they are: now and then one is off to another place to shoot from', async () => {
  let moved = 0, far = 0;                                                  // (one hit on its way isn't there yet)
  for (const seed of [1, 2, 3, 4]) {
    const was = new Map();
    await duel('snowman', 'jack-o-lantern', seed, (D, A, B) => {
      for (const me of [A, B]) {
        const goes = D.f.get(me).doing === 'goes elsewhere';
        if (goes && !was.has(me)) was.set(me, [me.x, me.y]);
        if (!goes && was.has(me)) { const [x, y] = was.get(me); if (me.anchor) { moved++; if (Math.hypot(me.x - x, me.y - y) > 100) far++; } was.delete(me); }
      }
    }, { at: [300, 800] });
  }
  assert.ok(moved >= 4 && far >= moved * 0.7, `${moved} times, ${far} of them farther than a hop`);
});

test('two that shoot, on a window too short for the distance they shoot from, fight all the same: one goes elsewhere, or they shoot from where they are', async () => {
  const slow = [], left = { true: 0, false: 0 };
  let fights = 0;
  // (near: the floor is one leap away, now and then somebody takes a longer way there. Else it is out of reach.)
  for (const near of [true, false]) for (const [a, b] of [['snowman', 'jack-o-lantern'], ['frog', 'android'], ['mail', 'clock']]) for (const wide of [90, 120, 160]) {
    const world = await live([a, b], { surfaces: [{ id: 'short', kind: 'edge', x1: 600, x2: 600 + wide, y: 450 }], width: 1600, height: near ? 900 : 1500, size: 5, seed: `short ${a} ${wide} ${near}`, options: { gatherings: 'never' } });
    try {
      world.place(a, 'short', 640); world.place(b, 'short', 560 + wide);
      await world.play(200);
      const [A, B] = [a, b].map(world.me), t0 = world.now;
      let D = null, first = null, went = false;
      world.runtime.commands.startDuel(A, B);
      await world.until(() => {
        D ??= duelOn();
        if (duelOn() && first === null) {
          if (D.fighters.some(me => D.f.get(me).doing === 'goes elsewhere')) went = true;
          if (D.fighters.some(me => D.f.get(me).attack)) first = world.now - D.start;
        }
        return world.now - t0 > 1500 && A.idle && B.idle;
      }, 90000);
      assert.deepEqual(world.errors.map(String), []);
      if (first === null || first > 8000) slow.push(`${a} and ${b} on ${wide} pixels${near ? '' : ', nothing near'}: ${first === null ? 'no attack at all' : `the first after ${first} ms`}`);
      fights++; left[near] += went;
    } finally { await world.close(); }
  }
  assert.deepEqual(slow, []);
  assert.ok(fights === 18 && left.true >= 6 && left.false === 0, `of 9 each, one went elsewhere first in ${left.true} with the floor near, in ${left.false} without`);
});

test('two friends bow first, nobody disappears, and they stand side by side in the end; an evil one goes down and is gone for a while', async () => {
  for (const evil of [false, true]) {
    let gone = 0, bowed = 0, near = Infinity, decided = 0;
    for (const seed of [1, 2, 3]) {
      const { D, A, B } = await duel('bit', 'dino', `${seed}`, (D, A, B) => {
        if (D.endAt === Infinity && Math.abs(A.rot) > 0.15 && Math.abs(B.rot) > 0.15) bowed++;
        if (D.over && [A, B].some(me => me.alpha < 0.5)) gone++;
        if (D.over) near = Math.min(near, gap(A, B));
      }, { evil });
      if (D.result.ko && D.result.loser === A) { decided++; assert.equal(A.evil, null); }
      if (!evil) assert.ok(gap(A, B) < 12, `seed ${seed}: ${gap(A, B)} apart in the end`);
    }
    if (evil) assert.ok(bowed === 0 && gone > 0, `bowed ${bowed}, gone ${gone}`);
    else assert.ok(bowed > 20 && gone === 0, `bowed ${bowed}, gone ${gone}`);
  }
});

test('no two duels of the same two are alike, and they don\'t take turns', async () => {
  const told = [];
  let twice = 0, all = 0;
  for (const seed of [1, 2, 3, 4]) {
    const list = [];
    await duel('fox', 'android', seed, attacksOf(list));
    told.push(list.map(q => `${q.by.design.id}:${q.way ?? q.at.connected}`).join());
    for (let i = 1; i < list.length; i++) { all++; twice += list[i].by === list[i - 1].by; }
  }
  assert.equal(new Set(told).size, told.length);
  assert.ok(twice > all * 0.15 && twice < all * 0.7, `the same one again ${twice} of ${all} times`);
});

test('going backwards its legs swing backwards, and how far they have swung never falls below nothing', async () => {
  let least = Infinity, back = 0;
  for (const seed of [1, 2]) await duel('pinocchio', 'heinzel', seed, (D, A, B) => {
    for (const me of [A, B]) {
      least = Math.min(least, me.pose.stride || 0);
      if (me.view === 'side' && me.wasAt !== undefined && (me.x - me.wasAt) * me.face < -0.5) back++;
      me.wasAt = me.x;
    }
  });
  assert.ok(back > 20 && least >= 0, `backwards ${back} frames, at the least ${least}`);
});

test('struck up in the air it goes straight down, whatever way down it has otherwise', async () => {
  // (The snowman's way down is a sled, on which it would ride on for two seconds more.)
  let hitAt = null, downAt = null, sled = false;
  await duel('snowman', 'jack-o-lantern', 1, (D, A, B, now) => {
    const f = D.f.get(A);
    sled ||= hitAt !== null && [...props].some(p => p.kind === 'sled');
    if (hitAt === null && now - D.start > 2500 && f.act && A.anchor && !f.attack && !f.heldBy) {
      Object.assign(A, { anchor: null, y: A.y - 25 * A.s, moving: true });
      Object.assign(f, { hp: 0, hurt: { from: B, power: 1, final: true } });
      D.decided = now;
      f.act.cut = true;
      hitAt = now;
    }
    if (hitAt !== null) downAt ??= A.pose.sit || A.pose.variant === 'duck' ? now : null;
  });
  assert.ok(hitAt !== null && downAt !== null, 'it was struck, and went down');
  assert.equal(sled, false);
  assert.ok(downAt - hitAt < 1900, `down after ${downAt - hitAt} ms`);
});

// (Nobody gets closer to the other than beside it, so one that ran on until it was at the other's middle ran on for ever.)
test('a horn charge is over when its horn is at the other, and the duel goes on', async () => {
  const charges = [];
  for (let seed = 0; seed < 10; seed++) {
    const list = [];
    await duel('unicorn', 'clawd', `horn ${seed}`, attacksOf(list));
    for (const { by, from, to } of list.filter(({ at, by }) => by.design.id === 'unicorn' && at.id === 'horncharge')) charges.push(to - from);
  }
  assert.ok(charges.length > 5 && Math.max(...charges) < 4500, `each so many ms: ${charges}`);
});

test('an attack that never ends is broken off, and the duel goes on without it', async () => {
  const { MOVES } = await import('../engine/abilities/unicornhorn.js'), { tick } = await import('../engine/core.js');
  const real = MOVES.map(({ move }) => move.attack);
  let stuck = 0;
  for (const { move } of MOVES) move.attack = async g => { stuck++; for (;;) await tick(g); };
  try {
    const list = [], { D, A, ms } = await duel('unicorn', 'clawd', 'stuck', attacksOf(list));
    const its = list.filter(({ by, to, from }) => by === A && to - from > 4000);
    assert.ok(stuck > 0 && its.length > 0, `${stuck} got stuck`);
    assert.ok(its.every(({ from, to }) => to - from < 9000), `${its.map(({ from, to }) => to - from)}`);
    assert.ok(D.result && !D.result.off && ms < 60000, `${ms} ms`);
  } finally { MOVES.forEach(({ move }, i) => { move.attack = real[i]; }); }
});

test('an attack from afar that has missed twice still runs out, but doesn\'t go on for long', async () => {
  await loadAbilities(designs);
  assert.equal(attackStyle(designs.snowman), 'snowvolley');
  const { wait } = await import('../engine/core.js'), { moves } = ability('snowvolley'), real = moves.map(m => m.move);
  // So many shots, whether anybody is there or not: the first when it is due, each of the others a while after it (together they'd count as one
  // miss). over: those that came to their end.
  for (const [many, runsOut] of [[4, true], [40, false]]) {
    const over = new Set(), missed = [];
    for (const m of moves) m.move = { ...m.move, attack: async (g, mite) => {
      for (let i = 0; i < many; i++) { await wait(i ? 500 : TIMES[`snowvolley.${m.id}`][0], g); mite.hit = 1; await wait(16, g); mite.hit = 0; }
      over.add(mite);
    } };
    try {
      for (let seed = 0; seed < (runsOut ? 24 : 8); seed++) {                   // (about half of them come to their end)
        const list = [];
        await duel('snowman', 'duck', `runs out ${many} ${seed}`, attacksOf(list));
        missed.push(...list.filter(({ at, by }) => by.design.id === 'snowman' && at.misses > 1 && moves.some(m => m.id === at.id)));
      }
    } finally { moves.forEach((m, i) => { m.move = real[i]; }); }
    assert.ok(missed.length > 3, `${many} shots: ${missed.length} missed twice`);
    for (const { from, to } of missed) assert.ok(to - from < 3500, `${many} shots: it went on for ${Math.round(to - from)} ms`);
    // (One may be hit itself before its last shot.)
    assert.equal(missed.some(({ at }) => over.has(at)), runsOut, `${many} shots, ${missed.length} missed twice: ${missed.filter(({ at }) => over.has(at)).length} came to their end`);
  }
});
