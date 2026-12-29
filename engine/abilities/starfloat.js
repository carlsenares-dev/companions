// Floating along, a little star's way of going anywhere (Spark): it turns a little toward where it's
// going, upright, and drifts there in a gentle arc, bobbing softly and leaning into it, and leaves a
// few specks of sparkle behind it that twinkle and fade. A little way it just drifts over, facing
// you. It goes everywhere like this, even a step along its own surface ("walk": "none").
//
// floatTo is the float itself, for its other moves (coming down, shooting off, its idle moves).

import { clockNow } from '../clock.js';
import { tick, clamp, lerp, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { speck, middleOf } from './twinkle.js';

const SPEED = 16;                // its pixels per second (a shuffle is 12)
const WAVE = 1.5;                // how far it rises and dips on the way (its pixels)
const LEAN = 0.06;               // how far it leans into the way it goes (radians)
const SHORT = 8;                 // a way shorter than this (its pixels) it drifts, facing you
const EVERY = 150;               // ms between the specks it leaves behind

export async function floatTo(g, spot) {
  const me = g.me, p = me.pose;
  let end = spotPoint(me, spot);
  if (!end) return;
  const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y;
  const dist = Math.hypot(end.x - x0, end.y - y0), dir = Math.sign(end.x - x0) || 1, turned = Math.abs(end.x - x0) > SHORT * s0;
  if (turned) setShape(me, 'side', 'side', dir); else setShape(me, 'normal', 'front');
  p.eyes = turned ? 'center' : end.y < y0 ? 'up' : dir > 0 ? 'right' : 'left';
  const dur = clamp(dist / (SPEED * s0), 0.5, 8) * (me.hurry ? 500 : 1000);
  const lift = Math.min(7 * s0, dist * 0.1), waves = Math.max(1, Math.round(dist / (32 * s0)));
  const t0 = clockNow();
  let next = 0;
  try {
    for (;;) {
      await tick(g);
      const now = clockNow(), t = Math.min(1, (now - t0) / dur), k = easeInOut(t);
      end = spotPoint(me, spot) || end;
      me.x = lerp(x0, end.x, k);
      me.y = lerp(y0, end.y, k) - Math.sin(Math.PI * t) * lift;               // a gentle arc
      me.bob = Math.round(Math.sin(2 * Math.PI * waves * t) * Math.sin(Math.PI * t) * WAVE * me.s);
      me.s = Math.round(lerp(s0, s1, clamp((t - 0.35) / 0.3, 0, 1)));
      me.rot = turned ? dir * LEAN * Math.sin(Math.PI * t) : 0;
      if (dist > 4 * s0 && now > next) {
        next = now + EVERY;
        const m = middleOf(me);
        speck(me, m.x - dir * 5 * me.s, m.y + 2 * me.s, { vx: -dir * 3 * me.s, vy: 2 * me.s });
      }
      if (t >= 1) break;
    }
  } finally {
    Object.assign(me, { bob: 0, rot: 0 });
  }
  setShape(me, 'normal', 'front');
  p.eyes = 'center';
}

export default {
  label: 'Floats along',
  size: 'medium',
  travel: (spot, g) => floatTo(g, spot),
};
