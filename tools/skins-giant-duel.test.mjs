// The two giants that fight, in whole duels (engine/fights.js asks engine/abilities/playergiantfight.js): only between two skins, only where
// there is room for both, and the one it was drawn for wins. And only the duel itself brings down whoever was up there.
//   node --test tools/skins-giant-duel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { barred } = await import('../engine/abilities/playergiantfight.js');
const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const [gardener, keeper] = ['gardener', 'keeper'].map(testDesign);
for (const design of [gardener, keeper]) designs[design.id] = design;
await loadAbilities(designs);
(await import('../engine/abilities/playerfight.js')).DRAWN.beds = false;     // (their duel with two beds has none: skins-bedfight.test.mjs)
// (With nothing else along: a charm would keep the one that is struck on its feet, tools/skins-extras.test.mjs.)
(await import('../engine/abilities/playerextras.js')).DRAWN.id = null;

// One duel to its end: whose big attack there was, how many giants were up at once, who won, how everybody stands afterwards.
async function duel(a, b, seed, screen) {
  const world = await live([a, b], { surfaces: [], size: 4, width: 1600, height: 900, seed: `giants:${a}:${b}:${seed}`, options: { gatherings: 'never' }, ...screen });
  try {
    world.place(a, 'floor', 500); world.place(b, 'floor', 1000);
    await world.play(200);
    const had = props.size, pair = [a, b].map(world.me), saw = { by: null, giants: 0, winner: null };
    world.runtime.commands.startDuel(...pair);
    let D = null;
    await world.until(() => {
      D ??= duelOn();
      saw.giants = Math.max(saw.giants, [...props].filter(p => p.kind === 'giant' && p.phase === 'stands').length);
      return D && !duelOn();
    }, 120000);
    await world.play(3000);
    Object.assign(saw, { by: D.ultra?.by.design.id ?? null, winner: D.result?.winner?.design.id ?? null });
    assert.deepEqual([world.errors.map(String), [...props].filter(p => p.kind === 'giant').length, props.size <= had + 2], [[], 0, true], `${a}, ${b}, ${seed}`);
    for (const me of pair) assert.deepEqual([me.alpha, !!me.tint, !!me.anchor || me.moving], [1, false, true], `${me.design.id} after ${seed}`);
    return saw;
  } finally { await world.close(); }
}
const some = async (a, b, n, screen) => { const all = []; for (let k = 0; k < n; k++) all.push(await duel(...(k % 2 ? [b, a] : [a, b]), k, screen)); return all; };

test('two skins have their giants in a duel where there is room for both, and none where there is not; against anybody else a skin has none', async () => {
  const roomy = await some(gardener.id, keeper.id, 40), low = await some(gardener.id, keeper.id, 24, { height: 270 }), other = await some(gardener.id, 'bit', 24);
  assert.ok(roomy.some(d => d.by), `${roomy.filter(d => d.by).length} of ${roomy.length}`);
  assert.ok(roomy.every(d => !d.by || (d.giants === 2 && d.winner === d.by)));
  assert.deepEqual([...low, ...other].filter(d => d.by || d.giants), []);
  // (They go on to an end like any other, now and then a draw, and each of the two wins some.)
  assert.deepEqual([...new Set(other.map(d => d.winner).filter(Boolean))].sort(), ['bit', gardener.id].sort());
});

test('two skins: both giants are up, and the one it was drawn for wins', async () => {
  // (Until each of them has had it once.)
  const won = new Set();
  for (let k = 0; k < 90 && won.size < 2; k++) {
    const { by, giants, winner } = await duel(...(k % 2 ? [keeper.id, gardener.id] : [gardener.id, keeper.id]), k);
    if (!by) continue;
    assert.deepEqual([giants, winner], [2, by], `${k}`);
    won.add(by);
  }
  assert.deepEqual([...won].sort(), [gardener.id, keeper.id].sort());
});

test('shown by itself on somebody who is no skin, it is cushions out of its pockets and no giant', async () => {
  const world = await live([gardener.id, 'bit'], { surfaces: [], size: 4, width: 1600, height: 900, seed: 'pockets', options: { gatherings: 'never' } });
  try {
    world.place(gardener.id, 'floor', 500); world.place('bit', 'floor', 1000);
    await world.play(200);
    let answer = null, D = null, giants = 0;
    world.runtime.showMe.play(gardener.id, 'fight.ultra', { with: 'bit' }).then(a => { answer = a; });
    await world.until(() => { D ??= duelOn(); giants = Math.max(giants, [...props].filter(p => p.kind === 'giant' && p.phase === 'stands').length); return answer; }, 60000);
    assert.deepEqual([answer.played, D.ultra?.by.design.id, D.result.winner.design.id, giants], [true, gardener.id, gardener.id, 0]);
    await world.play(3000);
    assert.deepEqual([world.errors.map(String), [...props].filter(p => p.kind === 'giant').length], [[], 0]);
  } finally { await world.close(); }
});

// The one number drawn for it as the duel begins, below the chance everybody has and above it, and the blows each of them can take.
test('a skin is as tough as anybody else, and gets a last stand as often', async () => {
  for (const [roll, stands] of [[0.01, [true, true]], [0.3, [true, true]], [0.4, [false, false]]]) {
    const world = await live([gardener.id, 'bit'], { surfaces: [], size: 4, width: 1600, height: 900, options: { gatherings: 'never' } }), { random } = Math;
    try {
      world.place(gardener.id, 'floor', 500); world.place('bit', 'floor', 1000);
      await world.play(200);
      const pair = [gardener.id, 'bit'].map(world.me);
      Math.random = () => roll;
      world.runtime.commands.startDuel(...pair);
      let D = null;
      await world.until(() => (D ??= duelOn()), 5000);
      assert.deepEqual(pair.map(me => D.f.get(me).stands), stands, `${roll}`);
      assert.equal(...pair.map(me => D.f.get(me).max), `${roll}`);
    } finally { Math.random = random; await world.close(); }
  }
});

// A duel in which one of them lets its giant loose right away: it's down to its last hit and has the heart for it.
async function unleashed(a, b, seed, then, on = 'floor') {
  const world = await live([a, b], { surfaces: on === 'floor' ? [] : [{ id: on, kind: 'edge', x1: 100, x2: 1500, y: 700 }], size: 4, width: 1600, height: 900, seed: `unleashed:${seed}`, options: { gatherings: 'never' } });
  try {
    world.place(a, on, 600); world.place(b, on, 900);
    await world.play(200);
    const pair = [a, b].map(world.me);
    let D = null;
    world.runtime.commands.startDuel(...pair);
    await world.until(() => (D = duelOn()), 5000);
    const me = pair.find(o => D.f.get(o).ultra && !barred(D, { me: o })), foe = pair.find(o => o !== me);
    Object.assign(D.f.get(me), { stands: true, hp: 1 });
    D.f.get(foe).hp = 3;
    await world.until(() => [...props].some(p => p.kind === 'giant'), 30000);
    await then({ world, D, me, foe, giants: () => [...props].filter(p => p.kind === 'giant') });
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
}

test('called off with one of them up there, it falls from there once, and nobody else moves it', async () => {
  for (const other of [keeper.id]) for (const picked of ['me', 'foe']) for (const later of [100, 500, 1500, 2600]) await unleashed(gardener.id, other, `${other}${picked}${later}`, async ({ world, me, foe, giants }) => {
    // With both up on their giants.
    await world.until(() => giants().filter(p => p.phase === 'stands').length === 2, 9000);
    await world.play(later);
    const [held, left] = picked === 'me' ? [me, foe] : [foe, me], what = `${other}, ${picked} picked up after ${later} ms`;
    // (Counted as they begin: two can begin in the same frame.)
    let falls = 0, { fall } = left;
    Object.defineProperty(left, 'fall', { get: () => fall, set: to => { if (to) falls++; fall = to; } });
    const letGo = world.pickUp(held.design.id);
    await world.until(() => left.anchor && !left.moving, 15000);
    await world.play(1500);
    assert.equal(falls, 1, `${what}: ${falls} falls`);
    letGo();
    await world.play(6000);
    for (const one of [me, foe]) assert.ok(one.anchor && !one.jump && !one.rot, `${what}: ${one.design.id} stands`);
  });
});

test('struck by the last blow of two giants, one comes down on top of its own, is thrown off it into the cushions, and only there it is down', async () => {
  for (const friendly of [true, false]) await unleashed(gardener.id, keeper.id, `down${friendly}`, async ({ world, D, me, foe }) => {
    D.friendly = friendly;
    const f = D.f.get(foe);
    await world.until(() => f.struck, 9000);
    // (feet: where they are on screen. lowest: how far down it has got.)
    const feet = () => foe.y - foe.jump, from = feet();
    let frames = 0, lowest = from, up = 0, fastest = 0, was = from, fell = false, rode = 0;
    await world.until(() => {
      const y = feet();
      frames++; lowest = Math.max(lowest, y); up = Math.max(up, lowest - y); fastest = Math.max(fastest, Math.abs(y - was)); was = y; fell ||= !!foe.fall;
      if (up < 30) rode = lowest - from;                     // (its giant is struck, and up there that is up and down a little)
      return foe.anchor;
    }, 5000);
    const what = friendly ? 'friends' : 'not friends';
    assert.ok(frames > 50 && frames < 75, `${what}: ${frames} frames in the air`);
    assert.ok(rode > 60 && up > 40 && fastest < 70 && !fell, `${what}: ${Math.round(rode)} down on its head, ${Math.round(up)} up from there, ${Math.round(fastest)} at once at most, ${fell}`);
    assert.equal(Math.round(foe.y), 880, `${what}: on the floor`);
    let gone = false;
    await world.until(() => { gone ||= foe.alpha < 0.5; return !duelOn(); }, 30000);
    assert.deepEqual([D.result.winner, gone], [me, !friendly], what);
    await world.play(9000);
    for (const one of [me, foe]) assert.deepEqual([one.alpha, !!one.tint, !!one.anchor || one.moving], [1, false, true], `${what}: ${one.design.id}`);
  });
});

test('the window under both giants closes: before the last blow the duel is off and nobody is struck, after it that one has won', async () => {
  for (const when of [600, 2600, 'struck', 'in the heap']) await unleashed(gardener.id, keeper.id, `closes ${when}`, async ({ world, D, me, foe, giants }) => {
    const f = D.f.get(foe), before = [D.hits, D.f.get(me).hp, f.hp], heap = () => giants().some(p => p.phase === 'heap');
    await world.until(() => giants().filter(p => p.phase === 'stands').length === 2, 9000);
    if (when === 'struck') await world.until(() => f.struck, 9000);
    else if (when === 'in the heap') await world.until(() => heap() && foe.anchor, 9000);
    else await world.play(when);
    world.screen.surfaces = [];
    await world.play(260);
    assert.ok(!heap(), `${when}: no heap in the air`);
    await world.until(() => !duelOn() && D.result, 30000);
    if (typeof when === 'number') assert.deepEqual([Object.keys(D.result), f.struck, [D.hits, D.f.get(me).hp, f.hp]], [['off'], false, before], `${when}`);
    else assert.ok(f.struck && (D.result.off || D.result.winner === me), `${when}`);
    await world.play(9000);
    assert.deepEqual([giants().length, ...[me, foe].map(one => one.alpha === 1 && !one.tint && (!!one.anchor || one.moving))], [0, true, true], `${when}`);
  }, 'shelf');
});
