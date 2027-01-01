import { animate, wait, easeInOut, clamp, clockNow } from '../core.js';
import { mixHex, blendHex, hexToRgb, rgbToHex } from '../color.js';
import { standHere, setShape } from '../companion.js';
import { trio, homeDx, lookOf, mixLetters, barColor } from './rgbbars.js';
import { endsOf } from './endsof.js';

// Light the middle in its own color, leaving a darker side.
function litColor(c, shade, k, rest) {
  const boost = v => v + Math.min(0.22 * v + 24, (255 - v) * 0.4);
  const full = shade === 1 ? rgbToHex(hexToRgb(c).map(boost)) : mixHex(c, shade === 0 ? 1.5 : 1.12);
  return blendHex(mixHex(c, 1 - 0.2 * rest), full, k) + c.slice(7);
}

export default {
  label: 'Shared glow',
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { target, veil, tint } = me;
    setShape(me, 'normal');
    const lights = trio(me), { bars } = lights;
    const lean = k => {
      for (const b of bars) {
        b.rot = (1 - b.i) * 0.16 * k;
        b.dx = homeDx(me, b.i) + (1 - b.i) * 0.78 * k;
        b.up = Math.ceil(Math.abs(b.rot) * me.s) / me.s;
      }
    };
    const letters = bars.map(b => Object.keys(mixLetters(b.i, 'white')));
    const light = (levels, rest) => {
      const look = lookOf(me), now = clockNow(), colors = new Map();
      for (const b of bars) {
        b.light = levels[b.i];
        letters[b.i].forEach((key, shade) => {
          const c = look.color('@' + key, 0, 0, now);
          if (c?.startsWith('#')) colors.set(c, litColor(c, shade, b.light, rest));
        });
      }
      me.tint = c => {
        const lit = colors.get(c) ?? c;
        return tint ? tint(lit) : lit;
      };
    };
    try {
      // The middle one keeps the hat.
      me.alpha = lights.alpha;
      me.veil = (rig, now) => {
        const px = rig.px.filter(([, y]) => y < rig.top), room = endsOf(me);
        if (room) for (const b of bars) {
          if (!b.light) continue;
          const color = barColor(lookOf(me), b.i, now);
          if (!color?.startsWith('#')) continue;
          for (let i = -4; i < 4; i++) {
            const x = homeDx(me, b.i) + i, at = me.x + x * me.s;
            if (at < room.x1 || at + me.s > room.x2) continue;
            const a = Math.round(45 * (4.5 - Math.abs(i + 0.5)) * b.light);
            px.push([x, -1, color.slice(0, 7) + a.toString(16).padStart(2, '0')]);
          }
        }
        return [{ px }];
      };
      await animate(1700, g, t => lean(easeInOut(t)));
      for (const b of bars) b.eyes = 'shut';
      await animate(7400, g, t => {
        // Left to right and back, one bar every sixth of the way.
        const at = 2 - Math.abs(6 * t - 3);
        light(bars.map(b => easeInOut(clamp(1 - Math.abs(at - b.i), 0, 1))), easeInOut(clamp(at + 1, 0, 1)));
      });
      // For a breath all three keep the light.
      await animate(1900, g, t => light(bars.map(() => Math.sin(Math.PI * t) ** 2), 0));
      await wait(450, g);
      for (const b of bars) b.eyes = 'open';
      await animate(1500, g, t => lean(1 - easeInOut(t)));
    } finally {
      lights.end();
      Object.assign(me, { target, veil, tint });
    }
  },
};
