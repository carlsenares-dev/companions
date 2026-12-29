// A push (Almost): a friend sees it standing there at 99 %, comes over, plants itself behind it and pushes.
// Once: 99 %. Twice, harder: 99 %. A third time, with a run-up, and the number moves! 98 %. Both of them
// look at it. The friend takes a step back, looks at the sky, and has never been here.
//
// With nobody about it tries by itself, the way one gets the last of the ketchup out: it jumps and lands
// as hard as it can, three times. 98 %.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has
// (walking, its eyes). helped() is the scene with both run tokens (its own first).

import { clockNow } from '../clock.js';
import { wait, animate, chance, isCurrent, clamp } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { filled, tagProp } from './percent.js';
import { props } from '../stage.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 130;                // how far a friend comes for it (its pixels)
const DUST = ['#EDE7DF', '#D8CFC2'];

// Where the friend stands to push: at its tail end, as close as they fit, with room for a run-up behind; and
// which way that pushes. Null if there's no room on either side.
function behind(me, F) {
  const base = baseOf(me.anchor), q = base.geom(), s = me.s;
  if (!q || q.at) return null;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s, off = (me.shapes.side.bw + (F.shapes.side ?? F.shapes.normal).bw) / 2 * s + s;
  for (const side of F.x < me.x ? [-1, 1] : [1, -1]) {
    const x = me.x + side * off;
    if (x - 7 * s >= lo && x + 7 * s <= hi) return { x, dir: -side, spot: { ledge: base, dx: x - q.x1, rest: 'stand' } };
  }
  return null;
}

// The number comes loose: 98 %.
async function oops(g, q) {
  const tag = tagProp(g.me, '-1%', { from: 2 });
  q.pct = 98;
  try {
    await animate(160, g, t => { tag.k = t; });
    await wait(1100, g);
    await animate(200, g, t => { tag.k = 1 - t; });
  } finally { props.delete(tag); }
}
// And after a while it's back at 99 %, by itself.
async function back(g, q) {
  const p = g.me.pose;
  p.variant = 'flat'; p.eyes = 'center';
  await wait(700, g);
  q.pct = 99;
  pulse(g.me, 'stretch');
  p.variant = null;
  await wait(500, g);
}

export async function helped([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose, q = { pct: 99, glint: 0 };
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const at = behind(me, F);
  if (!at) return;
  const { dir } = at, s = me.s;
  const endDrawing = filled(g, () => q);
  try {
    setShape(me, 'side', 'side', dir);
    p.eyes = 'up';
    await travelTo(at.spot, gF);
    if (!sameSurface(me, F)) return;
    setShape(F, 'side', 'side', dir);
    f.eyes = 'center';
    await say(gF, 'Stuck?', 900);
    p.eyes = 'closed';
    await wait(300, gF);
    const x0 = me.x, f0 = F.x;
    me.moving = F.moving = true;
    // Three pushes, each from a little further back.
    for (const [k, run] of [1.5, 3, 6.5].entries()) {
      f.legs = 'walk';
      await animate(200 + k * 130, gF, t => { F.x = f0 - dir * run * s * t; f.stride = -t * run; });
      await wait(120 + k * 90, gF);
      f.eyes = 'closed';
      await animate(150 + k * 25, gF, t => { F.x = f0 - dir * run * s * (1 - t * t); f.stride = t * run * 2; });
      F.x = f0; f.legs = 'walkB';
      pulse(F, 'sideSquash'); pulse(me, 'sideSquash');
      fx.burst(me.x - dir * me.shape.bw / 2 * s, me.y - 4 * s, s, ['#FFFFFF', ...DUST], 4 + 4 * k, 6 + 3 * k, 10, 320);
      p.eyes = k ? 'wide' : 'closed';
      const slide = (0.5 + k) * s;
      await animate(240, gF, t => { me.x = x0 + dir * slide * Math.sin(t * Math.PI); });
      me.x = x0;
      f.legs = 'stand'; f.eyes = 'center'; f.stride = 0;
      if (k < 2) await wait(380, gF);
    }
    p.variant = 'oh'; p.eyes = 'wide'; f.eyes = 'wide';
    await oops(g, q);
    // It looks round. The friend has never been here.
    p.variant = 'flat'; p.eyes = 'left';
    setShape(me, 'side', 'side', -dir);
    await wait(700, g);
    f.eyes = 'up';
    f.legs = 'walk';
    const away = 4 * s;
    await animate(650, gF, t => { F.x = f0 - dir * away * t; f.stride = -t * 3; });
    f.legs = 'stand';
    const geo = F.anchor && baseOf(F.anchor).geom();
    if (geo && F.anchor) F.anchor = { ...F.anchor, dx: clamp(F.x - geo.x1, 0, geo.x2 - geo.x1) };
    me.moving = F.moving = false;
    await wait(1000, gF);
    f.eyes = 'left'; await wait(350, gF);
    f.eyes = 'up'; await wait(500, gF);
    await back(g, q);
  } finally {
    endDrawing();
    if (isCurrent(g)) { me.moving = false; Object.assign(p, { variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); }
    if (isCurrent(gF)) { F.moving = false; Object.assign(f, { legs: 'stand', eyes: 'center', stride: 0 }); setShape(F, 'normal', 'front'); }
  }
}

// By itself: three jumps, higher each time, and each landing shakes the number.
async function ketchup(g) {
  const me = g.me, p = me.pose, s = me.s, q = { pct: 99, glint: 0 };
  setShape(me, 'normal', 'front');
  const endDrawing = filled(g, () => q);
  try {
    p.eyes = 'up';
    await wait(500, g);
    for (const [k, high] of [4, 7, 12].entries()) {
      pulse(me, 'squash'); p.eyes = 'closed'; p.variant = 'flat';
      await wait(200 + 60 * k, g);
      await animate(300 + 70 * k, g, t => { me.jump = 4 * high * s * t * (1 - t); });
      me.jump = 0;
      pulse(me, 'squash');
      fx.burst(me.x, me.y - s, s, DUST, 6 + 5 * k, 8 + 3 * k, 14, 380);
      await animate(260, g, t => { me.bob = Math.round(Math.sin(t * 25) * (1 - t) * (0.6 + 0.5 * k)) * s; });
      me.bob = 0; p.eyes = 'up';
      await wait(k < 2 ? 400 : 60, g);
    }
    p.variant = 'oh'; p.eyes = 'wide';
    await oops(g, q);
    await back(g, q);
  } finally {
    endDrawing();
    if (isCurrent(g)) { me.jump = me.bob = 0; Object.assign(p, { variant: null, eyes: 'center' }); }
  }
}

export default {
  label: 'Gets pushed',
  size: ['medium', 'big'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.pushedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && behind(me, o))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], helped)) { me.pushedAt = clockNow(); return; }      // together from here
    await ketchup(g);
  },
};
