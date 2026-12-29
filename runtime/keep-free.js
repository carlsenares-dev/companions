// Out of sight for want of a place. Where text and controls are kept free (engine/keep-free.js) there may be nowhere on the screen that a
// companion may stay. Then it fades out, once, and is as one at home (me.atHome) where there is no home: still one of those on screen,
// but nobody sees it, presses it or asks it along. It looks again when something has changed, and fades in at a place where it may stay.
import { FLOOR } from '../engine/world.js';
import { animate, clamp } from '../engine/core.js';
import { anyPlace, closest, isOver } from '../engine/acts.js';
import { arrive, cast, marginOn, scaleOf, snapShape, takesPlace } from '../engine/companion.js';
import { clockNow } from '../engine/clock.js';
import { calm, keepsFree, worldNow } from '../engine/occupied.js';
import { aloft, inOpenAir } from '../engine/wander.js';

const FADE = 400;                                          // ms
const AGAIN = 1500, LONG = 10000;                          // ms between two looks for a place; and while some window is on the move all the time, or when nothing seems to have changed
const GAP = 30;                                            // ms between two who look, whoever they are: one look goes over all there is, and many at once would be seen to stutter
const ROUGH = 20;                                          // its pixels: how exactly it counts where somebody is who is passing

const away = new WeakMap();                                // a companion -> { as, at, looked }: how things were when it last looked, when that was last compared, and when it looked
let last = -Infinity;                                      // when the last one looked
export const isAway = me => !!me.atHome && away.has(me);

// How it was when it looked: the world, its size, and where the others are: all who take up room (freeBeside), so also those that are in the
// hand or on the way, as one of them can be over the only place there is. Of these only roughly where, about as far as one is wide: somebody
// who walks about doesn't make it another answer with every step.
const at = (o, exact = o.anchor && !o.moving, step = exact ? 1 : ROUGH * o.s) => `${o.design.id} ${exact ? 'rests' : 'passes'} ${o.s} ${Math.round(o.x / step)} ${Math.round(o.y / step)}`;
const asNow = me => [worldNow(), keepsFree(), scaleOf(me), ...cast.filter(o => o !== me && takesPlace(o)).map(o => at(o))].join('|');

// From now on, wherever it is. `as`: how things were when it found no place.
export function goesAway(me, as = asNow(me)) {
  Object.assign(me, { atHome: true, alpha: 0, anchor: null });
  away.set(me, { as, at: clockNow(), looked: clockNow() });
}
// Whether it may stay where it is after all: what was under it is gone meanwhile, or nobody minds any more.
const mayStay = me => (aloft(me) ? inOpenAir(me, me.x, me.y) : !isOver(me));
export async function hideAway(g) {
  const { me } = g, as = asNow(me);
  await animate(FADE, g, t => { me.alpha = 1 - t; });
  if (mayStay(me)) await animate(FADE, g, t => { me.alpha = t; }); else goesAway(me, as);
}
// Whether there may be a place for it by now. Asked every frame; it looks for one once something has changed and windows stand still, and now and then in any case.
export function mayComeBack(me) {
  const was = isAway(me) && away.get(me), now = clockNow();
  if (!was || now - was.at < (calm() ? AGAIN : LONG) || Math.abs(now - last) < GAP) return false;   // (abs: another runtime's clock may begin anew)
  const as = asNow(me);
  was.at = now;
  if (as === was.as && now - was.looked < LONG) return false;
  Object.assign(was, { as, looked: now });
  last = now;
  return !!closest(me);
}
// It fades in at the place nearest to where it was, if there still is one (another one may just have taken it).
export async function comesBack(g) {
  const spot = closest(g.me);
  if (spot) await appears(g, spot);
}
// Somebody asks for it (a Show me): it comes out in any case, down on the floor when there is no place. Null where it isn't away.
export const backAgain = g => (isAway(g.me) ? appears(g, closest(g.me) ?? onFloor(g.me)) : null);
function onFloor(me) {
  const f = FLOOR.geom(), half = Math.min(marginOn(me, f, scaleOf(me)), (f.x2 - f.x1) / 2);
  return { ledge: FLOOR, dx: clamp(me.x, f.x1 + half, f.x2 - half) - f.x1, rest: 'stand' };
}
async function appears(g, spot) {
  const { me } = g;
  away.delete(me);
  Object.assign(me, { atHome: false, alpha: 0.01 });        // (its place is taken from now on: takesPlace in engine/companion.js)
  arrive(me, spot); snapShape(me);
  await animate(FADE, g, t => { me.alpha = Math.max(0.01, t); });
  me.alpha = 1;
}
// Whether one that is about to come here has nowhere to stay.
export const nowhere = me => keepsFree() && !anyPlace(me);
