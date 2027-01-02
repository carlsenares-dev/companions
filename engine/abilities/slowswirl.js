import { animate, easeInOut, lerp, wait } from '../core.js';
import { standHere } from '../companion.js';
import { blendHex } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { STATE } from './superposition.js';

export default {
  label: 'Slow swirl',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { pace, eyes } = p;
    standHere(me);
    if (!me.anchor) return;
    let amount = 0, turn = 0, spread = 1;
    const wash = { make(under) {
      return Object.assign(Object.create(under), { moves: true, color(tag, c, r, now, ink) {
        const color = under.color(tag, c, r, now, ink), key = tag.slice(1);
        if (!amount || (ink && ink !== '.') || tag[0] !== '@' || !Object.hasOwn(STATE[0], key)) return color;
        const x = c + 0.5, y = r + 6.5;
        const wave = Math.atan2(y, x) + turn - Math.hypot(x, y) * 0.13;
        const mix = (1 + spread * Math.cos(wave)) / 2;
        const a = under.color('@' + STATE[0][key], c, r, now);
        const b = under.color('@' + STATE[1][key], c, r, now);
        return blendHex(color, blendHex(a, b, mix), amount) + color.slice(7);
      } });
    } };
    try {
      p.pace = 0;
      layOver(me, wash);
      await animate(1650, g, t => { amount = easeInOut(t); });
      await animate(5000, g, t => {
        turn = Math.PI * easeInOut(t);
        spread = 1 - 0.72 * Math.sin(Math.PI * t) ** 2;
        if (t > 0.35) p.eyes = 'sleep';
      });
      // For a moment the two colors have traded sides.
      await wait(850, g);
      await animate(1800, g, t => {
        turn = lerp(Math.PI, 2 * Math.PI, easeInOut(t));
        amount = 1 - easeInOut(t);
      });
    } finally {
      takeOff(me, wash);
      Object.assign(p, { pace, eyes });
    }
  },
};
