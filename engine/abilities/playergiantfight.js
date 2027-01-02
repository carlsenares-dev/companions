// Two giants that fight: the big attack of the player skins, on another player skin. Each takes a leap back, a hand into its pockets, and its
// blocks fly together into a giant copy of itself (playergiantbody.js) that rises right under its feet. From then on it stands up there on
// the giant's head and steers, and keeps it whole: whatever a blow knocks out of its giant, it sees the hole, has a new block in its hand
// and closes it, climbing down along its giant if that is far down (playermender.js). So the two wear each other down, and it is a race
// between breaking and mending: one sees by the holes and the patches who is ahead.
//
// Five blows, each of them with the whole giant behind it. A hook into the chest. The one that took it comes down on the other from above,
// and that one puts an arm up, which loses its blocks. Both at once, head against head. Then one of them is mended sooner: a low blow takes
// the other one's leg away, whose builder climbs down there, with a hole in the head still open. And while it is down there comes the last one,
// right through the chest and out at the back. There is nothing under that giant's head any more. Down it comes with its builder on top of
// it, right through what still stands there, and all of it is one heap. Who strikes first is open, and no sign of who wins.
//
// It has no giant against anybody else: rival() says with whom. playergiant.js has the other thing these giants do, with friends: that one
// isn't a fight at all.
//
// roomForTwo() says where there's room for both now; without any a duel has no giant (barred() says when it can not come, and which of the
// two it goes to: fights.js). All lengths named `u` are the giant's pixels. What a giant does is a list of marks for each of its parts:
// [ms, how far, (how it goes there)], put together for these two by coursesOf().

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, lerp, rand, hash, easeOut, easeInOut, isCurrent, Cancelled } from '../core.js';
import { cast, setShape, pulse, arrive, baseOf, landsOn } from '../companion.js';
import { fallDown } from '../travel.js';
import { FLOOR, attacksInFront, castleLeft, ceiling, restsOnFloor, surfaceBelow, visibleOn } from '../world.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { holding } from './footing.js';
import { LONG, HIGH, ownColor } from './playerblocks.js';
import { takeApart, pointOf, giantOf } from './playergiantbody.js';
import { menderOn } from './playermender.js';

const FLY = 330, TAKES = 700, BUILT = FLY + TAKES;   // ms: a block on its way, all of them after the first one, and both together
const APART = 21;                      // the air between two giants, from arm to arm
// What it's like in a fight (giantOf): what comes off it falls so many times as hard as off the one that is for fun (playergiant.js) and rolls
// away, its fluff is gone sooner, and nothing of it is seen below the floor's line.
const FIGHTS = { weight: 2.2, lives: [360, 680], aboveFloor: true, rolls: true };
const FALL_IN = 0.5;                   // a giant is at least so many times as big a pixel as its builder: else it isn't one
const SOFT = ['#FFFFFF', '#F4EEE2', '#E6DDCD'], DUST = ['#E9E2D8', '#CDBFAD', '#F7F2EA'];
const FEATHER = [[0, 1, SOFT[2]], [1, 1, SOFT[1]], [1, 0, SOFT[0]], [2, 0, SOFT[0]], [3, 0, SOFT[1]], [3, -1, SOFT[0]], [4, -1, SOFT[2]]];
const GONE = new Error('it can not go on');   // (no room any more, or a giant without its builder)
const SAVED = new Error('it was not struck');

const heightOf = o => (o.shapes.normal.bh + o.shapes.normal.leg) * o.s, halfOf = o => o.shapes.normal.bw / 2 * o.s;
const part = (t, from, to) => clamp((t - from) / (to - from), 0, 1), late = k => k * k, early = easeOut;
// Where a list of marks is at time t.
function along(t, marks) {
  const i = marks.findIndex(m => m[0] > t);
  if (i <= 0) return i ? marks.at(-1)[1] : marks[0][1];
  const [from, a] = marks[i - 1], [to, b, how = easeInOut] = marks[i];
  return lerp(a, b, how((t - from) / (to - from)));
}

// ---------- room ----------
// What a giant of it would be made of. (Asked again and again while a duel goes on, so it's kept while it looks the same.)
const known = new WeakMap();
function madeOf(me) {
  const key = [me.look, me.evil, me.outfit.head, me.outfit.body, Math.floor(clockNow() / 4000)], was = known.get(me);
  if (was && key.every((k, i) => k === was.key[i])) return was.made;
  const made = takeApart(me);
  known.set(me, { key, made });
  return made;
}
const endsOf = ledge => { const q = ledge.geom(); return q && [Math.max(0, q.x1), Math.min(env.W, ledge === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2)]; };
const groundOf = o => (o.anchor ? baseOf(o.anchor) : surfaceBelow(o.x, o.y - 1).ledge);
// The surfaces it could be on: the other one's, its own, the floor. The other one can be shaken down from where it is, never up.
function surfacesFor(me, foe) {
  const own = groundOf(me), its = groundOf(foe), from = its?.geom()?.y ?? foe.y;
  return [...new Set([its, own, FLOOR])].filter(l => {
    const q = ['floor', 'edge'].includes(l?.kind) && l.geom();
    return q && !q.at && q.y >= from - 2 && landsOn(me, l) && landsOn(foe, l);
  });
}
// How much there is over `ledge`, and how much of that one takes with its builder on its head (screen pixels).
const above = ledge => { const { y, room = Infinity } = ledge.geom(); return Math.min(y - (ceiling() ?? 0), room); };
const highOf = (me, made, u) => made.tall * u + made.tall / 7 * me.s;
// How big its pixels can be on `ledge`: with its builder on its head it's under the top of the screen, and no block is larger than
// its builder's pixels.
const largest = (me, made, ledge) => Math.min(me.s, Math.floor((above(ledge) - highOf(me, made, 0) - 4 * me.s) / made.tall));
// Nothing it would be behind, and all of the floor it takes, from l to r, free to stay on (a page's content passes under the rest). xs:
// where the two of them stand. (A big attack is in front of a desktop's windows, unless the person wants it behind them.)
function shows(ledge, me, xs, l, r) {
  const { y } = ledge.geom(), all = attacksInFront() ? xs : [...xs, ...Array.from({ length: 9 }, (_, k) => lerp(l, r, k / 8))];
  return (ledge !== FLOOR || restsOnFloor(l, r)) && all.every(x => visibleOn(ledge, clamp(x, 1, env.W - 1), y, me.s));
}
// Who else stands on `ledge`, each as [from, to] on screen with a little air around it.
const othersOn = (ledge, ...two) => cast.filter(o => !two.includes(o) && o.alpha >= 0.5 && !o.held && o.anchor && baseOf(o.anchor) === ledge).map(o => { const w = halfOf(o) + 2 * o.s; return [o.x - w, o.x + w]; });
// The best place for the two of them on `ledge`, as near to `wish` as can be, between lo and hi: at(x) gives { xs, l, r, out }, where they
// stand, what all of it takes on screen, and how much further it leans out to the left and right. Nobody else stands in there; one shown by
// itself goes where it covers the fewest.
function place(ledge, me, foe, wish, lo, hi, at, shown) {
  const others = othersOn(ledge, me, foe), [first, last] = endsOf(ledge), { x1 } = ledge.geom();
  let best = null;
  for (let d = 0; d <= hi - lo; d += 4 * me.s) for (const x of [wish + d, wish - d]) {
    if (x < lo || x > hi) continue;
    const { xs, l, r, out } = at(x), from = Math.max(l, first), to = Math.min(r, last), covers = others.filter(o => o[1] > from && o[0] < to).length;
    if (covers >= (best?.covers ?? (shown ? Infinity : 1)) || !shows(ledge, me, xs, Math.max(first, l - out[0]), Math.min(last, r + out[1]))) continue;
    best = { covers, xs: xs.map(v => v - x1), zone: [from - x1, to - x1] };
    if (!covers) return best;
  }
  return best;
}
// The better one of two, the first if they are as good.
const better = (a, b) => (b && (!a || b.covers < a.covers) ? b : a);
// Where its giant and that of another skin can go, face to face: { ledge, u (the size of their pixels on screen), dir (from it to the other one),
// dx: [its place, the other one's], zone (from where to where they take the room), both from the surface's left end, high (how much they take
// over it) }, or null: no room for them. Neither of them leans out of the screen. least: how small its pixels may be; shown: by itself, not in a duel.
export function roomForTwo(me, foe, made = madeOf(me), its = madeOf(foe), shown = false, least = Math.ceil(Math.max(me.s, foe.s) * FALL_IN)) {
  const dir = Math.sign(foe.x - me.x) || 1, outs = sweepsOf(made, its);
  let best = null;
  if (dir < 0) outs.reverse();
  for (const ledge of surfacesFor(me, foe)) {
    if (!surfacesFor(foe, me).includes(ledge)) continue;
    const [lo, hi] = endsOf(ledge);
    for (let u = Math.min(largest(me, made, ledge), largest(foe, its, ledge)); u >= least; u--) {
      const between = betweenOf(made, its) * u, [l, r] = dir > 0 ? [made.half, its.half] : [its.half, made.half];
      const [wideL, wideR] = outs.map(w => w * u), first = Math.max(lo + (l + 3) * u, wideL - 2 * me.s), last = Math.min(hi - (r + 3) * u, env.W - wideR + 2 * me.s) - between;
      if (first > last) continue;
      // Half way between them, but not so near an end that one of them leans out over that, if that can be.
      const mid = (me.x + foe.x - between) / 2, inL = lo + wideL, inR = hi - wideR - between, wish = clamp(inL <= inR ? clamp(mid, inL, inR) : (inL + inR) / 2, first, last);
      // (Round the other one's place there is the heap it comes down in.)
      const heap = Math.max(its.half + 3, HEAP.wide + GOES_BACK) * u, [outL, outR] = dir > 0 ? [(made.half + 3) * u, heap] : [heap, (made.half + 3) * u];
      const q = place(ledge, me, foe, wish, first, last, x => ({ xs: dir > 0 ? [x, x + between] : [x + between, x], l: x - outL, r: x + between + outR, out: [Math.max(0, wideL - outL), Math.max(0, wideR - outR)] }), shown);
      if (q) best = better(best, { ...q, ledge, u, dir, dx: q.xs, high: Math.max(highOf(me, made, u), highOf(foe, its, u)) });
      if (best?.covers === 0) return best;
    }
  }
  return best;
}
// Whether the surface still has all the room it takes, to the sides and over it (S: one of these).
function fits({ ledge, zone: [l, r], high }) {
  const q = ledge.geom(), ends = q && endsOf(ledge);
  return !!q && q.x1 + l >= ends[0] - 2 && q.x1 + r <= ends[1] + 2 && above(ledge) >= high;
}
// Whether these two would both build one and let them loose on each other. Nobody else has to do with a giant in a fight.
const rival = (me, foe) => !!foe.design.plan && foe.design.plan === me.design.plan && foe.design.fight?.ultra === me.design.fight?.ultra;
// Whose giant wins: drawn once for each duel, evenly, from numbers of its own (no other draw in the duel changes for it).
const winners = new WeakMap();
function winnerOf(D) {
  if (!winners.has(D)) winners.set(D, D.fighters[hash(Math.floor(clockNow()), ...D.fighters.map(o => Math.round(o.x))) < 0.5 ? 0 : 1]);
  return winners.get(D);
}
// Whether the giant of this fighter (f) can not come now. The duel asks before it lets one loose (mayUnleash in fights.js). With room for both
// it's always the one that wins who lets them loose. (One shown by itself comes for whoever it was asked of, smaller where there is little room.
// Asked for on somebody who has no giant either, it's only cushions out of its pockets.)
export function barred(D, { me, stands }) {
  const foe = D.fighters.find(o => o !== me);
  return D.alone ? !stands : !rival(me, foe) || !roomForTwo(me, foe) || winnerOf(D) !== me;
}

// ---------- what they do ----------
// The blows, when each of them lands, and what comes of the last one: nothing holds the head any more and it comes down (DROPS), through what
// still stands there (CRUSHED), onto the ground (DOWN); its builder in the heap (HEAP_AT); the other one on its way down to the ground.
const HOOK = 1500, HAMMER = 2280, CLASH = 3080, LOW = 3860, LAST = 4780, DROPS = LAST + 130, DOWN = DROPS + 350, HEAP_AT = DOWN + 560, CLIMBS = LAST + 1340, OVER = CLIMBS + 600;
const CUT = [28, 49], CRUSHED = DROPS + (DOWN - DROPS) * Math.sqrt((CUT[1] - CUT[0]) / CUT[1]);     // (what the last blow takes out of it, from and to where over the ground)
const GOES_BACK = 14;                  // how far a blow pushes one of them back
const HEAP = { wide: 58, high: 25, seat: 11 };   // the loser's, round where its giant stood (seat: its builder's pixels)
const betweenOf = (a, b) => a.half + APART + b.half;
const markAt = (marks, k, t) => (marks[k] ? along(t, marks[k]) : 0), sidesOf = to => (to > 0 ? ['R', 'L'] : ['L', 'R']);
// The pose that makes of it at time t (giantOf). to: the way it looks (1 right, -1 left). `near`, `far`: its arms, the near one is the one on the
// other one's side; legN, legF, stepN, stepF the same for its legs; x: how far it has gone that way; lean: over that way, below 0 the other way.
function poseAt(marks, t, to) {
  const at = k => markAt(marks, k, t), [N, F] = sidesOf(to), lean = at('lean');
  return { ['arm' + N]: at('near'), ['arm' + F]: at('far'), ['leg' + N]: at('legN'), ['leg' + F]: at('legF'), ['step' + N]: at('stepN'), ['step' + F]: at('stepF'),
    crouch: at('crouch'), lift: at('lift'), rot: to * lean, on: lean < 0 ? -to : to, squash: 0 };
}
// One of the two in the making, looking to the right. does(t, moves): what it does from then on, for each part of it a list of marks from t; the
// first is only when that begins, from wherever it is by then.
function fighter(made) {
  const F = { made, marks: { near: [[BUILT, 0], [BUILT + 130, 0.9]], far: [[BUILT, 0], [BUILT + 130, 0.6]] },
    does(t, moves) {
      for (const [k, [[from], ...list]] of Object.entries(moves)) {
        const old = F.marks[k] ?? [[0, 0]], at = t + from, v = along(at, old);
        F.marks[k] = [...old.filter(m => m[0] < at), [at, v], ...list.map(([ms, to, how]) => [t + ms, to, how])];
      }
    },
    // A point of its body at t, x from its place towards the other one.
    spot: (t, x, y) => { const q = pointOf(poseAt(F.marks, t, 1), made.parts.at(-1), x, y); return { x: q.x + markAt(F.marks, 'x', t), y: q.y }; } };
  return F;
}
const inPose = q => poseAt(Object.fromEntries(Object.entries(q).map(([k, v]) => [k, [[0, v]]])), 0, 1);
// How wide its body is `high` over the ground, from the middle to one side.
const wideAt = (made, high) => Math.max(...made.parts.at(-1).cells.filter(q => Math.abs(HIGH / 2 - q.y - high) < 5).map(q => Math.abs(q.x) + LONG / 2), 20);
// How far it has to go, and down or up, for its fist to be at `to` in the pose q.
function reach(made, q, to) {
  const arm = made.parts.find(p => p.name === 'armR'), f = arm ? pointOf(inPose(q), arm, arm.fist.x, arm.fist.y) : { x: made.half, y: -45 }, down = q.crouch + to.y - f.y;
  return { x: to.x - f.x, crouch: clamp(down, 0, 24), lift: clamp(-down, 0, 18) };
}
// All of it for these two, `first`: who strikes first ('A' wins).
function courseOf(madeA, madeB, first) {
  const between = betweenOf(madeA, madeB), A = fighter(madeA), B = fighter(madeB), [one, two] = first === 'A' ? [A, B] : [B, A];
  const across = ({ x, y }) => ({ x: between - x, y });            // (a point of the one, seen from the other)
  // A step into it, with its near foot, that lands just before the blow does.
  const steps = (F, t) => F.does(t, { stepN: [[-300], [-130, 12, early], [-15, 0, late]], legN: [[-300], [-130, 0.34], [-15, 0, late]] });
  // Struck: it slides back, leans over and comes up again.
  const reels = (F, t, k = 1) => F.does(t, { x: [[0], [170, -GOES_BACK * k, early], [600, -5]], lean: [[0], [130, -0.2 * k, early], [440, 0.03], [560, 0]], crouch: [[0], [110, 7, early], [430, 0]], far: [[0], [120, 1.9, early], [470, 0.6]] });

  // From below into the chest. (The other one has its arms up by then.)
  {
    const t = HOOK, q = { near: 1.42, lean: 0.17, crouch: 0 };
    two.does(t, { near: [[-210], [-60, 2.3, early], [0, 2.4], [130, 2.9, early], [480, 0.9]], far: [[-210], [-60, 1.2, early]] });
    const r = reach(one.made, q, across(two.spot(t, wideAt(two.made, 45) - 7, -43)));
    steps(one, t);
    one.does(t, { near: [[-330], [-120, 0.05], [0, q.near, late], [70, 1.5], [430, 0.9]], far: [[-330], [-120, 1.4], [0, 0.3, late], [430, 0.6]], lean: [[-330], [-120, -0.17], [0, q.lean, late], [70, 0.18], [400, 0]],
      crouch: [[-330], [-120, 10], [0, r.crouch, late], [70, r.crouch], [400, 0]], x: [[-330], [-120, -9], [0, r.x, late], [70, r.x + 1], [440, 6]] });
    reels(two, t);
  }
  // Up with both feet, and down on the head of the other one, who gets an arm in between.
  {
    const t = HAMMER, q = { near: 1.95, lean: 0.14, crouch: 0 }, arm = one.made.parts.find(p => p.name === 'armR');
    one.does(t, { near: [[-250], [-70, 2.35, early], [0, 2.35]] });
    const hand = arm ? pointOf(poseAt(one.marks, t, 1), arm, arm.fist.x, arm.fist.y * 0.7) : { x: 60, y: -70 }, r = reach(two.made, q, across({ x: hand.x + markAt(one.marks, 'x', t), y: hand.y }));
    two.does(t, { near: [[-380], [-130, 3.05], [-60, 3.05], [0, q.near, late], [90, 1.5], [460, 0.9]], far: [[-380], [-130, 2], [0, 0.4, late], [460, 0.6]], lean: [[-380], [-130, -0.13], [0, q.lean, late], [90, 0.16], [430, 0]],
      crouch: [[-380], [-150, 17], [-60, 0, early], [0, r.crouch], [90, 9], [420, 0]], lift: [[-150], [-60, Math.max(13, r.lift + 5), early], [0, r.lift], [90, 0, late]], x: [[-380], [-130, -8], [0, r.x, late], [90, r.x + 2], [480, 5]] });
    one.does(t, { near: [[0], [100, 0.7, early], [500, 0.9]] });
    reels(one, t, 0.8);
  }
  // Both at once, head against head.
  {
    const t = CLASH, lean = 0.27, front = made => Math.max(...made.parts.at(-1).cells.filter(q => q.y < -56).flatMap(q => [0, HIGH].map(up => pointOf(inPose({ lean, crouch: 2 }), made.parts.at(-1), Math.abs(q.x) + LONG / 2, q.y - up).x)));
    for (const F of [A, B]) {
      steps(F, t);
      const x = between / 2 + 1 - front(F.made);
      F.does(t, { lean: [[-370], [-120, -0.21], [0, lean, late], [50, lean], [210, -0.2, early], [600, 0]], x: [[-370], [-120, -10], [0, x, late], [50, x], [230, -GOES_BACK, early], [640, -5]], crouch: [[-370], [-120, 9], [0, 2, late], [230, 8], [560, 0]],
        near: [[-370], [-120, 0.3], [0, 0.1], [210, 1.9, early], [600, 0.9]], far: [[-370], [-120, 1.5], [0, 2], [210, 1.7], [600, 0.6]] });
    }
  }
  // Low, and there goes a leg.
  {
    const t = LOW, q = { near: 1.1, lean: 0.12, crouch: 0 };
    B.does(t, { near: [[-240], [-80, 1.9, early]] });
    const r = reach(A.made, q, across(B.spot(t, 29, -15)));
    steps(A, t);
    A.does(t, { near: [[-350], [-120, -0.1], [0, q.near, late], [90, 1.5], [450, 0.8]], far: [[-350], [-120, 1.5], [0, 0.5, late], [450, 0.6]], lean: [[-350], [-120, -0.16], [0, q.lean, late], [80, 0.13], [430, 0]],
      crouch: [[-350], [-120, 15], [0, r.crouch, late], [80, r.crouch], [460, 0]], x: [[-350], [-120, -8], [0, r.x, late], [80, r.x + 2], [470, 4]] });
    B.does(t, { x: [[0], [150, -9, early], [560, -6]], lean: [[0], [150, 0.13, early], [330, 0.05], [520, 0.09], [700, 0.02]], legN: [[0], [90, -0.45, early], [420, 0]], near: [[0], [130, 2.3, early], [330, 1.2], [520, 2], [700, 1]], far: [[0], [130, 2.5, early], [330, 1.6], [520, 2.3], [700, 0.8]], crouch: [[0], [110, 5, early], [500, 0]] });
  }
  // All it has, right through. Then it pulls its arm out, and there is nothing under the other one's head any more.
  {
    const t = LAST, q = { near: 1.5, lean: 0.1, crouch: 0 };
    B.does(t, { lean: [[-130], [0, 0], [110, -0.05], [DROPS - t, 0]], near: [[-200], [-40, 1.8, early], [120, 2.5, early], [400, 3]], far: [[-200], [-40, 1.8, early], [120, 2.7, early], [400, 3]], crouch: [[-100], [0, 0], [DROPS - t, 0], [DOWN - t, CUT[1], late]] });
    const r = reach(A.made, q, across(B.spot(t, 13, -(CUT[0] + CUT[1]) / 2)));
    steps(A, t);
    A.does(t, { near: [[-470], [-130, -0.35], [0, q.near, late], [120, 1.55], [330, 1.3], [650, 0.8]], far: [[-470], [-130, 1.9], [0, 0.2, late], [330, 0.9], [650, 0.6]], lean: [[-470], [-130, -0.3], [0, q.lean, late], [120, 0.12], [330, -0.04], [480, 0]],
      crouch: [[-470], [-130, 16], [0, r.crouch, late], [120, r.crouch], [380, 2], [480, 0]], x: [[-470], [-130, -19], [0, r.x, late], [120, r.x + 3], [310, 0], [700, 2]] });
    B.does(t, { x: [[0], [120, -GOES_BACK + 2, early], [DOWN - t, -GOES_BACK + 2]] });
    // The ground throws it up as the other one comes down. Then it holds a hand out, and down that its builder goes.
    A.does(DOWN, { lift: [[0], [90, 7, early], [190, 0, late]], near: [[60], [260, 2.2, early], [640, 2.8]], far: [[60], [260, 2, early], [640, 0.6]] });
    A.does(CLIMBS, { crouch: [[-370], [-150, 10]], lean: [[-370], [-150, 0.13]], near: [[-370], [-150, 0.42]] });
  }
  return { A: A.marks, B: B.marks };
}
// Both courses for these two (who strikes first), and how far each of them gets from its place to its own side, away from the other one, in
// either of them (in its pixels): one leans far back, the other one is pushed there.
const courses = new WeakMap();
function coursesOf(madeA, madeB) {
  const known = courses.get(madeA) ?? new WeakMap();
  if (!known.has(madeB)) {
    const list = ['A', 'B'].map(first => courseOf(madeA, madeB, first)), far = (made, k, end) => Math.max(...list.map(c => sweep(made, c[k], end)));
    courses.set(madeA, known.set(madeB, { list, outs: [far(madeA, 'A', OVER), far(madeB, 'B', DROPS)] }));
  }
  return known.get(madeB);
}
const sweepsOf = (madeA, madeB) => [...coursesOf(madeA, madeB).outs];
function sweep(made, marks, end) {
  let far = 0;
  for (let t = BUILT; t <= end; t += 30) {
    const pose = poseAt(marks, t, 1), x = markAt(marks, 'x', t);
    for (const p of made.parts) for (const [qx, qy] of p.box) far = Math.max(far, -x - pointOf(pose, p, qx, qy).x);
  }
  return far;
}

// ---------- the blow ----------
// Rays out of the point (x, y), `far` screen pixels long; and on the ground cracks, and clouds of dust that rise and roll off both ways.
function crash(me, x, y, far, ground) {
  const t0 = clockNow(), q = Math.max(2, Math.round(far / 34)), colors = [SOFT[0], ownColor(me, 'main'), '#FFD15C'], n = ground ? 13 : 16;
  const cracks = ground ? [-1, 1].flatMap(side => { let r = 0; return Array.from({ length: 17 }, (_, c) => { if (Math.random() < 0.4 && r < 4) r++; return [side * (c + 1), r]; }); }) : [];
  const prop = { kind: 'crash', owner: me, aboveFloor: true, draw(now) {
    const ms = now - t0, { ctx } = env, a = ctx.globalAlpha, box = (color, bx, by, w, h) => { ctx.fillStyle = color; ctx.fillRect(Math.round(bx), Math.round(by), Math.round(w), Math.round(h)); };
    if (ms > 1500) { props.delete(prop); return; }
    ctx.globalAlpha = a * 0.75 * (1 - late(ms / 1500));
    for (const [c, r] of cracks) box('#3E3229', x + (c - 0.5) * 1.6 * q, y + r * q, 1.6 * q, q);
    const k = ms / 1000;
    if (ground && k < 1) for (const side of [-1, 1]) for (let i = 0; i < 26; i++) {
      // (Those in front are low and quick, those behind stay, and rise.)
      const back = (i % 13) / 13, w = q * (3.5 + 4.5 * hash(i, side, 5)) * Math.min(1, 4 * k + 0.4) * (1 - 0.5 * k), d = far * (1.35 - 1.1 * back) * easeOut(k) * (0.8 + 0.4 * hash(i, side, 3));
      const h = far * (0.05 + 0.34 * back * hash(i, side, 9)) * easeOut(Math.min(1, 1.6 * k));
      ctx.globalAlpha = a * 0.9 * (1 - k * k);
      box(DUST[i % 3], x + side * d - w / 2, y - h - w, w, w);
      box(SOFT[0], x + side * d - w / 2, y - h - w, w, w / 4);
    }
    const r = ms / 300;
    if (r < 1) for (let i = 0; i < n; i++) {
      const angle = ground ? -Math.PI * (i + 0.5) / n : 2 * Math.PI * i / n, long = far * (i % 2 ? 1 : 0.68), out = long * easeOut(r);
      ctx.globalAlpha = a * (1 - r * r);
      for (let d = Math.max(0.22 * long, out - 0.5 * long * (1 - r)); d < out; d += 1.5 * q) box(colors[i % 3], x + Math.cos(angle) * d - q, y + Math.sin(angle) * d - q, 2 * q, 2 * q);
    }
    ctx.globalAlpha = a;
  } };
  props.add(prop);
}
// All the air out at the back as something goes right through: clouds out of (x, y) that way, `far` screen pixels, wider and wider.
function blast(me, x, y, far, way) {
  const t0 = clockNow(), q = Math.max(1, far / 60), colors = [SOFT[0], DUST[0], ownColor(me, 'main'), SOFT[1], DUST[1]];
  const prop = { kind: 'crash', owner: me, aboveFloor: true, draw(now) {
    const k = (now - t0) / 520, { ctx } = env, a = ctx.globalAlpha;
    if (k >= 1) { props.delete(prop); return; }
    ctx.globalAlpha = a * 0.92 * (1 - k * k);
    for (let i = 0; i < 34; i++) {
      const out = (0.25 + 0.75 * hash(i, 1, 4)) * easeOut(k), w = q * (4 + 7 * hash(i, 2, 4)) * Math.min(1, 0.5 + 3 * k) * (1 - 0.7 * k), bx = x + way * far * out - w / 2, by = y + (hash(i, 3, 4) - 0.5) * far * (0.22 + 0.75 * out) - w / 2;
      ctx.fillStyle = colors[i % 5];
      ctx.fillRect(Math.round(bx), Math.round(by), Math.round(w), Math.round(w));
    }
    ctx.globalAlpha = a;
  } };
  props.add(prop);
}
// Feathers out of (x, y), that take their time to come down. (With nobody left on the screen that ends sooner: playergiantbody.js.)
function feathers(me, x, y, u, n, way = 0) {
  const t0 = clockNow(), list = [], prop = { kind: 'feathers', owner: null, aboveFloor: true, drawFront(now) {
    const { ctx } = env, a = ctx.globalAlpha, ends = cast.length ? Infinity : prop.ends ??= now + 400;
    for (const f of list) {
      const t = (now - t0) / 1000, age = Math.max((now - t0) / f.life, 1 - (ends - now) / 400), X = f.x + f.vx * t + Math.sin(t * 5) * 4, Y = f.y + f.vy * t + 0.5 * f.g * t * t;
      if (age >= 1) continue;
      ctx.globalAlpha = a * (age > 0.6 ? (1 - age) / 0.4 : 1);
      for (const [c, r, color] of FEATHER) { ctx.fillStyle = color; ctx.fillRect(Math.round(X + c * f.scale), Math.round(Y + r * f.scale), f.scale, f.scale); }
    }
    ctx.globalAlpha = a;
    if (now >= ends || now - t0 > 1900) props.delete(prop);
  } };
  for (let i = 0; i < n; i++) {
    const a = rand(-1.5, 1.5) + 0.7 * way, v = rand(12, 74) * u;
    list.push({ x: x + Math.sin(a) * v * 0.4, y: y - Math.cos(a) * v * 0.55, vx: Math.sin(a) * v * 0.45, vy: rand(-6, 9) * u, g: rand(4, 12) * u, life: rand(900, 1900), scale: Math.max(1, Math.round(u * rand(0.4, 0.8))) });
  }
  props.add(prop, me);
}
// Something heavy came down there: dust to both sides.
function dusty(x, y, u, wide, n) {
  for (const d of [-1, 1]) for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + d * rand(0.7, 1) * wide * u, y: y - rand(0, 2) * u, vx: d * rand(12, 52) * u, vy: -rand(3, 21) * u, g: 34 * u, life: rand(360, 680), size: rand(1.4, 4) * u / env.S, color: DUST[k % 3], shrink: true, fade: 0.9, aboveFloor: true });
}

// It slides that way (dir) over the ground under its feet, and that goes up in dust behind them.
function skids(x, y, u, dir, n) {
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x - dir * rand(-30, 34) * u, y: y - rand(0, 3) * u, vx: -dir * rand(-14, 46) * u, vy: -rand(4, 30) * u, g: 40 * u, life: rand(420, 760), size: rand(2.4, 6.5) * u / env.S, color: DUST[k % 3], shrink: true, fade: 0.9, aboveFloor: true });
}

// The way a fist took, behind it: add(x, y) every frame of a swing. (Its own color, also if it is somebody else's thing.)
function trailOf(me, u, owner) {
  const points = [], colors = [SOFT[0], ownColor(me, 'main')], LASTS = 230;
  const prop = { kind: 'trail', owner, layer: -1, aboveFloor: true, draw(now) {
    const { ctx } = env, a = ctx.globalAlpha;
    while (points.length && now - points[0].t > LASTS) points.shift();
    if (!points.length) props.delete(prop);
    points.forEach(({ x, y, t }, i) => {
      const left = 1 - (now - t) / LASTS, w = Math.max(1, Math.round((2 + 15 * left) * u));
      ctx.globalAlpha = a * 0.6 * left;
      ctx.fillStyle = colors[i % 3 ? 0 : 1];
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - w / 2), w, w);
    });
    ctx.globalAlpha = a;
  } };
  let was = null;
  return (x, y, now = clockNow()) => {
    // (Nothing behind one that hardly moves.)
    const fast = was && Math.hypot(x - was.x, y - was.y) > 0.08 * u * (now - was.now);
    if (!fast) { was = { x, y, now }; return; }
    if (!props.has(prop)) props.add(prop);
    if (was && now - was.now < 100) { const n = Math.ceil(Math.hypot(x - was.x, y - was.y) / (5 * u)); for (let k = 1; k < n; k++) points.push({ x: lerp(was.x, x, k / n), y: lerp(was.y, y, k / n), t: lerp(was.now, now, k / n) }); }
    points.push({ x, y, t: now }); was = { x, y, now };
  };
}

// ---------- a giant and who steers it ----------
function steered(me, made, { ledge, u, to, dx, owner = me, duel, every }) {
  const { gen } = me, p = me.pose, s = me.s, [N, F] = sidesOf(to), q0 = ledge.geom();
  let here = { x: q0.x1 + dx, y: q0.y }, last = clockNow(), has = null, trail = null;
  const M = { me, u, to, N, F, giant: null, mender: null, marks: {}, x: 0, thumps: [], rides: false, eyes: 'center', shut: -Infinity,
    // Whether it's still ours to move: not once it does something else, or is in somebody's hand.
    get mine() { return me.gen === gen && !me.held && cast.includes(me); },
    ground() { const q = ledge.geom(); if (q) here = { x: q.x1 + dx + to * M.x * u, y: q.y }; return here; } };
  // Whether there is still something under the heap it can be.
  const lies = () => { const q = ledge.geom(), { x } = M.ground(); return !!q && x >= q.x1 - 2 && x <= q.x2 + 2; };
  // Off the ground: from now on it's moved by hand.
  M.takesOff = () => { Object.assign(me, { anchor: null, dest: null, moving: true }); if (me !== owner) has = holding(me, owner); };
  M.builds = () => { trail = trailOf(me, u, owner); M.giant = giantOf(me, M.ground, u, to, made, { ...FIGHTS, owner, fly: FLY, takes: TAKES, lies, sits: () => cast.includes(me) && !me.held }); M.rides = true; last = clockNow(); };
  // The time t of the scene, for the giant and for the small one on its head. strikes: its fist is on its way.
  M.pose = (t, strikes) => {
    M.x = markAt(M.marks, 'x', t);
    Object.assign(M.giant.pose, poseAt(M.marks, t, to), { eyes: t < M.shut ? 'closed' : M.eyes,
      squash: M.thumps.reduce((sum, [t1, k]) => (t < t1 ? sum : sum + k * Math.exp((t1 - t) / 110) * Math.cos((t - t1) / 42)), 0) });
    const f = strikes && M.fist();
    if (f) trail(f.x, f.y);
    if (M.rides && M.mine) ride(t);
  };
  function ride(t) {
    const now = clockNow(), c = M.giant.crown(), P = M.giant.pose, k = 1 - Math.exp((last - now) / 40);
    last = now;
    // (It rises with every row that is there: a hop from one to the next.)
    if (!M.giant.built()) {
      const w = Math.sin(t / 42);
      Object.assign(me, { x: c.x, y: lerp(me.y, c.y, k), rot: c.rot, rotAround: 'feet' });
      Object.assign(p, { armL: 1.7 + 1.1 * w, armR: 1.7 - 1.1 * w, legs: Math.floor(t / 90) % 2 ? 'walkA' : 'walkB', eyes: 'center' });
      return;
    }
    M.mender ??= menderOn(me, M.giant, { every, owner });
    const going = P['step' + N] > 3 || P['step' + F] > 3, low = P.crouch > 9 ? 'squash' : 'normal';
    // With its hands free it steers: what they do, the giant does in the same moment.
    const busy = M.mender.frame(now);
    if (!busy) Object.assign(p, { ['arm' + N]: Math.max(0, P['arm' + N]), ['arm' + F]: Math.max(0, P['arm' + F]), eyes: P.eyes,
      legs: going ? (P['step' + N] > 3 === N > 'M' ? 'walkA' : 'walkB') : Math.max(P['leg' + N], P['leg' + F]) > 0.2 ? 'spread' : 'stand' });
    if (me.target.bh !== me.shapes[busy ? 'normal' : low].bh) setShape(me, busy ? 'normal' : low);
  }
  M.fist = () => M.giant.fist('arm' + N);
  // It comes down hard at t (k: how hard): the ground feels it.
  M.thump = (t, k, wide = 42) => { M.thumps.push([t, 0.09 * k]); const o = M.ground(); dusty(o.x, o.y, u, wide, Math.round(12 * k)); };
  // Nobody is on it any more.
  M.getsOff = () => { M.rides = false; M.mender?.ends(); setShape(me, 'normal'); };
  // Down again on what it's built on, at x (screen).
  M.stands = x => {
    const q = ledge.geom(), [lo, hi] = endsOf(ledge);
    arrive(me, { ledge, dx: clamp(x, Math.min(lo + halfOf(me), hi), Math.max(hi - halfOf(me), lo)) - q.x1, rest: 'stand' });
    settled(me);
  };
  // Over, or cut short: the giant comes apart, and whoever is still up there falls from there. (frees: the duel has it again, `keeps`.)
  M.letsGo = () => {
    const { jump } = me;
    M.mender?.ends(); M.giant?.letGo();
    if (M.mine && !me.anchor && (me === owner || has?.())) { me.y -= jump; settled(me); if (me !== owner) falls(me, duel); }
    M.frees?.();
  };
  return M;
}
function settled(me) {
  Object.assign(me, { jump: 0, bob: 0, rot: 0, rotAround: 'feet' });
  Object.assign(me.pose, { armL: 'side', armR: 'side', legs: 'stand', stride: 0, eyes: 'center' });
  setShape(me, 'normal');
}
// Whoever was in somebody's hand falls from there. The two of the duel it's in, if any, do by themselves (fights.js), also when that
// has just been called off, so that there aren't two falls of the same one.
function falls(o, duel) {
  if (duel?.fighters.includes(o)) return;
  fallDown({ me: o, n: o.gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
}
// A big leap, turning over backwards, to where its giant will be, for each of them. also(t): every frame, t ms from its end (below 0).
async function leapBack(g, Ms, also = () => {}) {
  const from = Ms.map(({ me }) => ({ x: me.x, y: me.y - me.jump })), S = env.S;
  const ms = clamp(300 + Math.max(...Ms.map((M, i) => Math.hypot(M.ground().x - from[i].x, M.ground().y - from[i].y))) / S * 1.1, 360, 560);
  for (const { me } of Ms) { setShape(me, 'normal', 'front'); pulse(me, 'squash'); me.pose.eyes = 'center'; }
  await animate(90, g, t => also(-ms - 90 * (1 - t)));
  Ms.forEach((M, i) => {
    const { me } = M;
    if (!M.mine) return;
    M.takesOff();
    Object.assign(me, { ...from[i], jump: 0, bob: 0, rotAround: 'center' });
    Object.assign(me.pose, { armL: 'up', armR: 'up', legs: 'spread' });
    dusty(me.x, me.y, me.s, 3, 4);
  });
  await animate(ms, g, t => {
    Ms.forEach((M, i) => {
      const { me } = M, to = M.ground(), a = from[i], turn = (Math.sign(to.x - a.x) || 1) * Math.PI * 2;
      if (M.mine) Object.assign(me, { x: lerp(a.x, to.x, t), y: lerp(a.y, to.y, to.y > a.y ? t * t : easeOut(t)), jump: 4 * clamp(Math.abs(to.x - a.x) * 0.22, 11 * me.s, 24 * me.s) * t * (1 - t), rot: turn * easeInOut(t) });
    });
    also(-ms * (1 - t));
  });
  for (const { me, mine } of Ms) if (mine) { Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' }); pulse(me, 'squash'); dusty(me.x, me.y, me.s, 4, 5); }
}
// The scene from its beginning to `end`: each of the events once ([ms, what]), and every frame. (S: the room it has.)
async function plays(g, S, end, events, frame) {
  const list = [...events].sort((a, b) => a[0] - b[0]);
  await animate(end, g, k => {
    if (!fits(S)) throw GONE;
    const t = k * end;
    frame(t);
    while (list.length && list[0][0] <= t) list.shift()[1](t);
  });
}
// What it all stood on is gone or too narrow now, before the last blow: nobody is struck. As far as they are up, the giants come apart in the
// air, and their builders fall from there. A duel is off then, and lets the two of them down itself.
async function calledOff(g, strike, Ms, duel) {
  strike.due.clear();
  if (duel) Object.assign(duel, { settled: { off: true }, over: true });
  for (const M of Ms) M.letsGo();
  if (duel) return;
  if (!g.me.anchor) await fallDown(g, { dropped: true });
  settled(g.me);
}
// It went only after that blow, or there was no room for a giant in the first place (or it's no skin it goes against): cushions out of there,
// or out of its pockets, come down on whoever it is still for.
async function comesDown(g, strike, Ms = []) {
  const { me } = g, foes = [...strike.due], t0 = clockNow(), up = Ms[0]?.giant;
  const giant = up ?? giantOf(me, () => ({ x: me.x, y: me.y }), Math.ceil(0.7 * me.s), 1, madeOf(me), FIGHTS), from = up?.crown() ?? { x: me.x, y: me.y - me.jump - heightOf(me) };
  for (const o of foes) giant.fling(o, 260, 5, from, strike.its);
  for (const M of Ms) M.letsGo();
  giant.letGo();
  if (me.anchor) Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'center' });
  const fell = me.anchor ? null : fallDown(g, { dropped: true });
  fell?.catch(() => {});
  while (clockNow() - t0 < 440) await tick(g);
  foes.forEach(strike);
  await fell;
  settled(me);
}

// ---------- the two of them ----------
// How often one that is ahead has a new block in its hand, and one that isn't (ms).
const QUICK = 48, SLOW = 74;
async function both(g, foes, strike, S, [madeA, madeB], duel) {
  const { ledge, u, dir } = S, [foe, ...others] = foes, me = g.me, [firstA, firstB] = coursesOf(madeA, madeB).list, first = Math.random() < 0.5 ? 'A' : 'B';
  const A = steered(me, madeA, { ledge, u, to: dir, dx: S.dx[0], every: QUICK }), B = steered(foe, madeB, { ledge, u, to: -dir, dx: S.dx[1], owner: me, duel, every: QUICK }), Ms = [A, B], [one, two] = first === 'A' ? [A, B] : [B, A];
  const marks = first === 'A' ? firstA : firstB, scale = u / me.s;      // (speeds are in its builder's pixels)
  A.marks = marks.A; B.marks = marks.B;
  const swings = new Map([[A, []], [B, []]]);
  for (const [M, t, before] of [[one, HOOK, 150], [two, HAMMER, 110], [A, LOW, 150], [A, LAST, 170]]) swings.get(M).push([t - before, t + 60]);
  const toA = dir > 0 ? 'left' : 'right', toB = dir > 0 ? 'right' : 'left';
  let shot = null, landed = null, climbs = null, played = false;   // landed: its loser's place, once it is down there; played: all of it, to its end
  const shakes = (t, k) => { for (const M of Ms) M.giant.shakes(k); };
  // A blow of M lands at p on the other one: so many blocks (most, no further than r from there) fly out of that, on with the blow and up, and some of them back.
  const knocks = (M, p, r, most, k = 1) => {
    const O = M === A ? B : A;
    return O.giant.knock(p.x, p.y, r, most, () => [M.to * rand(20, 190) * (Math.random() < 0.72 ? 1 : -0.6) * k * scale, -rand(50, 250) * k * scale]);
  };
  const over = (M, h) => -M.giant.holeOn(h).y, high = h => over(B, h) > 56, low = h => over(B, h) < 30;
  const struck = (M, t) => { M.shut = t + 230; M.mender?.jolt(230, 5); };
  const fistOf = M => M.fist() ?? M.ground();
  // One of the blows that don't decide it: { by, most, r }.
  const lands = (M, r, most) => t => {
    const O = M === A ? B : A, f = fistOf(M), p = { x: f.x + M.to * 5 * u, y: f.y };
    knocks(M, p, r, most);
    crash(me, p.x, p.y, 44 * u, false);
    O.thump(t, 0.7, 40); shakes(t, 0.6);
    const o = O.ground();
    skids(o.x, o.y, u, M.to, 22);
    struck(O, t);
  };
  const heads = t => {
    const a = A.giant.spot(dir * 36, -88), b = B.giant.spot(-dir * 36, -88), p = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    for (const M of Ms) { knocks(M, p, 21, M === A ? 11 : 7, 1.1); M.thump(t, 0.9, 44); M.shut = t + 260; }
    crash(me, p.x, p.y, 58 * u, false);
    shakes(t, 1);
    for (const M of Ms) { const o = M.ground(); skids(o.x, o.y, u, -M.to, 26); }
    // (Both are thrown up, one of them much higher than the other. That costs it the time it would have needed.)
    A.mender?.jolt(260, 7);
    B.mender?.jolt(430, clamp((foe.y - heightOf(foe) - (ceiling() ?? 0)) / foe.s, 6, 26), dir);
    if (B.mender) { B.mender.every = SLOW; B.mender.goesFor(high); }
  };
  // (Down it goes, with a hole in the head still open.)
  const leg = t => { lands(A, 18, 10)(t); B.mender?.jolt(140, 4); B.mender?.goesFor(low); };
  const last = t => {
    const f = fistOf(A), hit = strike(foe);
    for (const o of others) (hit ? B : A).giant.fling(o, 420, 6, f, strike.its);
    if (!hit) throw SAVED;
    B.frees = keeps(foe, me, duel);
    // All of it that was there flies out at the back.
    const back = B.giant.spot(dir * 36, -(CUT[0] + CUT[1]) / 2);
    B.giant.cuts(...CUT, b => { const on = clamp((b.x - f.x) * dir / (40 * u), 0, 1); return [dir * rand(90, 260 + 260 * on) * scale, -rand(20, 250) * scale]; });
    blast(me, back.x, back.y, 120 * u, dir);
    crash(me, back.x - dir * 20 * u, back.y, 82 * u, false);
    B.shut = t + 90; A.thump(t, 0.8); shakes(t, 1);
    if (B.mender) B.mender.up = true;
  };
  // The head comes down on what still stands there, and that bursts out to both sides.
  const crushed = t => {
    const o = B.ground();
    B.giant.crushed(b => [(Math.sign(b.x - o.x) || 1) * rand(70, 260) * scale, -rand(20, 130) * scale]);
    dusty(o.x, o.y, u, 40, 22); A.thump(t, 0.6); shakes(t, 1);
  };
  const down = t => {
    const o = B.ground(), c = { x: foe.x, y: foe.y - foe.jump };
    B.getsOff(); shot = { ...c, t, rot: foe.rot };
    crash(foe, o.x, o.y, 104 * u, true);
    B.giant.spills(o.x, o.y - 40 * u, 26, 290 * scale, 0);
    feathers(me, o.x, o.y - 26 * u, u, 22);
    B.giant.crumble(0, () => endsOf(ledge) ?? [o.x - 1e4, o.x + 1e4], HEAP.wide, HEAP.high, HEAP.seat * foe.s / u);
    B.giant.fluff(900, 2000);
    A.thump(t, 1.5, 60); shakes(t, 1.5); A.mender?.jolt(300, 9);
  };
  try {
    await leapBack(g, Ms);
    if (!B.mine) throw GONE;
    for (const M of Ms) M.builds();
    await plays(g, S, OVER, [
      [0, () => { for (const M of Ms) M.eyes = 'center'; }], [BUILT + 10, t => { for (const M of Ms) { M.thump(t, 0.8); M.shut = t + 60; } }], [BUILT + 90, () => { A.eyes = toB; B.eyes = toA; }],
      [HOOK, lands(one, 16, 7)], [HAMMER, lands(two, 17, 6)], [HAMMER + 90, t => two.thump(t, 0.9)], [CLASH, heads], [LOW, leg],
      // (It sees what comes, and up it goes.)
      [LAST - 290, () => { if (B.mender) B.mender.up = true; }], [LAST - 60, () => { B.eyes = 'center'; }],
      [LAST, last], [CRUSHED, crushed], [DOWN, down], [DOWN + 190, t => A.thump(t, 0.7)], [DOWN + 60, () => others.forEach(strike)], [HEAP_AT, () => sits()],
      [CLIMBS, () => { climbs = { x: me.x, y: me.y - me.jump }; A.getsOff(); }],
    ], t => {
      if (!landed && !B.mine) throw GONE;
      for (const M of Ms) if (M.giant.phase !== 'heap') M.pose(t, swings.get(M).some(([from, end]) => t >= from && t <= end));
      if (shot && !landed && B.mine) flung(t);
      if (landed && foe.anchor === landed) foe.moving = false;   // (whoever has it in its grip says it moves: inGrip in fights.js)
      if (climbs) slides(t);
    });
    A.stands(me.x);
    pulse(me, 'squash');
    A.giant.melts(620);
    await wait(120, g);
    played = true;
  } catch (e) {
    if (e === SAVED) await sinks();
    else if (e === GONE) await (strike.due.has(foe) ? calledOff(g, strike, Ms, duel) : comesDown(g, strike, Ms));
    else throw e;
  } finally { for (const M of Ms) if (M !== B || !played) M.letsGo(); }

  // The last blow didn't take it: both giants come apart softly, and their builders come down with them.
  async function sinks() {
    const MS = 640, turned = Ms.map(M => M.me.rot);
    for (const M of Ms) { M.mender?.ends(); M.giant.melts(MS); }
    await animate(MS + 40, g, t => {
      if (t * MS >= 420) others.forEach(strike);
      Ms.forEach((M, i) => {
        if (!M.mine) return;
        Object.assign(M.me, { y: clamp(M.giant.top(), M.me.y, M.ground().y), rot: turned[i] * (1 - t) });
        Object.assign(M.me.pose, { armL: 'up', armR: 'up', legs: 'stand', eyes: 'center' });
      });
    });
    for (const M of Ms) if (M.mine && ledge.geom()) M.stands(M.me.x);
    if (!me.anchor) await fallDown(g, { dropped: true });
  }
  // Its builder is thrown off the head as that bursts, turns over once and comes down in the middle of it all.
  function flung(t) {
    const k = part(t, shot.t, HEAP_AT), o = B.ground();
    Object.assign(foe, { x: lerp(shot.x, o.x, k), y: lerp(shot.y, o.y, k * k), jump: 4 * 30 * u * k * (1 - k), rotAround: 'center', rot: lerp(shot.rot, dir * Math.PI * 2, k) });
    Object.assign(foe.pose, { armL: 'up', armR: 'up', legs: 'kick', eyes: 'wide' });
  }
  function sits() {
    const o = B.ground();
    if (B.mine) { B.stands(o.x); foe.pose.eyes = 'closed'; pulse(foe, 'squash'); }
    B.frees?.();
    for (const M of Ms) M.giant.clears(o.x, 15);
    for (const d of [-1, 1]) B.giant.spills(o.x + d * 16 * u, o.y - 12 * u, 3, 95 * scale, 1.4 * d);
    feathers(me, o.x, o.y - 8 * u, u, 12);
    landed = foe.anchor ?? {};
  }
  // Down the arm that is held out: onto the shoulder, along it, and off.
  function slides(t) {
    const f = A.fist() ?? A.ground(), o = A.ground(), c = A.giant.spot(dir * madeA.arm.x, -madeA.arm.up - 6);
    const h = part(t, CLIMBS, CLIMBS + 230), k = part(t, CLIMBS + 230, CLIMBS + 430), off = part(t, CLIMBS + 430, OVER);
    const x = off ? lerp(f.x, f.x + dir * 3 * me.s, off) : h < 1 ? lerp(climbs.x, c.x, h) : lerp(c.x, f.x, late(k)), y = off ? lerp(f.y - 4 * u, o.y, late(off)) : h < 1 ? lerp(climbs.y, c.y, h * h) : lerp(c.y, f.y - 4 * u, late(k));
    Object.assign(me, { x, y, jump: h < 1 ? 4 * 6 * me.s * h * (1 - h) : 4 * 3 * me.s * off * (1 - off), rot: h === 1 && !off ? -dir * 0.3 : 0 });
    Object.assign(me.pose, { armL: 'up', armR: 'up', legs: 'spread', eyes: toB });
  }
}

// Struck, but still up there: the duel leaves it alone until this is called, as whoever is in somebody's grip (inGrip in fights.js),
// and counts the blow then. (A friendly one stays where it sits, as somebody who was let go of; any other goes down.)
function keeps(foe, me, duel) {
  const f = duel?.f.get(foe), grip = { still: true, done: false, from: me };
  if (!f) return () => {};
  Object.assign(f, { heldBy: grip, hp: 1 });
  return () => { if (!grip.done) { grip.done = true; f.hp = 0; } };
}

export default {
  label: 'Giant',
  barred, rival,
  async ultra(g, targets, blow) {
    const me = g.me, foes = targets.filter(Boolean), [foe] = foes, made = takeApart(me), duel = duelOn(), shown = !duel || !!duel.alone;
    if (!foe || !isCurrent(g)) return;
    // Each of them is struck once, if it can be: only then it's seen to be. (due: who is still to be; its(o): where one is, for what is thrown at
    // it, as long as it does what it did as this began. After that, if it was struck, where it was then; else null.)
    const due = new Set(foes), runs = new Map(foes.map(o => [o, { gen: o.gen, took: false, at: null }]));
    const its = o => {
      const q = runs.get(o);
      if (cast.includes(o) && !o.held && o.gen === q.gen) q.at = { x: o.x, y: o.y, s: o.s }; else if (!q.took) return null;
      return q.at;
    };
    const strike = o => { const q = runs.get(o); if (due.delete(o)) { its(o); q.took = blow(o) !== false; } return q.took; };
    Object.assign(strike, { due, its });
    // (The duel has asked for room, but whoever watches had a moment after that to end what they did: there may be none any more.)
    const other = rival(me, foe) && takeApart(foe), S = other && (roomForTwo(me, foe, made, other, shown) ?? (shown ? roomForTwo(me, foe, made, other, true, 1) : null));
    if (S) blow.claim?.(foe);
    if (S) await both(g, foes, strike, S, [made, other], duel);
    else await comesDown(g, strike);
  },
};
