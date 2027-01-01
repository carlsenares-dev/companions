import { animate, easeInOut, lerp, wait } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { LETTER, letterProp } from './letters.js';

const PAPER = {
  '#FFFFFF': '#EBD8AE',
  '#C9D6E3': '#B49268',
  '#E5484D': '#A64750',
};
const KEEPSAKE = LETTER.open.map(([c, r, color]) => [c, r, r === 3 ? '#9D7859' : PAPER[color]]);

export default {
  label: 'Old letter',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes } = p, { veil } = me;
    const body = (me.look.design || me.design).body, flap = body.variants.empty.art.slice(0, 3);
    const side = me.view === 'side', mirror = side && me.face < 0;
    let open = 0, out = 0, letter;
    const contact = () => pointOf(me, [side ? 5 : 6, 0]);
    try {
      me.veil = (rig, now) => {
        const layers = veil?.(rig, now) ?? rig.layers;
        if (!open) return layers;
        const hinge = rig.top + 1, flapPixels = [];
        for (let r = 3 - open; r < 3; r++) {
          const y = hinge + r - 3;
          for (let c = 0; c < flap[r].length; c++) {
            const x = c - Math.floor(flap[r].length / 2);
            if (flap[r][c] !== '.' && Math.abs(x + 0.5) <= (rig.R0 - rig.L0 + 1) / 2) {
              flapPixels.push([mirror ? -x - 1 : x, y, y === hinge - 1 ? '@V' : '@L']);
            }
          }
        }
        const opened = layers.map(layer => !layer.px ? layer : { ...layer, px: layer.px.map(cell => {
          const [c, r, tag, ink] = cell;
          return tag === '@L' && r >= rig.top && r < hinge + open ? [c, r, '@B', ink] : cell;
        }) });
        return [...opened, { px: flapPixels }];
      };
      await wait(650, g);
      p.eyes = 'up';
      await animate(1650, g, t => { open = Math.round(3 * easeInOut(t)); });
      letter = letterProp(me, me.x, me.y, 1, () => KEEPSAKE.filter(([, r]) => r < out - 3));
      letter.at = () => {
        const q = contact();
        return { x: q.x, y: q.y + (4 - out) * me.s };
      };
      await animate(1950, g, t => { out = Math.round(lerp(0, 7, easeInOut(t))); });
      for (const gaze of ['left', 'right', 'up']) {
        p.eyes = gaze;
        await wait(1200, g);
      }
      await animate(1950, g, t => { out = Math.round(7 * (1 - easeInOut(t))); });
      await animate(1650, g, t => { open = Math.round(3 * (1 - easeInOut(t))); });
      p.eyes = 'closed';
      await wait(650, g);
    } finally {
      if (letter) props.delete(letter);
      p.eyes = eyes;
      me.veil = veil;
    }
  },
};
