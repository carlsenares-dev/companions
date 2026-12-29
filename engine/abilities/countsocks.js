// Counting its socks, which takes a while with eight feet: it lifts one after the other, and a number
// in that sock's color pops up over its head for each. Now and then it only gets to seven. Seven?! It looks left, it looks right...
// and there the last one is, on its head. It pulls it back on, and all is well.

import { env, wait, animate, chance, easeOut, readable } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { headTop } from './ontop.js';
import { SOCKS, sockColor } from './wool.js';

const LOST = 5;                  // the one that goes missing (its sixth leg)

export default {
  label: 'Counts socks',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, missing = !me.idle || chance(0.5);
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(220, g);
    const n = SOCKS.length, x = k => me.x + (k - (n - 1) / 2) * 2 * s;
    const count = { kind: 'count', owner: me, k: -1, up: 0, sock: missing ? 1 : 0, drawFront() {
      const ctx = env.ctx, r = readable(s), u = Math.max(1, Math.round(r * 0.8));
      if (count.k >= 0) {
        const label = String(count.k + 1), y = me.y - ((missing ? 20 : 16) + 2 * count.up) * s - 4 * (r - s);
        drawText(ctx, label, Math.round(x(count.k) - textWidth(label) * u / 2), Math.round(y), u, sockColor(me, count.k));
      }
      if (count.sock > 0) {                          // the lost one, flopped over its head
        const top = headTop(me), lift = (1 - count.sock) * 6, color = sockColor(me, LOST);
        const cell = (c, r, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(top.x + c * s), Math.round(top.y + (r - lift) * s), w * s, h * s); };
        cell(-2, -2, 4, 2, '#FFF6E6'); cell(-1, -4, 4, 2, color); cell(1, -3, 3, 2, color);
      }
    } };
    props.add(count);
    // Without it, that foot is bare.
    if (missing) p.swap = { [SOCKS[LOST]]: 'l' };
    try {
      let said = 0;
      for (let k = 0; k < n; k++) {
        if (missing && k === LOST) continue;
        count.k = said++;
        p.eyes = k < n / 2 ? 'left' : 'right';
        p.legs = k % 2 ? 'walkA' : 'walkB';
        await animate(210, g, t => { count.up = Math.sin(Math.PI * t); });
        await wait(70, g);
      }
      p.legs = 'stand';
      count.k = -1;
      if (missing) {
        p.eyes = 'wide';
        pulse(me, 'stretch');
        await say(g, 'Seven?!', 800);
        for (const eyes of ['left', 'right', 'left']) { p.eyes = eyes; await wait(340, g); }
        p.eyes = 'up';
        await wait(620, g);
        // Off its head it comes, and back on its foot.
        await animate(300, g, t => { count.sock = Math.max(0.01, 1 - easeOut(t)); });
        count.sock = 0;
        p.swap = null;
        fx.star(x(LOST), me.y - 2 * s, 420);
        pulse(me, 'squash');
        await wait(260, g);
      }
      p.eyes = 'closed';
      await say(g, 'Eight!', 700);
      if (me.bbox) fx.heart(me.x, me.bbox.t - 2 * s, s);
    } finally { props.delete(count); Object.assign(p, { swap: null, legs: 'stand', eyes: 'center' }); }
    await wait(260, g);
  },
};
