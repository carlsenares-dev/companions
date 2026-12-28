// A duel of two player skins with two beds. Each has its own at its end of what they stand on, the blanket in its own color, and a wall
// of three of its cushions in front of it, toward the middle. As long as somebody's bed stands it comes back: at the blow that would
// beat it, it pops, a light flies to its bed, the blanket bulges, a face looks out, and over its own wall it leaps, with one hit left.
// The other one uses that time. It has a carpet beater, which takes a cushion with every beat, and once a parcel with a burning cord,
// which takes up to three of them, throws both back and hurts nobody. When the wall is open, two beats do for the bed. Feathers
// everywhere: whoever has no bed any more doesn't come back the next time.
//
// It is a duel like any other (engine/fights.js), with its blows, judged as they always are: box, sword and the plain ones, nothing big.
// What is different about it the duel asks for, at a few places:
//   bows      after the bow each builds what it has
//   turn      a move of its own: on its way back, at the other one's wall, thrown back by a parcel
//   saves     whether somebody comes back after the blow that would beat it
//   undo      the end of it, however it comes: nothing is left of what they built, but the bed the winner still jumps on (joy)
//   joy       what the winner does first, or both of them when nobody has won
//   eyed      where whoever watches looks for a moment
// It has a look of its own at the time: whoever has more left wins when that is up, the beds first and then the hits.
//
// Not an ability itself: playerfight.js decides which duels are like this.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, chance, animate, wait, tick, paced, putSince, easeOut, isCurrent } from '../core.js';
import { cast, bodyAt, handPoint, pulse, resetPose, setShape, snapShape, spotPoint, spotScale, takesPlace } from '../companion.js';
import { FLOOR, attacksInFront, castleLeft, ceiling, floorStretches, showsAt, windowList } from '../world.js';
import { baseOf, travelTo } from '../travel.js';
import { chooseSpot, happyHop } from '../acts.js';
import { hooks } from '../hooks.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { HIGH, drawBlock, ownColor } from './playerblocks.js';
import { MATTRESS, OWN, bedOfOne, clothsFor, makeBed, makeWall, takenIn, wallPlaces } from './playerbedparts.js';
import { givesBed, hops, inBed, leavesBed, putsDown, standsUp, takesOut } from './playerbedtime.js';
import { sitDown } from './playerfort.js';
import { dust, handsOf, look, meanwhile } from './playerbox.js';
import { DARK, LIT, SHADE, TAU, WOOD, cloud, comesOut, gust, hold, inHand, paint, part, putAway, smooth } from './playersewing.js';

// ---------- how big it all is ----------
// From the middle of a bed, its maker's pixels: to its open side, to the far side of its wall, and where somebody stands outside that.
const OUT = 10, IN = 20, OUTSIDE = 31;
const LANE = [40, 66];           // between the two walls (pixels at screen size): at least, and at the most
const TALL = 43, STANDS = 24;    // the room it needs over the ground, for a leap over the other one; and as high it is most of the time
const VAULT = 26;                // so high its feet are in that leap: over the other one's hat, turning
const NEAR = 14;                 // so far apart are two of them, from middle to middle, that aren't in each other
// How it goes (a count can try others): hits    what each can take, and left: what it has left once it is back (the next blow is one too many)
//   most    ms from the bow on until it is over          rest    ms from one beat of the beater to the next, which itself takes 680
//   last    ms before that from when on whoever has more left ends it with one last blow, if the other one has no bed any more
//   raids   ms until the first try to get at the other one's bed while that one is up, and between two of them; and at the most how many
//   parcel  how often it takes the parcel, where it could     both    ... and how often the other one goes for its bed as well at that time
//   late    ms until whoever's bed that is comes for it
//   angry   how much quicker whoever has lost its bed is, heals: so many hits it has left then at least, rage: so many cushions fall to one beat of it
//   pace    how quick both are                          beds     so many beats at the bed itself in one go while the other one is away, and while that one is up
//   coup    how often the bed may be broken while its owner is on the way back into it: else it gets no more than its first beat then
//   again   ms from when one is back until the other one goes for its bed again      hurry   ms from the bow on from when they press on: at the next chance, two cushions to a beat, and no hits given back
export const RULES = { hits: 1.5, left: 0.75, most: 33000, last: 5000, hurry: 14000, rest: 250, raids: [1500, 3000, 7], again: 2000, late: 1500, parcel: 0.7, both: 0.35, angry: 1.3, heals: 1.5, rage: 2, pace: 1, coup: 0.3 };
const SPEED = 82;                // how fast they run (pixels at screen size a second)
const FLIES = 220, BURNS = 1200; // ms until a parcel stands there, and that its cord burns
const ASKS = 500;                // ms between two looks at who else is in the way

const FEATHER = sprite(`
..W
WWG
W..
`, { W: '#FFFFFF', G: '#D9D3C6' }, -1, -1), DOWN = ['#FFFFFF', '#FBF6EC', '#E6DDCD'];
const PLANK = ['#D2A878', '#B98A5C', '#8F6641'], WRECKED = '#5A3B24', PAPER = '#D9A469', CORD = '#5B4636', FIRE = ['#FFFFFF', '#FFF3A0', '#FFB23D', '#FF7A3D'];

// ---------- room for it ----------
// Whoever is in that part of a surface, or on the way there: { l, r } on screen, each with a bit of air.
function others(D, lo, hi, y, tall, counts = () => true) {
  const found = [];
  for (const o of cast) {
    if (D.fighters.includes(o) || !takesPlace(o) || !counts(o)) continue;
    const to = o.dest && spotPoint(o, o.dest);
    for (const box of [!o.moving && bodyAt(o, o.x, o.y, o.s, o.anchor?.rest), to && bodyAt(o, to.x, to.y, o.s, o.dest.rest)]) {
      if (box && box.b > y - tall && box.t < y + 1 && box.r > lo && box.l < hi) found.push({ l: box.l - 3 * env.S, r: box.r + 3 * env.S });
    }
  }
  return found;
}
// Where all of it fits on that surface, as near as possible to where they are: { base, from, to (from where the surface begins), sides }. alone: with
// nobody else in the way; else only whoever can't be asked to go counts.
function placeOn(D, base, [L, R], alone) {
  const q = base.geom(), U = env.S;
  if (!q || (base !== FLOOR && base.kind !== 'edge') || q.sit === false) return null;
  const [l, r] = [L, R].map(me => spotScale(me, { ledge: base })), tall = TALL * Math.max(l, r), ends = (OUT + IN) * (l + r), least = ends + LANE[0] * U;
  if ((q.room != null && q.room < tall) || q.y - (ceiling() ?? 0) < tall) return null;
  // (In front of the windows, as the big attacks are, or behind them as everybody: then all that stands there has to be seen, and only a leap may go behind one.)
  const ups = attacksInFront() ? [1] : [1, STANDS / 2 * l, STANDS * l];
  const lo = Math.max(q.x1, 0, D.area?.x1 ?? 0), hi = Math.min(q.x2, env.W, base === FLOOR ? castleLeft() : Infinity, D.area?.x2 ?? Infinity), wins = windowList();
  let free = (base === FLOOR ? floorStretches(lo, hi) : [[lo, hi]]).filter(([a, b]) => b - a >= least);
  const without = (from, to) => { free = free.flatMap(([a, b]) => (to <= a || from >= b ? [[a, b]] : [[a, from], [to, b]].filter(([u, v]) => v - u >= least))); };
  for (const o of takenIn({ l: lo, r: hi, t: q.y - tall, b: q.y })) without(o.l - U, o.r + U);
  for (const o of others(D, lo, hi, q.y, tall, o => alone || o.sleeping || o.held)) without(o.l, o.r);
  for (let x = lo + 1; free.length && x < hi; x += 4 * U) if (!ups.every(up => showsAt(base, x, q.y - up, wins))) without(x - 4 * U, x + 4 * U);
  const middle = (L.x + R.x) / 2;
  let best = null;
  for (const [a, b] of free) {
    const wide = Math.min(b - a, ends + LANE[1] * U), from = clamp(middle - wide / 2, a, b - wide), off = Math.abs(from + wide / 2 - middle);
    if (!best || off < best.off) best = { off, base, from: from - q.x1, to: from + wide - q.x1, sides: [{ me: L, dir: 1, at: from + OUT * l - q.x1, s: l }, { me: R, dir: -1, at: from + wide - OUT * r - q.x1, s: r }] };
  }
  return best;
}
// asked: somebody wants to see it now. Then the floor will do as well, when there is no room where they are.
function placeFor(D, asked) {
  const pair = [...D.fighters].sort((a, b) => a.x - b.x), bases = [...pair.map(me => baseOf(me.anchor)), ...(asked ? [FLOOR] : [])].filter((b, i, all) => all.findIndex(o => o.id === b.id) === i);
  for (const alone of [true, false]) for (const base of bases) { const place = placeOn(D, base, pair, alone); if (place) return place; }
  return null;
}
// Where it is on the screen now: { l, r, y }.
const boxOf = ({ base, from, to }) => { const q = base.geom(); return q && { l: q.x1 + from, r: q.x1 + to, y: q.y, q }; };
const inTheWay = (D, place) => { const o = boxOf(place); return !!o && others(D, o.l, o.r, o.y, TALL * env.S).length > 0; };
// Whoever stands there is asked to go: out at its nearer end, or somewhere else altogether.
function asksAway(D, place) {
  const o = boxOf(place), U = env.S;
  if (!o) return;
  const n = Math.ceil((o.r - o.l) / (12 * U)), points = Array.from({ length: n }, (_, i) => ({ x: o.l + (i + 0.5) * (o.r - o.l) / n, y: o.y }));
  hooks.makeRoom?.([...D.fighters, ...points], 12 * U, async g => {
    for (let k = 0; k < 12; k++) {
      const spot = chooseSpot(g.me, k ? {} : { near: { x: g.me.x < (o.l + o.r) / 2 ? o.l - 14 * U : o.r + 14 * U, y: o.y } }), pt = spot && spotPoint(g.me, spot);
      if (pt && (Math.abs(pt.y - o.y) > TALL * U || pt.x < o.l - 10 * U || pt.x > o.r + 10 * U)) { g.me.hurry = true; try { await travelTo(spot, g); } finally { g.me.hurry = false; } return; }
    }
  });
}

// ---------- the duel ----------
// Gives what each of the two does in the place of its bow (next: the bow, and what else comes with it, engine/abilities/playerplaces.js). It is
// settled then, for both of them, whether there is room: else it is a duel like any other, and without(g, foe, next) is what they do.
export function bedfight(D, without, asked) {
  const here = new Set();
  let place, ok = null, by = 0, all = null;
  return async (g, foe, next) => {
    here.add(g.me);
    while (here.size < 2) await tick(g);
    if (place === undefined) {
      place = (D.support?.step && placeFor(D, asked)) || null;
      if (place) asksAway(D, place);
      by = clockNow() + 2600;
    }
    if (!place) { await without(g, foe, next); return; }
    await next(g, foe);
    while (ok === null) {
      if (!inTheWay(D, place)) ok = true; else if (clockNow() > by) ok = false; else await tick(g);
    }
    if (!ok) { await without(g, foe, null); return; }                  // (they have bowed)
    all ??= begin(D, place);
    await all.builds(g);
  };
}
// Whether these two would have room for it, somewhere, if they were asked now.
bedfight.fits = (a, b) => !!a.anchor && !!b.anchor && !!placeFor({ fighters: [a, b] }, true);

function begin(D, place) {
  const { base } = place, its = D.parts.beds, { step, face, mark, bang, litUp, roomToward } = D.support, t0 = clockNow(), given = { area: D.area, ledges: D.ledges };
  let started = false, over = false, timeUp = false, final = null, both = false, asked = t0, seenBy = 0, parcels = [];
  const wrecks = [], falling = [];

  // ----- each of the two -----
  //   state     'up', or 'out' from the blow that would have beaten it until it stands again
  const sides = new Map(place.sides.map(({ me, dir, at, s }) => [me, { me, dir, at, s, f: D.f.get(me), foe: null, bed: null, wall: null, state: 'up', since: 0, leaps: false, cracked: false,
    parcel: true, blown: null, grief: false, light: null, coup: false, raids: 0, raiding: false, rages: false, raidAt: Infinity, eager: rand(300, 1700), sat: false }])), pair = [...sides.values()], [left, right] = pair;
  left.foe = right; right.foe = left;
  // (Blankets that tell from afar whose bed is whose.)
  [left.cloth, right.cloth] = clothsFor(left.me, right.me);
  for (const { me, f } of pair) {
    const { kit } = f, hp = Math.min(f.hp, RULES.hits), beside = foe => Math.min(roomToward(foe, 1, D), roomToward(foe, -1, D)) > 8 * env.S;
    f.quick *= RULES.pace;
    Object.assign(f, { ultra: null, stands: false, hp, max: hp, kit: { ...kit, moves: kit.moves.filter(m => !m.later), may: () => false, guards: () => false,
      fits: (m, foe, far) => kit.fits(m, foe, far) && (m.id !== 'box' || beside(foe)) } });       // (its box takes room on both sides)
  }
  const bedAt = q => { const o = base.geom(); return (o?.x1 ?? 0) + q.at; };
  const cushions = q => (q.wall && props.has(q.wall) && !q.wall.going ? q.wall.blocks.filter(b => b.there) : []);
  const stands = q => !!q.bed && props.has(q.bed) && !q.bed.going;
  // So far they can go: to the wall, to the bed when that is open, and to the end when there is no bed any more.
  const until = q => bedAt(q) + q.dir * (cushions(q).length ? IN + 4 : stands(q) ? OUT + 1 : -OUT) * q.s;
  const lookAt = (x, y, ms = 1100) => { if (over) return; D.eyed = { x, y }; seenBy = clockNow() + ms; };
  const cut = q => { q.f.answer = null; if (q.f.act) q.f.act.cut = true; };

  D.ledges = () => [base];
  D.beds = { sides: pair, place, told: [] };
  const hurries = () => clockNow() - t0 > RULES.hurry;
  const tell = (what, q) => D.beds.told.push({ t: clockNow() - t0, what, who: q?.me.design.id });

  // ----- on its feet -----
  // Whether a person has it in the hand, or has put it somewhere since: from there nothing moves it.
  const elsewhere = g => g.me.held || putSince(g);
  // Along the ground to x() on screen, as far as it gets.
  async function runs(g, x, fast = 1) {
    const { me } = g;
    let last = clockNow(), best = Infinity, since = last;
    for (;;) {
      const d = x() - me.x;
      if (Math.abs(d) < 1.5) break;
      face(me, { x: x() });
      await tick(g);
      const now = clockNow(), far = Math.min(Math.abs(d), SPEED * fast * env.S * Math.min(0.05, (now - last) / 1000));
      last = now;
      step(D, me, Math.sign(d) * far);
      // (Somebody in its way, or the end of the ground: this is as far as it gets.)
      if (Math.abs(d) < best - 0.5) { best = Math.abs(d); since = now; }
      me.jump = Math.max(0, me.jump - 1.5 * me.s); me.bob = 0; me.rot = 0.09 * Math.sign(d);
      if (now - since > 250) break;
    }
    me.pose.legs = 'stand'; me.rot = 0;
    if (me.jump > 0) { const up = me.jump; await animate(clamp(16 * up / me.s, 30, 130), g, t => { me.jump = up * (1 - t * t); }); me.jump = 0; }
  }
  // Through the air along the ground, dx on screen, `high` of its pixels, so many times round.
  async function flies(g, dx, high, ms, turns = 0) {
    const { me } = g, j0 = me.jump;
    let done = 0;
    me.rotAround = 'center';
    await animate(ms, g, t => {
      const x = dx * easeOut(t);
      step(D, me, x - done); done = x;
      me.pose.legs = me.view === 'side' ? 'walk' : 'spread';
      me.jump = j0 * (1 - t) + 4 * high * me.s * t * (1 - t);
      me.rot = Math.sign(dx) * TAU * turns * t;
    });
    Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
    me.pose.legs = 'stand';
    pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
    dust(me, () => me, 0, 4);
  }

  // High over the other one, once round, and down on its far side, or up on something `up` high. (Nowhere on that way they touch.)
  async function vaults(g, to, ms = 520, up = 0) {
    const { me } = g, x0 = me.x, j0 = me.jump, dir = Math.sign(to() - x0) || 1, top = Math.max(j0, VAULT * me.s);
    handsOf(me, 'up');
    Object.assign(me, { moving: true, rotAround: 'center' });
    try {
      await animate(ms, g, t => {
        me.x = lerp(x0, to(), smooth(part(t, 0.1, 0.74)));
        me.jump = t < 0.42 ? lerp(j0, top, easeOut(t / 0.42)) : lerp(top, up * me.s, part(t, 0.48, 1) ** 2);
        me.rot = dir * TAU * smooth(part(t, 0.05, 0.9));
        me.pose.legs = t < 0.9 ? 'spread' : 'stand';
      });
    } finally {
      const o = base.geom();
      Object.assign(me, { moving: false, rot: 0, rotAround: 'feet' });
      if (o && !elsewhere(g)) me.anchor = { ledge: base, dx: me.x - o.x1, rest: 'stand' };
    }
    me.pose.legs = 'stand'; handsOf(me, 'side');
    pulse(me, 'squash');
  }

  // ----- the beginning -----
  // To its end, the bed out of its pocket and down, plop, and one cushion after the other in front of it.
  async function builds(g) {
    const { me } = g, q = sides.get(me), out = -q.dir, p = me.pose, quick = paced(g, 0.7), home = () => bedAt(q) + q.dir * OUTSIDE * q.s;
    if (baseOf(me.anchor).id !== base.id) await travelTo({ ledge: base, dx: home() - base.geom().x1, rest: 'stand' }, g);
    await runs(g, home, 1.25);
    setShape(me, 'normal', 'front');
    const bed = q.bed = givesBed(me, makeBed(me, { ledge: base, x: bedAt(q) }, bedOfOne(q.dir), { cloth: q.cloth }));
    bed.me = me;
    bed.draw = askew(q, bed.draw, split); bed.drawFront = askew(q, bed.drawFront, torn);
    await takesOut(quick, bed, out);
    await putsDown(quick, bed, out, { ms: 420, over: 15 });
    const grows = meanwhile(bed.grow(g));
    const wall = q.wall = makeWall(me, { ledge: base, x: bedAt(q) }, wallPlaces(bed).filter(b => b.side === q.dir));
    wall.me = me;
    look(me, out);
    const arm = out < 0 ? 'armL' : 'armR', flying = [];
    for (const b of wall.blocks) {
      p[arm] = 2.7;
      await wait(60, g);
      flying.push(meanwhile(wall.put(g, b, handPoint(me, out < 0 ? 'L' : 'R'), { ms: 250, over: 9 }).then(() => dust(me, wall.at, b.x, 2))));
      await animate(110, g, t => { p[arm] = lerp(2.7, 0.6, easeOut(t)); });
    }
    await Promise.all([grows, ...flying]);
    handsOf(me, 'side');
    tell('built', q);
    // One look at each other, and a hop.
    face(me, q.foe.me);
    await animate(240, g, t => { me.jump = 4 * 3 * me.s * t * (1 - t); });
    me.jump = 0;
    await wait(160, g);
  }

  // ----- beaten, and back -----
  // Whether it comes back after this blow. (All that is said of it here holds from this moment on: nothing hits it, and whatever had hold of it hasn't.)
  function saves(me, S) {
    const q = sides.get(me), { f } = q;
    if (over || !S || q.state === 'down') return false;
    const power = S.power ?? 1;
    // (On its way there already: that one goes through thin air.)
    if (q.state === 'out') { f.hp = power + RULES.left; queueMicrotask(() => { f.hurt = null; }); return true; }
    if (!stands(q)) {
      // (Both of them in one exchange, and no bed for either: nobody has won.)
      if (q.foe.state === 'down' && clockNow() - q.foe.since < 120) { D.settled = { draw: true }; f.hp = 0; }
      Object.assign(q, { state: 'down', since: clockNow() });
      tell('beaten', q);
      return false;
    }
    // (The blow takes its hits from it next. What it wears for how many it has left goes on from there.)
    Object.assign(f, { max: f.max - f.hp + 1 + RULES.left, hp: power + RULES.left, dodging: true });
    Object.assign(q, { state: 'out', since: clockNow(), leaps: false, coup: hurries() || chance(RULES.coup) });
    S.freeze(); S.die();
    queueMicrotask(() => { f.hurt = null; });
    D.parts.extras?.drops(me);
    tell('out', q);
    return true;
  }
  // It has no bed any more, and that was the last of it.
  function beaten(q) {
    const { me, f } = q;
    if (me.alpha < 0.5) fx.puff(me.x, me.y - 6 * me.s, me.s);
    standsUp(me);
    Object.assign(me, { alpha: 1, moving: false });
    Object.assign(f, { hp: 0, hurt: null, dodging: false });
    q.state = 'down';
    D.decided ??= clockNow();
    tell('beaten', q);
  }
  // Thrown up, once over, and it is gone, in all its colors.
  function pops({ me }) {
    const s = me.s, y = me.y - me.jump - 6 * s;
    for (let i = 0; i < 26; i++) {
      const a = (i + rand(-0.2, 0.2)) / 26 * TAU, far = i % 2 ? 1 : 0.6, v = rand(9, 13) * far * s;
      fx.emit({ kind: 'square', x: me.x + Math.cos(a) * 5 * far * s, y: y + Math.sin(a) * 6 * far * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2 * s, g: 16 * s,
        life: rand(420, 620), size: rand(1.2, 2.2), color: ownColor(me, ['main', 'second', 'bright'][i % 3], i), shrink: true, fade: 1 });
    }
    for (const way of [-1, 1]) fx.star(me.x + way * 7 * s, y - 5 * s, 520);
  }
  async function comesBack(g, q) {
    const { me, bed, dir } = q, s = me.s, p = me.pose, away = Math.sign(me.x - q.foe.me.x) || -dir;
    resetPose(me);
    setShape(me, 'normal', 'front');
    Object.assign(p, { eyes: 'closed', armL: 'up', armR: 'up' });
    me.tint = litUp(me, 420);
    lookAt(me.x, me.y - 10 * s, 700);
    let done = 0;
    const j0 = me.jump;
    me.rotAround = 'center';
    await animate(330, g, t => {
      const x = away * 13 * env.S * t;
      step(D, me, x - done); done = x;
      me.jump = j0 * (1 - t) + 17 * easeOut(t) * s; me.rot = away * 0.75 * TAU * t; p.legs = 'spread';
    });
    pops(q);
    // A light in its color, over to its bed in an arc.
    const from = { x: me.x, y: me.y - me.jump - 6 * s }, way = Math.abs(from.x - bedAt(q));
    Object.assign(me, { alpha: 0, rot: 0, rotAround: 'feet', jump: 0, tint: null });
    resetPose(me);
    q.light = from;
    const light = { kind: 'bedfight', owner: null, me, ledge: base, dx: 0, x: from.x, y: from.y, drawFront() {
      if (!q.light) return;
      const { x, y } = q.light;
      paint(x, y, Math.PI / 4, s, box => { box(-2, -2, 4, 4, ownColor(me, 'main')); box(-1.1, -1.1, 2.2, 2.2, '#FFFFFF'); });
      for (let i = 0; i < 2; i++) fx.emit({ kind: 'square', x: x + rand(-1.5, 1.5) * s, y: y + rand(-1.5, 1.5) * s, vy: 3 * s, life: rand(240, 420), size: rand(0.8, 1.5), color: ownColor(me, i ? 'bright' : 'main', i), shrink: true, fade: 1 });
    } };
    props.add(light);
    try {
      await wait(110, g);
      await animate(clamp(way / env.S * 6, 380, 620), g, t => {
        const e = smooth(t), y = me.y - MATTRESS * s;
        q.light = { x: lerp(from.x, bedAt(q), e), y: lerp(from.y, y, e) - 4 * 13 * env.S * e * (1 - e) };
      });
    } finally { q.light = null; props.delete(light); }
    // (From here on that is where it is.)
    const o = base.geom();
    Object.assign(me, { x: bedAt(q), y: o?.y ?? me.y, anchor: { ledge: base, dx: q.at, rest: 'stand' }, moving: false });
    if (stands(q)) await inBed(g, bed, g => outOfBed(g, q));
    if (!stands(q)) { beaten(q); return; }
    Object.assign(q, { state: 'up', leaps: false });
    Object.assign(q.f, { dodging: false, hurt: null, answer: null, seen: null, next: clockNow() + 150, open: 0 });
    D.calm = clockNow() + 100;
    // (The other one was at its bed all the while: not again at once.)
    if (q.foe.raidAt < Infinity) q.foe.raidAt = Math.max(q.foe.raidAt, clockNow() + RULES.again);
    tell('back', q);
  }
  // The blanket bulges, a face looks out from under it, up it jumps, onto its own wall, and down in front of it, or right over the other one, who is there.
  async function outOfBed(g, q) {
    const { me, bed, dir } = q, s = me.s, p = me.pose, under = { who: me, k: 0, ...OWN, high: 18 };
    lookAt(bed.x, bed.y - 8 * s, 1600);
    bed.under.push(under);
    sitDown(me); snapShape(me); handsOf(me, 'none'); p.eyes = 'closed'; me.jump = under.up * s;
    await Promise.all([bed.bounce(g, 0.8, 240), animate(220, g, t => { under.k = t; })]);
    me.alpha = 1;
    await wait(130, g);
    await animate(200, g, t => { under.high = 18 - 9 * easeOut(t); });
    p.eyes = 'wide';
    await wait(120, g); look(me, dir); await wait(170, g);
    q.leaps = true;
    // Up on the mattress.
    await animate(110, g, t => { under.k = 1 - t; });
    setShape(me, 'normal', 'front'); p.legs = 'stand'; handsOf(me, 'side');
    await animate(120, g, t => { me.jump = lerp(under.up, MATTRESS, easeOut(t)) * s; });
    bed.under.splice(bed.under.indexOf(under), 1);
    const top = Math.max(0, ...cushions(q).map(b => b.up + HIGH / 2));
    if (top) {
      await hops(g, bed, () => bedAt(q) + dir * 15 * s, top, { ms: 300, over: 6 });
      await wait(60, g);
    }
    const x = landing(q), over = Math.abs(x - bedAt(q)) > OUTSIDE * s + 1;
    look(me, dir);
    if (over) await vaults(g, () => x); else await hops(g, bed, () => x, 0, { ms: 330, over: top ? 5 : 8 });
    dust(me, () => me, 0, 5);
  }
  // Right outside its wall when nobody is there, else on the far side of the other one.
  function landing(q) {
    const o = q.foe, far = (o.me.x - bedAt(q)) * q.dir, near = OUTSIDE * q.s, need = NEAR * Math.max(q.s, o.s), most = Math.abs(bedAt(o) - bedAt(q)) - (IN + 8) * o.s;
    return bedAt(q) + q.dir * (o.me.alpha < 0.5 || far >= near + need || far + need > most ? near : Math.max(near, far + need));
  }

  // ----- at the other one's wall -----
  const atWall = o => bedAt(o) + o.dir * (cushions(o).length ? IN + 13 : OUT + 12) * o.s;
  // Whatever is next in the way gets it: the lowest cushion, and those on it come down; and behind the wall the bed. (True when it was that.)
  function struck(o) {
    const b = o.wall?.next(o.dir, { tall: 16 });
    if (o.leaps || timeUp || (!b && cushions(o).length)) return false;           // (out of there already, the time is up, or what is left of the wall is still falling: through thin air)
    D.hits++;
    lookAt(bedAt(o) + o.dir * 12 * o.s, base.geom()?.y ?? 0);
    if (b) { const list = o.foe.rages || hurries() ? cushions(o).sort((a, b) => a.row - b.row).slice(0, RULES.rage) : [b]; for (const _ of list) tell('cushion', o); takes(o, list); return false; }
    if (!stands(o)) return false;
    if (o.cracked) { breaks(o); return true; }
    o.cracked = true;
    feathers(o, 12, 0.4);
    meanwhile(o.bed.bounce(o.f.g, 1.1, 300));
    tell('cracked', o);
    return true;
  }
  function takes(o, list) {
    for (const b of list) { const { l, r, t, b: low } = o.wall.boxOf(b); o.wall.hit(b); bang((l + r) / 2, (t + low) / 2, o.s * 0.7); }
    const rest = cushions(o).sort((a, b) => a.row - b.row);
    rest.forEach((b, i) => { const to = HIGH * (i + 0.5), it = falling.find(it => it.b === b); if (it) it.to = to; else if (b.up > to) { b.since = clockNow(); falling.push({ o, b, to, v: 0 }); } });
    if (!rest.length) { o.wall.breaks(); tell('open', o); }
  }
  // After the first beat it stands askew, its headboard is split, and its stuffing looks out of a tear in the blanket.
  const askew = (q, draws, hurt) => now => {
    const { bed, s, dir } = q, { ctx } = env;
    if (!q.cracked || bed.held) { draws(now); return; }
    const { x, y } = bed.at();
    ctx.save();
    ctx.translate(x, y); ctx.rotate(0.06 * dir); ctx.translate(-x, -y);
    draws(now);
    if (props.has(bed) && bed.size > 0.5) hurt(x, y, s * bed.size, dir);
    ctx.restore();
  };
  function split(x, y, s, dir) {
    paint(x, y, 0, s, box => { for (const [at, up, h] of [[2.4, 14, 2.2], [1.6, 12.4, 2], [2.6, 11, 1.8]]) box(dir * at - 0.6, -up, 1.3, h, WRECKED); });
    paint(x + dir * 4.6 * s, y - 13 * s, dir * -0.42, s, box => { box(-2.6, -1.6, 5.4, 1.6, PLANK[1]); box(-2.6, -1.6, 5.4, 0.6, PLANK[0]); });
  }
  function torn(x, y, s, dir) {
    paint(x - dir * 1.5 * s, y - 4.6 * s, dir * 0.3, s, box => {
      box(-3.4, -1.3, 6.8, 2.6, WRECKED); box(-2.8, -1.5, 5.6, 2, DOWN[2]);
      for (const [l, t, w] of [[-2.6, -2.4, 1.8], [-0.9, -2, 1.6], [0.6, -2.7, 1.9], [-1.8, -0.7, 2], [0.7, -0.5, 1.5]]) box(l, t, w, w, DOWN[l > 0 ? 1 : 0]);
    });
  }
  // Feathers, out of the bed and over all of it.
  function feathers(o, n, much) {
    const s = o.s, x = bedAt(o), q = boxOf(place);
    if (!q) return;
    for (let i = 0; i < n; i++) {
      const life = rand(900, 1500 + 1300 * much), wide = i % 3 ? rand(-16, 16) * s : 0, to = i % 3 ? x + wide + rand(-14, 14) * s : lerp(q.l, q.r, Math.random()) * much + x * (1 - much), y = q.y - rand(5, 14) * s, up = rand(6, 22) * (0.4 + 0.6 * much) * s;
      // (Up, and down to the ground by the end of it.)
      const T = life / 1000, vy = -(2 * up + 2 * Math.sqrt(up * (up + q.y - y))) / T, g = 2 * (q.y - y - vy * T) / (T * T);
      const more = { x: x + wide * 0.4, y, vx: (to - x - wide * 0.4) / T, vy, g, life, wobble: true, fade: 1 };
      fx.emit(i % 4 ? { ...more, kind: 'square', size: rand(0.8, 1.6), color: DOWN[i % 3] } : { ...more, kind: 'sprite', art: FEATHER, scale: Math.max(1, Math.round(s * 0.8)) });
    }
  }
  function breaks(o) {
    const s = o.s, x = bedAt(o), y = base.geom()?.y ?? 0;
    o.bed.breaks(); o.wall?.breaks();
    D.hits++;
    feathers(o, 90, 1);
    cloud(x, y, s, 20, 18);
    bang(x, y - 8 * s, s * 2);
    wrecks.push(wreck(o));
    if (o.state === 'up') { o.grief = true; if (!o.f.attack) cut(o); }
    D.calm = Math.max(D.calm, clockNow() + (hurries() ? 250 : 700));
    lookAt(x, y, 1500);
    tell('broken', o);
  }
  // What is left of it, for the rest of the duel: planks, and the blanket over them.
  function wreck(o) {
    const { me, s, dir } = o, thing = { kind: 'wreck', owner: null, me, ledge: base, dx: o.at, x: 0, y: 0, goes: Infinity, draw(now) {
      const t = (now - thing.goes) / 400;
      if (t >= 1 || !base.geom()) { props.delete(thing); return; }
      const { ctx } = env, plank = (x, up, wide, turn) => paint(thing.x + dir * x * s, thing.y - up * s, dir * turn, s, box => { box(-wide / 2, -2, wide, 2, PLANK[1]); box(-wide / 2, -2, wide, 0.7, PLANK[0]); box(-wide / 2, -0.6, wide, 0.6, PLANK[2]); });
      ctx.globalAlpha = 1 - Math.max(0, t);
      plank(-5.5, 0, 9, -0.12); plank(5, 0.2, 8, 0.1); plank(-1, 1.4, 11, 0.3);
      const main = ownColor(me, 'main'), cloth = ownColor(me, o.cloth.of) ?? main;
      paint(thing.x, thing.y, 0, s, box => { for (const [x, w, h] of [[-6, 4, 2], [-3, 6, 3.4], [2, 5, 2.2]]) { box(x, -h, w, h, main); box(x, -h, w, h, cloth); box(x, -h, w, 0.8, '#FBF6EC'); box(x, -0.7, w, 0.7, SHADE); } });
      ctx.globalAlpha = 1;
    } };
    props.add(thing);
    return thing;
  }

  // A carpet beater: a stick, and cane woven over cloth. Back over its shoulder, and flat against what is in the way.
  const beater = g => inHand(g, (hand, angle, u) => paint(hand.x, hand.y, angle, u, box => {
    const { me } = g, main = ownColor(me, 'main'), color = { o: '#E9BE7F', d: '#A8733C', m: main };
    box(-1, -8, 2, 11, WOOD[0]); box(0, -8, 1, 11, WOOD[1]); box(-1.2, 1.6, 2.4, 1.6, ownColor(me, 'bright'));
    WOVEN.forEach((row, r) => [...row].forEach((c, i) => { if (color[c]) box(i - 4.5, r - 7 - WOVEN.length, 1.05, 1.05, color[c]); }));
    WOVEN.forEach((row, r) => { const i = row.search(/[^.]/); box(i - 4.5, r - 7 - WOVEN.length, 1, 1.05, LIT); box(3.5 - i, r - 7 - WOVEN.length, 1, 1.05, SHADE); });
    box(-1.5, -7.8, 3, 1.8, ownColor(me, 'bright')); box(-1.5, -6.6, 3, 0.6, DARK);
  }));
  async function beats(g, held, dir, lands) {
    const { me } = g;
    face(me, { x: me.x + 50 * dir });
    me.rotAround = 'feet';
    await animate(280, g, t => { const e = easeOut(t); hold(me, held, lerp(1.5, 3.7, e), lerp(0.9, -0.75, e)); me.rot = -dir * 0.2 * e; });
    await animate(100, g, t => { const e = t * t; hold(me, held, lerp(3.7, 1.35, e), lerp(-0.75, 1.75, e)); me.rot = dir * lerp(-0.2, 0.17, e); });
    lands();
    await animate(300, g, t => { hold(me, held, lerp(1.35, 1.5, t), 1.75 - 0.5 * Math.sin(Math.PI * Math.min(1, 1.7 * t)) - 0.85 * smooth(t)); me.rot = dir * 0.17 * (1 - smooth(t)); });
    me.rot = 0;
  }
  // A step back from there, and it waits for what comes out of that bed; its eyes go along, over its own head as well, and it leans back.
  async function seesIt(g, o) {
    const { me } = g, { me: up, s } = o, t0 = clockNow();
    setShape(me, 'normal', 'front'); handsOf(me, 'side');
    if (!o.leaps) await flies(g, o.dir * 5 * me.s, 3, 220);
    setShape(me, 'normal', 'front');
    while (o.state === 'out' && clockNow() - t0 < 2400) {
      const dx = up.x - me.x, over = up.jump > 14 * s && Math.abs(dx) < 16 * s;
      if (over) me.pose.eyes = 'up'; else look(me, Math.sign(dx));
      // (On its toes meanwhile.)
      const t = (clockNow() - t0) / 1000;
      me.jump = o.leaps ? 0 : 4 * 1.5 * me.s * (2.2 * t % 1) * (1 - 2.2 * t % 1);
      me.rot = o.leaps ? clamp(me.rot + o.dir * 0.02, -0.14, 0.14) : 0;
      handsOf(me, o.leaps ? 2.5 : 'side');
      await tick(g);
    }
    Object.assign(me, { rot: 0, jump: 0 }); handsOf(me, 'side');
    me.pose.eyes = 'center';
    face(me, up);
  }
  // `most` beats, or as long as the other one is away; or the parcel.
  async function siege(g, q, most = Infinity) {
    const o = q.foe, { me } = q, bed = most < Infinity || o.coup ? 2 : o.cracked ? 0 : 1, goesOn = () => !timeUp && stands(o) && !q.blown && (had < bed || cushions(o).length > 0) && (most < Infinity || (o.state === 'out' && !o.leaps));
    let had = 0;
    const wraps = q.parcel && cushions(o).length > 1 && chance(RULES.parcel);
    let held = null;
    if (wraps) { await runs(g, () => bedAt(o) + o.dir * (IN + 18) * o.s, 1.2); if (goesOn() && cushions(o).length > 1) { await putsParcel(g, q); return; } }
    for (let n = 0; n < most && goesOn(); n++) {
      await runs(g, () => atWall(o), 1.2);
      if (!goesOn()) break;
      if (!held) { held = beater(g); meanwhile(comesOut(g, held, 150)); }
      await beats(g, held, -o.dir, () => { if (struck(o)) had++; });
      if (goesOn()) await wait(RULES.rest, g);
    }
    if (held) await putAway(g, held, 110);
    if (o.state === 'out' && stands(o)) {
      // (Too late: there is somebody in it already.)
      if (!held && !o.leaps && !q.blown) await runs(g, () => atWall(o) + o.dir * 4 * o.s, 1.2);
      await seesIt(g, o);
    }
    if (!stands(o) && o.state !== 'up') await happyHop(g, 1);
  }

  // ----- a parcel -----
  async function putsParcel(g, q) {
    const { me } = q, o = q.foe, s = me.s, p = me.pose, at = bedAt(o) + o.dir * (IN + 6) * o.s - base.geom().x1;
    q.parcel = false;
    face(me, o.me); setShape(me, 'normal', 'front'); look(me, -o.dir);
    const arm = -o.dir < 0 ? 'armL' : 'armR';
    await animate(170, g, t => { p[arm] = lerp(-0.3, 1.6, easeOut(t)); });
    const from = handPoint(me, arm === 'armL' ? 'L' : 'R'), P = { by: q, o, at, s, from, lit: clockNow() + FLIES };
    parcels.push(P);
    tell('parcel', o);
    await animate(FLIES, g, t => { p[arm] = lerp(1.6, 0.5, t); });
    dust(me, () => ({ x: placeOf(P).x, y: me.y }), 0, 3);
    pulse(me, 'squash');
    if (o.state === 'up') { mark(o.me, BANG); if (!o.f.attack) cut(o); }
    lookAt(placeOf(P).x, me.y);
    await wait(90, g);
  }
  // (From its hand to its place, and there its cord begins to burn.)
  const flown = P => clamp(1 - (P.lit - clockNow()) / FLIES, 0, 1);
  const placeOf = P => { const q = base.geom(), x = (q?.x1 ?? 0) + P.at, y = q?.y ?? 0, k = flown(P); return { x: lerp(P.from.x, x, k), y: lerp(P.from.y, y, k * k) - 4 * 5 * P.s * k * (1 - k) }; };
  function drawParcel(P, now) {
    const { me } = P.by, { x, y } = placeOf(P), t = clamp((now - P.lit) / BURNS, 0, 1), late = part(t, 0.55, 1), main = ownColor(me, 'main'), bright = ownColor(me, 'bright');
    const size = P.s * (0.5 + 0.5 * flown(P) + 0.14 * late * (0.5 + 0.5 * Math.sin(now / 24))), turn = 0.05 * late * Math.sin(now / 15), rest = Math.ceil(8 * (1 - t));
    const cord = i => ({ x: 0.5 + 0.9 * i, y: -10 - 3.2 * Math.sin(i * 0.42) });
    paint(x, y, turn, size, box => {
      box(-5.5, -8, 11, 8, PAPER); box(-5.5, -8, 11, 1, LIT); box(4.5, -7, 1, 7, SHADE); box(-5.5, -1, 11, 1, SHADE);
      box(-1, -8, 2, 8, main); box(-5.5, -5, 11, 2, main); box(-1, -8, 1, 8, LIT); box(-5.5, -5, 11, 0.8, LIT);
      box(-4.5, -10.4, 3.4, 2.6, bright); box(1.1, -10.4, 3.4, 2.6, bright); box(-3.6, -9.6, 1.6, 1, SHADE); box(2, -9.6, 1.6, 1, SHADE); box(-1.1, -9.8, 2.2, 2, main);
      for (let i = 0; i < rest; i++) { const c = cord(i); box(c.x, c.y, 1.1, 1.1, CORD); }
    });
    if (P.lit > now) return;
    const c = cord(rest), at = { x: x + c.x * size, y: y + c.y * size };
    paint(at.x, at.y, now / 60, P.s, box => { box(-1.2, -1.2, 2.4, 2.4, FIRE[1 + Math.floor(now / 50) % 2]); box(-0.6, -0.6, 1.2, 1.2, FIRE[0]); });
    if (Math.floor(now / 30) !== P.spat) { P.spat = Math.floor(now / 30); fx.emit({ kind: 'square', ...at, vx: rand(-14, 14) * P.s, vy: -rand(3, 16) * P.s, g: 40 * P.s, life: 260, size: 0.7, color: FIRE[P.spat % 4], fade: 1 }); }
  }
  // Two or three cushions, dust and ribbons, and whoever is near is thrown back. It hits nobody.
  function bursts(P) {
    const { x, y } = placeOf(P), { o, s } = P, list = cushions(o).sort((a, b) => a.row - b.row).slice(0, chance(0.6) ? 3 : 2), { me } = P.by;
    takes(o, list);
    D.hits++;
    cloud(x, y, s, 30, 34); gust(me, x, y, 1.3); gust(me, x, y - 4 * s, 0.8);
    bang(x, y - 6 * s, s * 3);
    fx.burst(x, y - 6 * s, s, FIRE, 20, 26, 20, 420);
    for (let i = 0; i < 30; i++) { const a = -rand(0.1, 0.9) * Math.PI, v = rand(14, 40) * s; fx.emit({ kind: 'square', x, y: y - 5 * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 55 * s, life: rand(500, 1000), size: rand(0.9, 1.7), color: i % 4 ? ownColor(me, i % 2 ? 'main' : 'bright', i) : PAPER, wobble: true, fade: 1 }); }
    for (let i = 0; i < 5; i++) fx.star(x + rand(-12, 12) * s, y - rand(6, 20) * s, 400 + 120 * i);
    for (const q of pair) {
      const far = Math.abs(q.me.x - x) / env.S;
      if (q.state !== 'up' || far > 42 || q.f.heldBy || !q.me.anchor) continue;
      q.blown = { from: x, far: lerp(26, 9, far / 42) };
      cut(q);
    }
    lookAt(x, y, 1300);
    tell('burst', o);
  }
  async function thrown(g, q, { from, far }) {
    const { me } = q, way = Math.sign(me.x - from) || q.foe.dir, p = me.pose;
    resetPose(me);
    setShape(me, 'normal', 'front');
    Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' });
    // (Toward the other one no further than there is room: half of it, for that one may be on its way here just the same.)
    const room = (q.foe.me.x - me.x) * way / env.S, off = room > 0 ? Math.min(far, Math.max(3, room / 2 - NEAR * 0.6)) : far;
    await flies(g, way * off * env.S, 3 + far * 0.38, 330 + 6 * far, far > 14 ? 1 : 0);
    Object.assign(p, { armL: 'side', armR: 'side' });
    await animate(260, g, t => { me.rot = 0.12 * Math.sin(t * Math.PI * 4) * (1 - t); });
    me.rot = 0;
    face(me, q.foe.me);
  }
  // Away from it, and its hands over its ears.
  async function ducks(g, q, P) {
    const { me } = q, from = placeOf(P).x, need = 26 * env.S - Math.abs(me.x - from), way = Math.sign(me.x - from) || P.o.dir;
    if (need > 2 * env.S) { setShape(me, 'normal', 'front'); me.pose.eyes = 'wide'; handsOf(me, 'up'); await flies(g, way * need, 6, 340); }
    setShape(me, 'normal', 'front');
    look(me, -way); handsOf(me, 2.75);
    while (parcels.includes(P)) { me.rot = 0.02 * Math.sin(clockNow() / 40); await tick(g); }
    me.rot = 0; handsOf(me, 'side');
  }

  // ----- over there while the other one is up -----
  // It leaps over the other one, to whose bed it is nearer then, or just runs there when nobody is in the way.
  const between = (q, x) => (q.foe.me.x - q.me.x) * (x - q.foe.me.x) > 0;
  function mayRaid(q, now) {
    const o = q.foe, U = env.S, x = atWall(o);
    if (now < q.raidAt || !stands(o) || o.state !== 'up' || o.f.attack || o.f.dodging || o.f.heldBy || o.f.hurt || !o.me.anchor || parcels.length || (o.raiding && both) || Math.abs(o.me.x - x) < (NEAR + 1) * U) return false;
    return !between(q, x) || (Math.abs(q.me.x - x) < 62 * U && Math.abs(q.me.x - o.me.x) < 40 * U);
  }
  async function raids(g, q) {
    const o = q.foe, { me } = q, x = () => atWall(o), dir = -o.dir;
    q.raids++; q.raidAt = q.raids < RULES.raids[2] ? clockNow() + rand(RULES.raids[0], RULES.raids[1]) : Infinity;
    tell('raid', q);
    if (o.raiding) both = true;
    q.raiding = true; q.eager = rand(300, 1700);
    if (between(q, x())) {
      face(me, o.me);
      await animate(150, g, t => { me.shape = { ...(me.view === 'side' ? me.shapes.sideSquash ?? me.shapes.squash : me.shapes.squash) }; me.nextMorph = clockNow() + 60; me.rot = -dir * 0.12 * t; });
      me.rot = 0;
      setShape(me, 'normal', 'front');
      const to = x();
      await vaults(g, () => to, 540);
      dust(me, () => me, 0, 5);
    }
    if (o.state === 'up' && !both && stands(q) && chance(RULES.both)) { both = true; o.raidAt = 0; } else if (o.state === 'up') { mark(o.me, BANG); o.f.next = Math.min(o.f.next, clockNow() + RULES.late); }
    await siege(g, q, 2);
  }
  // (At each other's bed at the same time: once in a duel at the most.)
  const goesOver = async (g, q) => { try { await raids(g, q); } finally { q.raiding = false; } };
  // Its bed is gone.
  async function grieves(g, q) {
    const { me, f } = q;
    setShape(me, 'normal', 'front');
    look(me, -q.dir); me.pose.eyes = 'wide'; handsOf(me, 2.8);
    mark(me, BANG);
    await animate(620, g, t => { me.rot = 0.1 * Math.sin(t * Math.PI * 5) * (1 - t); me.jump = 4 * 2 * me.s * part(t, 0, 0.35) * (1 - part(t, 0, 0.35)); });
    Object.assign(me, { rot: 0, jump: 0 });
    handsOf(me, 'side');
    face(me, q.foe.me);
    // (Angry, and all the quicker for it: now the other one's bed.)
    const more = hurries() ? 0 : Math.max(0, RULES.heals - f.hp);
    f.hp += more; f.max += more;
    f.quick *= RULES.angry; f.next = clockNow(); D.calm = clockNow();
    q.rages = true; q.raidAt = clockNow();
  }

  // ----- whose go it is -----
  function must(me) {
    const q = sides.get(me);
    if (over) return null;
    if (!started) {
      started = true;
      D.endAt = t0 + RULES.most;
      D.area = { get x1() { return until(left); }, get x2() { return until(right); } };
      for (const p of pair) p.raidAt = clockNow() + rand(RULES.raids[0], RULES.raids[1]);
    }
    if (q.state === 'out') return ['goes to its bed', g => comesBack(g, q), true];
    if (q.blown) { const it = q.blown; q.blown = null; return ['is thrown back', g => thrown(g, q, it), true]; }
    return null;
  }
  function turn(me) {
    const q = sides.get(me), o = q.foe, { f } = q, now = clockNow();
    if (over || f.answer || timeUp || final) return null;
    if (hurries()) q.raidAt = Math.min(q.raidAt, now + q.eager);
    if (q.grief) { q.grief = false; return ['sees that its bed is gone', g => grieves(g, q), true]; }
    const P = parcels[0];
    if (P && P.lit <= now) return ['gets away from it', g => ducks(g, q, P)];
    if (o.state === 'out') return stands(o) && !o.leaps ? ['at the other one\'s bed', g => siege(g, q)] : null;
    return mayRaid(q, now) ? ['over to the other one\'s bed', g => goesOver(g, q)] : null;
  }

  // Hardly any time left, and one of them has more than the other, who has no bed any more: from then on that one hardly gets out of the way and
  // begins nothing more, the other one goes for it as soon as it can, and the next blow is the last, however much it has left.
  function lastBlow() {
    const [a, b] = worths(), { f, foe } = a > b ? right : left;
    if (a === b || stands(sides.get(f.me)) || f.attack || pair.some(q => q.state !== 'up' || q.grief || q.blown || q.f.heldBy)) return;
    final = { f, by: foe.f };
    tell('last blow', foe);
  }

  // ----- every frame -----
  function fits() {
    const o = boxOf(place);
    return o && o.l >= -2 && o.r <= Math.min(o.q.x2, env.W) + 2 && o.y - (ceiling() ?? 0) >= TALL * left.s - 2 && pair.every(q => spotScale(q.me, { ledge: base }) === q.s);
  }
  // Called off: there is no winner, and nothing of it is left.
  function callsOff() { D.settled = { off: true }; D.over = true; tell('called off'); }
  let last = t0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (D.live() && !fits()) callsOff();
    if (!D.live()) { undo(); return; }
    // (From then on nothing is hit any more, and what still burns goes out.)
    if (started && now > D.endAt) { if (!timeUp) { timeUp = true; tell('time up'); } goOut(); D.stop = true; for (const { f } of pair) f.dodging = true; }
    else if (started && now > D.endAt - RULES.last) {
      if (!final) lastBlow();
      if (final) { const { f, by } = final; f.open = f.next = D.endAt; f.counter = null; by.next = Math.min(by.next, now + 300); if (by.attack) by.attack.power = Math.max(by.attack.power ?? 1, f.hp); }
    }
    // (A bed can go by itself, when something covers the ground under it: then its wall does, too.)
    for (const q of pair) if (q.bed && !stands(q)) q.wall?.breaks();
    for (const it of [...falling]) {
      it.v += 230 * dt; it.b.up = Math.max(it.to, it.b.up - it.v * dt); it.b.since = now;
      if (it.b.up > it.to && it.b.there) continue;
      falling.splice(falling.indexOf(it), 1);
      if (it.b.there) dust(it.o.me, it.o.wall.at, it.b.x, 2);
    }
    for (const P of [...parcels]) if (now - P.lit >= BURNS) { parcels = parcels.filter(p => p !== P); bursts(P); }
    // (The blow has landed: whatever the other one still does with it goes no further.)
    for (const q of pair) if (q.state === 'out') { q.f.dodging = true; if (now - q.since > 450 && q.foe.f.attack?.connected && q.foe.f.act) q.foe.f.act.cut = true; }
    if (D.eyed && now > seenBy) D.eyed = null;
    if (now - asked > ASKS) { asked = now; if (inTheWay(D, place)) asksAway(D, place); }
  }
  // (Nobody else chooses a place in there meanwhile: apart.js.)
  const eye = { kind: 'bedfight', owner: null, keeps(me) { const o = D.fighters.includes(me) ? null : boxOf(place); return o && { l: o.l, r: o.r, t: o.y - TALL * env.S, b: o.y + 1 }; }, me: left.me, ledge: base, dx: 0, x: 0, y: 0, drawFront(now) {
    frame(now);
    for (const P of parcels) drawParcel(P, now);
  } };
  props.add(eye);

  // ----- the end -----
  const pocketOf = me => () => ({ x: me.x + 3 * me.s, y: me.y - me.jump - 4 * me.s });
  // Time is up: beds count first, then the hits.
  const worths = () => pair.map(q => (stands(q) ? 100 : 0) + q.f.hp);
  function settles() {
    const [a, b] = worths();
    left.f.hp = a >= b ? 1 : 0.5; right.f.hp = b >= a ? 1 : 0.5;
  }
  function goOut() {
    for (const P of parcels) { const { x, y } = placeOf(P); fx.puff(x, y - 4 * P.s, P.s); }
    parcels = [];
  }
  // (As often as it is asked for, at any moment.)
  function undo() {
    if (over) return;
    over = true;
    const live = D.live();
    props.delete(eye);
    Object.assign(D, { area: given.area, ledges: given.ledges, eyed: null });
    if (live && pair.every(q => q.f.hp > 0)) settles();
    goOut();
    for (const w of wrecks) w.goes = clockNow() + (live ? 3200 : 0);
    for (const q of pair) {
      const { me, bed, wall } = q, glad = live && stands(q) && q.f.hp > q.foe.f.hp;
      q.light = null;
      // (The winner's stays until it has jumped on it. Whatever comes in between, it goes.)
      if (live) { wall?.packs({ to: pocketOf(me) }); if (glad && bed) bed.each = () => { if (!isCurrent(D.raw.get(me))) { bed.breaks(); leavesBed(me, bed); } }; else bed?.packs({ to: pocketOf(me) }); } else { wall?.breaks(); bed?.breaks(); }
      if (!glad && bed) leavesBed(me, bed);
    }
  }
  async function joy(g, victory) {
    const q = sides.get(g.me);
    if (D.result.draw) { await shakes(g, q); return; }
    // (The other one, without a bed, was beaten in the same exchange: out of its bed it comes, and that is the win.)
    if (q.state === 'out' && stands(q)) await comesBack(g, q);
    if (stands(q)) try { await jumpsOnIt(g, q); } finally { if (stands(q)) q.bed.breaks(); leavesBed(q.me, q.bed); }
    await victory(g, D);
  }
  async function jumpsOnIt(g, { me, bed, dir }) {
    const s = me.s, p = me.pose, { loser } = D.result, middle = () => bed.at().x;
    // (Not over the other one, when that lies there.)
    if (Math.abs(loser.x - middle()) < (OUT + 8) * s) { bed.packs({ to: pocketOf(me) }); return; }
    await runs(g, () => middle() + dir * 16 * s, 1.2);
    setShape(me, 'normal', 'front');
    if (Math.abs(me.x - middle()) > 18 * s) await vaults(g, middle, 540, MATTRESS); else await hops(g, bed, middle, MATTRESS, { ms: 360, over: 9 });
    p.eyes = 'closed';
    for (let k = 0; k < 2; k++) {
      handsOf(me, 'up');
      fx.burst(me.x, me.y - (MATTRESS + 15) * s, s, ['#FFE680', '#FFC93C', '#FFF6CF', '#FFFFFF'], 9, 12, 26, 700);
      fx.star(me.x + rand(-9, 9) * s, me.y - rand(18, 25) * s, 500);
      await Promise.all([bed.bounce(g, 1, 300), animate(360, g, t => { me.jump = (MATTRESS + 4 * 8 * t * (1 - t)) * s; p.legs = t < 0.9 ? 'spread' : 'stand'; })]);
    }
    p.eyes = 'center';
    bed.packs({ to: pocketOf(me) });
    await hops(g, bed, () => bed.x + dir * 13 * s, 0, { ms: 360, over: 7 });
  }
  // Nobody has won: each puts down one of its cushions in the middle, sits down on it, and they shake hands.
  async function shakes(g, q) {
    const { me, dir } = q, s = me.s, p = me.pose, o = q.foe, middle = () => (bedAt(left) + bedAt(right)) / 2, there = () => isCurrent(D.raw.get(o.me));
    await runs(g, () => middle() - dir * 8.5 * env.S, 1.1);
    if (!there()) { look(me, dir); await happyHop(g, 1); return; }
    setShape(me, 'normal', 'front');
    const seat = { kind: 'seat', owner: me, x: me.x, y: me.y, draw() { drawBlock(me, me.x, me.y, { flat: q.sat ? 1 : 0 }); } };
    await animate(200, g, t => { me.jump = (HIGH * easeOut(t) + 4 * 4 * t * (1 - t)) * s; if (t > 0.4) props.add(seat); });
    q.sat = true;
    sitDown(me); me.jump = (HIGH - 1) * s; look(me, dir);
    try {
      for (const t = clockNow(); there() && !o.sat && clockNow() - t < 2500;) await tick(g);
      await wait(180, g);
      const arm = dir > 0 ? 'armR' : 'armL';
      if (there() && o.sat) {
        await animate(180, g, t => { p[arm] = lerp(0.2, 1.45, easeOut(t)); });
        if (dir > 0) fx.heart((me.x + o.me.x) / 2, me.y - 15 * s, s);
        await animate(760, g, t => { p[arm] = 1.45 + 0.22 * Math.sin(t * Math.PI * 6); });
      }
      p[arm] = 'side'; p.eyes = 'closed';
      await wait(420, g);
    } finally { props.delete(seat); }
    sitDown(me, false); setShape(me, 'normal', 'front'); look(me, dir);
    await animate(170, g, t => { me.jump = (HIGH - 1) * (1 - t * t) * s; });
    me.jump = 0; look(me, 0);
  }

  // (Beaten already and on its way: nothing else has a say in that. And it comes back with nothing on it.)
  Object.assign(its, { must, turn, away: me => !over && sides.get(me).state === 'out', saves, undo });
  D.joy = joy;
  return { builds };
}

// The woven part of the beater, from its tip down: o cane, d its dark side, m the cloth behind it.
const WOVEN = [
  '..ooooo..',
  '.ommommo.',
  'omomomomo',
  'ommooommo',
  'ooooddooo',
  'ommooommo',
  'omomomomo',
  'oommommoo',
  '.ommommo.',
  '..ooooo..',
  '...odo...',
];
