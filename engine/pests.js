// What is done with a pest (a bug or a glitch: pestkinds.js) once it is there. The attacks (abilities/) call it `mite`, and move and finish
// it with miteTo and killMite.
//
// It is a prop (stage.js draws it with its draw(now)) with what the attacks use: x, y (where
// it stands), s (its pixel size), ledge and dx (the surface it's on; an attack sets ledge to null
// to throw it about), face (-1 left, 1 right), back and tall (how high its back is and how high all
// of it, antennae too, in its pixels), alpha, hit (1 while it's hit: it flashes), alive,
// its type ('bug' or 'glitch') and colors (its own, for bits that fly off it). How its kind walks, is beaten and goes it has with it, too:
// walk, die and leave (KINDS in pestkinds.js). So something else can stand in for a pest with a walk and a die of its own: in a duel, the
// other companion (fights.js).

import { clockNow } from './clock.js';
import { clamp, animate } from './core.js';
import { props } from './stage.js';

// How high a bug's back is and how high all of it, in its pixels.
export const BUG_SIZE = { back: 5, tall: 6 };

export function killMite(mite) {
  if (!mite.alive) return;
  mite.alive = false;
  mite.die(mite);
  props.delete(mite);
}

// How high something lands on a pest, and where its middle is: on its back, or on the head of the other one in a duel.
export function topOf(mite) {
  if (!mite.foe) return { x: mite.x, h: mite.back * mite.s };
  // (In a duel, once the other has got out from under it, there's only the ground: fights.js.)
  const { x, shape, s } = mite.foe, h = (shape.bh + shape.leg) * s;
  return { x, get h() { return mite.goneAt === undefined ? h : h * clamp(1 - (clockNow() - mite.goneAt) / 200, 0, 1); } };
}

// It scuttles (skips, for a glitch) along its surface to x over ms.
export async function miteTo(g, mite, x, ms) {
  const geo = mite.ledge?.geom();
  if (!geo || !mite.alive) return;
  const d0 = mite.dx, d1 = x - geo.x1;
  mite.face = Math.sign(d1 - d0) || mite.face;
  await animate(ms, g, t => { mite.dx = mite.walk(mite, d0, d1, t); });
}

// It goes when it's scared off (Mallow's boo).
export async function pestLeaves(g, p) {
  await p.leave(g, p);
  p.alive = false;
  props.delete(p);
}
