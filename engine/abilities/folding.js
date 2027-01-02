// Folding paper into shapes, one fold after another (Origami): a square of paper with a colored front
// and a white back. Not an ability itself: its moves (refold.js, craneflight.js, frogspring.js, ...)
// fold it into what they need.
//
// Each shape is a form (pose.form, see shapeshift.js: it stays that way through everything it does),
// and so is each fold on the way a look of its own, as real paper goes: the flat sheet, its lower
// half coming up, a triangle, and from there the shape's own folds. Between two shapes it goes back
// only as far as the triangle, or all the way to the open sheet. The paper fortune teller is folded
// from the sheet's four corners instead, and is no form: it's only one for as long as a move plays.

import { animate, wait, rand } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import * as fx from '../particles.js';

export const SHAPES = ['crane', 'frog', 'boat', 'fox'];
// A shape's own folds, from the triangle on. The crane is the design's plain drawing (no form).
export const FOLDS = { crane: ['crane1', 'crane2'], frog: ['frog1', 'frog2'], boat: ['boat1', 'boat2'], fox: ['fox1', 'fox2'] };
const HALF = ['half1', 'half2'];                // the open sheet's lower half coming up, to the triangle
const CORNERS = ['packet1', 'packet'];          // its four corners folded in to the middle

export const QUICK = 85, SLOW = 170;            // ms a fold, on its way somewhere and at its leisure
const POP = 1.2;                                // how high a fold makes it jump, its pixels

// What it is right now. (Its forms are spelled out: tools/idle-reach.mjs finds them that way and measures its idles in each.)
export function shapeOf(me) {
  const p = me.pose;
  return p.form === 'frog' || p.form === 'boat' || p.form === 'fox' ? p.form : 'crane';
}
// The colors of its paper: the front, light and dark, and the back.
export const paperOf = me => ['@A', '@R', '@W'].map(tag => me.look.color(tag, 0, 0, 0));

// Bits of paper flying off to both sides, n of them, up to `up` of its pixels off the ground.
export function bits(me, n = 4, up = 6) {
  const s = me.s, colors = paperOf(me);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    fx.emit({ kind: 'square', x: me.x + side * rand(6.5, 8.5) * s, y: me.y - me.jump - rand(1, up) * s, vx: side * rand(5, 11) * s, vy: -rand(1, 5) * s, g: 14 * s, life: rand(220, 340), size: rand(0.5, 0.9), color: colors[i % colors.length], shrink: true, fade: 1 });
  }
}

// One fold after another: each look for `ms`, with a little jump as the paper snaps over.
async function creases(g, looks, ms) {
  const me = g.me;
  for (const look of looks) {
    me.pose.variant = look;
    bits(me, 2);
    await animate(ms, g, t => { me.jump = POP * me.s * Math.sin(Math.PI * Math.min(1, t * 1.6)); });
    me.jump = 0;
  }
}

// Facing you, at once: every shape is folded facing front.
function toFront(me) {
  if (me.view === 'front' && me.target.view === 'front') return;
  setShape(me, 'normal', 'front');
  snapShape(me);
}

// Its shape comes undone, back to the triangle, or with `open` to the open sheet. (Its form stays
// what it was until it's folded into another, so a move cut short leaves it whole.)
export async function unfold(g, { open = false, ms = QUICK } = {}) {
  toFront(g.me);
  await creases(g, [...[...FOLDS[shapeOf(g.me)]].reverse(), 'tri', ...(open ? [...[...HALF].reverse(), 'sheet'] : [])], ms);
}

// Folded up into `shape`, from the triangle or the open sheet.
export async function foldUp(g, shape, { open = false, ms = QUICK } = {}) {
  const me = g.me;
  await creases(g, [...(open ? [...HALF, 'tri'] : []), ...FOLDS[shape]], ms);
  me.pose.form = shape === 'crane' ? null : shape;
  me.pose.variant = null;
  bits(me, 6, 8);
}

// Into another shape by the short way, if it isn't in it already. Returns whether it changed.
export async function refoldAs(g, shape, ms = QUICK) {
  if (shapeOf(g.me) === shape) return false;
  await unfold(g, { ms });
  await foldUp(g, shape, { ms });
  await wait(ms, g);
  return true;
}

// Into the paper fortune teller (its look "teller", or "snap" side-on): undone, then all four corners in.
export async function foldTeller(g, look = 'teller', { open = false, ms = QUICK } = {}) {
  await unfold(g, { open, ms });
  await creases(g, [...CORNERS, look], ms);
}
// ...and back into the shape it was.
export async function backFromTeller(g, shape = shapeOf(g.me), { open = false, ms = QUICK } = {}) {
  toFront(g.me);
  await creases(g, [...[...CORNERS].reverse(), open ? 'sheet' : 'tri'], ms);
  await foldUp(g, shape, { open, ms });
}
