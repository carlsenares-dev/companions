// Getting around. Short trips are walks and small hops along a route of nearby surfaces.
// Long trips use the general ways (see catalog.js): a jetpack, a grappling hook, a wormhole or, going
// down, a parachute (generalways.js), or a row of sky windows (skywindows.js).

import { open, close, admit, doing } from './records.js';
import { trips } from './mode-trips.js';
import { clockNow } from './clock.js';
import { env, clamp, rand, chance, lerp, tick, wait, animate, weighted, still, stoppable, isCurrent, Cancelled } from './core.js';
import { arrive, baseOf, roomIn, ledgesFor, setShape, pulse, applyRest, spotPoint, spotScale, fits, landsOn, goesByHand, clearsTop, marginOn, restOnScreen, standsAt, seatX, resetPose, takesPlace, cast, groundLift, isRound } from './companion.js';
import { planRoute, surfaceBelow, surfaceAcross, FLOOR, windowList, showsAt, discoverLedges, sameLine } from './world.js';
import { alongEdge } from './edges.js';
import { hiddenOn } from './cover.js';
import { clearProps } from './stage.js';
import * as fx from './particles.js';
import { hooks } from './hooks.js';
import { can, walkStyle, ownTravel, readyTravel, airborne } from './catalog.js';
import { ability } from './abilities.js';
import { isPlayName, playsFor } from './plays-here.js';
import { jetpackTo, jetpackOldTo, parachuteTo, hookTo, wormholeTo } from './generalways.js';
import { skyWindowsTo, skyBusy, skyReady } from './skywindows.js';
import { tumble } from './thrown.js';

export { arrive, baseOf } from './companion.js';
export { parachuteTo, wormholeEnds } from './generalways.js';

// Cut short on its way (stoppable): it stays where it is, standing on what it was walking along,
// or, in the air (a hop cut short), comes down onto what's below (`how`: as fallDown takes it).
export async function stopHere(g, ledges, how) {
  const me = g.me, p = me.pose;
  Object.assign(p, { legs: 'stand', stride: 0 });
  me.bob = 0; me.hurry = false;
  if (me.rotAround === 'center' && me.rot) {                 // a roller settles upright
    const r0 = me.rot % (2 * Math.PI), r1 = Math.round(r0 / (2 * Math.PI)) * 2 * Math.PI;
    await animate(200, g, t => { me.rot = r0 + (r1 - r0) * t; });
  }
  me.rot = 0; me.rotAround = 'feet';
  me.y -= me.jump; me.jump = 0;
  for (const l of ledges) {
    const q = l?.geom();
    if (q && Math.abs(q.y - me.y) <= 2 && me.x >= q.x1 && me.x <= q.x2) { arrive(me, { ledge: l, dx: me.x - q.x1, rest: 'stand' }); return; }
  }
  await fallDown(g, how);
}

// ---------- the main entry ----------
// A seat (a surface with `at`: the end of a line of text) holds one companion, right at its end,
// and nobody goes where it doesn't fit (`room`). A trip there that an ability chose itself is pinned
// to the seat, or doesn't happen when the seat is someone else's or too low: it stays where it is.
export function allowed(me, spot, current) {
  const l = spot.ledge, g = spot.rest !== 'lean' && l.geom?.();
  if (!g) return spot;
  if (l !== FLOOR && !fits(me, l)) return null;
  const s = spotScale(me, spot), x = seatX(me, g, s);
  if (x == null) {
    // An ability can give a point of its own. Adjust the destination before
    // setting out, so the walk and the anchor at its end agree.
    if (!['stand', 'sit', 'lounge'].includes(spot.rest) || !spotPoint(me, spot)) return spot;
    const dx = standsAt(me, s, g, g.x1 + spot.dx);
    return Math.abs(dx - spot.dx) < 0.01 ? spot : { ...spot, dx };
  }
  const taken = a => a && baseOf(current ? current(a) : a) === l;
  const mine = o => taken(o.anchor) || taken(o.dest);
  if (cast.some(o => o !== me && takesPlace(o) && mine(o))) return null;
  return { ...spot, dx: x - g.x1 };
}

export const tripUnit = me => trips?.quiet(me) ? env.unit : 1;

// A quiet trip answers only a caller that can handle a refusal (life,
// furniture, or the way down to sleep). Otherwise a miss ends the run.
// Return the original promise directly everywhere else. (A step on the way to somewhere far can have a way
// that isn't one of everybody's: { name, go(spot, g, from) }.)
export function travelTo(spot, g, how, ownHop = false, purpose) {
  return trips?.quiet(g.me, purpose) ? trips.go(spot, g, how, ownHop, purpose, journey) : journey(spot, g, how, ownHop, null, purpose);
}
async function journey(spot, g, how, ownHop, checked, purpose) {
  still(g);
  const me = g.me;
  if (spot) spot = checked ? trips.place(me, spot) : allowed(me, spot);
  const trip = spot && spotPoint(me, spot) && admit(me, 'travel');
  if (!trip) return checked ? 'refused' : undefined;
  const from = me.anchor;
  if (checked && !trips.plan(checked, spot, from)) return 'refused';
  me.dest = spot; me.moving = true; me.anchor = null;
  const wasSitting = me.pose.sit;
  resetPose(me); setShape(me, 'normal', 'front');
  const target = baseOf(spot), start = from ? baseOf(from) : null;
  if (wasSitting) await (start ? movingOn(me, start, () => wait(160, g)) : wait(160, g));   // stand up first
  // Inside the search bar it first hops back up onto the bar.
  const sg = start?.geom(), tolerance = checked ? 2 * env.unit : 2;
  if (sg && Math.abs(sg.y - me.y) > tolerance) await hopTo(() => { const q = start.geom(); return q && { x: clamp(me.x, q.x1, q.x2), y: q.y }; }, g, Math.min(env.S, sg.s ?? env.S));
  // Where it was going can go away meanwhile (a page scrolled it off): it stays where it is.
  // (Looked up once for all that follows here: planning a route can look at the page anew, and it's gone after that.)
  if (checked && (wasSitting || checked.exit)) {
    spot = trips.place(me, spot);
    if (!spot || !trips.plan(checked, spot, from, true)) return;
    me.dest = spot;
  }
  const goal = spotPoint(me, spot);
  if (!goal) { if (checked) return; await fallDown(g); throw new Cancelled(); }
  let way = checked?.choice?.way ?? how;
  if (!way) {
    if (start && start.id === target.id) way = 'walk';
    else {
      const route = start && start.kind !== 'chair' && start.kind !== 'caret' ? planRoute(start, target, env.S, 5, hopStop(me)) : null;
      way = route && route.length <= 4 ? { route } : longWay(me, goal, spot, start);
    }
  }
  // A companion that can't walk goes its own way for everything; a flier flies instead of
  // hopping from surface to surface.
  const style = walkStyle(me.design), own = readyTravel(me.design).find(w => can(me, w) && ability(w)?.travel);
  if (!checked?.choice && own && ((style === 'none' && (way === 'walk' || way === 'hop')) || ((style === 'none' || style === 'fly') && way.route))) way = own;
  trip.what.id = way.route ? 'route' : way.name ?? way;
  const record = open([g], trip);
  trips?.note(record, way, spot, from, checked, purpose);
  let ok = true;
  try {
    if (way === 'walk') ok = await walkOn(baseOf(spot), spotPoint(me, spot)?.x ?? me.x, g);
    else if (way.route) ok = await followRoute(way.route, spot, g, ownHop);
    else if (way.go) await way.go(spot, g, start);
    else if (goal.y > me.y && (way === 'parachute' || (ability(way)?.down && ability(way).travel))) {
      spot = await comeDown(way, spot, g, start, goal);
      if (!spot) return;
    }
    else if (WAYS[way]) {
      const result = way === 'hop' ? await hopToSpot(spot, g, ownHop) : await WAYS[way](spot, g, start);
      if (checked && result === false) ok = false;
    }
    else if (ability(way)?.travel) {
      const landing = await ownTrip(way, spot, g, start);
      if (landing && isPlayName(way)) spot = landing;
    }
    else {
      if (record) record.id = 'hop';
      trips?.note(record, 'hop', spot, from, checked, purpose);
      ok = await hopToSpot(spot, g, ownHop) !== false || !checked;
    }
    if (!record?.trip) close(record, g);
    if (!ok) { if (!checked) await fallDown(g); return; }
    // A spot below its surface (inside the search bar) takes a last small hop down.
    const pt = spotPoint(me, spot);
    if (pt && Math.abs(pt.y - me.y) > tolerance && await hopToSpot(spot, g, ownHop) === false && checked) return;
    if (checked) return trips.land(g, spot);
    arrive(me, spot);
  } finally { close(record, g); }
}

// The spot of one that flies off it for something up in the air and comes back later, as its `dest` meanwhile: it lands
// there when it's interrupted, but that isn't where it's going, so its flight goes on when the window closes (the
// runtime's groundGone).
export const wayBack = spot => spot && { ...spot, back: true };

// One of its own ways to travel, with the pictures somebody drew for it in the air, if there are any (plays.js).
export function ownTrip(way, spot, g, from) {
  const trip = () => ability(way).travel(spot, g, from), plays = playsFor(g.me.design);
  return plays ? plays.flying(g.me, trip) : trip();
}

// For a way on which it's out of sight (alpha 0) for longer than a moment, every frame of that: the point it is going
// to, or null when that's gone. Then it shows again where it is, and so it falls, which nobody does while they can't be
// seen (the runtime's groundGone).
export function goalOrShow(me, spot) {
  const at = spotPoint(me, spot);
  if (!at) me.alpha = 1;
  return at;
}

// The general ways and how likely each is, going up, down or across. The order is also the order
// a companion prefers them in (generalWay).
export const GENERAL_WAYS = {
  up: [['jetpack', 6], ['hook', 3], ['wormhole', 2], ['skywindows', 2]],
  down: [['parachute', 4], ['hook', 2], ['wormhole', 1.5], ['skywindows', 1.5], ['jetpack', 1]],
  across: [['jetpack', 4], ['hook', 3], ['wormhole', 2], ['skywindows', 2]],
};
// The general way up (or down) it would most likely take: the first it uses (or that `ok` allows).
export const generalWay = (me, dir, ok = way => can(me, way)) => GENERAL_WAYS[dir].find(([way]) => ok(way))?.[0];

// How to get somewhere far: one of the ways this companion may use (see catalog.js): its own
// ways (flying, burrowing, swinging) and the general ones, weighted by where the spot is. With
// none of them allowed it just hops there.
export function waysFor(me, dy, spot, start, s = me.s) {
  const opts = [...GENERAL_WAYS[dy < -12 * s ? 'up' : dy > 26 * s ? 'down' : 'across']];
  // Its own ways, except one that only goes down (the baby dragon fluttering) or up when it isn't going
  // there. One that comes only now and then says how likely it is next to the usual 6 ("often").
  for (const way of ownTravel(me.design)) {                    // ("ready": false while it isn't to be had: sky windows, one row at a time)
    const own = ability(way);
    if (own?.travel && (!own.down || dy > 26 * s) && (!own.up || dy < -12 * s) && own.ready?.(me) !== false
      && (!isPlayName(way) || (can(me, way) && own.goes?.(me, spot, start)))) opts.push([way, own.often ?? 6]);
  }
  return opts;
}
function longWay(me, goal, spot, start) {
  const s = me.s, dy = goal.y - me.y, dist = Math.hypot(goal.x - me.x, dy);
  if (dist < 26 * s && dy > -12 * s && walkStyle(me.design) !== 'none') return 'hop';
  const usable = waysFor(me, dy, spot, start).filter(([way]) => can(me, way));
  // While someone else's sky windows are open it takes another way, if it has one.
  const others = usable.filter(([way]) => way !== 'skywindows'), pick = from => weighted(from, o => o[1])?.[0] || 'hop';
  const way = pick(skyBusy(me) && others.length ? others : usable);
  // (Where they come later: another way until they are here.)
  return way !== 'skywindows' || skyReady() ? way : pick(others);
}

// A way that only goes down (the baby dragon fluttering), asked to go up, takes the general way up
// it uses most, or jumps.
export const calmly = (me, distance) => trips?.calmly(me, distance);
export const quietTrips = me => trips?.quiet(me);
export const openSky = me => skyReady() && !skyBusy(me);
export const recolor = me => trips?.recolor(me) !== false;
export const substitute = (g, way, spot) => trips?.substitute(g, way, spot) ?? way;
export async function upInstead(spot, g, from) {
  const up = generalWay(g.me, 'up') || 'hop';
  await WAYS[substitute(g, up, spot)](spot, g, from);
}

// ---------- walking and hopping ----------
// A move along a surface, or a hop onto one, with me.along saying which. A host's surface can rise so
// close to the top of the screen meanwhile that nobody can be up there: the runtime looks every frame
// (follow), at this as at where it is going (me.dest), and lets it fall before it is carried up.
// move(ledge) gets the surface as alongEdge has it: the move goes along with its window, also from one piece of an edge to the next.
async function movingOn(me, ledge, move) {
  const before = me.along;
  me.along = alongEdge(ledge);
  try { return await move(me.along); } finally { me.along = before; }
}

// How it walks along a surface depends on its walk style (see catalog.js): Clawd and the app
// companions shuffle sideways facing you, animals and figures with a side view turn and walk in
// profile with their legs swinging, rollers roll, fliers glide, hoppers hop, and one that can't walk
// goes its own way.
// style: a walk style to use instead of its design's (its own way of walking can walk an engine
// style with something of its own added: Persephone's flowers), and instead of a walk somebody drew
// for it (plays.js), which comes before all of these.
// stayTurned: it doesn't turn back to face you.
// (That drawn one only where there is room for it at both ends of this way. In the middle nobody asks.)
export const walkOn = (ledge, toX, g, options) => movingOn(g.me, ledge, along => walk(along, toX, g, options));
async function walk(ledge, toX, g, { stayTurned = false, style } = {}) {
  const me = g.me, plays = style ? null : playsFor(me.design), play = plays?.walkHere(me, ledge, toX);
  if (play) return plays.walkIn(play, ledge, toX, g, { stayTurned });
  style ??= walkStyle(me.design);
  let geo = ledge.geom();
  if (!geo) return false;
  let dx = me.x - geo.x1;
  const goal = toX - geo.x1, dir = Math.sign(goal - dx);
  if (!dir) return true;
  if (style === 'hop') return hopAlong(ledge, goal, g);
  if (style === 'none') return blinkTo(ledge, goal, g);
  const own = ability(style)?.walk;                           // its own way of walking (a penguin's waddle)
  if (own) return own(ledge, toX, g, { stayTurned });
  const p = me.pose, rolls = style === 'roll', profile = style === 'profile', flies = style === 'fly';
  p.eyes = dir < 0 ? 'left' : 'right';
  const speed = (rolls ? 18 : flies ? 14 : profile ? 11 : 12) * me.s * (me.hurry ? 2 : 1)   // hurry: running away
    * (me.design.moves?.pace ?? 1);                            // a heavy one takes its time
  if (rolls) { p.legs = 'none'; p.armL = p.armR = 'none'; me.rotAround = 'center'; }
  if (profile) {                                              // turn to face the way it goes, then walk
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    p.legs = 'walk'; p.stride = 0;
  }
  // (By its own size: as it sets off it may still be squashed from a landing, or side-on.)
  const ball = rolls && isRound(me), size = me.shapes.normal, radius = (ball ? size.bh : (size.bw + size.bh) / 2) * me.s / 2;
  let last = clockNow(), legT = 0, legB = false;
  while (Math.abs(goal - dx) > 0.5) {
    await tick(g);
    const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    const stepX = dir * Math.min(Math.abs(goal - dx), speed * dt);
    dx += stepX;
    geo = ledge.geom();
    if (!geo) return false;
    me.x = geo.x1 + dx; me.y = geo.y;
    if (rolls) {                                                // a ball rolls: it turns by the distance covered
      me.rot += stepX / radius;
      if (!ball) me.jump = groundLift(me, me.rot) * me.s;       // (any other shape goes over its corners, none of them into the ground)
      continue;
    }
    if (profile) { p.stride += Math.abs(stepX) / (2.2 * me.s); continue; }   // the legs swing with the distance
    if (flies) { me.bob = Math.round(Math.sin(now / 150) * 0.7 * me.s); continue; }
    legT += dt;
    if (legT > 0.11) { legT = 0; legB = !legB; p.legs = legB ? 'walkB' : 'walkA'; me.bob = legB ? -Math.max(1, Math.round(me.s * 0.4)) : 0; }
  }
  if (rolls) {                                                 // settle upright, then legs and arms come back out
    const r0 = me.rot % (2 * Math.PI), r1 = Math.round(r0 / (2 * Math.PI)) * 2 * Math.PI;
    await animate(220, g, t => { me.rot = r0 + (r1 - r0) * t; if (!ball) me.jump = groundLift(me, me.rot) * me.s; });
    me.rot = 0; me.jump = 0; me.rotAround = 'feet'; p.armL = p.armR = 'side';
  }
  p.legs = 'stand'; p.stride = 0; me.bob = 0; p.eyes = 'center';
  if (profile && !stayTurned) {
    setShape(me, 'normal', 'front');
    await wait(160, g);
    // A long profile may still be turning, especially at a low frame rate.
    if (Math.min(me.x, env.W - me.x) <= me.shapes.side.bw * me.s) while (me.view === 'side' && me.target.view === 'front') await tick(g);
  }
  return true;
}

// Hoppers get along a surface in small hops.
async function hopAlong(ledge, goal, g) {
  const me = g.me, s = me.s;
  let remaining = Infinity;
  for (;;) {
    const geo = ledge.geom();
    if (!geo) return false;
    const left = goal - (me.x - geo.x1);
    if (Math.abs(left) < 0.5 * tripUnit(me)) return true;
    if (!(Math.abs(left) < remaining)) return false;
    remaining = Math.abs(left);
    const to = (me.x - geo.x1) + Math.sign(left) * Math.min(Math.abs(left), 9 * s);   // along the surface
    const ok = await hopTo(() => { const q = ledge.geom(); return q && { x: q.x1 + to, y: q.y }; }, g);
    if (!ok) return false;
  }
}

// One that can't walk goes its own way even for a short move along its surface.
async function blinkTo(ledge, goal, g) {
  const me = g.me, own = readyTravel(me.design).find(w => can(me, w) && ability(w)?.travel);
  if (own) await ownTrip(own, { ledge, dx: goal, rest: 'stand' }, g);
  else { const geo = ledge.geom(); if (!geo) return false; me.x = geo.x1 + goal; }
  return true;
}

// A small jump to target() (read live). The size steps gradually if the destination needs
// a different size (text, inside the search bar). When the place goes away on the way, target() gives null: it lands
// where that was. A companion's own way of hopping gets the last place instead of null.
// ownHop: with the pictures somebody drew for its hop, if there are any (plays.js) and there is room for them. landing: the
// surface it is on from the first frame off the one it leaves. onto: the one where there has to be room as it lands.
function hopToSpot(spot, g, ownHop = false) {
  return hopTo(() => spotPoint(g.me, spot), g, spotScale(g.me, spot), { ownHop, onto: roomIn(spot) });
}
// How high the arc of such a jump is over the straight way there.
export const hopHeight = ({ x, y, s }, end) => clamp(Math.hypot(end.x - x, end.y - y) * 0.3, 3 * s, 14 * s) + Math.max(0, y - end.y) * 0.3;
export async function hopTo(target, g, toScale = g.me.s, { ownHop = false, landing = null, onto = landing } = {}) {
  const me = g.me;
  const player = ownHop ? playsFor(me.design) : null, play = player?.hopHere(me, target(), toScale, onto);
  if (play) return player.hopIn(play, g, frame => hopArc(target, g, toScale, { frame, landing }));
  const own = ability(me.design.moves?.hop)?.hop;   // its own way of hopping ("hop" in its moves: Bit's squishy bounce)
  if (own) {
    let last = target();
    if (!last) return false;
    // Each style takes its own time to spring. Follow the source until
    // the first frame off it (follow in the runtime).
    if (!landing) return own(() => (last = target() || last), g, toScale);
    me.landing = landing;
    try { return await own(() => (last = target() || last), g, toScale); }
    finally { me.landing = null; }
  }
  return hopArc(target, g, toScale, { landing });
}
// A hop into something to ride in (c; inside: true) or out of it. Its front is in front of whoever is in it (c.inside) and behind
// whoever isn't: that changes at the top of the hop, when they're over its rim.
export async function stepOver(g, c, inside, target, toScale) {
  const me = g.me;
  let high = 0;
  await hopTo(() => { if (me.jump < high) c.inside = inside; high = me.jump; return target(); }, g, toScale);
  c.inside = inside;
}
async function hopArc(target, g, toScale, { frame = null, landing = null }) {
  const me = g.me, p = me.pose;
  if (!frame) pulse(me, 'squash');
  await wait(100, g);
  if (landing) me.along = landing;
  const x0 = me.x, y0 = me.y, s0 = me.s;
  let end = target();
  if (!end) return false;
  const dist = Math.hypot(end.x - x0, end.y - y0);
  const height = hopHeight(me, end);
  const dur = clamp(dist * 1.4, 330, 720);
  p.eyes = end.x < x0 - 2 ? 'left' : end.x > x0 + 2 ? 'right' : end.y < y0 ? 'up' : 'down';
  Object.assign(p, { armL: 'up', armR: 'up', legs: 'walkB' });
  if (!frame) setShape(me, 'stretch');
  await animate(dur, g, t => {
    end = target() || end;
    me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
    me.jump = 4 * height * t * (1 - t);
    if (frame) frame(t, Math.sign(end.x - x0) || me.face);
    else if (t > 0.45) setShape(me, 'normal');
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
  });
  me.jump = 0;
  Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
  if (frame) frame.end(); else pulse(me, 'squash');
  await wait(90, g);
  p.eyes = 'center';
  return true;
}

async function followRoute(route, spot, g, ownHop) {
  const me = g.me;
  // Remember each step relative to its ledge, so moving windows don't throw it off.
  const steps = route.map(h => ({ from: alongEdge(h.from), to: alongEdge(h.to), tdx: h.takeoff - h.from.geom().x1, ldx: h.land - h.to.geom().x1 }));
  for (const st of steps) {
    const ga = st.from.geom();
    if (!ga) return false;
    const ok = await movingOn(me, st.from, async from => {
      if (!(await walk(from, ga.x1 + st.tdx, g))) return false;
      await wait(rand(60, 180), g);
      if (!st.to.geom()) return false;
      return hopTo(() => { const gb = st.to.geom(); return gb && { x: gb.x1 + st.ldx, y: gb.y }; }, g, spotScale(me, { ledge: st.to }), { ownHop, landing: st.to });
    });
    if (!ok) return false;
  }
  const pt = spotPoint(me, spot);
  return pt ? walkOn(baseOf(spot), pt.x, g) : false;
}

// ---------- falling (dropped, or the surface went away) ----------
// The spot under it on a surface it lands on (surfaceBelow with landsOn): its own x, or the nearest to
// it that keeps its margin from the ends (the middle of a floor too short for that); a seat's one place.
export function spotUnder(me, { ledge, g }, rest = 'stand', x = me.x) {
  const s = spotScale(me, { ledge }), half = Math.min(marginOn(me, g, s), (g.x2 - g.x1) / 2);
  return { ledge, dx: (seatX(me, g, s) ?? clamp(x, ...restOnScreen(me, s, g.x1 + half, g.x2 - half, half))) - g.x1, rest };
}

// How it comes to rest on what it falls onto (one that floats hovers there).
const restOn = (me, ledge) => (ledge === FLOOR || airborne(me.design) ? 'stand' : chance(0.7) ? 'sit' : 'stand');

// How it comes down from high up: a way of its own that goes down, else a flier's own way, else the parachute.
// `falling`: it is in the air already. Then none of its own, as many of those go up first.
export function wayDown(me, falling = false) {
  const ways = falling ? [] : readyTravel(me.design).filter(way => can(me, way));
  return ways.find(way => ability(way)?.down) ?? (/^(fly|none)$/.test(walkStyle(me.design)) && ways.find(way => ability(way)?.travel) || (can(me, 'parachute') ? 'parachute' : 'fall'));
}

// `dropped`: it was let go of. What was aimed at is what is nearest to its feet: a surface across its
// body, between its head and its feet, if that is nearer than the next one below. Then it gets up onto it.
// `byHand`: by the person, who may also put it where it covers something (`byHand` in world.js). There it stays (me.put).
// `pace`: how fast it goes down as this begins (screen pixels a second). `thrown`: it is thrown off what it was on
// ({ away, up, turns }: tumble), turned as it is just then around its middle. `inLeap`: out of a jump of its own ({ on, pace }: noteLeap in the
// runtime), straight back onto its feet, with no way down of its own and no parachute, and onto what it jumped from (homeOf). One that is `out` of an
// animation with things in it (scenes.js) is found on the companion itself (me.inLeap), whoever lets it down: it stands, too, wherever that is, and
// where what it was on is gone it falls, from high up with its parachute if it uses one, and never goes up first.
export async function fallDown(g, { dropped = false, byHand = false, inLeap = null, pace = inLeap?.pace ?? 0, thrown = null } = {}) {
  const me = g.me, s = me.s, ledges = byHand ? discoverLedges({ byHand }) : ledgesFor(me);
  if (!import.meta.companionsEmbed && !inLeap && !dropped && !thrown && !me.anchor && me.inLeap?.out) { inLeap = me.inLeap; pace = Math.max(pace, inLeap.pace); }
  // (Who is on something already comes down on that again, also where a window covers it by now. A person puts nobody there.)
  // (A line that is only a guess takes just who is let go as `near` to it as the host says.)
  const aimedAt = l => l.near === undefined || Math.abs(l.geom().y - me.y) <= l.near;
  const lands = l => aimedAt(l) && (byHand ? goesByHand : landsOn)(me, l) && (takes(me, l, me.x) || (!byHand && Math.abs(l.geom().y - me.y) <= 3));
  const home = homeOf(inLeap?.on, me.x, me.y);
  if (!home) me.put = null;
  let to = home ?? surfaceBelow(me.x, me.y + 1, ledges, undefined, lands);
  const across = dropped && surfaceAcross(me.x, me.y - (me.shape.bh + me.shape.leg) * s, me.y, ledges, undefined, lands);
  if (across && me.y - across.g.y < Math.abs(to.g.y - me.y)) to = across;
  if (byHand && (to.ledge.byHand || !landsOn(me, to.ledge))) me.put = to.ledge;
  let spot = spotUnder(me, to, inLeap ? 'stand' : restOn(me, to.ledge));
  const gg = to.g, x = gg.x1 + spot.dx;
  me.moving = true; me.dest = spot; me.anchor = null;
  const h = gg.y - me.y;
  // A long fall: a flier (or one that can't walk) goes its own way down; the others open a
  // parachute, if they use it. One with its own way down (the baby dragon fluttering) takes it for
  // any fall that isn't tiny.
  const long = wayDown(me, !import.meta.companionsEmbed && inLeap?.out);
  // A window can vanish during entry. Any remaining descent stays quiet too.
  const entry = !import.meta.companionsEmbed && trips?.quiet(me) && doing(me)?.id === 'enter';
  const way = thrown ? 'thrown' : (inLeap && (import.meta.companionsEmbed || home || !inLeap.out)) || entry ? 'fall' : h > (ability(long)?.down ? 4 : 30) * s ? long : 'fall';
  if (h > 1 || thrown) { spot = await comeDown(way, spot, g, undefined, { x, y: gg.y }, { pace, thrown, inLeap }); if (!spot) return; }
  else if (h < -1) {                                         // up onto it
    const x0 = me.x, y0 = me.y;
    await animate(120, g, t => { const end = spotPoint(me, spot) || { x, y: gg.y }; me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t); });
  }
  arrive(me, spot);
}

// What somebody jumped from, as long as it is there and under it: it comes down on that again, whatever that is (a line of text catches nobody
// else, a place may be one that a person chose for it), and past everything in between.
function homeOf(on, x, feet) {
  const g = on && on.kind !== 'top' ? on.geom() : null;
  return g && x >= g.x1 && x <= g.x2 && g.y >= feet - 1 ? { ledge: on, g } : null;
}

// ---------- landing on what is there ----------
// The world goes on while one comes down: a window is dragged in under it, the one it was going to is closed, a Dock slides up from below. So
// until its feet are on something, `me.fall` says how it falls, and fallOn looks every frame where that ends: { g, own, spot, x, at, from, first, seen, feet, last, down, cut, pace, thrown, on }
//   spot   where its way was told to go. While nothing has changed, `me.dest` is the same object; then that is where it ends now
//   x      where it comes down (screen): straight below, or as far beside that as it keeps from the ends of what it lands on
//   own    it is one of its own ways, which works out for itself how it gets to `spot`. That may not jump, or it would, so it is at `at` ({ x, y }),
//          which goes to where the fall ends now at a pace of its own (GLIDE); and where its feet meet something before that, the way is `cut` short.
//          So it is when a way laid out once, as it began, leaps to where that is now, or is `down` on it and goes on past it
//   from   on a trip that it set out on itself, the surface it left (null: none); undefined when it just fell
//   first, seen   the surfaces as it began and at the last look (surface -> geometry); feet, side, last: how high its feet were at that look, how far right, and when
//   pace, thrown, inLeap  how fast it goes down as it begins, how it was thrown off, and the jump it falls out of (fallDown). `on`: a throw that is over in the air: it falls on from there at that pace
const GLIDE = 60, LEAP = 1000, ASIDE = 400;                    // its pixels per second

// Comes down to a place that was at `last` ({ x, y }) a moment ago, and may be gone since: it falls on from there then. Gives where the caller lets it
// rest (the same object when nothing came in between), or null when it rests somewhere else already.
async function comeDown(way, goal, g, from, last, { pace = 0, thrown = null, inLeap = null } = {}) {
  const me = g.me, spot = me.dest = { ...goal }, own = !FALLS[way], at = spotPoint(me, spot) ?? last, seen = edgesNow(me);
  const fall = me.fall = { g, own, spot, x: at.x, at, from, first: seen, seen, feet: me.y - me.jump, side: me.x, last: clockNow(), down: false, cut: false, pace, thrown, inLeap, on: null };
  try {
    if (own) await ownTrip(way, spot, stoppable(g, () => fall.cut), from);
    else await FALLS[way](spot, g);
  } catch (e) {
    if (!fall.cut || !isCurrent(g)) throw e;
    clearProps(me);                                            // (as for one that is interrupted: settle in the runtime)
    Object.assign(me, { y: me.y - me.jump, jump: 0, bob: 0, sink: 0, chute: 0, alpha: 1 });
    resetPose(me); setShape(me, 'normal', 'front');
  } finally { if (me.fall === fall) me.fall = null; }
  // A trip that turned into a fall still lands normally. Its caller can't go on at the old goal.
  const interrupted = from !== undefined && fall.from === undefined;
  if (!fall.cut && fall.on === null && (me.dest === spot || !me.dest)) {
    if (!interrupted) return spot.ledge === goal.ledge && spot.dx === goal.dx ? goal : spot;
    arrive(me, spot);
  } else {
    const there = spotPoint(me, me.dest);
    if (!there || there.y - me.y > 1) await fallDown(g, { pace: fall.on ?? 0 });   // (it came to where something was, or it was thrown)
    else { if (fall.cut) await touchDown(g); arrive(me, me.dest); }
  }
  if (interrupted) throw new Cancelled();
  return null;
}
// (With the one a person puts it on, or that it was going to; no other that is by hand only catches it.)
const edgesNow = me => new Map(ledgesFor(me, { again: false }).map(l => [l, l.geom()]));

// Whether its place on a surface is gone: the surface, or the part it is on. (A wall to lean on can be gone for a moment while a window is
// resized: the surface below it counts then.) And whether a surface is so high up that its whole body wouldn't show there any more.
export const placeGone = (me, spot) => !(spot.rest === 'lean' ? baseOf(spot).geom() : spotPoint(me, spot));
export const tooHighUp = (me, ledge) => ledge.kind !== 'air' && !clearsTop(me, ledge);
// Whether the surface takes somebody there, whoever or whatever brings it down on it: a place that a window covers catches nobody, also where somebody
// rests in it (surfaceBelow counts that one, for whoever is on it already), and none does where most of its body would be behind windows (cover.js),
// there or, near an end, where it moves in to from there (spotUnder).
function landingX(me, ledge, g, x) {
  if (!showsAt(ledge, x, g.y + 1) || hiddenOn(me, ledge, x)) return null;
  const at = g.x1 + spotUnder(me, { ledge, g }, 'stand', x).dx;
  return at !== x && hiddenOn(me, ledge, at) ? null : at;
}
const takes = (me, ledge, x) => landingX(me, ledge, ledge.geom(), x) != null;
export const hopStop = me => (ledge, g, x) => landsOn(me, ledge) ? landingX(me, ledge, g, x) : null;
export const catches = (me, ledge, x) => landsOn(me, ledge) && takes(me, ledge, x);
// The surface under a point that a move of its own lets it down on (surfaceBelow), by the same rule. `ok(ledge)`: what else it has to be.
export const groundFor = (me, x, y, ok = () => true) => surfaceBelow(x, y, undefined, undefined, l => ok(l) && !hiddenOn(me, l, x));

// Every frame of a fall, before anything moves or is drawn (follow in the runtime). It ends on the highest surface it can land on that is below its
// feet, or was at the last look: one that comes up from below faster than it falls catches it. On a trip only what has moved since it set out
// does (`trips`: false when nothing does): it goes past everything else, as it meant to.
export function fallOn(me, now, trips = true) {
  const fall = me.fall;
  if (!fall || !me.dest || fall.g.n !== me.gen || fall.cut || (fall.from !== undefined && !trips)) return;
  const { own, spot, seen: was, first } = fall, feet = me.y - me.jump, shows = me.alpha > 0 && me.sink < 1, cut = (y, x = me.x) => { fall.cut = true; Object.assign(me, { x, y, jump: 0 }); };
  if (fall.down) { const on = spotPoint(me, spot); if (on && feet > on.y + 2) cut(on.y); return; }
  // (The line a person dropped it on may be told by another name since: it stays the one it may land on.)
  const aimed = me.put && baseOf(me.dest), at0 = aimed && was.get(aimed);
  if (at0 && !aimed.geom()) me.put = sameLine(aimed, fall.x, at0.y) ?? me.put;
  const seen = edgesNow(me);
  const went = me.s * Math.min(0.1, (now - fall.last) / 1000), step = GLIDE * went, { feet: high, side } = fall, leaps = shows && feet - high > LEAP * went, near = (a, b) => a + clamp(b - a, -step, step);
  // (Where a trip was going is gone, or too high up now: from here on it just falls.)
  if (fall.from !== undefined && ((shows && placeGone(me, me.dest)) || tooHighUp(me, baseOf(me.dest)))) { fall.from = undefined; fall.x = me.x; }
  const trip = fall.from !== undefined, target = baseOf(me.dest), moved = (a, b) => !b || a.x1 !== b.x1 || a.y !== b.y;
  // (Out of a jump it is on its way home. Only what comes in between meanwhile catches it, as on a trip.)
  const home = homeOf(fall.inLeap?.on, fall.x, Math.min(feet, was.get(fall.inLeap?.on)?.y ?? Infinity));
  let to = surfaceBelow(trip ? me.x : fall.x, 0, [...seen.keys()], windowList(), l => {
    const g = seen.get(l);
    return (g.y >= feet - 1 || was.get(l)?.y >= fall.feet - 1) && (!trip || (l.ownerId !== fall.from?.ownerId && l !== target && moved(g, first.get(l))))
      && (!home || moved(g, first.get(l))) && catches(me, l, trip ? me.x : fall.x);
  });
  if (home && home.g.y <= to.g.y) to = home;
  const { y } = to.g, meets = shows && y <= feet;
  Object.assign(fall, { seen, last: now, feet: shows ? feet : Infinity, side: shows ? me.x : NaN });   // (while it is out of sight it goes through things)
  if (trip && !(meets && to.ledge !== FLOOR)) return;
  // (Down where it was going, its way goes on as it likes: a slide skids on to a place further along.)
  if (own && me.dest === spot && to.ledge === target && y === fall.at.y && shows && me.y >= y - 1 && me.jump < 4 * me.s) { me.fall = null; return; }
  const end = to.ledge === target && spotPoint(me, me.dest);
  if (trip || !end || Math.abs(end.x - fall.x) > 0.5) {
    me.dest = spotUnder(me, to, to.ledge === target ? me.dest.rest : !import.meta.companionsEmbed && fall.inLeap?.out ? 'stand' : restOn(me, to.ledge), trip ? me.x : fall.x);
    fall.x = to.g.x1 + me.dest.dx; fall.from = undefined;
  } else if (y !== fall.at.y && me.dest === spot) me.dest = { ...spot };
  if (!own) { if (meets) { me.y = y; me.jump = 0; } return; }
  if (me.dest !== spot) {
    const at = fall.at = { x: near(fall.at.x, fall.x), y: near(fall.at.y, y) }, g = { ...to.g, x1: Math.min(to.g.x1, at.x), x2: Math.max(to.g.x2, at.x), y: at.y };   // (as wide as its way there)
    Object.assign(spot, { rest: me.dest.rest, base: undefined, dx: at.x - g.x1, ledge: Object.assign(Object.create(to.ledge), { geom: () => g }) });
  }
  // (One laid out as it began, a slide: at its end it would leap to where its place is by now, down or to the side.)
  if (leaps || (shows && me.dest !== spot && Math.abs(me.x - side) > ASIDE * went)) return cut(high, side);
  const down = shows && feet >= fall.at.y - 1;
  if (Math.abs(fall.at.y - y) <= 1) {                          // it comes down as on any place, and that is as it does it then
    if (down) { fall.down = true; Object.assign(spot, me.dest); me.dest = spot; if (feet > y + 2) cut(y); }
  } else if (meets || down) cut(meets ? y : me.y - me.jump);
}

// Just falling, until its feet are on what is there. (me.slowly: a page has it fall more slowly, web/slow-fall.js, which says then how far
// on it is, and how it looks.)
export const PULL = 300;                                              // its pixels per second, every second
async function drop(spot, g) {
  const me = g.me, p = me.pose, s = me.s, y0 = me.y, t0 = clockNow(), half = PULL / 2 * s, { pace } = me.fall;
  Object.assign(p, { legs: 'spread', armL: 'up', armR: 'up', eyes: 'wide' });
  for (let last = 0, end = spotPoint(me, me.dest); me.y < end.y;) {
    await tick(g);
    const t = (me.slowly?.ms(t0) ?? clockNow() - t0) / 1000 / (g.tempo ?? 1), left = (Math.sqrt(pace * pace + 4 * half * Math.max(0, end.y - y0)) - pace) / (2 * half) - last;
    end = goesTo(me) || end;
    if (left > 0) me.x += clamp((end.x - me.x) * Math.min(1, (t - last) / left), -120 * s * (t - last), 120 * s * (t - last));
    me.y = Math.min(end.y, y0 + pace * t + half * t * t);
    last = t;
    me.slowly?.shows(left);
  }
  me.slowly?.shows(0);
  await touchDown(g);
}

// Its feet are on it: a squash, and over to its place there, if it was caught beside that.
export async function touchDown(g, ms = 160, dust = true, also = () => {}) {
  const me = g.me, x0 = me.x;
  me.fall = null;
  pulse(me, 'squash');
  if (dust) fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 320);
  await animate(ms, g, t => { const end = goesTo(me); if (end) { me.x = lerp(x0, end.x, t); me.y = end.y; } also(t); });
}
// Where it comes down now, or null: that is gone, or nobody wants it to go anywhere any more.
export const goesTo = me => me.dest && spotPoint(me, me.dest);
// The ways that only end where fallOn says. (All others are somebody's own.)
const FALLS = { fall: drop, thrown: (spot, g) => tumble(spot, g), parachute: (spot, g) => WAYS.parachute(spot, g) };

export const WAYS = {
  jetpack: jetpackTo, ...(!import.meta.companionsEmbed && { jetpackOld: jetpackOldTo }),
  parachute: parachuteTo, hook: hookTo, wormhole: wormholeTo,
  hop: (spot, g) => hopToSpot(spot, g),
  skywindows: async (spot, g, start) => { if (!(await skyWindowsTo(spot, g, start))) await WAYS[substitute(g, 'hop', spot)](spot, g); },   // (too close for it: a hop)
};
