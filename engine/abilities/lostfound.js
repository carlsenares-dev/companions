// Lost and found (a slime): it slides over all sorts of things, and what someone lost stays in its tummy
// until they turn up. Is it yours? With someone near it goes over, rummages about inside, brings
// it up and lays it down before them: "Yours?" It's theirs! (The skeleton has lost a bone, the zombie a
// button.) Then something else glints on the ground, and in that goes. Alone it brings its find up and
// asks you, waits a bit, has it back, and rummages about for something nicer.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and of the friend only what every
// companion has. giveBack() is the visit itself, with both run tokens, for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, pick, chance, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { roomBeside } from './roombeside.js';
import { gather } from './dansemacabre.js';
import { FINDS, findOf, show, thingProp, tummy, mouth, drops } from './goo.js';

const AGAIN = 3 * 60000;         // it gives something back at most once in this long (ms), at normal activity
const LOST = { skeleton: 'bone', zombie: 'button' };     // what they've lost
const GAP = 22;                  // from it to a friend (its pixels)

const another = (...not) => pick(Object.keys(FINDS).filter(n => !not.includes(n)));

// It rummages about in its tummy: things go by, until `name` turns up.
async function rummage(g, name) {
  const me = g.me, p = me.pose, now = findOf(me);
  if (name === now) return;
  p.eyes = 'down';
  let last = now;
  for (let k = 0; k < 4; k++) {
    pulse(me, k % 2 ? 'stretch' : 'squash');
    last = k === 3 ? name : another(last, name);
    show(me, last);
    await wait(210, g);
  }
}

// Up it comes, out of its mouth in an arc, and down at x. Returns it (a prop).
async function bringUp(g, x, y) {
  const me = g.me, p = me.pose, s = me.s, name = findOf(me);
  p.variant = 'gulp';
  const from = tummy(me), out = mouth(me), thing = thingProp(me, name, { x: from.x, y: from.y + 2 * s });
  show(me, 'none');
  pulse(me, 'stretch');
  await animate(170, g, t => { thing.x = lerp(from.x, out.x, t); thing.y = lerp(from.y + 2 * s, out.y + 2 * s, t); });
  drops(me, out.x, out.y, 3);
  await animate(380, g, t => { thing.x = lerp(out.x, x, t); thing.y = lerp(out.y + 2 * s, y, t) - 4 * 6 * s * t * (1 - t); });
  await animate(150, g, t => { thing.y = y - Math.sin(t * Math.PI) * 1.4 * s; });
  thing.y = y;
  p.variant = null;
  return thing;
}

// And in it goes: slurp.
async function takeIn(g, thing) {
  const me = g.me, p = me.pose, s = me.s, x = thing.x, y = thing.y;
  p.variant = 'gulp'; p.eyes = 'closed';
  await animate(360, g, t => {
    const m = mouth(me);
    thing.x = lerp(x, m.x, easeInOut(t)); thing.y = lerp(y, m.y + 3 * s, t) - 4 * 3 * s * t * (1 - t);
    thing.s = s * lerp(1, 0.75, t);
  });
  props.delete(thing);
  show(me, thing.name);
  p.variant = null;
  pulse(me, 'squash');
  await wait(200, g);
  p.eyes = 'center'; p.variant = 'happy';
  pulse(me, 'stretch');
  await wait(420, g);
  p.variant = null;
}

// Something glints on the ground beside it: someone's lost it.
async function findSomething(g, not, side) {
  const me = g.me, p = me.pose, s = me.s, room = roomBeside(me, 9, { gap: 2, prefer: side });
  const name = another(not);
  if (!room) { await rummage(g, name); return; }
  const thing = thingProp(me, name, { x: room.x, y: room.ledge.geom()?.y ?? me.y });
  try {
    fx.star(room.x + 2 * s, thing.y - 5 * s, 420);
    await animate(260, g, t => { thing.alpha = t; });
    p.eyes = room.side > 0 ? 'right' : 'left';
    await wait(420, g);
    p.eyes = 'wide';
    pulse(me, 'stretch');
    await wait(300, g);
    await takeIn(g, thing);
  } finally { props.delete(thing); }
}

export async function giveBack(gA, gB) {
  const A = gA.me, B = gB.me, s = A.s, a = A.pose, b = B.pose;
  standHere(A); standHere(B);
  const base = B.anchor && baseOf(B.anchor), q = base?.geom();
  if (!q || !fits(A, base)) return alone(gA);
  const lo = q.x1 + 8 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 8 * s;
  const from = Math.sign(A.x - B.x) || 1, side = [from, -from].find(k => B.x + k * GAP * s >= lo && B.x + k * GAP * s <= hi);
  if (!side) return alone(gA);
  b.eyes = side > 0 ? 'right' : 'left';
  let thing = null;
  try {
    await travelTo({ ledge: base, dx: B.x + side * GAP * s - q.x1, rest: 'stand' }, gA);
    if (!sameSurface(A, B)) return;                       // (it couldn't get there, or the other fell)
    setShape(A, 'normal', 'front');
    await wait(260, gA);
    await rummage(gA, LOST[B.design.id] || (findOf(A) === 'none' ? another() : findOf(A)));
    await wait(200, gA);
    const name = findOf(A), mid = B.x + side * (GAP * 0.52) * s;
    thing = await bringUp(gA, mid, A.y);
    a.eyes = side > 0 ? 'left' : 'right';
    await say(gA, 'Yours?', 900);
    // It is!
    b.eyes = 'wide';
    fx.star(thing.x, thing.y - 6 * s, 380);
    pulse(B, 'stretch');
    await wait(420, gB);
    const x = thing.x, y = thing.y, top = () => (B.bbox?.t ?? B.y - 14 * B.s) - s;
    await Promise.all([
      animate(520, gB, t => { thing.x = lerp(x, B.x, easeOut(t)); thing.y = lerp(y, top(), t) - Math.sin(t * Math.PI) * 6 * s; }),
      happyHop(gB, 1),
    ]);
    await animate(700, gB, () => { thing.x = B.x; thing.y = top(); });
    await animate(200, gB, t => { thing.alpha = 1 - t; });
    fx.heart(B.x, top(), s);
    props.delete(thing); thing = null;
    await say(gB, 'Thank you!', 900);
    a.variant = 'happy'; a.eyes = 'center';
    b.eyes = 'center';
    pulse(A, 'stretch');
    await wait(500, gA);
    a.variant = null;
    // An empty tummy? Not for long.
    await findSomething(gA, name, side);
  } finally {
    if (thing) props.delete(thing);
    if (findOf(A) === 'none') show(A, 'duck');
    Object.assign(a, { variant: null, eyes: 'center' });
    b.eyes = 'center';
  }
}

// Nobody about: it asks you.
async function alone(g) {
  const me = g.me, p = me.pose, name = findOf(me);
  standHere(me);
  setShape(me, 'normal', 'front');
  const room = me.anchor && roomBeside(me, 9, { gap: 2 });
  let thing = null;
  try {
    await wait(200, g);
    if (!room) { await rummage(g, another(name)); await wait(400, g); return; }
    thing = await bringUp(g, room.x, room.ledge.geom()?.y ?? me.y);
    p.eyes = 'center';
    await say(g, 'Yours?', 1100);
    p.eyes = room.side > 0 ? 'right' : 'left';
    await wait(500, g);
    p.eyes = 'center';
    await wait(500, g);
    // No? It'll keep it, then.
    await takeIn(g, thing);
    thing = null;
    await wait(250, g);
    await rummage(g, another(name));
    p.eyes = 'center'; p.variant = 'happy';
    fx.star(tummy(me).x + 3 * me.s, tummy(me).y - 2 * me.s, 380);
    await wait(500, g);
  } finally {
    if (thing) props.delete(thing);
    if (findOf(me) === 'none') show(me, name === 'none' ? 'duck' : name);
    Object.assign(p, { variant: null, eyes: 'center' });
  }
}

export default {
  label: 'Lost and found',
  size: ['small', 'medium'],
  // Who it has something for (Show me brings one on screen when none is: runtime/showme.js).
  partners: Object.keys(LOST),
  async idle(g) {
    const me = g.me;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || clockNow() - (me.gaveBackAt ?? -Infinity) > AGAIN * gatherings().wait;
    const visit = ([gA, gB]) => giveBack(gA, gB);
    let gone = due && await gather(g, Object.keys(LOST), 1, visit);
    if (!gone && due && me.anchor && chance(0.6)) {            // nobody it has something for: is it anyone else's?
      const other = cast.find(o => free(me, o));
      gone = !!other && hooks.playWith?.(me, [other], visit);
    }
    if (gone) { me.gaveBackAt = clockNow(); return; }          // together from here
    await alone(g);
  },
};
