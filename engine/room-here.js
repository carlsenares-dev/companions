// Whether there is room for something a companion shows, at the place where it would show it.
//
// box: how far that goes from the middle of its feet, { left, right, up } in its own squares. own: the same of the companion as it just
// stands there. Where that one goes as far, nothing more is asked: its body has been let in there already (fits and marginOn in companion.js).
// The place is { x, y, s, ledge }: its feet and its scale on screen, and the surface it stands on, or null where only the screen counts.
//
// (Only what plays the animations somebody drew asks this: plays.js. Our own moves have a table: idle-room.js.)

import { env } from './core.js';
import { ceiling } from './world.js';

const LEEWAY = 2;               // so many squares it may go over the end of a window or of the screen: nobody minds that for a moment. Beside a text it may not
const ROUNDED = 0.01;           // (what a sum of parts of a pixel is off by)

export function roomHere(box, own, { x, y, s, ledge }) {
  const geo = ledge?.geom();
  if (ledge && !geo) return false;                             // the surface is gone
  // (A single point has no ends: a place up in the air, the top of a head.)
  const ends = geo && geo.x2 > geo.x1, left = ends ? Math.max(0, geo.x1) : 0, right = ends ? Math.min(env.W, geo.x2) : env.W;
  const over = (geo && (geo.room != null || geo.inside) ? 0 : LEEWAY * s) + ROUNDED;
  const high = Math.min(geo?.room ?? Infinity, geo?.clearance ?? Infinity, (geo?.told ?? y) - (ceiling() ?? 0));
  return (box.left <= own.left || x - box.left * s >= left - over)
    && (box.right <= own.right || x + box.right * s <= right + over)
    && (box.up <= own.up || box.up * s <= high + over);
}
