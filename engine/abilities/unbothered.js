// Unbothered, the capybara's way with a pest: it doesn't care. It lets the bug come right up,
// climb onto it and wander about on top of its head, and shuts its eyes, at peace. A long, calm
// moment. Then, ever so slowly, it tilts (the whole of it, a smooth tilt at its feet) and the bug
// slides off, tumbles down and lands on its back. It straightens up again and sighs, content.
// In a duel it does what it does to anyone in its way: a slow, firm nudge of its big nose.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, rand, lerp, easeInOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { topAt } from './ontop.js';
import { sigh } from './onsen.js';

const TILT = 0.22;                    // how far it tilts to let the bug slide off (radians)
const PUSH = 3;                       // how far its nudge pushes forward (its pixels)

// A point on top of it, `u` of its width from its middle, turned with it (me.rot, at its feet).
function onTop(me, u) {
  const q = topAt(me, clamp(u, -1, 1)) || { x: me.x, y: me.y - (me.shape.bh + me.shape.leg) * me.s };
  const x = q.x + (Math.abs(u) > 1 ? (u - Math.sign(u)) * me.shape.bw / 2 * me.s : 0);
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot), dx = x - me.x, dy = q.y - me.y;
  return { x: me.x + dx * cos - dy * sin, y: me.y + dx * sin + dy * cos };
}

// The pest walks the way it faces from where it is to `to` (screen points, read live) over ms.
async function crawl(g, mite, from, to, ms) {
  await animate(ms, g, t => {
    const a = from(), b = to(), k = easeInOut(t);
    mite.x = lerp(a.x, b.x, k); mite.y = lerp(a.y, b.y, k);
  });
}


// The nudge, in a duel: side-on, its head lowered, it leans back and pushes forward, slow and firm.
async function nudge(g, mite) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, x0 = me.x;
  const base = me.anchor ? baseOf(me.anchor) : null;
  me.moving = true;
  try {
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    me.rotAround = 'feet';
    await animate(420, g, t => { const k = easeInOut(t); me.rot = -dir * 0.06 * k; p.nod = 0.35 * k; });
    await animate(170, g, t => { me.rot = dir * 0.05 * t; me.x = x0 + dir * PUSH * s * t; p.nod = 0.35 * (1 - t); });
    mite.hit = 1;
    fx.burst(me.x + dir * (me.shape.bw / 2 + 1) * s, me.y - 5 * s, s, ['#FFFFFF', '#E9E2D8', mite.colors[0]], 7, 8, 20, 300);
    killMite(mite);
    await wait(260, g);
    await animate(500, g, t => { me.rot = dir * 0.05 * (1 - t); me.x = lerp(x0 + dir * PUSH * s, x0, easeInOut(t)); });
  } finally {
    me.moving = false; me.rot = 0; p.nod = 0;
    const q = base?.geom();
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
  }
}

export default {
  label: 'Unbothered, then a nudge',
  async attack(g, mite) {
    if (mite.foe) return nudge(g, mite);
    const me = g.me, p = me.pose, s = me.s, side = Math.sign(mite.x - me.x) || 1, half = me.shape.bw / 2 * s;
    setShape(me, 'normal', 'front');
    snapShape(me);
    // It comes right up, and with a little leap it lands on top of it.
    await miteTo(g, mite, me.x + side * (half + 6 * s), 900);
    if (!mite.alive) return;
    const start = { x: mite.x, y: mite.y };
    mite.ledge = null;
    mite.face = -side;
    await animate(520, g, t => {
      const q = onTop(me, side * 0.75);
      mite.x = lerp(start.x, q.x, t); mite.y = lerp(start.y, q.y, t) - Math.sin(Math.PI * t) * 8 * s;
    });
    fx.burst(mite.x, mite.y, s, ['#E9E2D8', '#D8CFC2'], 3, 3, 10, 220);
    let u = side * 0.75;
    p.variant = 'bliss';                                       // eyes shut: not a care in the world
    // It wanders about up there a bit.
    for (const to of [rand(-0.3, 0.1) * side, rand(0.2, 0.5) * -side]) {
      mite.face = Math.sign(to - u) || mite.face;
      const from = u;
      await crawl(g, mite, () => onTop(me, from), () => onTop(me, to), 900);
      u = to;
      await wait(rand(500, 900), g);
    }
    // A long, calm moment.
    await wait(900, g);
    sigh(me);
    await wait(700, g);
    // It tilts, ever so slowly, and the bug slides off the low side, faster and faster.
    const dir = Math.random() < 0.5 ? 1 : -1;
    me.rotAround = 'feet';
    try {
      await animate(900, g, t => { me.rot = dir * TILT * easeInOut(t); const q = onTop(me, u); mite.x = q.x; mite.y = q.y; });
      mite.face = dir;
      const u0 = u, t0 = clockNow();
      for (;;) {                                               // sliding down its top
        await tick(g);
        const t = (clockNow() - t0) / 1000;
        u = u0 + dir * 2.4 * t * t;
        const q = onTop(me, u);
        mite.x = q.x; mite.y = q.y;
        if (Math.abs(u) > 1.15) break;
      }
      // ...off the edge, tumbling down to the ground, where it lands on its back.
      const x0 = mite.x, y0 = mite.y, floor = me.y;
      await animate(Math.max(200, Math.sqrt(Math.max(1, floor - y0) / (300 * s)) * 1400), g, t => {
        mite.x = x0 + dir * 6 * s * t; mite.y = lerp(y0, floor, t * t);
      });
      killMite(mite);
      await wait(300, g);
      await animate(700, g, t => { me.rot = dir * TILT * (1 - easeInOut(t)); });
    } finally { me.rot = 0; }
    sigh(me);
    await wait(500, g);
    p.variant = null;
  },
};
