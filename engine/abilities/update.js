// Installing an update, as phones do: a little card pops up over its head with a download arrow and
// the percentage, and a progress bar under it fills up in fits and starts while it watches. Now and
// then it sticks at 99% for a while, and it looks at you. At 100% the card shows a check and it
// restarts: its eyes go out, it dims and its antennae droop; then it boots up again, its eyes
// blinking on, its antennae springing up, and it shines like new.

import { env, wait, animate, rand, chance, clamp } from '../core.js';
import { setShape, aboveHead } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawPill, pillSize, unitOf, popIn } from './badge.js';
import { dim } from './sleepmode.js';

const GREEN = '#3DDC84', DEEP = '#1E9E5A', TRACK = '#D3F2E0', INK = '#1F2328', EDGE = '#C9D1D9';
const SHINE = ['#FFFFFF', '#B8F5D2', GREEN];

export default {
  label: 'Installs update',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, u = unitOf(s);
    standHere(me);
    setShape(me, 'normal', 'front');
    const st = { pct: 0, done: false, level: 0 };
    const at = () => { const top = aboveHead(me) || { x: me.x, y: me.y - 18 * s }; return { x: top.x, y: top.y - 5 * u }; };
    const card = { kind: 'update', owner: me, k: 0, alpha: 1, drawFront() {
      const q = at(), ctx = env.ctx, opts = { x: q.x, y: q.y, u, k: card.k, color: '#FFFFFF', edge: EDGE, ink: INK,
        icons: [[st.done ? 'check' : 'download', st.done ? DEEP : GREEN]], text: `${Math.floor(st.pct)}%` };
      drawPill(ctx, opts);
      if (card.k < 1) return;
      // The bar, under the card.
      const w = (pillSize(opts).w - 2) * u, x0 = Math.round(q.x - w / 2), y0 = Math.round(q.y + u);
      ctx.fillStyle = TRACK; ctx.fillRect(x0, y0, w, 2 * u);
      ctx.fillStyle = st.done ? DEEP : GREEN; ctx.fillRect(x0, y0, Math.round(w * st.pct / 100), 2 * u);
    } };
    props.add(card);
    // Dimmed while it restarts (and only while the card is up, so a restart cut short leaves it bright).
    me.tint = c => (props.has(card) && st.level > 0 ? dim(c, st.level) : c);
    try {
      p.eyes = 'up';
      await animate(260, g, t => { card.k = popIn(t); });
      card.k = 1;
      // It fills in fits and starts.
      const stuck = chance(0.4);
      while (st.pct < (stuck ? 99 : 100)) {
        const to = clamp(st.pct + rand(6, 28), 0, stuck ? 99 : 100);
        const from = st.pct;
        await animate(rand(250, 500), g, t => { st.pct = from + (to - from) * t; });
        await wait(rand(80, 450), g);
      }
      if (stuck) {
        // 99%... it looks at you, then back up.
        p.eyes = 'center';
        await wait(1100, g);
        p.eyes = 'up';
        await wait(500, g);
        await animate(200, g, t => { st.pct = 99 + t; });
      }
      st.done = true;
      await wait(500, g);
      // Restarting: lights out, antennae down.
      await animate(250, g, t => { card.alpha = 1 - t; });
      p.eyes = 'closed'; p.variant = 'droop';
      await animate(350, g, t => { st.level = t; });
      await wait(600, g);
      // Booting: it lights up again, eyes blinking on, antennae springing up, shiny and new.
      await animate(300, g, t => { st.level = 1 - t; });
      for (const e of ['center', 'closed', 'center']) { p.eyes = e; await wait(120, g); }
      p.variant = 'perk';
      const top = aboveHead(me) || { x: me.x, y: me.y - 18 * s };
      fx.burst(top.x, top.y + 6 * s, s, SHINE, 16, 11, 0, 480);
      fx.star(top.x - 5 * s, top.y + 2 * s, 520);
      fx.star(top.x + 5 * s, top.y + 4 * s, 600);
      await happyHop(g, 1);
      await wait(250, g);
    } finally {
      props.delete(card);
      me.tint = null;
      p.variant = null;
    }
    p.eyes = 'center';
  },
};
