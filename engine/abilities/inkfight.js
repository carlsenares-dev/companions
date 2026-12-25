// Fighting like an octopus, a different move each time: further off it squirts ink, a jet of it
// arcing over, and a dark cloud billows up where it lands; the pest gets lost in it (a puzzled "?"
// floats up) and when the ink clears it's gone. Close by, a tentacle shoots out and wraps round it,
// squeezes, lifts it up, gives it a shake and flings it away.
//
// In a duel it fights up close ("range": "near") and picks between the two: the ink still lands
// from afar (reach), and the other is caught in its cloud; the tentacle lifts the other right off
// its feet before it flings it (moving the stand-in takes hold of it, fights.js).

import { env, wait, animate, lerp, clamp, rand, easeOut, weighted } from '../core.js';
import { pointOf, setShape, pulse } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { tentacleProp, rootOf, reachOut, pullBack } from './tentacle.js';

const FAR = 18;                  // a pest further off than this (its pixels) is far
const AFAR = 64;                 // how far apart its ink still lands in a duel (screen-size pixels)
const INK = ['#1E1A2B', '#2C2540', '#40375C'];   // the ink: its middle, its body, its edge
const SPLASH = ['#2C2540', '#40375C', '#5A5078'];
const PUZZLED = [[0, -4], [1, -5], [2, -4], [2, -3], [1, -2], [1, 0]];   // a little "?"

// Where on the pest (or on the other companion, in a duel) a move lands: its middle.
const middleOf = mite => (mite.foe?.bbox ? { x: (mite.foe.bbox.l + mite.foe.bbox.r) / 2, y: (mite.foe.bbox.t + mite.foe.bbox.b) / 2 }
  : { x: mite.x, y: mite.y - 2 * mite.s });

// ---------- the ink cloud ----------
// A cloud of ink around at(), `size` of its pixels across: round puffs that swell up (k, 0..1),
// then drift up and thin away (gone, 0..1). Drawn in front of everyone, so what's in it is lost.
export function inkCloud(me, at, size) {
  const puffs = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + rand(-0.3, 0.3), d = i ? rand(0.25, 0.45) * size : 0;
    return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.75, r: (i ? rand(0.26, 0.36) : 0.42) * size, rise: rand(2, 5) };
  });
  const cloud = { kind: 'inkCloud', owner: me, k: 0, gone: 0, alpha: 1 };
  cloud.drawFront = () => {
    const ctx = env.ctx, s = me.s, a0 = ctx.globalAlpha, o = at();
    ctx.globalAlpha = a0 * (1 - cloud.gone);
    // Each puff as a round blot, its edge a little lighter than its middle; the edges first, so the
    // middles merge into one dark cloud.
    for (const layer of [0, 1, 2]) {
      for (const p of puffs) {
        const r = p.r * easeOut(cloud.k) * (1 + 0.3 * cloud.gone) - layer, cx = o.x / s + p.dx, cy = o.y / s + p.dy - p.rise * cloud.gone;
        if (r <= 0) continue;
        ctx.fillStyle = INK[2 - layer];
        for (let y = Math.floor(-r); y <= r; y++) {
          const w = Math.floor(Math.sqrt(r * r - y * y));
          ctx.fillRect(Math.round(cx - w) * s, Math.round(cy + y) * s, (2 * w + 1) * s, s);
        }
      }
    }
    ctx.globalAlpha = a0;
  };
  props.add(cloud);
  return cloud;
}

// A jet of ink from its mouth to to(), a droplet at a time, arcing over (ms long).
async function squirt(g, to, ms) {
  const me = g.me, s = me.s, from = pointOf(me, [5.5, 7]), end = to();
  const arc = clamp(Math.abs(end.x - from.x) * 0.25, 2 * s, 14 * s);
  await animate(ms, g, t => {
    const x = lerp(from.x, end.x, t), y = lerp(from.y, end.y, t) - Math.sin(Math.PI * t) * arc;
    fx.emit({ kind: 'square', x, y, vx: 0, vy: s, life: 260, size: rand(0.7, 1), color: INK[Math.floor(rand(0, 2))], shrink: true, fade: 1 });
  });
}

// From afar: a deep breath, and a jet of ink; a cloud billows up round the pest and it's lost in it.
const ink = {
  label: 'Squirts an ink cloud',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    let cloud = null;
    try {
      // It fills up and squirts.
      setShape(me, 'stretch', 'front');
      await wait(320, g);
      pulse(me, 'squash');
      await squirt(g, () => middleOf(mite), clamp(Math.abs(mite.x - me.x) / (90 * s), 0.25, 0.5) * 1000);
      const at = middleOf(mite), size = mite.foe ? Math.max(14, (mite.foe.shape.bh + mite.foe.shape.leg) * 1.1) : 12;
      fx.burst(at.x, at.y, s, SPLASH, 10, 9, 20, 380);
      cloud = inkCloud(me, () => middleOf(mite), size);
      await animate(380, g, t => { cloud.k = t; });
      // Lost in the ink: a bug bumbles about in it, puzzled; another companion takes the blow.
      if (mite.foe) mite.hit = 1;
      else {
        fx.emit({ kind: 'sprite', art: PUZZLED.map(([c, r]) => [c, r, '#FFFFFF']), x: at.x, y: at.y - 3 * s, vx: 0, vy: -4 * s, life: 1100, scale: Math.max(1, Math.round(s * 0.6)) });
        await miteTo(g, mite, mite.x + rand(-3, 3) * s, 400);
        await miteTo(g, mite, mite.x + rand(-3, 3) * s, 400);
      }
      await wait(300, g);
      mite.hit = 0;
      // It clears, drifting up, and the bug is gone: it got lost.
      if (!mite.foe) { mite.alive = false; props.delete(mite); }
      p.eyes = 'center';
      await animate(900, g, t => { cloud.gone = t; });
    } finally {
      if (cloud) props.delete(cloud);
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
    }
  },
};

// Up close: a tentacle shoots out and wraps round it, squeezes, lifts it off its feet, gives it a
// shake and flings it away.
const wrap = {
  label: 'Wraps it up in a tentacle',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 14 * s, 450);
    const grab = () => middleOf(mite);
    let arm = null, flight = null;
    try {
      arm = tentacleProp(me, { from: () => rootOf(me, dir), to: grab, bend: -dir * 0.3, front: true });
      await reachOut(g, arm, 200);
      arm.curl = 1.5;                                   // round it
      pulse(me, 'squash');
      fx.burst(grab().x, grab().y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 6, 6, 0, 260);
      mite.hit = 1;
      await wait(240, g);
      mite.hit = 0;
      // Up it goes, off its feet, and a good shake.
      const x0 = mite.x, y0 = mite.y;
      mite.ledge = null;
      p.eyes = 'up';
      await animate(380, g, t => { mite.y = y0 - 9 * s * easeOut(t); });
      for (let k = 0; k < 3; k++) {
        await animate(140, g, t => { mite.x = x0 + Math.sin(t * Math.PI * 2) * 2 * s; });
      }
      // And away: the tentacle flicks, and lets go.
      arm.curl = 0;
      const y1 = mite.y, far = dir * 30 * s;
      flight = animate(700, g, t => {
        mite.x = x0 + far * t;
        mite.y = lerp(y1, y0, t * t) - Math.sin(Math.PI * t) * 12 * s;
        mite.face = Math.floor(t * 10) % 2 ? 1 : -1;     // tumbling
      });
      flight.catch(() => {});                           // awaited below; cut short, it just stops
      await pullBack(g, arm, 200);
      arm = null;
      p.eyes = dir > 0 ? 'right' : 'left';
      await flight;
      if (!mite.foe) killMite(mite);
      await wait(250, g);
    } finally {
      if (arm) props.delete(arm);
      p.eyes = 'center';
    }
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'ink', move: ink, near: 1.5, far: 4, duel: 2, reach: AFAR },
  { id: 'wrap', move: wrap, near: 4, far: 1, duel: 2 },
];

export default {
  label: 'Squirts ink, wraps it in a tentacle',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
