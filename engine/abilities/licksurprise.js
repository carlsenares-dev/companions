// Giving somebody a start (the Kasa-obake): stories say it sneaks up on people and licks them with
// its long tongue. Now and then it picks a friend close by who's just standing about and comes up
// behind it while it looks the other way. Out comes the tongue and licks it right up the side; the
// friend shivers and turns round... and the umbrella springs open: "BOO!" The friend jumps out of
// its skin, the Kasa-obake giggles, and then they both laugh. With nobody about (or not so soon
// again) it tries it out on you: small and folded, looking as if nothing were the matter, and
// then, whoomp, "BOO!"
//
// Playing with the friend needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has. lickAndBoo is the prank itself, with both run tokens (its own first), for the
// gallery. A design needs the "boo" look and the side look "mouth" (longtongue.js).

import { laterIn } from './recipient.js';
import { clockNow } from '../clock.js';
import { animate, chance, easeInOut, lerp, rand, wait } from '../core.js';
import { cast, setShape, spotPoint } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { boo, giggle, behind, jumpScare } from './spook.js';
import { openMouth, mouthAt, tongueProp } from './longtongue.js';
import { shiver } from './scared.js';
import { free, sameSurface } from './company.js';

const AGAIN = 2 * 60000;         // on its own, a friend at most once in this long (ms), at normal activity
const NEAR = 150;                // how far it goes for a friend, its pixels

// Its tongue comes out and licks the friend right up its side, a drop or two flying.
async function lick(g, F, toward) {
  const me = g.me, s = me.s;
  setShape(me, 'side', 'side', toward);
  await wait(280, g);
  openMouth(me);
  await wait(140, g);
  const m = mouthAt(me), tip = { ...m }, tongue = tongueProp(me, m, tip);
  try {
    const box = F.bbox || { l: F.x - 6 * s, r: F.x + 6 * s, t: F.y - 12 * s, b: F.y };
    const x = (toward > 0 ? box.l : box.r) + toward * 2 * s, low = box.b - 3 * s, high = Math.min(low - 3 * s, box.t + 1.5 * s);
    await animate(170, g, t => { tip.x = lerp(m.x, x, t); tip.y = lerp(m.y, low, t); });
    await animate(430, g, t => { tip.x = x + toward * 0.8 * s * Math.sin(t * Math.PI); tip.y = lerp(low, high, easeInOut(t)); });
    for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x, y: high, vx: toward * rand(-6, 8) * s, vy: -rand(6, 12) * s, g: 50 * s, life: 380, size: 0.5, color: '#BFE3F7', fade: 0.9 });
    await animate(120, g, t => { tip.x = lerp(x, m.x, t); tip.y = lerp(high, m.y, t); });
  } finally { props.delete(tongue); me.pose.variant = null; }
}

export async function lickAndBoo(gK, gF) {
  const K = gK.me, F = gF.me, home = K.anchor && { ...K.anchor }, at = behind(K, F);
  if (!at) { await tryOut(gK); return; }
  const { spot, side } = at, away = side > 0 ? 'left' : 'right', toward = side > 0 ? 'right' : 'left';
  F.pose.eyes = away;                                            // it doesn't see it coming
  await travelTo(spot, gK);
  if (!sameSurface(K, F)) return;
  K.pose.eyes = away;
  await wait(500, gK);
  // The lick. Brrr! And as it turns round: BOO!
  await lick(gK, F, -side);
  setShape(K, 'normal', 'front');
  K.pose.eyes = toward;                                          // who, me?
  await shiver(gF, 620);
  F.pose.eyes = toward;
  await wait(420, gF);
  if (!sameSurface(K, F)) return;
  await Promise.all([
    (async () => { await boo(gK, -side); await giggle(gK, 1200); })(),
    (async () => { await wait(140, gF); await jumpScare(gF); })(),
  ]);
  // A moment to get its breath back, and they both laugh.
  F.pose.eyes = 'closed';
  for (let k = 0; k < 2; k++) laterIn(gK, () => fx.heart((K.x + F.x) / 2 + rand(-3, 3) * F.s, Math.min(K.y, F.y) - 17 * F.s, F.s), k * 240, gF);
  await Promise.all([happyHop(gF, 1), happyHop(gK, 1)]);
  F.pose.eyes = 'center';
  // And off it hops, back to where it was.
  if (home && spotPoint(K, home)) await travelTo(home, gK);
}

// Nobody to surprise: it tries it out on you.
async function tryOut(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  setShape(me, 'lie');                                           // small and folded, a harmless old umbrella
  p.legs = 'none';
  p.eyes = 'closed';
  await wait(700, g);
  p.eyes = 'left';
  await wait(420, g);
  p.eyes = 'right';
  await wait(420, g);
  p.eyes = 'center';
  await wait(240, g);
  p.legs = 'stand';
  setShape(me, 'normal');
  await wait(130, g);
  await boo(g, 0);
  await giggle(g);
}

export default {
  label: 'Surprise lick',
  size: 'medium',
  async idle(g) {
    // A friend only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (Show me), whenever there's one.
    const me = g.me, due = !me.idle || clockNow() - (me.lickedAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (!me.anchor) return;
    const friend = due && !g.together && chance(me.idle ? 0.7 : 1) && cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && behind(me, friend) && hooks.playWith?.(me, [friend], ([gK, gF]) => lickAndBoo(gK, gF))) { me.lickedAt = clockNow(); return; }
    await tryOut(g);
  },
};
