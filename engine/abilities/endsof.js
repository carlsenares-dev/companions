// Where the surface somebody stands on ends, as far as it's on the screen and short of the home on the floor:
// { base, y, x1, x2 }, or null where they stand on nothing with ends (a seat). Not an ability itself: for what a move
// puts beside them.

import { clamp, env } from '../core.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft, showsAt } from '../world.js';

const BESIDE = 12;           // about where such a thing ends, its pixels from its middle

// A small shift inward near the screen's edge, in the companion's pixels.
export function screenShift(me, half, most) {
  const left = clamp(half - me.x / me.s, 0, most), right = clamp(half - (env.W - me.x) / me.s, 0, most);
  return Math.round(left - right);
}

export function endsOf(me) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || q.at) return null;
  return { base, y: q.y, x1: Math.max(q.x1, 0), x2: Math.min(base === FLOOR ? castleLeft() : q.x2, q.x2, env.W) };
}

// The side of it for a thing it puts down there: 1 right, -1 left. The one with more of its surface, or `free`, where its hand is (Poseidon holds
// his trident in the other one), as long as there is room; and the other one where a window in front hides only that.
export function roomierSide(me, free = 0) {
  const q = endsOf(me), room = way => (q ? (way > 0 ? q.x2 - me.x : me.x - q.x1) : way > 0 ? env.W - me.x : me.x);
  const reach = BESIDE * me.s, side = free && room(free) >= reach ? free : Math.sign(Math.round((room(1) - room(-1)) / me.s)) || 1;
  const shows = way => [2, 9].every(up => showsAt(q.base, me.x + way * reach, q.y - up * me.s));
  return q && room(-side) >= reach && !shows(side) && shows(-side) ? -side : side;
}

// Whether its surface is too short, on both sides, for something that reaches `need` of its pixels out from its middle.
export function tight(me, need) {
  const q = endsOf(me);
  return !!q && Math.max(me.x - q.x1, q.x2 - me.x) < need * me.s;
}

// Where it puts nothing down: on words (a line of text, or a seat at the end of one), which it would cover, and up in the air, with nothing
// for it to stand on.
export function nowhereToPut(me) {
  const base = me.anchor && baseOf(me.anchor);
  return !base || base.kind === 'text' || base.kind === 'air' || !!base.geom()?.at;
}
