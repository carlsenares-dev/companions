// The paper slip on his forehead is all that keeps the Jiangshi calm. A breeze lifts it, up over the
// brim of his hat it goes, and off: he gets the zoomies, hopping this way and that as fast as he can,
// until it comes fluttering down and lands on his forehead again. He stops dead in the middle of a
// hop, drops, falls over like a plank, and pops up again as if nothing had been.
//
// With Memo about (a sticky note is a paper slip too), Memo jumps onto his hat, "Stop right there!",
// and that works just as well. calm() is that round, with both run tokens, for the gallery.
//
// Not a word is written on the slip, only two red strokes. It needs the looks "lift1", "lift2",
// "lift3" (the slip lifting) and "bare" (without it); slipProp() is the slip on its own, for
// sealslap.js too.

import { clockNow } from '../clock.js';
import { may, env, wait, tick, animate, lerp, clamp, rand, easeInOut } from '../core.js';
import { cast, setShape, pointOf } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { baseOf, travelTo } from '../travel.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { holding } from './footing.js';
import { jump, turnTo } from './jump.js';
import { stiffJump, quiver, tok, dip } from './stiffhop.js';

const AGAIN = 2.5 * 60000;           // with Memo at most once in this long (ms), at normal activity
const SLIP = ['YYY', 'YqY', 'YYY', 'Yqy'].flatMap((row, r) => [...row].map((ch, c) => [c - 1, r, '@' + ch]));
const BROW = [5, 4];                 // where its top is stuck on: the cell under the hat

// The slip on its own, in front of everyone: its top middle at (x, y), turned by rot.
export function slipProp(me, { pinned = false } = {}) {
  const slip = { kind: 'paperslip', owner: me, lift: 0, x: 0, y: 0, rot: 0, alpha: 1, drawFront(now) {
    const ctx = env.ctx, s = me.s;
    if (pinned) {
      const at = pointOf(me, BROW), x = me.x + Math.round((at.x - me.x) / s) * s;
      const y = me.y + Math.floor((at.y - me.y) / s) * s, bottom = 3 - slip.lift;
      const art = SLIP.filter(([, r]) => r <= bottom).map(([c, r, tag]) =>
        [c, r, r === bottom ? blendHex(me.look.color(tag, c, r, now), '#79513A', 0.55) : tag]);
      blit(art, x, y, s, now, me.look);
      return;
    }
    ctx.save();
    ctx.globalAlpha *= slip.alpha;
    ctx.translate(Math.round(slip.x), Math.round(slip.y)); ctx.rotate(slip.rot);
    ctx.translate(-s / 2, 0);
    blit(SLIP, 0, 0, s, now, me.look);
    ctx.restore();
  } };
  props.add(slip);
  return slip;
}

// Off it comes in a breeze.
async function blowOff(g) {
  const me = g.me, p = me.pose;
  turnTo(me, 0);
  for (const [look, ms] of [['lift1', 130], [null, 160], ['lift1', 110], ['lift2', 130], ['lift1', 100], ['lift2', 110], ['lift3', 220]]) {
    p.variant = look;
    if (look === 'lift2') p.eyes = 'up';
    await wait(ms, g);
  }
  p.variant = 'bare';
  const slip = slipProp(me), at = pointOf(me, [BROW[0], 0]);
  Object.assign(slip, { x: at.x, y: at.y - 4 * me.s });
  return slip;
}

// The slip floats about above him while `going()`: up a little, then slowly down, swinging.
async function float(g, slip, going) {
  const s = g.me.s, x0 = slip.x, y0 = slip.y, t0 = clockNow();
  while (going()) {
    await tick(g);
    const t = (clockNow() - t0) / 1000, up = Math.min(1, t / 0.6);
    slip.x = x0 + Math.sin(t * 2.6) * 7 * s;
    slip.y = y0 - 7 * s * Math.sin(up * Math.PI / 2) + Math.max(0, t - 0.6) * 1.6 * s;
    slip.rot = Math.cos(t * 2.6) * 0.5;
  }
}

// The zoomies: quick hops this way and that, arms flapping, for `n` hops. Ends facing you.
async function zoom(g, n) {
  const me = g.me, s = me.s, p = me.pose, base = baseOf(me.anchor), home = me.x;
  p.eyes = 'wide';
  for (let k = 0; k < n; k++) {
    const q = base.geom();
    if (!q) return false;
    const side = k % 2 ? -1 : 1, lo = q.x1 + 8 * s, hi = Math.max(lo, q.x2 - 8 * s);
    const x = k === n - 1 ? clamp(home, lo, hi) : clamp(home + side * rand(8, 12) * s, lo, hi);
    turnTo(me, Math.sign(x - me.x) || side);
    await stiffJump(g, { x, y: q.y }, { over: 4 + (k % 3) * 2, ms: 250, look: t => dip(me, 0.7 * Math.sin(t * Math.PI * 4)) });
    dip(me, 0);
  }
  turnTo(me, 0);
  return true;
}

// Over he goes sideways, like a plank, lies there blinking, and pops up again.
async function topple(g, dir) {
  const me = g.me, half = (me.shapes.normal.bw / 2) * me.s, QUARTER = Math.PI / 2;
  const lean = a => { me.rot = dir * a; me.jump = half * Math.sin(Math.abs(a)); };   // (he turns on the edge of his feet)
  me.rotAround = 'feet';
  try {
    await animate(520, g, t => lean(QUARTER * t * t * t));
    fx.burst(me.x + dir * 8 * me.s, me.y - me.s, me.s, ['#E9E2D8', '#D8CFC2'], 8, 6, 0, 320);
    await animate(170, g, t => lean(QUARTER - 0.16 * Math.sin(Math.PI * t)));
    me.pose.eyes = 'center';
    await wait(420, g);
    for (let k = 0; k < 2; k++) { me.pose.eyes = 'closed'; await wait(110, g); me.pose.eyes = 'center'; await wait(190, g); }
    await animate(260, g, t => lean(QUARTER * (1 - t * t)));
  } finally { me.rot = 0; me.jump = 0; }
  tok(me, 4);
  await quiver(g, 0.1, 620);
}

// Stopped dead at the top of a hop, for a moment; then straight down.
async function stopShort(g, onStop) {
  const me = g.me, s = me.s;
  await animate(150, g, t => { me.jump = 6 * s * Math.sin(t * Math.PI / 2); });
  onStop();
  await wait(560, g);
  await animate(130, g, t => { me.jump = 6 * s * (1 - t * t); });
  me.jump = 0;
  tok(me, 4);
}

// Its anchor where he is now.
function stay(me, base) {
  const q = base?.geom();
  if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
}

// Alone: the slip comes back by itself.
export async function loseSlip(g) {
  const me = g.me, p = me.pose, base = baseOf(me.anchor);
  let slip = null, floating = true;
  me.moving = true;
  try {
    slip = await blowOff(g);
    const drift = float(g, slip, () => floating);
    drift.catch(() => {});
    const words = say(g, 'Wheee!', 1100);
    words.catch(() => {});
    if (!(await zoom(g, 7))) return;
    await words;
    floating = false;
    await drift;
    // Down it comes, just as he goes up.
    const x0 = slip.x, y0 = slip.y, r0 = slip.rot, brow = pointOf(me, BROW);
    p.eyes = 'up';
    await animate(520, g, t => {
      slip.x = lerp(x0, brow.x, t) + Math.sin(t * Math.PI * 2) * 3 * me.s * (1 - t);
      slip.y = lerp(y0, brow.y - 9 * me.s, t);
      slip.rot = r0 * (1 - t);
    });
    const track = animate(150, g, t => { slip.y = lerp(brow.y - 9 * me.s, brow.y - 6 * me.s, t); });
    track.catch(() => {});
    await stopShort(g, () => { props.delete(slip); p.variant = null; p.eyes = 'wide'; });
    await track;
    await wait(120, g);
    await topple(g, Math.random() < 0.5 ? 1 : -1);
    p.eyes = 'center';
  } finally {
    floating = false;
    if (slip) props.delete(slip);
    Object.assign(me, { moving: false, jump: 0, rot: 0 });
    dip(me, 0);
    p.variant = null; p.eyes = 'center';
    stay(me, base);
  }
  setShape(me, 'normal', 'front');
  await wait(300, g);
}

// With Memo, who has seen it all before.
export async function calm([gJ, gM]) {
  const J = gJ.me, M = gM.me, p = J.pose, s = J.s;
  standHere(J); standHere(M);
  if (!J.anchor || !M.anchor) return;
  const base = baseOf(J.anchor), side = Math.sign(M.x - J.x) || 1;
  const near = beside(J, side);
  if (near) { near.dx += side * 8 * s; const q = near.ledge.geom(); if (q.x1 + near.dx > q.x2 - 9 * s || near.dx < 9 * s) near.dx -= side * 8 * s; await travelTo(near, gM); }
  if (!sameSurface(J, M)) return;
  M.pose.eyes = side > 0 ? 'left' : 'right';
  let slip = null, floating = true;
  J.moving = true;
  try {
    slip = await blowOff(gJ);
    const drift = float(gJ, slip, () => floating);
    drift.catch(() => {});
    M.pose.eyes = 'wide';
    const words = say(gJ, 'Wheee!', 1100);
    words.catch(() => {});
    if (!(await zoom(gJ, 6)) || !M.anchor) return;
    await words;
    // Memo has a look at it, and jumps.
    M.moving = true;
    holding(M, J);
    const top = { x: J.x, y: J.y - (J.shapes.normal.bh + J.shapes.normal.leg - 1) * s };
    await jump(gM, top, { over: 6, fist: false });
    p.eyes = 'up';
    tok(J, 3);
    await say(gM, 'Stop right there!', 1200);
    await wait(250, gJ);
    p.eyes = 'center';
    await quiver(gJ, 0.03, 300);
    // The slip finds its way home, and Memo hops down.
    floating = false;
    await drift;
    const x0 = slip.x, y0 = slip.y, r0 = slip.rot, brow = pointOf(J, BROW);
    await animate(700, gJ, t => {
      slip.x = lerp(x0, brow.x, t) + Math.sin(t * Math.PI * 2) * 5 * s * (1 - t);
      slip.y = lerp(y0, brow.y, t * t);
      slip.rot = r0 * (1 - t);
    });
    props.delete(slip); slip = null;
    p.variant = null;
    const q = base.geom();
    if (!q) return;
    await jump(gM, { x: clamp(J.x + side * 15 * s, q.x1 + 9 * s, q.x2 - 9 * s), y: q.y }, { over: 5, fist: false });
    M.moving = false; stay(M, base);
    fx.heart((J.x + M.x) / 2, J.y - 19 * s, s);
    await wait(500, gJ);
  } finally {
    floating = false;
    if (slip) props.delete(slip);
    Object.assign(J, { moving: false, jump: 0, rot: 0 });
    Object.assign(M, { moving: false, jump: 0 });
    dip(J, 0);
    p.variant = null; p.eyes = 'center'; M.pose.eyes = 'center';
    stay(J, base);
  }
  setShape(J, 'normal', 'front');
  await wait(200, gJ);
}

// He blows his pinned slip up twice, then looks at it and lets it be.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const slip = slipProp(me, { pinned: true });
  try {
    p.variant = 'bare';
    p.eyes = 'up';
    await wait(950, g);
    for (let k = 0; k < 2; k++) {
      await animate(1500, g, t => { slip.lift = Math.round(2 * easeInOut(t)); });
      await wait(650, g);
      await animate(1400, g, t => { slip.lift = Math.round(2 * (1 - easeInOut(t))); });
      await wait(650, g);
    }
    p.eyes = 'down';
    await wait(1150, g);
  } finally {
    props.delete(slip);
    Object.assign(p, { variant: null, eyes: 'center' });
  }
}

export default {
  label: 'Loses paper',
  size: ['small', 'medium'],
  partners: ['sticky-note'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.calmedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const memo = due && cast.find(o => o.design.id === 'sticky-note' && free(me, o));
    if (memo && hooks.playWith?.(me, [memo], calm)) { me.calmedAt = clockNow(); return; }   // together from here
    await loseSlip(g);
  },
};
