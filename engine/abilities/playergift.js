// The block a friend gave it (playerswap.js): each remembers it for as long as both are on screen, on the
// companion itself, never in the settings. What it builds next has that block in it (playerblocks.js).
// Not an ability itself.

import { cast } from '../companion.js';
import { onDeparture } from './recipient.js';
import { props } from '../stage.js';

function keep(me, from) {
  me.keepsake?.forget();
  const forget = () => { off(); gone(); me.keepsake = null; };
  const off = onDeparture(me, forget), gone = onDeparture(from, forget);
  me.keepsake = { from, work: null, forget };
}
export function exchange(a, b) { keep(a, b); keep(b, a); }
// Whose block it has; nobody's once that friend has gone.
export function giftOf(me) {
  if (me.keepsake && !cast.includes(me.keepsake.from)) me.keepsake.forget();
  return me.keepsake?.from ?? null;
}
// It has only one of them: takes it out for something it builds, unless it's still in something else.
export function useGift(me, work) {
  const from = giftOf(me);
  if (!from || (me.keepsake.work && props.has(me.keepsake.work))) return null;
  me.keepsake.work = work;
  return from;
}
export function putBack(me, work) { if (me.keepsake?.work === work) me.keepsake.work = null; }
