// The last percent (Almost): it shuts its eyes, gathers all it has and pushes. It shakes, the light in its
// bar runs faster and faster, and... 99 %. A little puff of steam, and it lets go. That's how it goes, time
// after time after time.
//
// Except once in a very long while. Then the last column fills: 100 %! Everyone around who's free jumps for
// joy, there's confetti, and it's the happiest bar there ever was. "Part 1 of 38 is done!", it says, hears
// what it just said, its smile freezes, and it's empty again. (Shown on request, it
// always gets there.)
//
// The others need the host's hooks.playWith (runtime/index.js), and only a hop. atLast() is the hundred,
// with every run token (its own first).

import { clockNow } from '../clock.js';
import { may, wait, animate, lerp, chance, isCurrent, clamp, easeInOut } from '../core.js';
import { cast, setShape } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { confetti } from './confetti.js';
import { filled, strain, COLS } from './percent.js';

const HOUR = 3600000, AGAIN = 1.5 * HOUR;             // at most this often, and then only now and then
const NEAR = 150, MOST = 4;                           // who cheers: how far off (its pixels), and how many
const GOLD = ['#FFF3B0', '#FFD84A', '#FFFFFF'];
const STEAM = ['#FFFFFF', '#E3E8F5'];
const ROUND = COLS + 6;                               // a glint runs over its columns and is away for a moment

// All it has, over ms: shaking harder and harder, the glint in its fill quicker and quicker.
export async function push(g, q, ms) {
  const me = g.me, p = me.pose, x = me.x;
  p.eyes = 'closed'; p.variant = 'flat'; p.legs = 'spread';
  let run = 0, last = clockNow();
  me.moving = true;
  await animate(ms, g, t => {
    const now = clockNow();
    run += (now - last) * lerp(0.013, 0.06, t); last = now;
    q.glint = Math.floor(run) % ROUND;
    strain(me, t);
    me.x = x + (t > 0.25 && Math.floor(now / 45) % 2 ? 1 : -1) * Math.round(t * 0.5 * me.s) * (t > 0.25 ? 1 : 0);
  });
  me.x = x; me.moving = false; q.glint = 0;
}
export function letGo(me) {
  me.moving = false;
  Object.assign(me.pose, { eyes: 'center', variant: null, legs: 'stand' });
}

async function notYet(g) {
  const me = g.me, p = me.pose, q = { pct: 99, glint: 0 }, x = me.x;
  const endDrawing = filled(g, () => q);
  try {
    await wait(300, g);
    await push(g, q, 2300);
    // Nothing.
    strain(me, 0); setShape(me, 'normal', 'front');
    p.legs = 'stand'; p.eyes = 'wide'; p.variant = 'oh';
    for (const side of [-1, 1]) fx.burst(me.x + side * 6 * me.s, me.y - 9 * me.s, me.s, STEAM, 5, 5, -8, 520);
    await wait(700, g);
    p.eyes = 'left'; p.variant = 'flat';
    await wait(900, g);
    p.eyes = 'closed';
    await wait(420, g);
  } finally { endDrawing(); if (isCurrent(g)) { me.x = x; letGo(me); } }
}

export async function atLast([g, ...others]) {
  const me = g.me, p = me.pose, q = { pct: 99, glint: 0 };
  const here = () => others.filter(o => isCurrent(o) && o.me.anchor);
  standHere(me);
  for (const o of others) standHere(o.me);
  if (!me.anchor) return;
  const x = me.x, s = me.s;
  const endDrawing = filled(g, () => q);
  try {
    for (const o of here()) o.me.pose.eyes = o.me.x < me.x ? 'right' : 'left';
    await wait(400, g);
    await push(g, q, 2600);
    // One moment in which nothing happens at all.
    p.eyes = 'wide';
    await wait(650, g);
    // The last column. It's full.
    q.pct = 100;
    setShape(me, 'stretch', 'front');
    p.legs = 'stand'; p.variant = 'grin';
    fx.burst(me.x, me.y - 5 * s, s, GOLD, 26, 20, 0, 620);
    for (const [c, r] of [[-9, 12], [9, 13], [0, 18]]) fx.star(me.x + c * s, me.y - r * s, 700);
    confetti(me.x, me.y - 13 * s, s, 34);
    for (const o of here()) o.me.pose.eyes = 'wide';
    // Everyone jumps for joy, and it does, too.
    const joy = here().map(async (o, i) => { await wait(120 + i * 110, o); await happyHop(o, 3); if (o.me.bbox) fx.heart(o.me.x, o.me.bbox.t - 2 * s, s); });
    await Promise.all([happyHop(g, 3), Promise.allSettled(joy)]);
    if (!isCurrent(g)) return;
    confetti(me.x, me.y - 13 * s, s, 22);
    p.eyes = 'closed';
    await animate(1300, g, t => { me.bob = -Math.abs(Math.sin(t * Math.PI * 2)) * s; q.glint = Math.floor(t * 2 * ROUND) % ROUND; });
    me.bob = 0; q.glint = 0;
    p.eyes = 'center';
    await say(g, 'Part 1 of 38 is done!', 1700);
    // It hears what it just said.
    p.eyes = 'wide';
    await wait(750, g);
    p.variant = 'flat';
    for (const o of here()) o.me.pose.eyes = o.me.x < me.x ? 'right' : 'left';
    await wait(500, g);
    await animate(700, g, t => { q.pct = 99 * (1 - easeInOut(t)); });
    p.eyes = 'down';
    await wait(900, g);
    // Well then. Off it goes again.
    p.variant = null; p.eyes = 'center';
    await animate(1900, g, t => { q.pct = 99 * clamp(1 - (1 - t) ** 2.2, 0, 1); });
    await wait(500, g);
  } finally {
    endDrawing();
    if (isCurrent(g)) { me.x = x; me.bob = 0; letGo(me); setShape(me, 'normal', 'front'); }
    for (const o of others) if (isCurrent(o)) o.me.pose.eyes = 'center';
  }
}

export default {
  label: 'Last percent',
  size: 'medium',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    me.hundredAt ??= clockNow();                       // (not in its first hour and a half either)
    const due = !me.idle || (clockNow() - me.hundredAt > AGAIN && chance(0.2));
    if (!due || !may(g, 'big')) { setShape(me, 'normal', 'front'); await notYet(g); return; }
    me.hundredAt = clockNow();
    const friends = me.idle && gatherings().wait === Infinity ? [] : cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, MOST);
    if (friends.length && hooks.playWith?.(me, friends, atLast)) return;      // together from here
    await atLast([g]);
  },
};
