import assert from 'node:assert/strict';
import { test } from 'node:test';
import { env, props } from './lib/pretend-stage.mjs';
import { haloProp } from '../engine/abilities/beacon.js';
import { moonProp, moonPx } from '../engine/abilities/moonlight.js';
import { dim } from '../engine/abilities/sleepmode.js';
import { blit } from '../engine/pixels.js';

const hex = n => '#' + n.toString(16).padStart(6, '0');

// Record the color, opacity and position of every rectangle the engine paints.
function painted(draw) {
  const before = env.ctx, fills = [];
  env.ctx = { globalAlpha: 1, fillRect(...rect) { fills.push([this.fillStyle, this.globalAlpha, ...rect]); } };
  try { draw(); } finally { env.ctx = before; }
  return fills;
}

test('the halo keeps the last 64 discs used and rebuilds the same pixels', t => {
  const hypot = t.mock.method(Math, 'hypot');
  const draw = (colors, size) => {
    const halo = haloProp({ s: 2 }, colors, 100, 100, size);
    halo.glow = 1;
    props.delete(halo);
    return painted(() => halo.draw(0));
  };
  // All three rings round to radius zero, so a one-color halo fills one slot.
  const dot = n => draw(Array(3).fill(hex(n)), 0.2);
  const halo = () => draw(['#FF8822', '#FFBB44', '#FFFF88'], 17);
  dot(0);
  const cold = halo(); // Three more slots.
  assert.ok(cold.length > 0);
  for (let i = 1; i <= 60; i++) dot(i);
  hypot.mock.resetCalls();
  dot(0);
  assert.equal(hypot.mock.callCount(), 0, 'the first disc still fits at capacity');
  dot(61);
  hypot.mock.resetCalls();
  dot(0);
  assert.equal(hypot.mock.callCount(), 0, 'reading a disc keeps it recent');
  assert.deepEqual(halo(), cold);
  assert.ok(hypot.mock.callCount() > 0, 'the older halo discs had to be rebuilt');
});

test('dimming keeps the last 2048 color and level pairs used and paints the same pixels', t => {
  const round = t.mock.method(Math, 'round');
  const oldest = '#FFDDAA', color = '#AACCFF', level = 0.5;
  const draw = () => painted(() => blit([[0, 0, color]], 100, 100, 2, 0, null, c => dim(c, level)));
  dim(oldest, level);
  const cold = draw();
  round.mock.resetCalls();
  assert.deepEqual(draw(), cold);
  const warmCalls = round.mock.callCount();

  for (let i = 1; i <= 1023; i++) {
    dim(hex(i), level);
    dim(hex(i), 1);
  }
  round.mock.resetCalls();
  dim(oldest, level);
  assert.equal(round.mock.callCount(), 1, 'the first color still fits at capacity');
  dim(hex(1024), level);
  round.mock.resetCalls();
  dim(oldest, level);
  assert.equal(round.mock.callCount(), 1, 'reading a color keeps it recent');
  round.mock.resetCalls();
  assert.deepEqual(draw(), cold);
  assert.ok(round.mock.callCount() > warmCalls, 'the older color had to be mixed again');
});

test('the moon keeps the last eight shapes used and draws the same crescent and glow', t => {
  const moon = moonProp({ design: {}, s: 2 }, { x: 100, y: 100, r: 6.25, phase: 0.6, tilt: 0.2, glow: 0.7 });
  t.after(() => props.delete(moon));
  const { r, light, phase } = moon;
  const draw = () => painted(() => moon.draw(0));
  const full = moonPx(r, light);
  const cold = draw();
  assert.ok(cold.some(([color]) => color === light[3]), 'the glow is drawn');
  assert.ok(cold.some(([color]) => color === light[0]), 'the crescent is drawn');
  const crescent = moonPx(r, light, moon);
  for (let i = 1; i <= 6; i++) moonPx(r, light, { phase, tilt: -i / 10 });
  assert.equal(moonPx(r, light), full, 'the full moon still fits at capacity');
  moonPx(r, light, { phase, tilt: 1 });
  assert.equal(moonPx(r, light), full, 'reading a moon keeps it recent');
  assert.deepEqual(draw(), cold);
  assert.notEqual(moonPx(r, light, moon), crescent, 'the older crescent had to be rebuilt');
  assert.deepEqual(draw(), cold);
});
