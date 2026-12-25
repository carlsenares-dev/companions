// The far-shooter's arrows of sunlight (Apollo): his arrows are rays of the sun. A different move
// each time, never the same twice running:
//
// - A golden arrow: he turns side-on, the golden bow comes off his back, and as he draws, light
//   gathers on the arrowhead into a little sun. He looses; the arrow streaks to the pest in a line of
//   gold and bursts there into a sunburst, its rays flashing out round the pest, which is gone.
// - Rays from the sun: he raises the bow to the sky and looses an arrow straight up; high above, it
//   bursts into a small sun that blazes out, and the sun strikes down three rays of light at the
//   pest, one after another, the last one on it.
//
// Unlike Artemis's arrows (huntress.js), his never stick in the ground: they are light, and burst.
// In a duel he fights from afar ("range": "far"). It needs his bow and arrow (archery.js); the light
// is his outfit's (apollosun.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, weighted, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite } from '../acts.js';
import * as fx from '../particles.js';
import { takeBow, putAway, swing, aimAt, drawBow, loose, fly, arrowTip, markOf, streak, lower } from './archery.js';
import { glint } from './moonlight.js';
import { sparkle } from './sunlight.js';
import { sunOf, sunProp } from './apollosun.js';

// A sunburst where it strikes: a small sun that flares up with its rays out and fades, and sparks.
function sunburst(me, x, y, { r = 3, ms = 520 } = {}) {
  const burst = sunProp(me, { x, y, r: 1, rays: 0, glow: 1.4, front: true }), t0 = clockNow();
  const draw = burst.drawFront;
  burst.drawFront = now => {
    const t = (now - t0) / ms;
    if (t >= 1) { props.delete(burst); return; }
    burst.r = 1 + (r - 1) * easeOut(Math.min(1, t * 2.5));
    burst.rays = Math.min(1, t * 3);
    burst.alpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
    draw(now);
  };
  sparkle(me, x, y, 12, 13);
}

// A ray of light from `from` down to `to`: a bright line that flashes and fades over ms. In front.
function rayProp(me, from, to, { ms = 320 } = {}) {
  const s = me.s, sun = sunOf(me), t0 = clockNow();
  const prop = { kind: 'sunray', owner: me, alpha: 1, drawFront(now) {
    const t = (now - t0) / ms;
    if (t >= 1) { props.delete(prop); return; }
    const ctx = env.ctx, base = ctx.globalAlpha, a = base * (1 - t), n = Math.max(1, Math.round(Math.hypot(to.x - from.x, to.y - from.y) / s));
    for (const [w, col, k] of [[2, sun[2], 0.45], [1, sun[0], 1]]) {
      const u = Math.max(1, Math.round(s * w * 0.6));
      ctx.fillStyle = col;
      for (let i = 0; i <= n; i++) {
        ctx.globalAlpha = a * k * (0.35 + 0.65 * (i / n));
        ctx.fillRect(Math.round(lerp(from.x, to.x, i / n) - u / 2), Math.round(lerp(from.y, to.y, i / n) - u / 2), u, u);
      }
    }
    ctx.globalAlpha = base;
  } };
  props.add(prop);
  return prop;
}

const goldenArrow = {
  label: 'A golden arrow of sunlight',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, dir = Math.sign(mite.x - me.x) || 1, sun = sunOf(me);
    let arrow = null;
    try {
      await takeBow(g, dir);
      await swing(g, aimAt(me, markOf(mite)), 260);
      await drawBow(g, 300);
      me.pose.armR = aimAt(me, markOf(mite));
      // Light gathers on the arrowhead into a little sun.
      const tip = arrowTip(me), glow = sunProp(me, { x: tip.x, y: tip.y, r: 0.5, rays: 0, glow: 0.8, front: true, alpha: 0 });
      try {
        await animate(420, g, t => { glow.alpha = t; glow.r = 0.5 + 1.2 * t; glow.rays = t * 0.6; });
      } finally { props.delete(glow); }
      arrow = await loose(g);
      streak(me, tip, arrow, sun[1], { width: 0.6 });
      await fly(g, arrow, () => markOf(mite), { speed: 380, light: sun });
      const hit = markOf(mite);
      mite.hit = 1;
      props.delete(arrow); arrow = null;                      // light: it bursts, never sticks
      sunburst(me, hit.x, hit.y);
      killMite(mite);
      await wait(380, g);
      await lower(g);
    } finally {
      if (arrow) props.delete(arrow);
      putAway(me);
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};

const raysFromTheSun = {
  label: 'Rays from the sun',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    let arrow = null, sun = null;
    try {
      await takeBow(g, dir);
      // Up at the sky, above and between them.
      const high = () => ({ x: lerp(me.x, mite.x, 0.45), y: Math.max(14 * s, Math.min(me.y, mite.y) - 46 * s) });
      await swing(g, aimAt(me, high()), 300);
      await drawBow(g, 360);
      const tip = arrowTip(me);
      arrow = await loose(g);
      await fly(g, arrow, high, { speed: 300, light: sunOf(me) });
      // It bursts into a small sun, blazing out.
      const at = { x: arrow.x, y: arrow.y };
      props.delete(arrow); arrow = null;
      sparkle(me, at.x, at.y, 14, 12);
      sun = sunProp(me, { x: at.x, y: at.y, r: 1, rays: 0, alpha: 1 });
      me.pose.eyes = 'up';
      await animate(380, g, t => { sun.r = 1 + 3 * easeOut(t); sun.rays = t; });
      // Three rays strike down, the last one on it.
      for (const [miss, last] of [[rand(7, 10) * (Math.random() < 0.5 ? -1 : 1), false], [rand(3, 5) * (Math.random() < 0.5 ? -1 : 1), false], [0, true]]) {
        const aim = markOf(mite), to = { x: aim.x + miss * s, y: last ? aim.y : mite.y };
        rayProp(me, { x: sun.x, y: sun.y + 4 * s }, to);
        glint(me, to.x, to.y, { color: '#FFFFFF', arm: 2, life: 300 });
        if (last) {
          mite.hit = 1;
          sunburst(me, aim.x, aim.y, { r: 2.5 });
          killMite(mite);
        } else fx.burst(to.x, mite.y, s, sunOf(me).slice(0, 3), 6, 7, 20, 280);
        await wait(last ? 260 : 220, g);
      }
      await animate(420, g, t => { sun.alpha = 1 - t; sun.rays = 1 - t; });
      props.delete(sun); sun = null;
      me.pose.eyes = dir > 0 ? 'right' : 'left';
      await lower(g);
    } finally {
      if (arrow) props.delete(arrow);
      if (sun) props.delete(sun);
      putAway(me);
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};

// Each move: how likely it is (the duel picks the big one more), and how far its blow lands: both
// reach across (fights.js keeps him at his distance).
const AFAR = 64;
export const MOVES = [
  { id: 'goldenarrow', move: goldenArrow, near: 3, far: 2.5, duel: 1.5, reach: AFAR },
  { id: 'sunrays', move: raysFromTheSun, near: 1.6, far: 2.4, duel: 2, reach: AFAR },
];

export default {
  label: 'Golden arrows of sunlight',
  range: 'far',
  moves: MOVES,
  // Each move on its own (the gallery shows them all on his moves sheet): [label, attack(g, mite)].
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me;
    const m = weighted(MOVES, ({ id, near, far }) => (id === me.lastMove ? 0 : Math.abs(mite.x - me.x) > 30 * me.s ? far : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
