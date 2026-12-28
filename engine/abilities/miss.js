// A big attack that misses: whoever it is for gets out of its way in the last moment, and it comes down on the empty place. When that happens is
// up to the duel (fights.js, fight-help.js), what it looks like is up to the attack. Not an ability itself.
//
//   ultra(g, targets, strike, slips): slips(target, ms) asks whether that one gets away, `ms` before the blow that would hit it: 350 or more, and
//     before the attack has touched it. It asks once for each of them, or only where it is for one alone (that is how two gods fight). null: the
//     target stays, and is hit as always. Else { x, y }: where its feet were. It is gone from there, and from then on the attack leaves it alone:
//     it neither moves nor poses it, doesn't strike it, and doesn't look where it is. emptyPlace asks, and is what is left to aim at.
//   clear(me, foe): beside it, for an attack that can miss: the ways out of it, the best one first. { side } is the side of the empty place (-1 left,
//     1 right, 0 the place itself) on which nothing of it comes down or goes by. { over }: so high above the place (screen pixels) one's feet have to
//     be to get there, because the attack itself comes along there: from `early` ms before the blow until `after` ms behind it (0 and 0 where it
//     doesn't say; one with `early` asks that much sooner). Only then one comes down. With too little room for that it's no way. { after } without
//     `over`: so many ms behind the blow one may come down there at the earliest. { low }: it comes along above that side, so one goes low over the
//     ground. (What it leaves there itself stays within room() of the place.)
//   strike(target): asked once for each, before anything is drawn on that one, and remembered. `false` is no (it is in somebody's hand by now, or has
//     gone, or somebody saves it). What the attack itself does may be there all the same: its bolt, its wave, a hole in the ground. What belongs to
//     the one struck may not: a burst on it, cracks under it, a tick on its head. Whatever of that comes later asks lastSeen where.
// Once it has missed, it is over at most 1.2 s after its blow, and leaves nothing behind for longer than a moment.

import { env, clockNow, tick } from '../core.js';
import { cast } from '../companion.js';

// null where the target stays, as everybody does without `slips`. Else, in place of the companion that stood there: as large, and it doesn't move.
export function emptyPlace(slips, foe, ms) {
  const { s, face, anchor } = foe, shape = Object.freeze({ ...foe.shape }), at = slips?.(foe, ms);
  return at ? Object.freeze({ x: at.x, y: at.y, s, face, shape, anchor, jump: 0, bob: 0, empty: true }) : null;
}

// Where somebody is, for all that is drawn on it: const at = lastSeen(foe) once, as the attack begins, and then at() each time. { x, y, jump, s, alpha,
// shape, bbox, here }: as it is, for as long as it still has the run it had then. Once it's in somebody's hand, has something else to do or has gone it
// isn't the attack's any more: here is false from then on, and the rest as it was when that was last asked. (Of an emptyPlace: that place.)
export function lastSeen(foe) {
  const { gen } = foe, look = () => ({ x: foe.x, y: foe.y, jump: foe.jump || 0, s: foe.s, alpha: foe.alpha, shape: { ...foe.shape }, bbox: foe.bbox && { ...foe.bbox } });
  let seen = look(), here = true;
  return () => {
    here &&= foe.gen === gen && !foe.held && cast.includes(foe);
    if (here) seen = look();
    return { ...seen, here };
  };
}

// How far to either side of the empty place something of it may be, in screen pixels.
export const room = () => Math.max(66 * env.S, 0.25 * env.H);

// As animate, for an attack that is one long animation: over as soon as fn answers true.
export async function animateUntil(ms, g, fn) {
  const t0 = clockNow();
  for (;;) {
    await tick(g);
    const t = Math.min(1, (clockNow() - t0) / (ms * (g.tempo ?? 1)));
    if (fn(t) === true || t >= 1) return;
  }
}
