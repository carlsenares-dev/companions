import { animate, clamp, easeInOut, wait } from '../core.js';

// Tip, socket, and shell beneath each spike. The bottom one is its foot.
const SPIKES = [
  [7, 14, 0, -1], [12, 12, -1, -1, 'D'], [14, 7, -1, 0], [12, 2, -1, 1],
  [2, 2, 1, 1], [0, 7, 1, 0], [2, 12, 1, -1, 'D'], [7, 0, 0, 1],
];

export default {
  label: 'Spikes in',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { patch, eyes } = p, { bob } = me;
    const body = (me.look.design || me.design).body, art = (me.view === 'side' && body.side?.art) || body.art;

    function draw(amount) {
      const rows = [];
      const put = (c, r, ch) => { (rows[r] ??= [])[c] = ch; };
      for (const [i, [c, r, dx, dy, shell = '.']] of SPIKES.entries()) {
        const n = Math.round(amount(i) * 2);
        if (!n) continue;
        put(c, r, '.');
        put(c + dx, r + dy, n === 1 ? art[r][c] : shell);
      }
      p.patch = { col: 0, row: 0, rows };
      me.bob = bob + Math.round(2 * amount(0)) * me.s;
    }

    try {
      await wait(650, g);
      p.eyes = 'down';
      await animate(1950, g, t => draw(() => easeInOut(t)));
      p.eyes = 'closed';
      await wait(2550, g);
      p.eyes = eyes;
      await animate(5200, g, t => draw(i => 1 - easeInOut(clamp(t * SPIKES.length - i, 0, 1))));
      await wait(650, g);
    } finally {
      p.patch = patch;
      p.eyes = eyes;
      me.bob = bob;
    }
  },
};
