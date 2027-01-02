// Flying on wings of fire, the phoenix's way about: it spreads its wings in a shower of sparks and
// beats up off its surface, then flies upright and turned toward where it's going, its wings
// beating on its back and embers streaming off them, in an arc up over both ends of the trip. It
// glides the last stretch and lands with a flare of its wings in a ring of sparks. Up, down or across.
//
// Its wingbeat is the bat's (flap in batflight.js: the side looks "flyup", "fly" and "flydown", the
// wings drawn behind it); the fire is its own (fire.js). embers, takeOff, flyTo and touchDown are
// shared with its other ways about (fireglide.js, firestreak.js) and its moves in the air.

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, rand, pick, tick, wait, animate } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { flap, flapBob } from './batflight.js';
import { fireOf } from './fire.js';

const SPEED = 34;               // its pixels per second
const BEAT = 85;                // ms per look of a wingbeat (a bird's wings beat slower than a bat's)

// Its wings beating as it flies, now: one look of the wingbeat, and how far it's lifted by it.
export const beat = (me, now) => { flap(me, now, BEAT); me.bob = flapBob(me, now, BEAT); };

// Embers off its wings and tail as it flies (`dir` the way it's heading): n squares in its fire,
// drifting back and down from the back half of what's drawn of it.
export function embers(me, fire, dir, n = 1) {
  const s = me.s, b = me.bbox;
  if (!b) return;
  for (let k = 0; k < n; k++) {
    const x = dir > 0 ? rand(b.l, (b.l + b.r) / 2) : rand((b.l + b.r) / 2, b.r);
    fx.emit({ kind: 'square', x, y: rand(b.t, b.b), vx: -dir * rand(3, 9) * s, vy: rand(-2, 5) * s, g: 8 * s, life: rand(260, 480),
      size: rand(0.4, 0.8), color: pick(fire.slice(0, 4)), shrink: true, fade: 0.9 });
  }
}

// Off its surface: side-on toward `dir`, wings up in a shower of sparks, legs tucked in.
export async function takeOff(g, dir, fire = fireOf(g.me)) {
  const me = g.me, s = me.s;
  setShape(me, 'side', 'side', dir);
  await wait(160, g);
  me.pose.variant = 'flyup';
  await wait(120, g);
  me.pose.legs = 'none';
  fx.burst(me.x, me.y - 2 * s, s, fire.slice(0, 4), 9, 9, 10, 380);
}

// Up in the air, flying from where it is to q() (read every frame) over ms, wings beating and
// embers streaming off them, turned the way it's going.
export async function flyTo(g, q, ms, fire = fireOf(g.me), ease = easeInOut) {
  const me = g.me, x0 = me.x, y0 = me.y;
  await animate(ms, g, t => {
    const to = q(), k = ease(t), now = clockNow(), dir = Math.sign(to.x - x0) || me.face;
    if (dir !== me.face && Math.abs(to.x - x0) > 2 * me.s) setShape(me, 'side', 'side', dir);
    me.x = lerp(x0, to.x, k); me.y = lerp(y0, to.y, k) - Math.sin(Math.PI * t) * 4 * me.s;
    beat(me, now);
    if (Math.random() < 0.5) embers(me, fire, me.face);
  });
}

// Down onto its feet: a flare of its wings, a ring of sparks along the ground, and facing you again.
export async function touchDown(g, fire = fireOf(g.me)) {
  const me = g.me, s = me.s, p = me.pose;
  p.variant = 'flyup'; me.bob = 0;
  await wait(110, g);
  Object.assign(p, { variant: null, legs: 'stand' });
  pulse(me, 'sideSquash');
  for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
    fx.emit({ kind: 'square', x: me.x + side * rand(1, 4) * s, y: me.y - rand(0, 1) * s, vx: side * rand(8, 16) * s, vy: -rand(1, 5) * s, g: 20 * s,
      life: rand(260, 420), size: rand(0.4, 0.7), color: pick(fire.slice(0, 4)), shrink: true, fade: 1 });
  }
  await wait(200, g);
  setShape(me, 'normal', 'front');
  await wait(140, g);
}

export default {
  label: 'Fire wings',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose, fire = fireOf(me);
    let end = spotPoint(me, spot);
    if (!end) return;
    let dir = Math.sign(end.x - me.x) || me.face || 1;
    try {
      await takeOff(g, dir, fire);
      const x0 = me.x, y0 = me.y, s = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
      const dur = clamp(dist / (SPEED * s), 0.9, 6) * (me.hurry ? 500 : 1000);
      const peak = Math.min(y0, end.y) - clamp(dist * 0.25, 6 * s, 20 * s);
      const t0 = clockNow();
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur), k = easeInOut(t);
        end = spotPoint(me, spot) || end;
        // Up over the peak and down onto the spot (a curve bent through it), rising and dipping a
        // little with its wingbeats on the way.
        const x = lerp(x0, end.x, k), c = 2 * peak - (y0 + end.y) / 2;
        const y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y;
        if (Math.abs(x - me.x) > 0.3 && Math.sign(x - me.x) !== dir) { dir = -dir; setShape(me, 'side', 'side', dir); }
        me.x = x; me.y = y;
        me.s = Math.round(lerp(s, s1, k));               // (bigger or smaller there: a line of text)
        // The last stretch it glides in on wings held out.
        if (t < 0.82) beat(me, now); else { p.variant = 'fly'; me.bob = 0; }
        if (Math.random() < 0.55) embers(me, fire, dir);
        if (t >= 1) break;
      }
      me.x = end.x; me.y = end.y;
      await touchDown(g, fire);
    } finally {
      Object.assign(p, { variant: null, legs: 'stand' });
      me.bob = 0;
    }
  },
};
