import { animate, easeInOut, wait } from '../core.js';
import { COLS, TRACK } from './percent.js';
import { inkAt, keyShown } from '../ink.js';

export default {
  label: 'Sloshes',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { patch } = p, { veil } = me;
    const body = (me.look.design || me.design).body;
    const side = me.view === 'side' && body.side;
    const art = (me.face < 0 && side?.left?.art) || side?.art || body.art, key = keyShown(body, !side ? 'front' : me.face < 0 ? 'left' : 'side');

    let hatDown = 0;
    function surface(dropped, depth, lean) {
      hatDown = Math.round(dropped * 6 / 5);
      const rows = art.slice(0, 5).map((_, r) => art[r - dropped] ?? '.'.repeat(art[0].length));
      const inks = rows.map((row, r) => [...row].map((_, c) => inkAt(body, key, c, r - dropped)));     // (what is painted on the number sinks with it)
      for (let r = 7; r < 12; r++) {
        rows[r] = [...art[r]].map((ch, c) => {
          if (!/^[a-kA-K]$/.test(ch)) return ch;
          const level = Math.round(depth + lean * (2 * (c - 1) / (COLS - 1) - 1));
          if (r < 7 + level) return TRACK[0];
          if (r === 7 + level && level > 0) return c === COLS ? TRACK[1] : '[';
          return level > 0 && c === COLS ? (r === 11 ? 'I' : 'i') : ch;
        });
      }
      p.patch = { col: 0, row: 0, rows, inks };
    }

    try {
      await wait(600, g);
      me.veil = (rig, now) => {
        const layers = veil?.(rig, now) ?? rig.layers;
        if (!hatDown || rig.hatTop === rig.top) return layers;
        return layers.map(layer => !layer.px ? layer : { ...layer, px: layer.px.map(cell => {
          const [c, r, tag, ink] = cell;
          return r < rig.top ? [c, r + hatDown, tag, ink] : cell;
        }) });
      };
      await animate(1650, g, t => surface(Math.round(t * 5), 2 * easeInOut(t), 0));
      await animate(5700, g, t => surface(5, 2, 1.8 * Math.sin(4 * Math.PI * t) * (1 - 0.55 * t)));
      await wait(650, g);
      await animate(1750, g, t => surface(Math.round((1 - t) * 5), 2 * (1 - easeInOut(t)), 0));
      p.patch = patch;
      await wait(450, g);
    } finally {
      p.patch = patch;
      me.veil = veil;
    }
  },
};
