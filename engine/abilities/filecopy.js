// Copying files to a friend (Giga): now and then it hops over to a friend standing about, its light
// starts blinking, and little file icons fly from its plug across to the friend one after another,
// each vanishing into the friend with a sparkle, while a progress pill over it counts up to 100%.
// Done: the pill shows a check and the friend hops, a heart between them. With Foldi on screen it
// copies them into Foldi: he opens up and catches every file in his open top. With nobody about,
// it looks around.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is and where its top is, a hop), plus Foldi's open look when it's Foldi.
// copyTo() is the copying itself, with both run tokens (the stick's first), for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, chance } from '../core.js';
import { cast, pulse, pointOf } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, lookAround, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { FILE } from '../game-art.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { free, beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { blinkBusy, lightOn } from './usbparts.js';

const AGAIN = 2.5 * 60000;           // at most once in this long (ms), at normal activity
const FILES = 7;                     // how many it copies
const PILL = '#5B3FC4';
const SPARK = ['#FFFFFF', '#E9F1FF', '#C9D3E0'];

// Where a file goes into the friend: the middle of Foldi's open top, or the top of anyone's head.
function intoOf(F, open) {
  const top = F.rig ? F.rig.top : -(F.shape.bh + F.shape.leg);
  return { x: F.x, y: F.y - F.jump + F.bob + (top + (open ? 2 : 0)) * F.s };
}

// The copying, with the stick's run token first.
export async function copyTo(gU, gF) {
  const U = gU.me, F = gF.me, p = U.pose, s = U.s;
  standHere(U); standHere(F);
  if (!F.anchor) return;
  const side = Math.sign(U.x - F.x) || 1;
  const near = beside(F, side);
  if (near) await travelTo(near, gU);
  if (!sameSurface(U, F)) return;
  const foldi = !!F.design.body.variants?.open;
  p.eyes = F.x > U.x ? 'right' : 'left';
  F.pose.eyes = U.x > F.x ? 'right' : 'left';
  const flying = [], pill = { kind: 'usbpill', owner: U, k: 0, pct: 0, done: false, drawFront(now) {
    for (const f of flying) if (f.on) blit(FILE, f.x, f.y, Math.max(1, Math.round(s * 0.8)), now, null);
    if (pill.k <= 0) return;
    const top = U.bbox ? U.bbox.t : U.y - 18 * s, opts = pill.done ? { icons: [['check', '#FFFFFF']] } : { icons: [['download', '#FFFFFF']], text: `${Math.round(pill.pct)}%` };
    drawPill(env.ctx, { x: U.x, y: top - 2 * s, u: unitOf(s), color: PILL, k: pill.k, ...opts });
  } };
  props.add(pill);
  try {
    await wait(300, gU);
    if (foldi) { F.pose.variant = 'open'; pulse(F, 'stretch'); }
    blinkBusy(U);
    await animate(200, gU, t => { pill.k = popIn(t); });
    // The files fly over, one after another, in little arcs.
    const sends = [];
    for (let k = 0; k < FILES; k++) {
      const from = pointOf(U, [4.5, 0]), f = { x: from.x, y: from.y, on: true };
      flying.push(f);
      pulse(U, 'squash');
      const arc = rand(8, 14) * s;
      const send = animate(rand(520, 640), gU, t => {
        const to = intoOf(F, foldi);
        f.x = lerp(from.x, to.x, t); f.y = lerp(from.y, to.y, t) - Math.sin(Math.PI * t) * arc;
      }).then(() => {
        f.on = false;
        const to = intoOf(F, foldi);
        fx.burst(to.x, to.y, s, SPARK, 4, 4, 0, 200);
        if (foldi) pulse(F, 'squash');
      });
      send.catch(() => {});
      sends.push(send);
      await animate(rand(300, 380), gU, t => { pill.pct = lerp(100 * k / FILES, 100 * (k + 1) / FILES, t); });
    }
    await Promise.all(sends);
    pill.pct = 100;
    // Done.
    lightOn(U);
    pill.done = true;
    fx.star(U.x + 5 * s, U.y - 20 * s, 380);
    if (foldi) { await wait(200, gF); F.pose.variant = null; pulse(F, 'squash'); }
    fx.heart((U.x + F.x) / 2, Math.min(U.y, F.y) - 20 * s, s);
    await Promise.all([happyHop(gF, 1), wait(600, gU)]);
    await animate(180, gU, t => { pill.k = 1 - t; });
  } finally {
    props.delete(pill);
    lightOn(U);
    p.eyes = 'center';
    if (foldi) F.pose.variant = null;
    F.pose.eyes = 'center';
  }
}

export default {
  label: 'Copies files',
  size: [null, 'medium'],
  // Its favorite friend to copy to (Show me brings Foldi on screen when he isn't: runtime/showme.js).
  partners: ['explorer'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever a friend is about, Foldi most of all.
    const due = !me.idle || clockNow() - (me.copiedAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (!due) { await lookAround(g); return; }
    const foldi = await friendNow(g, 'explorer');
    const friend = foldi && (chance(0.7) || !me.idle) ? foldi : cast.filter(o => free(me, o))
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (friend && hooks.playWith?.(me, [friend], ([gU, gF]) => copyTo(gU, gF))) { me.copiedAt = clockNow(); return; }   // together from here
    await lookAround(g);
  },
};
