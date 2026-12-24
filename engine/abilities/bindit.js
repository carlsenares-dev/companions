// Take it in and delete it (Clack), against a pest: its shutter goes up, and it pulls. The pest digs in its heels,
// and comes apart into little squares, and in they go. Clack. There's a rumble in there. Does it want to keep that?
// It thinks. No. A hiccup, and out come a few noughts and ones, and that was the pest.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand } from '../core.js';
import { setShape } from '../companion.js';
import { drawText } from '../pixelfont.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { openUp, snapShut, shutter, squaresOf, takeIn, mouthOf } from './diskparts.js';

// Noughts and ones that fly up out of its hole and fade: a prop.
function digits(me, n = 7) {
  const t0 = clockNow(), from = mouthOf(me), s = me.s, list = Array.from({ length: n }, (_, i) => ({ ch: i % 3 === 1 ? '0' : '1', vx: rand(-13, 13) * s, vy: -rand(32, 46) * s, at: i * 45 }));
  const prop = { kind: 'diskdigits', owner: me, drawFront(now) {
    const ctx = env.ctx, u = Math.max(1, Math.round(s * 0.75));
    let left = false;
    for (const q of list) {
      const t = (now - t0 - q.at) / 1000;
      if (t < 0.9) left = true;
      if (t < 0 || t >= 0.9) continue;
      ctx.globalAlpha = t > 0.55 ? (0.9 - t) / 0.35 : 1;
      drawText(ctx, q.ch, Math.round(from.x + q.vx * t), Math.round(from.y + q.vy * t + 26 * s * t * t), u, me.look.color(q.ch === '0' ? '@O' : '@s', 0, 0, now));
    }
    ctx.globalAlpha = 1;
    if (!left) props.delete(prop);
  } };
  props.add(prop);
}

export default {
  label: 'Takes it in and deletes it',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    try {
      await openUp(g, duel ? 90 : 260);
      if (duel) {
        // From another companion it only gets a few squares.
        takeIn(me, squaresOf(mite.foe, 14), 160);
        await wait(260, g);
        mite.hit = 1;
        killMite(mite);
        await wait(200, g);
        await snapShut(g);
        return;
      }
      // It pulls: dust and little lines go by, and the pest slides, and stops, and slides.
      mite.still = true;
      const x = mite.x;
      let next = 0;
      await animate(900, g, t => {
        const now = clockNow(), to = mouthOf(me);
        mite.x = x - dir * Math.min(5, Math.floor(t * 6)) * s + Math.sin(t * 60) * 0.5 * s;
        if (now > next) { next = now + 45; const y = me.y - rand(1, 9) * s, x1 = mite.x + dir * rand(0, 8) * s; fx.emit({ kind: 'square', x: x1, y, vx: (to.x - x1) * 2.6, vy: (to.y - y) * 2.6, life: 360, size: 0.5, color: '#C9D3E0', shrink: true }); }
      });
      // In little squares.
      const colors = mite.colors?.length ? mite.colors : ['#2E9E6B', '#7DE8C0', '#22303C'], tall = mite.tall || 5, bits = [];
      for (let r = 0; r < tall; r++) for (let c = -4; c <= 4; c++) if (Math.abs(c) < 5 - r * 0.5) bits.push([mite.x + c * s, mite.y - (tall - r) * s, colors[(r + c + 9) % colors.length]]);
      takeIn(me, bits, 420);
      mite.alive = false; props.delete(mite);
      await wait(820, g);
      await snapShut(g);
      // A rumble. Does it want to keep it?
      await animate(520, g, t => { me.rot = 0.05 * Math.sin(t * 38) * (1 - t); });
      me.rot = 0;
      p.eyes = 'up'; await wait(420, g);
      p.eyes = 'closed'; await wait(260, g);
      shutter(me, 3);
      p.eyes = 'wide';
      digits(me);
      await animate(220, g, t => { me.jump = 4 * 2 * s * t * (1 - t); });
      me.jump = 0;
      await wait(260, g);
      await snapShut(g);
      p.eyes = 'center';
      await wait(350, g);
    } finally { shutter(me, 0); me.rot = 0; me.jump = 0; p.eyes = 'center'; }
  },
};
