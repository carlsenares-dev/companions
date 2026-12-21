// Fighting the way a sticky note can (Memo), a different move each time: up close it springs over
// and slaps itself down flat onto the pest, and peels off again with the pest stuck to its bottom,
// legs waving; a good shake, and off it flies, beaten. From further off it folds a tiny paper plane
// out of its corner and sends it gliding at the pest.
//
// In a duel it fights up close ("range": "near") and picks between the two: it slaps itself onto
// the other's head and peels off again, and the paper plane still lands from afar (reach).

import { wait, animate, lerp, clamp, weighted, rand } from '../core.js';
import { pointOf } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, mirror } from '../pixels.js';
import * as fx from '../particles.js';
import { arcHeight, squish } from './bounce.js';
import { paperDust } from './paperfall.js';

const FAR = 22;                  // a pest further off than this (its pixels) is far
const AFAR = 60;                 // how far apart its paper plane still lands in a duel (screen-size pixels)

// What it lands on: the pest on its surface, or the top of the other companion in a duel.
const topOf = mite => (mite.foe ? { x: mite.foe.x, h: (mite.foe.shape.bh + mite.foe.shape.leg) * mite.foe.s } : { x: mite.x, h: 0 });

// Where it stays after a move that took it along its surface.
function stayHere(me, base) {
  const q = base?.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

// Up close: over it springs and slaps down flat on it. A bug comes away stuck to its bottom and is
// shaken off; the other companion in a duel takes the slap on its head, and off it peels.
const slap = {
  label: 'Slaps itself onto it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 14 * s, 500);
    me.moving = true;
    me.rotAround = 'center';
    try {
      // A crouch (its bottom curls a little), and over it goes, tipping forward.
      p.variant = 'roll1';
      await wait(150, g);
      p.variant = null;
      const on = topOf(mite), x0 = me.x, up = arcHeight(-on.h, 9 * s);
      await animate(420, g, t => {
        me.x = lerp(x0, on.x, t);
        me.jump = lerp(0, on.h, t) + 4 * up * t * (1 - t);
        me.rot = dir * 0.5 * Math.sin(Math.PI * t);
        p.eyes = t < 0.6 ? (dir > 0 ? 'right' : 'left') : 'down';
      });
      me.rot = 0;
      // Slap! Flat down on it.
      p.eyes = 'closed';
      squish(me, 2);
      fx.burst(me.x, me.y - on.h - s, s, [...paperDust(me), ...mite.colors.slice(0, 2)], 10, 9, 0, 300);
      fx.star(me.x + dir * 6 * s, me.y - on.h - 10 * s, 380);
      mite.hit = 1;
      await wait(340, g);
      mite.hit = 0;
      if (mite.foe) {
        // It peels off the other's head, curl first, and hops back.
        p.eyes = 'center';
        squish(me, 0);
        p.variant = 'lift2';
        await wait(200, g);
        p.variant = null;
      } else {
        // It peels off with the bug stuck to its bottom...
        mite.ledge = null;
        p.variant = 'lift2';
        p.eyes = 'down';
        await animate(320, g, t => {
          me.jump = 6 * s * Math.sin(Math.PI * t * 0.5);
          squish(me, t < 0.4 ? 1 : 0);
          mite.x = me.x; mite.y = me.y - me.jump + 4 * mite.s;
        });
        p.variant = null;
        // ...gives itself a good shake...
        await animate(560, g, t => {
          me.rot = 0.32 * Math.sin(t * Math.PI * 6) * (1 - t * 0.3);
          mite.x = me.x + Math.sin(t * Math.PI * 6) * 2 * s; mite.y = me.y - me.jump + 4 * mite.s;
        });
        me.rot = 0;
        // ...and off it flies, onto its back.
        const mx = mite.x, my = mite.y, to = geo ? clamp(mx + dir * 12 * s, geo.x1 + 2 * s, geo.x2 - 2 * s) : mx + dir * 12 * s;
        const fall = animate(380, g, t => { mite.x = lerp(mx, to, t); mite.y = lerp(my, geo ? geo.y : me.y, t) - 4 * s * Math.sin(Math.PI * t); });
        fall.catch(() => {});
        await animate(300, g, t => { me.jump = 6 * s * (1 - t); });
        await fall;
        killMite(mite);
      }
      // Back where it sprang from, upright.
      const from = me.x, back = geo ? clamp(on.x - dir * 14 * s, geo.x1 + 8 * s, geo.x2 - 8 * s) : x0, h0 = me.jump;
      const down = arcHeight(h0, 5 * s);
      await animate(380, g, t => {
        me.x = lerp(from, back, t);
        me.jump = lerp(h0, 0, t) + 4 * down * t * (1 - t);
      });
      me.jump = 0;
      squish(me, 1);
      await wait(90, g);
      squish(me, 0);
      await wait(90, g);
    } finally {
      me.moving = false; me.jump = 0; me.rot = 0; me.rotAround = 'feet';
      p.variant = null; p.eyes = 'center';
      squish(me, 0);
    }
    stayHere(me, base);
  },
};

// A tiny paper plane, folded from its corner, in its paper's colors: drawn in front of everyone.
const PLANE = ['YYYYY.', '.FYYYY', '..F...'];
function planeProp(me) {
  const px = PLANE.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 3, r - 2, '@' + ch]])));
  const plane = { kind: 'paperdart', owner: me, x: me.x, y: me.y, face: 1, flying: false,
    drawFront(now) { if (plane.flying) blit(plane.face < 0 ? mirror(px) : px, plane.x, plane.y, Math.max(1, Math.round(me.s * 0.7)), now, me.look); } };
  props.add(plane);
  return plane;
}

// From afar: a corner folds, out pops a tiny paper plane, and it glides at the pest.
const dart = {
  label: 'Sends a paper plane at it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    p.eyes = dir > 0 ? 'right' : 'left';
    const plane = planeProp(me);
    try {
      p.variant = 'lift2';
      await wait(260, g);
      p.variant = null;
      const from = pointOf(me, [dir > 0 ? 11 : 2, 10]), to = { x: mite.x, y: mite.y - 2 * mite.s };
      Object.assign(plane, { x: from.x, y: from.y, face: dir, flying: true });
      fx.burst(from.x, from.y, s, paperDust(me), 4, 4, 0, 220);
      squish(me, -1);                                     // a little throw
      const dist = Math.abs(to.x - from.x) / s, arc = clamp(dist * 0.25, 3, 12) * s;
      await animate(clamp(dist * 16, 420, 900), g, t => {
        plane.x = lerp(from.x, to.x, t);
        plane.y = lerp(from.y, to.y, t) - Math.sin(Math.PI * t) * arc;
        if (Math.random() < 0.35) fx.emit({ kind: 'square', x: plane.x - dir * 3 * s, y: plane.y, vx: -dir * rand(2, 5) * s, life: 260, size: 0.4, color: '#FFFFFF', shrink: true, fade: 0.9 });
      });
      squish(me, 0);
      plane.flying = false;
      fx.burst(to.x, to.y, s, [...paperDust(me), ...mite.colors.slice(0, 2)], 9, 9, 0, 300);
      mite.hit = 1;
      killMite(mite);
      await wait(300, g);
    } finally {
      props.delete(plane);
      p.variant = null; p.eyes = 'center';
      squish(me, 0);
    }
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'slap', move: slap, near: 4, far: 1, duel: 2 },
  { id: 'dart', move: dart, near: 1, far: 4, duel: 2, reach: AFAR },
];

export default {
  label: 'Slaps itself on, sends a paper plane',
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
