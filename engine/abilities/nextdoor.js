// It goes and stands next to somebody, and over the friend's head a tile turns over: 1. That's how many mines are next to them. It rolls
// off a little: nothing. It comes back: 1. The friend looks at it. Then the friend sticks a flag on its head, to be on the safe side.
//
// With nobody about there's a tile over its own head, and nothing on it: no mines next to it, nobody at all. So it has an even smaller
// one come up. Now it says 1. For a while.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. neighbors() is the
// scene with every run token, its own first, for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, easeOut, easeInOut, isCurrent } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { goAlong } from './goalong.js';
import { roomBeside } from './roombeside.js';
import { drawTile, drawSmall, flagProp, plant, onHead } from './tiles.js';
import { kaboom } from './kaboom.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 80;                 // how far off a friend may stand (its pixels)
const HALF = 7.5, GAP = 2, OFF = 16;   // half of it, how close it stands, and how far it rolls off (its pixels)
const FLIP = 280;

// A tile that floats over somebody's head and tells how many mines are next to them: count() says it, every frame.
function counter(me, who, count) {
  const o = { kind: 'counter', owner: me, show: 0, alpha: 1, n: null, t0: 0 };
  o.drawFront = now => {
    const s = me.s, ctx = env.ctx, b = who.bbox;
    if (!b || o.show <= 0) return;
    let turn = o.n === null ? 0 : 1;
    if (o.show >= 1 && !o.t0 && o.n !== count()) { o.t0 = now; o.to = count(); o.from = o.n; }
    if (o.t0) {
      const t = (now - o.t0) / FLIP;
      if (t >= 1) { o.n = o.to; o.t0 = 0; turn = 1; }
      else { turn = o.from === null ? t : t < 0.5 ? 1 - t : t; if (t >= 0.5) o.n = o.to; }
    }
    ctx.save();
    ctx.translate(Math.round(who.x), Math.round(b.t - 2.5 * s + 0.6 * s * Math.sin(now / 300))); ctx.scale(o.show, o.show);
    drawTile(ctx, s, { turn, n: o.n || 0, now });
    ctx.restore();
  };
  props.add(o);
  return o;
}
const pop = (g, o, to, ms = 240) => { const a = o.show; return animate(ms, g, t => { o.show = a + (to - a) * (to > a ? easeOut(t) * (1 + 0.25 * Math.sin(t * Math.PI)) : t); }).then(() => { o.show = to; }); };

const besideX = (me, F, side, off = 0) => F.x + side * (F.shapes.normal.bw / 2 * F.s + (GAP + HALF + off) * me.s);
function room(me, F) {
  const base = baseOf(F.anchor), q = base.geom(), side = Math.sign(me.x - F.x) || 1;
  if (!q || q.at) return false;
  const end = besideX(me, F, side, OFF) + side * HALF * me.s;
  return end >= q.x1 && end <= (base === FLOOR ? castleLeft() : q.x2);
}

export async function neighbors([g, fF]) {
  const me = g.me, F = fF.me, p = me.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const base = baseOf(F.anchor), side = Math.sign(me.x - F.x) || 1, there = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right';
  let tile = null, flag = null;
  try {
    F.pose.eyes = there;
    await goAlong(g, base, besideX(me, F, side));
    p.eyes = back; await wait(300, g);
    const near = () => (Math.abs(me.x - F.x) < Math.abs(besideX(me, F, side, OFF / 2) - F.x) ? 1 : 0);
    tile = counter(me, F, near);
    await pop(g, tile, 1);
    F.pose.eyes = 'up'; await wait(950, g);
    // It has nothing to do with that.
    F.pose.eyes = back; await wait(380, g); F.pose.eyes = there; p.eyes = there; p.variant = 'oh'; await wait(620, g);
    F.pose.eyes = 'center'; p.variant = null;
    await goAlong(g, base, besideX(me, F, side, OFF));
    F.pose.eyes = 'up'; await wait(620, g);
    p.eyes = back;
    F.pose.eyes = there; await wait(420, g);
    await goAlong(g, base, besideX(me, F, side));
    F.pose.eyes = 'up'; await wait(620, g);
    F.pose.eyes = 'down'; await wait(200, g);
    // Aha.
    F.pose.eyes = there; p.eyes = there; await wait(420, g);
    flag = flagProp(me, () => ({ x: F.x + side * 3 * F.s, y: F.y - 6 * F.s }));
    await plant(g, flag, () => onHead(me), { high: 10 });
    pulse(me, 'squash');
    p.eyes = 'up'; p.variant = 'oh'; await wait(480, g);
    p.variant = 'blush'; p.eyes = back;
    F.pose.eyes = 'closed'; for (let k = 0; k < 2; k++) await animate(280, g, t => { F.jump = 4 * F.s * 4 * t * (1 - t); });
    F.jump = 0; F.pose.eyes = there;
    await wait(500, g);
    await pop(g, tile, 0, 160);
    props.delete(tile); tile = null; F.pose.eyes = 'center';
    p.eyes = 'up'; await wait(800, g);
    // It shakes it off again.
    p.eyes = 'closed'; p.variant = 'grin'; me.rotAround = 'feet';
    const away = side;
    let x = 0;
    await animate(520, g, t => { me.rot = 0.11 * Math.sin(t * 26) * (1 - t); if (t > 0.35) { x = (t - 0.35) / 0.65; flag.rot = away * 1.5 * x; const q = onHead(me); flag.at = () => ({ x: q.x + away * 9 * s * x, y: q.y + (me.y - q.y) * x * x }); } });
    me.rot = 0; await animate(200, g, t => { flag.alpha = 1 - t; });
    p.eyes = 'center'; await wait(260, g);
  } finally {
    for (const o of [tile, flag]) if (o) props.delete(o);
    if (isCurrent(g)) { me.rot = 0; Object.assign(p, { variant: null, eyes: 'center' }); }
    if (isCurrent(fF)) { F.jump = 0; F.pose.eyes = 'center'; }
  }
}

async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, place = roomBeside(me, 8, { gap: 2 });
  if (!place) return;
  let tile = null, small = null, bang = null;
  const at = () => { const q = place.ledge.geom(); return q ? { x: q.x1 + place.dx, y: q.y } : { x: me.x, y: me.y }; }, there = place.side > 0 ? 'right' : 'left';
  try {
    setShape(me, 'normal', 'front');
    tile = counter(me, me, () => (small && small.up >= 1 ? 1 : 0));
    p.eyes = 'up'; await pop(g, tile, 1);
    await wait(900, g);
    p.eyes = 'left'; await wait(420, g); p.eyes = 'right'; await wait(420, g);
    p.variant = 'asleep'; p.eyes = 'down'; await wait(850, g);
    // An idea.
    p.variant = null; p.eyes = there; await wait(240, g);
    small = { kind: 'smallmine', owner: me, up: 0, hop: 0, alpha: 1, drawFront(now) {
      const q = at(), ctx = env.ctx; ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, q.y + 1e5); ctx.clip();
      drawSmall(q.x - s / 2, q.y + ((1 - small.up) * 7 - small.hop) * s, s, now); ctx.restore();
    } };
    props.add(small); fx.puff(at().x, at().y, s);
    await animate(380, g, t => { small.up = easeInOut(t); }); small.up = 1;
    p.eyes = 'up'; await wait(520, g);
    p.variant = 'grin';
    for (let k = 0; k < 3; k++) await animate(300, g, t => { me.jump = 4 * s * 4 * t * (1 - t); small.hop = 3 * 4 * clamp(t * 1.2 - 0.2, 0, 1) * (1 - clamp(t * 1.2 - 0.2, 0, 1)); });
    me.jump = 0; p.eyes = there; await wait(700, g);
    // Oh.
    await animate(420, g, t => { small.hop = 0.6 * Math.abs(Math.sin(t * 30)); }); p.eyes = 'wide'; p.variant = 'oh';
    const q = at();
    small.up = 0; props.delete(small);
    bang = kaboom(me, () => ({ x: q.x, y: q.y - 3 * s }), { size: 9 });
    pulse(me, 'squash');
    await wait(620, g);
    p.eyes = 'up'; await wait(520, g);
    p.variant = 'blush'; p.eyes = 'down'; await wait(650, g);
    await pop(g, tile, 0, 160);
  } finally {
    for (const o of [tile, small, bang]) if (o) props.delete(o);
    if (isCurrent(g)) { me.jump = 0; Object.assign(p, { variant: null, eyes: 'center' }); }
  }
}

export default {
  label: 'Counts mines',
  size: ['big', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    const q = me.anchor && baseOf(me.anchor).geom();
    if (!q || q.at) return;
    // A friend only now and then (as the screen's pace for getting together says); asked to (a Show me), whenever there is one.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    const F = due && cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s && room(me, o)).sort((a, b) => off(a) - off(b))[0];
    if (F && hooks.playWith?.(me, [F], neighbors)) { me.metAt = clockNow(); return; }     // together from here
    await alone(g);
  },
};
