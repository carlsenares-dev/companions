// The giant that fights, in whole duels (engine/fights.js asks engine/abilities/playergiantfight.js): it only comes where there is room for
// it, and of two skins both giants are up and the one it was drawn for wins. And only the duel itself brings down whoever was up there.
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

test('a skin has its giant in a duel where there is room for one, and none where there is not', async () => {
  const roomy = await some(gardener.id, 'bit', 24), low = await some(gardener.id, 'bit', 24, { height: 270 });
  assert.ok(roomy.some(d => d.by), `${roomy.filter(d => d.by).length} of ${roomy.length}`);
  assert.ok(roomy.every(d => !d.by || (d.giants === 1 && d.winner === d.by)));
  assert.deepEqual(low.filter(d => d.by || d.giants), []);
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

// The one number drawn for it as the duel begins, between their chances and below both.
test('a skin gets a last stand less often than the others', async () => {
  for (const [roll, stands] of [[0.2, [false, true]], [0.01, [true, true]], [0.5, [false, false]]]) {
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
    } finally { Math.random = random; await world.close(); }
  }
});

// A duel in which one of them lets its giant loose right away: it's down to its last hit and has the heart for it.
async function unleashed(a, b, seed, then) {
  const world = await live([a, b], { surfaces: [], size: 4, width: 1600, height: 900, seed: `unleashed:${seed}`, options: { gatherings: 'never' } });
  try {
    world.place(a, 'floor', 600); world.place(b, 'floor', 900);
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
  for (const other of ['bit', keeper.id]) for (const picked of ['me', 'foe']) for (const later of [100, 500]) await unleashed(gardener.id, other, `${other}${picked}${later}`, async ({ world, me, foe, giants }) => {
    // One: with the other one in its fist. Two: with both up on their giants.
    await world.until(() => (other === 'bit' ? giants()[0]?.grip : giants().filter(p => p.phase === 'stands').length === 2), 9000);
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

test('struck by the last blow of two giants, one flies into its own cushions, and only there it is down', async () => {
  for (const friendly of [true, false]) await unleashed(gardener.id, keeper.id, `down${friendly}`, async ({ world, D, me, foe }) => {
    D.friendly = friendly;
    const f = D.f.get(foe);
    await world.until(() => f.struck, 9000);
    const from = { x: foe.x, y: foe.y };
    let frames = 0, highest = from.y, fastest = 0, was = from.y, fell = false;
    await world.until(() => { frames++; highest = Math.min(highest, foe.y); fastest = Math.max(fastest, Math.abs(foe.y - was)); was = foe.y; fell ||= !!foe.fall; return foe.anchor; }, 5000);
    const what = friendly ? 'friends' : 'not friends';
    assert.ok(frames > 50 && frames < 75, `${what}: ${frames} frames in the air`);
    assert.ok(highest < from.y - 60 && fastest < 70 && !fell, `${what}: up from ${Math.round(from.y)} to ${Math.round(highest)}, ${Math.round(fastest)} at once at most, ${fell}`);
    assert.equal(Math.round(foe.y), 880, `${what}: on the floor`);
    let gone = false;
    await world.until(() => { gone ||= foe.alpha < 0.5; return !duelOn(); }, 30000);
    assert.deepEqual([D.result.winner, gone], [me, !friendly], what);
    await world.play(9000);
    for (const one of [me, foe]) assert.deepEqual([one.alpha, !!one.tint, !!one.anchor || one.moving], [1, false, true], `${what}: ${one.design.id}`);
  });
});
