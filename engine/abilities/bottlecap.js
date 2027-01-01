import { animate, wait, easeInOut, clamp } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { blendHex } from '../color.js';
import { capPixels } from './househunt.js';

const mask = ['K...K', 'GGKGG', 'KWKWK', 'KKKKK', 'WWNWW'];

// Turn about the line between the paws, showing the teeth edge on.
function cap(me, now, turn, shine, reflection, shown) {
  const steps = Math.round(3 * Math.abs(turn)), inside = turn < 0;
  const px = capPixels(!steps ? 'side' : inside ? 'inside' : 'top');
  const alpha = Math.round(255 * shown).toString(16).padStart(2, '0');
  // Fold a pair of rows out of sight at a time, keeping both rims.
  const fold = 3 - steps, center = clamp(me.shape.leg + 1, steps + 2, 6);
  const list = [];
  for (const [x, y, ink] of px) {
    if (!steps) {
      list.push([x, y + 2 - center, ink + alpha]);
      continue;
    }
    const row = y + 5;
    if (row && Math.abs(row) <= fold) continue;
    const r = row - Math.sign(row) * fold - center;
    let color = ink;
    if (Math.abs(x) <= 2 && Math.abs(row) <= 2) {
      const light = clamp(1 - Math.abs(x - shine + row * 0.4) / 1.6, 0, 1);
      color = blendHex(color, '#FFFFFF', light * 0.65);
      const ch = mask[row + 2][x + 2];
      if (inside && ch !== '.') color = blendHex(color, me.look.color('@' + ch, x, r, now), reflection);
    }
    list.push([x, r, color + alpha]);
  }
  return list;
}

export default {
  label: 'Bottle cap',
  size: 'small',
  async idle(g) {
    const { me } = g;
    standHere(me);
    if (!me.anchor) return;
    const { pose: p, target, veil } = me, { eyes, armsFront, armL, armR, apart } = p;
    let shown = 0, turn = 0, shine = -5, reflection = 0;
    const hold = k => {
      shown = k;
      me.target.leg = me.shapes.normal.leg + Math.round(5 * k);
      p.armL = p.armR = -0.86 * k;
    };
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      await wait(600, g);
      p.armsFront = true;
      me.veil = (rig, now) => {
        const layers = rig.layers.slice();
        const hand = layers.findIndex(q => (q.limb || q.of)?.kind === 'arm');
        layers.splice(hand < 0 ? layers.length : hand, 0, { px: cap(me, now, turn, shine, reflection, shown) });
        return layers;
      };
      await animate(1300, g, t => {
        hold(easeInOut(t));
        turn = shown;
      });
      await animate(4800, g, t => {
        const rub = Math.sin(3 * Math.PI * t) ** 2;
        p.apart = { L: -Math.round(3 * rub), R: 0, legs: 0 };
        p.armL = -0.86 - 0.54 * rub;
        shine = -5 + 10 * t;
      });
      await animate(1200, g, t => {
        // Bend down a little to look over the rim.
        turn = (1 - 2 * t) * Math.abs(1 - 2 * t);
        me.target.leg = me.shapes.normal.leg + 5 - Math.round(2 * Math.sin(Math.PI * t) ** 2);
        p.armL = p.armR = -0.86 + 0.2 * Math.sin(Math.PI * t);
      });
      await animate(900, g, t => {
        shine = 5 - 10 * t;
        reflection = easeInOut(t);
      });
      await wait(900, g);
      await animate(1300, g, t => {
        hold(1 - easeInOut(t));
        turn = -shown;
        reflection = shown;
      });
    } finally {
      Object.assign(me, { target, veil });
      Object.assign(p, { eyes, armsFront, armL, armR, apart });
    }
  },
};
