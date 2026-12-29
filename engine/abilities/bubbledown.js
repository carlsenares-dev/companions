// Floating down in a speech bubble (Glyph): a letter belongs in one. A pale speech bubble puffs up
// around it, tail and all, it steps off the edge and floats down inside it, swaying gently, and as
// it touches down the bubble pops into a few specks. It comes down this way when it falls, too.
//
// It's only a way down ("down": true); asked to go up, it takes the general way up it uses most, or
// jumps.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, lerp, rand } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { upInstead, walkOn } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turn, squish, wobble } from './bounce.js';

const FILL = '#FFFFE1', EDGE = '#3A3A44';   // the speech bubbles' colors (speech.js)
const SINK = 17;                 // its pixels a second, floating down
const DRIFT = 14;                // its pixels a second sideways, at most

// The bubble around it, drawn behind it (it's inside): a rounded box with a thin edge and a tail
// at its bottom, `k` its size (0..1, puffing up), `alpha` see-through.
function bubbleProp(me) {
  const bubble = { kind: 'speechBubble', owner: me, k: 0, alpha: 0.92, draw() {
    if (bubble.k <= 0 || me.alpha <= 0) return;
    const ctx = env.ctx, s = me.s, u = Math.max(1, Math.round(s / 2)), n = me.shapes.normal;
    const w = (n.bw + 6) * s * bubble.k, h = (n.bh + 4) * s * bubble.k;
    const cx = me.x, cy = me.y - me.jump - (n.bh / 2) * s;
    const x = Math.round(cx - w / 2), y = Math.round(cy - h / 2), W = Math.round(w), H = Math.round(h);
    const r = 2 * u;
    // Edge, then fill inside it; corners cut round.
    ctx.fillStyle = EDGE;
    ctx.fillRect(x + r, y, W - 2 * r, H); ctx.fillRect(x, y + r, W, H - 2 * r); ctx.fillRect(x + u, y + u, W - 2 * u, H - 2 * u);
    ctx.fillStyle = FILL;
    ctx.fillRect(x + r, y + u, W - 2 * r, H - 2 * u); ctx.fillRect(x + u, y + r, W - 2 * u, H - 2 * r);
    // The tail, out of the bottom near its left, narrowing to a point.
    const tx = x + Math.round(W * 0.28);
    for (let k = 0; k < 3; k++) {
      const len = (3 - k) * u;
      ctx.fillStyle = EDGE; ctx.fillRect(tx - u, y + H - u + k * u, len + 2 * u, u);
      if (len > u) { ctx.fillStyle = FILL; ctx.fillRect(tx, y + H - u + k * u, len, u); }
    }
  } };
  props.add(bubble);
  return bubble;
}

export default {
  label: 'Speech bubble',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    turn(me, 0);
    // To the end of what it's on nearer the spot (where it is, if the spot is under it).
    const geo = from?.geom?.(), W = me.shapes.normal.bw;
    let dir = 0, edge = 0;
    if (geo) {
      dir = end.x > geo.x2 ? 1 : end.x < geo.x1 ? -1 : (end.x - geo.x1 < geo.x2 - end.x ? -1 : 1);
      edge = dir > 0 ? geo.x2 : geo.x1;
      if (!(await walkOn(from, edge - dir * (W / 2 - 3) * s0, g))) return;
    }
    const bubble = bubbleProp(me);
    try {
      // The bubble puffs up around it.
      p.eyes = 'up';
      await animate(260, g, t => { bubble.k = t < 0.7 ? (t / 0.7) * 1.1 : 1.1 - ((t - 0.7) / 0.3) * 0.1; });
      await wait(200, g);
      p.eyes = 'down';
      // A little hop off the edge, out over the side.
      if (dir) {
        const x0 = me.x, x1 = edge + dir * (W / 2 + 3) * s0;
        p.eyes = dir > 0 ? 'right' : 'left';
        await animate(320, g, t => { me.x = lerp(x0, x1, t); me.jump = 4 * 3 * s0 * t * (1 - t); });
        me.jump = 0;
      }
      // Off it floats: out over the edge, then down, swaying, drifting over to the spot.
      const t0 = clockNow();
      let x = me.x, last = t0;
      while (me.y < (end = spotPoint(me, spot) || end).y - 0.5) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000), ts = (now - t0) / 1000;
        last = now;
        const left = end.y - me.y;
        x += clamp(end.x - x, -DRIFT * s0 * dt * 1.6, DRIFT * s0 * dt * 1.6);
        me.y = Math.min(end.y, me.y + SINK * s0 * dt * clamp(ts * 2, 0.3, 1));
        me.x = x + Math.sin(now / 520) * 2 * s0 * clamp(left / (30 * s0), 0, 1);
        me.s = Math.round(lerp(s0, spotScale(me, spot), clamp(1 - left / (40 * s0), 0, 1)));
        if (ts > 0.4) p.eyes = Math.sin(now / 700) > 0 ? 'left' : 'right';
      }
      me.x = end.x; me.y = end.y;
      // Touchdown: the bubble pops.
      props.delete(bubble);
      const n = me.shapes.normal, cy = me.y - (n.bh / 2) * me.s;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 2 * Math.PI, r = (n.bw / 2 + 3) * me.s;
        fx.emit({ kind: 'square', x: me.x + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.8, vx: Math.cos(a) * 9 * me.s, vy: Math.sin(a) * 9 * me.s,
          life: rand(240, 380), size: rand(0.4, 0.6), color: i % 3 ? FILL : EDGE, shrink: true, fade: 0.9 });
      }
      p.eyes = 'center';
      squish(me, 2);
      await wait(90, g);
      await wobble(g, 2);
    } finally {
      props.delete(bubble);
      p.eyes = 'center';
      squish(me, 0);
    }
  },
};
