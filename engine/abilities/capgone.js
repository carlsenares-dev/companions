// Gone, and only his cap is left (Heinzel): what his moves share (unseenwork, nightshift, halfasleep,
// capdive, capleft). He's out from under it in no time, the cap hangs in the air for a moment, falls and
// stands there on the ground. He's under it, of course: after a while it lifts by a hand's breadth, two
// eyes look left and right, and he comes up again. Under it he's drawn sunk into the ground (me.sink), so
// the cap that stands there is his own drawing, in its skin, and whatever other hat he has on. Not an
// ability itself.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { pointerAt, restingFor, working } from '../pointer.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';

export const UNDER = 12;         // the rows of him below his cap
export const EYES = 10;          // sunk by this many, his eyes show under its brim
const DUST = ['#EDE7DF', '#D8CFC2', '#FFFFFF'];
const STEEL = '#A9B0BA', DARK = '#6F7787', WOOD = '#9C6B3E', STRAW = '#E8C25A', STRAW_DARK = '#C99A2E';
// His tools, upright, their lower end at (0, 0).
export const HAMMER = [[0, -1, WOOD], [0, -2, WOOD], [0, -3, WOOD], [0, -4, WOOD], ...[-1, 0, 1].flatMap(c => [[c, -5, STEEL], [c, -6, c < 0 ? DARK : STEEL]])];
export const BROOM = [...Array.from({ length: 9 }, (_, k) => [0, -4 - k, WOOD]), [-1, -3, STRAW], [0, -3, STRAW], [1, -3, STRAW],
  ...[-1, 0, 1].flatMap(c => [[c, -2, STRAW], [c, -1, c ? STRAW_DARK : STRAW]])];

// Nobody has looked for `ms`: the pointer isn't here or has been still, and nobody types or clicks.
export const unseen = (ms, now = clockNow()) => !working(now) && (!pointerAt() || restingFor(now) >= ms);
// Somebody has moved the pointer (or typed) since the time t.
export const seenSince = (t, now = clockNow()) => working(now) || (!!pointerAt() && restingFor(now) < now - t - 60);

// Sunk by so many rows, facing front, at once.
export function sunkBy(me, rows) { me.sink = rows / (me.shape.bh + me.shape.leg); }
export function under(me) {
  Object.assign(me.pose, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'closed', variant: null, grip: null, wrist: 0, hold: null, stride: 0 });
  me.bob = 0; me.rot = 0; me.jump = 0;
  setShape(me, 'normal', 'front'); snapShape(me);
  sunkBy(me, UNDER);
}
async function sinkTo(g, rows, ms) {
  const me = g.me, from = me.sink * (me.shape.bh + me.shape.leg);
  await animate(ms, g, t => sunkBy(me, Math.round(lerp(from, rows, t))));
  sunkBy(me, rows);
}

// The cap by itself (his drawing down to its brim), `y` of its pixels above the ground, turned by `rot`.
function capProp(me) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look;
  const rig = buildCompanion(look.design || me.design, { ...me.pose, variant: null, armL: 'side', armR: 'side', legs: 'stand', eyes: 'closed', grip: null, hold: null,
    sit: false, outfit: me.outfit, eyeColors: look.eyes, extra: look.extra, view: 'front', face: 1, ...me.shapes.normal }, clockNow());
  const px = rig.px.filter(q => q[1] < -UNDER).map(([c, r, t, ink]) => [c, r + UNDER, t, ink]);
  const cap = { kind: 'heinzelCap', owner: me, y: 0, rot: 0, drawFront(now) {
    if (cap.rot) drawTurned(px, me.x + me.s / 2, me.y - (cap.y - 0.5) * me.s, me.s, cap.rot, look, now);
    else blit(px, me.x, me.y - cap.y * me.s, me.s, now, look);
  } };
  props.add(cap);
  return cap;
}

// A tool he let go of, falling over and lying there, `side` of him; it fades when done() says so.
function dropped(me, art, side) {
  const t0 = clockNow(), tool = { kind: 'droppedTool', owner: me, alpha: 1, drawFront(now) {
    const ctx = env.ctx, s = me.s, t = Math.min(1, (now - t0) / 420), bounce = t < 1 ? 0 : Math.max(0, 1 - (now - t0 - 420) / 160);
    ctx.save();
    ctx.globalAlpha *= tool.alpha;
    drawTurned(art, me.x + side * 8 * s, me.y - (1 - t * t) * 4 * s - 1.5 * s, s, side * (Math.PI / 2 * t * t - 0.12 * Math.sin(bounce * Math.PI)), null, now);
    ctx.restore();
  } };
  props.add(tool);
  return tool;
}

// He's gone. Returns what he dropped (`tool`: HAMMER or BROOM, `side` of him), for pickUp().
export async function vanish(g, { tool = null, side = 1 } = {}) {
  const me = g.me, s = me.s, cap = capProp(me);
  let lost = null;
  me.alpha = 0;
  try {
    lost = tool && dropped(me, tool, side);
    fx.burst(me.x, me.y - 5 * s, s, DUST, 12, 13, 0, 340);
    cap.y = UNDER;
    await animate(130, g, t => { cap.y = UNDER + 2 * Math.sin(t * Math.PI / 2); });
    await wait(110, g);
    await animate(300, g, t => { cap.y = (UNDER + 2) * (1 - t * t); cap.rot = 0.24 * Math.sin(t * 8) * (1 - t); });
    cap.rot = 0;
    fx.burst(me.x, me.y - s, s, DUST, 6, 7, 12, 300);
    await animate(180, g, t => { cap.y = 1.6 * Math.sin(t * Math.PI); });
  } finally { props.delete(cap); me.alpha = 1; }
  under(me);
  return lost;
}
export async function pickUp(g, lost) {
  if (!lost) return;
  await animate(200, g, t => { lost.alpha = 1 - t; });
  props.delete(lost);
}

// The cap lifts, and his eyes go where `looks` says, one after the other; it stays up.
export async function peek(g, looks = ['left', 'right'], ms = 420) {
  const p = g.me.pose;
  p.eyes = 'center';
  await sinkTo(g, EYES, 160);
  for (const eyes of looks) { p.eyes = eyes; await wait(ms, g); }
}
// Down again, quick, and up altogether.
export const duck = g => sinkTo(g, UNDER, 70);
export async function comeUp(g) {
  const me = g.me, s = me.s;
  me.pose.eyes = 'center';
  await sinkTo(g, 0, 200);
  me.sink = 0;
  for (let i = 0; i < 5; i++) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - s, vx: rand(-6, 6) * s, vy: -rand(2, 6) * s, g: 30 * s, life: 300, size: 0.6, color: DUST[i % 3], fade: 1 });
}
// Slowly down under it, of his own accord.
export async function goUnder(g, ms = 800) {
  setShape(g.me, 'normal', 'front');
  await sinkTo(g, UNDER, ms);
  under(g.me);
}
