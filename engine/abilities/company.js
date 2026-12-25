// Company, now and then: it lies down like a loaf, at ease, and others come and sit on it, as
// everyone does on a capybara. Mostly it's the birds: two or three little birds flutter down onto
// its back and head, hop about and chirp, and fly off again. Now and then, with others on screen
// that are free and not too big, one or two of them come over instead, hop up onto its back and
// sit there a while, hearts floating up, and hop down again. It doesn't mind either way; it shuts
// its eyes.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has
// (walking, a hop, sitting). company() is the visit itself, with every run token (its own first),
// for the gallery.

import { clockNow } from '../clock.js';
import { wait, rand, chance, clamp, isCurrent, still } from '../core.js';
import { cast, setShape, spotScale } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { loafArt, loafDown, loafUp } from './loaf.js';
import { birdVisit } from './birds.js';
import { topAt, topLedge } from './ontop.js';

const AGAIN = 3 * 60000;              // friends come at most once in this long (ms), at normal activity
const MOST = 2;                       // at most this many sit on it
const BIG = 18;                       // ...none bigger than this (its pixels, wide or tall)
const BIRD = 7;                       // the room a bird needs on one that stands (its pixels)
const SEATS = [-0.8, 0.6];            // where they sit: of its width from its middle toward its head (its back, its head)
const APART = 2, OVER = 6;            // on one that stands they sit this far apart, and stick out past its sides by at most this much in all (its pixels)

// Free to come: on screen and standing around (not moving, carried, asleep, at home, dancing or
// evil), and taking part in what `me` starts (hooks.joins, the runtime's own rule for playWith: not
// one at Still or only visiting, nor in someone else's Show me). playWith refuses a whole group for
// one who doesn't, so nobody else is even asked.
export const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && o.anchor.rest !== 'hang' && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing && !o.evil
  && (hooks.joins?.(o, me) ?? true);
// ...and small enough to sit on it.
const small = o => o.shapes.normal.bw <= BIG && o.shapes.normal.bh + o.shapes.normal.leg <= BIG;

// Whether a and b stand on the same surface right now. Either can lose its place in the middle of
// something done together (its window goes away and it falls), so both are checked.
export const sameSurface = (a, b) => !!(a.anchor && b.anchor) && baseOf(a.anchor).id === baseOf(b.anchor).id;

// A script for a few who do something with each other, over for all of them as soon as one is taken away: asOne in
// pointer.js. With one friend it's that way by itself (shared in runtime/index.js). With more it goes on without a
// friend that leaves, like Rattle's dance; where each has a part of its own that the others need (Cupid's two, a
// letter's sender), hooks.playWith(me, friends, asOne(([g, ...gs]) => ...)).
export { asOne } from '../pointer.js';

// How far from its middle that place beside it is (screen pixels). `guest`: who is to stand there. When that one is
// drawn at a bigger scale its own width counts too, or it would stand over it: front or side, or `wide` (its pixels),
// when it gets wider than that there.
export function besideBy(me, guest = null, wide = guest && Math.max(guest.shapes.normal.bw, guest.shapes.side.bw)) {
  const near = (me.shape.bw / 2 + 12) * me.s, s = guest ? scaleThere(me, guest) : me.s;
  if (s <= me.s) return near;
  return Math.max(near, me.shape.bw / 2 * me.s + (wide / 2 + 1) * s);
}
const scaleThere = (me, guest) => (me.anchor ? spotScale(guest, { ledge: baseOf(me.anchor) }) : guest.s);
// A place beside it on its surface, on one of these `sides` of it (1 right, -1 left): the first with room, or null.
// `guest`, `wide`: who is to stand there (see besideBy).
function roomAt(me, sides, guest = null, wide = undefined) {
  const at = placesBy(me, guest, wide), d = at && sides.find(one => me.x + one * at.off >= at.lo && me.x + one * at.off <= at.hi);
  return d ? { ledge: at.base, dx: me.x + d * at.off - at.x1, rest: 'stand' } : null;
}
// How far off that is, and from where to where on its surface somebody can stand; null when it stands on nothing just now.
function placesBy(me, guest, wide) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q) return null;
  const s = guest ? Math.max(me.s, scaleThere(me, guest)) : me.s;
  return { base, x1: q.x1, off: besideBy(me, guest, wide), lo: q.x1 + 9 * s, hi: (base === FLOOR ? castleLeft() : q.x2) - 9 * s };
}

// A place beside it on its surface, `side` of it (1 right, -1 left), or the other side when there's
// no room; null when it stands on nothing just now. For a `guest`, `wide` there (see besideBy), without room on either
// side it's as far off as the surface goes.
export function beside(me, side, guest = null, wide = undefined) {
  const place = roomAt(me, [side, -side], guest, wide), at = !place && placesBy(me, guest, wide);
  if (!at) return place;
  const { lo, hi } = at, x = guest && hi > lo ? (hi - me.x > me.x - lo ? hi : lo) : clamp(me.x, lo, hi);
  return { ledge: at.base, dx: x - at.x1, rest: 'stand' };
}

// Friends side by side across the top of one that stays standing: where each sits (of its width from its middle, for
// topLedge), and whether they all fit there.
function across(me, friends) {
  const seats = new Map(), { bw } = me.shapes.normal, wide = o => o.shapes.normal.bw;
  const all = friends.reduce((sum, o) => sum + wide(o), (friends.length - 1) * APART);
  let x = -all / 2;
  for (const o of [...friends].sort((a, b) => a.x - b.x)) { seats.set(o, (x + wide(o) / 2) / (bw / 2)); x += wide(o) + APART; }
  return { seats, fit: all <= bw + OVER };
}

// Where friends (the nearest first) visit one that stays standing: up on it as long as they fit there, or else beside
// it, one on each side. seats: of its width, by friend; sides: 1 right, -1 left. Who finds no room is in neither.
function visit(me, friends) {
  const up = [], sides = new Map(), free = d => ![...sides.values()].includes(d) && roomAt(me, [d]);
  for (const o of friends) {
    // (Who sits up there comes down beside it in the end, so with somebody standing there it's on the other side.)
    const own = Math.sign(o.x - me.x) || 1, side = [own, -own].find(d => free(d) && (!up.length || free(-d)));
    if (across(me, [...up, o]).fit && (!sides.size || free(1) || free(-1))) up.push(o);
    else if (side) sides.set(o, side);
  }
  return { seats: across(me, up).seats, sides };
}

// Who of those `near` (the nearest first) comes: two at most, each with a place.
function guests(me, near) {
  const two = near.slice(0, MOST);
  if (loafArt(me)) return two;
  const { seats, sides } = visit(me, two);
  return two.filter(o => seats.has(o) || sides.has(o));
}

// The birds: two or three come, one after the other, and sit on its head and back a while.
// On one that stays standing up they sit side by side, as many as there's room for.
async function birds(g, lying) {
  const me = g.me, face = me.face, room = lying ? 3 : clamp(Math.floor((me.shape.bw + 3) / BIRD), 1, 3), n = Math.min(room, chance(0.4) ? 3 : 2);
  const perches = lying ? [face * 0.5, -face * 0.15, -face * 0.48].slice(0, n) : Array.from({ length: n }, (_, i) => (2 * i + 1) / n - 1);
  const visits = perches.map((u, i) => birdVisit(me, () => topAt(me, u), { delay: i * rand(600, 1100), stay: rand(3500, 5500), from: chance(0.5) ? 1 : -1 }));
  const end = clockNow() + 12000;
  await wait(1800, g);
  me.pose.eyes = 'closed';
  while (visits.some(o => !o.gone) && clockNow() < end) await wait(200, g);
  me.pose.eyes = 'center';
}

// The visit, with every run token: its own first, then the friends'. With no friends, the birds come.
export async function company([g, ...friends]) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return;
  const face = friends.length ? (Math.sign(friends[0].me.x - me.x) || 1) : chance(0.5) ? 1 : -1;
  // Without a drawing of it lying like a loaf it stays as it is, and holds still.
  const lying = await loafDown(g, face);
  await wait(400, g);
  if (!friends.length) await birds(g, lying);
  else {
    const here = () => friends.filter(isCurrent), taken = new Set();
    const { seats, sides } = lying ? { sides: new Map() } : visit(me, friends.map(gg => gg.me)), from = new Map();
    // Over they come, and up onto its back, one after the other, each to the seat on its side.
    await Promise.allSettled(here().map(async (gg, i) => {
      const o = gg.me, side = Math.sign(o.x - me.x) || 1, near = side === face ? 1 : 0, seat = taken.has(near) ? 1 - near : near;
      taken.add(seat);
      if (seats && !seats.has(o) && !sides.has(o)) return;
      if (seats) from.set(o, side);
      await wait(i * 700, gg);
      await travelTo(beside(me, sides.get(o) || side), gg);
      if (!sides.has(o)) await travelTo({ ledge: topLedge(me, seats ? seats.get(o) : face * SEATS[seat]), dx: 0, rest: 'sit' }, gg, 'hop');
      o.pose.eyes = o.x < me.x ? 'right' : 'left';
    }));
    still(g);                                                  // (it may have lost its place meanwhile)
    // They sit there a while, hearts floating up; it shuts its eyes, content.
    p.eyes = 'closed';
    for (let k = 0; k < 5; k++) {
      const o = here()[k % Math.max(1, here().length)]?.me;
      if (o?.bbox) fx.heart(o.x, o.bbox.t - 2 * o.s, o.s);
      await wait(rand(700, 1100), g);
    }
    p.eyes = 'center';
    await wait(400, g);
    // And down they hop, off to the side they came from (or the other one, where somebody stands there).
    const full = new Set(sides.values());
    await Promise.allSettled(here().filter(gg => !sides.has(gg.me)).map(async (gg, i) => {
      const own = from.get(gg.me);
      const side = own && ([own, -own].find(d => !full.has(d) && roomAt(me, [d])) || own);
      full.add(side);
      await wait(i * 300, gg);
      await travelTo(beside(me, side || Math.sign(gg.me.x - me.x) || 1), gg, 'hop');
    }));
    still(g);                                                  // (it may have lost its place meanwhile)
  }
  if (lying) await loafUp(g);
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Birds and friends visit',
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    // Friends only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (the preview's test button), whenever there are any.
    const due = !me.idle || clockNow() - (me.companyAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due && chance(me.idle ? 0.5 : 1) ? guests(me, cast.filter(o => free(me, o) && small(o))
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))) : [];
    if (friends.length && hooks.playWith?.(me, friends, company)) { me.companyAt = clockNow(); return; }   // together from here
    await company([g]);
  },
};
