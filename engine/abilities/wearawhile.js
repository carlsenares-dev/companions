// Something given to a friend to wear on its head for a while (the spider's woolly hat, the axolotl's
// old gill as a flower). Not an ability itself.

import { bystander } from '../records.js';
import { clockNow } from '../clock.js';
import { env } from '../core.js';
import { cast } from '../companion.js';
import { gatherings, keepsStill } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { free, sameSurface } from './company.js';
import { whileHere } from './recipient.js';
import { seat } from './hitchhike.js';

const AGAIN = 3 * 60000;         // one gives something away at most once in this long (ms), at normal activity
const FADE = 600;                // ms it takes to go at the end

// The middle of the top of anyone's head, block or drawing, in any look.
export function crownOf(o) {
  const q = seat(o);
  return { x: o.design.body.kind === 'art' ? q.x : o.x, y: q.y };
}

// The nearest friend within `near` of its pixels to give something to: on its surface, free, its head
// bare. Null when there's none, or when it gave something away not long ago (asked for in a Show me,
// it always may).
export function friendToDress(me, near) {
  if (me.idle && clockNow() - (me.gaveAt ?? -Infinity) <= AGAIN * gatherings().wait) return null;
  return cast.filter(o => free(me, o) && bystander(o, 'pose') && !keepsStill(o) && sameSurface(me, o) && Math.abs(o.x - me.x) < near * me.s && bare(o))
    .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] || null;
}
const worn = new WeakMap();      // companion -> what it wears for now
// (Not everybody has a head for hats: on the mantis shrimp any of them would lie over its eyes.)
export const wearsHats = o => !!o.design.outfits?.includes('head');
const bare = o => wearsHats(o) && o.outfit.head === 'none' && !props.has(worn.get(o));
// Its head is as it is just now, not as a move has it for a while: no nightcap on, nor its own hat gone while it looks like somebody else (hatoff.js).
export const headFree = o => o.wornForNow?.head === undefined;

// From now on `friend` wears `px` ([col, row, color], row 0 the top of its head) in the middle of its
// head for `ms`, whatever it does; it's out of sight while it sleeps, tumbles about, has a hat on or looks like somebody else. `look` colors its
// '@' letters (the giver's).
export function wearAWhile(me, friend, px, ms, look = null, here = whileHere(friend)) {
  if (!here() || !bare(friend) || !bystander(friend, 'pose')) return false;
  me.gaveAt = clockNow();
  const until = clockNow() + ms, cols = px.map(q => q[0]), middle = (Math.min(...cols) + Math.max(...cols) + 1) / 2;
  // (Nobody's own: a companion's things go with its next action, and this stays on through them all.)
  const thing = { kind: 'worn', owner: null, me: friend, until, drawFront(now) {
    if (now > until || !here()) {
      props.delete(thing);
      if (worn.get(friend) === thing) worn.delete(friend);
      return;
    }
    if (friend.alpha <= 0 || !friend.rig || friend.sleeping || !headFree(friend) || friend.outfit.head !== 'none' || Math.abs(friend.rot) > 0.01) return;
    const top = crownOf(friend), ctx = env.ctx;
    ctx.globalAlpha = friend.alpha * Math.min(1, (until - now) / FADE);
    blit(px, Math.round(top.x - middle * friend.s), Math.round(top.y), friend.s, now, look);
    ctx.globalAlpha = 1;
  } };
  worn.set(friend, thing);
  props.add(thing);
  return true;
}
