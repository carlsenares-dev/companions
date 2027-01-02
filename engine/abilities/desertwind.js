// Blowing away on the desert wind (Anubis), the jackal of the desert's edge where the tombs are: sand
// starts to stir round his feet, he shuts his eyes, and he blows away as sand, grains of his own
// black and gold and linen streaming off him on the wind until he's gone. A ribbon of sand, a few
// grains glinting gold, sweeps up in an arc across the screen to the spot, whirls round there, and
// he forms again out of the whirl, which settles in a little puff at his feet.

import { env, wait, animate, lerp, rand, pick, clamp, easeInOut, easeOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { letterColor } from './fire.js';
import { hurried } from './souls.js';
import { SPARKS } from './gilded.js';

export const SAND = ['#EBD08E', '#D6B068', '#BC924D', '#9E7839'];
const SPEED = 110;           // his pixels per second along the way, about
const GRAINS = 40;

// His own colors (as he looks now), for the grains he blows away into.
const ownColors = me => ['K', 'G', 'W', 'B'].map(k => letterColor(me, k)).filter(Boolean);

const bez = (p, t) => {
  const u = 1 - t;
  return { x: u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x,
    y: u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y };
};

// The ribbon of sand on its way: a prop whose grains trail behind o.head (0..1 along path()), or
// whirl round o.whirl ({ x, y, r }) when that's set.
function ribbon(me, path) {
  const grains = Array.from({ length: GRAINS }, (_, i) => ({ lag: (i / GRAINS) * 0.22, side: rand(-1, 1), ph: rand(0, 6.3), gold: i % 7 === 3, c: pick(SAND) }));
  const o = { kind: 'sand', owner: me, head: 0, whirl: null, alpha: 1 };
  o.drawFront = now => {
    const ctx = env.ctx, a = ctx.globalAlpha, s = me.s, k = Math.max(1, Math.round(s)), p = path();
    for (const gr of grains) {
      let q;
      if (o.whirl) {
        const ang = now / 90 + gr.ph * 3, r = o.whirl.r * (0.4 + 0.6 * Math.abs(gr.side));
        q = { x: o.whirl.x + Math.cos(ang) * r, y: o.whirl.y - (gr.lag / 0.22) * o.whirl.h + Math.sin(ang) * r * 0.3 };
      } else {
        const t = clamp(o.head - gr.lag, 0, 1);
        if (t <= 0 && o.head < 1) continue;
        const b = bez(p, t), b2 = bez(p, clamp(t + 0.02, 0, 1)), dx = b2.x - b.x, dy = b2.y - b.y, len = Math.hypot(dx, dy) || 1;
        const off = (gr.side * 3.5 * (1 - gr.lag * 2) + Math.sin(now / 70 + gr.ph) * 1.2) * s;
        q = { x: b.x - (dy / len) * off, y: b.y + (dx / len) * off };
      }
      ctx.globalAlpha = a * o.alpha * (gr.gold ? 1 : 0.9);
      ctx.fillStyle = gr.gold && Math.sin(now / 60 + gr.ph) > 0 ? SPARKS[0] : gr.gold ? SPARKS[2] : gr.c;
      ctx.fillRect(Math.round(q.x - k / 2), Math.round(q.y - k / 2), k, k);
    }
    ctx.globalAlpha = a;
  };
  props.add(o);
  return o;
}

// A grain blowing off him (or off the whirl), on the wind toward dir.
function grain(me, x, y, dir, colors) {
  const s = me.s;
  fx.emit({ kind: 'square', x, y, vx: dir * rand(10, 24) * s, vy: rand(-7, 2) * s, g: 4 * s,
    life: rand(380, 700), size: rand(0.45, 0.75), color: pick(colors), shrink: true, fade: 0.9 });
}

export default {
  leaves(me, x, y) {
    for (let i = 0; i < 12; i++) fx.emit({ kind: 'square', owner: me, x, y: y - me.s, vx: (i - 5.5) * 3 * me.s,
      vy: -(6 + i % 5 * 4) * me.s, g: 28 * me.s, life: 360, color: SAND[i % SAND.length], shrink: true, fade: 1 });
  },
  label: 'Desert wind',
  size: 'big',
  async travel(spot, g0) {
    const g = hurried(g0), me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    me.moving = true;
    let sand = null;
    try {
      // Sand stirs round his feet; he shuts his eyes...
      const s0 = me.s, h0 = (me.shape.bh + me.shape.leg) * s0, w0 = me.shape.bw * s0;
      await animate(420, g, () => { if (Math.random() < 0.6) grain(me, me.x + rand(-0.7, 0.7) * w0, me.y - rand(0, 2) * s0, dir, SAND); });
      p.eyes = 'closed';
      // ...and blows away as sand, from the top down, on the wind.
      const mine = [...ownColors(me), ...SAND];
      await animate(700, g, t => {
        me.alpha = 1 - easeInOut(t);
        for (let n = 0; n < 3; n++) grain(me, me.x + rand(-0.5, 0.5) * w0, me.y - h0 * (1 - t * rand(0.6, 1)), dir, mine);
      });
      me.alpha = 0;
      // A ribbon of sand sweeps across to the spot in an arc.
      const from = { x: me.x, y: me.y - h0 / 2 };
      const path = () => {
        end = spotPoint(me, spot) || end;
        const to = { x: end.x, y: end.y - h0 / 2 }, dist = Math.hypot(to.x - from.x, to.y - from.y);
        const peak = Math.min(from.y, to.y) - clamp(dist * 0.25, 14 * s0, 60 * s0);
        return [from, { x: lerp(from.x, to.x, 0.25), y: peak }, { x: lerp(from.x, to.x, 0.75), y: peak }, to];
      };
      sand = ribbon(me, path);
      const len = Math.hypot(end.x - from.x, end.y - from.y) + 40 * s0;
      await animate(clamp(len / (SPEED * s0), 0.7, 2.2) * 1000, g, t => {
        sand.head = easeInOut(t) * 1.22;
        const q = bez(path(), clamp(sand.head, 0, 1));
        if (sand.head < 1 && Math.random() < 0.7) fx.emit({ kind: 'square', x: q.x + rand(-2, 2) * s0, y: q.y + rand(-2, 2) * s0, vx: rand(-3, 3) * s0, vy: rand(1, 5) * s0,
          life: rand(300, 550), size: rand(0.5, 0.8), color: pick(SAND), shrink: true, fade: 0.9 });
      });
      // It whirls round the spot, and he forms again out of it.
      Object.assign(me, { x: end.x, y: end.y, s: spotScale(me, spot) });
      const s = me.s, h = (me.shape.bh + me.shape.leg) * s;
      sand.whirl = { x: me.x, y: me.y - s, r: 8 * s, h };
      await animate(700, g, t => {
        sand.whirl.r = 8 * s * (1 - 0.6 * t);
        me.alpha = easeOut(clamp((t - 0.3) / 0.7, 0, 1));
      });
      me.alpha = 1;
      props.delete(sand); sand = null;
      fx.burst(me.x, me.y - s, s, SAND, 8, 6, 8, 360);
      pulse(me, 'stretch');
      p.eyes = 'center';
    } finally {
      if (sand) props.delete(sand);
      me.alpha = 1;
      p.eyes = 'center';
    }
    await wait(150, g);
  },
};
