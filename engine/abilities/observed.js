// Observed (Qubit), its own way to play with the mouse pointer: when the pointer comes to rest near
// it, it's being looked at, and a quantum bit looked at has to make up its mind. It snaps into one
// state with a flash, all one color, its sign over it (|0> or |1>), and holds still like that, its
// eyes on the pointer, for as long as the pointer stays to watch. Once the pointer moves on it melts
// back into shimmering with a relieved wobble, and its faint second self peeks out beside it for a
// moment, as if nobody had seen. When the person works with the pointer it stops at once.

import { clockNow } from '../clock.js';
import { tick, wait, animate, chance, lerp } from '../core.js';
import { target, eyesOn } from '../pointer-moves.js';
import { calm, working, distanceTo } from '../pointer.js';
import { props } from '../stage.js';
import { squish, turn, wobble } from './bounce.js';
import { snapInto, copiesProp, OTHER } from './superposition.js';

const NEAR = 30;                 // the pointer this close (its pixels) is watching it
const HOLD = 14000;              // ms it holds still for a pointer that stays, at most (a Show me: less)

// It holds still, its eyes on the pointer, while the pointer watches: true once the pointer has
// moved on, false (at once) when the person works with it. (A Show me's pretend pointer may start
// further off: it waits for it to come and go again.)
async function watched(g, shown) {
  const me = g.me, t0 = clockNow(), most = shown ? 9000 : HOLD;
  let near = !shown;
  while (clockNow() - t0 < most) {
    await tick(g);
    if (!shown && (working() || !calm())) return false;
    const q = target(me, shown);
    if (!q) return true;
    eyesOn(me, q);
    if (distanceTo(me, q) < NEAR * me.s) near = true;
    else if (near) return true;
  }
  return true;
}

async function play(g, { shown }) {
  const me = g.me, s = me.s, p = me.pose;
  if (!target(me, shown)) return;
  let peek = null;
  try {
    // Seen: it snaps into one state and holds still like that while the pointer watches.
    turn(me, 0);
    eyesOn(me, target(me, shown));
    if (!await snapInto(g, { hold: () => watched(g, shown) })) return;   // (the person works: it stops at once)
    // Unwatched again: it melts back into shimmering, relieved, and its other self peeks out a moment.
    p.eyes = 'closed';
    squish(me, 1);
    await wait(160, g);
    const side = chance(0.5) ? 1 : -1, look = { a: 0 };
    peek = copiesProp(me, () => [{ x: me.x + side * look.a * 9 * s, y: me.y, alpha: 0.4 * Math.sin(Math.PI * Math.min(1, look.a)), pose: { swap: OTHER, eyes: side > 0 ? 'right' : 'left' } }]);
    await wobble(g, 1);
    await animate(900, g, t => { look.a = lerp(0, 1, t); });
    p.eyes = 'center';
    await wait(200, g);
  } finally {
    if (peek) props.delete(peek);
    squish(me, 0);
    p.eyes = 'center';
  }
}

export default {
  label: "Holds still",
  pointer: { size: 'medium', again: [60, 150], play },
};
