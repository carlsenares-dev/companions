// Her way of getting far: through another picture. She jumps up on the wall, and hangs there as the painting she is. Then she turns,
// and walks off, out of the picture. Somewhere else hangs another one, with nobody in it. In she comes from the side, sits down
// in the middle, folds her hands, and jumps off the wall with it. The one she left falls down.

import { wait, animate, lerp, easeInOut, isCurrent } from '../core.js';
import { setShape, snapShape, spotPoint, spotScale, pulse } from '../companion.js';
import { goalOrShow } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { pictureProp, hangUp, takeDown, highAt, FRAME, UNDER } from './monaparts.js';

const OUT = 14;                  // so far aside she's out of the picture (her pixels)

export default {
  label: 'Walks out of one picture and into another',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot);
    let end = spotPoint(me, spot);
    if (!end) return;
    const from = placeOn(start, me.x, me.y), dir = Math.sign(end.x - me.x) || 1, high = highAt(me.y, s0);
    let wall = null, left = null, next = null;
    try {
      p.variant = null;
      await settingOff(g, start, from, async g => {
        wall = await hangUp(g);
        await wait(380, g);
        // Now she's only paint, and so she can walk about in there.
        left = pictureProp(me, () => { const q = from(); return { x: q.x, y: q.y - (high + UNDER) * s0, s: s0 }; }, { nail: 1, her: { dx: 0, face: dir } });
        me.alpha = 0;
        await animate(620, g, t => { left.her = { view: t > 0.12 ? 'side' : 'front', face: dir, dx: Math.round(dir * OUT * Math.max(0, (t - 0.15) / 0.85)), dy: Math.floor(t * 12) % 2 ? -0.5 : 0 }; });
      });
      takeDown(me, wall); wall = null;
      left.her = null;
      setShape(me, 'normal', 'front'); snapShape(me);
      me.s = s1;
      // Out of sight she's already where she's going, wherever that is just now.
      const there = (ms, each = () => {}) => animate(ms, g, t => { const q = goalOrShow(me, spot); if (q) { end = q; me.x = q.x; me.y = q.y; } each(t); });
      const up = () => highAt(end.y, s1);
      next = pictureProp(me, () => ({ x: end.x, y: end.y - (up() + UNDER) * s1, s: s1 }), { alpha: 0 });
      fx.star(end.x, end.y - (up() + UNDER + FRAME + 3) * s1, 380);
      await there(420, t => { next.nail = 1; next.alpha = Math.min(1, t * 4); next.tilt = 0.16 * Math.cos(t * 9) * (1 - t); });
      next.tilt = 0;
      // (The one she left comes off its nail.)
      await there(620, t => {
        next.her = { view: t < 0.88 ? 'side' : 'front', face: dir, dx: Math.round(-dir * OUT * Math.max(0, 1 - t / 0.85)), dy: Math.floor(t * 12) % 2 && t < 0.85 ? -0.5 : 0 };
        left.nail = 0; left.tilt = 0.5 * t * dir; left.alpha = 1 - easeInOut(t);
        const q = from(); left.at = () => ({ x: q.x, y: q.y - (high + UNDER) * s0 * (1 - Math.min(1, 2.2 * t * t)), s: s0 });
      });
      props.delete(left); left = null;
      next.her = { dx: 0 };
      await there(420);
      // Off the wall with it.
      const last = onSpot(g, spot);
      Object.assign(me, { x: end.x, y: end.y, jump: up() * s1, alpha: 1 });
      props.delete(next); next = null;
      p.eyes = 'down';
      await animate(200, last, t => { me.jump = lerp(up(), 0, t * t) * s1; });
      me.jump = 0;
      pulse(me, 'squash'); fx.puff(me.x, me.y, s1);
      p.eyes = 'center';
      await wait(220, last);
    } finally {
      for (const o of [wall, left, next]) if (o) props.delete(o);
      takeDown(me, wall);
      me.alpha = 1;
      if (isCurrent(g)) { p.eyes = 'center'; setShape(me, 'normal', 'front'); }
    }
  },
};
