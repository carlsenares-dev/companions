// Mixing up Bit (RGB with Bit): with Bit on screen and free, now and then Bit comes over, and the
// three look it up and down. Then they set their lights to Bit's own color between them: each bar
// fills up like a level meter to as much of its color as Bit has (Bit's blue: a little red, a lot of
// green, nearly all the blue) and they huddle up close, and there's a second Bit, glowing in Bit's
// own colors (whatever it wears). Bit stares at it; Bit hops, and the copy hops with it; Bit looks
// one way and the copy looks the other, like a mirror. Bit giggles, a heart, and the copy pops back
// into three subpixels, who take a bow. Alone, they look about for Bit.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every companion
// has (where it is, walking, hopping, its eyes and its colors), so it works however Bit gets about.
// mixBit() is the meeting itself, with both run tokens (RGB's first), for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, lerp } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { hexToRgb } from '../color.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { squish, turn, wobble } from './bounce.js';
import { trio, hop, homeDx, huddleDx, lookOf, barColor } from './rgbbars.js';

const AGAIN = 2.5 * 60000;       // at most once in this long (ms), at normal activity
// Bit's letters for the huddled pixel's: its light edge, body, dark edge and bottom, shine, cheeks
// and mouth (bit/design.json).
const AS_BIT = { w: 'L', W: 'B', s: 'D', S: 'd', H: 'H', p: 'p', m: 'm' };

// The meeting, with RGB's token first.
export async function mixBit(gR, gB) {
  const R = gR.me, B = gB.me;
  standHere(R); standHere(B);
  if (!R.anchor) return;
  // Bit comes over beside them.
  const side = Math.sign(B.x - R.x) || 1;
  turn(R, 0);
  setShape(R, 'normal', 'front');
  R.pose.eyes = side > 0 ? 'right' : 'left';
  await travelTo(beside(R, side), gB);
  if (!sameSurface(B, R)) return;
  turnTo(B, -side);
  const s = R.s, look = lookOf(R), t = trio(R), toBit = side > 0 ? 'right' : 'left';
  try {
    // They look Bit up and down, and at each other.
    for (const b of t.bars) b.eyes = toBit;
    await wait(500, gR);
    for (const b of t.bars) b.eyes = 'up';
    await wait(300, gR);
    t.bars[0].eyes = 'right'; t.bars[2].eyes = 'left'; t.bars[1].eyes = 'up';
    await wait(450, gR);
    // Each fills up to as much of its color as Bit has, one after another.
    const main = B.look.color('@' + (B.design.body.main || 'B'), 0, 0, clockNow());
    const levels = hexToRgb(main).map(v => Math.max(0.12, v / 255));
    for (const b of t.bars) {
      b.eyes = 'down';
      await animate(320, gR, u => { b.fill = lerp(1, 0, Math.min(1, u * 2)) + lerp(0, levels[b.i], Math.max(0, u * 2 - 1)); });
      fx.burst(R.x + b.dx * R.s, R.y - (levels[b.i] * R.shapes.normal.bh) * s, s, [barColor(look, b.i, 0), '#FFFFFF'], 4, 5, 0, 240);
      b.eyes = toBit;
    }
    await wait(400, gR);
    // They huddle up: and there's a second Bit, glowing in its colors.
    for (const b of t.bars) b.eyes = 'shut';
    await animate(160, gR, u => { for (const b of t.bars) b.dx = lerp(homeDx(R, b.i), huddleDx(R, b.i), u); });
    for (const b of t.bars) b.alpha = 0;
    t.pixel = { a: 1, up: 0, look: B.look, letters: AS_BIT, eyes: toBit, glow: { color: main, a: 1 } };
    fx.burst(R.x, R.y - 5 * s, s, [main, '#FFFFFF'], 14, 11, 0, 420);
    fx.star(R.x + 6 * s, R.y - 10 * s, 420);
    animate(500, gR, u => { t.pixel.glow.a = 1 - 0.8 * u; }).catch(() => {});
    // Bit stares at it...
    B.pose.eyes = 'wide';
    pulse(B, 'stretch');
    await wait(700, gB);
    // ...hops, and the copy hops with it; looks one way, and the copy looks the other.
    for (let k = 0; k < 2; k++) {
      await Promise.all([
        animate(320, gB, u => { B.jump = 4 * 3 * s * u * (1 - u); }).then(() => { B.jump = 0; }),
        animate(320, gR, u => { t.pixel.up = 4 * 3 * u * (1 - u); }),
      ]);
      await wait(250, gB);
    }
    for (const [mine, its] of [['left', 'right'], ['right', 'left'], ['center', toBit]]) {
      B.pose.eyes = mine; t.pixel.eyes = mine === 'center' ? toBit : its;
      await wait(380, gB);
    }
    // Bit giggles, a heart, and the copy pops back into three.
    B.pose.eyes = 'closed';
    pulse(B, 'squash');
    fx.heart((R.x + B.x) / 2, Math.min(R.y, B.y) - 17 * s, s);
    await wait(500, gR);
    t.pixel = null;
    for (const b of t.bars) { b.alpha = 1; b.fill = 1; b.dx = homeDx(R, b.i); b.eyes = toBit; b.k = 1; }
    fx.burst(R.x, R.y - 5 * s, s, [0, 1, 2].map(i => barColor(look, i, 0)), 10, 9, 0, 320);
    await wait(90, gR);
    for (const b of t.bars) b.k = 0;
    // A bow, one after another, and Bit hops for joy.
    for (const b of t.bars) { b.eyes = 'shut'; b.k = 2; await wait(170, gR); b.k = 0; b.eyes = toBit; }
    B.pose.eyes = 'center';
    await animate(300, gB, u => { B.jump = 4 * 2.5 * s * u * (1 - u); });
    B.jump = 0;
    await Promise.all(t.bars.map(b => hop(gR, b, b.dx, 0, { height: 2, ms: 280 })));
  } finally {
    t.end();
    B.jump = 0;
  }
  squish(R, 1);
  await wait(80, gR);
  await wobble(gR, 1);
  R.pose.eyes = 'center';
}

export default {
  label: 'Colors Bit',
  size: [null, 'medium'],
  // Who it does this with (Show me brings Bit on screen when it isn't: runtime/showme.js).
  partners: ['bit'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever Bit is free.
    const due = !me.idle || clockNow() - (me.mixedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const bit = due ? await friendNow(g, 'bit') : null;
    if (bit && hooks.playWith?.(me, [bit], ([gR, gB]) => mixBit(gR, gB))) { me.mixedAt = clockNow(); return; }   // together from here
    // Not around: a look about for it.
    await lookAround(g);
  },
};
