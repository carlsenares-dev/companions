// Getting somewhere far the way washing does: a line is strung up from here to there, two pegs clip it on
// by its cuff, and off it glides along the line, swaying, still dripping a little. Next to it there's
// always an empty peg, kept free for its twin. Over the spot the pegs let go and it drops.
//
// It hangs by the two top corners of its drawing, so it suits anything with a straight top.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, rand, easeOut, easeInOut, onPixel } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { blit, linePx } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

const LIFT = 5;                        // how high it's hung up (its pixels)
const PEG = ['#C99355', '#9A6A36'];    // a peg's wood, and its shade
const LINE = '#9FB2C4', LINE_SHADE = '#6C8093';

// A short line over a spot, with two pegs that can open above it.
export function shortLine(me, at) {
  const line = { kind: 'clothesline', owner: me, shown: 0, clips: 0, draw(now) {
    const { x, y } = at(), w = Math.round(8 * line.shown), px = [];
    if (!w) return;
    for (let c = -w; c < w; c++) px.push([c, -1, LINE], [c, 0, LINE_SHADE]);
    blit(px, x, y, me.s, now, null);
  }, drawFront(now) {
    if (line.clips <= 0) return;
    const { x, y, sway } = at(), px = [];
    for (const c of [-4, 3]) {
      const drop = Math.round(c * sway - 3 * (1 - line.clips));
      for (let r = -2; r < 2; r++) px.push([c, r + drop, PEG[0]], [c + 1, r + drop, PEG[1]]);
    }
    blit(px, x, y, me.s, now, null);
  } };
  props.add(line);
  return line;
}

// The line from a to b (screen points) over the companion hanging on it: straight to its two pegs, level
// between them and straight on.
function lineProp(me, a, b) {
  const L = { kind: 'clothesline', owner: me, a, b, shown: 0, pegs: 0, alpha: 1 }, dir = Math.sign(b.x - a.x) || 1;
  const at = () => { const sh = me.shape; return { x: me.x, y: me.y - me.jump + me.bob - (sh.bh + sh.leg + 1) * me.s }; };
  const clipped = () => [-me.face * 5, -me.face];                       // where its pegs are, from its middle (a peg is 2 wide)
  const level = ({ x, y }) => {
    const pegs = clipped(), ends = [Math.min(...pegs), Math.max(...pegs) + 2].map(c => ({ x: x + c * me.s, y }));
    return dir > 0 ? ends : ends.reverse();
  };
  L.draw = () => {
    const ctx = env.ctx, s = me.s, base = ctx.globalAlpha, to = { x: lerp(a.x, b.x, L.shown), y: lerp(a.y, b.y, L.shown) };
    const px = p => [Math.round(p.x / s), Math.round(p.y / s)], hung = L.pegs ? at() : null;
    const corners = hung ? [a, ...level(hung), to] : [a, to];
    ctx.globalAlpha = base * L.alpha;
    for (let i = 1; i < corners.length; i++) {
      for (const [c, r] of linePx(...px(corners[i - 1]), ...px(corners[i]), 0)) {
        ctx.fillStyle = LINE; ctx.fillRect(c * s, r * s, s, s);
        const half = onPixel((r + 0.5) * s); ctx.fillStyle = LINE_SHADE; ctx.fillRect(c * s, half, s, (r + 1) * s - half);
      }
    }
    ctx.globalAlpha = base;
  };
  L.drawFront = () => {
    if (!L.pegs) return;
    const ctx = env.ctx, s = me.s, { x, y } = at(), base = ctx.globalAlpha, [near] = level({ x, y }), free = -dir * 10;
    const up = lerp(a.y, near.y, clamp((x + (free + 1) * s - a.x) / (near.x - a.x || 1), 0, 1));
    ctx.globalAlpha = base * L.alpha;
    for (const [c, on] of [...clipped().map(c => [c, y]), [free, up]]) {   // its two, and the one for its twin, behind it on the line
      const X = Math.round(x / s + c) * s, Y = Math.round(on / s) * s;
      ctx.fillStyle = PEG[0]; ctx.fillRect(X, Y - s, s, 4 * s);
      ctx.fillStyle = PEG[1]; ctx.fillRect(X + s, Y - s, s, 4 * s);
    }
    ctx.globalAlpha = base;
  };
  props.add(L);
  return L;
}

const drip = me => fx.emit({ kind: 'square', x: me.x + rand(-2, 5) * me.face * me.s, y: me.y - me.jump, vy: 6 * me.s, g: 90 * me.s, life: 420, size: 0.8, color: '#8FD0EE', fade: 0.7 });

export default {
  label: 'Washing line',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s0 = me.s, x0 = me.x, y0 = me.y;
    const end = () => spotPoint(me, spot);
    const to = end();
    if (!to) return;
    const s1 = spotScale(me, spot), dir = Math.abs(to.x - x0) > s0 ? Math.sign(to.x - x0) : me.face, tall = me.shapes.normal.bh + me.shapes.normal.leg + 1;
    setShape(me, 'normal', 'front', dir);
    p.eyes = 'up';
    await wait(260, g);
    const up = y => Math.max(y, (tall + LIFT + 2) * s0);               // (never strung up above the screen)
    const a = { x: x0 - dir * 15 * s0, y: up(y0) - (tall + LIFT) * s0 }, b = { x: to.x + dir * 15 * s0, y: up(to.y) - (tall + LIFT) * s0 };
    const line = lineProp(me, a, b);
    try {
      // The line's strung, and the pegs come down on it.
      await animate(clamp(Math.hypot(b.x - a.x, b.y - a.y) / s0 * 3, 260, 560), g, t => { line.shown = easeOut(t); });
      const lift = y0 - (a.y + tall * s0);
      line.pegs = 1;
      me.rotAround = 'top';
      p.eyes = 'wide';
      await animate(240, g, t => { me.jump = lift * easeOut(t); });
      fx.burst(x0, y0, s0, ['#BFE6F7', '#8FD0EE'], 5, 5, 0, 320);
      p.eyes = dir > 0 ? 'right' : 'left';
      // Along it goes, swaying behind the pegs, dripping.
      const dist = Math.hypot(to.x - x0, to.y - y0) / s0, ms = clamp(dist * 14, 800, 2200);
      let next = 0, last = to;
      await animate(ms, g, t => {
        const now = clockNow(), k = easeInOut(t), at = end() || last;
        last = at;
        me.x = lerp(x0, at.x, k); me.y = lerp(y0 - lift, b.y + tall * s0, k);
        me.jump = -Math.sin(Math.PI * k) * 2.5 * s0;                   // (the line gives a little in the middle)
        me.rot = dir * (0.32 * Math.sin(Math.PI * Math.min(1, t * 1.6)) * (1 - t) + 0.1 * Math.sin(now / 150) * Math.sin(Math.PI * t));
        if (now > next) { drip(me); next = now + 170; }
      });
      me.rot = 0;
      await wait(120, g);
      // The pegs let go.
      p.eyes = 'down';
      const from = me.y, fall = (end() || last);
      me.jump = 0;
      line.pegs = 0;
      me.rotAround = 'feet';
      await animate(220, g, t => { const at = end() || fall; me.x = at.x; me.y = lerp(from, at.y, t * t); line.alpha = 1 - t; });
      me.s = s1;
      pulse(me, 'squash');
      fx.burst(me.x, me.y, s1, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 300);
      p.eyes = 'center';
      await wait(160, g);
    } finally {
      props.delete(line);
      me.jump = 0; me.rot = 0; me.rotAround = 'feet';
      p.eyes = 'center';
    }
  },
};
