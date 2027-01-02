import { animate, easeOut, env, lerp } from '../core.js';
import { sprite } from '../pixels.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';
import { asDrawn, lookAs } from './insultscroll.js';
import { STREAM, flick } from './scurry.js';
import { drawTurned } from './weapons.js';
import { letDown } from './letdown.js';

// The long hairs fan forward over the short fur of the tail.
const fringe = sprite(`
....HHHHHHH....
..HHHTTTTTTHHH.
.HTTTTTTTTTTHHH
HTTTTTTTTTTTTH.
TTTTTTTTTtttTHH
TTTTTTttt...tTH
TTTttt........H
`, { H: '@H', T: '@T', t: '@t' }, -1, -11);
const fans = [];                                     // as far as it is spread: made once for each width
const fanOf = spread => fans[spread] ??= fringe.filter(([c]) => c < spread);

export default {
  label: 'Tail glide',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let spread;
    const brush = { kind: 'brush', owner: me, draw(now) {
      const q = bodyPoint(me, [1, 5]), ctx = env.ctx;
      ctx.save();
      ctx.translate(Math.round(q.x), Math.round(q.y));
      ctx.rotate(me.rot); ctx.scale(me.face, 1);
      ctx.rotate(p.tail - 0.48);
      drawTurned(fanOf(spread), me.s / 2, me.s / 2, me.s, 0, me.look, now);   // (in one piece: square by square its seams would show)
      ctx.restore();
    } };
    return letDown(spot, g, from, {
      sink: 28, opens: 470, sway: [8, 1800],
      async leave(g) {
        asDrawn(me, me.face);
        await flick(g);
        await animate(160, g, t => { p.tail = STREAM * t; });
      },
      frame({ t, open, left, swing }) {
        if (p.variant !== 'leap') lookAs(me, 'leap');
        const brake = easeOut(Math.min(open, t / 460));
        spread = Math.round(14 * brake * Math.min(1, left / 8));
        props.add(brush);
        p.tail = lerp(STREAM, 0.38 + 0.09 * Math.sin(t / 120), brake);
        p.eyes = 'down';
        me.rotAround = 'center';
        me.rot = me.face * (0.48 - brake * 0.25 + 0.14 * swing) * Math.min(1, left / 8);
      },
      async lands(g) {
        asDrawn(me, me.face);
        props.delete(brush);
        const angle = p.tail;
        await animate(200, g, t => { p.tail = angle * (1 - easeOut(t)); });
        await flick(g, 1);
      },
      clean() { props.delete(brush); asDrawn(me); },
    });
  },
};
