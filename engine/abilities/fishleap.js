// The far leap (Marigold): she jumps out of the bowl, up in a high arc and across, swimming all the way, sure that
// there'll be water where she comes down. The bowl stands there empty for a moment. Then it hurries after her, as fast
// as a bowl can, overshoots, hurries back and is under her just in time. Splash. She has noticed nothing.
//
// The bowl and her by herself: bowlroll.js.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand, pick, easeInOut, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { ceiling } from '../world.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { turnTo } from './jump.js';
import { drops } from './water.js';
import { waterIn, turned, upright, fishProp, neckOf, slosh } from './bowlroll.js';

const DUST = ['#E9E2D8', '#D8CFC2'];
const LATE = 0.2, THERE = 0.8, BACK = 0.93;     // when the bowl sets off, is there (too far), and is under her

export default {
  label: 'Leaps ahead, and the bowl catches up',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s0 = me.s, x0 = me.x, y0 = me.y, s1 = spotScale(me, spot), water = waterIn(me);
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - x0) || me.face || 1, dist = Math.hypot(end.x - x0, end.y - y0), along = from && from.id === baseOf(spot).id;
    let fish = null;
    turnTo(me, dir);
    p.eyes = 'center';
    try {
      // Up to the opening, a wiggle, and off.
      await animate(420, g, () => { p.variant = 'upright' + (1 + Math.floor(clockNow() / 90) % 2); });
      const a = neckOf(me), high = me.design.body.art.length;
      p.variant = 'empty';
      fish = fishProp(me, { x: a.x, y: a.y, dir, every: 90 });
      drops(me, a.x, a.y, water, { n: 9, speed: 26, up: 0.9 });
      const b = () => ({ x: end.x, y: end.y - high * s1 });
      const over = Math.max(4 * s0, Math.min(arcHeight(b().y - a.y, clamp(dist * 0.24, 16 * s0, 40 * s0)), Math.min(a.y, b().y) - (ceiling() ?? 0) - 7 * s0 + Math.abs(a.y - b().y) / 2));
      const turns = Math.max(1, Math.round(Math.abs(end.x - x0) / (2 * Math.PI * me.design.body.level.at[0] * s0))), hop = arcHeight(end.y - y0, clamp(dist * 0.1, 5 * s0, 16 * s0));
      let landed = false, was = { x: a.x, y: a.y };
      await animate(clamp(dist / (40 * s0), 1.7, 3.6) * (me.hurry ? 650 : 1000), g, t => {
        end = spotPoint(me, spot) || end;
        // She: out over the top, slowly, nose along her way.
        const q = b(), x = lerp(a.x, q.x, t), y = lerp(a.y, q.y, t) - 4 * over * t * (1 - t);
        fish.s = Math.round(lerp(s0, s1, t));
        const slope = Math.atan2(y - was.y, (x - was.x) * dir || 1e-6);
        if (t > 0.02) fish.angle = dir * clamp(slope, -1.25, 1.25);
        fish.x = x; fish.y = y; was = { x, y };
        if (Math.random() < 0.35) fx.emit({ kind: 'square', x: x - dir * 4 * me.s, y: y + rand(-2, 2) * me.s, vx: 0, vy: rand(0, 5) * me.s, g: 60 * me.s, life: 420, size: 0.55, color: pick(water.slice(0, 3)), fade: 1 });
        // The bowl: nothing, a look about, and after her.
        if (t < LATE) { turned(me, 0.09 * Math.sin(t / LATE * 5 * Math.PI) * Math.min(1, t / LATE * 2)); return; }
        const k = clamp((t - LATE) / (THERE - LATE), 0, 1), e = along ? easeInOut(k) : k, far = end.x + dir * 3 * s1;
        me.s = Math.round(lerp(s0, s1, clamp((k - 0.35) / 0.3, 0, 1)));
        me.x = lerp(x0, far, e); me.y = lerp(y0, end.y, e);
        p.variant = k < 1 ? 'spun' : 'empty';
        turned(me, dir * 2 * Math.PI * turns * e);
        if (!along) me.jump = Math.max(me.jump, 4 * hop * k * (1 - k));
        if (k < 1) return;
        if (!landed) { landed = true; fx.burst(me.x, me.y, me.s, DUST, 6, 6, 0, 320); }
        const r = easeOut(clamp((t - THERE) / (BACK - THERE), 0, 1));
        me.x = lerp(far, end.x, r);
        turned(me, -dir * 0.16 * Math.sin(Math.PI * r));
      });
      props.delete(fish); fish = null;
      upright(me);
      me.x = end.x; me.y = end.y;
      const n = neckOf(me);
      drops(me, n.x, n.y, water, { n: 16, speed: 34, up: 0.85, life: 760 });
      p.variant = 'upright1';
      await wait(90, g);
      await slosh(g);
      await slosh(g);
    } finally {
      if (fish) props.delete(fish);
      upright(me);
      p.variant = null;
    }
    setShape(me, 'normal', 'front');
    await wait(260, g);
  },
};
