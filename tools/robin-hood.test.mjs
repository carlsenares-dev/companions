// Robin Hood takes from whoever has the most and gives to whoever has the least; his bush stands still while somebody looks; and
// wherever a move of his is cut short, he is out of the bush, his bow is on his back, and nothing of it stays behind.
//   node --test tools/robin-hood.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, ability, loadAbilities, hooks, props, FLOOR } from './lib/pretend-stage.mjs';
import { heightOf } from '../engine/companion.js';

const { pointerInput, resetPointer, clearOf } = await import('../engine/pointer.js');
const { play: playPointer } = await import('../engine/pointer-play.js');
const { ledBy } = await import('../engine/core.js');
const { spotBeside, halfWidth } = await import('../engine/pointer-moves.js');
const { sleep } = await import('../engine/acts.js');
const { travelTo } = await import('../engine/travel.js');
const { spawnPest } = await import('../engine/pestkinds.js');
const { share, wealth } = await import('../engine/abilities/robinshare.js');
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const robin = read('robin-hood'), leprechaun = read('leprechaun'), duck = read('duck');
await loadAbilities([robin, leprechaun, duck]);

const WINDOWS = [{ id: 'win', x1: 140, x2: 230, rise: 70 }, { id: 'low', x1: 250, x2: 276, rise: 20 }];
const place = (at = 'floor', x = 60, windows = WINDOWS) => {
  const stage = makeStage({ s: 3, w: 320, h: 140, seed: 'robin', windows }), me = stage.add(robin, at, x);
  resetPointer();
  return { stage, me, points: (dx, dy) => pointerInput({ type: 'move', x: me.x + dx, y: me.y + dy }, stage.now()) };
};
const kinds = () => [...props].map(p => p.kind).sort();
// As he stands when he does nothing.
const calm = me => [me.alpha, me.jump, me.bob, me.rot, me.moving, me.pose.legs, me.pose.sit, me.pose.variant, me.pose.grip, me.pose.armL, me.pose.armR];
const CALM = [1, 0, 0, 0, false, 'stand', false, null, null, 'side', 'side'];
const pest = (g, stage) => spawnPest(g, { ledge: FLOOR, dx: 100 * stage.s, rest: 'stand' }, 'bug');

const MOVES = {
  robinbush: ['floor', 60, g => ability('robinbush').idle(g)],
  robingold: ['floor', 60, g => ability('robingold').idle(g)],
  'robingold, without room': ['low', 262, g => ability('robingold').idle(g)],
  'robinshare, alone': ['floor', 60, g => ability('robinshare').idle(g)],
  'robinrope, up a steep one': ['floor', 110, (g, stage) => travelTo({ ledge: stage.ledge('win'), dx: 40 * stage.s, rest: 'stand' }, g, 'robinrope')],
  'robinrope, up a gentle one': ['floor', 170, (g, stage) => travelTo({ ledge: stage.ledge('low'), dx: 13 * stage.s, rest: 'stand' }, g, 'robinrope')],
  'robinrope, down': ['win', 160, (g, stage) => travelTo({ ledge: FLOOR, dx: 60 * stage.s, rest: 'stand' }, g, 'robinrope')],
  ...Object.fromEntries(ability('robinshots').showcase.map(([label, attack]) => [label, ['floor', 40, (g, stage) => attack(g, pest(g, stage))]])),
};
for (const [name, [at, x, run]] of Object.entries(MOVES)) test(`${name}: cut short anywhere, nothing of it is left`, async () => {
  for (let ms = 130; ms < 9000; ms += 610) {
    const { stage, me } = place(at, x), what = `cut short after ${ms} ms`;
    try {
      let over = false;
      stage.run(me, async g => { await run(g, stage); over = true; });
      await stage.play(ms);
      stage.run(me, async () => {});
      await stage.play(100);
      assert.deepEqual(kinds().filter(k => !['bug', 'mite', 'pest'].includes(k)), [], what);
      assert.deepEqual(calm(me), CALM, what);
      assert.deepEqual(stage.errors, [], what);
      if (over) break;
    } finally { stage.done(); }
  }
});

test('who has how much: gold, a hat, sheer size', () => {
  const { stage } = place();
  try {
    const lep = stage.add(leprechaun, 'floor', 100), poor = stage.add(duck, 'floor', 130), bare = wealth(poor);
    assert.ok(wealth(lep) > bare);
    poor.outfit = { ...poor.outfit, head: 'crown' }; assert.ok(wealth(poor) > bare);
    poor.outfit = { ...poor.outfit, head: 'none' }; poor.chosen = { ...poor.chosen, skin: 'gold' }; assert.ok(wealth(poor) > bare);
  } finally { stage.done(); }
});

test('he asks the richest one beside him and the poorest one of all, also up on a window', async () => {
  const { stage, me } = place(), real = hooks.playWith;
  let asked = null;
  hooks.playWith = (who, friends) => { asked = friends.map(o => o.design.id); return true; };
  try {
    stage.add(leprechaun, 'floor', 100); stage.add(duck, 'win', 180);
    stage.run(me, async g => { me.idle = false; await ability('robinshare').idle(g); });
    await stage.play(200);
    assert.deepEqual(asked, ['leprechaun', 'duck']);
  } finally { hooks.playWith = real; stage.done(); }
});

// The purse is with the poor one for a while, and with the rich one again in the end. Cut short, nobody keeps anything.
test('from the rich to the poor, and back again', async () => {
  const start = () => { const { stage, me } = place('floor', 90), rich = stage.add(leprechaun, 'floor', 40), poor = stage.add(duck, 'floor', 126); assert.ok(hooks.playWith(me, [rich, poor], ledBy(share))); return { stage, me, rich, poor }; };
  const { stage, me, rich, poor } = start(), purse = () => [...props].find(p => p.kind === 'purse')?.at(), near = (o, q) => !!q && Math.abs(q.x - o.x) < 14 * stage.s;
  let first = null, second = null, third = null;
  try {
    await stage.play(40000, () => {
      const q = purse(), now = stage.now();
      if (!first && near(rich, q)) first = now;
      else if (first && !second && near(poor, q)) second = now;
      else if (second && !third && near(rich, q)) third = now;
      return !me.busy;
    });
    assert.ok(first && second && third, `${first}, ${second}, ${third}`);
    assert.deepEqual([kinds(), calm(me), stage.errors], [[], CALM, []]);
  } finally { stage.done(); }
  for (let ms = 300; ms < 21000; ms += 1900) for (const who of ['me', 'rich', 'poor']) {
    const all = start(), what = `${who} leaves after ${ms} ms`;
    try {
      await all.stage.play(ms);
      all.stage.run(all[who], async () => {});
      await all.stage.play(120);
      if (who !== 'poor') { assert.deepEqual(kinds(), [], what); assert.deepEqual(calm(all.me), CALM, what); }
      for (const o of [all.rich, all.poor]) if (who !== 'poor' || o === all.poor) assert.equal(o.jump, 0, what);
      assert.deepEqual(all.stage.errors, [], what);
    } finally { all.stage.done(); }
  }
});

test('he lets a friend go while promising the purse or drawing his bow', async () => {
  for (const when of ['poor during the promise', 'poor after the promise', 'rich during the promise']) {
    const { stage, me } = place('floor', 90);
    const rich = stage.add(leprechaun, 'floor', 40), poor = stage.add(duck, 'win', 180);
    const speaks = () => [...props].some(p => p.kind === 'speech' && p.owner === me);
    try {
      assert.ok(hooks.playWith(me, [rich, poor], ledBy(share)));
      assert.ok(await stage.play(15000, speaks), 'For the poor!');
      if (when === 'poor after the promise') assert.ok(await stage.play(1500, () => !speaks()));
      const friend = when.startsWith('rich') ? rich : poor;
      stage.pickUp(friend);
      friend.pose.eyes = 'up';
      assert.ok(await stage.play(15000, () => !me.busy), when);
      assert.deepEqual([friend.pose.eyes, kinds(), calm(me), stage.errors], ['up', [], CALM, []], when);
    } finally { stage.done(); }
  }
});

test('a bush does not move while the pointer does', async () => {
  const { stage, me, points } = place();
  try {
    stage.run(me, g => ability('robinbush').idle(g));
    const from = me.x;
    assert.ok(await stage.play(6000, () => Math.abs(me.x - from) > 12), 'nobody looks: it creeps along');
    points(90, -60);
    await stage.play(60);
    const here = me.x;
    await stage.play(1500, () => { points(90 + stage.now() % 7, -60); assert.equal(me.x, here); return false; });
    assert.equal(me.pose.variant, 'hush', 'only a bush, no eyes in it');
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

test('the rustle is in the English strings', () => {
  const english = JSON.parse(readFileSync(new URL('../i18n/source/en.json', import.meta.url), 'utf8'));
  assert.equal(english['say.Rustle, rustle.'], 'Rustle, rustle.');
});

test('the sleeping bush shuts its eyes when the person types', async () => {
  const { stage, me, points } = place();
  try {
    stage.run(me, g => sleep(g, () => false, { bed: false }));
    assert.ok(await stage.play(6000, () => me.sleeping));
    points(60, -30);
    await stage.play(1);
    assert.deepEqual([me.pose.variant, me.pose.eyes], ['bush', 'right']);
    pointerInput({ type: 'key' }, stage.now());
    await stage.play(1);
    assert.equal(me.pose.eyes, 'sleep');
    assert.ok(me.sleeping);
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

test('he asks the pointer for a coin, and leaves it alone at once when the person works', async () => {
  for (const works of [false, true]) {
    const { stage, me, points } = place();
    try {
      const x = me.x + 100;
      points(100, works ? -30 : -40);
      await stage.play(1200);
      let over = false;
      stage.run(me, async g => { await playPointer(g); over = true; });
      const coin = await stage.play(15000, () => {
        assert.ok(x - me.x >= halfWidth(me) + clearOf(me), 'the bush stays beside the pointer');
        return works ? me.pose.variant === 'bush' : kinds().includes('coin');
      });
      assert.ok(coin, works ? 'he comes as a bush' : 'the pointer has a coin');
      if (works) {
        pointerInput({ type: 'key' }, stage.now());
        await stage.play(60);
        assert.deepEqual([over, calm(me), kinds()], [true, CALM, []]);
      } else {
        await stage.play(6000, () => over);
        assert.deepEqual([over, calm(me), kinds()], [true, CALM, []]);
        assert.ok(me.x > 60 * stage.s, 'beside it, not where he was');
      }
      assert.deepEqual(stage.errors, []);
    } finally { stage.done(); }
  }
});

test('he comes to a pointer high above him, to one on another surface, and to one between two pixels', async () => {
  const comes = async (what, from, at, on, shown = false) => {
    const { stage, me } = place(...from);
    try {
      pointerInput({ type: 'move', ...at(me) });
      await stage.play(1200);
      stage.run(me, g => playPointer(g, { shown }));
      assert.ok(await stage.play(20000, () => kinds().includes('coin')), `${what}: he begs`);
      assert.equal(me.anchor.ledge.id, on, what);
      assert.ok(await stage.play(9000, () => !me.busy), what);
      assert.deepEqual([calm(me), kinds(), stage.errors], [CALM, [], []], what);
    } finally { stage.done(); }
  };
  const high = me => 2 * (heightOf(me) + clearOf(me));
  await comes('straight above him', ['floor', 60], me => ({ x: me.x, y: me.y - high(me) }), 'floor');
  await comes('above him, to the side', ['floor', 60], me => ({ x: me.x + 45, y: me.y - high(me) }), 'floor');
  const two = [{ id: 'one', x1: 60, x2: 130, rise: 20 }, { id: 'next', x1: 130, x2: 250, rise: 16 }];
  await comes('over the next window', ['one', 95, two], me => ({ x: 200 * me.s, y: me.y - 18 }), 'next');
  await comes('far away on the floor, he on a window, when asked', ['low', 262], me => ({ x: 110 * me.s, y: me.y + 20 * me.s - 30 }), 'floor', true);
  for (let k = 1; k < 30; k++) await comes(`between two pixels, ${k}`, ['floor', 60], me => ({ x: me.x + 90 + k * 0.37, y: me.y - 10 - k / 7 }), 'floor');
});

test('the bush stays put when only the far side of the pointer is free', async () => {
  const { stage, me } = place(), home = me.x, gap = halfWidth(me) + clearOf(me);
  const at = { x: home + 120, y: me.y - 3 };
  try {
    stage.add(duck, 'floor', (at.x - gap) / stage.s);
    stage.add(duck, 'floor', (at.x - gap - 2 * halfWidth(me)) / stage.s);
    assert.ok(spotBeside(me, at).dx > at.x, 'the free spot is across the pointer');
    pointerInput({ type: 'move', ...at });
    stage.run(me, g => playPointer(g));
    assert.ok(await stage.play(10000, () => {
      assert.equal(me.x, home);
      return !me.busy;
    }));
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

test('the bush stops when a slowly moving pointer comes into its path', async () => {
  const { stage, me } = place(), home = me.x, gap = halfWidth(me) + clearOf(me);
  let x = home + 110;
  const point = () => pointerInput({ type: 'move', x, y: me.y - 3 });
  try {
    point();
    stage.run(me, g => playPointer(g));
    assert.ok(await stage.play(4000, () => me.x > home + 6), 'the bush starts walking');
    assert.ok(await stage.play(8000, () => {
      assert.ok(x - me.x >= gap, 'the bush leaves room beside the pointer');
      if (x - me.x > gap + 4) { x -= 2; point(); }
      return !me.busy;
    }));
    assert.deepEqual([calm(me), kinds(), stage.errors], [CALM, [], []]);
  } finally { stage.done(); }
});
