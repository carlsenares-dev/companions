import { animate, easeInOut, wait } from '../core.js';
import { setShape } from '../companion.js';
import { blendHex } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { colorsOf } from './obsidianparts.js';

const FACES = { D: -1, d: -0.85, H: -0.5, L: 0, V: 0.3, v: 0.5, M: 0.9 };

export default {
  label: 'Slow facets',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    const shape = { ...me.shape }, { target, view, face } = me;
    const { eyes, blink, sit } = p;
    let amount = 0, light = -1;
    const [shine] = colorsOf(me);
    const gleam = { make(under) {
      return Object.assign(Object.create(under), { moves: true, color(tag, c, r, now, ink) {
        const color = under.color(tag, c, r, now, ink), facet = FACES[tag.slice(1)];
        if ((ink && ink !== '.') || facet === undefined || !/^#[\da-f]{6}$/i.test(color) || !/^#[\da-f]{6}$/i.test(shine)) return color;
        const glow = Math.max(0, 1 - Math.abs(light - facet) * 0.85) ** 2 * amount;
        return blendHex(color, shine, glow * 0.61);
      } });
    } };
    const turn = t => {
      const yaw = Math.sin(2 * Math.PI * t);
      const dir = yaw < 0 ? -1 : 1, k = Math.abs(yaw);
      const profile = k > 0.8;
      setShape(me, profile ? 'side' : 'normal', profile ? 'side' : 'front', dir);
      if (!profile) me.target = { ...me.target, bw: me.shapes.normal.bw - Math.round(k * 3) };
      light = 1.5 * yaw;
    };
    try {
      p.sit = false;
      p.blink = false;
      setShape(me, 'normal', 'front');
      layOver(me, gleam);
      await animate(1050, g, t => { amount = easeInOut(t); light = -1.5 * (1 - t); });
      await animate(7900, g, t => turn(easeInOut(t)));
      p.eyes = 'closed';
      await animate(1400, g, t => { amount = 1 - easeInOut(t); light = t * 1.5; });
      p.eyes = eyes;
      await wait(500, g);
    } finally {
      takeOff(me, gleam);
      Object.assign(p, { eyes, blink, sit });
      Object.assign(me, { target, shape, view, face });
    }
  },
};
