import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStage, props, ability, loadAbilities, crooked, spotPoint } from './lib/pretend-stage.mjs';
import { designs, ways } from './lib/ways-down.mjs';

const { letDown } = await import('../engine/abilities/letdown.js');
const { skinsFor } = await import('../engine/skins.js');
const { wearForNow } = await import('../engine/settings.js');
const ids = Object.keys(ways), anybody = ids.includes('zombie') ? 'zombie' : ids[0];
await loadAbilities(designs);

async function drop({ id = anybody, s = 3, height = 88, mode = 'fall', own, cut, tempo = 1, duel = false,
  pace = 0, move, scale, fps = 30, skin, gone, text } = {}) {
  const stage = makeStage({ s, fps, h: height + 80, windows: [{ id: 'high', x1: 20, x2: 80, rise: height }] });
  try {
    const me = stage.add(designs[id], 'high', 72, { skin });
    if (skin) {
      wearForNow(me, { head: 'tophat', body: 'suit' });
    }
    const from = mode === 'trip' ? stage.ledge('high') : mode === 'fall' ? undefined : null;
    const goal = { x1: 0, x2: 200 * s, y: me.y + height * s, s: scale };
    const spot = { ledge: { kind: text ? 'text' : 'edge', geom: () => goal }, dx: (from ? 128 : 72) * s, rest: 'stand' };
    const start = stage.now(), frames = [], pose = { ...me.pose, stride: 0 }, tint = me.tint;
    const way = ability(ways[id]);
    assert.equal(way.down, true);
    let stopped = false, w = 0, h = 0;
    stage.run(me, g => {
      Object.assign(g, { tempo, duel });
      if (skin) me.face = -1;
      Object.assign(me, { moving: true, anchor: null, fall: { pace: pace * s } });
      return own ? letDown(spot, g, from, own) : way.travel(spot, g, from);
    });
    const done = await stage.play(16000, () => {
      const ms = stage.now() - start;
      if (ms > gone) stage.wins.length = 0;
      frames.push({ x: me.x, y: me.y, ms });
      if (me.busy && !stopped && ms >= cut) { me.gen++; stopped = true; }
      move?.(goal, ms, me);
      return !me.busy;
    }, ([l, t, r, b]) => {
      w = Math.max(w, (r - l) / s); h = Math.max(h, (b - t) / s);
    });
    if (stage.errors.length) throw stage.errors[0];
    assert.ok(done, id + ' timed out');
    assert.equal(stopped, cut !== undefined, 'cut in time');
    if (!stopped) {
      assert.deepEqual({ x: me.x, y: me.y }, spotPoint(me, spot));
      assert.equal(me.s, scale ?? s);
    }
    assert.equal(props.size, 0);
    assert.deepEqual(crooked(me), []);
    assert.equal(me.rotAround, 'feet');
    assert.deepEqual(me.pose, pose);
    assert.equal(me.tint, tint);
    return { frames, ms: stage.now() - start, w, h };
  } finally { stage.done(); }
}

for (const mode of ['fall', 'trip', 'air']) test('course and timing from ' + mode, async () => {
  for (const s of [2, 3, 6]) {
    const samples = [];
    let clean = 0, leave = 0;
    await drop({ mode, s, height: 230, scale: 2, own: {
      opens: 360, sway: [4, 1500], tilt: 0.1, frame: w => samples.push(w),
      clean: () => clean++, leave: () => leave++,
    } });
    assert.equal(clean, 1);
    assert.equal(leave, mode === 'trip' ? 1 : 0);
    const last = samples.at(-1), limit = mode === 'fall' ? 4000 : 8000;
    assert.equal(last.left, 0);
    assert.ok(Math.abs(last.t - limit) < 40, last.t);
    assert.equal(samples[0].open, mode === 'fall' ? 0 : 1);
    assert.equal(last.open, 1);
    assert.equal(last.swing, 0);
    assert.ok(samples.every(q => q.fell === (mode === 'fall') && Math.abs(q.swing) <= 1));
  }
});

test('no step if the start goes during the walk, and a precise landing on text', async () => {
  let left = false;
  await drop({ mode: 'trip', gone: 100, text: true, scale: 2, own: { leave() { left = true; } } });
  assert.ok(!left);
});

test('short, fast, and at a different tempo', async () => {
  for (const height of [10, 20, 30]) await drop({ height, own: { opens: 420 } });
  const slow = await drop({ tempo: 1.5, pace: 100, own: {} });
  const quick = await drop({ tempo: 0.75, pace: 100, own: {} });
  assert.ok(Math.abs(slow.ms - quick.ms * 2) < 110);
  assert.ok(Math.abs(quick.frames[1].y - quick.frames[0].y - 3 * (100 / 22.5 + 150 / 22.5 ** 2)) < 0.01);
});

test('one cleanup even if stopped during opening, drifting or landing', async () => {
  for (let k = 0; k < 20; k++) {
    let clean = 0;
    const prop = { kind: 'test' };
    await drop({ height: 110, cut: 75 + k * 210, own: {
      frame() { props.add(prop); },
      clean() { clean++; props.delete(prop); },
    } });
    assert.equal(clean, 1);
  }
});

test('an end moving sideways and up or down adds at most 1.5 pixels a frame', async () => {
  for (const dy of [-30, 30]) for (const mode of ['fall', 'trip']) {
    let moved = false;
    const { frames } = await drop({ s: 2, fps: 60, mode, own: {}, move(goal, ms) {
      if (ms > 2450 && !moved) { goal.x1 += 40; goal.y += dy; moved = true; }
    } });
    for (const [k, q] of frames.entries()) if (q.ms > 2450) {
      const prev = frames[k - 1];
      assert.ok(Math.abs(q.x - prev.x) <= 2 * (1.5 + 2 * 42 / (4 * 60)));
      assert.ok(Math.abs(q.y - prev.y) <= 2 * (1.5 + 25 / 60));
    }
  }
});

for (const id of ids) test(id + ' lands, and puts everything back even when stopped', async t => {
  let w = 0, h = 0;
  for (const mode of ['fall', 'trip']) {
    for (const s of [2, 3, 6]) {
      const run = await drop({ id, s, mode });
      w = Math.max(w, run.w); h = Math.max(h, run.h);
      if (s === 3) for (let k = 0; k < 10; k++) await drop({ id, mode, cut: run.ms * (k + 0.25) / 10 });
    }
    const duel = await drop({ id, mode, duel: true, height: 170 });
    assert.ok(duel.ms <= 1260, duel.ms);
  }
  for (const height of [10, 20, 30]) await drop({ id, height });
  for (const skin of skinsFor(designs[id])) await drop({ id, skin, fps: 15, height: 45 });
  t.diagnostic('Widest ' + Math.ceil(w) + ', highest ' + Math.ceil(h));
});
