// Filed under B (Foldi). It opens up, and three dividers come up out of it: A, B, C. It has the bug by a feeler, holds
// it over A, thinks about that, and no: B. In it goes, down go the dividers, shut, and a pat. In a duel the other one is
// handed back out, with a label on: B.

import { env, wait, animate, lerp, clamp, isCurrent, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { letterPx } from './commandline.js';
import * as fx from '../particles.js';
import { edgeOf, insideProp, openUp, shut, bump } from './folderparts.js';
import { divider } from './filefriend.js';

const CARDS = [['C', '#4F9E63', 4, 8], ['B', '#3F7FD0', 0, 7], ['A', '#D9534A', -4, 6]].map(([letter, color, dx, up]) => ({ px: divider(letter, color, 5), dx, up }));      // (from the back to the front)
const LETTER = letterPx('B').map(([c, r]) => [c - 1, r - 2]);

export default {
  label: 'Files it under B',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    const up = [0, 0, 0], cards = insideProp(me, at => { CARDS.forEach((q, i) => { if (up[i] > 0) at(q.px, q.dx, q.up * up[i] - 8); }); });
    let label = null;
    // Over the opening, by so much to the side and so high (its pixels): where it holds it.
    const over = (dx, high) => { const e = edgeOf(me); return { x: e.x + dx * s, y: e.y - high * s }; };
    try {
      openUp(me);
      const coming = miteTo(g, mite, me.x + dir * 14 * s, duel ? 300 : 900);
      coming.catch(() => {});
      for (const i of [2, 1, 0]) { await animate(duel ? 60 : 130, g, t => { up[i] = easeOut(t); }); pulse(me, 'squash'); if (!duel) await wait(90, g); }
      await coming;
      // Up to it, and it has it by a feeler.
      const base = me.anchor && baseOf(me.anchor), geo = base?.geom(), x0 = me.x, x1 = geo ? clamp(mite.x - dir * 10 * s, geo.x1 + 6 * s, geo.x2 - 6 * s) : x0;
      me.moving = true;
      try { await animate(240, g, t => { me.x = lerp(x0, x1, t); me.jump = 4 * 2 * s * t * (1 - t); }); }
      finally { if (isCurrent(g)) { me.moving = false; me.jump = 0; } }
      if (geo && me.anchor) me.anchor = { ...me.anchor, dx: me.x - geo.x1 };
      p[dir > 0 ? 'armR' : 'armL'] = 'up';
      const from = { x: mite.x, y: mite.y }, s0 = mite.s, small = Math.max(1, Math.round(s0 * (duel ? 0.6 : 0.8)));
      mite.ledge = null;
      await animate(duel ? 260 : 380, g, t => {
        const to = over(-4, 12);
        mite.x = lerp(from.x, to.x, t); mite.y = lerp(from.y, to.y, t) - 4 * 5 * s * t * (1 - t);
        mite.s = t > 0.5 ? small : s0;
      });
      // Under A? No.
      p.eyes = 'up';
      const dangle = (dx, ms) => animate(ms, g, t => { const q = over(dx + Math.round(Math.sin(t * 24)) * 0.5, 12); mite.x = q.x; mite.y = q.y; });
      if (!duel) {
        await dangle(-4, 520);
        p.eyes = 'closed';
        await dangle(-4, 200);
        p.eyes = 'up';
      }
      await animate(duel ? 90 : 220, g, t => { const q = over(lerp(-4, 0, t), 12); mite.x = q.x; mite.y = q.y; });
      if (!duel) await dangle(0, 260);
      // B.
      await animate(170, g, t => { const q = over(0, lerp(12, 5, t * t)); mite.x = q.x; mite.y = q.y; mite.s = t > 0.5 ? Math.max(1, Math.round(small * 0.6)) : small; });
      mite.alive = false;
      props.delete(mite);
      pulse(me, 'squash');
      p.armL = p.armR = 'side';
      const e = edgeOf(me);
      fx.burst(e.x, e.y - 4 * s, s, ['#FFFFFF', '#FFF6E0'], 6, 7, 0, 260);
      await wait(duel ? 90 : 260, g);
      await animate(duel ? 90 : 160, g, t => { up.fill(1 - t); });
      up.fill(0);
      shut(me);
      p.eyes = 'closed';
      if (mite.foe) {
        await wait(200, g);
        openUp(me);
        p.eyes = 'wide';
        mite.alpha = 1;
        label = { kind: 'fileLabel', owner: me, drawFront() {
          const b = mite.foe.bbox;                              // (as they were last drawn, tumbling or not)
          if (!b || mite.foe.alpha <= 0 || mite.mode !== 'held') return;       // (nobody it has missed has been in there)
          const ctx = env.ctx, u = Math.max(1, Math.round(mite.foe.s * 0.8)), x = (b.l + b.r) / 2, y = (b.t + b.b) / 2;
          ctx.fillStyle = '#FFF6E0'; ctx.fillRect(Math.round(x - 2.5 * u), Math.round(y - 3.5 * u), 5 * u, 7 * u);
          ctx.fillStyle = '#2C62AB';                            // (its divider's blue)
          for (const [c, r] of LETTER) ctx.fillRect(Math.round(x + (c - 0.5) * u), Math.round(y + (r - 0.5) * u), u, u);
        } };
        props.add(label);
        await animate(430, g, t => {
          const a = over(0, 3);
          mite.x = lerp(a.x, from.x + dir * 6 * s, t); mite.y = lerp(a.y, from.y, t) - 4 * 6 * s * t * (1 - t);
          mite.s = Math.max(1, Math.round(lerp(small * 0.6, s0, t)));
        });
        await wait(260, g);
      } else {
        await wait(260, g);
        for (const arm of ['up', 'hold', 'up', 'hold']) { p.armR = arm; await wait(110, g); }       // (a pat)
        p.armR = 'side'; p.eyes = 'center';
        await wait(420, g);
        // It has a word to say about that.
        await bump(g, dir, 150);
        p.eyes = 'down';
        await wait(420, g);
      }
    } finally {
      props.delete(cards);
      if (label) props.delete(label);
      if (isCurrent(g)) Object.assign(p, { variant: null, armL: 'side', armR: 'side' });
    }
    p.eyes = 'center';
  },
};
