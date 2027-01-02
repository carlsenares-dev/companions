// PostgreSQL housekeeping, elephant style: his trunk is the vacuum. Air rushes into it, he braces
// himself against the pull, and the pest is dragged off its feet, spinning and shrinking, and gone
// with a gulp. In a duel the other one is too big for that: it's stuck in the end of his trunk, and sneezed
// out again.
import { clockNow } from '../clock.js';
import { wait, animate, tick, lerp, clamp, rand, pick } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { trunkTip } from './slonikparts.js';
import { grab, homeOf, put, sizeOf, stuckIn, throwOut } from './caught.js';

const AIR = ['#FFFFFF', '#DDF2FF', '#BFE4F7'];

// Air rushing into his trunk from in front of it, in streaks.
function wind(me) {
  const m = trunkTip(me), s = me.s, dir = me.face;
  for (let i = 0; i < 2; i++) {
    const d = rand(8, 26) * s, x = m.x + dir * d, y = m.y + rand(-1, 1) * d * 0.35, t = rand(160, 260);
    fx.emit({ kind: 'square', x, y, vx: (m.x - x) / (t / 1000), vy: (m.y - y) / (t / 1000), life: t, size: rand(0.35, 0.6), color: pick(AIR), fade: 0.85 });
  }
}

// The pull, over ms, him leaning back against it: each(t) in every frame, t 0 to 1.
async function pull(g, ms, each = () => {}) {
  const me = g.me, p = me.pose, t0 = clockNow();
  me.rotAround = 'feet';
  p.legs = 'walk'; p.stride = -0.5;                               // braced
  try {
    while (clockNow() - t0 < ms) {
      await tick(g);
      const t = (clockNow() - t0) / ms;
      wind(me);
      me.rot = -me.face * (0.06 + 0.02 * Math.sin(clockNow() / 40));
      each(t);
    }
  } finally { me.rot = 0; p.legs = 'stand'; p.stride = 0; }
}

// The pest dragged to his trunk over ms, spinning and shrinking, and gone into it.
async function suckIn(g, mite, ms) {
  const me = g.me, x0 = mite.x, y0 = mite.y, s0 = mite.s;
  await pull(g, ms, t => {
    // It holds on at first (a wobble), then it's off and flying in.
    const m = trunkTip(me), u = clamp((t - 0.15) / 0.85, 0, 1), k = u * u;
    mite.x = lerp(x0, m.x, k) + (k === 0 ? Math.sin(t * 90) * 0.5 * me.s : 0);
    mite.y = lerp(y0, m.y, k) - Math.sin(Math.PI * k) * 3 * me.s;
    mite.s = Math.max(0.5, s0 * (1 - 0.75 * k));
    if (k > 0) mite.face = Math.floor(t * 20) % 2 ? 1 : -1;
  });
  mite.alpha = 0;
  // A gulp.
  const m = trunkTip(me);
  fx.burst(m.x, m.y, me.s, AIR, 8, 6, 0, 260);
  await wait(320, g);
}

// The other one in a duel: off its feet and over to him, and there it's stuck, its head looking out. Two gulps, and a sneeze.
async function trunkful(g, mite, dir) {
  const me = g.me, s = me.s, p = me.pose, F = mite.foe;
  await pull(g, 420);
  if (!grab(mite)) { await pull(g, 260); return; }
  const home = homeOf(mite), s0 = mite.s, small = Math.max(1, Math.round(s0 * 0.67)), h = sizeOf(F).h, from = { x: F.x, y: F.y - (h / 2) * s0 };
  let stuck = null;
  try {
    await pull(g, 460, t => {
      const q = trunkTip(me), k = t * t, z = k > 0.5 ? small : s0;
      put(mite, { x: lerp(from.x, q.x + dir * 3 * s, k), y: lerp(from.y, q.y, k) - Math.sin(Math.PI * k) * 5 * s + (h / 2) * z, s: z, rot: -dir * 1.5 * Math.PI * t });
    });
    stuck = stuckIn(me, mite, () => trunkTip(me), dir, small);
    for (const to of [0.9, 1]) {
      const at = stuck.deep;
      p.eyes = 'closed';
      await animate(110, g, t => { stuck.deep = lerp(at, to, t); me.rot = -dir * 0.05 * t; });
      p.eyes = 'wide';
      await animate(110, g, t => { stuck.deep = lerp(to, to - 0.35, t); me.rot = -dir * 0.05 * (1 - t); });
    }
    // Achoo!
    await animate(90, g, t => { me.rot = -dir * 0.12 * t; });
    p.eyes = 'closed'; me.rot = dir * 0.06;
    const q = trunkTip(me);
    props.delete(stuck);
    fx.burst(q.x, q.y, s, ['#FFFFFF', ...AIR, ...mite.colors], 14, 13, 0, 340);
    await throwOut(g, mite, home, { from: { x: q.x + dir * 4 * s, y: q.y, s: small }, s: s0, ms: 400, high: 6 });
    mite.down();
  } finally { if (stuck) props.delete(stuck); }
}

export default {
  label: 'Trunk vacuum',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    p.variant = 'vacuum';
    try {
      await wait(240, g);
      if (mite.foe) await trunkful(g, mite, dir);
      else {
        mite.ledge = null;
        await suckIn(g, mite, 1100);
        mite.alive = false;
        props.delete(mite);
        p.eyes = 'closed';
        await animate(260, g, t => { me.rot = -dir * 0.045 * Math.sin(Math.PI * t); });
      }
    } finally {
      me.rot = 0; p.variant = null; p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
