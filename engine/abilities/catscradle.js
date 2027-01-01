import { animate, wait, easeInOut, lerp } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { linePx } from '../pixels.js';
import { blendHex } from '../color.js';
import { SILK, SHADE } from './webthread.js';

const thread = blendHex(SILK, '#4CCBFF', 0.54);
const underside = blendHex(SHADE, '#303084', 0.75);

// He hooks the loop on two toes, then pulls the crossing apart.
function cradle(rig, drop, open) {
  const px = [];
  const join = (a, b) => px.push(...linePx(...a, ...b, thread));
  for (const sign of [-1, 1]) {
    const hand = rig.hand[sign < 0 ? 'L' : 'R'];
    const toe = [Math.round(lerp(hand[0], sign * 8, drop)), Math.round(lerp(hand[1], -2, drop))];
    const waist = [sign * Math.round(5 * open), Math.round(lerp(hand[1] + 2, -6, drop))];
    join(hand, waist);
    if (drop) join(toe, waist);
    if (open) {
      join(waist, [0, -6 - Math.round(3 * open)]);
      join(waist, [0, -6 + Math.round(4 * open)]);
    }
  }
  return [...px.map(([x, y]) => [x, y + 1, underside]), ...px];
}

export default {
  label: "Cat's cradle",
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { pose: p, target, jump, veil } = me, { eyes, armL, armR } = p;
    let drop = 0, open = 0, shown = 0;
    const raise = k => {
      me.target.leg = me.shapes.normal.leg + Math.round(2 * k);
      p.armL = p.armR = 1.2 * k;
    };
    const stretch = k => {
      drop = k;
      p.armL = p.armR = 1.2 + 1.15 * k;
    };
    try {
      setShape(me, 'normal');
      me.jump = Math.round(0.35 * me.s);
      p.eyes = 'down';
      me.veil = rig => {
        if (!shown) return rig.layers;
        const alpha = Math.round(255 * shown).toString(16).padStart(2, '0');
        const px = cradle(rig, drop, open).map(([x, y, color]) => [x, y, color + alpha]);
        return [...rig.layers, { px }];
      };
      await animate(950, g, t => raise(easeInOut(t)));
      await animate(1200, g, t => { shown = easeInOut(t); });
      await animate(1400, g, t => stretch(easeInOut(t)));
      await wait(600, g);
      for (let i = 0; i < 2; i++) {
        await animate(2100, g, t => {
          open = easeInOut(Math.min(1, 3 * Math.min(t, 1 - t)));
          p.armL = p.armR = 2.35 - 0.85 * open;
        });
      }
      await wait(600, g);
      await animate(1400, g, t => stretch(1 - easeInOut(t)));
      await animate(1100, g, t => { shown = 1 - easeInOut(t); raise(shown); });
    } finally {
      Object.assign(p, { eyes, armL, armR });
      Object.assign(me, { target, jump, veil });
    }
  },
};
