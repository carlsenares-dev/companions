// The player skins' cushion fort (engine/abilities/playerfort.js): node --test tools/playerfort.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';

import { S, scene, pass, time, later, interrupt, kinds } from './lib/playerstage.mjs';

const { startRun, Cancelled } = await import('../engine/core.js'), { props } = await import('../engine/stage.js');
const { default: fort, fortSpot } = await import('../engine/abilities/playerfort.js');

const at = me => { const spot = fortSpot(me); return spot && spot.x / S; };

test('it builds where it is when there is room, and goes in from an edge', () => {
  assert.equal(at(scene()[0]), 100);
  assert.equal(at(scene({ x1: 20, x: 29 })[0]), 35.5);
  assert.equal(at(scene({ x2: 230, x: 195 })[0]), 184.5);   // (the window goes on past the screen)
});

test('no fort where it does not fit', () => {
  assert.equal(at(scene({ x1: 80, x2: 110, x: 95 })[0]), null, 'a narrow window');
  assert.equal(at(scene({ room: 20 * S })[0]), null, 'something low above it');
  assert.equal(at(scene({ y: 24 })[0]), null, 'at the top of the screen');
  assert.equal(at(scene({ kind: 'text' })[0]), null, 'on a line of text');
  assert.equal(at(scene({ sit: false })[0]), null, 'where it may only stand');
});

test('never on top of anyone', () => {
  for (const other of [80, 92, 104, 119]) {
    const x = at(scene({ others: [other] })[0]);
    assert.ok(Math.abs(x - other) >= 15.5 + 4, `someone at ${other}: it builds at ${x}`);
  }
  assert.equal(at(scene({ x1: 75, x2: 125, others: [112] })[0]), null, 'no room left beside them');
});

// A nap up to `cut` ms after it began, then something else.
async function cutShort(me, cut) {
  const g = startRun(me), run = (async () => { await fort.sleep.fallAsleep(g); me.sleeping = true; me.pose.eyes = 'sleep'; for (;;) { await new Promise(r => later(r, 1)); if (g.n !== me.gen) return; fort.sleep.sleeping(me, time()); } })();
  run.catch(e => { if (!(e instanceof Cancelled)) throw e; });
  await pass(cut);
  await interrupt(me);
}
test('cut short at any moment, all of it comes down and is gone', async () => {
  for (const wide of [true, false]) for (let cut = 300; cut < 13000; cut += 1300) {
    const [me] = scene(wide ? {} : { x1: 88, x2: 112 });
    await cutShort(me, cut);
    assert.ok(!kinds().includes('cushionfort'), `${cut} ms: the fort still stands`);
    await pass(3500);
    assert.deepEqual(kinds(), [], `${cut} ms: left behind`);
  }
});

test('other blocks chosen while it sleeps: the fort stays as it is, also when it comes down', async () => {
  const [me] = scene(), { env } = await import('../engine/core.js'), { ctx } = env, colors = new Set();
  me.block = 'linen';
  const g = startRun(me);
  fort.sleep.fallAsleep(g).catch(e => { if (!(e instanceof Cancelled)) throw e; });
  await pass(14000);
  env.ctx = new Proxy({ globalAlpha: 1 }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { if (k === 'fillStyle') colors.add(v); t[k] = v; return true; } });
  try {
    me.block = 'sleepy';
    await pass(500);
    assert.ok(kinds().includes('cushionfort') && colors.has('#EFE9DD'));
    await interrupt(me);
    await pass(3500);
  } finally { env.ctx = ctx; }
  assert.ok(!colors.has('#FFDC7E'));
});

test('its feet and hands have the colors at the ends of its legs and arms, with what a person painted there', async () => {
  const { lookFor } = await import('../engine/skins.js'), { env } = await import('../engine/core.js'), { ctx } = env;
  const LEGS = [['BBBB', 'AAAA', 'EFEE'], ['BBBB', 'AAAA', 'GHGG']], ARMS = { art: ['BB', 'BB', 'BB', 'CC', 'IC'], artR: ['BB', 'BB', 'BB', 'CC', 'JC'] }, own = Object.fromEntries([...'EFGHIJ'].map((ch, i) => [ch, `#0000${i + 1}0`]));
  // The colors of the fort itself, from the first cushion to its sleep (a small one: there it hugs a cushion).
  const seen = async (legs, ink) => {
    const [me] = scene({ x1: 88, x2: 112 }), { body } = me.design, colors = new Set(), recorder = new Proxy({ globalAlpha: 1 }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { if (k === 'fillStyle') colors.add(v); t[k] = v; return true; } });
    me.design = { ...me.design, body: { ...body, palette: { ...body.palette, ...own }, arms: { ...body.arms, ...ARMS }, legs: { ...body.legs, art: legs } }, skins: { 'my-000000000001': { label: 'Mine', ...(ink && { ink }) } } };
    me.look = lookFor(me.design, 'my-000000000001');
    fort.sleep.fallAsleep(startRun(me)).catch(e => { if (!(e instanceof Cancelled)) throw e; });
    await pass(14000, () => { env.ctx = recorder; for (const p of props) if (p.kind === 'cushionfort') p.drawFront(time()); env.ctx = ctx; });
    await interrupt(me);
    return Object.keys(own).filter(ch => colors.has(own[ch])).join('') + (colors.has('#FF00FF') ? ' and no color' : '') + (colors.has('#ff5fa2') ? ' and paint' : '');
  };
  assert.equal(await seen(LEGS), 'FHIJ', 'a drawing for each leg');
  assert.equal(await seen(LEGS[0]), 'FIJ', 'one for both');
  const ink = { colors: { a: '#ff5fa2' }, plain: {}, drawings: { 'leg.1': ['....', '....', 'aaaa'], arm: ['..', '..', '..', '..', 'aa'] } };
  assert.equal(await seen(LEGS, ink), 'FJ and paint');
});

test('a fort that fell down is not in anyone\'s way', async () => {
  const [me, other] = scene({ x1: 60, x2: 140, x: 80, others: [106] }), before = at(other);
  assert.ok(before, 'there is room beside them');
  await cutShort(me, 6000);
  await pass(3500);
  assert.equal(at(me), 80, 'it stands where it stood');
  assert.equal(at(other), before);
});

test('a long sleep gets calmer, not restless', async () => {
  const [me] = scene(), runs = [];
  const g = startRun(me);
  let asleep = false, dream = null;
  fort.sleep.fallAsleep(g).then(() => { asleep = true; me.sleeping = true; });
  await pass(14000);
  assert.ok(asleep, 'asleep after 14 s');
  const house = [...props].find(p => p.kind === 'cushionfort'), t0 = time();
  await pass(600000, () => { fort.sleep.sleeping(me, time()); if (house.dream && house.dream !== dream) { runs.push(time() - t0); dream = house.dream; } }, 80);
  const early = runs.filter(t => t < 60000).length, late = runs.filter(t => t > 420000).length;
  assert.ok(early >= 3 && early <= 8, `${early} dreams in the first minute`);
  assert.ok(late >= 2 && late <= 6, `${late} in the last three of ten`);
});
