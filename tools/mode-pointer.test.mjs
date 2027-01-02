import test from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { live, WINDOW } from './lib/live.mjs';
import { refusal, doing, during } from '../engine/records.js';
import { sizeOf } from '../engine/mode-rules.js';
import { calls } from '../engine/pointer.js';
import { play } from '../engine/pointer-play.js';
import { clockNow } from '../engine/clock.js';
import { travelTo } from '../engine/travel.js';
import { FLOOR } from '../engine/world.js';

async function screen(t, { ids = ['spark'], calm, mode = 'ambient', looks, events } = {}) {
  const saved = new Map(calm === undefined ? [] : [['pointer.calm', calm]]), writes = [];
  const storage = { get: key => saved.get(key), set(key, value) { saved.set(key, value); writes.push([key, value]); } };
  const w = await live(ids, { storage, options: { mode, looks, events } });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors, []); });
  await w.until(() => ids.every(id => w.me(id).idle));
  ids.forEach((id, i) => w.place(id, WINDOW.id, 600 + i * 120));
  await w.frame();
  const point = (id = ids[0], dx = 22, dy = 0) => {
    const { r, t } = w.me(id).bbox;
    w.send({ type: 'move', x: r + dx, y: t + dy, pointerType: 'mouse', pointerId: 1 });
  };
  const start = () => { point(); w.runtime.setOptions({ alive: true }); };
  return { w, rt: w.runtime, writes, me: w.me(ids[0]), point, start };
}

for (const calm of [undefined, 'off', 'on']) test(`Ambient pointer play with ${calm ?? 'no saved choice'}`, async t => {
  const { w, rt, me, start, writes } = await screen(t, { calm });
  assert.equal(rt.getOptions().pointer.calm, calm ?? '');
  assert.equal(refusal(me, 'pointer'), calm === 'on' ? null : 'mode');
  start();
  if (calm === 'on') await w.until(() => me.playingPointer, 8000);
  else await w.play(8000, 40);
  assert.equal(!!me.playingPointer, calm === 'on');
  assert.deepEqual(writes, []);
});

test('local edits save and relayed edits clear without writing back', async t => {
  const { rt, me, writes } = await screen(t);
  rt.setOptions({ pointer: { calm: 'on' } });
  assert.equal(refusal(me, 'pointer'), null);
  rt.readPointer({});
  assert.equal(rt.getOptions().pointer.calm, 'on');
  rt.readPointer({ calm: '' });
  assert.equal(rt.getOptions().pointer.calm, '');
  assert.equal(refusal(me, 'pointer'), 'mode');
  rt.readPointer({ calm: 'on' });
  assert.equal(refusal(me, 'pointer'), null);
  rt.setOptions({ pointer: { calm: '' } });
  assert.equal(refusal(me, 'pointer'), 'mode');
  assert.deepEqual(writes, [['pointer.calm', 'on'], ['pointer.calm', '']]);
});

test('the ordinary everyone and individual switches still veto Ambient play', async t => {
  const { w, rt, me, start } = await screen(t, { calm: 'on', events: { pointer: false } });
  assert.equal(refusal(me, 'pointer'), 'all');
  start();
  await w.play(4500, 40);
  assert.ok(!me.playingPointer);
  rt.forNow('spark', { does: { pointer: false } });
  rt.setOptions({ events: { pointer: true } });
  assert.equal(refusal(me, 'pointer'), 'one');
  await w.play(4500, 40);
  assert.ok(!me.playingPointer);
  rt.forNow('spark', null);
  await w.until(() => me.playingPointer, 10000);
});

for (const [mode, own, reason] of [['lively', 'ambient', 'mode'], ['ambient', 'lively', null]]) {
  test(`a ${own} companion follows its own mode on a ${mode} screen`, async t => {
    const { w, rt, me, start } = await screen(t, { mode, looks: { spark: { mode: own } } });
    assert.equal(refusal(me, 'pointer'), reason);
    start();
    if (reason) {
      await w.play(5000, 40);
      assert.ok(!me.playingPointer);
      rt.setOptions({ pointer: { calm: 'on' } });
    }
    await w.until(() => me.playingPointer, 10000);
    if (!reason) {
      rt.setOptions({ pointer: { calm: 'on' } });
      rt.setOptions({ pointer: { calm: 'off' } });
      assert.ok(me.playingPointer);
    }
  });
}

for (const [id, size] of [['nota-bot', 'small'], ['neko', 'medium'], ['cursor', 'big']]) {
  test(`Ambient checks ${id}'s ${size} pointer play`, async t => {
    const { w, me, start } = await screen(t, { ids: [id], calm: 'on' });
    assert.equal(sizeOf(me, { id: 'pointer' }), size);
    assert.equal(refusal(me, 'pointer'), size === 'big' ? 'mode' : null);
    start();
    if (size === 'big') {
      await w.play(8000, 40);
      assert.ok(!me.playingPointer);
    } else await w.until(() => me.playingPointer, 8000);
  });
}

test('two invitations in Ambient take turns across the screen', async t => {
  const { w, rt, me, point } = await screen(t, { ids: ['spark', 'bit'], calm: 'on', looks: { bit: { mode: 'lively' } } });
  const other = w.me('bit');
  w.send({ type: 'move', x: (me.x + other.x) / 2, y: Math.min(me.bbox.t, other.bbox.t) - 5, pointerType: 'mouse' });
  await w.play(1500, 40);
  assert.ok(calls(me) && calls(other));
  rt.setOptions({ alive: true });
  await w.until(() => me.playingPointer || other.playingPointer, 8000);
  const [first, second] = me.playingPointer ? [me, other] : [other, me];
  assert.ok(!second.playingPointer);
  assert.equal(refusal(second, 'pointer'), 'turn');
  point(second.design.id);
  for (const end = w.now + 15000; first.playingPointer && w.now < end;) {
    await w.frame(40);
    assert.ok(!first.playingPointer || !second.playingPointer);
  }
  assert.ok(!first.playingPointer);
  await w.until(() => second.playingPointer, 10000);
});

for (const [after, by] of [[0, 'local'], [400, 'relay'], [1200, 'local']]) {
  test(`${by} off stops an Ambient play after ${after} ms`, async t => {
    const { w, rt, me, start, writes } = await screen(t, { calm: 'on' });
    start();
    await w.until(() => me.playingPointer, 8000);
    if (after) await w.play(after);
    assert.ok(me.playingPointer);
    if (after) assert.ok(me.moving);
    const gen = me.gen;
    if (by === 'relay') rt.readPointer({ calm: '' });
    else rt.setOptions({ pointer: { calm: 'off' } });
    assert.deepEqual(writes, by === 'relay' ? [] : [['pointer.calm', 'off']]);
    assert.ok(me.gen > gen);
    assert.ok(!me.playingPointer && !me.hurry);
    await w.until(() => me.anchor && !me.moving, 3000);
    assert.ok(me.anchor && !me.moving && !me.jump && !me.hurry);
  });
}

test('work cuts a hurried pointer approach in the input event', async t => {
  const { w, me, rt, point } = await screen(t, { ids: ['neko'], calm: 'on' });
  point('neko', 65, -35);
  rt.setOptions({ alive: true });
  await w.until(() => me.playingPointer && me.hurry, 8000);
  w.send({ type: 'key' });
  assert.ok(!me.playingPointer && !me.hurry);
  await w.play(1000);
  assert.ok(!me.playingPointer);
});

test('Show me and an input click work with Ambient pointer play off', async t => {
  const { w, rt, me } = await screen(t, { ids: ['bit'], calm: 'off', events: { pointer: false } });
  w.send({ type: 'key' });
  let shown;
  const result = rt.showMe.play('bit', 'pointer');
  result.then(answer => { shown = answer; });
  await w.until(() => me.playingPointer && doing(me)?.asked, 4000);
  rt.setOptions({ pointer: { calm: 'on' } });
  rt.setOptions({ pointer: { calm: 'off' } });
  w.send({ type: 'key' });
  assert.ok(me.playingPointer);
  await w.until(() => shown, 15000);
  assert.deepEqual(await result, { played: true, reason: null });
  const { l, r, t: top, b } = me.bbox;
  const at = { x: (l + r) / 2, y: (top + b) / 2, pointerId: 1 };
  const clicks = [];
  rt.on('click', e => clicks.push(e.id));
  assert.equal(w.send({ ...at, type: 'down' }), 'bit');
  w.send({ ...at, type: 'up' });
  assert.deepEqual(clicks, ['bit']);
});

test('the shared play starts in Relaxed', async t => {
  const { w, me, start } = await screen(t, { mode: 'relaxed' });
  assert.equal(sizeOf(me, { id: 'pointer' }), 'medium');
  start();
  await w.until(() => me.playingPointer, 8000);
  assert.equal(doing(me).size, 'medium');
});

test('without a mode the shared play draws once for its duration and once for its wait', async t => {
  const { w, rt, me, point } = await screen(t, { mode: null, calm: 'on' });
  point();
  await w.play(1500);
  assert.ok(calls(me));
  const scope = new AsyncLocalStorage(), random = Math.random, draws = [];
  let ended;
  Math.random = () => {
    if (!scope.getStore()) return random();
    const value = [0.25, 0.75][draws.length] ?? 0.5;
    draws.push(value);
    return value;
  };
  try {
    rt.commands.run(me, async g => {
      await scope.run(true, () => play(g));
      ended = clockNow();
    });
    await w.until(() => me.playingPointer);
    assert.deepEqual(draws, [0.25], 'draw for duration at the start');
    await w.until(() => ended, 12000);
  } finally { Math.random = random; }
  assert.deepEqual(draws, [0.25, 0.75], 'one more draw for the wait');
  assert.equal(me.pointerAgain - ended, 172500);
});

test('a play that work cut short waits before the next one like any other', async t => {
  const { w, me, start } = await screen(t, { calm: 'on' });
  start();
  await w.until(() => me.playingPointer, 8000);
  await w.play(400);
  w.send({ type: 'key' });
  assert.ok(!me.playingPointer);
  await w.until(() => me.idle, 5000);
  assert.ok(me.pointerAgain > clockNow() + 60000, 'waits ' + (me.pointerAgain - clockNow()) + ' ms');
});

test('when the screen turns Ambient one of two plays goes on', async t => {
  const { w, rt, me } = await screen(t, { ids: ['spark', 'bit'], calm: 'on', mode: 'lively' }), other = w.me('bit');
  w.send({ type: 'move', x: (me.x + other.x) / 2, y: Math.min(me.bbox.t, other.bbox.t) - 5, pointerType: 'mouse' });
  await w.play(1500, 40);
  for (const who of [me, other]) rt.commands.run(who, g => during(g, { id: 'pointer', asked: false }, () => play(g)));
  await w.play(200, 40);
  assert.ok(me.playingPointer && other.playingPointer);
  assert.ok(rt.commands.setMode('ambient'));
  assert.equal([me, other].filter(o => o.playingPointer).length, 1);
});

test('a play in Ambient takes nobody far off', async t => {
  for (const mode of ['ambient', 'relaxed']) {
    const { w, rt, me } = await screen(t, { ids: ['neko'], calm: 'on', mode }), { x, y } = me;
    let began = false;
    rt.commands.run(me, g => during(g, { id: 'pointer', asked: false }, () => {
      began = true;
      return travelTo({ ledge: FLOOR, dx: x + 500, rest: 'stand' }, g, undefined, false, 'life');
    }));
    await w.play(400, 40);
    await w.until(() => me.idle, 30000);
    assert.ok(began);
    if (mode === 'ambient') assert.deepEqual([me.x, me.y], [x, y]);
    else assert.ok(me.x > x + 400 && me.y > y);
    await w.close();
  }
});
