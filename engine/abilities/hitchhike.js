// Hitching a ride: a snail is slow, so now and then, to get somewhere a long way off, it gets a lift
// on a friend's head. It looks over hopefully ("?"), the friend comes over and crouches, and up it
// hops in its shell onto the friend's head and slides out on top. Then the friend carries it there,
// walking and hopping up and down where it has to, the snail riding on top, eye stalks into the
// wind, delighted. There it hops down beside its friend, and a heart for the ride. With nobody free
// to give it a lift, it looks about for one, and gives up.
//
// The ride needs the host's hooks.playWith (runtime/index.js), and only what every companion has
// (walking, hopping, where its head is). ride() is the ride itself, with both run tokens (the
// snail's first) and where to go, for the gallery. Another slow one can hitch rides its own way
// (hitchhike() with a way of its own: the sloth's, piggyback.js).

import { clockNow } from '../clock.js';
import { env, rand, chance, tick, wait } from '../core.js';
import { cast, setShape, pulse, spotPoint, fits } from '../companion.js';
import { travelTo, hopStop, hopTo, arrive, fallDown, baseOf } from '../travel.js';
import { planRoute, FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, chooseSpot, lookAround } from '../acts.js';
import { walkStyle } from '../catalog.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { headTop, topAt } from './ontop.js';
import { beside, free } from './company.js';
import { holding } from './footing.js';

const AGAIN = 2 * 60000;             // a ride at most once in this long (ms), at normal activity
const FAR = 45;                      // a ride is for somewhere at least this far, its pixels

// How the snail asks for a lift, enjoys the ride and gives up when nobody comes. Another rider
// brings its own: ask(g) while the friend comes over, seated(S, on) once it's up there and when it
// gets off, glee(S) now and then on the way, giveUp(g). Up and down it goes with its own hop (hopTo).
export const SNAIL = {
  ask: g => say(g, '?', 900),
  seated() {},
  glee: S => fx.star(S.x + rand(-5, 5) * S.s, S.y - rand(8, 12) * S.s, 420),
  async giveUp(g) {
    await lookAround(g);
    await say(g, '?', 800);
    pulse(g.me, 'squash');
    await wait(300, g);
  },
};

// A friend that can give it a lift: free, and walking about on its feet (not rolling, not one
// that can't walk).
const lifts = (me, o) => free(me, o) && !['none', 'roll'].includes(walkStyle(o.design));

// Where it sits on its friend: on top of its head (hat and all), or, for a drawing without a head
// marked (a block, like Clawd), on top of it in the middle. (The sticky note sticks itself there:
// reminder.js.)
export const seat = host => (host.design.body.kind === 'art' ? headTop(host) : topAt(host, 0) || { x: host.x, y: host.bbox?.t ?? host.y });

// Where its feet go for it to sit there. One that always hovers over the ground settles down on it (Camelia).
function perch(S, H) {
  const q = seat(H), hovers = S.design.body.legs?.style === 'none' ? S.shape.leg : 0;
  return { x: q.x, y: q.y + hovers * S.s };
}

// Somewhere far for the friend to carry it: along its surface or on one the friend can walk and
// hop to from there, with room for the friend. With the route there.
function destination(me, host) {
  const from = baseOf(me.anchor);
  for (let k = 0; k < 8; k++) {
    const spot = chooseSpot(me, { reachable: true, filter: l => fits(host, l.base || l) });
    if (!spot) return null;
    const to = baseOf(spot), pt = spotPoint(me, spot), route = pt && planRoute(from, to, env.S, 5, hopStop(host));
    if (route && Math.hypot(pt.x - me.x, pt.y - me.y) > FAR * me.s) return { spot: { ...spot, rest: 'stand' }, route };
  }
  return null;
}

// Where it hops down: beside its friend, or as far from it as its surface goes when there's no
// room beside it (a short edge).
function offTheHead(S, H) {
  const spot = beside(H, chance(0.5) ? 1 : -1), base = spot.ledge, q = base.geom(), s = H.s;
  if (Math.abs(q.x1 + spot.dx - H.x) > (H.shape.bw + S.shapes.normal.bw) / 2 * s) return spot;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s;
  return { ...spot, dx: (H.x - lo > hi - H.x ? lo : hi) - q.x1 };
}

// The ride, with the snail's token first: up onto the friend's head, carried along the route to
// `spot` (the friend's spot there), and down beside it.
export async function ride(gS, gH, spot, route = null, way = SNAIL) {
  const S = gS.me, H = gH.me, s = S.s;
  standHere(S); standHere(H);
  const base = S.anchor && baseOf(S.anchor);
  if (!base?.geom()) return;
  route ??= planRoute(base, baseOf(spot), env.S, 5, hopStop(H));
  if (!route) return;
  // "A lift?"
  const side = Math.sign(H.x - S.x) || 1;
  turnTo(S, side);
  const asking = way.ask(gS).catch(() => {});
  // The friend comes over and crouches beside it.
  await travelTo(beside(S, side), gH);
  if (!H.anchor || baseOf(H.anchor).id !== base.id) return;
  await asking;
  turnTo(H, -side);
  pulse(H, 'squash');
  await wait(250, gH);
  // Up it hops onto the friend's head. (Riding, it's on its way, but to nowhere of its own.)
  S.anchor = null; S.moving = true; S.dest = null;
  holding(S, H);
  await hopTo(() => perch(S, H), gS);
  way.seated(S, true);
  let done = false, ok = true;
  const there = travelTo(spot, gH, { route }).catch(() => { ok = false; }).finally(() => { done = true; });
  // Carried along on top, facing the way they go.
  let lastX = H.x, nextGlee = clockNow() + 600;
  while (!done) {
    await tick(gS);
    const top = perch(S, H);
    S.x = top.x; S.y = top.y; S.alpha = H.alpha;
    const dx = H.x - lastX;
    lastX = H.x;
    if (Math.abs(dx) > 0.3 && Math.sign(dx) !== S.face) setShape(S, 'side', 'side', Math.sign(dx));
    if (clockNow() > nextGlee) { nextGlee = clockNow() + rand(700, 1200); way.glee(S); }
  }
  await there;
  S.alpha = 1;
  way.seated(S, false);
  // The friend didn't get there (its way was gone): it drops off in its shell.
  if (!ok || !H.anchor) { await fallDown(gS); return; }
  // There: down it hops, beside its friend, and a heart for the ride.
  const off = offTheHead(S, H);
  await hopTo(() => spotPoint(S, off), gS);
  arrive(S, off);
  turnTo(S, Math.sign(H.x - S.x) || 1);
  turnTo(H, Math.sign(S.x - H.x) || 1);
  await wait(300, gS);
  fx.heart((S.x + H.x) / 2, Math.min(S.y, H.y) - 16 * s, s);
  await Promise.all([[gS, S], [gH, H]].map(([g, o]) => wait(500, g).then(() => setShape(o, 'normal', 'front'))));
}

// Hitching a ride now and then, `way` its way of riding.
export async function hitchhike(g, way = SNAIL) {
  const me = g.me;
  standHere(me);
  if (!me.anchor) return;
  // A ride only now and then (less often, or never, as the screen's pace for getting together
  // says); asked to (the preview's test button), whenever there's a friend to give it one.
  const due = !me.idle || clockNow() - (me.rodeAt ?? -Infinity) > AGAIN * gatherings().wait;
  const host = due && cast.filter(o => lifts(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
  const trip = host && destination(me, host);
  if (trip && hooks.playWith?.(me, [host], ([gS, gH]) => ride(gS, gH, trip.spot, trip.route, way))) { me.rodeAt = clockNow(); return; }   // together from here
  // Nobody to give it a lift: a hopeful look about, and it gives up.
  await way.giveUp(g);
}

export default {
  label: 'Rides on friend',
  size: [null, 'medium'],
  idle: g => hitchhike(g),
};
