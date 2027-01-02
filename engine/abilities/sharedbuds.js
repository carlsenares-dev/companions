// One earphone each (Spoti): it goes over to a friend and hands over the other end. The friend looks at it, puts
// it in, and nods along, only not quite on the beat. Spoti counts it in with one arm, and there it is: both of them,
// eyes shut, swaying, notes going up in pairs. At the best bit Spoti jumps for joy, and the cable isn't that long.
// Plop. They look at each other, and laugh.
//
// With nobody about, it puts the other one on the ground and listens whether the ground likes it. It does: little
// bars come up all along beside it and dance in every color.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (walking, its
// eyes, a hop). together() is the scene with both run tokens, Spoti's first.

import { env, may, wait, animate, lerp, clamp, chance, easeInOut, easeOut, isCurrent, hash } from '../core.js';
import { clockNow } from '../clock.js';
import { cast, setShape, spotScale, pulse, handPoint } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { SCALE } from './onegroove.js';
import { bodyPoint } from './snooze.js';
import { tip } from './straighten.js';

const AGAIN = 3 * 60000;               // a friend at most once in this long (ms), at normal activity
const NEAR = 150;                      // how far it goes for one (its pixels)
const BEAT = 520;                      // ms
const CABLE = ['#FF5A5A', '#D93A4A'], BUD = ['#FFFFFF', '#3A3A44', '#1E1E24'];
const APART = 11;                      // how much of the cable hangs between them (its pixels)

// Where an earphone sits in the ear on that side of its head (1 right, -1 left).
const earOf = (o, side) => {
  const { bw, bh, leg } = o.shape, up = leg + bh * 0.62;
  return { x: o.x + (side * bw / 2 + Math.sin(o.rot || 0) * up) * o.s, y: o.y - o.jump + o.bob - up * o.s };
};

// The cable with an earphone on each end, a() and b(): where they are just now. It hangs down in the middle, less
// the further apart they get.
function cableProp(me, a, b, single = false) {
  const prop = { kind: 'earphones', owner: me, a, b, long: 30, drawFront() {
    const p = prop.a();
    if (single) {
      if (p) drawBud(p, me.s);
      return;
    }
    const q = prop.b();
    if (!p || !q) return;
    const s = me.s, ctx = env.ctx, u = Math.max(1, Math.round(s * 0.6)), far = Math.hypot(q.x - p.x, q.y - p.y) / s;
    const sag = Math.sqrt(Math.max(0, prop.long * prop.long - far * far)) * 0.5 * s;
    const n = Math.max(2, Math.ceil((far * s + 2 * sag) / u));
    let last = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = Math.round(lerp(p.x, q.x, t) / u), y = Math.round(Math.min(lerp(p.y, q.y, t) + 4 * sag * t * (1 - t), me.y - u) / u);
      if (last && last[0] === x && last[1] === y) continue;
      ctx.fillStyle = CABLE[(i >> 2) % 2]; ctx.fillRect(x * u, y * u, u, u);
      last = [x, y];
    }
    for (const e of [p, q]) drawBud(e, s);
  } };
  props.add(prop);
  return prop;
}

function drawBud(e, s) {
  const ctx = env.ctx, x = Math.round(e.x - s), y = Math.round(e.y - s);
  for (const [c, r, k] of [[0, 0, 0], [1, 0, 1], [0, 1, 1], [1, 1, 2]]) { ctx.fillStyle = BUD[k]; ctx.fillRect(x + c * s, y + r * s, s, s); }
}

// Where it stands beside the friend, far enough off that the cable shows; null when there's no room for that.
function besideFriend(me, F) {
  const base = baseOf(F.anchor), q = base.geom(), side = Math.sign(me.x - F.x) || 1;
  if (!q || q.at) return null;
  const s = spotScale(me, { ledge: base }), off = F.shapes.normal.bw / 2 * F.s + (me.shapes.normal.bw / 2 + APART) * s;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s, x = [side, -side].map(d => F.x + d * off).find(at => at >= lo && at <= hi);
  return x === undefined ? null : { ledge: base, dx: x - q.x1, rest: 'stand' };
}

const top = o => (o.bbox ? o.bbox.t : o.y - 14 * o.s);
function noteOver(o, color, dx = 0) {
  fx.emit({ kind: 'sprite', art: NOTES[1].map(([c, r]) => [c, r, color]), x: o.x + (dx - 2) * o.s, y: top(o) - 5 * o.s, vy: -8 * o.s, life: 1300, scale: Math.max(1, Math.round(o.s * 0.7)), wobble: true });
}
// How far down a nod is, f of the way through a beat (0..1).
const nod = (o, f) => (f < 0.3 ? Math.max(1, Math.round(o.s * 0.7)) : 0);

export async function together([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const at = besideFriend(me, F);
  if (!at) return;
  let cable = null;
  try {
    f.eyes = me.x < F.x ? 'left' : 'right';
    await travelTo(at, g);
    if (!sameSurface(me, F)) return;
    const dir = Math.sign(F.x - me.x) || 1, hand = dir > 0 ? 'R' : 'L', key = 'arm' + hand, toward = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right';
    setShape(me, 'normal', 'front'); setShape(F, 'normal', 'front');
    // One in its own ear, and the other held out.
    p.eyes = toward;
    p[key] = 'up';
    await wait(260, g);
    const ear = () => earOf(me, dir), other = () => earOf(F, -dir);
    let from = () => handPoint(me, hand);
    cable = cableProp(me, ear, from);
    cable.long = Math.abs(other().x - ear().x) / me.s + 5;
    p[key] = 'reach';
    await wait(520, g);
    f.eyes = 'down';
    await wait(300, gF);
    f.eyes = back;
    const start = from();
    let t1 = 0;
    cable.b = () => { const q = other(), k = easeInOut(t1); return { x: lerp(start.x, q.x, k), y: lerp(start.y, q.y, k) - 3 * me.s * Math.sin(Math.PI * k) }; };
    await animate(420, gF, t => { t1 = t; });
    cable.b = other;
    p[key] = 'side';
    f.eyes = 'wide';
    await wait(520, gF);
    // The friend nods along. Not on the beat, though.
    f.eyes = back;
    let n = -1;
    await animate(BEAT * 4, g, t => {
      const b = t * 4;
      me.bob = nod(me, b % 1);
      if (isCurrent(gF)) F.bob = nod(F, (b * 0.83 + 0.55) % 1);
      p.eyes = b < 1.5 ? 'closed' : toward;
      if (Math.floor(b) > n) { n = Math.floor(b); if (n % 2 === 0) noteOver(me, SCALE[3]); }
    });
    // It counts the friend in.
    f.eyes = back;
    await animate(BEAT * 3, g, t => {
      const b = t * 3;
      me.bob = nod(me, b % 1);
      p[key] = b % 1 < 0.35 ? 'up' : 'reach';
      if (isCurrent(gF)) F.bob = b < 1 ? 0 : nod(F, b % 1);
    });
    // There it is.
    p[key] = 'side'; p.eyes = 'closed'; f.eyes = 'closed';
    n = -1;
    await animate(BEAT * 7, g, t => {
      const b = t * 7, sway = 0.07 * Math.sin(Math.PI * b / 2);
      me.bob = nod(me, b % 1); me.rot = sway;
      F.bob = nod(F, b % 1); F.rot = sway;
      if (Math.floor(b) > n) {
        n = Math.floor(b);
        noteOver(me, SCALE[n % 7]); noteOver(F, SCALE[(n + 3) % 7]);
        if (n % 3 === 2) fx.heart((me.x + F.x) / 2, Math.min(top(me), top(F)) - 2 * me.s, me.s);
      }
    });
    me.rot = F.rot = me.bob = F.bob = 0;
    // The best bit! It jumps, and the cable isn't that long.
    pulse(me, 'squash');
    await wait(120, g);
    p.armL = p.armR = 'up'; p.eyes = 'closed';
    let out = null;
    await animate(520, g, t => {
      me.jump = 4 * 11 * me.s * t * (1 - t);
      if (t < 0.3 || out) return;
      const q = other();
      out = { ...q, t };
      f.eyes = 'wide'; pulse(F, 'stretch');
      fx.burst(q.x, q.y, me.s, ['#FFFFFF', '#B9F6CF', '#FFE27A'], 8, 8, 0, 300);
      const landed = clockNow();
      cable.b = () => { const e = ear(), k = Math.min(1, (clockNow() - landed) / 300); return { x: lerp(q.x, e.x + dir * 2 * me.s, easeOut(k)), y: lerp(q.y, Math.min(e.y + 9 * me.s, me.y - me.s), k * k) - 5 * me.s * Math.sin(Math.PI * k) }; };
    });
    me.jump = 0;
    p.armL = p.armR = 'side'; p.eyes = 'wide';
    pulse(me, 'squash');
    await wait(420, g);
    p.eyes = toward; f.eyes = back;
    await wait(650, g);
    p.eyes = f.eyes = 'closed';
    for (let i = 0; i < 2; i++) {
      if (i) noteOver(F, SCALE[2]); else noteOver(me, SCALE[4]);
      await animate(260, g, t => { me.jump = 4 * 2.5 * me.s * t * (1 - t); F.jump = 4 * 2.5 * F.s * t * (1 - t); });
    }
    me.jump = F.jump = 0;
    fx.heart((me.x + F.x) / 2, Math.min(top(me), top(F)) - 2 * me.s, me.s);
    await wait(350, g);
  } finally {
    if (cable) props.delete(cable);
    for (const q of [g, gF]) if (isCurrent(q)) { Object.assign(q.me, { rot: 0, bob: 0, jump: 0 }); Object.assign(q.me.pose, { eyes: 'center', armL: 'side', armR: 'side' }); setShape(q.me, 'normal', 'front'); }
  }
}

// The bars that dance on the ground beside it, from its side out, as far as the surface goes (`up`: 0..1).
function groundBars(me, side) {
  const base = baseOf(me.anchor), prop = { kind: 'groundBars', owner: me, up: 0, beat: 0, draw(now) {
    const q = base.geom();
    if (!q || prop.up <= 0) return;
    const s = me.s, ctx = env.ctx, lo = q.x1 + s, hi = (base === FLOOR ? castleLeft() : q.x2) - 3 * s, x0 = me.x - q.x1;
    for (let i = 0; i < 9; i++) for (const way of [side, -side]) {
      const x = Math.round(q.x1 + x0 + (way * (me.shapes.normal.bw / 2 + 3 + i * 3) - 1) * s), late = way === side ? i : i + 5;
      if (x < lo || x > hi) continue;
      const grown = clamp(prop.up * 3 - late * 0.16, 0, 1), jump = 0.35 + 0.65 * Math.abs(Math.sin(now / 170 + i * 1.3 + hash(i, way, 3) * 3));
      const h = Math.round(grown * (2 + 7 * jump * (1 - i / 14)));
      for (let r = 0; r < h; r++) { ctx.fillStyle = r === h - 1 ? '#FFFFFF' : SCALE[(i + (way === side ? 0 : 3)) % 7]; ctx.fillRect(x, Math.round(q.y) - (r + 1) * s, 2 * s, s); }
    }
  } };
  props.add(prop);
  return prop;
}

// By itself: does the ground like it, too?
async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, q = baseOf(me.anchor).geom();
  if (!q) return;
  const side = me.x - q.x1 < q.x2 - me.x ? 1 : -1, hand = side > 0 ? 'R' : 'L', key = 'arm' + hand, toward = side > 0 ? 'right' : 'left';
  const half = me.shapes.normal.bw / 2;
  setShape(me, 'normal', 'front');
  let cable = null, bars = null;
  try {
    p[key] = 'up';
    await wait(260, g);
    let k = 0;
    cable = cableProp(me, () => earOf(me, side), () => {
      const h = handPoint(me, hand);
      return { x: lerp(h.x, me.x + side * (half + 1.5) * s, k), y: lerp(h.y, me.y - s, k * k) };
    });
    cable.long = 14;
    // One for itself...
    p[key] = 'reach'; p.eyes = toward;
    await wait(380, g);
    p.eyes = 'closed';
    let n = -1;
    await animate(BEAT * 3, g, t => { me.bob = nod(me, t * 3 % 1); if (Math.floor(t * 3) > n) { n = Math.floor(t * 3); noteOver(me, SCALE[n + 2]); } });
    me.bob = 0;
    // ...and who gets the other one? It looks round. The ground, then.
    for (const e of [toward, side > 0 ? 'left' : 'right', toward]) { p.eyes = e; await wait(330, g); }
    p.eyes = 'down'; p[key] = 'down';
    await animate(420, g, t => { k = easeInOut(t); });
    await wait(700, g);
    // Oh!
    bars = groundBars(me, side);
    await animate(900, g, t => { bars.up = 0.4 * t; if (t > 0.3) p.eyes = 'wide'; });
    p[key] = 'side';
    await animate(BEAT * 7, g, t => {
      const b = t * 7;
      bars.up = Math.min(1, 0.4 + b * 0.3);
      me.bob = nod(me, b % 1);
      me.rot = 0.07 * Math.sin(Math.PI * b / 2) * Math.min(1, b);
      p.eyes = b < 1.5 ? toward : b < 5.5 ? 'closed' : 'down';
      if (Math.floor(b) + 10 > n) { n = Math.floor(b) + 10; noteOver(me, SCALE[n % 7]); }
    });
    me.rot = me.bob = 0;
    fx.heart(me.x + side * (half + 5) * s, me.y - 10 * s, s);
    await animate(700, g, t => { bars.up = 1 - t; });
    props.delete(bars); bars = null;
    p[key] = 'down';
    await animate(320, g, t => { k = 1 - easeInOut(t); });
    p[key] = 'up';
    await wait(220, g);
  } finally {
    for (const o of [cable, bars]) if (o) props.delete(o);
    if (isCurrent(g)) { me.rot = me.bob = 0; Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' }); }
  }
  await wait(250, g);
}

// One earbud in, it closes its eyes and sways gently in place.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const eyes = p.eyes, { rot, rotAround, jump } = me;
  const bud = cableProp(me, () => {
    const q = bodyPoint(me, [12, 4]), x = Math.round(me.x), y = Math.round(me.y), s = me.s;
    return { x: x + Math.round((q.x - x) / s) * s, y: y + Math.round((q.y - y) / s) * s };
  }, null, true);
  bud.alpha = 0;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'right';
    await animate(950, g, t => { bud.alpha = easeInOut(t); });
    p.eyes = 'closed';
    await animate(7200, g, t => tip(me, 0.14 * Math.sin(4 * Math.PI * t) * Math.sin(Math.PI * t)));
    await animate(950, g, t => { bud.alpha = 1 - easeInOut(t); });
  } finally {
    props.delete(bud);
    Object.assign(me, { rot, rotAround, jump });
    p.eyes = eyes;
  }
}

export default {
  label: 'Shares music',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.sharedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && besideFriend(me, o))
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (friend && hooks.playWith && may(g, 'medium', [friend]) && hooks.playWith(me, [friend], together)) { me.sharedAt = clockNow(); return; }      // together from here
    if (!may(g, 'big')) return quiet(g);
    await alone(g);
  },
};
