// Whether there is room for something a companion shows, at the place where it would show it.
//
// box: how far that goes from the middle of its feet, { left, right, up } in its own squares, and `down` where that says something: how far under
// the ground. own: the same of the companion as it just stands there. Where that one goes as far, nothing more is asked: its body has been let in there already (fits and marginOn in companion.js).
// The place is { x, y, s, ledge }: its feet and its scale on screen, and the surface it stands on, or null where only the screen counts.
//
// (Only what plays the animations somebody drew asks this: plays.js. Our own moves have a table: idle-room.js.)

import { env } from './core.js';
import { ceiling, FLOOR } from './world.js';

const LEEWAY = 2;               // so many squares it may go over the end of a window or of the screen: nobody minds that for a moment. Beside a text it may not
const ROUNDED = 0.01;           // (what a sum of parts of a pixel is off by)

// Where along that surface its feet may be: [from, to], x on the screen, without an end where nothing more is asked. Null where there is no such place.
export function stretchHere(box, own, { y, s, ledge }) {
  const geo = ledge?.geom();
  if (ledge && !geo) return null;                              // the surface is gone
  // (A single point has no ends: a place up in the air, the top of a head.)
  const ends = geo && geo.x2 > geo.x1, left = ends ? Math.max(0, geo.x1) : 0, right = ends ? Math.min(env.W, geo.x2) : env.W;
  const isGiven = !!geo && (geo.room != null || !!geo.inside), over = (isGiven ? 0 : LEEWAY * s) + ROUNDED;
  const high = Math.min(geo?.room ?? Infinity, geo?.clearance ?? Infinity, (geo?.told ?? y) - (ceiling() ?? 0));
  // (The floor has the rest of the screen under it: a taskbar, or nothing.)
  const deep = ledge === FLOOR && !isGiven ? env.H - y + ROUNDED : over;
  if (box.up > own.up && box.up * s > high + over || (box.down ?? 0) > (own.down ?? 0) && box.down * s > deep) return null;
  const from = box.left <= own.left ? -Infinity : left - over + box.left * s, to = box.right <= own.right ? Infinity : right + over - box.right * s;
  return from <= to ? [from, to] : null;
}
export const isIn = (x, stretch) => !!stretch && x >= stretch[0] && x <= stretch[1];
export const roomHere = (box, own, place) => isIn(place.x, stretchHere(box, own, place));
