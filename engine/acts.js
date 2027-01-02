// What a companion does on its own: choosing spots, little gimmicks, the deck chair, sleeping,
// fighting pests (bugs and glitches: pestkinds.js), baby crabs, being picked up and writing
// a reply. Playing with others (file basketball, the party) is in together.js.
// Every action takes a run token g; g.me is the companion it moves.

import { admit, during, cleans } from './records.js';
import { trips } from './mode-trips.js';
import { modeOf, modesAvailable } from './modes.js';
import { losesRoll, quietOne, naps } from './mode-rules.js';
import { clockNow, later } from './clock.js';
import { env, clamp, rand, chance, pick, lerp, tick, wait, animate, weighted, isCurrent } from './core.js';
import { arrive, baseOf, roomIn, setShape, applyRest, sitsToSleep, spotPoint, spotScale, fits, fitsWearing, clearsTop, standOnly, bodyAt, bodyHere, standHere, marginOn, restOnScreen, seatX, resetPose, makeCompanion, morph, liftOf } from './companion.js';
import { freeBeside, closestIn, roomAround, stays } from './apart.js';
import { CHAIR_SEAT, BED } from './props.js';
import { activityOf } from './activity.js';
import { travelTo, tripUnit, hopTo, fallDown, hopStop } from './travel.js';
import { discoverLedges, discoverWalls, inHops, visibleOn, surfaceBelow, FLOOR, FLOOR_WEIGHT, floorY, castleLeft, castleDoorX, windowList, home, writing,
  floorFree, floorStretches, restsOnFloor, busyIn, wallOf } from './world.js';
import { props } from './stage.js';
import * as fx from './particles.js';
import { hooks } from './hooks.js';
import { can, attackMoves, attacksOn, attackStyle, sleepStyle, ownIdle, airborne } from './catalog.js';
import { ability, BUILT_IN } from './abilities.js';
import { greeter, canGreet } from './greeter.js';
import { wearChosen, wearForNow } from './settings.js';
import { playsFor } from './plays-here.js';
import { idleFitsRoom } from './idle-room.js';
import { killMite, miteTo } from './pests.js';
import { meetPest, pestsReady } from './pestkinds.js';
import { calls as pointerCalls } from './pointer.js';
import { play as playWithPointer, pointerPlay } from './pointer-play.js';
import { hiddenOn, unseen } from './cover.js';
import { clear, goesFrom } from './keep-free.js';
import { keepsFree } from './occupied.js';
import { wander, aloft, canWander } from './wander.js';
export { hooks, killMite, miteTo };   // the attacks (abilities/) finish and move a pest with these

// ---------- choosing a spot ----------
// Candidates come from everything on screen: edges, text, the floor and walls to lean on.
// `reachable` keeps only spots it can get to by walking and small hops. Where another companion is
// or is going there is no spot, so they don't sit on each other: it goes where there is room for all
// of it, and only where there is none anywhere, closer to one (`apart`: how far it keeps from the others
// at least, in its pixels; apart.js). On the floor it only stays where the world lets it (floor.rest).
// `near` ({ x, y }) takes the spot closest to that point instead of a random one, for a host that puts a
// companion somewhere without a trip (the website's Still).
// `only: 'text'` or `only: 'lean'` asks for that kind of spot whatever its switch says (a Show me:
// runtime/showme.js); otherwise text and walls are only for those that sit on text and lean.
// With lean: false the host excludes walls up front, before any are looked for.
export function chooseSpot(me, options = {}) {
  const { near = null } = options, list = roomiest(findSpots(me, options));
  if (near) {
    const far = c => Math.hypot(c.x - near.x, c.y - near.y);
    return list.reduce((best, c) => (!best || far(c) < far(best) ? c : best), null)?.spot ?? null;
  }
  return anyOf(me, list);
}
// One of them by chance: the more it likes the surface the likelier, and the less room there is around the place the less (roomAround).
function anyOf(me, list, likes = roomAround(me)) {
  return weighted(list, c => c.w * likes(c.x, c.y))?.spot ?? null;
}
// Those of them with room for all of it, if there are any.
export const roomiest = list => { const free = list.filter(c => !c.tight); return free.length ? free : list; };
// All it chooses from: one place on every surface and wall there is for it ({ spot, w, x, y, tight }: `w`
// how much it likes it, `tight` where it would be close to another one), with the same options.
export function findSpots(me, { filter = () => true, reachable = false, only = null, near = null, apart, lean = true, standing = false } = {}) {
  const ledges = discoverLedges(), wins = windowList(), cands = [];   // (in this order: discoverLedges has the world look again)
  const besides = freeBeside(me, { least: apart }), likes = near ? null : roomAround(me);
  for (const l of only === 'lean' ? [] : ledges) {
    if (l.kind === 'pill' || (only && l.kind !== only) || !filter(l)) continue;
    if (l.kind === 'text' && only !== 'text' && !can(me, 'text')) continue;
    const g = l.geom();
    if (!g || !fits(me, l)) continue;
    const s = unitOn(g), own = spotScale(me, { ledge: l }), half = marginOn(me, g, own);
    let lo = g.x1 + half, hi = g.x2 - half;
    if (l === FLOOR) { lo = Math.max(lo, 10 * s); hi = Math.min(hi, castleLeft() - half - 8 * tripUnit(me)); }
    if (hi < lo || g.y < 9 * s || g.y > env.H) continue;
    const seat = seatX(me, g, own);
    if (seat !== null) lo = hi = seat;
    const at = placeOn(me, l, g, [lo, hi], { s, own, half, near, wins, besides, likes });
    if (!at) continue;
    const rest = standing || l === FLOOR || airborne(me.design) ? 'stand' : l.kind === 'text' ? 'sit'
      : l.id.endsWith(':top') ? (chance(0.6) ? 'sit' : 'stand') : chance(0.18) && can(me, 'lounge') ? 'lounge' : 'sit';
    cands.push({ spot: { ledge: l, dx: at.x - g.x1, rest }, w: l.weight, y: g.y, ...at });
  }
  const walls = only === 'lean' || (!only && lean && can(me, 'lean')) ? discoverWalls(ledges, wins) : [];
  for (const w of walls) {
    if (!filter(w.base) || !filter(w)) continue;
    const spot = { ledge: w.inside || w, rest: 'lean', wallSide: w.wallSide, base: w.base };
    if (standOnly(spot)) continue;                                   // (a line of text: see standOnly)
    const pt = spotPoint(me, spot), own = spotScale(me, spot);
    if (!pt || !fits(me, w.base, own) || !visibleOn(w.base, pt.x, pt.y, own, wins, wallOf(spot.ledge)) || busyIn(bodyAt(me, pt.x, pt.y, own), roomIn(spot))) continue;
    if (w.base === FLOOR && !restsOnFloor(pt.x - 9 * own, pt.x + 9 * own)) continue;   // (as restless asks it)
    const room = body => besides(pt.x, pt.x, pt.y, env.S, body).length > 0;
    if (!room()) continue;
    cands.push({ spot, tight: !room(bodyAt(me, 0, pt.y, own)), w: w.pill ? 1.4 : w.base === FLOOR ? FLOOR.weight / FLOOR_WEIGHT : 1, x: pt.x, y: pt.y });   // the floor's ends follow the floor
  }
  return reachable ? inReach(me, cands) : cands;
}
// (The scale LEAST counts in, apart.js: the surface's own, where that is smaller than everyone's.)
const unitOn = geo => Math.min(env.S, geo.s ?? env.S);
function inReach(me, cands) {
  if (!me.anchor) return cands;
  const there = inHops(baseOf(me.anchor), [...new Set(cands.map(c => baseOf(c.spot)))], env.S, 3, hopStop(me));
  return cands.filter(c => there.has(baseOf(c.spot).id));
}

const LOOKS = 4;               // so many places anywhere on a surface, while others are near them or something is over them
// A place for its middle between lo and hi on a surface, { x, tight }, or null: where it has room for all of it beside the
// others, else (tight) where it only isn't too close to them. A few looks before the surface is left out: a window over
// one place, or something of the world's own under it (bodyAt, at the size it has there), doesn't mean that of all of it.
// (A seat, or the point closest to `near`, is one place. Standing: whether it sits there is decided when it comes to rest,
// applyRest.) Only on a stretch too short for the whole body may the last try go partly off the screen. Where the world keeps
// text and controls free, it looks only where nothing is: at every gap there is (clear in keep-free.js).
function placeOn(me, l, g, [lo, hi], { s, own, half, near, wins, besides, likes }) {
  const stretches = stretchesOf(l, lo, hi, half);
  for (const body of [bodyAt(me, 0, g.y, own), null]) {
    const free = last => stretches.flatMap(([a, b]) => clear(me, l, g.y, own, ...restOnScreen(me, own, a, b, half, last))).flatMap(([a, b]) => besides(a, b, g.y, s, body));
    let pieces = lo < hi ? free(false) : null;
    let found = null;                // where it could be, but others are near: it looks on for a place it likes better
    for (let tries = lo === hi ? 1 : near ? 2 : LOOKS + 1; tries > 0; tries--) {
      if (tries === 1) { if (found) return found; pieces = free(true); }
      const x = spotIn(pieces, near);
      // (Seen at its own size, as where it stays: follow in the runtime.)
      if (x === null || !visibleOn(l, x, g.y, own, wins) || hiddenOn(me, l, x) || busyIn(bodyAt(me, x, g.y, own), l)) continue;
      found = { x, tight: !body };
      const much = likes && tries > 1 ? likes(x, g.y) : 1;
      if (much === 1 || chance(much)) return found;
    }
    const [whole] = besides(lo, hi, g.y, s, body);
    if (whole?.[0] === lo && whole[1] === hi) return null;     // (nobody near: it isn't the others)
  }
  return null;
}

// Where on [lo, hi] of a surface its middle may be at all: on the floor only within the stretches where it may stay
// (floor.rest), keeping its margin from their ends.
const stretchesOf = (l, lo, hi, half) => (l === FLOOR && floorFree()
  ? floorStretches(lo - half, hi + half, 2 * half).map(([a, b]) => [a + half, b - half]) : [[lo, hi]]);
// A place in one of these pieces: anywhere, or as close as it gets to `near`; null when there are none.
function spotIn(pieces, near) {
  if (near || !pieces.length) return closestIn(pieces, near?.x);
  const [a, b] = pieces.length === 1 ? pieces[0] : weighted(pieces, ([p, q]) => q - p + 1);
  return a < b ? rand(a, b) : a;
}

// The box one that rests is drawn in just now, with all it has on and holds up: standing it ends at its feet; sitting, its
// legs hang over the edge. For a host that asks what is under it and whose clicks it takes (the website); whether it may stay
// is asked of its body (bodyAt), which doesn't change with what it does.
export const restBox = me => ({ ...me.bbox, b: me.anchor.rest === 'stand' ? me.y : me.bbox?.b });
// And what such a host asks about before the companion is there: its body at the place it is on its way to, and where its
// legs would hang if it sits down, there or where it stands on an edge (for a nap it sits down). So what is under a place is
// mostly known as it arrives: it walks on at once instead of settling down and leaving, and stays standing instead of
// sitting down to get up again. [{ l, r, t, b }, ...]
export function boxesAhead(me) {
  const going = me.dest, a = me.anchor, spot = going || (a?.rest === 'stand' && a.ledge !== FLOOR && a), pt = spot && spotPoint(me, spot);
  if (!pt || spot.ledge.kind === 'air') return [];
  const s = spotScale(me, spot), sit = (!going || ['sit', 'lounge'].includes(spot.rest)) && !standOnly(spot);
  const legs = sit && { ...bodyAt(me, pt.x, pt.y, s, 'sit'), t: Math.floor(pt.y) };
  return [going && bodyAt(me, pt.x, pt.y, s, sit ? 'sit' : 'stand'), legs].filter(Boolean);
}

// Whether it may not stay where it is: its body is over something of the world's own (busyIn), or it is on a part of the
// floor with something under it (floor.rest). There it only passes by. (Past the floor's ends there is nothing under it.
// Up in the air its room is the open air's to say, which keeps off the same things: wander.js, and follow in the runtime.)
export function isOver(me) {
  if (!me.anchor) return false;
  if (me.anchor.ledge.kind !== 'air' && busyIn(bodyHere(me), roomIn(me.anchor))) return true;
  if (baseOf(me.anchor) !== FLOOR || !floorFree()) return false;
  const g = FLOOR.geom();
  return !restsOnFloor(Math.max(me.x - 9 * me.s, g.x1), Math.min(me.x + 9 * me.s, g.x2));
}
// ... and whether it goes because of that now. (At once, but where windows come under it: keep-free.js.)
export const restless = me => goesFrom(me, isOver(me));

const notHere = me => l => !me.anchor || (l.base || l).id !== baseOf(me.anchor).id;
export const spots = {
  // Null when nothing is in hopping reach. Where there it would be close to another one everywhere, it goes farther for room;
  // and the less room there is around the best place in reach, the likelier it does.
  near(me) {
    const all = findSpots(me, { filter: notHere(me) }), near = inReach(me, all), roomy = list => list.filter(c => !c.tight), likes = roomAround(me);
    if (!near.length) return null;
    const best = Math.max(...near.map(c => likes(c.x, c.y))), farther = best < 1 && !chance(best);
    return anyOf(me, [farther ? [] : roomy(near), roomy(all), near].find(list => list.length), likes);
  },
  far: me => chooseSpot(me, { filter: notHere(me) }),
};

// A refusal uses this turn. Without quiet trips return the same promise
// as before, so two companions finishing in one frame keep their order.
function outing(spot, g, ownHop = true) {
  const trip = travelTo(spot, g, undefined, ownHop, 'life');
  return trips?.quiet(g.me) ? trip.then(answer => { if (answer === 'refused') return lookAround(g); }) : trip;
}

// Somewhere it can walk or hop to; a short walk along its surface (or a while where it is) if
// there's nothing like that. From the floor, anywhere it can see: hops drop much farther than they
// climb (hopLimits), so the floor is in reach from almost everywhere, but from the floor only its
// own neighbours are (a desktop's search box), and it would hardly ever leave.
export async function goNear(g) {
  const me = g.me, onFloor = me.anchor && baseOf(me.anchor) === FLOOR;
  const spot = onFloor ? spots.far(me) : spots.near(me);
  if (spot) await outing(spot, g); else await shuffle(g);
}

// A short walk along what it's on. Where there is nothing to walk along (a seat at a line's end, a
// box too short for a walk) it stays a while instead and looks around: it came to be there, and
// leaves with its next trip (goNear, a far trip), not at its first little move. (Nor does it leave while windows cover it.)
export async function shuffle(g) {
  const me = g.me, a = me.anchor, leave = () => (unseen(me) ? lookAround(g) : outing(spots.near(me) || spots.far(me), g));
  if (!a || a.rest === 'lean' || a.rest === 'chair' || a.rest === 'bed' || a.rest === 'air' || a.ledge.kind === 'caret') return leave();
  const geo = a.ledge.geom();
  if (!geo) return;
  if (geo.at) return lookAround(g);   // a seat: nothing to walk along
  const s = me.s, half = marginOn(me, geo, s), ends = stretchOf(me, a.ledge, geo, half);
  if (!ends) return trips?.quiet(me) ? moveOn(g, true) : leave();
  let [lo, hi] = ends;
  if (hi - lo < 12 * s) return lookAround(g);
  [lo, hi] = restOnScreen(me, s, lo, hi, half);
  if (hi - lo < 12 * s && me.x >= lo - tripUnit(me) && me.x <= hi + tripUnit(me)) return lookAround(g);
  // To where the others leave it room, on one side or else on the other. (A few tries: beside it there may be something
  // nobody stays over, and it doesn't walk there to leave again.)
  const besides = freeBeside(me), here = geo.x1 + a.dx, body = bodyAt(me, 0, geo.y, s);
  const toward = (side, far) => {
    const [p, q] = [8, 30].map(d => clamp(here + side * d * s, lo, hi)).sort((m, n) => m - n);
    return closestIn(besides(p, q, geo.y, unitOn(geo), body), clamp(here + side * far, lo, hi));
  };
  // (Not the few steps that are left to an end when there is more room the other way.)
  const room = side => Math.abs(clamp(here + side * 30 * s, lo, hi) - here), wayFrom = side => (room(side) < 8 * s && room(-side) > room(side) ? -side : side);
  let x = null;
  for (let tries = 4; tries > 0 && x === null; tries--) {
    const side = wayFrom(chance(0.5) ? 1 : -1), far = rand(8 * s, 30 * s), at = toward(side, far) ?? toward(-side, far);
    if (at !== null && !busyIn(bodyAt(me, at, geo.y, s), roomIn(a))) x = at;
  }
  if (x === null) return lookAround(g);
  if (!visibleOn(a.ledge, x, geo.y, s)) return;
  const rest = baseOf(a) === FLOOR || airborne(me.design) ? 'stand'   // (one that floats hovers over it; where it leaned its ledge is the wall)
    : a.ledge.kind === 'text' ? 'sit' : chance(0.2) && can(me, 'lounge') ? 'lounge' : 'sit';
  await outing({ ledge: a.ledge, dx: x - geo.x1, rest }, g, false);
}

// From where to where its middle may be on what it is on: with its margins from the ends, and on the floor along the stretch
// it may stay on. Null where it isn't on one.
function stretchOf(me, ledge, geo, half) {
  const lo = geo.x1 + half, hi = geo.x2 - half;
  if (ledge !== FLOOR || !floorFree()) return [lo, hi];
  const piece = floorStretches(lo - half, hi + half).find(([p, q]) => me.x >= p + half - tripUnit(me) && me.x <= q - half + tripUnit(me));
  return piece ? [Math.max(lo, piece[0] + half), Math.min(hi, piece[1] - half)] : null;
}

// Another one is drawn over it, or it over that one (me.aside: apart.js), and it is the one that goes: along what it is on to
// the nearest place with room for all of it. Where there is none it stays, and up in the air it glides on (wander.js). It
// isn't asked again for a while.
export async function stepAside(g) {
  const { me } = g;
  const up = aloft(me), spot = up ? null : placeAside(me);
  stays(me, up || !!spot);
  if (!spot) { if (up && can(me, 'wander') && canWander(me)) await flyAround(g); return; }
  // (Cut short on its way, by a snowball that hits it, say, it may stand over somebody still: then it can be asked again.)
  const { staysUntil } = me;
  let there = false;
  try {
    if (trips?.quiet(me)) await trips.rescue(g, 'over', spot);
    else await travelTo(spot, g);
    there = true;   // a refusal, too, keeps the wait until the next look
  } finally { if (!there && me.staysUntil === staysUntil) me.staysUntil = 0; }
}
export function placeAside(me) {
  const a = me.anchor, ledge = a && baseOf(a), geo = ledge?.geom();
  if (!geo || geo.at || Math.abs(geo.y - me.y) > 2 * tripUnit(me)) return null;   // (a seat has one place; inside a search bar it leans below that)
  const s = spotScale(me, { ledge }), half = marginOn(me, geo, s), ends = stretchOf(me, ledge, geo, half);
  if (!ends) return null;
  if (ledge === FLOOR) ends[1] = Math.min(ends[1], castleLeft() - half - 8 * tripUnit(me));
  if (ends[1] < ends[0]) return null;
  // From the near end of each free stretch on, to where it shows and may stay.
  const free = freeBeside(me)(...restOnScreen(me, s, ...ends, half), geo.y, unitOn(geo), bodyAt(me, 0, geo.y, s));
  if (free.some(([from, to]) => from <= me.x && me.x <= to)) return null;
  let best = null;
  for (const [from, to] of free) {
    const start = clamp(me.x, from, to), way = start > me.x ? s : -s;
    for (let x = start; x >= from && x <= to && (best === null || Math.abs(x - me.x) < Math.abs(best - me.x)); x += way) {
      if (visibleOn(ledge, x, geo.y, s) && !busyIn(bodyAt(me, x, geo.y, s), ledge)) best = x;
    }
  }
  return best === null ? null : { ledge, dx: best - geo.x1, rest: a.rest === 'lean' ? 'stand' : a.rest };
}

export { standHere } from './companion.js';

// ---------- little things ----------
export async function lookAround(g) {
  const me = g.me, keep = me.pose.eyes;
  for (const e of ['left', 'center', 'right', 'center']) { me.pose.eyes = e; await wait(rand(300, 800), g); }
  me.pose.eyes = keep === 'closed' ? 'closed' : 'center';
}

// In Ambient its eyes stay on a side for a while (spread.js).
const looksAbout = me => (trips?.takesSteps(me) ? trips.glance : lookAround);

export async function happyHop(g, hops = 2) {
  const me = g.me, own = ability(me.design.moves?.hop)?.hop;
  // The host can place it while it springs, or move the window under it.
  const here = () => (me.anchor && spotPoint(me, me.anchor)) || { x: me.x, y: me.y };
  for (let k = 0; k < hops; k++) {
    if (own) { await own(here, g, me.s); continue; }   // its own hop, on the spot (Bit's bounce)
    await animate(260, g, t => { me.jump = 4 * 2.2 * me.s * t * (1 - t); });
    me.jump = 0;
    await wait(60, g);
  }
}

// A happy hop with hearts, or its own way of saying hello.
export async function clicked(g) {
  const me = g.me, s = me.s, p = me.pose, eyes = p.eyes, hello = canGreet(me) && greeter(me);
  if (hello) return hello.greets(g, 'click');
  p.eyes = 'closed';
  for (let k = 0; k < 3; k++) later(() => {
    if (isCurrent(g)) fx.heart(me.x + rand(-4, 4) * s, me.y - 8 * s, s);
  }, k * 160);
  await happyHop(g, me.pose.sit ? 1 : 2);
  p.eyes = eyes === 'closed' ? 'closed' : 'center';
}

export async function wave(g) {
  const me = g.me;
  for (let k = 0; k < 3; k++) { me.pose.armR = 'up'; await wait(180, g); me.pose.armR = 'side'; await wait(160, g); }
}

export async function sunglasses(g) {
  const me = g.me, p = me.pose, keep = p.armR;
  p.armR = 'up'; await wait(350, g);
  p.armR = keep; p.glasses = true;
  fx.star(me.x - 4 * me.s, me.y - 7 * me.s, 450);
  await wait(3200, g);
  p.armR = 'up'; await wait(250, g);
  p.glasses = false; p.armR = keep;
}

export async function think(g) {
  const me = g.me;
  me.think = true; me.pose.eyes = 'up';
  await wait(2600, g);
  me.think = false; me.pose.eyes = 'center';
}

// ---------- furniture it pulls out: the deck chair and the bed ----------
// The seat exists only while its prop is on stage and still on the floor.
export const furnitureLedge = (me, key, row, dx = 0) => ({ id: `${key}:${me.design.id}`, kind: key, win: null, weight: 0,
  geom() {
    const f = me[key];
    if (!f || !props.has(f) || f.y !== floorY() || f.y > env.H) return null;
    const x = f.x + dx * f.s, y = f.y + row * f.s;
    return x >= 0 && x <= env.W && y >= 0 ? { x1: x, x2: x, y, s: f.s } : null;
  } });

// A floor spot with room for a piece of furniture `w` crab pixels wide beside it. Where the floor lies
// over content, only in a stretch with nothing under it (floor.rest), up to as high as one lies or sits in it; null when there is none.
const TALL = 16;
export async function toFloorWithRoom(g, w) {
  const me = g.me, s = env.S, lo = 12 * s, hi = castleLeft() - 12 * s, room = (w + 10) * s;
  if (hi - lo < 2 * room) return null;
  const limited = floorFree();
  let dx;
  if (limited) {
    const pieces = floorStretches(lo, hi, 2 * room, TALL);
    const here = me.anchor?.ledge === FLOOR && pieces.find(([a, b]) => me.x - room >= a && me.x + room <= b);
    if (!here) {
      if (!pieces.length) return null;
      const [a, b] = weighted(pieces, ([p, q]) => q - p);
      dx = rand(a + room, b - room) - FLOOR.geom().x1;
    }
  } else if (me.anchor?.ledge !== FLOOR) dx = rand(lo + room, hi - room);
  if (dx !== undefined) {
    if (await travelTo({ ledge: FLOOR, dx, rest: 'stand' }, g, undefined, false, 'floor') === 'refused') return null;
    if (limited && (me.anchor?.ledge !== FLOOR || !restsOnFloor(me.x - room, me.x + room))) return null;
  }
  const dir = (limited ? chance(0.5) : me.x + room < hi) ? 1 : -1;
  if (trips?.quiet(me) && !trips.room(me, w, dir, TALL)) return null;
  return { dir, x: me.x + dir * (w / 2 + 8) * s };
}

// Furniture and other big things come out of nowhere with a puff and build up from the bottom.
export async function unfold(g, key, item, rows) {
  const me = g.me, s = env.S;
  me.pose.armR = 'up'; await wait(300, g);
  fx.puff(item.x, item.y - 5 * s, s);
  me[key] = item; props.add(item);
  for (let r = 1; r <= rows; r++) { item.reveal = r; await wait(24, g); }
  me.pose.armR = 'side'; await wait(250, g);
}

export async function fold(g, key, rows) {
  const me = g.me, item = me[key], s = env.S;
  if (!item) return;
  me.pose.armL = 'up'; await wait(250, g); me.pose.armL = 'side';
  for (let r = rows; r >= 0; r--) { item.reveal = r; await wait(18, g); }
  fx.puff(item.x, item.y - 4 * s, s);
  props.delete(item); me[key] = null;
}

export async function chairBreak(g) {
  const me = g.me, s = env.S;
  const at = await toFloorWithRoom(g, 16);
  if (!at) return;
  await unfold(g, 'chair', { kind: 'chair', redraw: 'still', owner: me, x: at.x, y: floorY(), s, reveal: 0 }, 12);
  await travelTo({ ledge: furnitureLedge(me, 'chair', CHAIR_SEAT.row, CHAIR_SEAT.crabDx), dx: 0, rest: 'chair' }, g, 'hop');
  await wait(2600, g);
  Object.assign(me.pose, { armR: 'hold', hold: 'drink' }); await wait(1100, g);   // a sip
  Object.assign(me.pose, { armR: 'head', hold: null });
  await wait(2400, g);
  me.pose.glasses = false;
  await wait(300, g);
  await travelTo({ ledge: FLOOR, dx: at.x - at.dir * 16 * s, rest: 'stand' }, g, 'hop');
  await fold(g, 'chair', 12);
}

// ---------- sleeping ----------
// A yawn, then either straight to sleep where it is or into a bed it pulls out. On goes the
// nightcap, pulled down over its eyes (where there's no room for that above its head, it sleeps
// without one). It sleeps at least minMs, and until awake() says so.
// bed: true asks for the bed whatever its switch says (a Show me); 'maybe' is its own choice.
// way: it lies there already, and sleeps on this way ({ sleeping, zeds, wakeUp, cutShort }, as an ability's `sleep`), without a yawn.
export async function sleep(g, awake, how) {
  // Cut short (picked up, say), its own way of sleeping puts back what it changed for the night.
  // What it keeps at hand for the night (me.napGear), and at whose feet it lies (me.beneath), goes with the nap, however that ends.
  // (One that somebody drew for it comes before its own way where there is room for it, except where the bed is asked for: plays.js.)
  const style = sleepStyle(g.me.design), plays = how?.bed === true || how?.way ? null : playsFor(g.me.design), play = plays?.playHere(g.me, 'sleep');
  // (Its own way may not be for tonight: one that is a bed, with that switched off. Then it sleeps as one without a way of its own.)
  const its = BUILT_IN.has(style) ? null : ability(style)?.sleep;
  // (Whoever gives sleepers a bed asks that: abilities/playerbedgift.js.)
  g.me.drawnNap = play;
  const own = how?.way ?? (play ? plays.sleepIn(play) : its?.tonight?.(g.me, how) === false ? null : its);
  try { await sleepOn(g, awake, own, how); } catch (e) { if (cleans(g)) own?.cutShort?.(g.me); throw e; }
  finally { if (cleans(g)) { g.me.napGear = g.me.beneath = g.me.drawnNap = null; g.me.nextPicture = Infinity; } }
}
// own: how it sleeps, where that isn't in a bed or sitting with a nightcap (its design's own way, an ability,
// like the baby dragon on its hoard).
async function sleepOn(g, awake, own, { minMs = 15000, bed = 'maybe', way = null } = {}) {
  const me = g.me, p = me.pose, s = me.s, t0 = clockNow();
  let nightcap = !own;
  let inBed = false;
  if (!way) {
    // A big yawn and a stretch.
    Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' }); setShape(me, 'tall');
    await wait(800, g);
    if (me.anchor) applyRest(me, me.anchor); else setShape(me, 'normal');
  }
  if (own) { if (!way) await own.fallAsleep(g, { bed, awake }); }
  else {
    sitsToSleep(me);
    // The bed, when it sleeps in one and there's room on the floor.
    inBed = sleepStyle(me.design) === 'bed' && (bed === true || (bed === 'maybe' && can(me, 'bed') && chance(0.5))) && await during(g, 'bed', getIntoBed);
    // The nightcap goes on, then down over the eyes. Not where it would reach too high: with it on, the
    // companion couldn't stay there (follow in runtime/index.js), and would be up again at once.
    p.capDown = false;
    nightcap = !me.anchor || fitsWearing(me, baseOf(me.anchor), 'nightcap');
    if (nightcap) {
      p.armR = 'up'; await wait(300, g);
      wearForNow(me, { head: 'nightcap' });
      fx.star(me.x + 3 * s, me.y - 8 * s, 400);
      await wait(300, g);
      p.capDown = true; await wait(350, g);
    }
    p.armR = inBed ? 'none' : 'side';
  }
  me.sleeping = true; p.eyes = 'sleep';
  naps?.asleep(me);
  let nextZ = 0, nextBreath = 0, woken = false;
  while (clockNow() - t0 < minMs || !(woken || awake())) {
    await tick(g);
    if (way) woken ||= awake();                            // (what wakes it in its shortest sleep isn't lost)
    const now = clockNow();
    if (now > nextBreath) {                                // slow breathing: the blanket or the body rises and falls
      if (inBed) me.bed.breathIn = !me.bed.breathIn; else p.breath = !p.breath;
      nextBreath = now + 1800;
    }
    own?.sleeping?.(me, now);                              // its own way of sleeping may move it as it sleeps
    if (now > nextZ) {                                     // z's above its head (its own way of sleeping may say where that is,
      nextZ = now + 1700;                                  // or false: none, it shows its sleep its own way: Beep's sparks)
      const at = own?.zeds?.(me), z = at || { x: me.x + (me.view === 'side' ? me.face : 1) * 5 * s, y: me.y - liftOf(me) - (inBed ? 9 : 7) * s };
      if (at !== false) fx.zed(z.x, z.y, s);
    }
  }
  // Waking up: the cap goes up (or it comes back out), a blink, a stretch, and the bed goes away.
  me.sleeping = false; p.breath = false; me.bob = 0; me.nextPicture = Infinity;
  if (own) await own.wakeUp(g);
  if (nightcap) { p.armR = 'up'; await wait(250, g); p.capDown = false; }
  p.eyes = 'closed'; await wait(300, g);
  p.eyes = 'wide'; await wait(250, g);
  p.eyes = 'center'; p.armR = 'side';
  if (inBed) {
    await travelTo({ ledge: FLOOR, dx: me.bed.x - me.bed.dir * 18 * s, rest: 'stand' }, g, 'hop');
    await fold(g, 'bed', 14);
  }
  Object.assign(p, { sit: false, legs: 'stand', armL: 'up', armR: 'up' }); setShape(me, 'tall');
  await wait(560, g);
  p.armR = 'up'; await wait(200, g);
  if (nightcap) wearChosen(me);
  fx.puff(me.x, Math.min(me.y - 7 * s, topOf(me) + 3 * s), s);   // by its head, on a tall one too
  if (me.anchor) applyRest(me, me.anchor); else setShape(me, 'normal');
  await during(g, 'look', lookAround);
}

async function getIntoBed(g) {
  const me = g.me, s = env.S;
  const at = await toFloorWithRoom(g, 2 * BED.halfWidth);
  if (!at) return false;
  await unfold(g, 'bed', { kind: 'bed', redraw: 'still', owner: me, x: at.x, y: floorY(), s, reveal: 0, dir: at.dir, breathIn: false }, 14);
  await travelTo({ ledge: furnitureLedge(me, 'bed', BED.surfaceRow), dx: 0, rest: 'bed' }, g, 'hop');
  return true;
}

// ---------- pests ----------
// A bug turns up now and then (a glitch, rarely). How the companion deals with one is its attack
// style (see catalog.js): the sword, or its own attack (an ability, like Discord's ban hammer).
// The pests themselves (how they look, turn up, move and go) are in pestkinds.js.

// The top of a companion as last drawn (hat and all), so what appears over its head clears a
// tall one too, not just the small ones.
const topOf = me => (me.bbox ? me.bbox.t : me.y - (me.shape.bh + me.shape.leg) * me.s);

export function pestFight(g, spot, type, attack = null) {
  return meetPest(g, spot, type, attack, { attackOf, topOf, placeAside, happyHop });
}

// One as a thing it might do next (nextThings).
const pest = type => g => (g.me.anchor ? pestFight(g, g.me.anchor, type) : null);
const aBug = pest('bug'), aGlitch = pest('glitch');

// A companion's attack by its style (a duel aims it at the other companion: fights.js).
export const attackWith = style => (style === 'sword' ? swordAttack : ability(style)?.attack || swordAttack);
// The one it has now: one that somebody drew for it (plays.js), or its style's, with some of those off one of the others.
// here: the drawn one only where there is room for it. (A duel doesn't ask that: what it plans a blow by has to be what comes.)
export function attackOf(me, here = false) {
  const plays = playsFor(me.design), play = plays?.[here ? 'playHere' : 'playNow'](me, 'attack');
  if (play) return plays.attackIn(play);
  const on = attacksOn(me);
  return on.length < attackMoves(me.design).length ? oneOf(on.map(({ move }) => move)) : attackWith(attackStyle(me.design));
}
// An attack with one of these moves of an ability, picked much as the abilities pick among all of theirs: each as often as its numbers
// say ("pest", or "near" and "far"), and never the same twice running where there are two that go for a pest.
const FAR = 20;                  // far: more than so many of its pixels away
export const oneOf = moves => async (g, mite) => {
  const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s, weigh = m => m.pest ?? (far ? m.far : m.near) ?? 1;
  standHere(me);                 // (up off an edge it sat on)
  const m = weighted(moves.filter(m => m.id !== me.lastMove), weigh) ?? weighted(moves, weigh) ?? pick(moves);
  me.lastMove = m.id;
  await m.move.attack(g, mite);
};

// The sword: it draws it, the pest comes at it, two swings and it's gone. (In a duel one: nobody is there for a second one.)
async function swordAttack(g, mite) {
  const me = g.me, s = me.s, p = me.pose, side = Math.sign(mite.x - me.x) || 1;
  // (With no arm on that side it turns to the pest: then the one it has is in front.)
  const { arms } = (me.look.design || me.design).body, turns = !!arms?.only && (arms.only === 'right') !== (side > 0);
  const arm = side > 0 || turns ? 'R' : 'L', key = 'arm' + arm;
  if (turns) { setShape(me, 'side', 'side', side); await wait(200, g); }
  Object.assign(p, { holdArm: arm, hold: 'swordUp', [key]: 'reach' });
  await wait(280, g);
  const close = me.x + side * 14 * s;
  await miteTo(g, mite, close, 650);
  for (let k = 0; k < (mite.foe ? 1 : 2) && mite.alive; k++) {
    Object.assign(p, { hold: 'swordUp', [key]: 'reach' }); await wait(120, g);
    Object.assign(p, { hold: 'swordDiag', [key]: 'hold' }); await wait(60, g);
    Object.assign(p, { hold: 'swordForward', [key]: 'hold' });
    for (let i = 0; i < 5; i++) fx.emit({ kind: 'square', x: me.x + side * (9 + i) * s, y: me.y - (6 - i) * s, vx: side * 6 * s, life: 220, size: 0.5, color: '#FFFFFF', fade: 0.8 });
    mite.hit = 1;
    if (mite.foe) {
      await wait(60, g);
    } else if (k === 0) {
      const back = mite.x + side * 5 * s;
      await miteTo(g, mite, back, 160);
      mite.hit = 0;
      await wait(200, g);
      await miteTo(g, mite, close, 300);
    } else {
      await wait(180, g);
      killMite(mite);
    }
    await wait(180, g);
  }
  Object.assign(p, { hold: null, [key]: 'side' });
  if (turns) setShape(me, 'normal', 'front');
}

// ---------- baby crabs ----------
// They always stand on something. While the parent walks they trail behind it on the same
// surface; while it rests they wait beside it. When it lands somewhere else they hop over, or
// fly over with tiny jetpacks if it's far. While it's in the air (carried, falling, flying, in
// a wormhole) they stay put and watch. After a while they fly off for good.

// Where the parent stands right now, or null while it's in the air.
function parentGround(me, now) {
  if (me.held || me.chute > 0 || me.pose.pack || me.alpha < 0.95 || me.atHome || me.jump > 0.5) return null;
  if (me.anchor && !me.moving) return { ledge: baseOf(me.anchor), x: me.x };
  const k = me.babyCache || (me.babyCache = { next: 0, ledge: null });
  if (now > k.next) {
    k.next = now + 150;
    const below = surfaceBelow(me.x, me.y - 2);
    k.ledge = below && Math.abs(below.g.y - me.y) < 3 ? below.ledge : null;
  }
  return k.ledge ? { ledge: k.ledge, x: me.x } : null;
}

// A baby's place next to the parent on its surface.
function babySlot(me, i, ps) {
  const g = ps.ledge.geom();
  if (!g) return null;
  const s = me.s;
  const dx = me.moving ? -(me.lastDir || 1) * (11 + 8 * i) * s          // in a line behind it
    : (i % 2 ? 1 : -1) * (12 + 7 * Math.floor(i / 2)) * s;              // beside it, on both sides
  for (const x of [ps.x + dx, ps.x - dx]) if (x > g.x1 + 4 * s && x < g.x2 - 4 * s) return { ledge: ps.ledge, dx: x - g.x1 };
  return null;
}

function startTrip(b, to, now, fly) {
  const c = b.c, g = to.ledge.geom();
  if (!g) return;
  const dist = Math.hypot(g.x1 + to.dx - c.x, g.y - c.y);
  b.trip = { from: { x: c.x, y: c.y }, to, t0: now, fly,
    dur: fly ? clamp(dist / 160, 0.9, 2.4) * 1000 : clamp(dist * 3, 300, 520),
    height: fly ? 30 * c.s : clamp(dist * 0.3, 3 * c.s, 12 * c.s) };
  if (fly) {
    Object.assign(c.pose, { pack: 'jetNew', flame: 1 });
    c.target = { ...c.shapes.side, view: 'side', face: Math.sign(g.x1 + to.dx - c.x) || 1 };
  }
}

export function updateBabies(me, now) {
  if (me.lastX !== undefined && Math.abs(me.x - me.lastX) > 0.5) me.lastDir = Math.sign(me.x - me.lastX);
  me.lastX = me.x;
  const babies = me.babies;
  if (!babies.length) return;
  const ps = parentGround(me, now);
  for (let i = babies.length - 1; i >= 0; i--) {
    const b = babies[i], c = b.c;
    morph(c, now);
    c.pose.eyes = me.x < c.x - 4 ? 'left' : me.x > c.x + 4 ? 'right' : 'up';
    if (b.leaving) {                                       // off for good, with tiny jetpacks
      const t = (now - b.leaving.t0) / 1000, L = b.leaving;
      if (t > 0.35) {
        c.target = { ...c.shapes.side, view: 'side', face: L.dir };
        c.pose.flame = 3;
        const tt = t - 0.35;
        c.x = L.x0 + L.dir * 90 * c.s * tt * tt; c.y = L.y0 - 70 * c.s * tt;
      }
      if (c.y < -40 || c.x < -60 || c.x > env.W + 60 || t > 5) babies.splice(i, 1);
      continue;
    }
    if (now > b.leaveAt && !b.trip) {
      b.leaving = { t0: now, x0: c.x, y0: c.y, dir: chance(0.5) ? 1 : -1 };
      Object.assign(c.pose, { pack: 'jetNew', flame: 1 });   // the engine sputters
      continue;
    }
    if (b.trip) {                                          // hopping or flying to a new surface
      const T = b.trip, t = Math.min(1, (now - T.t0) / T.dur), g = T.to.ledge.geom();
      const end = g ? { x: g.x1 + T.to.dx, y: g.y } : T.from;
      if (T.fly) c.pose.flame = t < 0.15 ? 1 : t < 0.8 ? 3 : 2;
      c.x = lerp(T.from.x, end.x, t); c.y = lerp(T.from.y, end.y, t) - 4 * T.height * t * (1 - t);
      c.pose.legs = 'walkB';
      if (t >= 1) {
        b.ledge = T.to.ledge; b.dx = T.to.dx; b.trip = null;
        Object.assign(c.pose, { pack: null, flame: 0, legs: 'stand' });
        c.target = { ...c.shapes.normal, view: 'front', face: 1 };
      }
      continue;
    }
    const g = b.ledge?.geom();
    if (!g || !clearsTop(c, b.ledge, c.s)) {               // its surface went away, or up too close to the top of the screen: down to what's below
      const below = surfaceBelow(c.x, c.y + 1, undefined, undefined, l => clearsTop(c, l, c.s)), bw = below.g.x2 - below.g.x1;
      startTrip(b, { ledge: below.ledge, dx: clamp(c.x - below.g.x1, 4 * c.s, Math.max(4 * c.s, bw - 4 * c.s)) }, now, false);
      continue;
    }
    c.x = g.x1 + b.dx; c.y = g.y;
    const slot = ps && babySlot(me, i, ps);
    let walking = false;
    if (slot && slot.ledge.id === b.ledge.id) {
      const dt = Math.min(0.1, (now - (b.lastT || now)) / 1000), d = slot.dx - b.dx;
      walking = Math.abs(d) > 0.5;
      b.dx += Math.sign(d) * Math.min(Math.abs(d), 80 * dt);
      c.x = g.x1 + b.dx;
    } else if (slot) {
      const sg = slot.ledge.geom(), dist = Math.hypot(sg.x1 + slot.dx - c.x, sg.y - c.y);
      startTrip(b, slot, now, dist > 40 * c.s || sg.y < c.y - 14 * c.s);
    }
    b.lastT = now;
    c.pose.legs = walking && Math.floor(now / 110 + i) % 2 ? 'walkB' : 'walkA';
    const beat = hooks.beat?.(now);                       // at a party they bounce to the music
    if (beat && !walking) { c.jump = 1.4 * c.s * Math.sin(Math.PI * beat.f); continue; }
    if (!walking && now > (b.nextHop || 0)) { b.nextHop = now + rand(1500, 4000); b.hopT = now; }
    const ht = (now - (b.hopT || 0)) / 260;
    c.jump = !walking && ht < 1 ? 4 * 2 * c.s * ht * (1 - ht) : 0;
  }
}

// (Its switch is asked before: nextThings, or a Show me that plays it whatever the switch says.)
export async function spawnBabies(g) {
  const me = g.me;
  if (me.babies.length || !me.anchor || !me.design.babies) return;
  const s = me.s, n = 2 + Math.floor(Math.random() * 3), ledge = baseOf(me.anchor), lg = ledge.geom();
  if (!lg) return;
  Object.assign(me.pose, { armL: 'up', armR: 'up', eyes: 'closed' });
  for (let k = 0; k < 3; k++) fx.heart(me.x + rand(-5, 5) * s, me.y - 8 * s, s);
  await wait(400, g);
  for (let i = 0; i < n; i++) {
    const c = makeCompanion(me.design, Math.max(env.S > 2 ? 2 : 1, Math.round(env.S / 2)));
    c.look = me.look;
    c.x = clamp(me.x + (i % 2 ? 1 : -1) * 4 * s, lg.x1 + 4 * s, lg.x2 - 4 * s); c.y = lg.y;
    fx.puff(c.x, c.y - 2 * s, c.s);
    fx.heart(c.x, c.y - 6 * s, c.s);
    me.babies.push({ c, ledge, event: g.event, dx: c.x - lg.x1, leaveAt: clockNow() + rand(24000, 38000) + i * 900 });
    await wait(280, g);
  }
  Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' });
}

// ---------- being picked up ----------
// Let go, it lands as `land(g)` says: it falls onto what is below it (a host can place it itself).
export async function dragged(g, ptr, land = fallDown) {
  const me = g.me, p = me.pose;
  me.held = true; me.anchor = null; me.moving = true; me.dest = null;
  resetPose(me); setShape(me, 'normal', 'front');
  Object.assign(p, { legs: 'kick', armL: 'up', armR: 'up', eyes: 'wide' });
  me.rotAround = 'top';
  let lastX = ptr.x;
  do {                                                        // (at least to where it was let go, however soon that was)
    await tick(g);
    const s = me.s, vx = ptr.x - lastX;
    lastX = ptr.x;
    // Held by its top: it hangs below the pointer and swings smoothly against the motion.
    me.rot = lerp(me.rot, clamp(-vx * 0.04, -0.45, 0.45), 0.25);
    me.x = ptr.x;
    me.y = ptr.y + (me.shape.bh + me.shape.leg) * s;
  } while (ptr.down);
  me.held = false; me.rot = 0; me.rotAround = 'feet';
  await land(g);
}

// ---------- writing a reply where it works ----------
// Hosts may offer a writing surface. Without one the companion thinks and hops in place.
export const CARET = { id: 'caret', kind: 'text', weight: 0,
  get ownerId() { return writing()?.ownerId ?? null; },
  geom: () => writing()?.caret?.geom() ?? null };
export async function answer(text, g) {
  if (writing()?.answer) return writing().answer(text, g);
  await think(g);
  await happyHop(g, 1);
}

// ---------- its home ----------
export async function goHome(g) {
  const me = g.me;
  if (import.meta.companionsEmbed || me.atHome || !home()) return;
  if (me.anchor?.ledge !== FLOOR) await travelTo({ ledge: FLOOR, dx: castleLeft() - 30 * env.S, rest: 'stand' }, g);
  await travelTo({ ledge: FLOOR, dx: castleDoorX(), rest: 'stand' }, g, 'walk');
  await animate(220, g, t => { me.alpha = 1 - t; });
  me.alpha = 0; me.atHome = true; me.anchor = null;
}

// (The door is past the end of the floor, and whoever rests there is taken for lost, which ends its run: follow in runtime/index.js. One under way isn't.)
export async function comeOut(g) {
  const me = g.me;
  if (!me.atHome) return;
  const back = hooks.backAgain?.(g);                         // (out of sight for want of a place: runtime/keep-free.js)
  if (back) return back;
  me.atHome = false;
  if (import.meta.companionsEmbed || !home()) { me.alpha = 1; return goNear(g); }
  arrive(me, { ledge: FLOOR, dx: castleDoorX(), rest: 'stand' });
  me.moving = true;
  await animate(220, g, t => { me.alpha = t; });
  me.alpha = 1;
  await travelTo({ ledge: FLOOR, dx: castleDoorX() - 30 * env.S, rest: 'stand' }, g);
  await happyHop(g);
}

// ---------- living on its own ----------
export const SLEEP_AFTER = 45000;
// While it snows there is something to watch: only as long as flakes really fall (engine/weather/), not while the snow lies.
export const SLEEP_AFTER_IN_SNOW = 5 * 60000;
const sleepAfter = () => (hooks.weather?.falling() ? SLEEP_AFTER_IN_SNOW : SLEEP_AFTER);
function tired(me, state) {
  const ordinary = sleepAfter();
  const after = naps?.after(me, ordinary) ?? ordinary;
  return after !== Infinity && state.idleFor() >= after && can(me, 'nap');
}

// Resting between things: now and then a little move (a look around, lounging, the cool lean,
// one of its own things), less often the calmer the person wants it: its own level, or everyone's
// (activityOf in activity.js). It ends early when it's time for a nap; one that takes none rests on. And when it is to step
// aside: what is left then of `ms` is the answer.
async function dwell(ms, g, state) {
  const me = g.me, start = clockNow();
  if (me.restAgain) me.restAgain = false;
  while (clockNow() < start + ms * activityOf(me).rest && !me.lost && !me.aside && !restless(me) && !tired(me, state) && !trips?.due(me)) {
    const r = Math.random(), a = me.anchor, level = activityOf(me), old = !modesAvailable || !modeOf(me);
    const lastTick = me.ranAt;
    if (r < 0.25) await during(g, 'look', looksAbout(me));
    else if ((r < 0.36 && a?.rest === 'sit' && a.ledge.kind !== 'text' && can(me, 'lounge')) || ((old || r >= 0.36) && r < 0.46 && a?.rest === 'lounge')) {
      during(g, 'lounge', () => { a.rest = a.rest === 'sit' ? 'lounge' : 'sit'; applyRest(me, a); });
    }
    else if ((old || r >= 0.46) && r < 0.52 && a?.rest === 'lean' && can(me, 'sunglasses')) await during(g, 'sunglasses', sunglasses);     // the cool lean
    else if ((old || r >= 0.52) && r < 0.52 + level.own) await somethingOfItsOwn(g);
    // Meanwhile there may be something about the weather for it: a moment in a shower's first minute in which it notices the snow, or a snowball for
    // the person (engine/weather/). And the pointer may invite it to play (pointer.js), if it plays with the pointer and it isn't about to get one.
    // One with a greeting of its own says hello to a pointer that comes to it.
    let waitingForPointer = false;
    const hello = greeter(me);
    for (const end = clockNow() + rand(900, 2200) * level.fidget; clockNow() < end && !me.aside;) {
      if (me.restAgain) return null;
      const noticed = hooks.weather?.notice(me);
      if (!noticed && noticed !== false && hello?.invited(me) && canGreet(me)) {
        me.idle = false;
        await during(g, admit(me, 'greet'), g => hello.greets(g, 'near'));
        if (cleans(g)) me.idle = true;
        break;
      }
      const decision = noticed?.decision ?? (noticed ? admit(me, { id: noticed.id, turn: true })
        : noticed !== false && !waitingForPointer && pointerCalls(me) && !hooks.weather?.waits?.(me) && admit(me, 'pointer'));
      if (decision) {
        if (noticed || pointerPlay.ready()) {
          me.idle = false;
          await during(g, decision, noticed || playWithPointer);
          if (cleans(g)) me.idle = true;
          break;
        }
        waitingForPointer = true;                           // finish this rest and look for another invitation
      }
      await tick(g);
    }
    // Both the fidget and the invitation can finish without a frame.
    if (!old && me.ranAt === lastTick) await tick(g);
  }
  return ms - (clockNow() - start) / activityOf(me).rest;
}

// One of its own things to do (an ability, like a capybara grazing), if it has any: first one that has something to
// finish (`due(me)`: the armor a player skin has worn long enough), else any of them.
export { pestsReady, aBug };
export const ownWays = me => ownIdle(me.design).filter(id => can(me, id) && ability(id)?.idle && idleFitsRoom(me, id));
async function somethingOfItsOwn(g, small = false) {
  const { me } = g, ways = ownWays(me);
  let decision;
  if (modesAvailable && (small || modeOf(me) === 'ambient')) decision = quietOne(me, ways, admit);
  else {
    if (!ways.length) return;
    const id = ways.find(id => ability(id).due?.(me)) ?? pick(ways);
    decision = admit(me, { id, turn: true });
    if (!decision) return;
    if (modesAvailable && losesRoll(decision)) decision = quietOne(me, ways, admit);
  }
  const { id } = decision.what;
  if (id === 'look') return during(g, decision, lookAround);
  me.atIt = g.n;
  await during(g, decision, () => ability(id).idle(g));
  if (cleans(g)) me.atIt = 0;
}

// Its life: rest, then do something, then rest again. After something big (a long trip, the deck
// chair) it rests longer than after a little shuffle, and how long it rests at all is its activity
// level (its own, or everyone's: activity.js): from lively to a background companion that only
// does something every few minutes.
export async function aliveLoop(g, state) {
  const me = g.me;
  let after = 1, left = null;                        // how much longer it rests after what it just did; what is left of a rest it broke off
  let due = null;                                    // the pest that waits for its code: a website brings that with the first one (web/pests-later.js)
  // (Between two turns a frame passes, whatever they did: a rest can be over at once, a trip refused, a thing to do
  // not possible where it is, and turns that take no time stop the whole page.)
  for (; state.alive(); await (me.idle ? tick(g) : during(g, 'pause', tick))) {
    if (me.atHome) { me.idle = true; await wait(500, g); continue; }
    // Hanging under something with nothing to do there: a hit woke it, and it held on (runtime/strike.js).
    if (!import.meta.companionsEmbed && me.anchor?.rest === 'hang' && hooks.comeDown) { me.idle = false; const ms = rand(4000, 9000) * activityOf(me).rest; await during(g, 'hang', () => wait(ms, g)); await during(g, 'letGo', hooks.comeDown); continue; }
    me.idle = true; me.living = g.n;                 // (for the runtime: what it does now is of its own choice)
    const until = trips?.breath(me);
    if (until) {                                     // on the way to somewhere far, in steps: it only looks about for a moment
      await during(g, 'look', lookAround);
      while (clockNow() < until && !me.lost && !me.aside && !restless(me)) await tick(g);
    } else left = await dwell(left ?? rand(4000, 9000) * after, g, state);
    if (me.restAgain) { after = 1; left = null; continue; }
    if (trips?.due(me) && !me.lost && !restless(me)) {
      me.idle = false;
      await during(g, 'moveOn', trips.back);
      after = 1; left = null; continue;
    }
    if (me.aside && !me.lost && !restless(me)) { me.idle = false; await during(g, 'aside', stepAside); continue; }
    left = null;
    // (Not on a part of the floor with something under it: it moves on first.)
    if (!me.lost && tired(me, state) && !isOver(me)) {
      const sleeping = admit(me, 'nap'), down = aloft(me) && admit(me, 'down');
      after = 1;
      if (!sleeping) continue;
      me.idle = false;
      const rest = naps?.begin(me);
      try {
        if (down && await during(g, down, () => travelTo(spots.near(me) || spots.far(me), g, undefined, false, 'down')) === 'refused') continue;
        await during(g, sleeping, () => nap(g, state));
      } finally { naps?.end(g, rest); }
      continue;
    }
    if (me.lost || restless(me)) {
      const covered = me.lost;
      me.idle = false;
      me.lost = false; me.living = 0;
      await during(g, 'moveOn', () => moveOn(g, covered));
      after = 1; continue;
    }
    // (The one that waited comes once its code is here and it can. Whoever is taken from this life of its own meanwhile, by a hand, say, meets none.)
    const draw = {};
    const things = nextThings(me, draw), waited = due && pestsReady() && things.find(([, weight, act]) => weight && act === due);
    const [id, , act, big, name, others, paired] = waited || weighted(things, t => t[1]);
    const decision = admit(me, { id: name ?? id, turn: ['weather', 'babies', 'pests'].includes(id) }, others);
    if (!decision) { after = 1; continue; }
    draw.noSite?.();
    if (modesAvailable && losesRoll(decision, paired)) { await somethingOfItsOwn(g, true); after = 1; continue; }
    me.idle = false;
    if ((act === aBug || act === aGlitch) && !pestsReady()) { due ??= act; after = 1; continue; }
    if (waited) due = null;
    await during(g, decision, act);
    after = big;
  }
}

// The nap it takes by itself when nobody has been at the computer for a while. `napping` tells that one from any other
// sleep (dozing off for a moment, a Show me's), so that the weather wakes only this one, by the same request a click
// makes. A request goes with its nap, however that ends: the next one isn't cut short by it.
// how: another way than its usual one (sleep).
export async function nap(g, state, how = unseen(g.me) ? { bed: false } : undefined) {
  const { me } = g;
  me.napping = true;
  const rest = naps?.begin(me);
  try {
    await sleep(g, () => me.lost || (rest ? naps.awake(me, rest) : state.wakeUp(me)), rest ? { ...how, minMs: 0 } : how);
  } finally {
    naps?.end(g, rest);
    if (cleans(g)) me.napping = me.wakeRequest = false;
  }
}

// From where it can't stay (`covered`, or restless) to somewhere it can: onto something else, or along the floor to the
// nearest stretch it may stay on, or along what it's on. Where the others leave no room anywhere it squeezes in between
// two of them: one that is out of sight until somebody leaves would stay away for as long as they rest.
const elsewhere = me => spots.far(me) || chooseSpot(me, { only: 'floor', near: me }) || anyPlace(me);
export const anyPlace = me => chooseSpot(me) || chooseSpot(me, { apart: 8 });
// The nearest place to a point ({ x, y }) there is, for where text and controls are kept free (keep-free.js): it is off them soonest there.
export const closest = (me, near = me) => chooseSpot(me, { near }) || chooseSpot(me, { near, apart: 8 });
// `from`: where a person let go of it, for the place nearest to that.
export async function moveOn(g, covered = false, from = undefined) {
  const me = g.me;
  // Only its legs hang over it, from an edge it sits on: it stands up there, and may stay. As long as that is known under
  // the edge one only stands on it, also for a nap and after a walk along it (applyRest, which may have stood it up already
  // as this run began).
  if (['sit', 'lounge'].includes(me.anchor?.rest) && busyIn(bodyHere(me), me.anchor.ledge) && !busyIn(bodyAt(me, me.x, me.y), me.anchor.ledge)) standHere(me);
  if (!covered && !isOver(me)) return;
  if (await hooks.intoSight?.(g)) return;                    // (from behind windows it has a way of its own: runtime/sight.js)
  const kept = keepsFree(), quiet = trips?.quiet(me);
  const spot = !quiet && (kept ? closest(me, from) : spots.near(me) || elsewhere(me));
  if (spot || quiet) {
    me.hurry = kept;                                         // (off somebody's text faster than on a walk of its own choice)
    try {
      if (spot) { await travelTo(spot, g, undefined, true); return; }
      if (await trips.rescue(g, 'moveOn', from) === 'there') return;
    } finally { me.hurry = false; }
  }
  if (isOver(me) || aloft(me)) await during(g, 'hide', kept ? hooks.hideAway : awayUntilFree);   // nowhere it may stay: out of sight until there is
}

// Staying where it is: a companion at Still (its own last behavior level, activity.js), and one
// that is on screen only for a Show me (runtime/showme.js) while it waits for its part. None of its
// own behavior runs: it rests (idle) and now and then looks about, so its drawing keeps its own
// life (blinking, breathing) and a Show me can take it up at any moment.
export async function stayLoop(g) {
  g.me.idle = true;
  for (;;) {
    await wait(rand(3000, 7000), g);
    await during(g, 'look', lookAround);
  }
}

// Nowhere it may stay (no spot on the page, and something under the whole floor: a page under a
// dialog, say) and nowhere to go: rather than stand over the page, it fades out where it is and
// comes back, fading in, at the first spot that turns up. (A new run makes it visible again: the
// runtime's settle.)
const AWAY_FADE = 400, AWAY_RETRY = 1500;
async function awayUntilFree(g) {
  const me = g.me;
  await animate(AWAY_FADE, g, t => { me.alpha = 1 - t; });
  let spot = null;
  while (!spot) {
    await wait(AWAY_RETRY, g);
    spot = elsewhere(me);
  }
  arrive(me, spot);
  await animate(AWAY_FADE, g, t => { me.alpha = t; });
}

// What it might do next: how likely each is, and how much longer it rests afterwards (2: after
// something big). Moving about is always possible; the rest only when it does that (see
// catalog.js). With babies around it stays close. A glitch is six times rarer than a bug. One that
// floats flies around about a third of the time, when there's open air above it (wander.js); up in
// the air, no pest turns up for it (they come out of a surface). While windows cover all of it, it only does what it can do
// where it is, by itself.
function nextThings(me, draw) {
  const kids = me.babies.length > 0, up = aloft(me), here = unseen(me), going = trips?.underway(me);
  // (In Ambient and Relaxed it goes where there is more room, near or far, and the more there is the likelier: spread.js. They look about more there and
  // walk less: most of them are up on something by then, where nothing is near, and a trip to somewhere near is a walk.)
  const steps = trips?.takesSteps(me), spreads = trips?.spreads(me), to = spreads && !going && !kids && !here ? trips.pull(me) : null;
  return [
    ...(going ? [[null, 84, trips.step, 1, 'near']] : [      // (in Ambient, on its way to somewhere far: its next step)
      [null, steps ? 24 : spreads ? 20 : 36, shuffle, 1, 'shuffle'],
      ...(spreads ? [[null, steps ? 46 : 30, looksAbout(me), 1, 'look']] : []),
      ...(steps ? [] : [[null, here ? 0 : 34, goNear, 1.2, 'near']]),
      [null, spreads ? (steps ? 40 : 14) * (to?.pull ?? 0) : kids || here ? 0 : 14, g => (to ? trips.far(g, to) : outing(spots.far(me), g)), 2, 'far'],
    ]),
    ['wander', !here && can(me, 'wander') && canWander(me) ? 48 : 0, flyAround, 1.3],
    ['sunglasses', 5, sunglasses, 1.3],
    ['chair', kids || here ? 0 : 4, chairBreak, 2],
    ['think', 4, think, 1.3],
    ['pests', up || here ? 0 : 1, aBug, 2, 'bug'],
    ['pests', up || here ? 0 : 1 / 6, aGlitch, 2, 'glitch'],
    ['babies', kids || here ? 0 : 3, spawnBabies, 2],
    ...(hooks.weather?.things?.(me, draw) ?? []),       // (in the snow it stands in: engine/weather/moves.js)
  ].filter(([id]) => !id || can(me, id));
}

// Flying around in open air (wander.js); it settles on the free spot nearest to where it ends up
// (not a lean against a wall), or stays up there.
export const flyAround = g => wander(g, { landing: me => chooseSpot(me, { near: { x: me.x, y: me.y }, filter: l => !l.wallSide }) });
