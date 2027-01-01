import { animate, clamp, easeInOut, wait } from '../core.js';
import { blendHex } from '../color.js';
import { colorOf } from '../pixels.js';
import { cursorAway } from './commandline.js';

export default {
  label: 'Clears screen',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes, swap } = p, { veil } = me;
    let wipe = 0, glow = 0, size = 0;
    try {
      await wait(550, g);
      cursorAway(me, true);
      me.veil = (rig, now) => {
        const { look } = me, layers = veil?.(rig, now) ?? rig.layers;
        const matrix = look.key === 'matrix' ? me.design.skins.matrix.colors : null;
        const dark = matrix?.D ?? look.color('@D', 0, 0, now);
        const light = matrix?.C ?? look.color('@C', 0, 0, now);
        const work = Math.max(0, rig.bottom - rig.top);
        const ink = blendHex(dark, light, glow);
        const clean = layers.map(layer => !layer.px ? layer : { ...layer,
          px: layer.px.map(cell => {
            const [c, r, tag, painted] = cell;
            if (tag !== '@P' && !(matrix && tag === '@D')) return cell;
            const covered = clamp(wipe * (work + 2) - (r - rig.top), 0, 1);
            return [c, r, blendHex(colorOf(tag, c, r, now, look, painted), dark, covered)];
          }),
        });
        if (!size) return clean;
        const dressed = me.outfit.body !== 'none', left = me.view === 'side' && me.face < 0;
        const row = dressed ? rig.top + 1 : rig.bottom - 3;
        const col = left ? (dressed ? -rig.L0 - 3 : 1) : (dressed ? rig.L0 + 1 : -4);
        const cursor = [];
        for (let c = 0; c < Math.min(size, dressed ? 2 : 3); c++) {
          cursor.push([col + c, row, dark], [col + c, row + 1, ink], [col + c, row + 2, ink], [col + c, row + 3, dark]);
        }
        return [...clean, { px: cursor }];
      };
      p.eyes = 'down';
      await animate(1650, g, t => {
        wipe = easeInOut(t);
        size = Math.round(t * 3);
        glow = 0.75 * easeInOut(t);
      });
      p.eyes = 'center';
      for (const ms of [750, 1050, 1450]) {
        await animate(ms, g, t => { glow = 0.75 * (1 - easeInOut(t)); });
        await animate(ms, g, t => { glow = 0.75 * easeInOut(t); });
      }
      await animate(1650, g, t => {
        wipe = 1 - easeInOut(t);
        size = Math.round(3 * (1 - t));
        glow = 0.75 * (1 - t);
      });
    } finally {
      Object.assign(p, { eyes, swap });
      me.veil = veil;
    }
  },
};
