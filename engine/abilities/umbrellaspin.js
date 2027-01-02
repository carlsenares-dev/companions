// The ball on the umbrella (the Kasa-obake): a little thread ball comes bouncing along;
// it kicks it up, opens wide underneath, and the ball lands on its canopy and rolls and rolls while
// it twirls and leans after it, now this way, now that. Then it folds up with a snap, the ball
// flies up, comes down on the ground and bounces off, and it's very pleased with itself.

import { env, animate, clamp, easeInOut, lerp, wait, may } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, pulse } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { openUp, foldUp } from './umbrelladrift.js';

// The thread ball, five of its pixels across, its middle on (0, 0).
const BALL = sprite(['.ttt.', 'tytyt', 'ttwtt', 'tytyt', '.ttt.'].join('\n'), { t: '#2E9C93', y: '#FFD66B', w: '#FFF4DC' }, -2, -2);
const R = 2.5;                   // its radius
const ROLL = 4600;               // ms it rolls up there
// How far down the open canopy's top is, this many pixels to the side of its tip.
const DOME = [0.2, 1.1, 2, 2.3, 3.1, 4.2, 5.4];
export const dome = x => { const a = Math.min(Math.abs(x), DOME.length - 1.01), i = Math.floor(a); return lerp(DOME[i], DOME[i + 1], a - i); };

// It opens under a ball, rolls it gently to each side and back, and folds up again.
async function quiet(g) {
  const { me } = g;
  standHere(me);
  if (!me.anchor) return;
  const { pose: p, target, rot, rotAround, jump } = me, { eyes, variant } = p;
  const { normal, squash } = me.shapes;
  let across = 0;
  const ball = { kind: 'threadball', owner: me, alpha: 0, drawFront(now) {
    const { s, shape } = me, c = Math.round(across), r = -shape.bh - shape.leg + Math.round(dome(c)) - 3;
    const cos = Math.cos(me.rot), sin = Math.sin(me.rot);
    const x = Math.round(c * cos - r * sin), y = Math.round(c * sin + r * cos - me.jump / s);
    blit(BALL, me.x + x * s, me.y + y * s, s, now, null);
  } };
  const open = t => {
    me.target.bw = Math.round(lerp(normal.bw, squash.bw, t));
    me.target.bh = Math.round(lerp(normal.bh, squash.bh, t));
  };
  try {
    setShape(me, 'normal', 'front');
    p.variant = null;
    p.eyes = 'up';
    await wait(700, g);
    me.rotAround = 'feet';
    await animate(1500, g, t => open(easeInOut(t)));
    props.add(ball);
    await animate(1250, g, t => { ball.alpha = easeInOut(t); });
    for (const to of [4, -4, 0]) {
      const from = across;
      p.eyes = to < 0 ? 'left' : to > 0 ? 'right' : 'up';
      await animate(to === -4 ? 2500 : 1600, g, t => {
        across = lerp(from, to, easeInOut(t));
        me.rot = across * 0.021;
        me.jump = 3 * Math.abs(Math.sin(me.rot)) * me.s;
      });
    }
    await animate(1250, g, t => { ball.alpha = 1 - easeInOut(t); });
    props.delete(ball);
    await animate(1500, g, t => open(1 - easeInOut(t)));
  } finally {
    props.delete(ball);
    Object.assign(p, { eyes, variant });
    Object.assign(me, { target, rot, rotAround, jump });
  }
}

export default {
  label: 'Spins ball',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const dir = me.x > env.W / 2 ? -1 : 1;                       // it comes from the side with more room
    const ball = { kind: 'threadball', owner: me, x: me.x + dir * 30 * s, y: me.y - R * s, turn: 0, alpha: 0, drawFront(now) {
      env.ctx.globalAlpha = ball.alpha;
      drawTurned(BALL, ball.x, ball.y, s, ball.turn, null, now);
      env.ctx.globalAlpha = 1;
    } };
    // Through the air from where it is to (x, y), over a point `high` above, its pixels.
    const toss = (x, y, high, ms) => { const x0 = ball.x, y0 = ball.y; return animate(ms, g, t => { ball.x = lerp(x0, x(), t); ball.y = lerp(y0, y(), t) - 4 * high * s * t * (1 - t); ball.turn -= dir * 0.12; }); };
    try {
      setShape(me, 'normal', 'front');
      props.add(ball);
      p.eyes = dir > 0 ? 'right' : 'left';
      const low = () => me.y - R * s;
      animate(200, g, t => { ball.alpha = t; }).catch(() => {});
      await toss(() => me.x + dir * 18 * s, low, 7, 420);
      await toss(() => me.x + dir * 7.5 * s, low, 4.5, 340);
      // Kicked up, and it opens underneath.
      animate(260, g, t => { me.rot = -dir * 0.2 * Math.sin(Math.PI * t); }).then(() => { me.rot = 0; }, () => {});
      const crown = x => me.y - (me.shape.leg + 13) * s + (dome(x) - R) * s;      // the ball's middle, rolling x to the side of the tip
      p.eyes = 'up';
      const up = toss(() => me.x + dir * 2.4 * s, () => crown(2.4), 13, 620);
      up.catch(() => {});
      await wait(330, g);
      openUp(me);
      await up;
      pulse(me, 'squash');
      p.eyes = 'up';
      // Round and round it goes under the ball, which wanders from side to side; it leans after it.
      let x = dir * 2.4, turned = 0, last = clockNow();
      const letters = { p: 'P', P: 'p' };
      p.swap = () => (Math.floor(turned) % 2 ? letters : null);
      await animate(ROLL, g, t => {
        const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), fast = Math.sin(Math.PI * clamp(t * 1.1, 0, 1)) ** 0.5;
        last = now;
        turned += dt * 8 * fast;
        const to = lerp(dir * 2.4, 3.6 * Math.sin(t * Math.PI * 5 + (dir > 0 ? 0.7 : 3.8)), Math.min(1, t * 5));
        x = to;
        ball.turn += dt * 11 * fast;
        me.rot = 0.035 * x / 3.6;
        const sin = Math.sin(me.rot), up0 = (me.shape.leg + 11) * s;
        ball.x = me.x + x * s + sin * up0; ball.y = crown(x) - 0.4 * s * Math.abs(Math.sin(now / 90));
        p.eyes = x > 2 ? 'right' : x < -2 ? 'left' : 'up';
      });
      p.swap = null;
      me.rot = 0;
      // Snap: up flies the ball, down beside it, and off it bounces.
      p.eyes = 'up';
      pulse(me, 'squash');
      await wait(120, g);
      foldUp(me);
      await toss(() => me.x + dir * 11 * s, low, 14, 760);
      p.eyes = dir > 0 ? 'right' : 'left';
      fx.star(ball.x, ball.y, 300);
      const off = (async () => {
        await toss(() => me.x + dir * 20 * s, low, 4.5, 340);
        await Promise.all([toss(() => me.x + dir * 31 * s, low, 2.5, 320), animate(320, g, t => { ball.alpha = 1 - easeInOut(t); })]);
      })();
      off.catch(() => {});
      await wait(260, g);
      p.eyes = 'closed';
      await happyHop(g, 1);
      await off;
    } finally {
      props.delete(ball);
      me.rot = 0;
      Object.assign(p, { swap: null, variant: null, eyes: 'center' });
    }
  },
};
