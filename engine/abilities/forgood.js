// Throwing something away, for good (Binny). It takes a crumpled note out of itself, puts it down, and walks off. It
// looks round: there it lies. It walks on, and the note hops after it, on tiptoe, for as long as nobody looks. It looks
// round: there it lies, only nearer. And once more. Then it looks round, and there's nothing there at all. It's sitting
// on its rim. Oh, all right.
//
// With no room to walk off it throws it up and away instead, and doesn't look where it comes down.

import { env, wait, animate, easeInOut } from '../core.js';
import { pulse, onScreen } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf, travelTo } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { NOTE, NOTE_BITS, rim, thing, toss } from './binparts.js';

const STEPS = [10, 9, 8];        // how far it walks each time, its squares
const LEAST = 0.5;               // (of that, when there's less room; with even less it stays where it is)

// The note hops to x, quietly, n hops.
async function tiptoe(g, ball, x, n, ms = 170) {
  const x0 = ball.x, y = ball.y, s = g.me.s;
  for (let i = 0; i < n; i++) await animate(ms, g, t => { ball.x = x0 + (x - x0) * (i + t) / n; ball.y = y - 2.2 * s * Math.sin(t * Math.PI); });
  ball.y = y;
}

export default {
  label: 'Throws something away for good',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    if (!geo) return;
    // It walks to the side with more room, and puts the note down on the other one.
    const [lo, hi] = onScreen(me, s, geo.x1 + 9 * s, geo.x2 - 9 * s), out = hi - me.x > me.x - lo ? 1 : -1, all = STEPS.reduce((a, b) => a + b);
    const part = Math.min(1, (out > 0 ? hi - me.x : me.x - lo) / s / all), lies = me.x - out * 11 * s, walks = part >= LEAST && lies > Math.max(0, geo.x1) + 2 * s && lies < Math.min(env.W, geo.x2) - 2 * s;
    const back = out > 0 ? 'left' : 'right', ahead = out > 0 ? 'right' : 'left';
    let ball = null;
    const seat = () => { const q = rim(me); return { x: q.x - out * 3 * s, y: q.y - s }; };
    try {
      // Out with it.
      p.variant = 'open'; p.eyes = 'up';
      pulse(me, 'stretch');
      ball = thing(me, NOTE, rim(me).x, rim(me).y);
      if (walks) {
        await toss(g, ball, () => ({ x: lies, y: me.y }), 520, 7, -out);
        p.variant = null; p.eyes = back;
        fx.burst(lies, me.y, s, NOTE_BITS, 4, 3, 0, 220);
        await wait(700, g);
        p.eyes = 'closed';
        await wait(300, g);
        for (const [i, n] of STEPS.entries()) {
          // Off it goes. And the note, a little later.
          const to = me.x + out * n * part * s, near = to - out * (18 - 4 * i) * s;
          p.eyes = 'center';
          const spot = { ledge: base, dx: to - base.geom().x1, rest: 'stand' };
          await Promise.all([travelTo(spot, g, 'walk'), wait(260, g).then(() => tiptoe(g, ball, near, 3 + i))]);
          if (!me.anchor || baseOf(me.anchor) !== base) return;
          await wait(140, g);
          if (i === STEPS.length - 1) break;
          // It looks round: nothing. Only a note, lying there.
          p.eyes = back;
          await wait(i ? 950 : 700, g);
        }
        // One more hop, up behind its back.
        p.eyes = ahead;
        await toss(g, ball, seat, 420, 6);
      } else {
        const up = Math.min(24, Math.max(6, rim(me).y / s - 5));
        await animate(560, g, t => { ball.y = rim(me).y - up * s * (1 - (1 - t) ** 2); ball.turn = out * 3 * t; });
        p.variant = null; p.eyes = 'closed';                                       // that's that
        const y = ball.y;
        await wait(300, g);
        await animate(480, g, t => { const q = seat(); ball.x = rim(me).x + (q.x - rim(me).x) * t; ball.y = y + (q.y - y) * t * t; ball.turn = out * 3 * (1 - t); });
        ball.turn = 0;
      }
      // There it sits.
      const sits = ms => animate(ms, g, () => Object.assign(ball, seat()));
      for (const eyes of [back, ahead]) { p.eyes = eyes; await sits(520); }
      p.eyes = 'center';
      await sits(450);
      p.eyes = 'up';
      await sits(900);
      p.eyes = 'closed';
      await sits(420);
      // Oh, all right.
      p.variant = 'open'; p.eyes = 'up';
      await toss(g, ball, () => rim(me), 380, 4);
      props.delete(ball);
      p.variant = null; p.eyes = 'closed';
      pulse(me, 'squash');
      await animate(500, g, t => { me.rot = 0.06 * Math.sin(t * 2 * Math.PI) * (1 - easeInOut(t) * 0.5); });
      await wait(200, g);
    } finally {
      if (ball) props.delete(ball);
      if (p.variant === 'open') p.variant = null;
      p.eyes = 'center';
      me.rot = 0;
    }
  },
};
