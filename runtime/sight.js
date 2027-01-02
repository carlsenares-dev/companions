// Out from behind the host's windows (engine/cover.js): when one that they cover goes where it can be seen, and how. A page has no
// such windows, and the website's script nothing of this file (web/build.mjs).
import { during } from '../engine/records.js';
import { env } from '../engine/core.js';
import { findSpots, isOver, roomiest } from '../engine/acts.js';
import { cutOff, hiddenFor, leavesAll, overWindows, pastWindows, showsWholeAt, staysHidden, unseen } from '../engine/cover.js';
import { travelTo } from '../engine/travel.js';
import { trips } from '../engine/mode-trips.js';
import { comeIn, leaveOver, placeOutside } from './edges.js';

const LONG = 2 * 60000;                                    // ms all of it is covered, in one go, before it goes somewhere else

// Whether it has to come out from where it rests. An evil one does at once, and so does one that came to rest on something in front of
// the windows it is still behind (it fell, or hopped, and was never clear of them), and one that a big attack left in front of windows
// it belongs behind. (With little ones about it waits for them to go.)
export const comesOut = me => pastWindows(me) || overWindows(me) || (unseen(me) && (!!me.evil || (!me.babies.length && hiddenFor(me) >= LONG)));

// The closest place there is where all of it shows, else one that shows at all (`whole` says which), or null.
function goal(me) {
  const roomy = findSpots(me), all = roomy.length ? roomy : findSpots(me, { apart: 8 }), whole = all.filter(c => showsWholeAt(me, c.spot)), far = c => Math.hypot(c.x - me.x, c.y - me.y);
  const near = roomiest(whole.length ? whole : all).reduce((best, c) => (!best || far(c) < far(best) ? c : best), null);
  return near && { spot: near.spot, whole: whole.length > 0 };
}

// It goes where it can be seen: its usual way while some of it shows; else, out of sight as it is, it comes in over the nearer side of the
// screen. Resolves to whether it went: it stays where no window covers it, and where there is no such place.
export async function intoSight(g) {
  const { me } = g;
  if (!cutOff(me) && !overWindows(me)) return false;
  if (trips?.quiet(me)) {
    if (await trips.rescue(g, 'sight') === 'there' && !unseen(me)) return true;
    staysHidden(me);
    return false;
  }
  let to = goal(me);
  if (!to || (!to.whole && !unseen(me) && !pastWindows(me) && !overWindows(me))) { staysHidden(me); return false; }
  if (unseen(me) || !to.whole) {
    const side = me.x < env.W / 2 ? 'left' : 'right';
    if (!unseen(me)) await leaveOver(g, side);             // (what still shows of it goes off over that side)
    leavesAll(me);
    placeOutside(me, side);
    await during(g, 'intoSight', () => comeIn(g, side));
    to = cutOff(me) || isOver(me) ? goal(me) : null;       // (the floor may be behind windows, too, or no place to stay)
  }
  if (to) await travelTo(to.spot, g);
  return true;
}
