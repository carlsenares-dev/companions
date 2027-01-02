// Keeping watch (Anubis), guardian of the tombs: he lies down on his shrine a while, head up and
// ears tall, eyes open, looking out; a blink, a glint of gold, and he's up again.
//
// With Bastet on screen, now and then the two sacred animals of Egypt keep watch together: he goes
// over beside her and they face each other, she sits up like her statue and he lies on his shrine,
// and between them the sun disk rises, shining on them both. They bask in it a moment with their
// eyes shut; it sinks away, he gets up, and she purrs. (hooks.playWith, runtime/index.js.)

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, chance, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { travelTo, baseOf } from '../travel.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { strike, onFeet } from './catposes.js';
import { lieOnShrine, riseFromShrine, shrineAt, EAR } from './shrinenap.js';
import { sunOf, diskPx, rays } from './sunlight.js';
import { glints } from './gilded.js';

const AGAIN = 4 * 60000;          // with Bastet, at most once in this long (ms), at normal activity
const R = 2.5;                    // the sun disk's radius, his pixels

// The sun disk as a prop in front of everyone, its middle at (o.x, o.y), rays as long as o.k.
function sunProp(me, x, y) {
  const sun = sunOf(me), px = diskPx(R, sun);
  const o = { kind: 'sun', owner: me, x, y, k: 0, alpha: 0 };
  o.drawFront = now => {
    const ctx = env.ctx, a = ctx.globalAlpha, s = me.s;
    if (o.alpha <= 0) return;
    ctx.globalAlpha = a * o.alpha;
    rays(me, o.x, o.y, R, o.k * (0.75 + 0.25 * Math.sin(now / 260)), sun, now);
    blit(px, o.x - s / 2, o.y - s / 2, s, now, null);
    ctx.globalAlpha = a;
  };
  props.add(o);
  return o;
}

// Alone: a while on his shrine, keeping watch.
async function keepWatch(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  try {
    await lieOnShrine(g, chance(0.5) ? 1 : -1);
    p.eyes = 'center';
    await wait(1400, g);
    p.eyes = 'closed';
    await wait(160, g);
    p.eyes = 'center';
    const ear = shrineAt(me, EAR);
    glints(ear.x, ear.y, me.s, 2, 1);
    await wait(1300, g);
    await riseFromShrine(g);
  } finally {
    Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
    setShape(me, 'normal', 'front');
  }
  await wait(200, g);
}

// With Bastet: the two guardians, the sun between them.
export async function guardians(gA, gB) {
  const me = gA.me, cat = gB.me, p = me.pose, cp = cat.pose;
  let sun = null;
  try {
    // Over beside her (on her surface, inside its ends), on the side he's on if there's room.
    const base = cat.anchor && baseOf(cat.anchor), q = base?.geom();
    if (!q) return;
    const gap = (cat.shape.bw / 2 + 15) * cat.s, lo = q.x1 + 9 * me.s, hi = q.x2 - 9 * me.s;
    let side = Math.sign(me.x - cat.x) || 1;
    if (cat.x + side * gap < lo || cat.x + side * gap > hi) side = -side;
    const x = clamp(cat.x + side * gap, lo, hi);
    await travelTo({ ledge: base, dx: x - q.x1, rest: 'stand' }, gA, sameSurface(me, cat) ? 'walk' : undefined);
    if (!sameSurface(me, cat)) return;
    standHere(me);
    // They face each other: she sits up like her statue, and he lies on his shrine.
    const face = Math.sign(cat.x - me.x) || 1;
    cp.eyes = face > 0 ? 'left' : 'right';
    p.eyes = face > 0 ? 'right' : 'left';
    await wait(300, gA);
    if (!strike(cat, 'sit', -face)) setShape(cat, 'side', 'side', -face);
    await lieOnShrine(gA, face);
    // Between them the sun disk rises, shining on them both.
    const mid = () => ({ x: (me.x + cat.x) / 2, y: Math.min(me.y, cat.y) });
    sun = sunProp(me, mid().x, mid().y - 4 * me.s);
    await animate(1100, gA, t => {
      const m = mid(), k = easeOut(t);
      Object.assign(sun, { x: m.x, y: lerp(m.y - 4 * me.s, m.y - 22 * me.s, k), alpha: Math.min(1, t * 2), k });
    });
    glints(me.x, me.y - 7 * me.s, me.s, 3, 4);
    glints(cat.x, cat.y - 8 * cat.s, cat.s, 3, 4);
    // They bask in it a moment, eyes shut.
    p.eyes = 'closed'; cp.eyes = 'closed';
    await wait(1600, gA);
    p.eyes = 'center'; cp.eyes = 'center';
    // It sinks away; he gets up, and she purrs.
    await animate(700, gA, t => { sun.alpha = 1 - easeInOut(t); sun.y -= 0.05 * me.s; });
    props.delete(sun); sun = null;
    await riseFromShrine(gA);
    onFeet(cat, -face);
    fx.heart(cat.x, cat.y - (cat.shape.bh + cat.shape.leg) * cat.s, cat.s);
    p.eyes = 'closed';
    await wait(500, gA);
  } finally {
    if (sun) props.delete(sun);
    Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
    Object.assign(cp, { variant: null, legs: 'stand', eyes: 'center' });
    setShape(me, 'normal', 'front');
    setShape(cat, 'normal', 'front');
  }
  pulse(cat, 'stretch');
  await wait(200, gA);
}

export default {
  label: 'Keeps watch',
  size: ['small', 'medium'],
  // Who he does this with (Show me brings her on screen when she isn't: runtime/showme.js).
  partners: ['bastet'],
  async idle(g) {
    const me = g.me, now = clockNow();
    if (!me.anchor || me.anchor.rest === 'lean') return;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !g.together && (!me.idle || now - (me.guardedAt ?? -Infinity) > AGAIN * gatherings().wait);
    const cat = due && cast.find(o => o.design.id === 'bastet' && free(me, o));
    if (cat && hooks.playWith?.(me, [cat], ([gA, gB]) => guardians(gA, gB))) { me.guardedAt = now; return; }
    await keepWatch(g);
  },
};
