// Letting itself down on a vine (the Jack-o'-lantern): it hops to the edge toward where it's going,
// hooks its curly tendril over it and hops off, and the vine catches it with a little bounce. Then
// it hangs from its stem like a pumpkin growing on the vine, holding on with both vine arms, and
// the vine grows longer and longer, letting it down slowly, swaying, drifting over toward the spot.
// It touches down, the vine lets go and curls back up out of sight, and a leaf comes fluttering
// down after it. Dropped (with no edge to hook onto), it just comes down with a thump and bounces.
//
// It's only a way down ("down": true): asked to go up, it takes the general way up it uses most,
// or jumps.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, lerp, rand } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { walkOn, upInstead } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';
import { sinkTo } from './descend.js';
import { rock } from './pumpkinhop.js';

const SINK = 13;                 // how fast the vine lets it down, its pixels per second
const G = 300;                   // gravity, its pixels per second squared
const DUST = ['#E9E2D8', '#D8CFC2'];

// The top of its stem, where the vine holds it.
const stemTop = me => bodyPoint(me, (me.view === 'side' && me.design.body.side?.stem) || me.design.body.stem || [7, 0]);

// The vine, from where it's hooked (anchor(), read live) to the top of its stem (or, while it curls
// back up, `reach` of the way there), wavy, with a leaf now and then. Drawn behind it.
function vineProp(me, anchor) {
  const now0 = clockNow(), color = tag => me.look.color(tag, 0, 0, now0);
  const [vine, dark, leaf] = ['@V', '@v', '@G'].map(color);
  const v = { kind: 'vine', owner: me, reach: 1, draw() {
    const s = me.s, a = anchor(), b = stemTop(me), ctx = env.ctx;
    if (!a) return;
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), n = Math.floor(len * v.reach / s);
    if (n < 1) return;
    const ux = dx / len, uy = dy / len;
    // A little curl where it's hooked, then the vine down, waving a pixel to either side.
    for (const [cx, cy] of [[-1, -1], [0, -2], [1, -1]]) { ctx.fillStyle = dark; ctx.fillRect(Math.round(a.x + cx * s - s / 2), Math.round(a.y + cy * s - s / 2), s, s); }
    for (let k = 0; k <= n; k++) {
      const wave = Math.round(Math.sin(k * 0.7) * 0.8);
      const x = a.x + ux * k * s - uy * wave * s, y = a.y + uy * k * s + ux * wave * s;
      ctx.fillStyle = k % 2 ? vine : dark;
      ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
      if (k % 6 === 3) {                                    // a leaf off to one side
        const side = (k / 6) % 2 < 1 ? 1 : -1;
        ctx.fillStyle = leaf;
        ctx.fillRect(Math.round(x - uy * side * s - s / 2), Math.round(y + ux * side * s - s / 2), s, s);
      }
    }
  } };
  props.add(v);
  return v;
}

// A leaf fluttering down from (x, y).
function leafFalls(me, x, y) {
  const leaf = me.look.color('@G', 0, 0, clockNow()), s = me.s;
  fx.emit({ kind: 'square', x, y, vx: rand(-2, 2) * s, vy: 9 * s, life: 1400, size: 0.9, color: leaf, fade: 1, wobble: true });
}

// Off the edge of `ledge` toward the spot, and down on the vine.
async function offTheEdge(g, ledge, spot) {
  const me = g.me, p = me.pose, s = me.s, q = ledge.geom();
  let end = spotPoint(me, spot);
  if (!q || !end) return;
  // The edge toward the spot, or, when the spot is under this surface, the edge nearer to it.
  let dir = Math.sign(end.x - me.x) || me.face || 1;
  if ((end.x - (dir > 0 ? q.x2 : q.x1)) * dir < 0) dir = end.x - q.x1 < q.x2 - end.x ? -1 : 1;
  const edgeX = () => { const e = ledge.geom(); return e ? (dir > 0 ? e.x2 : e.x1) : null; };
  if (!(await walkOn(ledge, edgeX() - dir * 3 * s, g, { stayTurned: true })) || edgeX() === null) return;
  // The tendril hooks over the edge, and off it hops: the vine catches it.
  const at = edgeX() - ledge.geom().x1, anchor = () => { const e = ledge.geom(); return e ? { x: e.x1 + at - dir * s, y: e.y } : null; };
  const vine = vineProp(me, anchor);
  try {
    setShape(me, 'normal', 'front');
    Object.assign(p, { armL: 'up', armR: 'up' });
    const x0 = me.x, y0 = me.y;
    await animate(420, g, t => { me.x = x0 + dir * 6.5 * s * t; me.y = y0 - 3 * s * Math.sin(Math.PI * t) + 16 * s * t * t; });
    // The bounce as the vine goes taut.
    const y1 = me.y;
    me.rotAround = 'top';
    await animate(420, g, t => { me.y = y1 - 2.5 * s * Math.sin(Math.PI * t) * (1 - t); me.rot = -dir * 0.12 * Math.sin(t * Math.PI * 2) * (1 - t * 0.5); });
    // Down it goes, swaying, the vine growing longer.
    let swayed = 0;
    end = spotPoint(me, spot) || end;
    end = await sinkTo(g, spot, end, { vy: 0, sink: SINK, caught: () => true, each: dt => {
      swayed += dt;
      me.rot = Math.sin(swayed * 2.6) * 0.07;
    } });
    me.rot = 0; me.rotAround = 'feet';
    // Down: a little bounce, and the vine lets go and curls back up.
    Object.assign(p, { armL: 'side', armR: 'side' });
    fx.burst(me.x, me.y, s, DUST, 4, 4, 0, 260);
    const top = stemTop(me);
    leafFalls(me, top.x + rand(-4, 4) * s, top.y - 6 * s);
    await Promise.all([rock(g, dir, 0.08, 280), animate(560, g, t => { vine.reach = 1 - t; })]);
  } finally { props.delete(vine); }
  setShape(me, 'normal', 'front');
  await wait(140, g);
}

// Dropped, or no edge to hook onto: down with a thump, a bounce and a smaller one, and it rocks still.
async function thump(g, spot) {
  const me = g.me, s = me.s, x0 = me.x, y0 = me.y;
  let end = spotPoint(me, spot);
  if (!end) return;
  const T = Math.sqrt(2 * Math.max(1, end.y - y0) / (G * s)) * 1000;
  Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'wide' });
  await animate(T, g, t => { end = spotPoint(me, spot) || end; me.x = lerp(x0, end.x, t); me.y = y0 + (end.y - y0) * t * t; });
  me.y = end.y;
  Object.assign(me.pose, { armL: 'side', armR: 'side' });
  for (const [h, ms] of [[4, 300], [1.5, 200]]) {
    fx.burst(me.x, me.y, s, DUST, h > 2 ? 7 : 4, h > 2 ? 6 : 4, 0, 300);
    await animate(ms, g, t => { me.jump = 4 * h * s * t * (1 - t); });
    me.jump = 0;
  }
  me.pose.eyes = 'center';
  await rock(g, 1, 0.1, 300);
}

export default {
  label: 'Vine drop',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);    // not down: another way up, or a jump
    const on = from?.geom();
    try {
      if (on && Math.abs(on.y - me.y) < 3 && me.x >= on.x1 - 2 && me.x <= on.x2 + 2 && end.y - me.y > 23 * me.s && may(g, 'big')) await offTheEdge(g, from, spot);
      else await thump(g, spot);
    } finally {
      me.jump = 0; me.rot = 0; me.rotAround = 'feet';
      Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
