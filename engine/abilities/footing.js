// Moving somebody by hand, on the ground or off it, without losing where that is: a window can be moved at any moment,
// and the host can put a companion somewhere else in the middle of a move (runtime/README.md). A screen x or y a move
// has kept is wrong from then on, so it keeps one of these instead. Not an ability itself.

import { clamp, isCurrent } from '../core.js';
import { spotPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { alongEdge } from '../edges.js';
import { stoppable } from '../pointer.js';

// A place on the surface `ledge`, now at x, y on screen: at() is where that is by then ({ x, y }; where it was last,
// once the surface is gone; without a surface, always there).
export function placeOn(ledge, x, y) {
  ledge &&= alongEdge(ledge);
  const q0 = ledge?.geom();
  let last = { x, y };
  return () => {
    const q = q0 && ledge.geom();
    if (q) last = { x: x + q.x1 - q0.x1, y: y + q.y - q0.y };
    return last;
  };
}

// The place where it stands. by(d): it stands `d` screen pixels to the right of that now (a nudge, a shake, a few steps;
// by(0): back in its place). That moves its spot on the surface, so it needs no `moving`, and goes along with its window
// by itself. at() is the place itself, on screen. Once it stands somewhere else (the host has put it there), by() does
// nothing any more. off(): how far that is now; restore() puts it back, if there's
// still something to put back.
export function footing(me) {
  let mine = me.anchor, off = 0;
  function by(d) {
    const q = me.anchor === mine && baseOf(mine).geom(), dx = mine.dx - off;
    if (!q) return;
    me.anchor = mine = { ...mine, dx: clamp(dx + d, Math.min(dx, 0), Math.max(dx, q.x2 - q.x1)) };
    off = mine.dx - dx;
    me.x = q.x1 + mine.dx; me.y = q.y;
  }
  return { at: placeOn(baseOf(mine), me.x, me.y), by, off: () => off, restore() { if (off) by(0); } };
}

// Somebody a move has just taken off its feet (`moving`: carried, up on something, inside something), and who has it now, `by`.
// The function this gives says whether the move still has it: until it's set down, or the host has put it in another place.
export function holding(F, by) {
  const { anchor, dest } = F, has = () => F.moving && F.anchor === anchor && F.dest === dest;
  carries(by, F, has);
  return has;
}
// `by` moves F along by hand, as long as has() says so and nothing else begins for either of them, whatever cuts this short:
// as long F is behind the same windows as `by` (engine/cover.js).
export function carries(by, F, has) {
  const { gen } = F, its = by.gen;
  F.carrier = { by, has: () => F.gen === gen && by.gen === its && has() };
}

// Whether a surface is still where it was when this was called: ends a move that can't go along (asLongAs).
export function unmoved(ledge) {
  const at = placeOn(ledge, 0, 0);
  return () => Math.abs(at().x) + Math.abs(at().y) < 3;
}

// The run token g for a part of a move in which fn() is called every frame, before the move goes on.
export const everyFrame = (g, fn) => stoppable(g, () => { if (isCurrent(g)) fn(); return false; });

// The same for a part in which it stays at at() ({ x, y }, or null: where it is).
export const keptAt = (g, at) => everyFrame(g, () => {
  const q = at();
  if (q) { g.me.x = q.x; g.me.y = q.y; }
});

// The first part of a way to travel, while it still stands on the surface it leaves (`start`, at from(): placeOn):
// part(g) has a token that keeps it there. When that surface closes it falls, as anybody does who moves along one.
export async function settingOff(g, start, from, part) {
  const me = g.me;
  me.along = start;
  try { return await part(keptAt(g, from)); } finally { me.along = null; }
}

// And its last part, once it stands where it was going (`spot`).
export const onSpot = (g, spot) => keptAt(g, () => spotPoint(g.me, spot));

// The run tokens of a scene that's over for all of them as soon as ok() no longer holds.
export const asLongAs = (gs, ok) => gs.map(g => stoppable(g, () => !ok()));
