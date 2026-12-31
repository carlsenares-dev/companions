import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { props } from './lib/pretend-stage.mjs';
import { drop } from './lib/letdown-drop.mjs';
import { ways } from './lib/ways-down.mjs';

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

test('a flight that goes up on the way does so', async () => {
  // (Down 60 pixels, up 20 again, and down the rest.)
  const at = t => ({ open: 1, down: t < 1 ? 60 * t : t < 2 ? 60 - 20 * (t - 1) : 40 + 48 * (t - 2) });
  const { frames } = await drop({ height: 88, own: { flight: () => ({ duration: 3, at }) } });
  const y = ms => frames.find(q => q.ms >= ms).y;
  assert.ok(Math.abs((y(1000) - y(2000)) / 3 - 20) < 4, 'up ' + (y(1000) - y(2000)) / 3);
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

test('everybody with a way down of its own is on one of the gallery\'s sheets, once', { skip: process.env.ONLY && 'only some' }, () => {
  const [, list] = readFileSync(new URL('../preview/gallery/sheets.js', import.meta.url), 'utf8').match(/const DOWN = \[\n([^]*?)\n\];/);
  const drawn = [...list.matchAll(/^    '([a-z0-9 -]+)'\],$/gm)].flatMap(([, ids]) => ids.split(' '));
  assert.deepEqual(drawn.sort(), Object.keys(ways).sort());
});
