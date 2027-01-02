// Closing the vault for the night: a small violet notebook folds around its lower facets.
import { napTint, endDrawing } from './temporary.js';
import { env, wait, animate } from '../core.js';
import { props } from '../stage.js';
import { setShape } from '../companion.js';
import { dim } from './sleepmode.js';
import { colorsOf } from './obsidianparts.js';
import * as fx from '../particles.js';

const naps = new WeakMap();

export default {
  label: 'Notebook nap',
  sleep: {
    cutShort: endDrawing,
    async fallAsleep(g) {
      const me = g.me, col = colorsOf(me);
      setShape(me, 'normal', 'front');
      me.pose.eyes = 'closed'; me.pose.sit = true; me.pose.legs = 'none';     // (its feet are in the notebook)
      const vault = { kind: 'obsidianvault', redraw: 'still', owner: me, shut: 0, dim: 0, drawFront() {
        const s = me.s, ctx = env.ctx, x = Math.round(me.x - 7 * s), y = Math.round(me.y - 7 * s), w = Math.round(14 * s * vault.shut);
        ctx.fillStyle = '#D8CDE6'; ctx.fillRect(x, y + 5 * s, 14 * s, 2 * s);
        if (!w) return;
        ctx.fillStyle = col[2]; ctx.fillRect(x, y, w, 6 * s);
        ctx.fillStyle = col[1]; ctx.fillRect(x + s, y, s, 6 * s);
        if (vault.shut > 0.9) {
          ctx.fillStyle = col[0]; ctx.fillRect(x + 8 * s, y + 2 * s, 2 * s, 2 * s);
          ctx.fillRect(x + 7 * s, y + 3 * s, 4 * s, 2 * s);
        }
      } };
      naps.set(me, vault); props.add(vault);
      napTint(me, c => props.has(vault) ? dim(c, vault.dim) : c);
      await animate(600, g, t => { vault.shut = t; vault.dim = t * 0.6; });
      await wait(200, g);
    },
    zeds: me => ({ x: me.x + 4 * me.s, y: (me.bbox?.t ?? me.y - 17 * me.s) - me.s }),
    async wakeUp(g) {
      const me = g.me, vault = naps.get(me);
      if (!vault) return;
      try {
        await animate(420, g, t => { vault.shut = 1 - t; vault.dim = 0.6 * (1 - t); });
        fx.star(me.x + 2 * me.s, (me.bbox?.t ?? me.y - 17 * me.s) - me.s, 450);
      } finally {
        props.delete(vault); naps.delete(me); endDrawing(me); me.pose.sit = false; me.pose.legs = 'stand';
      }
    }
  }
};
