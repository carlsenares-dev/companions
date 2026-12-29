// The berry that always rolls away (Koro): a red berry drops down in front of it. It stretches its
// neck down, opens wide... and the berry rolls off, just out of reach. After it, at a trot; snap, and
// off it rolls again. Then either it makes a lunge, the berry shoots up and lands on its head, where
// it can't see it (it looks left, it looks right; the berry drops off behind it and rolls away), or
// it sneaks up very, very slowly, and for once gets it.
//
// With a friend about, the friend comes over and stands in the berry's way: it stops at the friend's
// feet, a nudge sends it back, and it rolls right up to the hungry one. That's how it gets one: they
// share a heart over it.
//
// It needs a "neck" in its design's side view (its head goes down to the ground), "mouth" there, and
// the side look "snap" (its mouth open).

import { modeOf } from '../modes.js';
import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { wait, animate, lerp, rand, chance, clamp, easeOut, easeInOut } from '../core.js';
import { cast, setShape } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { bobWalk } from './patter.js';
import { free, sameSurface } from './company.js';
import { cellPoint } from './heads.js';
import { headTop } from './ontop.js';

const AGAIN = 3 * 60000;         // a friend helps at most once in this long (ms), at normal activity
const MARGIN = 9;                // it keeps this far from its surface's ends (its pixels)
const RUN = 11;                  // how far the berry rolls off each time
const STAGE = 36;                // the way to a friend: how far off the friend stands
const RED = '#DB2B36', DARK = '#A3162A', SHINE = '#FFB3A6', STALK = '#5C8A35';
const CRUMBS = [RED, DARK, '#FF7F78', STALK];

// ---------- the berry ----------
// A round berry, four pixels across, its (0, 0) at the middle of its foot. Its shine goes round as it
// rolls (turn: a quarter for every step). Its stalk shows while the shine is on top.
const ROUND = [[-1, -4], [0, -4], [-2, -3], [-1, -3], [0, -3], [1, -3], [-2, -2], [-1, -2], [0, -2], [1, -2], [-1, -1], [0, -1]];
const SPOTS = [[-1, -3], [0, -3], [0, -2], [-1, -2]];
function berryPx(turn) {
  const [sc, sr] = SPOTS[((turn % 4) + 4) % 4];
  return ROUND.map(([c, r]) => [c, r, c === sc && r === sr ? SHINE : r >= -1 || c === 1 ? DARK : RED]).concat(turn % 4 ? [] : [[0, -5, STALK]]);
}

// On a surface at screen x, `up` of its pixels above it. It stays on the surface when that moves
// (stage.js puts it at `dx` along `ledge`); at(q) gives it a place in the air of its own instead.
function berryProp(me, ledge, x) {
  const s = me.s, berry = { kind: 'berry', owner: me, ledge, dx: x - ledge.geom().x1, x, y: ledge.geom().y, up: 0, rolled: 0, air: null, alpha: 1 };
  berry.drawFront = now => {
    const q = berry.air?.() || berry;
    blit(berryPx(Math.floor(berry.rolled / 2.5)), q.x, q.y - berry.up * s, s, now, null);
  };
  props.add(berry);
  return berry;
}

// Where it is on screen right now (its surface may have moved since it was drawn).
const berryX = berry => (berry.ledge.geom()?.x1 ?? berry.x - berry.dx) + berry.dx;

// It rolls on by `far` of its owner's pixels (less than 0: to the left), slowing down.
async function roll(g, berry, far, ms, ease = easeOut) {
  const s = berry.owner.s, dx0 = berry.dx, r0 = berry.rolled;
  await animate(ms, g, t => { berry.dx = dx0 + far * s * ease(t); berry.rolled = r0 + far * ease(t); });
}

// It drops in from above and bounces twice.
async function dropIn(g, berry) {
  for (const [from, to, high, ms] of [[16, 0, 0, 300], [0, 0, 5, 260], [0, 0, 2, 170]]) {
    await animate(ms, g, t => { berry.up = from ? from * (1 - t * t) : to + 4 * high * t * (1 - t); });
  }
  berry.up = 0;
}

// ---------- the hungry one ----------
const face = (me, dir) => { setShape(me, 'side', 'side', dir); me.pose.eyes = dir > 0 ? 'right' : 'left'; };
const nod = (g, to, ms, ease = easeInOut) => { const p = g.me.pose, from = p.nod; return animate(ms, g, t => { p.nod = lerp(from, to, ease(t)); }); };
// How far in front of its middle its mouth comes down to the ground (its pixels).
const REACH = 7;

// The ends it may walk to on its surface, on screen.
function ends(me) {
  const base = baseOf(me.anchor), q = base.geom();
  return q && { base, lo: q.x1 + MARGIN * me.s, hi: (base === FLOOR ? castleLeft() : q.x2) - MARGIN * me.s };
}

// Along its surface to x, at a trot, staying side-on. Its spot goes with it.
async function trot(g, x, rise = 1) {
  const me = g.me, base = baseOf(me.anchor);
  me.moving = true;
  try { await bobWalk(base, x, g, { stayTurned: true }, rise); }
  finally {
    const q = base.geom();
    if (q && me.anchor) me.anchor = { ...me.anchor, ledge: base, dx: me.x - q.x1 };
    me.moving = false;
  }
}

// Its head down and a bite at it: the berry rolls off (or not: `gets`) as its mouth comes down.
async function bite(g, berry, dir, { far = RUN, gets = false, ms = 380 } = {}) {
  const me = g.me, p = me.pose;
  await nod(g, 0.72, ms);
  await wait(200, g);
  p.variant = 'snap';
  await wait(120, g);
  const off = gets ? null : roll(g, berry, dir * far, 620);
  off?.catch(() => {});
  await nod(g, 1, 90);
  p.variant = null;
  await off;
}

// Got it: it lifts its head with the berry in its mouth, tosses it back and chews.
async function eat(g, berry) {
  const me = g.me, p = me.pose, s = me.s;
  const mouth = () => cellPoint(me, me.design.body.side.mouth);
  props.delete(berry);
  await nod(g, 0, 300);
  p.eyes = 'closed';
  for (let k = 0; k < 4; k++) {
    p.variant = 'snap'; await wait(90, g);
    p.variant = null;
    const m = mouth();
    fx.burst(m.x, m.y, s, CRUMBS, 4, 5, 60, 380);
    await wait(130, g);
  }
}

// ---------- on its own ----------
async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, way = me.anchor && ends(me);
  if (!way || way.hi < way.lo) return;
  // The way with more room, and how many times the berry can roll off.
  const dir = way.hi - me.x > me.x - way.lo ? 1 : -1, room = (dir > 0 ? way.hi - me.x : me.x - way.lo) / s;
  const times = clamp(Math.floor(room / RUN), 0, 2);
  p.eyes = 'up';
  const berry = berryProp(me, way.base, me.x + dir * (REACH + 1) * s);
  try {
    await dropIn(g, berry);
    p.eyes = 'wide';
    face(me, dir);
    await wait(380, g);
    for (let k = 0; k < times; k++) {
      await bite(g, berry, dir);
      p.eyes = 'wide';
      await nod(g, 0, 240);
      await wait(260, g);
      await trot(g, clamp(berryX(berry) - dir * (REACH + 1) * s, way.lo, way.hi));
      face(me, dir);
    }
    if (chance(0.7)) await onItsHead(g, berry, dir); else await sneak(g, berry, dir);
  } finally {
    props.delete(berry);
    Object.assign(p, { nod: 0, variant: null, eyes: 'center' });
  }
  setShape(me, 'normal', 'front');
  await wait(250, g);
}

// A lunge: the berry shoots up from under its nose and comes down on its head, where it sits. Where
// did it go? Then it drops off behind and rolls away.
async function onItsHead(g, berry, dir) {
  const me = g.me, p = me.pose, s = me.s;
  await nod(g, 0.6, 260);
  await wait(320, g);
  p.variant = 'snap';
  const from = { x: berryX(berry), y: me.y }, spin = berry.rolled, q = { ...from };
  berry.air = () => q;
  const up = animate(720, g, t => {
    const to = headTop(me);
    q.x = lerp(from.x, to.x, t); q.y = lerp(from.y, to.y, t) - 4 * 10 * s * t * (1 - t);
    berry.rolled = spin - dir * 14 * t;
  });
  up.catch(() => {});
  await nod(g, 1, 90);
  p.variant = null;
  fx.burst(me.x + dir * REACH * s, me.y - s, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 10, 260);
  await nod(g, 0, 260);
  await up;
  berry.rolled = 0;
  berry.air = () => { const to = headTop(me); return { x: to.x, y: to.y }; };
  // It looks for it: ahead, behind, at you.
  await wait(350, g);
  await nod(g, 0.45, 260);
  await wait(420, g);
  await nod(g, 0, 220);
  setShape(me, 'normal', 'front');
  p.eyes = 'center';
  await wait(380, g);
  for (const e of ['left', 'right']) { p.eyes = e; await wait(420, g); }
  p.eyes = 'center';
  p.variant = 'apart';
  await wait(700, g);
  // Off it drops, behind it, and rolls away.
  const top = headTop(me), base = baseOf(me.anchor).geom(), at = { ...top };
  berry.air = () => at;
  if (!base) return;
  const land = me.x - dir * 7 * s;
  await animate(420, g, t => { at.x = lerp(top.x, land, t); at.y = lerp(top.y, base.y, t * t) - 4 * 3 * s * t * (1 - t); berry.rolled = -dir * 8 * t; });
  berry.dx = land - base.x1; berry.air = null;
  p.variant = null;
  p.eyes = dir > 0 ? 'left' : 'right';
  await animate(900, g, t => { berry.dx = land - base.x1 - dir * 14 * s * t; berry.rolled = -dir * (8 + 14 * t); berry.alpha = 1; });
  await wait(200, g);
  p.eyes = 'closed';                                       // a sigh
  setShape(me, 'squash');
  await wait(520, g);
}

// Very slowly, so it won't notice... got it.
async function sneak(g, berry, dir) {
  const me = g.me, p = me.pose, s = me.s;
  for (const to of [0.25, 0.5, 0.75]) { await nod(g, to, 420); p.eyes = 'left'; await wait(140, g); p.eyes = 'right'; await wait(140, g); }
  p.eyes = 'wide';
  await bite(g, berry, dir, { gets: true, ms: 120 });
  await eat(g, berry);
  fx.heart(me.x, headTop(me).y - 2 * s, s);
  await wait(500, g);
}

// ---------- with a friend ----------
// The whole scene, with both run tokens. (Exported for the gallery's strip of it.)
function stageSide(me, friend) {
  const s = me.s;
  const way = me.anchor && ends(me);
  if (!way) return null;
  // The friend stands in its way, on the side it's on if there's room there.
  const side = Math.sign(friend.x - me.x) || 1, fits = d => (d > 0 ? way.hi - me.x : me.x - way.lo) >= STAGE * s;
  const dir = fits(side) ? side : fits(-side) ? -side : 0;
  return dir && canMakeRoom([me, friend, { x: me.x + dir * STAGE * s, y: me.y }], 12 * s) ? { way, dir } : null;
}

export async function stopped([g, f]) {
  const me = g.me, friend = f.me, p = me.pose, s = me.s;
  standHere(me); standHere(friend);
  const stage = stageSide(me, friend);
  if (!stage) return alone(g);
  const { way, dir } = stage;
  if (hooks.makeRoom?.([me, friend, { x: me.x + dir * STAGE * s, y: me.y }], 12 * s) === false) return;
  p.eyes = dir > 0 ? 'right' : 'left';
  await travelTo({ ledge: way.base, dx: me.x + dir * STAGE * s - way.base.geom().x1, rest: 'stand' }, f);
  if (!sameSurface(me, friend)) return alone(g);           // (it couldn't get there)
  friend.pose.eyes = dir > 0 ? 'left' : 'right';
  const berry = berryProp(me, way.base, me.x + dir * (REACH + 1) * s);
  try {
    await dropIn(g, berry);
    p.eyes = 'wide';
    face(me, dir);
    await wait(300, g);
    // Off it rolls, and stops at the friend's feet.
    const gap = () => (dir * (friend.x - berryX(berry))) / s - friend.shape.bw / 2 - 1;
    await bite(g, berry, dir, { far: Math.max(4, gap()) });
    await nod(g, 0, 260);
    setShape(friend, 'squash');
    await wait(120, g);
    setShape(friend, 'normal');
    friend.pose.eyes = 'down';
    await wait(500, g);
    // The friend looks at it, looks at the hungry one, and nudges it back.
    friend.pose.eyes = dir > 0 ? 'left' : 'right';
    await wait(420, g);
    const x0 = friend.x, back = -(dir * (berryX(berry) - me.x) / s - REACH) * dir;
    const push = roll(g, berry, back, 1000);
    push.catch(() => {});
    friend.moving = true;
    try { await animate(240, g, t => { friend.x = x0 - dir * 3 * s * Math.sin(Math.PI * t); }); } finally { friend.moving = false; }
    p.eyes = 'wide';
    await push;
    // It can't believe it. Then it eats it.
    await wait(420, g);
    await bite(g, berry, dir, { gets: true });
    await eat(g, berry);
    for (const o of [me, friend]) fx.heart(o.x, (o.bbox?.t ?? o.y - 20 * o.s) - 2 * o.s, o.s);
    p.eyes = dir > 0 ? 'right' : 'left';
    await happyHop(f, 1);
    await wait(500, g);
  } finally {
    props.delete(berry);
    Object.assign(p, { nod: 0, variant: null, eyes: 'center' });
    friend.pose.eyes = 'center';
  }
  setShape(me, 'normal', 'front');
  await wait(300, g);
}

export default {
  label: 'Chases berry',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    if (!me.design.body.side?.neck) return;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to, whenever there is one.
    const due = !me.idle || clockNow() - (me.berryAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (friend && (!modeOf(me) || stageSide(me, friend)) && hooks.playWith?.(me, [friend], stopped)) { me.berryAt = clockNow(); return; }   // together from here
    await alone(g);
  },
};
