// Burning feathers flung like darts, the phoenix's: side-on, it raises its wings and the fire
// gathers in its feathers; with a beat of its wings three burning feathers fly at the pest in a fan,
// two thud into the ground beside it and the one in the middle strikes it. Once more, and all three
// strike: it burns up. The feathers stuck in the ground burn down and crumble to ash.
//
// The feathers are drawn in its fire (fire.js), so each outfit throws its own.

import { lerp, rand, pick, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { drawTurned, groundOf } from './weapons.js';
import { fireOf, flame, burning } from './fire.js';

const ASH = ['#B5ABA4', '#857A74', '#5A504C'];
const FLY = 260;                 // ms a feather takes to get there
const STICK = 900;               // ms a feather stuck in the ground burns before it crumbles

// A burning feather pointing up, its tip at (0, 0): a white-hot point, a vane of flame widening
// down one side, and the quill. Flickering.
const featherPx = (fire, now) => [[0, 0, fire[0]], [0, 1, flame(fire, 0, 1, now, 1)], [0, 2, flame(fire, 0, 2, now, 1.4)], [1, 2, flame(fire, 1, 2, now, 1)],
  [0, 3, flame(fire, 0, 3, now, 2)], [1, 3, flame(fire, 1, 3, now, 2.4)], [0, 4, flame(fire, 0, 4, now, 2.8)], [0, 5, fire[4]]];

// A feather as a prop, drawn in front of everyone: at (x, y) its tip, turned `angle` (clockwise from
// pointing up), fading with alpha.
export function featherProp(me, fire, x, y, angle) {
  const f = { kind: 'feather', owner: me, x, y, angle, alpha: 1 };
  f.drawFront = now => drawTurned(featherPx(fire, now), f.x, f.y, me.s, f.angle, null, now);
  props.add(f);
  return f;
}

// Where its feathers leave from: its back, up between its wings.
const wingPoint = (me, dir) => ({ x: me.x - dir * 3 * me.s, y: me.y - 13 * me.s });

// One beat of its wings: three feathers in a fan at the pest. `hits` says which of them strike it
// (the rest thud into the ground either side of it); resolves when they're all there.
async function volley(g, mite, fire, dir, hits, darts) {
  const me = g.me, s = me.s, p = me.pose;
  const ground = () => groundOf(mite);
  const target = () => ({ x: mite.x, y: Math.min(ground() - s, mite.y - 1.5 * s) });
  // Wings up, the fire gathering in its feathers.
  p.variant = 'flyup';
  await animate(380, g, t => {
    if (Math.random() < 0.6) {
      const w = wingPoint(me, dir), a = rand(0, Math.PI * 2), d = rand(4, 7) * s, life = rand(180, 260);
      fx.emit({ kind: 'square', x: w.x + Math.cos(a) * d, y: w.y + Math.sin(a) * d, vx: -Math.cos(a) * d / life * 1000, vy: -Math.sin(a) * d / life * 1000,
        life, size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), fade: 1 });
    }
    me.bob = -Math.round(t * s);
  });
  // The beat: down go its wings and off fly the feathers.
  p.variant = 'fly';
  await wait(60, g);
  p.variant = 'flydown';
  me.bob = 0;
  const shots = [-1, 0, 1].map((k, i) => {
    const from = wingPoint(me, dir), off = (k === 0 ? 0 : k * rand(5, 8)) * s;
    const goal = () => (hits.includes(k) ? target() : { x: mite.x + off, y: ground() });
    const f = featherProp(me, fire, from.x, from.y, 0);
    darts.push(f);
    let last = { x: from.x, y: from.y };
    const shot = wait(i * 50, g).then(() => animate(FLY, g, t => {
      const q = goal(), bulge = Math.sin(Math.PI * t) * (6 + Math.abs(k) * 3) * s;
      f.x = lerp(from.x, q.x, t); f.y = lerp(from.y, q.y, t) - bulge;
      if (Math.hypot(f.x - last.x, f.y - last.y) > 0.5) f.angle = Math.atan2(f.x - last.x, -(f.y - last.y));
      last = { x: f.x, y: f.y };
      if (Math.random() < 0.6) fx.emit({ kind: 'square', x: f.x, y: f.y, vx: rand(-2, 2) * s, vy: -rand(1, 4) * s, life: 200, size: 0.45, color: pick(fire.slice(0, 3)), fade: 0.8 });
    })).then(() => {
      if (hits.includes(k)) {
        fx.burst(f.x, f.y, s, [fire[0], fire[1], ...mite.colors.slice(0, 2)], 7, 8, 0, 300);
        fx.star(f.x, f.y - s, 260);
        props.delete(f);
        mite.hit = 1;
      } else {                                               // it sticks in the ground, burning
        f.y = ground() + s;
        fx.burst(f.x, f.y, s, fire.slice(1, 4), 4, 5, 0, 240);
      }
    });
    shot.catch(() => {});
    return shot;
  });
  await Promise.all(shots);
  p.variant = null;
}

export default {
  label: 'Flings burning feathers',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me), darts = [];
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    try {
      await volley(g, mite, fire, dir, [0], darts);
      mite.hit = 0;
      await wait(280, g);
      await volley(g, mite, fire, dir, [-1, 0, 1], darts);
      // It burns up.
      burning(me, mite.x, groundOf(mite), fire, { wide: 3, tall: 3, life: 900 });
      await wait(200, g);
      killMite(mite);
      // The feathers stuck in the ground burn down and crumble to ash.
      await animate(STICK, g, t => {
        for (const f of darts) {
          if (!props.has(f)) continue;
          if (Math.random() < 0.08) fx.emit({ kind: 'square', x: f.x, y: f.y - 3 * s, vx: rand(-1, 1) * s, vy: -rand(4, 8) * s, life: 300, size: 0.4, color: pick(fire.slice(0, 3)), fade: 0.9 });
          f.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        }
      });
      for (const f of darts) if (props.has(f)) { fx.burst(f.x, f.y - 2 * s, s, ASH, 4, 4, 10, 360); props.delete(f); }
    } finally {
      for (const f of darts) props.delete(f);
      me.pose.variant = null;
      me.bob = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
