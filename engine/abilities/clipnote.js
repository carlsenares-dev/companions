// Clippy and the sticky note (Memo): with Clippy on screen and free, now and then the note starts
// scribbling on itself, and Clippy can't help it: over he comes, "It looks like you're writing a
// note!". The note hops, delighted ("Yes!"), and Clippy does what only a paperclip can: he hops up
// and clips himself onto its top edge, and they bounce together, a clipped note, hearts floating up.
// Then he hops down beside it, and the doodle fades. Alone, it looks about for him.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, hopping, a squash), so it works however Clippy gets about.
// clipped() is the meeting itself, with both run tokens (the note's first), for the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, chance, pick } from '../core.js';
import { pulse } from '../companion.js';
import { travelTo, hopTo, fallDown } from '../travel.js';
import { hooks, standHere, lookAround, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { headTop } from './ontop.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { holding } from './footing.js';
import { inkProp, scribble, fadeInk } from './doodle.js';

const AGAIN = 3 * 60000;             // at most once in this long (ms), at normal activity
const CLIP = 3;                      // how far down over its top edge Clippy clips on, its pixels

// The meeting, with the note's run token first.
export async function clipped(gN, gC) {
  const N = gN.me, C = gC.me, s = N.s;
  standHere(N); standHere(C);
  if (!N.anchor) return;
  const side = Math.sign(C.x - N.x) || 1, ink = inkProp(N);
  try {
    // It scribbles away; Clippy comes over.
    const coming = travelTo(beside(N, side), gC);
    coming.catch(() => {});
    await scribble(gN, ink, pick(['heart', 'star', 'note']), true);
    await coming;
    if (!sameSurface(C, N)) return;
    C.pose.eyes = C.x > N.x ? 'left' : 'right';
    N.pose.eyes = C.x > N.x ? 'right' : 'left';
    await say(gC, 'It looks like you\'re writing a note!', 2400);
    await happyHop(gN, 1);
    await say(gN, 'Yes!', 800);
    // Up Clippy hops, and clips himself onto its top edge.
    C.anchor = null; C.moving = true; C.dest = null;
    holding(C, N);
    if (!(await hopTo(() => { const t = headTop(N); return { x: t.x, y: t.y + CLIP * s }; }, gC))) return;
    let on = true, ok = true;
    const hold = (async () => {
      while (on) {
        await tick(gC);
        if (N.alpha <= 0 || N.held || N.moving) { ok = false; return; }
        const t = headTop(N);
        C.x = t.x; C.y = t.y + CLIP * s;
      }
    })();
    hold.catch(() => {});
    try {
      pulse(N, 'squash');
      fx.burst(N.x, N.y - 11 * s, s, ['#FFFFFF', '#D6DCE4'], 4, 3, 0, 220);
      await wait(300, gN);
      // A clipped note: they bounce together, hearts floating up.
      for (let k = 0; k < 3; k++) {
        if (chance(0.7)) fx.heart(N.x + (k - 1) * 4 * s, N.y - 20 * s, s);
        await happyHop(gN, 1);
        await wait(200, gN);
      }
      await wait(400, gN);
    } finally { on = false; }
    await hold;
    if (!ok) { await fallDown(gC); return; }
    await travelTo(beside(N, side), gC, 'hop');
    C.pose.eyes = C.x > N.x ? 'left' : 'right';
    N.pose.eyes = C.x > N.x ? 'right' : 'left';
    await wait(500, gN);
    await fadeInk(gN, ink);
  } finally {
    props.delete(ink);
    N.pose.eyes = 'center';
  }
}

export default {
  label: 'Clippy helps',
  size: [null, 'medium'],
  // Who it does this with (Show me brings Clippy on screen when he isn't: runtime/showme.js).
  partners: ['clippy'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever Clippy is free.
    const due = !me.idle || clockNow() - (me.clippedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const clippy = due ? await friendNow(g, 'clippy') : null;
    if (clippy && hooks.playWith?.(me, [clippy], ([gN, gC]) => clipped(gN, gC))) { me.clippedAt = clockNow(); return; }   // together from here
    await lookAround(g);
  },
};
