// A messenger's quick, springy walk and low, very fast flight on his winged sandals. Upright in
// profile, cloak streaming behind him, ankle wings beating; he brakes and lands on his toes.
import { clockNow } from '../clock.js';
import { wait, clamp, lerp } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { bobWalk } from './patter.js';
import { flyAt, wingbeat } from './wingflight.js';
import { sandalWings, sandalTrail } from './hermesparts.js';
import { sparkle } from './starlight.js';

export default {
  label: 'Winged shoes',
  size: 'medium',
  quick: true,                                  // (off its place within half a second: getaway.js)
  walk(ledge, toX, g, opts) {
    if (Math.abs(toX - g.me.x) < 0.5) return !!ledge.geom();
    return bobWalk(ledge, toX, g, opts, 0.65);
  },
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || me.face || 1;
    const ms = clamp(Math.hypot(end.x - me.x, end.y - me.y) / (125 * s0) * 1000, 340, 2800) / (me.hurry ? 1.5 : 1);
    setShape(me, 'side', 'side', dir);
    Object.assign(p, { eyes: dir > 0 ? 'right' : 'left', legs: 'stand', armL: 'side', armR: 'side' });
    const wings = sandalWings(me);
    try {
      await wait(130, g);
      sparkle(me, me.x, me.y - s0, 4, 3);
      me.rot = dir * 0.045;
      const t0 = clockNow();
      await flyAt(g, () => {
        const t = clamp((clockNow() - t0) / (ms * (g.tempo ?? 1)), 0, 1);
        end = spotPoint(me, spot) || end;
        me.s = Math.round(lerp(s0, s1, t));
        sandalTrail(me);
        return end;
      }, ms, { lift: 3 });
      me.s = s1;
      me.rot = 0;
      sparkle(me, me.x, me.y - me.s, 4, 3);
      await wait(110, g);
    } finally {
      props.delete(wings);
      wingbeat(me, false);
      me.rot = 0; me.bob = 0;
      Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
