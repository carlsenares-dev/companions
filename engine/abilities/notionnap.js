// Its open page folds into one collapsed toggle. The little triangle points right all through
// the nap, then opens downwards again when it wakes.
import { env, wait, animate } from '../core.js';
import { props } from '../stage.js';
import { box, INK, GREY, PAPER } from './notionparts.js';

const naps = new WeakMap();
function toggle(me) {
  const n = { kind: 'notionToggle', redraw: 'still', owner: me, open: 1, alpha: 1, drawFront() {
    const ctx = env.ctx, u = Math.max(1, Math.round(me.s * 0.6));
    const x = Math.round(me.x - 8 * u), y = Math.round((me.bbox?.t ?? me.y - 17 * me.s) - 4 * me.s);
    ctx.save(); ctx.globalAlpha *= n.alpha;
    box(ctx, x, y, 16 * u, (3 + Math.round(n.open * 8)) * u, PAPER);
    for (let i = 0; i < 3; i++) {
      if (n.open > 0.5) box(ctx, x + (1 + i) * u, y + u, u, (3 - i) * u, INK);
      else box(ctx, x + u, y + i * u, (i === 1 ? 3 : 2) * u, u, INK);
    }
    box(ctx, x + 6 * u, y + u, 8 * u, u, GREY);
    if (n.open > 0) for (let i = 0; i < Math.round(n.open * 3); i++) box(ctx, x + 6 * u, y + (4 + i * 2) * u, (7 - i) * u, u, GREY);
    ctx.restore();
  } };
  props.add(n); naps.set(me, n); return n;
}

export default {
  label: 'Collapses its page to sleep',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, n = toggle(me);
      me.pose.armL = me.pose.armR = 'side'; me.pose.eyes = 'closed';
      await wait(300, g);
      await animate(650, g, t => { n.open = 1 - t; });
    },
    zeds: me => ({ x: me.x + 8 * me.s, y: (me.bbox?.t ?? me.y - 17 * me.s) - 3 * me.s }),
    async wakeUp(g) {
      const me = g.me, n = naps.get(me);
      if (!n) return;
      try {
        me.pose.armR = 'up';
        await animate(450, g, t => { n.open = t; });
        await wait(300, g);
        await animate(220, g, t => { n.alpha = 1 - t; });
      } finally { props.delete(n); naps.delete(me); me.pose.armR = 'side'; }
    },
  },
};
