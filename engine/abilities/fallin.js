// Somebody comes after him. He is late, a hole opens, and he is gone. A friend looks into it, a little further, and a little further. And falls:
// so slowly that there is time to take a jar off a shelf, see that it is empty, and put it back on another one. He comes by, reading his
// watch, and is quicker. The friend lands on a heap of dry leaves and wants to go again.
//
// With nobody about he falls down there himself, and comes out where he was before.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has. followed() is the scene with both run tokens,
// his own first.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, lerp, chance, easeInOut, easeOut, isCurrent, still } from '../core.js';
import { cast, setShape, spotPoint, pulse } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { footing, placeOn } from './footing.js';
import { askew } from './skywaves.js';
import { drifts } from './downwell.js';
import { holeProp, holeTo, dropsIn, wellProp, wellTo, sizeIn, roomFor, leavesUp, pastShelf, shelfOf, gasps, composed } from './lateparts.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far away it may be (his pixels)
const DEEP = 120, LONG = 6000;   // how far one falls past the walls (his pixels), and in how long (ms)
const FROM = 4, BACK = 6;        // off which shelf the jar comes, and onto which it goes
const halfOf = o => o.shapes.normal.bw / 2 * o.s;

// `who` falls down the well, takes the jar and puts it back. also(t): what else goes on in there, t from 0 to 1.
async function falls(g, well, who, also = () => {}) {
  const high = well.high, mid = high * 0.46, s = sizeIn(g.me, who), half = Math.min(8, who.shape.bw / 2 * s / g.me.s), f = { who, c: -1, r: -20, s, rot: 0, pose: { eyes: 'wide', armL: 'up', armR: 'up', legs: 'spread', variant: null } };
  const t1 = pastShelf(FROM, mid) / DEEP, t2 = pastShelf(BACK, mid) / DEEP, hand = () => ({ c: f.c - Math.min(5, half - 1), r: f.r + 2 });
  well.bare.push(FROM, BACK); well.jar = { n: FROM }; well.falling.push(f);
  await animate(LONG, g, t => {
    well.run = DEEP * t;
    f.r = drifts(t) * high - (t > 0.86 ? 8 * (t - 0.86) / 0.14 : 0);
    // Over and over at first, and then one gets used to it.
    f.rot = t < 0.2 ? 2 * Math.PI * easeOut(t / 0.2) : 0.13 * Math.sin((t - 0.2) * 14);
    f.c = -1 + 1.5 * Math.sin(t * 7);
    if (t < t1) f.pose.eyes = t < 0.2 ? 'wide' : t < t1 - 0.05 ? 'right' : 'left';
    else if (t < t2) {
      // The jar comes along, and there is nothing in it, not even the other way up.
      const k = (t - t1) / (t2 - t1), a = { c: -6, r: mid }, h = hand(), b = clamp(k * 5, 0, 1);
      well.jar = { c: lerp(a.c, h.c, b), r: lerp(a.r, h.r, b) - (k > 0.35 && k < 0.6 ? 2 : 0) };
      Object.assign(f.pose, { eyes: k < 0.7 ? 'left' : 'down', armL: 'hold', armR: 'side', legs: 'stand' });
      if (k > 0.85) well.jar = { c: lerp(h.c, -6, (k - 0.85) / 0.15), r: lerp(h.r, shelfOf(well, BACK).r, (k - 0.85) / 0.15) };
    } else { well.jar = { n: BACK }; Object.assign(f.pose, { eyes: t < 0.86 ? 'center' : 'down', armL: 'side' }); }
    also(t);
    well.heap = clamp((t - 0.82) / 0.13, 0, 1);
  });
  well.falling = well.falling.filter(o => o !== f);
}

export async function followed([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, { s } = me, out = [], put = o => { out.push(o); return o; };
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  let hidden = false, foot = null;
  try {
    const base = baseOf(me.anchor), home = placeOn(base, me.x, me.y), side = Math.sign(F.x - me.x) || 1, toMe = side > 0 ? 'left' : 'right';
    setShape(me, 'normal', 'front');
    Object.assign(p, { eyes: 'right', armR: 0.7 });
    await wait(300, g);
    F.pose.eyes = toMe;
    await gasps(g, 240);
    p.armR = 'side';
    await say(g, 'I am late!', 800);
    p.variant = null;
    const hole = put(holeProp(me, home));
    await holeTo(g, hole, 1, 200);
    await dropsIn(g);
    F.pose.eyes = 'wide'; pulse(F, 'stretch');
    await wait(420, gF);
    // It has to see that.
    const seat = beside(me, side, F), at = seat && spotPoint(F, seat), high = at && roomFor(me, at, base);
    if (!high || Math.sign(at.x - me.x) !== side) {                // (no room: he comes up again)
      await say(gF, '?', 700);
      await animate(260, g, t => { me.sink = 1 - easeOut(t); });
      return;
    }
    await travelTo(seat, gF, 'walk');
    if (!sameSurface(me, F)) return;
    setShape(F, 'normal', 'front'); F.pose.eyes = toMe;
    foot = footing(F);
    const by = Math.max(0, Math.abs(F.x - home().x) - halfOf(F) - 5 * s);
    await animate(280, gF, t => { foot.by(-side * by * easeInOut(t)); F.jump = 2 * F.s * 4 * t * (1 - t); });
    for (const k of [0.18, 0.34, 0.5]) { const a = F.rot; await animate(240, gF, t => askew(F, lerp(a, -side * k, easeInOut(t)))); await wait(k > 0.4 ? 120 : 330, gF); }
    F.pose.eyes = 'wide'; Object.assign(F.pose, { armL: 'up', armR: 'up' });
    const a = F.rot, rest = home().x - F.x;
    await animate(330, gF, t => { askew(F, lerp(a, -side * 1.2, t)); foot.by(-side * by + rest * t); F.jump = 0; F.sink = t * t; });
    F.moving = true; hidden = true;
    Object.assign(F, { alpha: 0, sink: 0, rot: 0, rotAround: 'feet' });
    foot.restore();
    // Down they go. One sees it over there, in the ground, as it were.
    const well = put(wellProp(me, placeOn(base, at.x, at.y), high)), him = { who: me, c: 3, r: -20, rot: 0.1, pose: { eyes: 'right', variant: null, armL: 'side', legs: 'stand' } };
    holeTo(g, hole, 0, 260).catch(() => {});
    await wellTo(g, well, 1, 320);
    me.alpha = 0; me.sink = 0;
    let up = false;
    await falls(g, well, F, t => {
      // He is quicker, as he is late, and is up there again before it has got to the bottom.
      const k = clamp((t - 0.66) / 0.2, 0, 1);
      if (k > 0 && k < 1) { if (!well.falling.includes(him)) well.falling.push(him); him.r = lerp(-12, high + 12, k); him.rot = 0.12 * Math.sin(k * 7); }
      else if (k >= 1 && !up) { up = true; well.falling = well.falling.filter(f => f !== him); Object.assign(me, { alpha: 1, sink: 0 }); Object.assign(p, { armL: 'side', legs: 'stand', variant: null, eyes: side > 0 ? 'right' : 'left' }); fx.puff(me.x, me.y, s); }
    });
    Object.assign(me, { alpha: 1, sink: 0 });
    Object.assign(F, { alpha: 1, moving: false }); hidden = false;
    Object.assign(F.pose, { armL: 'side', armR: 'side', eyes: 'closed' });
    pulse(F, 'squash');
    leavesUp(me, F.x, F.y, 18);
    wellTo(g, well, 0, 240).then(() => props.delete(well), () => {});
    await wait(520, gF);
    F.pose.eyes = 'wide'; await wait(320, gF);
    F.pose.eyes = 'center';
    const again = say(gF, 'Again!', 1100);
    again.catch(() => {});
    await happyHop(gF, 2);
    await again;
    still(g);
    p.eyes = 'down'; p.armR = 0.7; await wait(320, g);
    p.armR = 'side'; p.eyes = side > 0 ? 'right' : 'left';
    await say(g, 'No time!', 900);
  } finally {
    foot?.restore();
    for (const o of out) props.delete(o);
    for (const o of [me, F]) Object.assign(o, { alpha: 1, sink: 0 });
    if (isCurrent(g)) composed(me);
    if (isCurrent(gF)) {
      if (hidden) F.moving = false;
      Object.assign(F, { rot: 0, rotAround: 'feet', jump: 0 });
      Object.assign(F.pose, { eyes: 'center', armL: 'side', armR: 'side' });
      setShape(F, 'normal', 'front');
    }
  }
}

async function alone(g) {
  const me = g.me, p = me.pose, out = [], put = o => { out.push(o); return o; };
  try {
    const base = baseOf(me.anchor), home = placeOn(base, me.x, me.y), high = roomFor(me, me, base);
    setShape(me, 'normal', 'front');
    Object.assign(p, { eyes: 'right', armR: 0.7 }); await wait(420, g);
    p.armR = 'side';
    const hole = put(holeProp(me, home));
    await holeTo(g, hole, 1, 200);
    await dropsIn(g);
    Object.assign(me, { alpha: 0, sink: 0 });
    Object.assign(p, { armL: 'side', variant: null, legs: 'stand' });
    await holeTo(g, hole, 0, 220);
    if (high) {
      const well = put(wellProp(me, home, high));
      await wellTo(g, well, 1, 320);
      await falls(g, well, me);
      wellTo(g, well, 0, 240).then(() => props.delete(well), () => {});
      leavesUp(me, me.x, me.y, 18);
    } else await wait(900, g);
    me.alpha = 1; pulse(me, 'squash');
    p.eyes = 'closed'; await wait(480, g);
    p.eyes = 'left'; await wait(420, g); p.eyes = 'right'; await wait(420, g); p.eyes = 'center';
    await say(g, 'I was here before.', 1300);
  } finally {
    for (const o of out) props.delete(o);
    Object.assign(me, { alpha: 1, sink: 0 });
    if (isCurrent(g)) composed(me);
  }
}

export default {
  label: 'Down the hole',
  size: 'medium',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Friends only now and then (as the screen's pace for getting together says); asked to (a Show me), whenever there are any.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s).sort((a, b) => off(a) - off(b))[0];
      if (friend && hooks.playWith?.(me, [friend], followed)) { me.metAt = clockNow(); return; }      // together from here
    }
    await alone(g);
  },
};
