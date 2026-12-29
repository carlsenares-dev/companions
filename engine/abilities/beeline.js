// Getting about like a bee, a dotted line behind her all the way: near by she bumbles over, up and
// down. Anywhere far she makes a beeline: a loop the loop to get going, a little way back, and then
// dead straight there, quick as anything, with a small loop at the end before she settles.

import { wait, animate, lerp, clamp, easeInOut, easeOut } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { turnTo } from './jump.js';
import { calmly } from '../travel.js';
import { trailProp, loop } from './buzztrail.js';

const FAR = 34;                      // from how far on it's a beeline, her pixels
const LOOPS = [8, 4];                // half as high as the loop is that gets her going, and the one at the end, her pixels

export default {
  label: 'Bee flight',
  size: 'big',
  // (For whoever has to know how much room she needs besides: engine/weather/builders.js.)
  loops: LOOPS,
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s, quick = me.hurry ? 0.55 : 1;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0) / s, dir = Math.sign(end.x - x0) || me.face || 1, s1 = spotScale(me, spot);
    if (dist < 0.5) return;
    turnTo(me, dir);
    p.pace = 1.4;
    const trail = trailProp(me);
    try {
      if (dist < FAR || calmly(me, dist * s)) {
        const humps = Math.max(1, Math.round(dist / 11));
        me.rotAround = 'center';
        await animate(clamp(dist * 40, 350, 1300) * quick, g, t => {
          end = spotPoint(me, spot) || end;
          me.x = lerp(x0, end.x, easeInOut(t));
          me.y = lerp(y0, end.y, t);
          me.jump = 3 * s * Math.abs(Math.sin(t * Math.PI * humps));
          me.rot = dir * 0.16 * Math.sin(t * Math.PI * 2 * humps);
          me.s = Math.round(lerp(s, s1, clamp((t - 0.35) / 0.3, 0, 1)));
        });
      } else {
        await loop(g, dir, { r: LOOPS[0], ms: 640 * quick });
        // Back a little, and off.
        me.rotAround = 'center';
        await animate(170 * quick, g, t => { me.x = x0 - dir * 4 * s * easeOut(t); me.jump = 2 * s * t; me.rot = -dir * 0.12 * t; });
        end = spotPoint(me, spot) || end;
        const from = { x: me.x, y: me.y, up: me.jump }, tilt = dir * clamp(Math.atan2(end.y - y0, Math.abs(end.x - x0)), -0.7, 0.6);
        await animate(clamp(dist * 9, 380, 1250) * quick, g, t => {
          end = spotPoint(me, spot) || end;
          const k = t * t * (3 - 2 * t);
          me.x = lerp(from.x, end.x, k);
          me.y = lerp(from.y, end.y, k);
          me.jump = from.up * (1 - k);
          me.rot = tilt * Math.min(1, t * 6, (1 - t) * 6);
          me.s = Math.round(lerp(s, s1, clamp((t - 0.35) / 0.3, 0, 1)));
        });
        me.rot = 0;
        await loop(g, dir, { r: LOOPS[1], ms: 400 * quick });
      }
      Object.assign(me, { x: end.x, y: end.y });
    } finally {
      trail.stop();
      p.pace = 1;
      Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
