// Leading a friend to honey, what honeyguides are known for (Hannah): she knows where the bees live,
// but she can't get the nest open, so she fetches someone who can. "This way!" she calls, and a friend
// comes over. She flits ahead, looks back and waits, and calls again when it dawdles. Then she sits
// down on top of a hollow stump and spreads her wings: "Honey!" The friend takes out the comb and
// eats it, and the wax is for her.
//
// With the bee on screen she leads the bee, all the way and just as proudly, and the bee looks at the
// nest and says "That's mine." It shares anyway.
//
// With nobody about she calls you. She sits on the stump, looks at the honey, looks at you, tries it
// with her beak (tok, tok), and in the end one drop runs out by itself.
//
// lead() is the whole walk, with both run tokens (hers first), for the gallery.

import { modeOf } from '../modes.js';
import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { may, wait, animate, isCurrent, lerp, clamp, chance, easeInOut } from '../core.js';
import { cast, setShape, pulse, pointOf, restOnScreen } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say, speak } from '../speech.js';
import { blit } from '../pixels.js';
import { NOTES } from '../props.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { moreRoom } from './moreroom.js';
import { chirp, offTheGround, bounding } from './flitahead.js';
import { nestProp, combProp, drips, crumbs, tossTo, grow, STUMP_W, STUMP_H, HONEY } from './honeycomb.js';

const AGAIN = 3 * 60000;         // she leads a friend at most once in this long (ms), at normal activity
const WAY = 58;                  // how far away the nest is (her pixels), with room for it
const LEAST = 30;                // ...and at least
const MARGIN = 9;

const look = (me, x) => { me.pose.eyes = x > me.x ? 'right' : 'left'; };
// A heart over its head (any companion's, a block's too).
const heart = me => fx.heart(me.x, me.y - me.jump + ((me.rig?.top ?? -14) - 2) * me.s, me.s);
const face = (me, dir) => setShape(me, 'side', 'side', dir);

// Which way the nest goes and how far: the side with more room on her surface, the other side from
// the friend if there's room there. Null on a surface too short for it.
function wayFrom(me, friend) {
  const base = baseOf(me.anchor), q = base.geom(), s = me.s;
  if (!q || base.kind === 'text' || q.at) return null;
  const lo = q.x1 + (MARGIN + STUMP_W / 2) * s, hi = (base === FLOOR ? castleLeft() : q.x2) - (MARGIN + STUMP_W / 2) * s;
  const room = d => (d > 0 ? hi - me.x : me.x - lo) / s;
  const away = friend ? -Math.sign(friend.x - me.x) || 1 : 0;
  const dir = away && room(away) >= LEAST ? away : room(1) > room(-1) ? 1 : -1;
  if (room(dir) < LEAST) return null;
  const x = me.x + dir * Math.min(WAY, room(dir)) * s;
  if (friend && !canMakeRoom([me, friend, { x, y: me.y }], 14 * s)) return null;
  return { base, dir, x };
}
const spotAt = (base, x) => ({ ledge: base, dx: x - base.geom().x1, rest: 'stand' });

// Hopping on the spot, tail flicking, calling.
async function beckon(g, hops = 2) {
  const me = g.me, p = me.pose;
  for (let k = 0; k < hops; k++) {
    p.variant = 'call'; chirp(me);
    await animate(230, g, t => { me.jump = 4 * 2 * me.s * t * (1 - t); p.tail = 0.5 * Math.sin(Math.PI * t); });
    me.jump = 0; p.tail = 0; p.variant = null;
    await wait(110, g);
  }
}

// Up onto the stump from where she stands, in one bound, and down on top of it (`up`), or off it to
// beside it on the side `dir`. She stands on the stump by being that much off the ground (jump).
// False when the window under it is gone by then.
async function toTheTop(g, nest) {
  const me = g.me, p = me.pose, x0 = me.x, dir = Math.sign(nest.x - x0) || me.face;
  me.moving = true;
  await offTheGround(g, dir);
  await animate(clamp(Math.abs(nest.x - x0) / (36 * me.s), 0.6, 1.6) * 1000, g, t => {
    const k = easeInOut(t);
    me.x = lerp(x0, nest.x, k);
    me.jump = STUMP_H * me.s * k + Math.sin(Math.PI * k) * 7 * me.s + bounding(me, t, Math.max(1, Math.round(Math.abs(nest.x - x0) / (24 * me.s))));
  });
  me.x = nest.x; me.jump = STUMP_H * me.s; me.bob = 0;
  Object.assign(p, { variant: null, armR: 'side', legs: 'stand' });
  if (!nest.ledge.geom()) return false;
  me.anchor = spotAt(nest.ledge, nest.x);
  return true;
}
async function offTheTop(g, nest, dir) {
  const me = g.me, p = me.pose, q = nest.ledge.geom(), h = STUMP_H * me.s, margin = 7 * me.s;
  const to = q ? clamp(nest.x + dir * 15 * me.s, ...restOnScreen(me, me.s, q.x1 + margin, q.x2 - margin, margin)) : nest.x;
  face(me, -dir);
  p.variant = 'flyup'; p.armR = 'none';
  await animate(420, g, t => { me.x = lerp(nest.x, to, t); me.jump = h * (1 - t * t) + 4 * 4 * me.s * t * (1 - t); });
  Object.assign(p, { variant: null, armR: 'side' });
  me.jump = 0;
  pulse(me, 'sideSquash');
  if (nest.ledge.geom()) me.anchor = spotAt(nest.ledge, to);
}

// Up there she looks out for whoever is still on the way, and hops and calls now and then.
async function waitUpThere(g, friend, dir, coming) {
  const me = g.me, h = me.jump;
  let there = false;
  coming.then(() => { there = true; }, () => { there = true; });
  face(me, -dir);
  for (let next = clockNow() + 900; !there; ) {
    await wait(80, g);
    if (clockNow() < next || there) continue;
    me.pose.variant = 'call'; chirp(me);
    await animate(230, g, t => { me.jump = h + 4 * 2 * me.s * t * (1 - t); me.pose.tail = 0.5 * Math.sin(Math.PI * t); });
    me.jump = h; me.pose.tail = 0; me.pose.variant = null;
    next = clockNow() + 1700;
  }
  await coming;
}

// Here it is! Up on the stump with her wings spread, the way she stands in her logo.
async function tada(g) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  await wait(260, g);
  p.variant = 'raised';
  await wait(150, g);
  p.variant = 'spread';
  pulse(me, 'stretch');
  for (let k = 0; k < 5; k++) fx.star(me.x + (k - 2) * 5 * me.s, me.y - me.jump - (15 + (k % 2) * 4) * me.s, 500 + 70 * k);
  await say(g, 'Honey!', 1100);
}

// A bite of the comb, and what's left of it.
async function eat(g, comb) {
  const me = g.me;
  while (comb.left > 0) {
    me.pose.eyes = 'closed';
    pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
    comb.left--;
    const q = comb.at();
    if (q) { crumbs(q, me.s); if (chance(0.6)) drips(q, me.s, 1); }
    await wait(330, g);
  }
}

// Her share: a crumb of wax, which nobody else likes. Up it goes, and she catches it.
async function wax(g, from) {
  const me = g.me, p = me.pose;
  p.variant = 'call'; p.eyes = 'up';
  await tossTo(g, from, () => { const q = pointOf(me, me.design.body.mouths[0]); return { x: q.x, y: q.y }; }, 620);
  p.variant = null; p.eyes = 'closed';
  for (let k = 0; k < 3; k++) { pulse(me, 'squash'); await wait(210, g); }
  heart(me);
  await wait(420, g);
  p.eyes = 'center';
}

// ---------- with a friend ----------
export async function lead([g, f]) {
  const me = g.me, friend = f.me, p = me.pose, s = me.s, bee = friend.design.id === 'bee';
  standHere(me); standHere(friend);
  const way = me.anchor && friend.anchor && wayFrom(me, friend);
  if (!way) return;
  const { base, dir } = way, half = friend.shapes.normal.bw / 2;
  if (hooks.makeRoom?.([me, friend, { x: way.x, y: me.y }], 14 * s) === false) return;
  let nest = null, comb = null;
  try {
    // She calls, and it comes over.
    face(me, Math.sign(friend.x - me.x) || -dir);
    await wait(260, g);
    const bubble = await speak(g, 'This way!');
    await beckon(g, 2);
    friend.pose.eyes = 'wide';
    pulse(friend, 'stretch');
    await wait(420, f);
    friend.pose.eyes = 'center';
    await bubble.close();
    await travelTo(spotAt(base, me.x - dir * (half + 12) * s), f);
    if (!sameSurface(me, friend)) return;                       // (it couldn't get there)
    // Ahead she flits, and looks back. It has found something else to look at.
    const from = me.x;
    await travelTo(spotAt(base, lerp(from, way.x, 0.42)), g, 'flitahead');
    face(me, -dir);
    look(friend, friend.x - dir * 99);
    await wait(700, g);
    const again = await speak(g, 'Come on!');
    await beckon(g, 2);
    friend.pose.eyes = 'wide';
    await wait(300, f);
    await again.close();
    // There's the nest. She's up on it before the friend is there.
    if (!sameSurface(me, friend)) return;
    nest = nestProp(me, base, way.x);
    const coming = travelTo(spotAt(base, way.x - dir * (STUMP_W / 2 + half + 1) * s), f, 'walk');
    coming.catch(() => {});
    await grow(g, nest);
    if (!await toTheTop(g, nest)) return;
    await waitUpThere(g, friend, dir, coming);
    await tada(g);
    p.variant = null;
    if (!sameSurface(me, friend)) return;
    look(friend, nest.x);
    look(me, friend.x);
    if (bee) {
      // It looks at the nest. It looks at her.
      await wait(350, f);
      friend.pose.eyes = 'center';
      await say(f, 'That\'s mine.', 1300);
      p.eyes = 'wide';
      await wait(500, g);
      Object.assign(p, { eyes: 'center', variant: 'crosseyed' });
      await wait(750, g);
      p.variant = null;
      look(me, friend.x); look(friend, me.x);
      await happyHop(f, 1);                                     // it doesn't mind at all
    }
    // Out comes the comb, with a tug.
    for (let k = 0; k < 2; k++) { pulse(friend, 'squash'); await wait(200, f); }
    nest.taken = true;
    const to = { x: friend.x + dir * (half - 1) * s, y: friend.y - Math.max(4, friend.shapes.normal.bh * 0.35) * friend.s }, at = { x: nest.x, y: nest.y - 6 * s, s, dir };
    comb = combProp(friend, () => at);
    drips(at, s, 3);
    await animate(420, f, t => { at.x = lerp(nest.x, to.x, t); at.y = lerp(nest.y - 6 * s, to.y, t) - 4 * 5 * s * t * (1 - t); });
    friend.pose.eyes = 'wide';
    await wait(260, f);
    await eat(f, comb);
    // And the wax is hers.
    look(friend, me.x);
    await wax(g, at);
    friend.pose.eyes = 'closed';
    heart(friend); heart(me);
    await wait(800, g);
    await offTheTop(g, nest, dir);
    await grow(g, nest, false);
    nest = null;
  } finally {
    for (const o of [nest, comb]) if (o) props.delete(o);
    // (Cut short while the friend was still on its way, she's long on to something new by now.)
    if (isCurrent(g)) {
      Object.assign(p, { variant: null, eyes: 'center', tail: 0, armR: 'side', legs: 'stand' });
      Object.assign(me, { jump: 0, bob: 0, moving: false });
    }
    if (isCurrent(f)) friend.pose.eyes = 'center';
  }
  setShape(me, 'normal', 'front');
  await wait(250, g);
}

// ---------- with nobody but you ----------
async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, way = me.anchor && wayFrom(me, null);
  if (!way) return beckon(g, 2);
  const { base, dir } = way;
  let nest = null;
  try {
    const bubble = await speak(g, 'This way!');
    await beckon(g, 2);
    await bubble.close();
    nest = nestProp(me, base, way.x);
    await travelTo(spotAt(base, lerp(me.x, way.x, 0.45)), g, 'flitahead');
    // Are you coming? She looks round at you.
    face(me, dir);
    await grow(g, nest);
    setShape(me, 'normal', 'front');
    await wait(550, g);
    await beckon(g, 1);
    if (!await toTheTop(g, nest)) return;
    await tada(g);
    p.variant = null;
    // She looks at the honey, and at you, and at the honey.
    for (const e of ['down', 'center', 'down', 'center']) { p.eyes = e; await wait(e === 'down' ? 420 : 620, g); }
    // Then she tries it herself. It's no use.
    await offTheTop(g, nest, -dir);
    face(me, dir);
    await wait(240, g);
    for (let k = 0; k < 3; k++) await tok(g, nest, dir);
    await wait(450, g);
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(700, g);
    // One drop runs out by itself. Well then.
    p.eyes = dir > 0 ? 'right' : 'left';
    face(me, dir);
    await wait(300, g);
    p.variant = 'call';
    const mouth = () => pointOf(me, me.design.body.side.mouths[0]);
    await tossTo(g, { x: nest.x - dir * 2 * s, y: nest.y - 3 * s }, mouth, 520, HONEY.Y, 5);
    p.variant = null; p.eyes = 'closed';
    for (let k = 0; k < 2; k++) { pulse(me, 'sideSquash'); await wait(230, g); }
    heart(me);
    await wait(700, g);
    p.eyes = 'center';
    await grow(g, nest, false);
    nest = null;
  } finally {
    if (nest) props.delete(nest);
    Object.assign(p, { variant: null, eyes: 'center', tail: 0, armR: 'side', legs: 'stand' });
    Object.assign(me, { jump: 0, bob: 0, rot: 0, rotAround: 'feet', moving: false });
  }
  setShape(me, 'normal', 'front');
  await wait(250, g);
}

// A peck at the stump: she bows to it, her beak bounces off, and splinters fly.
async function tok(g, nest, dir) {
  const me = g.me, s = me.s;
  me.rotAround = 'feet';
  await animate(80, g, t => { me.rot = dir * 0.3 * t; });
  fx.burst(nest.x - dir * 6 * s, nest.y - 7 * s, s, ['#B98A55', '#6B4730', '#FFFFFF'], 4, 6, 20, 260);
  await animate(130, g, t => { me.rot = dir * 0.3 * (1 - t); });
  me.rot = 0;
  await wait(70, g);
}

// She tilts her head, sings two notes in turn, then points with her wing.
async function quiet(g) {
  const me = g.me, p = me.pose;
  let note = null;
  try {
    setShape(me, 'normal', 'front');
    await wait(700, g);
    await animate(1000, g, t => {
      me.rot = 0.14 * easeInOut(t);
      me.jump = me.rot * 6 * me.s;
    });
    for (let k = 0; k < 2; k++) {
      const art = NOTES[k].map(([c, r]) => [c, r, k ? '#9D5E19' : '#B46825']);
      const n = { kind: 'sprite', owner: me, alpha: 0, up: 0, drawFront(now) {
        blit(art, me.x + 5 * me.s, me.y - (16 + n.up) * me.s, me.s, now, null);
      } };
      note = n;
      props.add(n);
      p.variant = 'call';
      await animate(3200, g, t => {
        n.up = Math.round(4 * t);
        n.alpha = Math.min(1, t * 3.5, (1 - t) * 3.5);
      });
      props.delete(n);
      note = null;
      p.variant = null;
      await wait(450, g);
    }
    p.eyes = 'right';
    await animate(1000, g, t => { p.armR = 1.65 * easeInOut(t); });
    await wait(1300, g);
    await animate(1300, g, t => {
      const k = 1 - easeInOut(t);
      p.armR = 1.65 * k;
      me.rot = 0.14 * k;
      me.jump = me.rot * 6 * me.s;
    });
  } finally {
    if (note) props.delete(note);
    Object.assign(me, { rot: 0, jump: 0 });
    Object.assign(p, { variant: null, armR: 'side', eyes: 'center' });
  }
}

export default {
  label: 'Leads to honey',
  size: ['small', 'big'],
  // Who it's best with (Show me brings the bee on screen when nobody's there: runtime/showme.js).
  roomForPair: wayFrom,
  partners: ['bee'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    if (!may(g, 'big')) return quiet(g);
    const roomy = await moreRoom(g, () => !!wayFrom(me, null));
    // A friend only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to, whenever there is one. The bee first, when it's there.
    const due = !me.idle || clockNow() - (me.ledAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && roomy && chance(me.idle ? 0.7 : 1)) {
      const near = cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
      const friend = await friendNow(g, 'bee') || near.find(o => free(me, o));
      if (friend && modeOf(me) && !wayFrom(me, friend)) return alone(g);
      if (friend && hooks.playWith?.(me, [friend], lead)) { me.ledAt = clockNow(); return; }   // together from here
    }
    await alone(g);
  },
};
