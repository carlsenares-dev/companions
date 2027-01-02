// Getting about on bamboo, the red panda's way far. Up or across, a cane shoots up beside it, it climbs
// up, hand over hand, and at the top the cane bends under it, all the way over, and sets it down where it
// wanted to go. It steps off, and the cane whips back up, shedding leaves, and is gone.
//
// Down, a cane grows up to it from the place it's going to, and it climbs down that head first: red pandas
// can turn their ankles right round, one of the few animals that can.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { tailBehind } from './climb.js';
import { bezier } from './water.js';

const CANE = { light: '#A9D672', mid: '#7FBF57', dark: '#4C8F45' };
const LEAF = ['#6DB65A', '#8FCB62', '#4C8F45'];
const DUST = ['#E9E2D8', '#D8CFC2'];
const WHIP = 1100;               // how long the cane whips about once it's let go (ms)

// The cane from its foot (foot(), read live), `h` of its pixels tall, bent (0..1) over toward `to()`, grown
// (0..1). at(u) is a point along it with the way it runs there (an angle: -90 degrees is straight up).
export function caneProp(me, foot, h, to = null) {
  const cane = { kind: 'cane', owner: me, grown: 0, bend: 0, s: me.s, let: null };
  cane.at = u => {
    const s = cane.s, a = foot(), e = to?.() || a, k = cane.bend * Math.PI / 2, top = a.y - h * s;
    // Its tip goes round in a quarter circle, from straight above its foot to the place it bends to.
    const tip = cane.tip ?? { x: a.x + (e.x - a.x) * Math.sin(k), y: e.y + (top - e.y) * Math.cos(k) };
    const c1 = { x: a.x, y: lerp(a.y, top, 0.4) }, c2 = { x: lerp(a.x, tip.x, 0.12), y: lerp(lerp(a.y, top, 0.75), top - 5 * s, Math.sin(k)) };
    if (cane.low) {
      c1.y = lerp(c1.y, top, Math.sin(k));
      c2.x = a.x; c2.y = tip.y - 6 * s;
    }
    const b = bezier(a, c1, c2, tip, u), q = bezier(a, c1, c2, tip, Math.min(1, u + 0.02)), o = u > 0.98 ? bezier(a, c1, c2, tip, u - 0.02) : null;
    return { x: b.x, y: b.y, angle: o ? Math.atan2(b.y - o.y, b.x - o.x) : Math.atan2(q.y - b.y, q.x - b.x) };
  };
  const leaf = (ctx, x, y, side, tone) => {
    const s = cane.s;
    ctx.fillStyle = LEAF[tone];
    for (const [c, r] of [[1, 0], [2, 0], [2, 1], [3, 1], [4, 2]]) ctx.fillRect(Math.round(x + side * c * s), Math.round(y + r * s), s, s);
  };
  cane.draw = now => {
    if (cane.let !== null) {                                    // let go: it whips back and forth, and sinks away
      const t = (now - cane.let) / WHIP;
      if (t >= 1) { props.delete(cane); return; }
      cane.bend = Math.cos(t * Math.PI * 4.5) * Math.pow(1 - t, 2.2) * 0.9;
      cane.grown = t < 0.6 ? 1 : 1 - easeInOut((t - 0.6) / 0.4);
    }
    if (cane.grown < 0.02) return;
    const s = cane.s, n = Math.round(h * 1.15), ctx = env.ctx;
    for (let k = 0; k <= n * cane.grown; k += cane.low ? 0.25 : 1) {
      const p = cane.at(k / n), joint = Math.floor(k) % 7 === 6;
      ctx.fillStyle = joint ? CANE.dark : CANE.mid;
      ctx.fillRect(Math.round(p.x - s), Math.round(p.y - s), 2 * s, s + 1);
      ctx.fillStyle = joint ? CANE.dark : CANE.light;
      ctx.fillRect(Math.round(p.x - s), Math.round(p.y - s), s, s + 1);
      if (joint && Number.isInteger(k) && k > 8 && k < n - 2) leaf(ctx, p.x, p.y, (k / 7 | 0) % 2 ? 1 : -1, k % 3);
    }
    // A tuft of leaves at its tip.
    const tip = cane.at(cane.grown);
    if (cane.grown > 0.1) for (const [side, r, tone] of [[1, -2, 1], [-1, -2, 0], [1, 0, 2]]) leaf(ctx, tip.x, tip.y + r * s, side, tone);
  };
  props.add(cane);
  return cane;
}

export const shed = (x, y, s, n = 5) => {
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y: y + rand(-2, 2) * s, vx: rand(-9, 9) * s, vy: rand(-6, 3) * s, g: 16 * s, life: rand(700, 1200), size: rand(0.6, 1), color: pick(LEAF), fade: 1 });
};

// Holding on to the cane at u: its feet on it, its body along it (side-on, turned the way the cane runs).
function cling(me, cane, u, face, down = false) {
  const p = cane.at(u);
  me.x = p.x; me.y = p.y;
  me.rot = down ? face * Math.PI / 2 : face > 0 ? p.angle : p.angle + Math.PI;
  // (Past level it leans back: it never hangs head down over the place it's set down at.)
  if (!down) { let a = Math.atan2(Math.sin(me.rot), Math.cos(me.rot)); if (a * face > 0.35) a = face * 0.35; me.rot = a; }
}

async function climbAndBend(spot, g) {
  const me = g.me, p = me.pose, s = me.s, goal = () => spotPoint(me, spot);
  let end = goal();
  if (!end) return;
  const face = Math.sign(end.x - me.x) || 1, x0 = me.x, y0 = me.y;
  const h = clamp(Math.max((y0 - end.y) / s + 14, Math.abs(end.x - x0) / s * 0.45, 26), 26, Math.max(26, y0 / s - 14));
  setShape(me, 'side', 'side', face);
  p.eyes = 'up';
  const foot = { x: x0 + face * 3 * s, y: y0 }, cane = caneProp(me, () => foot, h, () => { end = goal() || end; return end; });
  fx.burst(foot.x, foot.y, s, DUST, 7, 6, 0, 320);
  await animate(420, g, t => { cane.grown = easeOut(t); });
  p.eyes = 'center';
  // A spring onto it, as high as its rear and its tail need to be clear of the ground, and up it goes, in quick pulls.
  me.rotAround = 'feet';
  p.legs = 'walk';
  const u0 = (me.shapes.side.bw / 2 + tailBehind(me)) / (h * 1.1), on = cane.at(u0);
  await animate(240, g, t => { me.x = lerp(x0, on.x, t); me.rot = -face * Math.PI / 2 * easeInOut(t); me.y = lerp(y0, on.y, easeOut(t)); });
  const pulls = Math.max(4, Math.round(h / 5));
  await animate(pulls * 130, g, t => {
    const k = t * pulls, f = Math.floor(k), u = lerp(u0, 0.96, Math.min(1, (f + easeInOut(k - f)) / pulls));
    p.stride = k * Math.PI;
    cling(me, cane, u, face);
    cane.bend = 0.12 * t * t;
  });
  // The cane gives: over it bends, slowly and then all at once, and it rides along.
  p.legs = 'stand'; p.stride = 0;
  p.eyes = 'wide';
  shed(me.x, me.y, s, 3);
  await animate(clamp(520 + Math.abs(end.x - x0) / s * 7, 600, 1200), g, t => { cane.bend = lerp(0.12, 1, t * t * (1.6 - 0.6 * t)); cling(me, cane, lerp(0.96, 1, t), face); });
  // Set down; it lets go, and up the cane whips.
  end = goal() || end;
  Object.assign(me, { x: end.x, y: end.y, rot: 0 });
  cane.let = clockNow();
  shed(me.x, me.y - 6 * s, s, 7);
  p.eyes = 'center';
  pulse(me, 'sideSquash');
  await wait(260, g);
  setShape(me, 'normal', 'front');
  await wait(180, g);
}

async function headFirst(spot, g) {
  const me = g.me, p = me.pose, s = me.s, goal = () => spotPoint(me, spot);
  let end = goal();
  if (!end) return;
  const face = Math.sign(end.x - me.x) || 1, x0 = me.x, y0 = me.y, h = (end.y - y0) / s + 7;
  setShape(me, 'side', 'side', face);
  p.eyes = 'down';
  const cane = caneProp(me, () => { end = goal() || end; return end; }, h);
  fx.burst(end.x, end.y, s, DUST, 7, 6, 0, 320);
  await animate(clamp(h * 9, 420, 900), g, t => { cane.grown = easeOut(t); });
  p.eyes = 'center';
  const top = 9 / h;
  // A leap over to its top...
  me.rotAround = 'feet';
  const from = { x: x0, y: y0 }, far = Math.abs(end.x - x0);
  p.legs = 'walk'; p.stride = Math.PI / 2;
  await animate(clamp(far * 1.5, 320, 760), g, t => {
    const at = cane.at(1 - top);
    me.x = lerp(from.x, at.x, t); me.y = lerp(from.y, at.y, t) - 4 * clamp(far * 0.15, 3 * s, 12 * s) * t * (1 - t);
    me.rot = face * Math.PI / 2 * easeInOut(clamp((t - 0.35) / 0.65, 0, 1));
  });
  shed(me.x, me.y - 4 * s, s, 4);
  // ...and down it, head first, hand over hand.
  const steps = Math.max(4, Math.round(h / 6)), body = me.shapes.side.bw / 2 / h;
  await animate(steps * 150, g, t => {
    const k = t * steps, f = Math.floor(k), u = lerp(1 - top, body, (f + easeInOut(k - f)) / steps);
    p.stride = k * Math.PI;
    cling(me, cane, u, face, true);
  });
  // At the bottom it comes off onto its feet.
  p.legs = 'stand'; p.stride = 0;
  const y1 = me.y;
  await animate(240, g, t => { me.rot = face * Math.PI / 2 * (1 - easeOut(t)); me.y = lerp(y1, end.y, easeOut(t)); });
  me.rot = 0;
  cane.let = clockNow();
  pulse(me, 'sideSquash');
  await wait(260, g);
  setShape(me, 'normal', 'front');
  await wait(180, g);
}

export default {
  label: 'Climbs bamboo',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    try {
      await (end.y - me.y > 18 * me.s ? headFirst : climbAndBend)(spot, g);
    } finally { Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); Object.assign(me.pose, { legs: 'stand', stride: 0, eyes: 'center' }); }
  },
};
