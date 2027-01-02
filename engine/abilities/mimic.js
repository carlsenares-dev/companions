// Being someone's shadow (Dusk). It slinks up behind a friend, comes up out of the ground in the
// friend's outline, hat and all, with its own two pale eyes in it, and does what the friend does,
// half a beat late: a look, a hop, a turn. When the friend looks round at it, it shuts its eyes, and
// it's an ordinary shadow. The friend turns away, and the eyes are open again. So the friend goes
// down as if to hop, and doesn't. The shadow does. Caught!
//
// With nobody about, it's nobody's shadow for a moment: it looks around for someone, up at where
// they'd be, and settles down again.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has
// (a hop, a turn, a stretch, its eyes). shadowing() is the meeting with both run tokens (Dusk's first).

import { clockNow } from '../clock.js';
import { wait, animate, chance, Cancelled, stoppable, isCurrent, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, reachOf } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { recipient } from './recipient.js';
import { free, sameSurface } from './company.js';
import { outlineOf, eyesAt, lookNow, sized } from './shadowcast.js';

const AGAIN = 2.5 * 60000;       // a friend at most once in this long (ms), at normal activity
const NEAR = 140;                // how far away a friend can be for it (its pixels)
const LATE = 330;                // half a beat, ms
const LOOK = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

// The place on someone's surface where they stand, `off` screen pixels along from there; or null.
export function underneath(o, off = 0) {
  const base = o.anchor && baseOf(o.anchor), q = base?.geom();
  return q ? { ledge: base, dx: o.x + off - q.x1, rest: 'stand' } : null;
}

// How far beside someone their shadow falls, and where it lies down before it slides in there.
const fallsAt = o => Math.round(Math.max(6, o.shapes.normal.bw * 0.62)) * o.s;
const nextTo = (me, o) => (o.shapes.normal.bw / 2 + 2) * o.s + (me.shapes.normal.bw / 2) * me.s;

// Flat on the ground, or up again.
export async function lieFlat(g) {
  const me = g.me, { bw, bh } = me.shapes.normal;
  setShape(me, 'normal', 'front');
  me.view = 'front';
  await animate(160, g, t => sized(me, bw, bh - 3 * t));
  me.pose.variant = 'flat';
  sized(me, bw, bh);
}
export async function getUp(g) {
  const me = g.me, { bw, bh } = me.shapes.normal;
  me.pose.variant = null;
  await animate(200, g, t => sized(me, bw, bh - 3 + 3 * easeOut(t)));
}

// Its eyes in the part of the outline you can see: where the friend would hide them both (their one
// eye is on the far side, or in the middle of a wide body), they peek out beside them.
function peek(me, who, side, spots) {
  const past = ([x]) => side * (x - who.x) - (reachOf(who) * who.s + 1.5 * me.s);      // how far outside of the friend, screen pixels
  const best = spots && Math.max(...spots.map(past));
  return best < 0 ? spots.map(([x, y]) => [x - side * best, y]) : spots;
}

// Its body gone into someone's outline: on stage it's drawn behind them, half a beat late.
// { k: how much of it has risen, eyes: 0..1 open, frozen: a look to keep, jump: a hop of its own,
// side: which side of them it falls to }.
export function shadowOf(me, who, side) {
  const past = [];
  const prop = { kind: 'shadowOf', owner: me, k: 0, eyes: 1, frozen: null, jump: 0, look: null, side, draw(now) {
    past.push(lookNow(who, now));
    while (past.length > 1 && past[1].at <= now - LATE) past.shift();
    const was = prop.frozen || past[0], dx = prop.side * fallsAt(who);
    const spots = outlineOf(me, who, { ...was, jump: was.jump + prop.jump * who.s }, now, { dx, k: prop.k });
    const [ex, ey] = LOOK[prop.look || was.pose.eyes] || [0, 0];
    eyesAt(me, peek(me, who, prop.side, spots), { open: prop.eyes * (who.shapes.normal.bh * who.s < 7 * me.s ? 0.67 : 1), dx: ex, dy: ey });   // (smaller in someone tiny)
  } };
  prop.freeze = () => { prop.frozen = past[0] || lookNow(who, clockNow()); };
  props.add(prop);
  return prop;
}

// It goes over beside a friend (`side` of them), lies down flat, slides in behind them and comes up
// in their outline. Returns the shadow, or null when the friend is gone.
export async function slipIn(g, who, side) {
  const here = recipient(who), me = g.me, spot = underneath(who, side * nextTo(me, who));
  if (!spot || !me.anchor) return null;
  await travelTo(spot, g);
  const gone = () => !here() || !sameSurface(me, who);
  if (gone()) return null;
  await lieFlat(g);
  await wait(200, g);
  if (gone()) { await getUp(g); return null; }
  await slideTo(g, () => gone() ? me.x : who.x + side * fallsAt(who), 260);
  if (gone()) { await getUp(g); return null; }
  const shadow = shadowOf(me, who, side);
  me.alpha = 0;
  try { await animate(500, stoppable(g, gone), t => { shadow.k = easeOut(t); }); }
  catch (e) {
    props.delete(shadow);
    if (!isCurrent(g) || !(e instanceof Cancelled)) throw e;
    me.alpha = 1;
    await getUp(g);
    return null;
  }
  return shadow;
}
// ... and down again, flat, out beside them, and itself once more.
export async function slipOut(g, who, shadow) {
  // Beside where they are now, on the window as it is by then: they may leave, and it may be moved.
  const me = g.me, base = me.anchor && baseOf(me.anchor), left = () => base?.geom()?.x1 ?? 0;
  const x = who.x + shadow.side * nextTo(me, who) - left();
  await animate(380, g, t => { shadow.k = 1 - easeInOut(t); });
  props.delete(shadow);
  me.alpha = 1;
  await slideTo(g, () => left() + x, 260);
  await getUp(g);
}
// Flat along the ground, by its hand: where it lies now is its place from then on.
async function slideTo(g, to, ms) {
  const me = g.me, base = me.anchor && baseOf(me.anchor), x0 = me.x;
  me.moving = true;
  try { await animate(ms, g, t => { me.x = x0 + (to() - x0) * easeInOut(t); }); }
  finally {
    const q = base?.geom();
    if (isCurrent(g)) me.moving = false;
    if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
  }
}

// The side of someone with room for their shadow, and for Dusk beside them.
export function sideOf(me, who, side) {
  const base = who.anchor && baseOf(who.anchor), q = base?.geom(), far = nextTo(me, who) + (me.shapes.normal.bw / 2) * me.s;
  if (!q) return side;
  const fits = d => who.x + d * far > q.x1 && who.x + d * far < (base === FLOOR ? castleLeft() : q.x2);
  return fits(side) || !fits(-side) ? side : -side;
}

export async function shadowing([gD, gF]) {
  const me = gD.me, F = gF.me, p = me.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const side = sideOf(me, F, Math.sign(me.x - F.x) || 1), look = side > 0 ? 'right' : 'left', off = side > 0 ? 'left' : 'right';
  let shadow = null;
  try {
    F.pose.eyes = off;
    shadow = await slipIn(gD, F, side);
    if (!shadow) return;
    F.pose.eyes = 'center';
    await wait(650, gF);
    // Whatever the friend does, it does.
    F.pose.eyes = off; await wait(620, gF);
    F.pose.eyes = 'up'; await wait(520, gF);
    F.pose.eyes = 'center';
    await happyHop(gF, 1);
    await wait(600, gF);
    // Was there something? It looks round.
    setShape(F, 'side', 'side', side);
    F.pose.eyes = 'center';
    await wait(170, gF);
    shadow.freeze();
    await animate(120, gD, t => { shadow.eyes = 1 - t; });
    shadow.eyes = 0;
    await wait(1100, gF);
    F.pose.eyes = 'down'; await wait(450, gF);
    setShape(F, 'normal', 'front');
    F.pose.eyes = off;
    await wait(420, gF);
    shadow.frozen = null;
    await animate(160, gD, t => { shadow.eyes = t; });
    shadow.look = off;
    await wait(700, gF);
    shadow.look = null;
    // Once more, to be sure: it goes down, and doesn't hop.
    F.pose.eyes = look;
    pulse(F, 'squash');
    await wait(330, gF);
    shadow.freeze(); shadow.look = 'center';
    await animate(420, gD, t => { shadow.jump = 4 * 7 * t * (1 - t); });
    shadow.jump = 0;
    shadow.eyes = 1.4; shadow.look = off;
    await wait(300, gD);
    F.pose.eyes = 'wide';
    await say(gF, 'Got you!', 900);
    // Down it goes, and there it is, itself again.
    await slipOut(gD, F, shadow);
    shadow = null;
    p.eyes = off; F.pose.eyes = look;
    await wait(500, gF);
    if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    await happyHop(gF, 1);
    await wait(400, gF);
    // And off it slinks, a little way.
    const from = me.anchor && baseOf(me.anchor), q = from?.geom();
    if (q) {
      const x = me.x + side * 18 * me.s, end = from === FLOOR ? castleLeft() : q.x2;
      if (x > q.x1 + 10 * me.s && x < end - 10 * me.s) await travelTo({ ledge: from, dx: x - q.x1, rest: 'stand' }, gD, 'walk');
    }
  } finally {
    if (shadow) props.delete(shadow);
    if (isCurrent(gD)) { me.alpha = 1; Object.assign(p, { variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); }
    if (isCurrent(gF)) { F.pose.eyes = 'center'; setShape(F, 'normal', 'front'); }
  }
}

// Nobody's shadow: it lies flat, looks left and right for whoever it belongs to, looks up at nobody.
async function nobodys(g) {
  const me = g.me, p = me.pose;
  try {
    await lieFlat(g);
    p.eyes = 'closed'; await wait(700, g);
    p.eyes = 'center'; await wait(600, g);
    await getUp(g);
    for (const e of ['left', 'right']) { p.eyes = e; await wait(550, g); }
    p.eyes = 'up'; await wait(1000, g);
    p.eyes = 'closed'; await wait(350, g);
  } finally { if (isCurrent(g)) { Object.assign(p, { variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); } }
}

export default {
  label: 'Copies friends',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.shadowedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], shadowing)) { me.shadowedAt = clockNow(); return; }   // together from here
    await nobodys(g);
  },
};
