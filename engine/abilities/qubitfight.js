// Fighting the way a quantum bit can (Qubit), a different move each time: from further off it puts
// the pest in superposition: its shimmer races, a faint second pest flickers up beside the real one,
// the two trade places faster and faster, there and not there, and with a flash it collapses into
// not there at all. Up close it tunnels right through the pest: it shoots at it, goes see-through as
// it passes, and comes out on the other side while the pest flips over behind it.
//
// In a duel it fights up close ("range": "near") and picks between the two: the superposition still
// lands from afar (reach). There are two of the other then, side by side, and when it collapses, that
// one is where the second was.

import { env, wait, animate, lerp, clamp, rand, weighted, easeInOut } from '../core.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { drawCopy, measured, stateColor } from './superposition.js';
import { asideOf, grab, homeOf, put, sizeOf, throwOut } from './caught.js';

const FAR = 20;                  // a pest further off than this (its pixels) is far
const AFAR = 64;                 // how far apart its superposition still lands in a duel (screen-size pixels)

// Where it stays after a move that took it along its surface.
function stayHere(me, base) {
  const q = base?.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

// The pest's faint second self, `off` beside it, see-through by copy.alpha: the bug's own drawing,
// or the other companion's in a duel.
function twinOf(me, mite, off) {
  const copy = { kind: 'pestTwin', owner: me, alpha: 0, draw(now) {
    if (copy.alpha <= 0) return;
    if (mite.foe) { drawCopy(mite.foe, now, { x: mite.foe.x + off, y: mite.foe.y, alpha: copy.alpha }); return; }
    const ctx = env.ctx;
    ctx.save();
    ctx.translate(off, 0);
    ctx.globalAlpha = copy.alpha;
    mite.draw(now);
    ctx.restore();
  } };
  props.add(copy);
  return copy;
}

// In a duel, stared at like that: two of the other side by side, there and not there, faster and faster. A flash, and it's in the
// place where the second was, and comes down there, head over heels.
async function collapse(g, mite, dir) {
  const me = g.me, s = me.s, F = mite.foe;
  if (!grab(mite)) { await wait(300, g); return; }
  const home = homeOf(mite), s0 = mite.s, { w, h } = sizeOf(F), there = asideOf(mite, home, dir * (w + 2) * s0), off = there().x - home().x, up = (h / 2) * s0;
  const twin = twinOf(me, mite, off);
  mite.still = true;
  try {
    await animate(800, g, t => {
      const one = Math.floor(t * t * 13) % 2 === 0;
      mite.alpha = one ? 1 : 0.5;                              // (under half of it counts as gone)
      twin.alpha = one ? 0.45 : 0.95;
    });
    props.delete(twin);
    measured(me, home().x, home().y - up);
    measured(me, there().x, there().y - up);
    fx.burst(home().x, home().y - up, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 12, 9, 0, 320);
    mite.alpha = 1;
    mite.still = false;
    put(mite, { ...there(), s: s0 });
    squish(me, 0);
    await throwOut(g, mite, there, { s: s0, ms: 360, high: 7 });
    mite.down();
  } finally { props.delete(twin); mite.still = false; }
}

// From afar: there and not there, until it's not there.
const superpose = {
  label: 'Double vision',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 26 * s, 600);
    let twin = null;
    try {
      // It stares, eyes wide, and its shimmer races.
      p.eyes = 'wide';
      p.pace = 4;
      squish(me, 1);
      await wait(220, g);
      squish(me, -1);
      const off = dir * 7 * mite.s, at = () => ({ x: mite.x, y: mite.y - 2 * mite.s });
      for (let i = 0; i < 6; i++) fx.emit({ kind: 'square', x: lerp(me.x, at().x, i / 6), y: me.y - 7 * s - Math.sin((i / 6) * Math.PI) * 5 * s,
        vx: 0, vy: -2 * s, life: 320 + i * 40, size: 0.5, color: i % 2 ? stateColor(me, 1) : stateColor(me, 0), shrink: true, fade: 0.9 });
      if (mite.foe) { await wait(160, g); await collapse(g, mite, dir); return; }
      // Two of the pest, trading places: there, and not there, faster and faster.
      twin = twinOf(me, mite, off);
      await animate(1300, g, t => {
        const there = Math.floor(t * t * 16) % 2 === 0;
        mite.alpha = there ? 1 : 0.3;
        twin.alpha = there ? 0.3 : 0.85;
      });
      squish(me, 0);
      // Collapse: a flash at both, and it's not there.
      measured(me, at().x, at().y);
      measured(me, at().x + off, at().y);
      fx.burst(at().x + off / 2, at().y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 10, 8, 0, 320);
      props.delete(twin); twin = null;
      mite.alpha = 1;
      mite.alive = false;
      props.delete(mite);
      p.eyes = 'center';
      await wait(420, g);
    } finally {
      if (twin) props.delete(twin);
      p.pace = 1;
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};

// Up close: it shoots at the pest and tunnels right through it.
const tunnelThrough = {
  label: 'Tunnel attack',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 16 * s, 500);
    me.moving = true;
    try {
      // Down it squashes, its shimmer racing...
      p.pace = 4;
      for (let k = 1; k <= 3; k++) { squish(me, k); await wait(70, g); }
      // ...and off it shoots, see-through as it goes through the pest, and out the other side.
      const x0 = me.x, lo = geo ? geo.x1 + 8 * s : -Infinity, hi = geo ? geo.x2 - 8 * s : Infinity;
      const x1 = clamp(mite.x + dir * 15 * s, lo, hi);
      let through = false;
      await animate(clamp(Math.abs(x1 - x0) / s * 16, 360, 620), g, t => {
        me.x = lerp(x0, x1, easeInOut(t));
        const gap = Math.abs(me.x - mite.x) / s;
        me.alpha = clamp((gap - 2) / 7, 0.18, 1);
        squish(me, t < 0.85 ? -1 : 0);
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x: me.x - dir * rand(4, 8) * s, y: me.y - rand(2, 11) * s, vx: -dir * 6 * s, vy: 0,
          life: 260, size: 0.45, color: stateColor(me, Math.random() < 0.5 ? 0 : 1), shrink: true, fade: 0.9 });
        if (!through && dir * (me.x - mite.x) >= 0) {
          through = true;
          mite.hit = 1;
          fx.burst(mite.x, mite.y - 2 * mite.s, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 10, 9, 0, 300);
          if (!mite.foe) killMite(mite);
        }
      });
      me.alpha = 1;
      if (!through && !mite.foe) { mite.hit = 1; killMite(mite); }   // (it ran out of room right on it)
      // It turns to look back, and wobbles into shape.
      p.eyes = dir > 0 ? 'left' : 'right';
      squish(me, 2);
      await wait(90, g);
      mite.hit = 0;
      await wobble(g, 2);
      await wait(260, g);
    } finally {
      me.moving = false; me.alpha = 1;
      p.pace = 1;
      squish(me, 0);
      p.eyes = 'center';
    }
    stayHere(me, base);
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'tunnel', move: tunnelThrough, near: 4, far: 1, duel: 2 },
  { id: 'superpose', move: superpose, near: 1, far: 4, duel: 1.6, reach: AFAR },
];

export default {
  label: 'Quantum attacks',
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
