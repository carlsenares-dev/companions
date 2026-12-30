// The pointer: something that moves about all day and never says anything. It takes a good look at it, while the ring goes round.
// Someone who goes there in a dead straight line, or doesn't move at all, is one, surely. Someone who wobbles is a person.
//
// It stays where it is, and when the person works it stops at once.

import { clockNow } from '../clock.js';
import { tick, wait, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { target, eyesOn } from '../pointer-moves.js';
import { calm } from '../pointer.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { no, ringProp, yes } from './notaparts.js';

const LOOK = 2600;               // how long it looks (ms)
const STILL = 5, STRAIGHT = 0.95; // less than this far (its pixels) is standing still; this much of the way as the crow flies is a line

// Watches it: 'still', 'straight' or 'human', or null when the person works or it's gone.
async function study(g, shown) {
  const me = g.me, p = me.pose, ring = ringProp(me), t0 = clockNow();
  let first = null, last = null, way = 0;
  p.variant = 'blank';
  try {
    while (clockNow() - t0 < LOOK) {
      await tick(g);
      const q = target(me, shown);
      if (!q || (!shown && !calm())) return null;
      first ??= q;
      if (last) way += Math.hypot(q.x - last.x, q.y - last.y);
      last = q;
    }
  } finally { props.delete(ring); }
  if (way < STILL * me.s) return 'still';
  return Math.hypot(last.x - first.x, last.y - first.y) > STRAIGHT * way ? 'straight' : 'human';
}

async function play(g, { shown }) {
  const me = g.me, p = me.pose, at = target(me, shown);
  if (!at) return;
  try {
    setShape(me, 'normal', 'front');
    p.variant = 'empty'; eyesOn(me, at); await wait(700, g);
    for (let k = 0; k < 2; k++) {
      const found = await study(g, shown), q = target(me, shown);
      if (!found || !q) return;
      if (found === 'human') {
        await yes(g);
        eyesOn(me, q);
        fx.heart(me.x, (me.bbox?.t ?? me.y - 13 * me.s) - 3 * me.s, me.s);
        await say(g, 'A human!', 1200);
        return;
      }
      await no(g);
      p.variant = 'empty'; eyesOn(me, q);
      await (found === 'still' ? say(g, 'Too still.', 1000) : say(g, 'Too straight.', 1000));
      if (!shown && !calm()) return;
      await wait(500, g);
    }
    // It'll keep an eye on that one.
    for (const eyes of ['closed', 'center', 'closed']) { p.eyes = eyes; await wait(200, g); }
    const q = target(me, shown);
    if (q) eyesOn(me, q);
    await wait(900, g);
  } finally { if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' }); }
}

export default { label: 'Tests pointer', pointer: { size: 'small', play, again: [150, 320] } };
