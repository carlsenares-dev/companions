// Forgetting the attachment (Maili). "See attached!" Its flap flies open, and all there is in it is a moth, which leaves.
// Oh. But there's somebody standing right there. So it clips them on, with a big paperclip. Attached! It sets off with
// them, and they're far too much for one envelope: it pulls, it leans, it pulls again, and the clip pings off and lets it
// roll. The clip comes down on its head.
//
// With nobody there it clips on the moth. The moth would like to leave all the same, and is stronger than it looks.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a turn
// of its whole drawing). attached() is the meeting with both run tokens (Maili's first).

import { clockNow } from '../clock.js';
import { wait, animate, chance, easeInOut, easeOut, isCurrent, lerp } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { tip } from './straighten.js';
import { footing } from './footing.js';

const AGAIN = 4 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far it goes for one (its pixels)
const CLIP = sprite(`
.wsss.
w....s
w.ww.s
w.s.ws
w.s.ws
w.s.ws
w.s.ws
w..s.s
.s...s
..sss.
`, { s: '#8A97A6', w: '#C3CCD6' }, -3, -5);
const wings = { m: '#B9A078', M: '#94794F', b: '#5E4C38' };
const MOTH = [sprite(`
m.....m
mm...mm
mMm.mMm
.mMbMm.
...b...
`, wings, -3, -3), sprite(`
...b...
.mmbmm.
mMmbmMm
mm...mm
`, wings, -3, -2)];
const topOf = o => (o.bbox ? o.bbox.t : o.y - o.jump - (o.shape.bh + o.shape.leg) * o.s);

function mothProp(me) {
  const moth = { kind: 'moth', owner: me, x: 0, y: 0, alpha: 1, beat: 90, drawFront(now) {
    blit(MOTH[Math.floor(now / moth.beat) % 2], moth.x, moth.y, Math.max(1, Math.round(me.s * 0.9)), now, null);
  } };
  return moth;
}
function clipProp(me) {
  const clip = { kind: 'bigclip', owner: me, x: 0, y: 0, alpha: 1, drawFront(now) { blit(CLIP, clip.x, clip.y, Math.max(1, Math.round(me.s * 0.8)), now, null); } };
  return clip;
}

// It opens its flap: nothing in there but the moth, which comes out and looks round.
async function opened(g, moth, watch = () => {}) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  p.eyes = 'closed';
  await wait(160, g);
  p.variant = 'empty'; p.eyes = 'center';
  pulse(me, 'stretch');
  Object.assign(p, { armL: 'up', armR: 'up' });
  await say(g, 'See attached!', 950);
  props.add(moth);
  watch();
  await animate(900, g, t => {
    moth.x = me.x + Math.sin(t * 7) * 3.5 * s; moth.y = me.y - 8 * s - easeOut(t) * 12 * s + Math.sin(t * 19) * 0.8 * s;
    if (t > 0.35) p.eyes = 'up';
  });
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'wide', variant: null });
}
// The moth off and away, up to the side `dir`.
const leaves = (g, moth, dir) => {
  const { me } = g, s = me.s, x = moth.x - me.x, y = moth.y - me.y;
  return animate(1100, g, t => { moth.x = me.x + x + dir * t * 22 * s; moth.y = me.y + y - (t * 16 + Math.sin(t * 15) * 1.6) * s; moth.alpha = t < 0.6 ? 1 : (1 - t) / 0.4; });
};
// The clip out of nowhere over its hand, and then to (x, y), snap.
async function clipOn(g, clip, x, y) {
  const me = g.me, s = me.s;
  me.pose.armR = me.pose.armL = 'up';
  const up = topOf(me) - 6 * s - me.y, over = () => Object.assign(clip, { x: me.x, y: me.y + up });
  over();
  props.add(clip);
  fx.star(clip.x + 3 * s, clip.y - 4 * s, 420);
  await animate(420, g, over);
  await animate(260, g, t => { clip.x = lerp(me.x, x(), easeInOut(t)); clip.y = lerp(me.y + up, y(), t * t); });
  fx.burst(clip.x, clip.y, s, ['#C3CCD6', '#FFFFFF'], 7, 7, 0, 240);
  me.pose.armR = me.pose.armL = 'side';
}

export async function attached([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  await travelTo(beside(F, Math.sign(me.x - F.x) || 1, me), g);
  if (!sameSurface(me, F)) return;
  const own = footing(me), theirs = footing(F), dir = Math.sign(F.x - me.x) || 1, toward = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right';
  const close = F.x - dir * (F.shapes.normal.bw * F.s / 2 + (me.shapes.normal.bw / 2 + 1) * s) - me.x;        // (how far it is from its place to the friend's side)
  const moth = mothProp(me), clip = clipProp(me);
  try {
    setShape(F, 'normal', 'front');
    f.eyes = back;
    await opened(g, moth, () => { f.eyes = 'up'; });
    // Both look after the moth, and then at each other.
    await leaves(g, moth, -dir);
    props.delete(moth);
    p.eyes = 'down';
    await wait(380, g);
    p.eyes = toward; f.eyes = back;
    await wait(560, g);
    p.eyes = 'wide';
    fx.star(me.x, topOf(me) - 3 * s, 420);
    await wait(320, g);
    // Up to it, and the clip on both of them.
    F.steady = true;
    p.legs = 'walk';
    let on = 0;
    await animate(Math.max(160, Math.abs(close) / s * 45), g, t => { p.stride += Math.abs(close) * (t - on) / (2.2 * s); on = t; own.by(close * t); });
    Object.assign(p, { legs: 'stand', stride: 0 });
    const high = Math.min((me.shape.bh + me.shape.leg) * s, (F.shape.bh + F.shape.leg) * F.s) * 0.62;
    const joint = () => (me.x + dir * me.shape.bw / 2 * s + F.x - dir * F.shape.bw / 2 * F.s) / 2;
    f.eyes = 'up';
    await clipOn(g, clip, joint, () => me.y - high);
    f.eyes = back; p.eyes = 'closed';
    await say(g, 'Attached!', 800);
    // Off it goes with it. Or not.
    setShape(me, 'side', 'side', -dir);
    p.eyes = 'center';
    await wait(260, g);
    const nudge = () => { clip.x = joint(); clip.y = me.y - high; };
    for (const [k, ms] of [800, 1050].entries()) {
      p.legs = 'walk';
      f.eyes = 'wide';
      await animate(ms, g, t => {
        const pull = Math.min(1, t * 3) * (k + 1), shake = Math.floor(t * ms / 45) % 2 ? 0.5 : 0;
        p.stride += 0.32;
        tip(me, -dir * 0.13 * pull);
        own.by(close - dir * (pull * 1.2 + shake * k) * s);
        theirs.by(-dir * pull * 0.5 * s);
        tip(F, -dir * 0.05 * pull);
        nudge();
        if (Math.random() < 0.2) fx.burst(me.x + dir * 3 * s, me.y, s, ['#EDE7DF', '#D8CFC2'], 1, 5, 0, 240);
      });
      if (!k) {
        p.legs = 'stand'; p.eyes = 'closed';
        await animate(200, g, t => { tip(me, -dir * 0.13 * (1 - t)); tip(F, -dir * 0.05 * (1 - t)); own.by(close - dir * 1.2 * (1 - t) * s); theirs.by(-dir * 0.5 * (1 - t) * s); nudge(); });
        await wait(360, g);
        p.eyes = 'center';
      }
    }
    // Ping! It rolls all the way back to where it stood.
    fx.star(clip.x, clip.y, 420);
    p.legs = 'none'; p.eyes = 'wide';
    const home = own.at, from = me.x - home().x, lean = me.rot, up = me.jump, cx = clip.x - home().x, cy = clip.y - home().y, wasF = F.x - theirs.at().x;
    me.rotAround = 'center';
    await animate(460, g, t => {
      own.by(from * (1 - easeOut(t))); me.rot = lerp(lean, -dir * 2 * Math.PI, easeOut(t)); me.jump = up * (1 - t) + 4 * 3 * s * t * (1 - t);
      theirs.by(wasF * (1 - Math.min(1, t * 2.5))); tip(F, dir * 0.12 * Math.sin(t * Math.PI));
      clip.x = home().x + lerp(cx, cx * 0.5, t); clip.y = home().y + cy - easeOut(t) * 20 * s;
    });
    Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); Object.assign(F, { rot: 0, jump: 0, steady: false });
    p.legs = 'stand';
    setShape(me, 'squash', 'front');
    f.eyes = back;
    // And the clip: tock.
    const cx1 = clip.x - me.x, cy1 = clip.y - me.y;
    p.eyes = 'up';
    await animate(430, g, t => { clip.x = me.x + cx1 * (1 - t); clip.y = lerp(me.y + cy1, topOf(me) - 3 * s, t * t); });
    pulse(me, 'squash');
    p.eyes = 'closed';
    fx.burst(me.x, topOf(me), s, ['#C3CCD6', '#FFFFFF'], 6, 7, 0, 240);
    const cy2 = clip.y - me.y;
    await animate(520, g, t => { clip.x = me.x - dir * 9 * s * t; clip.y = me.y + cy2 - (4 * 5 * t * (1 - t)) * s + 16 * s * t * t; clip.alpha = 1 - Math.max(0, t * 2 - 1); });
    props.delete(clip);
    setShape(me, 'normal', 'front');
    p.eyes = toward;
    await wait(520, g);
    fx.heart((me.x + F.x) / 2, Math.min(topOf(me), topOf(F)) - 2 * s, s);
    p.eyes = f.eyes = 'closed';
    await wait(800, g);
  } finally {
    props.delete(moth); props.delete(clip);
    if (isCurrent(g)) {
      own.by(0);
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      Object.assign(p, { variant: null, armL: 'side', armR: 'side', legs: 'stand', stride: 0, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
    if (isCurrent(gF)) { theirs.by(0); Object.assign(F, { rot: 0, jump: 0, steady: false }); f.eyes = 'center'; }
  }
}

// By itself: the moth it is, then.
async function withMoth(g) {
  const me = g.me, p = me.pose, s = me.s, own = footing(me), moth = mothProp(me), clip = clipProp(me);
  const dir = chance(0.5) ? 1 : -1, high = (me.shapes.normal.bh + me.shapes.normal.leg) * s;
  try {
    await opened(g, moth);
    // It flutters about over its head, and it's looked at for a while.
    const flutter = (t, k = 1) => { moth.x = me.x + Math.sin(t / 210) * 4 * k * s; moth.y = me.y - me.jump - high - (7 + Math.sin(t / 130)) * s; };
    const t0 = clockNow(), x = moth.x - me.x, y = moth.y - me.y;
    await animate(420, g, t => { flutter(clockNow() - t0); moth.x = lerp(me.x + x, moth.x, t); moth.y = lerp(me.y + y, moth.y, t); });
    await animate(900, g, () => { flutter(clockNow() - t0); p.eyes = moth.x < me.x - 2 * s ? 'left' : moth.x > me.x + 2 * s ? 'right' : 'up'; });
    p.eyes = 'wide';
    fx.star(me.x, topOf(me) - 3 * s, 420);
    await animate(300, g, () => flutter(clockNow() - t0));
    await animate(200, g, t => { moth.x = lerp(moth.x, me.x, t); });
    await clipOn(g, clip, () => me.x, () => me.y - high - 3 * s);
    const hang = () => { clip.x = me.x; clip.y = me.y - me.jump - high - 2.5 * s; moth.x = me.x; moth.y = clip.y - 5.5 * s; };
    p.eyes = 'closed';
    hang();
    await animate(520, g, t => { me.jump = Math.abs(Math.sin(t * Math.PI * 2)) * 1.2 * s; hang(); });
    me.jump = 0;
    await wait(260, g);
    // It would like to go now. It's stronger than it looks.
    moth.beat = 45;
    p.eyes = 'up';
    await animate(520, g, t => { hang(); moth.y -= Math.abs(Math.sin(t * 16)) * s; });
    Object.assign(p, { eyes: 'wide', legs: 'spread', armL: 'hold', armR: 'hold' });
    const up = t => { me.jump = (10 * easeInOut(Math.min(1, t * 1.7)) + Math.sin(t * 24) * 0.7 * Math.min(1, t * 4)) * s; own.by(dir * Math.sin(t * 5) * 2.5 * s * Math.min(1, t * 3)); hang(); };
    await animate(1500, g, t => { up(t); if (t > 0.45) p.eyes = 'down'; if (t > 0.75) p.eyes = 'closed'; });
    // The clip lets go.
    const jump = me.jump, x1 = me.x - own.at().x;
    p.eyes = 'wide';
    fx.star(clip.x, clip.y, 380);
    const cy = clip.y - me.y, my = moth.y - me.y;
    await animate(300, g, t => { me.jump = jump * (1 - t * t); own.by(x1 * (1 - t)); clip.y = me.y + cy - 4 * 4 * s * t * (1 - t); moth.y = me.y + my - 6 * s * easeOut(t); });
    me.jump = 0;
    Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side' });
    pulse(me, 'squash');
    fx.burst(me.x, me.y, s, ['#EDE7DF', '#D8CFC2'], 6, 5, 0, 280);
    moth.beat = 90;
    leaves(g, moth, dir).catch(() => {});
    const cy1 = clip.y - me.y;
    await animate(260, g, t => { clip.x = me.x; clip.y = lerp(me.y + cy1, me.y - high - 2 * s, t * t); });
    pulse(me, 'squash');
    p.eyes = 'closed';
    await animate(420, g, t => { clip.x = me.x - dir * 10 * s * t; clip.y = me.y - high - 2 * s - 4 * 4 * s * t * (1 - t) + 9 * s * t * t; clip.alpha = 1 - Math.max(0, t * 2 - 1); });
    props.delete(clip);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(520, g);
    p.eyes = 'closed';
    p.armR = 'up'; await wait(200, g); p.armR = 'side'; await wait(140, g); p.armR = 'up'; await wait(220, g);
  } finally {
    props.delete(moth); props.delete(clip);
    if (isCurrent(g)) {
      own.by(0);
      me.jump = 0;
      Object.assign(p, { variant: null, armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  }
}

export default {
  label: 'Clips friend on',
  size: ['big', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says); asked to
    // (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.attachedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && beside(o, 1, me))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], attached)) { me.attachedAt = clockNow(); return; }      // together from here
    await withMoth(g);
  },
};
