// How an hourglass gets about: it has no feet, so it tips over its own edge, lies on its side for a moment and comes up on its head.
// That turns it over with every step, so it never runs out on the way. What is left over of a way that no whole step fits into it does
// first, rocking along from corner to corner. Its small jumps turn it over in the air, and so does a click: somebody has to do it.

import { clockNow } from '../clock.js';
import { clamp, easeInOut, lerp, tick, wait } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { ALONG, atAngle, grains, keepsHat, tipped, turnedOver, upright } from './runningsand.js';

const STEP = 1250;                         // ms over its edge and up again
const GIVE = 0.14;                         // how much shorter or longer than ALONG such a step may be
const ROCK = 3.2, ROCKS = 270, TIP = 0.15; // rocking along: its pixels and ms each, and how far it leans (radians)
const DUST = ['#E9E2D8', '#D8CFC2'];

// It falls onto its side and onto its head: slow over the corner, faster down.
const falls = u => { const v = 2 * u - 1; return (u + (1 + Math.sign(v) * v * v) / 2) / 2; };
const turnOf = t => (t < 0.5 ? falls(t * 2) : 1 + falls(t * 2 - 1)) * Math.PI / 2;

// How many whole steps, and how far is left for rocking there. (far: its pixels)
export function stepsFor(far) {
  for (let n = Math.ceil(far / ALONG / (1 - GIVE)); n > 0; n--) if (Math.abs(far / n / ALONG - 1) <= GIVE) return { n, rest: 0, each: far / n };
  const n = Math.floor(far / ALONG);
  return { n, rest: far - n * ALONG, each: ALONG };
}

export default {
  label: 'Tips over',
  async walk(ledge, toX, g) {
    const me = g.me, p = me.pose;
    let q = ledge.geom();
    if (!q) return false;
    let dx = me.x - q.x1;
    const goal = toX - q.x1, dir = Math.sign(goal - dx), quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    if (!dir) return true;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    // (Along its surface, which can move or go meanwhile. each(t, x): x pixels further than where this part began.)
    const part = async (ms, far, each) => {
      const from = dx;
      for (const t0 = clockNow(); ;) {
        await tick(g);
        const t = Math.min(1, (clockNow() - t0) / (ms / quick * (g.tempo ?? 1)));
        q = ledge.geom();
        if (!q) return false;
        dx = from + each(t) * me.s * far;
        me.x = q.x1 + dx; me.y = q.y;
        if (t >= 1) { dx = from + dir * far * me.s; return true; }
      }
    };
    return keepsHat(g, async () => {
      try {
        const { n, rest, each } = stepsFor(Math.abs(goal - dx) / me.s), rocks = Math.ceil(rest / ROCK - 0.05);
        for (let k = 0, side = dir; k < rocks; k++, side = -side) {
          const ok = await part(ROCKS, rest / rocks, t => {
            const a = side * TIP * Math.sin(Math.PI * t), half = side * 5.5;
            Object.assign(me, { rotAround: 'feet', rot: a, jump: half * Math.sin(a) * me.s });
            return dir * t + half * (1 - Math.cos(a)) / (rest / rocks);
          });
          if (!ok) return false;
        }
        for (let k = 0; k < n; k++) {
          const up = grains(me);
          const ok = await part(STEP, each, t => {
            const a = turnOf(t), at = tipped(a);
            atAngle(g, a, dir, up);
            me.jump = (at.high - 7.5) * me.s;
            return dir * at.x / ALONG;
          });
          if (!ok) return false;
          turnedOver(g, up);
          p.eyes = dir > 0 ? 'right' : 'left';
          for (const side of [-1, 1]) fx.emit({ kind: 'square', x: me.x + side * 6 * me.s, y: me.y - 0.5 * me.s, vx: side * 6 * me.s, vy: -3 * me.s, g: 14 * me.s, life: 260, size: 0.7, color: DUST[k % 2], shrink: true });
          await wait(90 / quick, g);
        }
        me.x = (ledge.geom()?.x1 ?? q.x1) + goal;
        return true;
      } finally {
        upright(g);
        p.eyes = 'center';
      }
    });
  },
  // Over in the air, onto a spot or back where it was.
  async hop(target, g, toScale) {
    const me = g.me, end0 = target();
    if (!end0) return false;
    const x0 = me.x, y0 = me.y, s0 = me.s, up = grains(me), far = end0.x - x0, dir = Math.sign(far) || (Math.random() < 0.5 ? -1 : 1);
    const dist = Math.hypot(far, end0.y - y0), high = arcHeight(end0.y - y0, clamp(dist * 0.28, 6 * s0, 12 * s0)), ms = clamp(dist * 1.5, 420, 780) * (g.tempo ?? 1);
    let end = end0;
    return keepsHat(g, async () => {
      try {
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms), a = Math.PI * easeInOut(t);
          end = target() || end;
          me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
          me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
          atAngle(g, a, dir, up);
          me.jump = Math.max(4 * high * t * (1 - t), (tipped(a).high - 7.5) * me.s);
          if (t >= 1) break;
        }
        turnedOver(g, up);
        me.x = end.x; me.y = end.y;
        await wait(110, g);
        return true;
      } finally { upright(g); }
    });
  },
};
