// Saying boo (Mallow): now and then it picks a friend close by who's just standing about, turns
// see-through and drifts over behind it while it looks the other way, holds still a moment (the
// friend may glance round, and see nothing)... then pops up solid, arms up, mouth wide: "BOO!". The
// friend jumps out of its skin and stands there trembling while the ghost giggles; then the friend
// laughs too (or just catches its breath), and the ghost floats back to where it was. With nobody
// about (or not so soon again) it practises its boo on you, and giggles at itself.
//
// Playing with the friend needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, jumping, its eyes and arms). sneakUp is the prank itself, with both
// run tokens (the ghost's first), for the gallery to show; boo, booText and giggle are for its
// other moves (its attack: haunt.js); behind and jumpScare too for others that play a prank
// (licksurprise.js).

import { laterIn } from './recipient.js';
import { clockNow } from '../clock.js';
import { env, wait, animate, rand, chance, easeOut, readable } from '../core.js';
import { cast, setShape, pulse, spotPoint, fits } from '../companion.js';
import { arrive, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere, spots, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import { drawText, glyph, textWidth } from '../pixelfont.js';
import { spoken } from '../speech.js';
import * as fx from '../particles.js';
import { waftTo } from './waft.js';
import { shiver, sweat } from './scared.js';
import { free } from './company.js';

const AGAIN = 2 * 60000;         // on its own, a friend at most once in this long (ms), at normal activity
const NEAR = 150;                // how far it goes for a friend (its pixels)
const SNEAK = 0.3;               // how solid it is, sneaking up
const INK = '#2E2440', GLOW = '#F4EEFF';   // the BOO's letters: pale, with a dark shadow, to show on anything

// Free to be scared, and close enough.
const near = (me, o) => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s;

// ---------- its boo ----------
// "BOO!" rising over its head (a little toward dir), each letter wobbling, then fading.
export function booText(me, dir = 0, text = spoken('BOO!').toUpperCase()) {
  const s = me.s, u = Math.max(1, Math.round(readable(s) * 0.55)), t0 = clockNow();
  const top = me.bbox ? me.bbox.t : me.y - 18 * s, x0 = me.x + dir * 8 * s - textWidth(text, u) / 2;
  const prop = { kind: 'boo', owner: me, drawFront(now) {
    const t = (now - t0) / 1100;
    if (t >= 1) { props.delete(prop); return; }
    const ctx = env.ctx, y = top - 5 * u - 4 * s * easeOut(Math.min(1, t * 2));
    ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3;
    let x = x0;
    [...text].forEach((ch, i) => {
      const wob = Math.round(Math.sin(now / 80 + i * 1.4) * u);
      drawText(ctx, ch, x + u, y + wob + u, u, INK);
      drawText(ctx, ch, x, y + wob, u, GLOW);
      x += (glyph(ch)[0].length + 1) * u;
    });
    ctx.globalAlpha = 1;
  } };
  props.add(prop);
  return prop;
}

// BOO: solid at once, it rises with its arms up and its mouth wide (its "boo" look), wobbles, and
// settles again. dir: the side it's said to (0: you).
export async function boo(g, dir = 0) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  me.alpha = 1;
  Object.assign(p, { armL: 'up', armR: 'up', eyes: 'wide', variant: 'boo' });
  pulse(me, 'stretch');
  booText(me, dir);
  try {
    await animate(200, g, t => { me.jump = 3 * s * easeOut(t); });
    await animate(650, g, t => { me.rot = Math.sin(t * Math.PI * 4) * 0.07 * (1 - t); });
    await animate(250, g, t => { me.jump = 3 * s * (1 - t); });
  } finally {
    Object.assign(me, { jump: 0, rot: 0 });
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', variant: null });
  }
}

// A fit of giggles: eyes shut, rocking and bobbing, a twinkle or two.
export async function giggle(g, ms = 1000) {
  const me = g.me, p = me.pose, s = me.s;
  p.eyes = 'closed';
  for (const k of [0, 1]) laterIn(g, () => fx.star(me.x + (k ? 6 : -6) * s, me.y - 12 * s, 360), 200 + k * 380);
  try {
    await animate(ms, g, t => {
      const a = Math.sin(t * Math.PI * 6);
      me.rot = a * 0.06; me.jump = Math.abs(a) * 0.8 * s;
    });
  } finally {
    Object.assign(me, { rot: 0, jump: 0 });
    p.eyes = 'center';
  }
}

// ---------- the prank ----------
// Right behind the friend on its surface (where it fits and shows): the side it comes from, or the
// other. { spot, side } (side: where it is from the friend), or null.
export function behind(G, F) {
  const base = baseOf(F.anchor), geo = base.geom(), s = F.s;
  if (!geo || !fits(G, base)) return null;
  const half = F.bbox ? (F.bbox.r - F.bbox.l) / 2 : (F.shape.bw / 2) * s, gap = half + (G.shapes.normal.bw / 2 + 1) * s;
  const lo = geo.x1 + 9 * s, hi = (base === FLOOR ? Math.min(geo.x2, castleLeft()) : geo.x2) - 9 * s, from = Math.sign(G.x - F.x) || 1;
  for (const side of [from, -from]) {
    const x = F.x + side * gap;
    if (x >= lo && x <= hi && visibleOn(base, x, geo.y, s)) return { spot: { ledge: base, dx: x - geo.x1, rest: 'stand' }, side };
  }
  return null;
}

// Floats over to a spot (see-through or not) and settles there.
async function floatTo(g, spot, solid = 1) {
  const me = g.me;
  Object.assign(me, { dest: spot, moving: true, anchor: null });
  await waftTo(g, spot, { solid });
  arrive(me, spot);
}

// Out of its skin: "!", a jump with its arms up, and it trembles.
export async function jumpScare(g) {
  const me = g.me, p = me.pose, s = me.s, top = me.bbox ? me.bbox.t : me.y - 16 * s;
  for (let k = 0; k < 3; k++) fx.emit({ kind: 'sprite', art: BANG, x: me.x + (k - 1) * 3 * s, y: top - 4 * s, vy: -4 * s, life: 650, scale: Math.max(1, Math.round(s * 0.8)) });
  Object.assign(p, { armL: 'up', armR: 'up', eyes: 'wide', legs: 'spread' });
  pulse(me, 'stretch');
  await animate(420, g, t => { me.jump = 4 * 9 * s * t * (1 - t); });
  me.jump = 0;
  pulse(me, 'squash');
  p.legs = 'stand';
  await shiver(g, 900);
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
}

export async function sneakUp(gG, gF) {
  const G = gG.me, F = gF.me, home = G.anchor && { ...G.anchor }, at = behind(G, F);
  if (!at) { await practise(gG); return; }
  const { spot, side } = at, away = side > 0 ? 'left' : 'right', toward = side > 0 ? 'right' : 'left';
  // It doesn't see it coming: it's looking the other way while the ghost drifts up behind it.
  F.pose.eyes = away;
  await floatTo(gG, spot, SNEAK);
  G.pose.eyes = away;
  await wait(700, gG);
  if (chance(0.5)) {                                          // it glances round... and sees nothing
    F.pose.eyes = toward;
    await wait(700, gF);
    F.pose.eyes = away;
    await wait(600, gF);
  }
  // BOO! It jumps out of its skin, and trembles while the ghost giggles.
  await Promise.all([
    (async () => { await boo(gG, -side); await giggle(gG, 1200); })(),
    (async () => { await wait(160, gF); F.pose.eyes = toward; await jumpScare(gF); })(),
  ]);
  // The friend laughs it off, or just catches its breath.
  F.pose.eyes = toward;
  if (chance(0.6)) {
    F.pose.eyes = 'closed';
    for (let k = 0; k < 2; k++) laterIn(gG, () => fx.heart(F.x + rand(-3, 3) * F.s, F.y - 10 * F.s, F.s), k * 220, gF);
    await happyHop(gF, 1);
  } else {
    sweat(F);
    F.pose.eyes = 'closed';
    await wait(700, gF);
  }
  F.pose.eyes = 'center';
  // Off it floats, back to where it was.
  const back = home && spotPoint(G, home) ? home : spots.near(G);
  if (back) await floatTo(gG, back);
}

// Nobody to scare: it practises its boo on you, and giggles at itself.
async function practise(g) {
  const me = g.me;
  standHere(me);
  me.pose.eyes = 'center';
  await wait(300, g);
  await boo(g, 0);
  await giggle(g);
}

export default {
  label: 'Says boo',
  size: 'medium',
  async idle(g) {
    // On its own a friend only now and then (and less often, or never, as the screen's pace for
    // getting together says); asked to (the preview's test button), it always looks for one.
    const me = g.me, due = !me.idle || clockNow() - (me.spookedAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (!me.anchor) return;
    const friend = due && cast.filter(o => near(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && behind(me, friend) && hooks.playWith?.(me, [friend], ([gG, gF]) => sneakUp(gG, gF))) { me.spookedAt = clockNow(); return; }
    await practise(g);
  },
};
