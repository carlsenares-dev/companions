// It would rather not bother anybody, so it screams into a jar, and screws the lid on. There it is, the scream, going round and
// round in there. A friend wonders what's in the jar.
//
// With nobody about it keeps still in there for a while, and then the lid comes off by itself.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. bottled() is the scene
// with every run token, its own first (alone too), for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, clamp, easeOut, easeInOut, isCurrent } from '../core.js';
import { cast, setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { footing } from './footing.js';
import { roomBeside } from './roombeside.js';
import { mouthOf } from './anybody.js';
import { skyProp, skyTo, blow, ringsProp, askew } from './skywaves.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 70, FAR = 9;        // how far off a friend may stand (its pixels), how far it's blown away (its own)
const WIDE = 7, TALL = 8;        // the jar
const GLASS = '#BFE0EA', EDGE = '#7FAFC0', LID = ['#E5B84B', '#B98420'];
const IN = ['#E9702B', '#F6A83C', '#FBD265', '#3F6CA8'];

// The jar: at() is where its bottom's middle is; full: how much of a scream is in it, lid: how far off its lid is (its pixels; 0:
// on), open: without its lid, shake: how it rattles.
function jarProp(me, at) {
  const o = { kind: 'screamjar', owner: me, at, full: 0, lid: 0, turn: 0, open: true, shake: 0, alpha: 1 };
  o.drawFront = now => {
    const q = o.at(), s = me.s, ctx = env.ctx, j = o.shake * Math.sin(now / 17) * 0.7 * s;
    const box = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(c * s, r * s, w * s, h * s); };
    ctx.save();
    ctx.translate(Math.round(q.x + j), Math.round(q.y)); ctx.rotate(o.shake * 0.06 * Math.sin(now / 23));
    const l = -WIDE / 2, a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * 0.45; box(l, -TALL + 1, WIDE, TALL - 1, GLASS);
    // The scream in it, round and round.
    ctx.globalAlpha = a0;
    if (o.full > 0) for (let r = 0; r < TALL - 3; r++) {
      const k = Math.floor(r * 0.8 + 1.4 * Math.sin(now / 130 + r * 0.8)) & 3, off = Math.sin(now / 90 + r * 1.1);
      if (r / (TALL - 3) < o.full) box(l + 1 + Math.max(0, off), -2 - r, WIDE - 2 - Math.abs(off), 1, IN[k]);
    }
    if (o.full > 0.5) { box(-1.5, -5.5, 1, 1, '#FFFFFF'); box(0.5, -5.5, 1, 1, '#FFFFFF'); box(-1, -4, 2, 2 + 0.6 * Math.sin(now / 60), '#4B2A22'); }
    box(l, -TALL + 1, 1, TALL - 1, EDGE); box(-l - 1, -TALL + 1, 1, TALL - 1, EDGE); box(l + 1, -1, WIDE - 2, 1, EDGE); box(l + 1, -TALL, WIDE - 2, 1, EDGE);
    box(l + 1.5, -TALL + 2, 0.7, 3, '#FFFFFF');
    if (!o.open || o.lid) { ctx.translate(0, (-TALL - o.lid) * s); ctx.rotate(o.turn); box(l + 0.5, -1.2, WIDE - 1, 1.4, LID[0]); box(l + 0.5, -0.2, WIDE - 1, 0.6, LID[1]); }
    ctx.restore();
  };
  props.add(o);
  return o;
}

export async function bottled([g, fF]) {
  const me = g.me, F = fF?.me, p = me.pose, s = me.s;
  standHere(me); if (F) standHere(F);
  if (!me.anchor || (F && !F.anchor)) return;
  const base = baseOf(me.anchor);
  if (!base.geom()) return;
  const side = F ? Math.sign(F.x - me.x) || 1 : 1, away = -side;
  const place = F ? null : roomBeside(me, WIDE + 1, { gap: 3 });
  if (!F && !place) return;
  // Between the two, or beside it.
  const dx = F ? (me.x + F.x) / 2 - base.geom().x1 : place.dx, dir = F ? side : place.side;
  const spotX = () => { const q = base.geom(); return q ? { x: q.x1 + dx, y: q.y } : { x: me.x, y: me.y }; };
  let jar = null, sky = null, rings = null;
  try {
    setShape(me, 'normal', 'front');
    p.variant = 'mute'; p.eyes = 'wide';
    await animate(500, g, t => { me.rot = 0.035 * t * Math.sin(clockNow() / 19); });
    me.rot = 0;
    // It holds the jar to its mouth, and in it goes.
    const mouth = () => ({ x: me.x + 0.5 * s, y: me.y - me.jump - 2 * s });
    let m = 0;
    jar = jarProp(me, () => { const a = mouth(), b = spotX(); return { x: lerp(a.x, b.x, m), y: lerp(a.y, b.y, m) - 4 * 5 * s * m * (1 - m) }; });
    p.variant = 'loud'; p.pace = 4;
    let next = 0;
    await animate(1500, g, t => {
      jar.full = t; jar.shake = t * 0.8; me.rot = 0.03 * Math.sin(clockNow() / 21);
      if (clockNow() > next) { next = clockNow() + 45; const q = mouthOf(me); fx.emit({ kind: 'square', x: q.x + rand(-3, 3) * s, y: q.y, vx: 0, vy: 9 * s, life: 260, size: rand(0.5, 1), color: IN[Math.floor(rand(0, 4))], fade: 0.6 }); }
    });
    me.rot = 0; p.pace = 1;
    // The lid, three turns, and it's quiet.
    p.variant = 'calm'; p.eyes = 'down';
    jar.open = false;
    await animate(200, g, t => { jar.lid = 5 * (1 - t); });
    jar.lid = 0;
    for (let k = 0; k < 3; k++) await animate(150, g, t => { jar.turn = 0.16 * Math.sin(t * Math.PI); });
    jar.turn = 0;
    await animate(480, g, t => { m = easeInOut(t); jar.shake = 0.3; });
    m = 1;
    p.eyes = 'closed'; p.variant = 'calm';
    await wait(650, g);
    p.eyes = dir > 0 ? 'right' : 'left';
    if (F) {
      // What's in there?
      F.pose.eyes = side > 0 ? 'left' : 'right';
      await wait(600, g);
      p.eyes = 'wide';
      const f0 = footing(F), gap = Math.abs(F.x - spotX().x) - (F.shapes.normal.bw / 2) * F.s - (WIDE / 2 + 1) * s;
      if (gap > 0) for (let k = 0; k < 2; k++) await animate(230, g, t => { f0.by(away * gap * (k + easeInOut(t)) / 2); F.jump = 1.8 * F.s * 4 * t * (1 - t); });
      F.jump = 0; F.pose.eyes = 'down';
      await wait(500, g);
      await animate(420, g, t => { F.rotAround = 'feet'; F.rot = -side * 0.14 * Math.sin(t * Math.PI / 2); jar.turn = 0.2 * Math.sin(t * 9); });
    } else {
      // It rattles.
      for (const [ms, k] of [[500, 0.3], [600, 0.7], [700, 1.4]]) { p.eyes = k > 1 ? 'wide' : dir > 0 ? 'right' : 'left'; await animate(ms, g, () => { jar.shake = k; }); jar.shake = 0.1; await wait(240, g); }
      p.variant = 'mute';
      await wait(300, g);
    }
    // Out it comes, all of it.
    const from = () => { const q = spotX(); return { x: q.x, y: q.y - TALL * s }; }, foot = F ? footing(F) : footing(me), who = F || me, gone = F ? side : -dir;
    jar.open = true;
    sky = skyProp(me, { at: from, wide: 20, tall: 15 });
    rings = ringsProp(me, { from });
    who.pose.eyes = F ? 'closed' : 'wide'; if (!F) p.variant = 'loud';
    const t0 = clockNow();
    let held = 0;
    await animate(1500, g, t => {
      const gust = clamp(Math.min(t * 9, (1 - t) * 5), 0, 1);
      held = Math.max(held, gust);
      jar.full = 1 - t; jar.shake = gust; sky.big = Math.min(1, t * 5); sky.fast = 1 + 4 * gust;
      const k = (clockNow() - t0) / 1000; jar.lid = Math.max(0, 40 * k - 34 * k * k); jar.turn = k * 9;
      blow(who, foot, gone, held, { far: FAR, lean: 0.7 });
    });
    rings.on = false; jar.lid = 0; jar.shake = 0; jar.full = 0;
    skyTo(g, sky, 0, 700).catch(() => {});
    if (F) { p.variant = 'mute'; p.eyes = dir > 0 ? 'right' : 'left'; F.pose.eyes = 'wide'; } else { p.variant = 'mute'; }
    await wait(1100, g);
    // Swinging back, and the jar is empty.
    await animate(620, g, t => { askew(who, gone * 0.7 * Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2); });
    askew(who, 0);
    if (F) F.pose.eyes = side > 0 ? 'left' : 'right';
    await wait(300, g);
    p.variant = 'calm'; p.eyes = 'center';
    await animate(420, g, t => { jar.alpha = 1 - t; if (!F) foot.by(gone * FAR * me.s * (1 - easeOut(t))); });
  } finally {
    for (const o of [jar, sky, rings]) if (o) props.delete(o);
    if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0 }); Object.assign(p, { variant: null, eyes: 'center', pace: 1 }); }
    if (F && isCurrent(fF)) { Object.assign(F, { rot: 0, jump: 0 }); F.pose.eyes = 'center'; }
  }
}

// Whether the jar goes between the two, and there's room behind the friend.
function between(me, o) {
  const base = baseOf(o.anchor), q = base.geom(), side = Math.sign(o.x - me.x) || 1, gap = Math.abs(o.x - me.x) - (me.shapes.normal.bw / 2) * me.s - (o.shapes.normal.bw / 2) * o.s;
  if (!q || q.at || gap < (WIDE + 3) * me.s) return false;
  const end = o.x + side * (o.shapes.normal.bw / 2 + 5) * o.s;
  return end >= q.x1 && end <= (base === FLOOR ? castleLeft() : q.x2);
}

export default {
  label: 'Screams in jar',
  size: 'big',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor || !baseOf(me.anchor).geom()) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    const F = due && cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s && between(me, o)).sort((a, b) => off(a) - off(b))[0];
    if (F && hooks.playWith?.(me, [F], bottled)) { me.metAt = clockNow(); return; }     // together from here
    await bottled([g]);
  },
};
