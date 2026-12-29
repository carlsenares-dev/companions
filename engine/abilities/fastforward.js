// Fast-forward (Mixtape): the double arrow lights up over it, its reels whirr up to speed, and it
// skips the boring part of the trip: off it shoots in one low arc, leaning into it, a ribbon of its
// tape streaming out behind. It brakes with its heels, and the ribbon is wound back in.

import { wait, animate, tick, lerp, clamp, easeInOut, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { signProp, runReels, drawTape } from './tapereels.js';
import { onTape } from './triptape.js';

const SPEED = 70;                // its pixels a second
const RIBBON = 26;               // how much tape streams out behind it, its pixels

// The ribbon behind it: it comes out of its bottom edge and flutters more the further back it is.
function ribbonProp(me) {
  const path = [], ribbon = { kind: 'taperibbon', owner: me, long: 1, draw(now) {
    const s = me.s, pts = [[me.x, me.y - 3 * s]];
    path.unshift([me.x, me.y - 3 * s]);
    let left = RIBBON * ribbon.long * s;
    for (let i = 1; i < path.length && left > 0; i++) {
      const [x0, y0] = path[i - 1], [x1, y1] = path[i], d = Math.hypot(x1 - x0, y1 - y0);
      if (d < 0.01) continue;
      const parts = Math.ceil(d / (2 * s)), use = Math.min(1, left / d);
      for (let k = 1; k <= parts; k++) {
        const u = use * k / parts, back = RIBBON - (left - d * u) / s, wave = Math.min(1, back / 8) * 2.2 * s * Math.sin(back * 0.55 - now / 45);
        pts.push([lerp(x0, x1, u) - (y1 - y0) / d * wave, lerp(y0, y1, u) + (x1 - x0) / d * wave]);
      }
      left -= d;
    }
    path.length = Math.min(path.length, 240);
    drawTape(me, pts, now);
  } };
  props.add(ribbon);
  return ribbon;
}

export default {
  label: 'Fast forward',
  size: 'medium',
  travel: (spot, g, from) => onTape(g, async () => {
    const me = g.me, p = me.pose, s = me.s, quick = me.hurry ? 1.8 : 1;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1, reels = runReels(g, 4 * dir);
    let sign = signProp(me, 'forward'), ribbon = null;
    try {
      // The reels whirr up; it leans back, one foot out.
      p.eyes = dir > 0 ? 'right' : 'left';
      pulse(me, 'squash');
      await animate(480 / quick, g, t => { reels.rate = dir * lerp(4, 26, t); me.rot = -dir * 0.13 * easeOut(t) + 0.02 * Math.sin(t * 60); });
      props.delete(sign); sign = null;
      reels.stop();
      ribbon = ribbonProp(me);
      fx.burst(me.x - dir * 6 * s, me.y - s, s, ['#E9E2D8', '#D8CFC2'], 6, 7, 0, 300);
      Object.assign(p, { armL: 'down', armR: 'down', legs: 'spread' });
      const x0 = me.x, y0 = me.y, s0 = me.s, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
      const dur = clamp(dist / (SPEED * s0), 0.45, 2.4) * 1000 / quick, lift = clamp(dist * 0.12, 4 * s0, 14 * s0), t0 = clockNow();
      for (;;) {
        await tick(g);
        const t = Math.min(1, (clockNow() - t0) / dur), k = easeInOut(t);
        end = spotPoint(me, spot) || end;
        const top = Math.min(y0, end.y) - lift, c = 2 * top - (y0 + end.y) / 2;
        me.x = lerp(x0, end.x, k);
        me.y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * c + k * k * end.y;
        me.s = Math.round(lerp(s0, s1, k));
        me.rot = lerp(me.rot, dir * 0.26 * Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.35);
        if (t >= 1) break;
      }
      // Heels down, and the tape is wound back in.
      setShape(me, 'normal');
      fx.burst(me.x + dir * 6 * me.s, me.y - me.s, me.s, ['#E9E2D8', '#D8CFC2'], 6, 7, 0, 300);
      p.legs = 'stand';
      await animate(360 / quick, g, t => { me.rot = -dir * 0.14 * Math.sin(Math.PI * Math.min(1, t * 1.6)); ribbon.long = 1 - easeInOut(t); });
      props.delete(ribbon); ribbon = null;
      pulse(me, 'squash');
      Object.assign(p, { armL: 'side', armR: 'side' });
      await wait(140, g);
    } finally {
      reels.stop();
      if (sign) props.delete(sign);
      if (ribbon) props.delete(ribbon);
      me.rot = 0;
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    }
  }, { from, spin: 0.6 }),
};
