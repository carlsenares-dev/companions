// The screen limits an idle even where the surface reports no room above it.
// Only the idle picker makes this decision. Explicit preview commands are unchanged.
import { IDLE_REACH } from './idle-reach-data.js';
import { cast, edgesIn, heightOf, scaleOf, hatAbove } from './companion.js';
import { env } from './core.js';
import { FARTHEST } from './rig.js';
import { baseOf } from './travel.js';
import { unseen } from './cover.js';
import { hatAside, hatHeight } from './outfits.js';
import { isPlayName, playsFor } from './plays-here.js';
import { modeOf } from './modes.js';
import { ability } from './abilities.js';

export function idleFitsRoom(me, id) {
  // One of its own animations (plays.js) that rests in the skin it wears isn't there to pick, wherever it is.
  const plays = playsFor(me.design), play = isPlayName(id) ? plays?.playOf(me, id) : null;
  if (isPlayName(id) && !play) return false;
  // One that needs more than room above it and beside it on its surface (a balcony out over the end of it) says itself whether that is here.
  const own = ability(id)?.room;
  if (own) return own(me);
  const q = me.anchor && baseOf(me.anchor)?.geom(), hidden = unseen(me);
  if (!q) return true;
  // (Companions made from a plan share its entry: their bodies all have its measures.)
  // An animation of its own has no entry: its room is that of its pictures, with what its skin adds to them.
  const whole = play ? plays.roomOf(play, me.look.design || me.design, edgesIn(me, play)) : (IDLE_REACH[me.design.plan] || IDLE_REACH[me.design.id])?.[id];
  // In Ambient an animation with a calm way does that one, which mostly takes far less room.
  const reach = (modeOf(me) === 'ambient' && whole?.small) || whole;
  // Where room is given or windows cover it, it has to stay where it is.
  const limited = q.room != null;
  if (!reach) return !limited && !hidden;
  if ((limited || hidden) && (!reach.local || !['stand', 'sit'].includes(me.anchor.rest))) return false;
  if (limited && reach.solo && cast.some(o => o !== me && o.alpha > 0 && !o.atHome)) return false;
  // Shared hats are extra geometry above the recorded looks. A full hat height in every
  // direction is conservative even when the body rotates. Own skin hats are recorded too.
  // Clothes that reach past the body (hatAbove: armor with a helmet) count the same way, and a flat hat that somebody made as wide as it likes.
  const hat = Math.max(hatHeight(me.outfit.head === 'none' ? me.look.wear?.head : me.outfit.head, me.pose.capDown), hatAbove(me), hatAside(me.outfit.head, me.shapes.normal.bw));
  // Some summoned props/puppets use the screen's scale or the companion's unshrunk scale.
  // Text spots can shrink its current s; the larger scale keeps those drawings covered too.
  const s = Math.max(me.s, env.S, scaleOf(me));
  const left = me.x - (reach.left + hat) * s, right = me.x + (reach.right + hat) * s;
  // Some props fly in from beyond even the largest body box, and on a phone a move can be
  // wider than the screen. Leave these available away from the sides on an open surface.
  // And what is due now (own armor that has been on long enough) doesn't wait until it happens to stand further in.
  if (!limited && ability(id)?.due?.(me)) return true;
  if (!limited && (reach.left > FARTHEST || right - left > env.W) && Math.min(me.x, env.W - me.x) >= env.W / 4) return true;
  return left >= 0 && right <= env.W
    && (!limited || (left >= q.x1 && right <= q.x2 && Math.max((reach.up + hat) * s, heightOf(me)) <= q.room));
}
