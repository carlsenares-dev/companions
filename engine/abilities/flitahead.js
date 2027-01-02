// Hannah's flight, a guide's: side-on toward where she's going, in bounds, as small birds fly. Her
// wings beat her up, she shuts them and dips, and up again. On a longer way she stops in the air
// halfway and turns round to see whether you're coming, calls, and goes on.
//
// Her wingbeat is the phoenix's (firewings.js: the side looks "flyup", "fly" and "flydown"). chirp,
// offTheGround, bounding and landing are shared with her other moves in the air (leadtohoney.js,
// wrongway.js).

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, tick, wait, animate, chance, rand } from '../core.js';
import { spotPoint, spotScale, setShape, pulse, pointOf } from '../companion.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { beat } from './firewings.js';
import { looseFeather } from './owlflight.js';

const SPEED = 36;               // her pixels per second
const BOUND = 22;               // how long one bound is, and
const RISE = 4;                 // how high (her pixels)
const FAR = 40;                 // on a way at least this long she looks back
const DUST = ['#E9E2D8', '#D8CFC2'];

// A note or two of her call, out of her beak, in gold.
export function chirp(me, n = 1) {
  const side = me.view === 'side', body = me.design.body, at = (side ? body.side?.mouths : body.mouths)?.[0] || [6, 6], q = pointOf(me, at), s = me.s;
  const dir = side ? me.face : chance(0.5) ? 1 : -1;
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'sprite', art: NOTES[k % 2].map(([c, r]) => [c, r, k % 2 ? '#F8BF11' : '#E08A1E']), x: q.x + dir * (1 + 4 * k) * s, y: q.y - 6 * s, vx: dir * rand(3, 6) * s, vy: -rand(6, 9) * s,
      life: 1000, scale: Math.max(1, Math.round(s * 0.55)), wobble: true });
  }
}

// Off the ground, side-on toward dir, wings up and legs drawn in.
export async function offTheGround(g, dir) {
  const me = g.me, p = me.pose;
  setShape(me, 'side', 'side', dir);
  p.eyes = 'center';
  await wait(170, g);
  Object.assign(p, { variant: 'flyup', armR: 'none' });
  await wait(90, g);
  p.legs = 'none';
  fx.burst(me.x, me.y, me.s, DUST, 5, 5, 0, 280);
}

// How she flies at u (0..1) of a stretch of n bounds, now: wings beating on the way up, shut on the
// way down. Returns how high the bound lifts her (screen pixels).
export function bounding(me, u, n) {
  const k = (u * n) % 1;
  if (k < 0.6) { me.pose.armR = 'none'; beat(me, clockNow()); }
  else { me.pose.variant = null; me.pose.armR = 'side'; me.bob = 0; }          // (wings shut)
  return Math.sin(Math.PI * k) * RISE * me.s;
}

// Down on her feet, with a flick of her wings and her tail. stayTurned: she doesn't face you again.
export async function landing(g, { stayTurned = false } = {}) {
  const me = g.me, p = me.pose;
  Object.assign(p, { variant: 'flyup', armR: 'none' }); me.bob = 0;
  await wait(100, g);
  Object.assign(p, { variant: null, armR: 'side', legs: 'stand' });
  pulse(me, 'sideSquash');
  fx.burst(me.x, me.y - me.jump, me.s, DUST, 4, 4, 0, 260);
  await animate(260, g, t => { p.tail = 0.45 * Math.sin(Math.PI * t); });
  p.tail = 0;
  if (stayTurned) return;
  setShape(me, 'normal', 'front');
  await wait(150, g);
}

// She stops in the air, turns round and calls: are you coming?
async function lookBack(g, dir) {
  const me = g.me;
  me.pose.armR = 'none';
  setShape(me, 'side', 'side', -dir);
  let called = 0;
  await animate(1150, g, t => {
    beat(me, clockNow());
    if (t > 0.35 + 0.25 * called && called < 2) { called++; chirp(me); }
  });
  setShape(me, 'side', 'side', dir);
  await animate(260, g, () => beat(me, clockNow()));
}

export default {
  label: 'Flies ahead',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    let dir = Math.sign(end.x - me.x) || me.face || 1;
    try {
      await offTheGround(g, dir);
      const x0 = me.x, y0 = me.y, s = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
      const peak = Math.min(y0, end.y) - clamp(dist * 0.08, 2 * s, 9 * s);
      // In one go, or in two with a look back between them.
      const legs = !me.hurry && dist > FAR * s ? [[0, 0.55], [0.55, 1]] : [[0, 1]];
      for (const [from, to] of legs) {
        const n = Math.max(1, Math.round((to - from) * dist / (BOUND * s))), ms = clamp((to - from) * dist / (SPEED * s), 0.55, 5) * (me.hurry ? 500 : 1000);
        const t0 = clockNow();
        for (;;) {
          await tick(g);
          const u = Math.min(1, (clockNow() - t0) / ms), k = lerp(from, to, easeInOut(u));
          end = spotPoint(me, spot) || end;
          // Up over the peak and down onto the spot (a curve bent through it), in bounds.
          const x = lerp(x0, end.x, k), c = 2 * peak - (y0 + end.y) / 2;
          if (Math.abs(x - me.x) > 0.3 && Math.sign(x - me.x) !== dir) { dir = -dir; setShape(me, 'side', 'side', dir); }
          me.x = x;
          me.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y - bounding(me, u, n);
          me.s = Math.round(lerp(s, s1, k));             // (bigger or smaller there: a line of text)
          if (u >= 1) break;
        }
        if (to < 1) { if (chance(0.4)) looseFeather(me, me.x - dir * 3 * s, me.y - 7 * s); await lookBack(g, dir); }
      }
      me.x = end.x; me.y = end.y;
      await landing(g);
    } finally {
      Object.assign(p, { variant: null, legs: 'stand', armR: 'side', tail: 0 });
      me.bob = 0;
    }
  },
};
