import { animate, wait } from '../core.js';
import { blendHex } from '../color.js';
import { layOver, takeOff } from '../look-over.js';

export default {
  label: 'Heart pulse',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { pace, eyes } = p, { jump, steady } = me;
    let glow = 0;
    const heart = { make(own) {
      return Object.assign(Object.create(own), { moves: true, color(tag, c, r, now, ink) {
        const color = own.color(tag, c, r, now, ink);
        if ((ink && ink !== '.') || !/^#[\da-f]{6}$/i.test(color)) return color;
        if (tag === '@g') return blendHex(color, own.color('@G', c, r, now), glow);
        if (tag === '@f') return blendHex(color, own.color('@g', c, r, now), glow * 0.6);
        return color;
      } });
    } };
    try {
      layOver(me, heart);
      const high = Math.min(3, Math.max(0, Math.floor((me.bbox?.t ?? 0) / me.s)));
      me.steady = true;
      p.pace = 0;
      await wait(600, g);
      for (const [ms, lift] of [[2500, high], [2500, high], [1900, Math.min(2, high)], [1500, Math.min(1, high)]]) {
        await animate(ms, g, t => {
          glow = Math.sin(Math.PI * t) ** 2;
          me.jump = jump + Math.round(lift * glow) * me.s;
        });
      }
      p.eyes = 'closed';
      await wait(850, g);
    } finally {
      takeOff(me, heart);
      Object.assign(p, { pace, eyes });
      Object.assign(me, { jump, steady });
    }
  },
};
