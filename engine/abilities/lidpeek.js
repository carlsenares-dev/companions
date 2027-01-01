import { animate, easeInOut, wait } from '../core.js';
import { gape } from './lidwalk.js';

export default {
  label: 'Lid peek',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { variant, patch, eyes } = p, { shape, target } = me;
    const body = (me.look.design || me.design).body;
    const looks = (me.view === 'side' ? body.side : body)?.variants || body.variants;
    const raise = t => gape(me, Math.round(4 * easeInOut(t)));
    function look(name, row) {
      p.eyes = name;
      p.patch = { col: 2, row: 9, rows: [row, row] };
    }

    try {
      await wait(750, g);
      await animate(1950, g, raise);
      const inner = looks.gap4.art[9].slice(2, 9);
      look('left', inner.replace('KfffK', 'KffKf'));
      await wait(1650, g);
      look('right', inner.replace('KfffK', 'fKffK'));
      await wait(1650, g);
      look('center', inner);
      await wait(1000, g);
      p.patch = patch;
      await animate(2200, g, t => raise(1 - t));
      await wait(650, g);
    } finally {
      Object.assign(p, { variant, patch, eyes });
      Object.assign(me, { shape, target });
    }
  },
};
