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
import { stoppable } from '../pointer.js';
import { cast, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { loafDown, loafUp } from './loaf.js';
import { birdVisit } from './birds.js';
import { topAt, topLedge } from './ontop.js';

const AGAIN = 3 * 60000;              // friends come at most once in this long (ms), at normal activity
const MOST = 2;                       // at most this many sit on it
const BIG = 18;                       // ...none bigger than this (its pixels, wide or tall)
const SEATS = [-0.55, 0.2];           // where they sit: of its width from its middle toward its head (its back, its head)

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

// A script for a few who do something with each other, over for all of them as soon as one is taken away
// (picked up, sent off the screen, its place gone): every token given to it stops at the next frame, so
// the script cleans up before the one that left starts on something new, and nothing it does to a friend
// comes too late. hooks.playWith(me, [friend], asOne(([g, gF]) => ...)). (A crowd that goes on without the
// one that left, like Rattle's dance, looks at isCurrent itself instead.)
export const asOne = script => tokens => script(tokens.map(g => stoppable(g, () => !tokens.every(isCurrent))));

// A place beside it on its surface, `side` of it (1 right, -1 left), or the other side when there's
// no room; null when it stands on nothing just now.
export function beside(me, side) {
  if (!me.anchor) return null;
  const base = baseOf(me.anchor), q = base.geom(), s = me.s, off = (me.shape.bw / 2 + 12) * s;
  if (!q) return null;
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s;
  for (const d of [side, -side]) {
    const x = me.x + d * off;
    if (x >= lo && x <= hi) return { ledge: base, dx: x - q.x1, rest: 'stand' };
  }
  return { ledge: base, dx: clamp(me.x, lo, hi) - q.x1, rest: 'stand' };
}

// The birds: two or three come, one after the other, and sit on its head and back a while.
async function birds(g) {
  const me = g.me, face = me.face, n = chance(0.4) ? 3 : 2;
  const perches = [face * 0.5, -face * 0.15, -face * 0.48].slice(0, n);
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
  if (!await loafDown(g, face)) return;
  await wait(400, g);
  if (!friends.length) await birds(g);
  else {
    const here = () => friends.filter(isCurrent), taken = new Set();
    // Over they come, and up onto its back, one after the other, each to the seat on its side.
    await Promise.allSettled(here().map(async (gg, i) => {
      const o = gg.me, side = Math.sign(o.x - me.x) || 1, near = side === face ? 1 : 0, seat = taken.has(near) ? 1 - near : near;
      taken.add(seat);
      await wait(i * 700, gg);
      await travelTo(beside(me, side), gg);
      await travelTo({ ledge: topLedge(me, face * SEATS[seat]), dx: 0, rest: 'sit' }, gg, 'hop');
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
    // And down they hop, off to the side they came from.
    await Promise.allSettled(here().map(async (gg, i) => {
      await wait(i * 300, gg);
      await travelTo(beside(me, Math.sign(gg.me.x - me.x) || 1), gg, 'hop');
    }));
    still(g);                                                  // (it may have lost its place meanwhile)
  }
  await loafUp(g);
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Birds and friends sit on it',
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    // Friends only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (the preview's test button), whenever there are any.
    const due = !me.idle || clockNow() - (me.companyAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due && chance(me.idle ? 0.5 : 1) ? cast.filter(o => free(me, o) && small(o))
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, MOST) : [];
    if (friends.length && hooks.playWith?.(me, friends, company)) { me.companyAt = clockNow(); return; }   // together from here
    await company([g]);
  },
};
