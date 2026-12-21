// Fighting the way a letter can (Glyph), a different move each time: up close it turns into an "X",
// springs onto the pest and crosses it out (a red stroke right through it); further off it puts a
// full stop on it: a heavy dot appears high over it, wobbles and drops, thud, end of story; and now
// and then it selects the pest like a word in a text (a blue highlight sweeps over it) and
// deletes it.
//
// In a duel it fights up close ("range": "near") and picks among the three: the full stop and the
// highlight still land from afar (reach), and deleting is its big one (it costs the other two hits).

import { env, wait, animate, lerp, clamp, rand, weighted } from '../core.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, wobble, turn, arcHeight } from './bounce.js';
import { flipTo, setLetter, dotProp } from './glyphlooks.js';

const FAR = 20;                  // a pest further off than this (its pixels) is far
const AFAR = 64;                 // how far apart the full stop still lands in a duel (screen-size pixels)
const SELECT = 44;               // ...and the highlight
const RED = '#E5484D';           // a correction, in red ink
const PICK = '#3D7FE0';          // a selection's blue
const DUST = ['#E9E2D8', '#D8CFC2'];

// What it lands on: where its middle is and how tall it is.
const topOf = mite => (mite.foe ? { x: mite.foe.x, h: (mite.foe.shape.bh + mite.foe.shape.leg) * mite.foe.s } : { x: mite.x, h: 4 * mite.s });
// Where the pest's (or the other's) middle is, as last drawn.
const middleOf = mite => (mite.foe?.bbox ? { x: (mite.foe.bbox.l + mite.foe.bbox.r) / 2, y: (mite.foe.bbox.t + mite.foe.bbox.b) / 2 } : { x: mite.x, y: mite.y - 2 * mite.s });
const sizeOf = mite => (mite.foe?.bbox ? { w: mite.foe.bbox.r - mite.foe.bbox.l, h: mite.foe.bbox.b - mite.foe.bbox.t } : { w: 8 * mite.s, h: 5 * mite.s });

// Where it stays after a move that took it along its surface.
function stayHere(me, base) {
  const q = base?.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

// A stroke through the pest, drawn left to right as `k` goes from 0 to 1.
function strokeProp(me, mite, dir) {
  const stroke = { kind: 'crossOut', owner: me, k: 0, drawFront() {
    const m = middleOf(mite), half = sizeOf(mite).w / 2 + 3 * me.s, t = Math.max(1, Math.round(me.s * 0.8));
    const x0 = m.x - dir * half, x1 = lerp(x0, m.x + dir * half, stroke.k);
    env.ctx.fillStyle = RED;
    env.ctx.fillRect(Math.round(Math.min(x0, x1)), Math.round(m.y - t / 2), Math.round(Math.abs(x1 - x0)), t);
  } };
  props.add(stroke);
  return stroke;
}

// Up close: it turns into an "X", springs over and lands right on the pest, crossing it out; a red
// stroke goes through it and it's gone. In a duel it lands on the other's head (knocked back).
const crossOut = {
  label: 'Crosses it out',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    await flipTo(g, 'X');
    await miteTo(g, mite, me.x + dir * 14 * s, 500);
    me.moving = true;
    let stroke = null;
    try {
      squish(me, 2);
      await wait(130, g);
      // Over and onto it: on top of the other in a duel, right over the pest on the ground.
      const on = topOf(mite), h = mite.foe ? on.h : 0, x0 = me.x, up = arcHeight(-h, 9 * s);
      p.eyes = 'down';
      await animate(420, g, t => {
        me.x = lerp(x0, on.x, t);
        me.jump = lerp(0, h, t) + 4 * up * t * (1 - t);
        squish(me, t < 0.15 ? -1 : t < 0.6 ? -2 : -1);
      });
      squish(me, 2);
      // Crossed out: a red stroke through it.
      stroke = strokeProp(me, mite, dir);
      await animate(140, g, t => { stroke.k = t; });
      fx.burst(on.x, me.y - h - 2 * s, s, ['#FFFFFF', RED, ...mite.colors.slice(0, 2)], 10, 9, 0, 320);
      mite.hit = 1;
      await wait(300, g);
      mite.hit = 0;
      if (!mite.foe) killMite(mite);
      props.delete(stroke); stroke = null;
      // Off it springs, back the way it came.
      const lo = geo ? geo.x1 + 8 * s : -Infinity, hi = geo ? geo.x2 - 8 * s : Infinity;
      const x1 = clamp(on.x - dir * 14 * s, lo, hi), down = arcHeight(h, 6 * s), x2 = me.x;
      p.eyes = 'center';
      await animate(400, g, t => {
        me.x = lerp(x2, x1, t);
        me.jump = lerp(h, 0, t) + 4 * down * t * (1 - t);
        squish(me, t < 0.8 ? -1 : 0);
      });
      me.jump = 0;
      squish(me, 2);
      await wait(80, g);
      await wobble(g, 2);
      await flipTo(g, 'A');
    } finally {
      if (stroke) props.delete(stroke);
      me.moving = false; me.jump = 0;
      squish(me, 0);
      setLetter(me, 'A');
      p.eyes = 'center';
    }
    stayHere(me, base);
  },
};

// From afar: a heavy full stop appears high over the pest, wobbles, and drops on it: thud. The
// pest is flattened (in a duel the other takes the blow); the dot stays a moment and fades.
const fullStop = {
  label: 'Puts a full stop on it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    const dot = dotProp(me, 6);
    try {
      // It presses down, as on a key...
      squish(me, 2);
      await wait(160, g);
      squish(me, 0);
      p.eyes = 'up';
      // ...and the dot appears high over the pest, and wobbles there.
      const x = mite.x, top = mite.y - 42 * s;
      Object.assign(dot, { x, y: top, alpha: 0 });
      fx.puff(x, top - 3 * s, s);
      await animate(200, g, t => { dot.alpha = t; });
      await animate(380, g, t => { dot.x = x + Math.sin(t * Math.PI * 4) * 0.6 * s; });
      // Down it drops, faster and faster.
      const on = topOf(mite), land = mite.y - (mite.foe ? on.h : 0);
      p.eyes = dir > 0 ? 'right' : 'left';
      await animate(clamp((land - top) / s * 6, 260, 520), g, t => { dot.x = x; dot.y = lerp(top, land, t * t); });
      // Thud.
      dot.flat = 2;
      fx.burst(x, land, s, DUST, 10, 9, 0, 360);
      mite.hit = 1;
      if (!mite.foe) killMite(mite);
      await wait(120, g);
      dot.flat = 0;
      await wait(200, g);
      mite.hit = 0;
      if (mite.foe) await animate(260, g, t => { dot.y = land - Math.sin(t * Math.PI) * 6 * s + t * (mite.y - land); });
      squish(me, 1);
      await wait(320, g);
      squish(me, 0);
      await animate(360, g, t => { dot.alpha = 1 - t; });
    } finally {
      props.delete(dot);
      squish(me, 0);
      p.eyes = 'center';
    }
  },
};

// A selection over the pest, the blue of selected text, growing across it as `k` goes from 0 to 1;
// `flash` turns it white.
function selectionProp(me, mite, dir) {
  const box = { kind: 'selection', owner: me, k: 0, flash: false, drawFront() {
    const m = middleOf(mite), sz = sizeOf(mite), w = sz.w + 4 * me.s, h = sz.h + 4 * me.s;
    const x0 = m.x - dir * w / 2, x1 = lerp(x0, m.x + dir * w / 2, box.k), ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * (box.flash ? 0.9 : 0.5);
    ctx.fillStyle = box.flash ? '#FFFFFF' : PICK;
    ctx.fillRect(Math.round(Math.min(x0, x1)), Math.round(m.y - h / 2), Math.round(Math.abs(x1 - x0)), Math.round(h));
    ctx.globalAlpha = a;
  } };
  props.add(box);
  return box;
}

// The big one: it selects the pest like a word, a blue highlight sweeping across it, then turns
// into an "X" with a stamp, as on the delete key: the highlight flashes and the pest is gone with
// it, a few pixels flying (in a duel the other takes a hard blow and pops back).
const deleteIt = {
  label: 'Selects it and deletes it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    turn(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
    const box = selectionProp(me, mite, dir);
    try {
      await animate(520, g, t => { box.k = t; });
      await wait(260, g);
      await flipTo(g, 'X');
      squish(me, 3);
      box.flash = true;
      const m = middleOf(mite);
      for (let i = 0; i < 10; i++) {
        fx.emit({ kind: 'square', x: m.x + rand(-5, 5) * s, y: m.y + rand(-3, 3) * s, vx: rand(-9, 9) * s, vy: -rand(4, 11) * s,
          life: rand(260, 420), size: rand(0.5, 0.8), color: i % 3 ? PICK : mite.colors[i % mite.colors.length], shrink: true, fade: 0.9 });
      }
      if (mite.foe) mite.hit = 1;
      else { mite.alive = false; props.delete(mite); }
      await wait(110, g);
      props.delete(box);
      await wobble(g, 3);
      if (mite.foe) mite.hit = 0;
      await wait(240, g);
      await flipTo(g, 'A');
    } finally {
      props.delete(box);
      squish(me, 0);
      setLetter(me, 'A');
      p.eyes = 'center';
    }
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'cross', move: crossOut, near: 4, far: 1, duel: 2 },
  { id: 'stop', move: fullStop, near: 1, far: 4, duel: 2, reach: AFAR },
  { id: 'delete', move: deleteIt, near: 1.2, far: 1.5, duel: 1.2, power: 2, reach: SELECT },
];

export default {
  label: 'Crosses out, full stops, deletes',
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
