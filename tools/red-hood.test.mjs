// The wolf is only there while a move of Red Riding Hood's needs him: wherever it ends or is cut short, he is gone, with all he had on, and
// so is the cake. A pest he has swallowed comes out again. Where there's no room for him, she does without.
//   node --test tools/red-hood.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, ability, loadAbilities, hooks, props, FLOOR } from './lib/pretend-stage.mjs';

const { asOne } = await import('../engine/core.js');
const { pointerInput, resetPointer } = await import('../engine/pointer.js');
const { travelTo } = await import('../engine/travel.js');
const { spawnPest } = await import('../engine/pestkinds.js');
const { sleep } = await import('../engine/acts.js');
const { looks } = await import('../engine/abilities/bigeyes.js');
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const red = read('red-hood'), duck = read('duck');
await loadAbilities([red, duck]);

const WINDOWS = [{ id: 'win', x1: 140, x2: 230, rise: 70 }, { id: 'narrow', x1: 250, x2: 274, rise: 20 }];
const place = (at = 'floor', x = 60) => {
  const stage = makeStage({ s: 3, w: 320, h: 150, seed: 'red', windows: WINDOWS }), me = stage.add(red, at, x);
  resetPointer();
  return { stage, me };
};
const kinds = () => [...props].map(p => p.kind).filter(k => !['bug', 'mite', 'pest', 'glitch'].includes(k)).sort();
const calm = me => [me.alpha, me.jump, me.bob, me.rot, me.moving, me.pose.legs, me.pose.sit, me.pose.variant, me.pose.armL, me.pose.armR];
const CALM = [1, 0, 0, 0, false, 'stand', false, null, 'side', 'side'];

const MOVES = {
  baddisguise: ['floor', 60, g => ability('baddisguise').idle(g)],
  'bigeyes, alone': ['floor', 60, g => ability('bigeyes').idle(g)],
  'wolfride, up': ['floor', 110, (g, stage) => travelTo({ ledge: stage.ledge('win'), dx: 40 * stage.s, rest: 'stand' }, g, 'wolfride')],
  'wolfride, down': ['win', 160, (g, stage) => travelTo({ ledge: FLOOR, dx: 60 * stage.s, rest: 'stand' }, g, 'wolfride')],
  'wolfride, along': ['floor', 30, (g, stage) => travelTo({ ledge: FLOOR, dx: 200 * stage.s, rest: 'stand' }, g, 'wolfride')],
  wolfgulp: ['floor', 60, (g, stage) => ability('wolfgulp').attack(g, spawnPest(g, { ledge: FLOOR, dx: 100 * stage.s, rest: 'stand' }, 'bug'))],
  wolfpillow: ['floor', 60, g => sleep(g, () => true, { minMs: 4000, bed: false })],
};
for (const [name, [at, x, run]] of Object.entries(MOVES)) test(`${name}: cut short anywhere, the wolf is gone`, async () => {
  let seen = false;
  for (let ms = 150; ms < 16000; ms += 730) {
    const { stage, me } = place(at, x), what = `cut short after ${ms} ms`;
    try {
      let over = false;
      stage.run(me, async g => { await run(g, stage); over = true; });
      await stage.play(ms, () => { seen ||= kinds().includes('wolf'); return false; });
      stage.run(me, async () => {});
      await stage.play(100);
      assert.deepEqual([kinds(), calm(me), stage.errors], [[], CALM, []], what);
      if (over) break;
    } finally { stage.done(); }
  }
  assert.ok(seen, 'he was there');
});

test('with a friend, whoever leaves', async () => {
  for (let ms = 300; ms < 16000; ms += 1300) for (const who of ['me', 'friend']) {
    const { stage, me } = place('floor', 90), friend = stage.add(duck, 'floor', 50), what = `${who} leaves after ${ms} ms`;
    try {
      assert.ok(hooks.playWith(me, [friend], asOne(looks)));      // (over for both, as the runtime has it)
      await stage.play(ms);
      stage.run(who === 'me' ? me : friend, async () => {});
      await stage.play(120);
      assert.deepEqual([kinds(), calm(me), friend.jump, friend.pose.eyes, stage.errors], [[], CALM, 0, 'center', []], what);
    } finally { stage.done(); }
  }
});

test('a friend keeps its place when Red is interrupted mid-tug', async () => {
  const { stage, me } = place('floor', 90), friend = stage.add(duck, 'floor', 50), home = friend.anchor.dx;
  try {
    assert.ok(hooks.playWith(me, [friend], asOne(looks)));
    assert.ok(await stage.play(9000, () => Math.abs(friend.anchor.dx - home) > 1), 'Red tugs the friend');
    stage.run(me, async () => {});
    await stage.play(300);
    assert.equal(friend.anchor.dx, home);
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});

test('he drops what he has swallowed', async () => {
  const { stage, me } = place();
  try {
    let mite = null, hidden = false;
    stage.run(me, async g => { mite = spawnPest(g, { ledge: FLOOR, dx: 300, rest: 'stand' }, 'bug'); await ability('wolfgulp').attack(g, mite); });
    await stage.play(20000, () => { hidden ||= mite?.alpha === 0; return mite && !me.busy; });
    assert.deepEqual([hidden, mite.alive, kinds(), stage.errors], [true, false, [], []]);
  } finally { stage.done(); }
});

test('both disguise greetings are in the English strings', () => {
  const english = JSON.parse(readFileSync(new URL('../i18n/source/en.json', import.meta.url), 'utf8'));
  for (const words of ['Hello, {name}.', 'What a nice tree.']) assert.equal(english[`say.${words}`], words);
});

test('asleep he opens an eye when the pointer comes near; on a narrow window she sleeps without him', async () => {
  const { stage, me } = place();
  try {
    stage.run(me, g => sleep(g, () => false, { bed: false }));
    assert.ok(await stage.play(9000, () => me.sleeping));
    await stage.play(300);
    const { c } = me.pillow;
    assert.equal(c.pose.variant, 'lie');
    pointerInput({ type: 'move', x: me.x + 60, y: me.y - 30 }, stage.now());
    await stage.play(60);
    assert.equal(c.pose.variant, 'watch');
    pointerInput({ type: 'down' }, stage.now());
    await stage.play(1);
    assert.equal(c.pose.variant, 'lie');
    assert.ok(me.sleeping);
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
  const small = place('narrow', 262);
  try {
    small.stage.run(small.me, g => sleep(g, () => false, { bed: false }));
    assert.ok(await small.stage.play(9000, () => small.me.sleeping));
    assert.deepEqual([small.me.pillow ?? null, kinds(), small.stage.errors], [null, [], []]);
  } finally { small.stage.done(); }
});

test('he says that he keeps still only while he does', async () => {
  const { stage, me } = place();
  try {
    let lay = 0, sinks = 0, last = null;
    stage.run(me, g => sleep(g, () => true, { minMs: 3000, bed: false }));
    await stage.play(20000, () => {
      const his = [...props].find(p => p.kind === 'wolf'), now = his && { sink: his.c.sink, variant: his.c.pose.variant };
      if (his?.redraw === 'still') lay++;
      if (now && last && now.sink !== last.sink) { sinks++; assert.notEqual(his.redraw, 'still'); }
      last = now;
      return !me.busy;
    });
    assert.ok(lay > 30 && sinks > 20, `${lay} frames at rest, ${sinks} on his way up or down`);
    assert.deepEqual([kinds(), stage.errors], [[], []]);
  } finally { stage.done(); }
});
