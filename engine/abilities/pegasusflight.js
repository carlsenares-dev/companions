// Flying on his wings (Pegasus): turned to where he's going, he spreads the wings on his back,
// crouches and springs up on a strong beat, and gallops away on the air, upright, his legs
// stretching and gathering while his wings beat, a white feather drifting off now and
// then. Over the spot he holds his wings out wide and prances down the air onto it, and folds them
// up again. Any way: up, down or across, from the ground or already up in the air.
//
// His wings are the summoned Pegasus's (pegasus.js), the same drawing his side view wears raised on
// his back: in flight the side view's "fly" look leaves them out and this prop draws them turning
// at his withers, at rest exactly where the drawing has them. Shared with his other moves in the
// air (pegasusride.js, thunderhooves.js): wingsOf, beat, takeOff, flyArc, touchDown.

import { clockNow } from '../clock.js';
import { clamp, lerp, rand, pick, wait, animate, easeOut, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse, pointOf } from '../companion.js';
import { surfaceBelow } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { WING } from './pegasus.js';

const SPEED = 50;              // his pixels per second on the air
const ABOVE = 9;               // how high over the spot he comes before prancing down (his pixels)
const STEPS = 2;               // springy steps down the air to land
export const REST = 0;         // the wings' turn as his drawing has them: raised, swept back
export const UP = 0.35;        // the top of a beat
export const DOWN = -1.45;     // the bottom of a beat, swept down and back
export const SPREAD = -0.55;   // held out wide, gliding
const ROOT = [3, 10];          // the root of the summoned wing's drawing (its last row's middle)
const WITHERS = [4, 12];       // where that root sits in his side view (the near wing; the far one is 2 right, 1 up)

// The wing's pixels as his side view has it (mirrored: it sweeps back from his withers), in his
// palette's letters so skins recolor it; the far wing a shade darker.
const wingPx = far => WING.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[ROOT[0] - c, r - ROOT[1], far ? `@~${ch}` : `@${ch}`]])));
const NEAR = wingPx(false), FAR = wingPx(true);

// His wing colors, light to dark: for feathers and glints.
export const wingColors = me => ['@W', '@w', '@v'].map(t => me.look.color(t, 0, 0, 0));

// On the air: legs stretched out and gathered every `beat` ms, rising a little as they stretch.
function gallop(me, now, beat) {
  const stretched = Math.floor(now / beat) % 2 === 0;
  me.pose.legs = stretched ? 'spread' : 'stand';
  me.bob = stretched ? -Math.round(me.s * 0.8) : 0;
}

// His wings as a prop, side-on only: `turn` is the near wing's (REST as drawn, UP, DOWN), the far
// one follows a little behind. Put the side view's "fly" look on while it's there.
export function wingsOf(me) {
  const w = { kind: 'wings', owner: me, turn: REST, lag: 0.25 };
  const wing = (px, far, now) => {
    if (me.alpha <= 0 || me.view !== 'side') return;
    const dir = me.face < 0 ? -1 : 1, at = pointOf(me, WITHERS);
    const x = at.x + (far ? dir * 2 * me.s : 0), y = at.y - (far ? me.s : 0);
    drawTurned(dir < 0 ? px.map(([c, r, t]) => [-c, r, t]) : px, x, y, me.s, dir * (w.turn + (far ? w.lag : 0)), me.look, now);
  };
  w.draw = now => wing(FAR, true, now);
  w.drawFront = now => wing(NEAR, false, now);
  props.add(w);
  return w;
}

// The wings beating, now: one beat every `ms`, the down stroke quicker than the up. Returns the
// beat's phase (0 at the top, 0.5 at the bottom) so the body can rise with the down stroke.
export function beat(w, now, ms = 300) {
  const ph = (now % ms) / ms, k = ph < 0.4 ? easeInOut(ph / 0.4) : 1 - easeInOut((ph - 0.4) / 0.6);
  w.turn = lerp(UP, DOWN, k);
  return ph;
}

// A white feather drifting down from his wings, rocking as it goes.
export function feather(me) {
  const s = me.s, at = pointOf(me, WITHERS), [light, mid, dark] = wingColors(me), u = Math.max(1, Math.round(s * 0.6));
  const art = [[0, 0, light], [1, 1, light], [1, 2, mid], [2, 3, dark]];
  fx.emit({ kind: 'sprite', art, x: at.x - (me.face || 1) * rand(3, 7) * s, y: at.y - rand(2, 6) * s, vx: rand(-2, 2) * s, vy: rand(3, 5) * s,
    life: rand(1400, 1900), scale: u, wobble: true, fade: 1 });
}

// Sparkles off his hooves, white and gold.
export function hoofSparks(me, dir, n = 1) {
  const s = me.s, colors = ['#FFFFFF', '#FFF6B0', ...wingColors(me).slice(0, 1)];
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * s, y: me.y - rand(0, 1) * s, vx: -dir * rand(4, 10) * s, vy: rand(-1, 3) * s,
    life: rand(300, 520), size: rand(0.35, 0.6), color: pick(colors), shrink: true, fade: 0.9 });
}

// Turned side-on toward dir with his wings out (the prop over the drawing's own), and up off the
// ground on a strong beat if he's standing on something. Returns the wings.
export async function takeOff(g, dir) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'side', 'side', dir);
  p.eyes = dir > 0 ? 'right' : 'left';
  const w = wingsOf(me);
  p.variant = 'fly';
  const below = surfaceBelow(me.x, me.y - 1);
  if (below && Math.abs(below.g.y - me.y) < 2) {
    await animate(220, g, t => { w.turn = lerp(REST, UP, easeOut(t)); });
    pulse(me, 'sideSquash');
    await animate(150, g, t => { w.turn = lerp(UP, DOWN, t); });
    fx.burst(me.x, me.y, s, ['#FFFFFF', ...wingColors(me)], 6, 6, 0, 320);
  }
  return w;
}

// From where he is to to() (read every frame: a point in the air, where his hooves go) over ms, in
// an arc `lift` of his pixels high, galloping on the air with his wings beating; the last `glide`
// of the way on wings held out wide.
export async function flyArc(g, w, to, ms, { lift = 8, glide = 0.2, feathers = true } = {}) {
  const me = g.me, s = me.s, x0 = me.x, y0 = me.y;
  let dir = me.face || 1;
  await animate(ms, g, t => {
    const now = clockNow(), q = to(), k = easeInOut(t);
    const nd = Math.sign(q.x - me.x);
    if (nd && nd !== dir && Math.abs(q.x - me.x) > 2 * s) { dir = nd; setShape(me, 'side', 'side', dir); me.pose.eyes = dir > 0 ? 'right' : 'left'; }
    me.x = lerp(x0, q.x, k);
    me.y = lerp(y0, q.y, k) - Math.sin(Math.PI * t) * lift * s;
    if (t < 1 - glide) {
      const ph = beat(w, now);
      me.bob = -Math.round(Math.sin(ph * Math.PI) * 0.8 * s);    // lifted on each down stroke
      gallop(me, now, 150);
    } else {
      w.turn = lerp(w.turn, SPREAD, 0.2);
      me.pose.legs = 'spread';
      me.bob = 0;
    }
    if (Math.random() < 0.3) hoofSparks(me, dir);
    if (feathers && Math.random() < 0.012) feather(me);
  });
  me.bob = 0;
}

// Prancing down the air onto end() in a few springy steps, wings out, and folding them up.
export async function touchDown(g, w, end, { scaleTo = null } = {}) {
  const me = g.me, p = me.pose, s = me.s, dir = me.face || 1;
  for (let k = 0; k < STEPS; k++) {
    const from = { x: me.x, y: me.y }, part = 1 / (STEPS - k);   // this step's share of what's left
    await animate(240, g, t => {
      const e = end();
      me.x = lerp(from.x, lerp(from.x, e.x, part), t);
      me.y = lerp(from.y, lerp(from.y, e.y, part), t) - Math.sin(Math.PI * t) * 2 * s;
      p.legs = t < 0.5 ? 'spread' : 'stand';
      w.turn = lerp(SPREAD, UP, Math.sin(Math.PI * t) * 0.5);
      if (scaleTo) me.s = Math.round(lerp(s, scaleTo, (k + t) / STEPS));
    });
    hoofSparks(me, dir, 3);
  }
  const e = end();
  me.x = e.x; me.y = e.y;
  p.legs = 'stand';
  pulse(me, 'sideSquash');
  fx.burst(me.x, me.y, s, ['#FFFFFF', '#FFF6B0', '#DCE8F8'], 7, 6, 0, 340);
  await animate(260, g, t => { w.turn = lerp(w.turn, REST, easeOut(t)); });
  w.turn = REST;
}

// His wings put away (the drawing's own again) and his pose back.
export function foldUp(me, w) {
  if (w) props.delete(w);
  if (me.pose.variant === 'fly') me.pose.variant = null;
  me.bob = 0; me.rot = 0;
  me.pose.legs = 'stand';
}

export default {
  label: 'Flies on his wings',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1, quick = me.hurry || g.duel ? 1.8 : 1;
    let w = null;
    try {
      w = await takeOff(g, dir);
      const over = () => { end = spotPoint(me, spot) || end; return { x: end.x, y: end.y - ABOVE * s }; };
      const D = Math.hypot(over().x - me.x, over().y - me.y);
      const ms = clamp(D / (SPEED * s * quick), 0.6, 5) * 1000;
      await flyArc(g, w, over, ms, { lift: clamp(D / s * 0.18, 5, 26) });
      await touchDown(g, w, () => spotPoint(me, spot) || end, { scaleTo: spotScale(me, spot) });
      await wait(140, g);
    } finally {
      foldUp(me, w);
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(140, g);
  },
};
