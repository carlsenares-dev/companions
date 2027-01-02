// A pigeon's wings (Coo). They clap together over her back as she takes off, which is most of the noise a
// pigeon makes, and now and then a feather comes loose. Then she's quite a good flier: over in a curve, and down on
// outspread wings. Short hops go this way too.
//
// Her design has the wingbeat as looks: "up", "out" and "down" seen from the front, "up" and "down" from the
// side. The rest of this file is what her other moves share: the beat, the feathers, how high there is room.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { ceiling } from '../world.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { turnTo } from './jump.js';

const BEAT = 230;                          // ms a wingbeat, up, out, down and out again
const FRONT = ['up', 'out', 'down', 'out'];
const DUST = ['#E9E2D8', '#D8CFC2'];

// Her wings now, beating.
export function beat(me, now = clockNow(), ms = BEAT) {
  const k = (now % ms) / ms;
  return me.view === 'side' ? (k < 0.5 ? 'up' : 'down') : FRONT[Math.floor(k * 4)];
}

// A feather she lost at (x, y), rocking down.
export function feather(me, x, y, s = me.s) {
  const [light, mid, dark] = ['b', 'W', 'K'].map(k => me.look.color('@' + k, 0, 0, clockNow())), left = Math.random() < 0.5;
  const art = [[1, 0, light], [0, 1, light], [1, 1, mid], [0, 2, mid], [1, 2, mid], [0, 3, dark]].map(([c, r, t]) => [left ? 1 - c : c, r, t]);
  fx.emit({ kind: 'sprite', art, x, y, vx: rand(-4, 4) * s, vy: rand(4, 7) * s, life: rand(1100, 1700), scale: Math.max(1, Math.round(s * 0.6)), wobble: true, fade: 1 });
}
export function feathers(me, n, x = me.x, y = me.y - me.jump) {
  for (let i = 0; i < n; i++) feather(me, x + rand(-7, 7) * me.s, y - rand(3, 11) * me.s);
}

// Clap: two short strokes over her back where her wings meet.
export function clap(me) {
  const s = me.s, y = me.y - me.jump - 15 * s;
  for (const [dx, dy] of [[-4, -1], [0, -3], [4, -1]]) {
    for (let i = 0; i < 2; i++) fx.emit({ kind: 'square', x: me.x + dx * s * (1 + i * 0.35), y: y + dy * s * (1 + i * 0.5), vx: dx * 2 * s, vy: dy * 2 * s, life: 220, size: 0.55, color: '#FFFFFF', fade: 0.9 });
  }
}

// How high she can go straight up from here without leaving the screen (screen pixels), at most `most` of hers.
export const headroom = (me, most) => clamp(me.y - (ceiling() ?? 0) - (me.shapes.normal.bh + me.shapes.normal.leg + 5) * me.s, 0, most * me.s);

export default {
  label: 'Claps wings',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s0 = me.s, x0 = me.x, y0 = me.y, s1 = spotScale(me, spot);
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - x0) || me.face || 1, dist = Math.hypot(end.x - x0, end.y - y0);
    turnTo(me, dir);
    p.eyes = 'center';
    pulse(me, 'sideSquash');
    await wait(120, g);
    turnTo(me, dir);
    clap(me);
    feathers(me, 3);
    fx.burst(x0, y0, s0, DUST, 6, 7, 0, 320);
    try {
      // Up over the higher end, and down in a long curve.
      const peak = () => Math.max(Math.min(y0, end.y) - clamp(dist * 0.14, 6 * s0, 22 * s0), (ceiling() ?? 0) + 20 * s0);
      me.rotAround = 'center';
      p.legs = 'none';
      await animate(clamp(dist / (46 * s0), 0.6, 4.2) * (me.hurry ? 600 : 1000), g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), c = 2 * peak() - (y0 + end.y) / 2, before = me.y;
        me.x = lerp(x0, end.x, k);
        me.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y;
        me.s = Math.round(lerp(s0, s1, k));
        // Climbing she beats fast and her beak goes up; coming down she holds her wings out for most of it.
        const now = clockNow(), sinking = me.y > before;
        p.variant = sinking && k < 0.86 && now % 900 > 380 ? 'up' : beat(me, now, sinking ? 260 : 170);
        me.rot = dir * clamp((me.y - before) / (s0 * 5), -0.22, 0.12) * Math.min(1, (1 - t) * 6);
        me.bob = t < 1 ? Math.round(Math.sin(now / 60) * 0.4 * me.s) : 0;
      });
    } finally { Object.assign(p, { variant: null, legs: 'stand' }); Object.assign(me, { rot: 0, rotAround: 'feet', bob: 0 }); }
    pulse(me, 'sideSquash');
    clap(me);
    fx.burst(me.x, me.y, me.s, DUST, 5, 5, 0, 260);
    await wait(140, g);
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
  async hop(target, g, toScale = g.me.s) {
    const me = g.me, p = me.pose, s0 = me.s;
    let end = target();
    if (!end) return false;
    const dir = Math.abs(end.x - me.x) > 2 * s0 ? Math.sign(end.x - me.x) : 0, dist = Math.hypot(end.x - me.x, end.y - me.y);
    turnTo(me, dir);
    pulse(me, dir ? 'sideSquash' : 'squash');
    await wait(90, g);
    turnTo(me, dir);
    clap(me);
    try {
      const x0 = me.x, y0 = me.y, over = arcHeight(end.y - y0, clamp(dist * 0.25, 3 * s0, 9 * s0));
      await animate(clamp(dist * 1.7, 340, 760), g, t => {
        end = target() || end;
        me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
        me.jump = 4 * over * t * (1 - t);
        me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
        p.variant = beat(me);
      });
    } finally { p.variant = null; me.jump = 0; }
    pulse(me, dir ? 'sideSquash' : 'squash');
    fx.burst(me.x, me.y, me.s, DUST, 3, 4, 0, 240);
    setShape(me, 'normal', 'front');
    await wait(110, g);
    return true;
  },
};
