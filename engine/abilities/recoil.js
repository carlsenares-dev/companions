// Its way of going far: it turns its back on where it wants to go, gets a fright, and screams, and the scream pushes it off
// backwards, all the way. Up there it notices that it is flying. That's another fright, and another push.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, easeInOut, isCurrent } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { ringsProp, skyProp } from './skywaves.js';

export default {
  label: 'Scream flight',
  size: 'big',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot);
    let end = spotPoint(me, spot);
    if (!end) return;
    const from = placeOn(start, me.x, me.y), dir = Math.sign(end.x - me.x) || 1;
    let rings = null, sky = null;
    try {
      // It looks away from there. All is well. Then something is behind it.
      setShape(me, 'side', 'side', -dir);
      p.variant = 'calm'; p.eyes = 'center';
      await settingOff(g, start, from, async g => {
        await wait(420, g);
        p.eyes = 'wide'; pulse(me, 'sideSquash');
        await wait(260, g);
        p.variant = 'loud'; p.pace = 4;
        rings = ringsProp(me, { dir: -dir, far: 26 });
        sky = skyProp(me, { wide: 18, tall: 13 });
        me.rotAround = 'feet';
        await animate(420, g, t => { me.rot = dir * 0.2 * t + 0.03 * Math.sin(clockNow() / 19); sky.big = Math.min(0.8, t); });
      });
      const a = { x: me.x, y: me.y }, far = Math.hypot(end.x - a.x, end.y - a.y) / s0, ms = clamp(far * 17, 950, 2300);
      me.rotAround = 'center'; sky.air = true;
      const lift = (clamp(far * 0.2, 9, 22) + (end.y > a.y ? 3 : 0)) * s0;
      let r0 = me.rot, second = false;
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        // Off with the first push, slower toward the top, and off again with the second.
        const k = t < 0.5 ? 0.5 * (1 - (1 - 2 * t) ** 1.6) : 0.5 + 0.5 * (2 * t - 1) ** 1.35;
        me.s = Math.round(lerp(s0, s1, t));
        me.x = lerp(a.x, end.x, k); me.y = lerp(a.y, end.y, k) - lift * 4 * k * (1 - k);
        me.rot = r0 + dir * (0.28 * Math.sin(t * Math.PI) + 0.04 * Math.sin(clockNow() / 26));
        const quiet = t > 0.3 && t < 0.52;
        rings.on = !quiet && t < 0.86;
        p.variant = quiet ? 'calm' : 'loud';
        if (quiet) p.eyes = t > 0.4 ? 'down' : 'center'; else p.eyes = 'wide';
        sky.big = quiet ? lerp(0.75, 0.25, (t - 0.3) / 0.22) : t < 0.3 ? 0.8 : clamp(0.25 + (t - 0.52) * 5, 0, 0.85) * (t > 0.86 ? (1 - t) / 0.14 : 1);
        sky.fast = quiet ? 1 : 5;
        if (!second && t >= 0.52) { second = true; fx.puff(me.x - dir * 6 * me.s, me.y - 7 * me.s, me.s); r0 = 0.05 * dir; }
      });
      rings.on = false;
      Object.assign(me, { x: end.x, y: end.y, s: s1 });
      const there = onSpot(g, spot);
      props.delete(sky); sky = null;
      me.rotAround = 'feet';
      fx.puff(me.x, me.y, s1); pulse(me, 'sideSquash');
      p.variant = 'calm'; p.pace = 1;
      const r = me.rot;
      await animate(420, there, t => { me.rot = (r + dir * 0.18) * Math.cos(t * 9) * (1 - easeInOut(t)); });
      me.rot = 0;
      setShape(me, 'normal', 'front');
      p.variant = 'mute'; p.eyes = 'left'; await wait(300, there); p.eyes = 'right'; await wait(300, there);
      p.variant = null; p.eyes = 'center'; await wait(160, there);
    } finally {
      if (rings) rings.on = false;
      if (sky) props.delete(sky);
      if (isCurrent(g)) { Object.assign(me, { rot: 0, rotAround: 'feet' }); Object.assign(p, { variant: null, eyes: 'center', pace: 1 }); setShape(me, 'normal', 'front'); }
      else if (rings) props.delete(rings);
    }
  },
};
