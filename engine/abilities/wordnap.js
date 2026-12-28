// Save, then sleep behind the last page. The saved check gives way to a folded
// paper blanket; the white W stays visible. Waking rolls the sheet back down.
import { napTint, endDrawing } from './temporary.js';
import { env, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { drawIcon } from './badge.js';
import { dim } from './sleepmode.js';
import * as fx from '../particles.js';

const naps = new WeakMap();

export default {
  label: 'Page nap',
  sleep: {
    cutShort: endDrawing,
    async fallAsleep(g) {
      const me = g.me;
      standHere(me); setShape(me, 'normal', 'front');
      me.pose.armL = me.pose.armR = 'side'; me.pose.eyes = 'closed';
      const nap = { kind: 'wordSaved', redraw: 'calm', owner: me, cover: 0, level: 0, check: true, drawFront(now) {
        const s = me.s, ctx = env.ctx, breath = me.sleeping && Math.sin(now / 1300) > 0 ? 1 : 0;
        const h = Math.round(nap.cover * 2) + breath, w = 14, x = Math.round(me.x - 7 * s), y = Math.round(me.y - h * s);
        if (h > 0) {
          ctx.fillStyle = '#F3F7FE'; ctx.fillRect(x, y, w * s, h * s);
          ctx.fillStyle = '#C5D8F0'; ctx.fillRect(x, y, w * s, s);
          if (h > 1) { ctx.fillStyle = '#8CAED9'; ctx.fillRect(x + 3 * s, y + s, 7 * s, s); }
        }
        if (nap.check) drawIcon(ctx, 'check', me.x + 5 * s, me.y - 15 * s, Math.max(1, Math.round(s * 0.6)), '#46A86F');
      } };
      naps.set(me, nap); props.add(nap);
      napTint(me, c => props.has(nap) ? dim(c, nap.level) : c);
      await wait(600, g);
      nap.check = false;
      await animate(650, g, t => { nap.cover = t; nap.level = t * 0.65; });
    },
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - 12 * me.s }),
    async wakeUp(g) {
      const me = g.me, nap = naps.get(me);
      naps.delete(me);
      if (!nap) return;
      await animate(350, g, t => { nap.cover = 1 - t; nap.level = (1 - t) * 0.65; });
      props.delete(nap); endDrawing(me);
      fx.star(me.x + 5 * me.s, me.y - 11 * me.s, 350);
    },
  },
};
