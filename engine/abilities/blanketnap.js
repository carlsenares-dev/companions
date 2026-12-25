// Napping under a blanket it knitted itself (the spider): a patchwork of all its colors, pulled up to its
// chin from below, row by row, until only its sleepy eyes look out at the top and the tips of its socks at
// the bottom. It rises and sinks with its breath, and now and then a foot wiggles. Waking, it folds it away.

import { env, wait, animate, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { sockColor } from './wool.js';

const HALF = 11, TALL = 5;       // the blanket: half its width and its height, its pixels
const PATCH = 4, DEEP = 2;       // a patch, its pixels
const PALE = '#FFF6E6';
const naps = new WeakMap();

function blanketProp(me) {
  const b = { kind: 'blanket', redraw: 'still', owner: me, up: 0, breath: 0 };
  b.drawFront = () => {
    if (me.alpha <= 0) return;
    const ctx = env.ctx, s = me.s, rows = Math.round((TALL + b.breath) * b.up), X = Math.round(me.x), Y = Math.round(me.y) - s;
    ctx.globalAlpha = me.alpha;
    for (let r = 0; r < rows; r++) {
      const top = r === rows - 1, half = HALF - (top ? 1 : 0);
      for (let c = -half; c < half; c++) {
        const patch = Math.floor((c + HALF) / PATCH) + Math.floor(r / DEEP) * 3, seam = (c + HALF) % PATCH === 0 || r % DEEP === DEEP - 1;
        ctx.fillStyle = top ? PALE : sockColor(me, patch);
        ctx.fillRect(X + c * s, Y - (r + 1) * s, s, s);
        if (seam && !top && (c + r) % 2 === 0) { ctx.fillStyle = 'rgba(255,246,230,0.55)'; ctx.fillRect(X + c * s, Y - (r + 1) * s, s, s); }
      }
    }
    ctx.globalAlpha = 1;
  };
  props.add(b);
  naps.set(me, b);
  return b;
}

export default {
  label: 'Naps under its own knitted blanket',
  sleep: {
    zeds: me => ({ x: me.x + 7 * me.s, y: me.y - 16 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      await wait(260, g);
      const b = blanketProp(me);
      p.eyes = 'down';
      await animate(620, g, t => { b.up = easeOut(t); });
      fx.star(me.x - 9 * me.s, me.y - 9 * me.s, 360);
      p.eyes = 'closed';
      await wait(320, g);
    },
    // Snug: up and down with its breath; every few seconds a foot wiggles.
    sleeping(me, now) {
      const b = naps.get(me);
      if (b) b.breath = Math.sin(now / 900) > 0.2 ? 1 : 0;
      me.pose.legs = (now % 4600) / 4600 > 0.93 ? (Math.floor(now / 90) % 2 ? 'walkA' : 'walkB') : 'stand';
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, b = naps.get(me);
      naps.delete(me);
      p.legs = 'stand';
      if (b) { await animate(380, g, t => { b.up = 1 - t; }); props.delete(b); }
      await wait(160, g);
    },
  },
};
