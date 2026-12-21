// Cerberus's three heads, each with a mind of its own: a jaw that opens (to bark, bite, yawn or
// breathe fire), a tongue that hangs out, eyes that shut on their own, a nose that sniffs. Drawn
// over the body where each head is, in its skin's colors, for the moves that need one head to do
// something the others don't. Not an ability itself.
//
// Where the heads are comes from the design ("heads" in its body: for the front view each head's
// top-left "at", for the side view and each side look ("sit", "curl") the same, from the far head to
// the near one; see companions/cerberus).

import { clockNow } from '../clock.js';
import { env } from '../core.js';
import { hoverBob } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

// What each change draws over a head, from its top-left: [col, row, letter], front and side.
const OPEN = {
  front: [[1, 6, 'X'], [2, 6, 'X'], [3, 6, 'X'], [1, 7, 'G'], [3, 7, 'G'], [1, 8, 'm'], [2, 8, 'm'], [3, 8, 'm']],
  side: [[3, 3, 'X'], [4, 3, 'X'], [5, 3, 'X'], [6, 3, 'G'], [3, 4, 'X'], [4, 4, 'X'], [5, 4, 'X'], [6, 4, 'G'], [2, 5, 'm'], [3, 5, 'm'], [4, 5, 'm'], [5, 5, 'm']],
};
const WIDE = {                   // a yawn: wider still
  front: [[0, 6, 'X'], [4, 6, 'X'], [0, 7, 'X'], [1, 7, 'X'], [2, 7, 'X'], [3, 7, 'X'], [4, 7, 'X'], [1, 8, 'X'], [2, 8, 'X'], [3, 8, 'X'], [1, 9, 'm'], [2, 9, 'm'], [3, 9, 'm']],
  side: [[3, 6, 'm'], [4, 6, 'm'], [5, 5, 'X'], [6, 5, 'm']],
};
const TONGUE = { front: [[2, 7, 'R'], [2, 8, 'R']], side: [[5, 4, 'R'], [6, 5, 'R'], [7, 5, 'R']] };
const SHUT = { front: [[1, 3, 'd'], [3, 3, 'd']], side: [[3, 2, 'd']] };
const NOSE = { front: [[2, 3, 'n'], [2, 4, 'M']], side: [[7, 1, 'n'], [7, 2, 'K']] };   // a sniff lifts its nose a pixel
const EYES = { front: [[1, 3], [3, 3]], side: [[3, 2]] };   // an eye open (awake) while the others sleep

// The heads as a prop: heads.st[i] = { open: 0 (shut), 1 (open), 2 (wide), tongue, shut (its eyes),
// awake (its eyes open while it sleeps), sniff } for head i (0 the far or left one, 1 the middle
// one, 2 the near or right one). Drawn in front of everyone while it's there; done() takes it away.
export function headsOf(me) {
  const st = [0, 1, 2].map(() => ({ open: 0, tongue: false, shut: false, awake: false, sniff: false }));
  const prop = { kind: 'heads', owner: me, alpha: 1, st, drawFront(now) {
    const where = layout(me);
    if (!where || me.alpha < 0.5 || me.sink > 0) return;
    const view = me.view === 'side' ? 'side' : 'front', ctx = env.ctx, s = me.s;
    st.forEach((h, i) => {
      const at = where[i];
      if (!at) return;
      const cells = [];
      if (h.open) cells.push(...OPEN[view]);
      if (h.open > 1) cells.push(...WIDE[view]);
      if (h.tongue) cells.push(...TONGUE[view]);
      if (h.shut) cells.push(...SHUT[view]);
      if (h.sniff && Math.floor(now / 110) % 2) cells.push(...NOSE[view]);
      for (const [c, r, k] of cells) {
        const q = cellPoint(me, [at[0] + c, at[1] + r]);
        ctx.fillStyle = me.look.color('@' + k, at[0] + c, at[1] + r, now);
        ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s);
      }
      if (h.awake) for (const [c, r] of EYES[view]) {
        const q = cellPoint(me, [at[0] + c, at[1] + r]);
        ctx.fillStyle = me.look.eyes?.white || me.design.body.eyes?.white || '#FFFFFF';
        ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s);
      }
    });
  } };
  props.add(prop);
  return { st, done: () => props.delete(prop) };
}

// Where a pixel of the drawing it's drawn with now is on screen, at its middle: as pointOf in
// companion.js, but in the look it has on (sitting, curled up: drawings of their own sizes).
export function cellPoint(me, [col, row]) {
  const body = me.design.body, side = me.view === 'side' && !!body.side, v = me.pose.variant;
  const art = side ? body.side.variants?.[v]?.art || body.side.art : body.variants?.[v]?.art || body.art;
  const sh = me.shape, W = art[0].length, H = art.length;
  const bottom = me.pose.sit ? -1 : -(sh.leg + 1), top = bottom - sh.bh + 1;
  const c = -Math.floor(sh.bw / 2) + (col + 0.5) * sh.bw / W;
  const flip = me.face < 0 && (side || body.faces === 'right');
  return { x: me.x + (flip ? -c : c) * me.s, y: me.y - me.jump + me.bob + hoverBob(me, clockNow()) + (top + (row + 0.5) * sh.bh / H) * me.s };
}

// Where each head's top-left is in the drawing it's drawn with now (its look's, if it has its own).
export function layout(me) {
  const heads = me.design.body.heads;
  if (!heads) return null;
  if (me.view !== 'side') return heads.front;
  return (me.pose.variant && heads[me.pose.variant]) || heads.side;
}

// Where head i's mouth is on screen now (its nose's tip, side-on; under its muzzle, from the front).
export function mouthOf(me, i) {
  const at = layout(me)?.[i];
  if (!at) return { x: me.x, y: me.y - 6 * me.s };
  return cellPoint(me, me.view === 'side' ? [at[0] + 7, at[1] + 3] : [at[0] + 2, at[1] + 6]);
}

// A bark from head i: its jaw snaps open and shut, with little lines of sound off its mouth.
export function barkLines(me, i, dir = me.face) {
  const m = mouthOf(me, i), s = me.s;
  for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: m.x + dir * 2 * s, y: m.y + (k - 1) * 1.5 * s, vx: dir * 14 * s, vy: (k - 1) * 6 * s, life: 220, size: 0.5, color: '#FFFFFF', fade: 0.8 });
}
