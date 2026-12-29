// Static: the sheep shuffles its feet, its wool begins to crackle, little sparks here and there, and
// then it all stands on end, whoomp, twice as wide. It holds very still. It looks at its nose... and
// zap. All the wool collapses, and it shakes itself and pretends nothing happened.
//
// Its design draws the look "puffed", a size of its own.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, rand, pick, lerp } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { wisps } from './woolcloud.js';

const SPARK = ['#FFFFFF', '#FFF3B0', '#FFD84A'];
const ZIGZAG = [[0, 0], [1, -1], [1, -2], [2, -3]];

// Little sparks crackling over its wool: a zigzag of three or four pixels for a moment here, then there.
// power 0..1: how many at once.
function crackle(me) {
  const c = { kind: 'static', owner: me, power: 0, next: 0, sparks: [], drawFront(now) {
    const s = me.s, w = me.shape.bw / 2, h = me.shape.bh + me.shape.leg;
    if (now > c.next && c.power > 0) {
      c.next = now + rand(40, 170) / (0.3 + c.power);
      const a = rand(Math.PI * 0.95, Math.PI * 2.05);                       // round the edge of its wool, over the top
      c.sparks.push({ x: Math.cos(a) * w, y: -h / 2 + Math.sin(a) * h * 0.52, dx: Math.sign(Math.cos(a)) || 1, until: now + rand(70, 140), color: pick(SPARK) });
    }
    c.sparks = c.sparks.filter(q => q.until > now);
    for (const q of c.sparks) {
      for (const [i, j, color] of q.px ?? ZIGZAG) {
        env.ctx.fillStyle = color ?? q.color;
        env.ctx.fillRect(Math.round(me.x + (q.x + i * q.dx) * s), Math.round(me.y - me.jump + (q.y + j) * s), s, s);
      }
    }
  } };
  props.add(c);
  return c;
}

// One little bolt to look at, [column, row, color]: (0, 0) is where it leaves the wool.
const BOLT = [[2, -4, '#FFC93C'], [1, -3, '#FFC93C'], [0, -2, '#F2A51E'], [1, -2, '#F2A51E'], [2, -2, '#F2A51E'], [1, -1, '#CC761A'], [0, 0, '#CC761A']];

// The fleece fills out, three little sparks crackle over it and it settles flat.
async function fluffs(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { target } = me, { eyes } = p, shape = { ...me.shape };
  setShape(me, 'normal');
  const sparks = crackle(me), { bw, bh } = me.shapes.normal;
  const fill = t => { me.target.bw = bw + Math.round(4 * t); me.target.bh = bh + Math.round(2 * t); };
  try {
    await animate(2600, g, fill);
    for (const [x, y, dx, gaze] of [[-7, -10, -1, 'left'], [6, -11, 1, 'right'], [3, -14, 1, 'up']]) {
      p.eyes = gaze;
      sparks.alpha = 0;
      sparks.sparks = [{ x, y, dx, until: Infinity, px: BOLT }];
      await animate(2000, g, t => { sparks.alpha = Math.min(1, 1.5 * Math.abs(Math.sin(2 * Math.PI * t))); });      // it comes twice
    }
    p.eyes = 'down';
    await animate(2600, g, t => fill(1 - t));
  } finally {
    props.delete(sparks);
    Object.assign(me, { target, shape });
    p.eyes = eyes;
  }
}

export default {
  label: 'Electric wool',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return fluffs(g);
    const me = g.me, p = me.pose, s = me.s, body = me.design.body, art = body.variants.puffed.art;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    await wait(200, g);
    const sparks = crackle(me);
    try {
      // Shuffling its feet, the wool crackles more and more.
      p.legs = 'walk';
      await animate(1300, g, t => { p.stride = t * 26; me.bob = -Math.round(Math.abs(Math.sin(t * 13))) * s * 0.5; sparks.power = t * 0.6; p.eyes = t < 0.5 ? 'down' : 'center'; });
      Object.assign(p, { legs: 'stand', stride: 0 }); me.bob = 0;
      await wait(180, g);
      // Whoomp.
      Object.assign(p, { variant: 'puffed', eyes: 'wide' });
      me.target = { bw: art[0].length, bh: art.length, leg: 2, view: 'front', face: 1 };
      sparks.power = 1;
      wisps(me, 5, { rise: 8, spread: 9 });
      await animate(900, g, t => { me.rot = 0.02 * Math.sin(t * 70); });
      me.rot = 0;
      // It holds very still, looking at its nose, where a spark sits...
      p.eyes = 'down';
      sparks.power = 0.5;
      const nose = () => { const q = pointOf(me, [8, 8]); return { x: q.x, y: q.y }; };
      const t0 = clockNow();
      while (clockNow() - t0 < 750) { const q = nose(); fx.emit({ kind: 'square', x: q.x + rand(-1, 1) * s, y: q.y + rand(-1, 1) * s, life: 90, size: 0.8, color: pick(SPARK) }); await wait(60, g); }
      // ...zap!
      sparks.power = 0;
      const q = nose();
      fx.burst(q.x, q.y, s, SPARK, 14, 14, 4, 340);
      p.variant = null; p.eyes = 'closed';
      setShape(me, 'normal', 'front');
      pulse(me, 'squash');
      wisps(me, 8, { rise: 6, spread: 9 });
      const up = animate(320, g, t => { me.jump = 4 * 6 * s * t * (1 - t); });
      await up;
      me.jump = 0;
      await say(g, 'Baa!', 600);
      // A shake, and nothing happened.
      await animate(480, g, t => { me.rot = lerp(0.1, 0, t) * Math.sin(t * Math.PI * 8); });
      me.rot = 0; p.eyes = pick(['left', 'right']);
      await wait(500, g);
    } finally {
      props.delete(sparks);
      me.rot = 0; me.jump = 0; me.bob = 0;
      if (p.variant === 'puffed') p.variant = null;
      Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
