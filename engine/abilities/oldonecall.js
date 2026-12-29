// The call. It spreads its wings and calls, and one after the other its friends lift off the ground, eyes shut, and drift over. They
// bow. They say what it says. And now! ... Nothing. They wake up and wonder what they are doing here, and there's something very
// small standing in front of them. Aww.
//
// With nobody about it calls all the same. They are only late.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. summoned() is the scene with every
// run token, its own first, for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, easeInOut, isCurrent, still } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { footing, placeOn } from './footing.js';
import { askew } from './skywaves.js';
import { ripples, beatWings, upright } from './oldoneparts.js';

const AGAIN = 7 * 60000;         // with friends at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 110, MOST = 3;      // how far off a friend may stand (its pixels), and how many come
const HALF = 9, BOW = 0.42;      // half of it, wings and all; how low they bow

const halfOf = o => o.shapes.normal.bw / 2 * o.s, tall = o => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s;

// Where they'd stand, side by side before it on either side, with room to bow: [friend, how far off its middle], the nearest first.
function places(me, friends) {
  const base = baseOf(me.anchor), q = base.geom(), next = { 1: HALF * me.s, [-1]: HALF * me.s }, out = [];
  if (!q || q.at || base.kind === 'text') return out;
  const hi = base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2;
  const off = o => Math.abs(o.x - me.x);
  for (const F of [...friends].sort((a, b) => off(a) - off(b))) {
    if (out.length === MOST) break;
    const side = Math.sign(F.x - me.x) || 1, by = next[side] + tall(F) * Math.sin(BOW) * 0.8 + halfOf(F) + me.s, x = me.x + side * by;
    if (x - halfOf(F) < q.x1 || x + halfOf(F) > hi) continue;
    next[side] = by + halfOf(F);
    out.push([F, side * by]);
  }
  return out;
}

// Three green lights that go round over the head of one that's in a trance.
function tranceOver(me, fF) {
  const F = fF.me, o = { kind: 'trance', owner: me, alpha: 1, drawFront(now) {
    if (!isCurrent(fF) || !F.bbox) return;
    const { ctx } = env, s = me.s, a = ctx.globalAlpha;
    for (let k = 0; k < 3; k++) {
      const w = now / 420 + k * 2.1;
      ctx.globalAlpha = a * o.alpha * (Math.sin(w) > 0 ? 1 : 0.5);
      ctx.fillStyle = k ? '#6DBE93' : '#7A62B8';
      ctx.fillRect(Math.round(F.x + Math.cos(w) * 5 * s - s / 2), Math.round(F.bbox.t - (3 - Math.sin(w) * 1.2) * s), s, s);
    }
    ctx.globalAlpha = a;
  } };
  props.add(o);
  return o;
}

const turnTo = (F, me) => { F.pose.legs = 'stand'; setShape(F, 'side', 'side', Math.sign(me.x - F.x) || 1); };
const bow = (gg, dir, k0, k1, ms) => animate(ms, gg, t => askew(gg.me, dir * BOW * (k0 + (k1 - k0) * easeInOut(t))));

// It calls: wings out, up on its toes, and the call runs out along the ground.
async function call(g, words, ms) {
  const me = g.me, p = me.pose, s = me.s;
  p.eyes = 'wide'; p.armL = p.armR = 2.4;
  const said = say(g, words, ms);
  said.catch(() => {});
  await animate(ms, g, t => { beatWings(me, 110); me.jump = (2.2 * Math.sin(Math.PI * t) + 0.4 * Math.sin(clockNow() / 50)) * s * Math.min(1, t * 6, (1 - t) * 6); });
  me.jump = 0; p.variant = 'spread';
  await said;
}

export async function summoned([g, ...friends]) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me); friends.forEach(gg => standHere(gg.me));
  if (!me.anchor) return;
  const seats = new Map(places(me, friends.map(gg => gg.me))), all = friends.filter(gg => gg.me.anchor && seats.has(gg.me)).sort((a, b) => Math.abs(seats.get(a.me)) - Math.abs(seats.get(b.me))), here = () => all.filter(isCurrent);
  if (!all.length) return;
  const at = placeOn(baseOf(me.anchor), me.x, me.y), lights = [];
  let rings = null;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'left'; await wait(300, g); p.eyes = 'right'; await wait(300, g); p.eyes = 'closed'; await wait(300, g);
    rings = ripples(me, at, { far: 60, every: 520, ms: 1900, tall: 0.3 });
    const calling = call(g, saying('Cthulhu fhtagn!'), 1500);
    calling.catch(() => {});
    await wait(500, g);
    // One after the other they lift off, and over they drift.
    await Promise.allSettled(here().map(async (gg, i) => {
      const F = gg.me, foot = footing(F), dir = -Math.sign(seats.get(F));
      F.pose.eyes = 'wide';
      await wait(350 + i * 520, gg);
      F.pose.eyes = 'closed';
      const light = tranceOver(me, gg);
      lights.push(light);
      turnTo(F, me);
      const d = me.x + seats.get(F) - F.x;
      await animate(clamp(Math.abs(d) / (20 * s), 0.7, 3) * 1000, gg, t => {
        foot.by(d * easeInOut(t));
        askew(F, 0.09 * Math.sin(clockNow() / 260 + i));
        F.jump += 3 * F.s * Math.min(1, t * 5, (1 - t) * 5);
      });
      askew(F, 0);
      await wait(120, gg);
      await bow(gg, dir, 0, 1, 420);
      await say(gg, 'Fhtagn.', 520);
      await bow(gg, dir, 1, 0.25, 300);
    }));
    still(g);                                                  // (it may have been taken away meanwhile)
    await calling;
    p.eyes = 'center';
    // All together. One of them is a little late.
    await Promise.allSettled(here().map(async (gg, i, them) => {
      const dir = -Math.sign(seats.get(gg.me));
      if (i && i === them.length - 1) await wait(420, gg);
      await bow(gg, dir, 0.25, 1, 420); await wait(260, gg); await bow(gg, dir, 1, 0, 420);
    }));
    still(g);
    // And now!
    p.eyes = 'closed'; p.armL = p.armR = 2.8;
    await animate(700, g, t => { me.rotAround = 'feet'; me.rot = 0.04 * Math.sin(clockNow() / 20) * t; });
    me.rot = 0;
    pulse(me, 'stretch'); p.eyes = 'wide';
    await say(g, 'NOW!', 700);
    rings.on = false;
    // Nothing.
    await wait(900, g);
    p.eyes = 'left'; await wait(420, g); p.eyes = 'right'; await wait(420, g);
    p.armL = p.armR = 'side'; p.eyes = 'center'; await wait(250, g);
    p.variant = null;
    await Promise.allSettled(here().map(async (gg, i) => {
      const F = gg.me;
      await wait(i * 160, gg);
      F.pose.eyes = 'center'; pulse(F, 'sideSquash');
      await wait(240, gg);
      F.pose.eyes = 'closed'; await wait(130, gg); F.pose.eyes = 'wide';
      if (!i) await say(gg, '?', 500);
    }));
    still(g);
    for (const o of lights) props.delete(o);
    const first = here()[0];
    if (!first) return;
    // Pat, pat.
    const F = first.me, dir = -Math.sign(seats.get(F)), foot = footing(F), near = Math.max(0, Math.abs(F.x - me.x) - halfOf(F) - 7 * s);
    F.pose.eyes = 'down';
    p.eyes = dir < 0 ? 'right' : 'left';
    await say(first, 'Aww!', 600);
    await animate(260, first, t => { foot.by(dir * near * easeInOut(t)); F.jump = 2 * F.s * 4 * t * (1 - t); });
    for (let k = 0; k < 3; k++) {
      await animate(150, first, t => askew(F, dir * 0.3 * t));
      if (isCurrent(g)) { pulse(me, 'squash'); p.eyes = 'closed'; fx.heart(me.x + (k - 1) * 3 * s, me.y - 17 * s, s); }
      await animate(150, first, t => askew(F, dir * 0.3 * (1 - t)));
      await wait(60, first);
    }
    // It has liked that. Did anybody see?
    await animate(700, g, t => { me.rotAround = 'feet'; me.rot = 0.07 * Math.sin(t * Math.PI * 4); });
    me.rot = 0;
    const glad = Promise.allSettled(here().map(async (gg, i) => { await wait(i * 140, gg); gg.me.pose.eyes = 'closed'; await happyHop(gg, 1); }));
    p.eyes = 'wide'; pulse(me, 'stretch'); await wait(360, g);
    p.eyes = 'left'; await wait(260, g); p.eyes = 'right'; await wait(260, g); p.eyes = 'center';
    await say(g, 'Nobody saw that.', 1300);
    await glad;
  } finally {
    if (rings) rings.on = false;
    for (const o of lights) props.delete(o);
    if (isCurrent(g)) upright(me);
    for (const gg of friends) if (isCurrent(gg)) { const F = gg.me; Object.assign(F, { rot: 0, jump: 0 }); F.pose.eyes = 'center'; setShape(F, 'normal', 'front'); }
  }
}

async function alone(g) {
  const me = g.me, p = me.pose, at = placeOn(baseOf(me.anchor), me.x, me.y);
  let rings = null;
  try {
    p.eyes = 'closed'; await wait(400, g);
    rings = ripples(me, at, { far: 60, every: 520, ms: 1900, tall: 0.3 });
    await call(g, saying('Cthulhu fhtagn!'), 1500);
    rings.on = false;
    p.armL = p.armR = 'side'; p.eyes = 'center'; await wait(900, g);
    p.eyes = 'left'; await wait(600, g); p.eyes = 'right'; await wait(600, g);
    // Perhaps they didn't hear it.
    p.eyes = 'closed'; await wait(260, g);
    rings = ripples(me, at, { far: 60, every: 300, ms: 1500, tall: 0.3 });
    await call(g, saying('FHTAGN!'), 1100);
    rings.on = false;
    p.armL = p.armR = 'side'; p.eyes = 'left'; await wait(500, g); p.eyes = 'right'; await wait(700, g);
    p.variant = null; p.eyes = 'down'; pulse(me, 'squash'); await wait(700, g);
    p.eyes = 'center';
    await say(g, 'They are on their way.', 1500);
  } finally {
    if (rings) rings.on = false;
    if (isCurrent(g)) upright(me);
  }
}

export default {
  label: 'Calls followers',
  size: 'big',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    // Friends only now and then (as the screen's pace for getting together says); asked to (a Show me), whenever there are any.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    const near = due ? cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s) : [], who = places(me, near).map(([F]) => F);
    if (who.length && hooks.playWith?.(me, who, summoned)) { me.metAt = clockNow(); return; }     // together from here
    await alone(g);
  },
};
