// "The Marquis of Carabas!" There is no such man. So he says it of the friend beside him, and bows so low that his feather sweeps the
// floor. Meanwhile there is a small gold crown on the friend's head. It looks up at it, and doesn't know why. It may keep it for a while.
//
// With nobody about he bows all the same, looks up with one eye whether it was low enough, and sweeps once more. So he does for the one
// who clicks him, without looking up: that is a marquis too, as far as he is concerned.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has. named() is the scene with both run
// tokens, his own first.

import { clockNow } from '../clock.js';
import { may, wait, animate, chance, isCurrent, still, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { beside, besideBy, sameSurface } from './company.js';
import { roomierSide } from './endsof.js';
import { asLongAs } from './footing.js';
import { deepBow, SHINE } from './pussparts.js';
import { crownOf, friendToDress, wearAWhile } from './wearawhile.js';

const AGAIN = 7 * 60000;         // he names somebody at most once in this long (ms), at normal activity
const NEAR = 120;                // how far away it may be (his pixels)
const WORN = 45000;              // how long it keeps the crown (ms)
const CROWN = sprite(`
G..G..G
GG.G.GG
GGGGGGG
gRgBgRg`, { G: '#F8C642', g: '#D9992A', R: '#DF3F3C', B: '#4D8FE0' }, 0, -4);

export async function named([g0, gF0]) {
  const me = g0.me, F = gF0.me, p = me.pose, { s } = me;
  let g = g0, gF = gF0;
  standHere(me); standHere(F);
  if (!sameSurface(me, F)) return;
  try {
    // Over to it, if it stands too far away for that.
    if (Math.abs(F.x - me.x) > besideBy(F, me) + 6 * s || Math.abs(F.x - me.x) < 13 * s) {
      const to = beside(F, Math.sign(me.x - F.x) || 1, me);
      if (to) await travelTo(to, g, 'walk');
    }
    if (!sameSurface(me, F)) return;
    still(g);
    [g, gF] = asLongAs([g, gF], () => sameSurface(me, F));          // (over, and no crown, when somebody else puts the friend somewhere)
    const dir = Math.sign(F.x - me.x) || 1, toMe = dir > 0 ? 'left' : 'right', away = dir > 0 ? 'right' : 'left';
    setShape(F, 'normal', 'front'); F.pose.eyes = toMe;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    // He holds out his paw to it, as if a curtain went up.
    await animate(260, g, t => { p.armR = 1.9 * easeOut(t); p.tail = 0.4 * t; });
    await say(g, 'The Marquis of Carabas!', 1500);
    // The marquis? It looks behind itself. Nobody there.
    F.pose.eyes = away;
    await wait(700, g);
    F.pose.eyes = toMe;
    await wait(350, g);
    await animate(140, g, t => { p.armR = 1.9 * (1 - t); p.tail = 0.4 * (1 - t); });
    F.pose.eyes = 'wide';
    await deepBow(g, dir, { sweeps: 2, low: async () => {
      await wait(350, gF);
      if (!wearAWhile(me, F, CROWN, WORN)) return;
      const top = crownOf(F);
      for (const side of [-1, 1]) fx.burst(top.x + side * 3 * F.s, top.y - 2 * F.s, F.s, SHINE, 4, 7, 10, 420);
      fx.star(top.x, top.y - 6 * F.s, 460);
      pulse(F, 'squash');
      await wait(300, gF);
      F.pose.eyes = 'up';
    } });
    // It looks at him, and up again. He looks very pleased.
    setShape(me, 'normal', 'front'); p.eyes = away;
    if (isCurrent(gF)) F.pose.eyes = toMe;
    await wait(650, g);
    if (isCurrent(gF)) { F.pose.eyes = 'up'; }
    await wait(650, g);
    p.eyes = 'closed';
    if (isCurrent(gF)) { F.pose.eyes = 'closed'; pulse(F, 'stretch'); }
    await wait(700, g);
  } finally {
    Object.assign(p, { armR: 'side', tail: 0, eyes: 'center' }); setShape(me, 'normal', 'front');
    if (isCurrent(gF0)) { F.pose.eyes = 'center'; setShape(F, 'normal', 'front'); }
  }
}

// To nobody, or to you: he faces where there is more room, or stays as he is turned.
async function bows(g, dir, looksUp) {
  const me = g.me, p = me.pose;
  standHere(me);
  try {
    await deepBow(g, dir, { sweeps: 2, ...(looksUp && { low: async () => {
      await wait(700, g); p.eyes = 'center'; await wait(420, g); p.eyes = 'closed';
    } }) });
    await wait(180, g);
    setShape(me, 'normal', 'front');
    await wait(260, g);
  } finally { setShape(me, 'normal', 'front'); }
}

export default {
  label: 'Names a marquis',
  size: ['small', 'medium'],
  toYou: { invited: () => false, greets: g => bows(g, g.me.face || 1, false) },
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    if (may(g, 'medium')) {
      const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
      const friend = due && chance(me.idle ? 0.6 : 1) && friendToDress(me, NEAR);
      if (friend && hooks.playWith?.(me, [friend], named)) { me.metAt = clockNow(); return; }      // together from here
    }
    await bows(g, -roomierSide(me), true);      // (the hat needs the room, behind him)
  },
};
