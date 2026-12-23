// Its way of going far: it goes off. The lamp on its head blinks faster and faster, it looks up at it, there's nothing to be done, and
// then it's on its way, head over spikes, with a trail of smoke. It arrives a little singed, and blushes.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, isCurrent } from '../core.js';
import { setShape, spotPoint, spotScale, pulse, groundLift } from '../companion.js';
import { props } from '../stage.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { fuse, lamp } from './tiles.js';
import { kaboom, smoulder } from './kaboom.js';

export default {
  label: 'Goes off, and lands over there',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot);
    let end = spotPoint(me, spot), bang = null;
    if (!end) return;
    const from = placeOn(start, me.x, me.y), dir = Math.sign(end.x - me.x) || 1;
    try {
      setShape(me, 'normal', 'front');
      me.rotAround = 'feet';
      await settingOff(g, start, from, async g => {
        lamp(me, true); await wait(140, g); lamp(me, false); await wait(260, g);
        p.eyes = 'up'; p.variant = 'oh';
        await fuse(g, 900, { each: t => { me.rot = 0.05 * t * Math.sin(clockNow() / 14); if (t > 0.6) p.eyes = 'closed'; } });
        me.rot = 0; pulse(me, 'squash');
        await wait(90, g);
      });
      const a = { x: me.x, y: me.y };
      bang = kaboom(me, () => ({ x: a.x, y: a.y - 3 * s0 }), { size: 15, ground: () => a.y });
      const far = Math.hypot(end.x - a.x, end.y - a.y) / s0, ms = clamp(far * 11, 750, 1700), lift = clamp(far * 0.32, 16, 38) * s0, turns = dir * 2 * Math.PI * (far > 60 ? 2 : 1);
      me.rotAround = 'center'; p.eyes = 'wide';
      let next = 0;
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const k = 1 - (1 - t) ** 1.15;
        me.s = Math.round(lerp(s0, s1, t));
        me.x = lerp(a.x, end.x, k); me.y = lerp(a.y, end.y, k) - lift * 4 * k * (1 - k);
        me.rot = turns * k;
        if (clockNow() > next) { next = clockNow() + 45; smoulder(me); }
      });
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      const there = onSpot(g, spot);
      pulse(me, 'squash');
      // One small hop more, over a spike.
      await animate(300, there, t => { me.rot = dir * Math.PI / 4 * Math.sin(t * Math.PI); me.jump = groundLift(me, me.rot) * s1 + 2.5 * s1 * 4 * t * (1 - t); });
      Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
      lamp(me, false);
      p.eyes = 'closed'; p.variant = 'asleep';
      for (let k = 0; k < 3; k++) { smoulder(me); await wait(120, there); }
      p.variant = 'blush'; p.eyes = 'left'; await wait(340, there); p.eyes = 'right'; await wait(340, there);
      p.eyes = 'down'; smoulder(me); await wait(420, there);
    } finally {
      if (bang) props.delete(bang);
      lamp(me, false);
      if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' }); Object.assign(p, { variant: null, eyes: 'center' }); }
    }
  },
};
