// Its dot (Glyph): now and then it turns into an "!", and its dot drops off and rolls away. Alone, it
// goes after it, and the dot hops back in under it. With Bit on screen and free, Bit comes over to
// stand in for it: Glyph, a dotless "!", hops up onto Bit's head and stretches tall, and together
// they're one big "!" with Bit as its dot, sparkling. Then it hops down, its own A again, and a
// heart between them.
//
// Bit needs the host's hooks.playWith (runtime/index.js), and only what every companion has (where it
// is, walking, a hop, where the top of its head is), so it works however Bit gets about. dotBit() is
// the meeting itself, with both run tokens (Glyph's first), for the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, clamp, chance, still } from '../core.js';
import { pulse } from '../companion.js';
import { travelTo, hopTo, walkOn, arrive, fallDown, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turn } from './bounce.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { topAt } from './ontop.js';
import { flipTo, setLetter, sizeTo, dotProp } from './glyphlooks.js';

const AGAIN = 2.5 * 60000;       // with Bit at most once in this long (ms), at normal activity
const DOT = 5;                   // its dot, its pixels across
const BAR = 9;                   // the rows of its "!" above the gap: the bar
const TALL = 12;                 // how many rows taller it stretches on Bit's head
const SPARK = ['#FFFFFF', '#FFE38A', '#BDE6FA'];

// Where it stays after it moved along its surface itself.
function stayHere(me, base) {
  const q = base.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
  me.moving = false;
}

// Its dot drops off and rolls away `dir`-wards over its surface: the dot, now beside it.
async function dropDot(g, dir) {
  const me = g.me, s = me.s, base = baseOf(me.anchor), q = base.geom();
  const lo = q.x1 + 4 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 4 * s;
  await flipTo(g, '!');
  await wait(500, g);
  me.pose.variant = 'nodot';
  const dot = dotProp(me, DOT), x0 = me.x, x1 = clamp(me.x + dir * 20 * s, lo, hi);
  me.pose.eyes = 'down';
  pulse(me, 'stretch');
  await animate(700, g, t => {
    dot.x = lerp(x0, x1, 1 - (1 - t) * (1 - t));
    dot.y = me.y - Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t) * 4 * s;
  });
  me.pose.eyes = dir > 0 ? 'right' : 'left';
  return dot;
}

// Alone: it goes after the dot, and the dot hops back in under it.
async function fetchDot(g) {
  const me = g.me, s = me.s, base = baseOf(me.anchor);
  const dir = chance(0.5) ? 1 : -1, dot = await dropDot(g, dir);
  try {
    await wait(700, g);
    // After it (its walk, keeping its look), stopping just short; it stays where it gets to.
    const goal = dot.x - dir * 9 * s;
    if (Math.abs(goal - me.x) > s) {
      me.moving = true;
      try { await walkOn(base, goal, g); } finally { stayHere(me, base); }
    }
    turn(me, 0);
    me.pose.eyes = dir > 0 ? 'right' : 'left';
    await wait(300, g);
    // The dot hops back in.
    const x0 = dot.x;
    await animate(380, g, t => { dot.x = lerp(x0, me.x, t); dot.y = me.y - 4 * 5 * s * t * (1 - t); });
    props.delete(dot);
    me.pose.variant = 'exclaim';
    me.pose.eyes = 'center';
    pulse(me, 'squash');
    fx.star(me.x, me.y - 3 * s, 380);
    await happyHop(g, 1);
    await wait(300, g);
    await flipTo(g, 'A');
  } finally {
    props.delete(dot);
    setLetter(me, 'A');
    me.pose.eyes = 'center';
  }
}

// The meeting, with Glyph's token first.
export async function dotBit(gG, gB) {
  const G = gG.me, B = gB.me;
  standHere(G); standHere(B);
  if (!G.anchor) return;
  // Bit comes over beside it.
  const side = Math.sign(B.x - G.x) || 1;
  G.pose.eyes = side > 0 ? 'right' : 'left';
  await travelTo(beside(G, side), gB);
  still(gG);                                                  // (it may be on to something else by now)
  if (!sameSurface(B, G)) return;
  const s = G.s, base = baseOf(G.anchor), H = G.shapes.normal.bh, W = G.shapes.normal.bw;
  turn(G, 0);
  B.pose.eyes = side > 0 ? 'left' : 'right';
  // Its dot drops off and rolls away, past Bit, and it's gone.
  const dot = await dropDot(gG, side);
  try {
    await animate(300, gG, t => { dot.alpha = 1 - t; });
    props.delete(dot);
    G.pose.eyes = 'down';
    await wait(700, gG);
    // Bit has an idea: up Glyph hops onto its head...
    B.pose.eyes = 'wide';
    pulse(B, 'stretch');
    await wait(400, gB);
    B.pose.eyes = 'up';
    G.anchor = null; G.moving = true;
    const empty = bh => (H - BAR) * bh / H;                   // its look's empty rows under the bar, at its height bh
    const seat = (bh = G.shape.bh) => { const q = topAt(B, 0); return q && { x: q.x, y: q.y + (empty(bh) - 4) * s }; };
    G.pose.eyes = 'up';
    if (!await hopTo(() => seat(), gG)) return;
    turn(G, 0);
    // ...and stretches tall: one big "!", and Bit is its dot.
    const hold = async (ms, during = () => {}) => {
      for (const t0 = clockNow(); clockNow() - t0 < ms;) {
        await tick(gG);
        const q = seat();
        if (q) { G.x = q.x; G.y = q.y; }
        during((clockNow() - t0) / ms);
      }
    };
    for (let k = 1; k <= TALL; k++) { sizeTo(G, W, H + k); await hold(35); }
    G.pose.eyes = 'closed'; B.pose.eyes = 'closed';
    const top = () => G.y - G.shape.bh * s;
    fx.burst(G.x, top() + 4 * s, s, SPARK, 14, 12, 0, 500);
    await hold(1500, t => {
      if (chance(0.08)) fx.star(G.x + (chance(0.5) ? -1 : 1) * (7 + 4 * t) * s, lerp(top(), B.y, Math.random()), 380);
    });
    // Down it hops, beside Bit, and is its A again.
    for (let k = TALL - 1; k >= 0; k--) { sizeTo(G, W, H + k); await hold(30); }
    G.pose.eyes = 'center';
    const q = base.geom();
    if (!q) { await fallDown(gG); return; }                   // (their window is gone)
    const lo = q.x1 + 8 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 8 * s;
    const land = clamp(B.x - side * (W + 3) * s, lo, hi), spot = { ledge: base, dx: land - q.x1, rest: 'stand' };
    await hopTo(() => ({ x: base.geom()?.x1 + spot.dx, y: base.geom()?.y ?? G.y }), gG);
    turn(G, 0);
    await flipTo(gG, 'A');
    arrive(G, spot);
    fx.heart((G.x + B.x) / 2, Math.min(G.y, B.y) - 18 * s, s);
    B.pose.eyes = 'center';
    await Promise.allSettled([happyHop(gG, 1), happyHop(gB, 1)]);
  } finally {
    props.delete(dot);
    sizeTo(G, W, H);
    setLetter(G, 'A');
    G.pose.eyes = 'center'; B.pose.eyes = 'center';
  }
}

export default {
  label: 'Loses its dot, and Bit stands in',
  // Who it does this with (Show me brings Bit on screen when it isn't: runtime/showme.js).
  partners: ['bit'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    turn(me, 0);
    // With Bit only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever Bit is free.
    const due = !me.idle || clockNow() - (me.dotAt ?? -Infinity) > AGAIN * gatherings().wait;
    const bit = due ? await friendNow(g, 'bit') : null;
    if (bit && hooks.playWith?.(me, [bit], ([gG, gB]) => dotBit(gG, gB))) { me.dotAt = clockNow(); return; }   // together from here
    await fetchDot(g);
  },
};
