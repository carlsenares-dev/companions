// Rolling off in its hamster ball: the two halves of a clear plastic ball close around it with a
// click, it starts running inside and the ball rolls away, along its surface or bouncing over in an
// arc to somewhere else (ballroll.js), its little legs going all the way. There the ball rocks to
// a stop, its halves come apart and it steps out, now and then a little dizzy.

import { env, lerp, chance, wait, animate, easeOut } from '../core.js';
import { setShape, pulse, spotPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ballOf, rollTo, spin, dizzy } from './ballroll.js';

const SHELL = '#9ED6F2', SHADE = '#7DBCE0', VENT = '#5FA6D3', TINT = '#E6F7FF', GLINT = '#FFFFFF';
const CLICK = ['#FFFFFF', '#CDEEFF', '#9ED6F2'];
const STEP = 2.2;                // its pixels per step, running (as it walks)

// Its radius (its pixels): round the companion side-on, standing on the inside of its bottom.
export const radiusOf = me => Math.ceil(Math.max(me.shapes.side.bw / 2 + 2, (me.shapes.side.bh + me.shapes.side.leg) / 2 + 2));

// The ball, drawn in front of it (clear, so it shows through): a pale tint, its rim darker
// underneath, air vents in a ring that turn as it rolls, and a shine at its upper left that stays
// put. b.r is its radius (0: not there), b.split how far apart its two halves are (its pixels),
// b.air how high off the ground it is (screen pixels).
export function shellOf(me) {
  const b = { kind: 'hamsterball', owner: me, r: 0, angle: 0, air: 0, split: 0, alpha: 1 };
  b.drawFront = () => {
    if (b.r < 1) return;
    const ctx = env.ctx, s = me.s, R = b.r, n = Math.ceil(R);
    const cx = Math.round(me.x), cy = Math.round(me.y - b.air - R * s);
    for (let r = -n; r < n; r++) for (let c = -n; c < n; c++) {
      const x = c + 0.5, y = r + 0.5, d = Math.hypot(x, y);
      if (d > R) continue;
      const a = Math.atan2(y, x), rim = d > R - 1;
      const vent = Math.abs(d - R * 0.62) < 0.55 && Math.abs(Math.sin(3 * (a - b.angle))) < 0.16;   // six slots
      const glint = (rim && a < -1.75 && a > -2.75) || (Math.abs(d - (R - 2)) < 0.5 && a < -2 && a > -2.5);
      ctx.globalAlpha = b.alpha * (glint ? 0.9 : rim ? 0.75 : vent ? 0.5 : 0.12);
      ctx.fillStyle = glint ? GLINT : rim ? (a > 0.4 && a < 2.7 ? SHADE : SHELL) : vent ? VENT : TINT;
      ctx.fillRect(cx + (c + (x < 0 ? -b.split : b.split)) * s, cy + r * s, s, s);
    }
    ctx.globalAlpha = 1;
  };
  props.add(b);
  return b;
}

export default {
  label: 'Hamster ball',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, R = radiusOf(me);
    const dir = Math.sign((spotPoint(me, spot)?.x ?? me.x) - me.x) || me.face;
    const shell = shellOf(me);
    try {
      // The halves close around it, click.
      setShape(me, 'side', 'side', dir);
      await wait(150, g);
      await animate(320, g, t => { shell.r = R; shell.split = 7 * (1 - easeOut(t)); shell.alpha = t; });
      shell.split = 0;
      const top = me.y - 2 * R * me.s;
      fx.star(me.x, top + me.s, 420);
      fx.burst(me.x, top + me.s, me.s, CLICK, 6, 6, 0, 260);
      await wait(200, g);
      // Running inside, its feet on the inside of the ball, the ball turning under them.
      let run = 0;
      const ball = ballOf(me, R, bl => {
        shell.angle = bl.angle; shell.air = bl.air;
        me.jump = bl.air + me.s;
        run = Math.abs(bl.angle) * R / STEP;
        p.stride = run;
        p.eyes = bl.air > 3 * me.s ? 'wide' : 'center';
        me.rot = 0.05 * Math.sin(run);
      });
      Object.assign(p, { legs: 'walk', stride: 0 });
      me.rotAround = 'feet';
      // It gets going: a few quick steps in place.
      await animate(380, g, t => { spin(ball, 0); p.stride = t * 6; me.jump = me.s; });
      await rollTo(spot, g, from, ball);
      // It rocks to a stop.
      const a0 = ball.angle;
      await animate(420, g, t => { ball.angle = a0 + ball.dir * 0.35 * Math.sin(t * 2 * Math.PI) * (1 - t); spin(ball, 0); });
      // The halves come apart and it steps out.
      Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' });
      await animate(300, g, t => { shell.split = 6 * easeOut(t); shell.alpha = 1 - t; me.jump = lerp(me.s, 0, t); });
      fx.puff(me.x, me.y - R * me.s, me.s, '#DDF3FF');
    } finally {
      props.delete(shell);
      me.jump = 0; me.rot = 0; me.rotAround = 'feet';
      Object.assign(p, { legs: 'stand', stride: 0 });
    }
    pulse(me, 'sideSquash');
    if (chance(0.5)) await dizzy(g, 900);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
