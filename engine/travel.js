// Getting around. Short trips are walks and small hops along a route of nearby surfaces.
// Long trips use the general ways (see catalog.js): a jetpack, a grappling hook, a wormhole, a row
// of sky windows (skywindows.js) or, going down, a parachute. (The first jetpack is kept for comparison.)

import { clockNow } from './clock.js';
import { env, clamp, rand, chance, lerp, easeInOut, easeOut, tick, wait, animate, weighted, still } from './core.js';
import { arrive, baseOf, setShape, pulse, applyRest, spotPoint, spotScale, fits, landsOn, marginOn, onScreen, seatX, resetPose, handPoint, takesPlace, cast, groundLift, isRound } from './companion.js';
import { planRoute, surfaceBelow, surfaceAcross, FLOOR, floorY, windowList, visibleOn } from './world.js';
import { props, gunMuzzle } from './stage.js';
import { WORMHOLE_COLORS } from './props.js';
import * as fx from './particles.js';
import { hooks } from './hooks.js';
import { can, walkStyle, ownTravel, airborne } from './catalog.js';
import { ability } from './abilities.js';
import { playsFor } from './plays-here.js';
import { skyWindowsTo, skyBusy, skyReady } from './skywindows.js';

export { arrive, baseOf } from './companion.js';

// ---------- the main entry ----------
// A seat (a surface with `at`: the end of a line of text) holds one companion, right at its end,
// and nobody goes where it doesn't fit (`room`). A trip there that an ability chose itself is pinned
// to the seat, or doesn't happen when the seat is someone else's or too low: it stays where it is.
function allowed(me, spot) {
  const l = spot.ledge, g = spot.rest !== 'lean' && l !== FLOOR && l.geom?.();
  if (!g) return spot;
  if (!fits(me, l)) return null;
  const x = seatX(me, g, spotScale(me, { ledge: l }));
  if (x == null) return spot;
  const mine = o => (o.anchor && baseOf(o.anchor) === l) || (o.dest && baseOf(o.dest) === l);
  if (cast.some(o => o !== me && takesPlace(o) && mine(o))) return null;
  return { ...spot, dx: x - g.x1 };
}

// Goes to a spot. When it returns, the companion is there, or it never set off (the spot isn't there or isn't free). If
// the spot goes away meanwhile, the move ends there and it falls (follow in runtime/index.js): this doesn't return then.
export async function travelTo(spot, g, how) {
  still(g);
  const me = g.me;
  if (spot) spot = allowed(me, spot);
  if (!spot || !spotPoint(me, spot)) return;
  const from = me.anchor;
  me.dest = spot; me.moving = true; me.anchor = null;
  const wasSitting = me.pose.sit;
  resetPose(me); setShape(me, 'normal', 'front');
  if (wasSitting) await wait(160, g);               // stand up first
  const target = baseOf(spot), start = from ? baseOf(from) : null;
  // Inside the search bar it first hops back up onto the bar.
  const sg = start?.geom();
  if (sg && Math.abs(sg.y - me.y) > 2) await hopTo(() => { const q = start.geom(); return q && { x: clamp(me.x, q.x1, q.x2), y: q.y }; }, g, Math.min(env.S, sg.s ?? env.S));
  // Where it was going can go away meanwhile (a page scrolled it off): it stays where it is.
  // (Looked up once for all that follows here: planning a route can look at the page anew, and it's gone after that.)
  const goal = spotPoint(me, spot);
  if (!goal) { await fallDown(g); return; }
  let way = how;
  if (!way) {
    if (start && start.id === target.id) way = 'walk';
    else {
      const route = start && start.kind !== 'chair' && start.kind !== 'caret' ? planRoute(start, target, env.S) : null;
      way = route && route.length <= 4 ? { route } : longWay(me, goal);
    }
  }
  // A companion that can't walk goes its own way for everything; a flier flies instead of
  // hopping from surface to surface.
  const style = walkStyle(me.design), own = ownTravel(me.design).find(w => can(me, w) && ability(w)?.travel);
  if (own && ((style === 'none' && (way === 'walk' || way === 'hop')) || ((style === 'none' || style === 'fly') && way.route))) way = own;
  let ok = true;
  if (way === 'walk') ok = await walkOn(target, spotPoint(me, spot)?.x ?? me.x, g);
  else if (way.route) ok = await followRoute(way.route, spot, g);
  else if (WAYS[way]) await WAYS[way](spot, g, start);
  else if (ability(way)?.travel) await ownTrip(way, spot, g, start);
  else await WAYS.hop(spot, g, start);
  if (!ok) { await fallDown(g); return; }
  // A spot below its surface (inside the search bar) takes a last small hop down.
  const pt = spotPoint(me, spot);
  if (pt && Math.abs(pt.y - me.y) > 2) await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
  arrive(me, spot);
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
const GENERAL_WAYS = {
  up: [['jetpack', 6], ['hook', 3], ['wormhole', 2], ['skywindows', 2]],
  down: [['parachute', 4], ['hook', 2], ['wormhole', 1.5], ['skywindows', 1.5], ['jetpack', 1]],
  across: [['jetpack', 4], ['hook', 3], ['wormhole', 2], ['skywindows', 2]],
};
// The general way up (or down) it would most likely take: the first it uses (or that `ok` allows).
export const generalWay = (me, dir, ok = way => can(me, way)) => GENERAL_WAYS[dir].find(([way]) => ok(way))?.[0];

// How to get somewhere far: one of the ways this companion may use (see catalog.js): its own
// ways (flying, burrowing, swinging) and the general ones, weighted by where the spot is. With
// none of them allowed it just hops there.
function longWay(me, goal) {
  const s = me.s, dy = goal.y - me.y, dist = Math.hypot(goal.x - me.x, dy);
  if (dist < 26 * s && dy > -12 * s && walkStyle(me.design) !== 'none') return 'hop';
  const opts = [...GENERAL_WAYS[dy < -12 * s ? 'up' : dy > 26 * s ? 'down' : 'across']];
  // Its own ways, except one that only goes down (the baby dragon fluttering) or up when it isn't going
  // there. One that comes only now and then says how likely it is next to the usual 6 ("often").
  for (const way of ownTravel(me.design)) {
    const own = ability(way);
    if (own?.travel && (!own.down || dy > 26 * s) && (!own.up || dy < -12 * s)) opts.push([way, own.often ?? 6]);
  }
  const usable = opts.filter(([way]) => can(me, way));
  // While someone else's sky windows are open it takes another way, if it has one.
  const others = usable.filter(([way]) => way !== 'skywindows'), pick = from => weighted(from, o => o[1])?.[0] || 'hop';
  const way = pick(skyBusy(me) && others.length ? others : usable);
  // (Where they come later: another way until they are here.)
  return way !== 'skywindows' || skyReady() ? way : pick(others);
}

// A way that only goes down (the baby dragon fluttering), asked to go up, takes the general way up
// it uses most, or jumps.
export async function upInstead(spot, g, from) {
  const up = generalWay(g.me, 'up');
  if (up) await WAYS[up](spot, g, from); else await hopTo(() => spotPoint(g.me, spot), g, spotScale(g.me, spot));
}

// ---------- walking and hopping ----------
// A move along a surface, or a hop onto one, with me.along saying which. A host's surface can rise so
// close to the top of the screen meanwhile that nobody can be up there: the runtime looks every frame
// (follow), at this as at where it is going (me.dest), and lets it fall before it is carried up.
async function movingOn(me, ledge, move) {
  const before = me.along;
  me.along = ledge;
  try { return await move(); } finally { me.along = before; }
}

// How it walks along a surface depends on its walk style (see catalog.js): Clawd and the app
// companions shuffle sideways facing you, animals and figures with a side view turn and walk in
// profile with their legs swinging, rollers roll, fliers glide, hoppers hop, and one that can't walk
// goes its own way.
// style: a walk style to use instead of its design's (its own way of walking can walk an engine
// style with something of its own added: Persephone's flowers), and instead of a walk somebody drew
// for it (plays.js), which comes before all of these.
// stayTurned: it doesn't turn back to face you.
export const walkOn = (ledge, toX, g, options) => movingOn(g.me, ledge, () => walk(ledge, toX, g, options));
async function walk(ledge, toX, g, { stayTurned = false, style } = {}) {
  const me = g.me, plays = style ? null : playsFor(me.design), play = plays?.playNow(me, 'walk');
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
  if (profile && !stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
  return true;
}

// Hoppers get along a surface in small hops.
async function hopAlong(ledge, goal, g) {
  const me = g.me, s = me.s;
  for (let guard = 0; guard < 60; guard++) {
    const geo = ledge.geom();
    if (!geo) return false;
    const left = goal - (me.x - geo.x1);
    if (Math.abs(left) < 0.5) return true;
    const to = (me.x - geo.x1) + Math.sign(left) * Math.min(Math.abs(left), 9 * s);   // along the surface
    const ok = await hopTo(() => { const q = ledge.geom(); return q && { x: q.x1 + to, y: q.y }; }, g);
    if (!ok) return false;
  }
  return true;
}

// One that can't walk goes its own way even for a short move along its surface.
async function blinkTo(ledge, goal, g) {
  const me = g.me, own = ownTravel(me.design).find(w => ability(w)?.travel);
  if (own) await ownTrip(own, { ledge, dx: goal, rest: 'stand' }, g);
  else { const geo = ledge.geom(); if (!geo) return false; me.x = geo.x1 + goal; }
  return true;
}

// A small jump to target() (read live). The size steps gradually if the destination needs
// a different size (text, inside the search bar). When the place goes away on the way, target() gives null: it lands
// where that was. A companion's own way of hopping gets the last place instead of null.
export async function hopTo(target, g, toScale = g.me.s) {
  const me = g.me;
  const own = ability(me.design.moves?.hop)?.hop;   // its own way of hopping ("hop" in its moves: Bit's squishy bounce)
  if (own) {
    let last = target();
    return last ? own(() => (last = target() || last), g, toScale) : false;
  }
  const p = me.pose;
  pulse(me, 'squash'); await wait(100, g);
  const x0 = me.x, y0 = me.y, s0 = me.s;
  let end = target();
  if (!end) return false;
  const dist = Math.hypot(end.x - x0, end.y - y0);
  const height = clamp(dist * 0.3, 3 * s0, 14 * s0) + Math.max(0, y0 - end.y) * 0.3;
  const dur = clamp(dist * 1.4, 330, 720);
  p.eyes = end.x < x0 - 2 ? 'left' : end.x > x0 + 2 ? 'right' : end.y < y0 ? 'up' : 'down';
  Object.assign(p, { armL: 'up', armR: 'up', legs: 'walkB' });
  setShape(me, 'stretch');
  await animate(dur, g, t => {
    end = target() || end;
    me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
    me.jump = 4 * height * t * (1 - t);
    if (t > 0.45) setShape(me, 'normal');
    me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
  });
  me.jump = 0;
  Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
  pulse(me, 'squash'); await wait(90, g);
  p.eyes = 'center';
  return true;
}

async function followRoute(route, spot, g) {
  const me = g.me;
  // Remember each step relative to its ledge, so moving windows don't throw it off.
  const steps = route.map(h => ({ from: h.from, to: h.to, tdx: h.takeoff - h.from.geom().x1, ldx: h.land - h.to.geom().x1 }));
  for (const st of steps) {
    const ga = st.from.geom();
    if (!ga || !(await walkOn(st.from, ga.x1 + st.tdx, g))) return false;
    await wait(rand(60, 180), g);
    const to = st.to.geom();
    if (!to) return false;
    const ok = await movingOn(me, st.to, () => hopTo(() => { const gb = st.to.geom(); return gb ? { x: gb.x1 + st.ldx, y: gb.y } : null; }, g, Math.min(env.S, to.s ?? env.S)));
    if (!ok) return false;
  }
  const pt = spotPoint(me, spot);
  return pt ? walkOn(baseOf(spot), pt.x, g) : false;
}

// ---------- falling (dropped, or the surface went away) ----------
// The spot under it on a surface it lands on (surfaceBelow with landsOn): its own x, or the nearest to
// it that keeps its margin from the ends (the middle of a floor too short for that); a seat's one place.
export function spotUnder(me, { ledge, g }, rest = 'stand') {
  const s = spotScale(me, { ledge }), half = Math.min(marginOn(me, g, s), (g.x2 - g.x1) / 2);
  return { ledge, dx: (seatX(me, g, s) ?? clamp(me.x, ...onScreen(me, s, g.x1 + half, g.x2 - half))) - g.x1, rest };
}

// `dropped`: the person let go of it. What they aimed at is what is nearest to its feet: a surface
// across its body, between its head and its feet, if that is nearer than the next one below. Then it
// gets up onto it.
export async function fallDown(g, { dropped = false } = {}) {
  const me = g.me, s = me.s, lands = l => landsOn(me, l);
  let to = surfaceBelow(me.x, me.y + 1, undefined, undefined, lands);
  const across = dropped && surfaceAcross(me.x, me.y - (me.shape.bh + me.shape.leg) * s, me.y, lands);
  if (across && me.y - across.g.y < Math.abs(to.g.y - me.y)) to = across;
  const gg = to.g, spot = spotUnder(me, to, to.ledge === FLOOR || airborne(me.design) ? 'stand' : chance(0.7) ? 'sit' : 'stand');   // (one that floats hovers there)
  const x = gg.x1 + spot.dx;
  me.moving = true; me.dest = spot; me.anchor = null;
  const h = gg.y - me.y;
  // A long fall: a flier (or one that can't walk) goes its own way down; the others open a
  // parachute, if they use it. One with its own way down (the baby dragon fluttering) takes it for
  // any fall that isn't tiny.
  const own = ownTravel(me.design).find(w => can(me, w) && ability(w)?.travel);
  const down = ownTravel(me.design).find(w => can(me, w) && ability(w)?.down);
  const style = walkStyle(me.design);
  if (h > 4 * s && down) await ownTrip(down, spot, g);
  else if (h > 30 * s && own && (style === 'fly' || style === 'none')) await ownTrip(own, spot, g);
  else if (h > 30 * s && can(me, 'parachute')) await WAYS.parachute(spot, g);
  else if (h > 1) {
    const p = me.pose;
    Object.assign(p, { legs: 'spread', armL: 'up', armR: 'up', eyes: 'wide' });
    const x0 = me.x, y0 = me.y, G = 300 * s;
    const T = Math.sqrt(2 * h / G) * 1000;
    await animate(T, g, t => { const end = spotPoint(me, spot) || { x, y: gg.y }; me.x = lerp(x0, end.x, t); me.y = y0 + (end.y - y0) * t * t; });
    pulse(me, 'squash');
    fx.burst(me.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 6, 5, 0, 320);
    await wait(160, g);
  } else if (h < -1) {                                       // up onto it
    const x0 = me.x, y0 = me.y;
    await animate(120, g, t => { const end = spotPoint(me, spot) || { x, y: gg.y }; me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t); });
  }
  arrive(me, spot);
}

// ---------- flying ----------
// Up to a cruising height above both ends, then down onto the target.
function flightPath(x0, y0, end, t, s) {
  const peak = Math.min(y0, end.y) - 10 * s;
  const x = lerp(x0, end.x, easeInOut(t));
  const y = t < 0.6 ? lerp(y0, peak, easeOut(t / 0.6)) : lerp(peak, end.y, easeInOut((t - 0.6) / 0.4));
  return { x, y };
}

export async function jetpackTo(spot, g) {
  const me = g.me;
  const s = me.s, p = me.pose;
  let end = spotPoint(me, spot);
  if (!end) return;
  const dir = Math.sign(end.x - me.x) || 1;
  setShape(me, 'side', 'side', dir);
  await wait(300, g);
  p.pack = 'jetNew'; fx.puff(me.x - dir * 4 * s, me.y - 3 * s, s);
  await wait(200, g);
  p.flame = 1; await wait(380, g);                   // the engine sputters
  p.flame = 3;
  const x0 = me.x, y0 = me.y;
  end = spotPoint(me, spot) || end;
  const dur = clamp(Math.hypot(end.x - x0, end.y - y0) / (34 * s), 1.6, 3.8) * 1000;
  const t0 = clockNow();
  for (;;) {
    await tick(g);
    const now = clockNow(), t = Math.min(1, (now - t0) / dur);
    end = spotPoint(me, spot) || end;
    const pt = flightPath(x0, y0, end, t, s);
    me.x = pt.x; me.y = pt.y;
    p.flame = t > 0.8 ? 2 : 3;
    me.bob = Math.round(Math.sin(now / 90));
    if (t >= 1) break;
  }
  me.bob = 0;
  p.flame = 1;
  pulse(me, 'sideSquash');
  await wait(260, g);
  p.flame = 0; fx.puff(me.x - dir * 4 * s, me.y - 3 * s, s);
  await wait(200, g);
  p.pack = null;
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

// The first jetpack, unchanged, for comparing.
export async function jetpackOldTo(spot, g) {
  const me = g.me;
  const s = me.s, p = me.pose;
  setShape(me, 'normal', 'front');
  fx.puff(me.x, me.y - 3 * s, s);
  Object.assign(p, { pack: 'jetOld', flame: 1, eyes: 'up' });
  await wait(380, g);
  Object.assign(p, { flying: true, flame: 3 });
  const x0 = me.x, y0 = me.y;
  let end = spotPoint(me, spot) || { x: x0, y: y0 };
  const dur = clamp(Math.hypot(end.x - x0, end.y - y0) / 230, 0.9, 2.6) * 1000;
  const t0 = clockNow();
  let lastX = x0;
  for (;;) {
    await tick(g);
    const now = clockNow(), t = Math.min(1, (now - t0) / dur);
    end = spotPoint(me, spot) || end;
    const peak = Math.min(y0, end.y) - 46;
    me.x = lerp(x0, end.x, easeInOut(t));
    me.y = t < 0.72 ? lerp(y0, peak, easeInOut(t / 0.72)) : lerp(peak, end.y, easeInOut((t - 0.72) / 0.28));
    me.bob = Math.round(Math.sin(now / 90));
    const vx = me.x - lastX; lastX = me.x;
    p.tilt = vx > 0.6 ? 1 : vx < -0.6 ? -1 : 0;
    p.eyes = p.tilt > 0 ? 'right' : p.tilt < 0 ? 'left' : 'up';
    p.flame = t > 0.8 ? 2 : 3;
    if (t >= 1) break;
  }
  me.bob = 0;
  Object.assign(p, { tilt: 0, flame: 1, flying: false });
  await wait(330, g);
  fx.puff(me.x, me.y - 3 * s, s);
  Object.assign(p, { flame: 0, pack: null, eyes: 'center' });
}

// ---------- coming down ----------
export async function parachuteTo(spot, g) {
  const me = g.me;
  const p = me.pose, s = me.s;
  let end = spotPoint(me, spot) || { x: me.x, y: me.y };
  setShape(me, 'normal', 'front');
  Object.assign(p, { legs: 'spread', armL: 'up', armR: 'up', eyes: 'wide' });   // jump off: a moment of free fall
  const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || 1;
  const t0 = clockNow();
  for (;;) {
    await tick(g);
    const ts = (clockNow() - t0) / 1000;
    end = spotPoint(me, spot) || end;
    me.x = x0 + dir * Math.min(ts * 14 * s, Math.abs(end.x - x0) * 0.25);
    me.y = Math.min(end.y, y0 - 12 * s * ts + 84 * s * ts * ts);
    if (ts > 0.6 || me.y >= end.y) break;
  }
  const opened = clockNow();
  let baseX = me.x, last = opened;
  const hs = Math.max(12 * s, Math.abs(end.x - baseX) / Math.max(0.6, (end.y - me.y) / (19 * s)));
  while (me.y < end.y - 0.5) {
    await tick(g);
    const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    end = spotPoint(me, spot) || end;
    me.chute = Math.min(1, (now - opened) / 240);
    if (me.chute >= 1 && p.legs === 'spread') Object.assign(p, { legs: 'stand', eyes: 'center' });
    me.y = Math.min(end.y, me.y + (me.chute < 1 ? 32 : 19) * s * dt);
    baseX += clamp(end.x - baseX, -hs * dt, hs * dt);
    const sway = Math.sin(now / 420) * 2.2 * s * me.chute * clamp((end.y - me.y) / 40, 0, 1);
    me.x = baseX + sway;
  }
  me.x = end.x; me.y = end.y;
  pulse(me, 'squash');
  await wait(110, g);
  await animate(260, g, t => { me.chute = 1 - t; });
  me.chute = 0;
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
}

// ---------- room beside it ----------
// Room for a wormhole, `half` wide each way of its middle and `tall` high, on the ledge next to
// where the companion will stand, with open space above it (nothing covering it).
function siteBeside(ledge, nearX, s, half, tall, prefer) {
  const geo = ledge.geom();
  if (!geo) return null;
  const wins = windowList();
  for (const dir of [prefer, -prefer]) {
    const cx = nearX + dir * (half + 8 * s);
    if (cx - half < geo.x1 + 2 || cx + half > geo.x2 - 2) continue;
    if (geo.y - tall < 4) continue;
    const clear = [-half + 2, 0, half - 2].every(dx => visibleOn(ledge, cx + dx, geo.y, s, wins) && visibleOn(ledge, cx + dx, geo.y - (tall * 3) / 5, s, wins));
    if (clear) return { x: cx, y: geo.y, dx: cx - geo.x1, dir };
  }
  return null;
}

// ---------- grappling hook ----------
// A little black gun shoots a hook on a rope at the spot. It bites, the rope snaps taut and
// reels the companion over: it swings in under the edge like a pendulum on a shortening rope,
// past and back, and climbs up. Going down, the rope lowers it down to the hook instead. The
// gun, rope and hook are one prop (see drawHook in stage.js).
const turnTo = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;   // an angle, the short way round
const DUST = ['#EDE7DF', '#D8CFC2'];

export async function hookTo(spot, g) {
  const me = g.me, p = me.pose, s = me.s;
  let end = spotPoint(me, spot);
  if (!end) return;
  if (Math.hypot(end.x - me.x, end.y - me.y) < 16 * s) return WAYS.hop(spot, g);   // too close for it
  setShape(me, 'normal', 'front');
  const target = () => (end = spotPoint(me, spot) || end);   // where the hook bites, following its window
  const dir = Math.sign(end.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', armKey = 'arm' + arm, otherKey = dir > 0 ? 'armL' : 'armR';
  const down = end.y > me.y + 8 * s;
  const gun = { kind: 'hook', owner: me, of: me, arm, aim: dir > 0 ? 0 : Math.PI, target, hook: null, sag: 0, loaded: true };
  // Out comes the gun, and it takes aim.
  Object.assign(p, { [armKey]: 'hold', eyes: down ? 'down' : end.y < me.y - 10 * s ? 'up' : dir > 0 ? 'right' : 'left' });
  props.add(gun);
  const h0 = handPoint(me, arm);
  fx.burst(h0.x, h0.y, s, DUST, 5, 4, 0, 260);
  await wait(260, g);
  const aimAt = () => { const h = handPoint(me, arm), t = target(); return Math.atan2(t.y - h.y, t.x - h.x); };
  if (aimAt() < -0.6 && aimAt() > 0.6 - Math.PI) p[armKey] = 'reach';   // raised, for a spot up high
  const a0 = gun.aim;
  await animate(220, g, t => { gun.aim = turnTo(a0, aimAt(), easeOut(t)); });
  gun.aim = null;                                           // from now on it points at the hook
  await wait(160, g);
  // Fire: the gun kicks, and the hook flies with the rope paying out loose behind it.
  const from = gunMuzzle(gun);
  gun.loaded = false; gun.kick = clockNow();
  fx.burst(from.x, from.y, s, ['#FFFFFF', '#E9E2D8'], 5, 5, 0, 220);
  const dist = Math.hypot(end.x - from.x, end.y - from.y), lift = Math.min(dist * 0.12, 10 * s);
  await animate(clamp(dist / (170 * s), 0.22, 0.6) * 1000, g, t => {
    const to = target(), x = lerp(from.x, to.x, t), y = lerp(from.y, to.y, t) - Math.sin(Math.PI * t) * lift;
    gun.hook = { x, y, angle: Math.atan2(to.y - from.y - Math.cos(Math.PI * t) * Math.PI * lift, to.x - from.x) };
    gun.sag = 0.12 * Math.hypot(x - from.x, y - from.y);
  });
  // It bites with a clink, and the rope snaps taut.
  const bite = target(), sag0 = gun.sag, onHook = () => { const at = target(); gun.hook = { ...gun.hook, x: at.x, y: at.y }; };
  fx.burst(bite.x, bite.y, s, ['#FFFFFF', '#FFE38A', '#D7DCE3'], 7, 7, 0, 280);
  fx.star(bite.x, bite.y - 2 * s, 380);
  if (!down) {                                             // it grabs on with both hands, ready to be yanked up
    Object.assign(p, { armL: 'up', armR: 'up', legs: 'spread', eyes: 'up' });
    setShape(me, 'stretch');
    me.rotAround = 'top';
  }
  await animate(150, g, t => { gun.sag = sag0 * (1 - t) * (1 - t); onHook(); });
  gun.sag = 0;
  if (down) {
    // Lowered down to it: a hop off, out and down along the rope, and a soft landing on the hook.
    Object.assign(p, { ...(!(me.look.design || me.design).body.arms?.only && { [otherKey]: 'up' }), legs: 'spread' });   // (one arm has the gun)
    pulse(me, 'squash'); await wait(90, g);
    setShape(me, 'stretch');
    me.rotAround = 'center';
    const x0 = me.x, y0 = me.y;
    await animate(clamp(Math.hypot(end.x - x0, end.y - y0) / (60 * s), 0.7, 1.4) * 1000, g, t => {
      const at = target();
      me.x = lerp(x0, at.x, easeOut(t));
      me.y = lerp(y0, at.y, t * t) - Math.sin(Math.PI * Math.min(1, t * 1.6)) * 6 * s * (1 - t);
      me.rot = -dir * 0.3 * Math.sin(Math.PI * t);         // leaning back against the rope
      onHook();
    });
    me.rot = 0; me.rotAround = 'feet';
    setShape(me, 'normal');
    pulse(me, 'squash');
    fx.burst(me.x, me.y, s, DUST, 6, 5, 0, 320);
    Object.assign(p, { [otherKey]: 'side', legs: 'stand', eyes: 'center' });
    await reelIn(gun, g);
  } else {
    // Reeled in: yanked up along the rope, it swings in under the hook, past it and back, and
    // hangs there from the gun, its body tilted along the rope.
    const h = handPoint(me, arm), x0 = h.x - end.x, y0 = h.y - end.y;
    const th0 = Math.atan2(x0, y0), r0 = Math.hypot(x0, y0), r1 = 9 * s;   // r1: the gun just under the hook
    const swing = u => Math.exp(-3.2 * u) * (Math.cos(6.35 * u) + 0.5 * Math.sin(6.35 * u));   // 1 to 0: in, a fifth past, back
    await animate(clamp(r0 / (55 * s), 0.9, 1.6) * 1000 + 300, g, u => {
      const at = target(), th = th0 * swing(u);            // the rope's angle, from straight down
      const r = r1 + (r0 - r1) * (1 - easeOut(Math.min(1, u / 0.75)));   // the rope, reeling in
      me.rot = clamp(-th * 0.85, -0.6, 0.6) * Math.min(1, u / 0.12);
      const hand = handPoint(me, arm);
      me.x += at.x + r * Math.sin(th) - hand.x;
      me.y = Math.min(me.y + at.y + r * Math.cos(th) - hand.y, floorY());   // never through the floor
      onHook();
    });
    // It lets go (the hook zips back into the gun) and pulls itself up there.
    const rot0 = me.rot;
    await reelIn(gun, g, t => { me.rot = rot0 * (1 - t); });
    me.rot = 0; me.rotAround = 'feet';
    gun.aim = dir > 0 ? -0.5 : Math.PI + 0.5;
    await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
  }
  // The gun goes away.
  await wait(200, g);
  const h1 = handPoint(me, arm);
  fx.burst(h1.x, h1.y, s, DUST, 5, 4, 0, 260);
  props.delete(gun);
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
}

// The hook lets go and zips back into the gun along its rope; also(t) runs alongside.
async function reelIn(gun, g, also = () => {}) {
  const hook = gun.hook;
  await animate(140, g, t => {
    const m = gunMuzzle(gun);
    gun.hook = { ...hook, x: lerp(hook.x, m.x, t), y: lerp(hook.y, m.y, t) };
    also(t);
  });
  gun.hook = null; gun.loaded = true;
}

// ---------- wormhole ----------
// It throws a glowing disc that springs open into a swirling wormhole beside it, and a matching
// one opens at the destination. It steps in and spins away into the swirl, spins out of the
// other one while the first closes, steps out, and that one closes too.
const easeOutBack = t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;   // overshoots a little, then settles

// A wormhole a little taller than the companion and wide enough for it (see wormholePixels).
function wormholeSize(me) {
  const sh = me.shapes.normal, tall = sh.bh + sh.leg;
  const w = clamp(Math.round(Math.max(tall * 0.6, sh.bw * 0.75)), 7, 17);
  return { w, h: clamp(Math.round(Math.max(tall + 4, w * 1.4)), 12, 26) };
}

// It springs open out of its disc in a burst of sparkles; shut() folds it back into the disc,
// which vanishes in a twinkle.
async function openWormhole(hole, g) {
  fx.burst(hole.x, hole.y - 2 * hole.s, hole.s, WORMHOLE_COLORS, 10, 8, 0, 420);
  await animate(520, g, t => { hole.open = easeOutBack(t); });
}
function shut(hole) {
  const x = hole.x, y = hole.y - 2 * hole.s;
  fx.star(x, y, 420);
  fx.burst(x, y, hole.s, WORMHOLE_COLORS, 12, 9, 0, 420);
  props.delete(hole);
}

// Where its two ends go for a trip from the ledge it's on to a spot ({ here, there }), each null
// where there's no room for one.
export function wormholeEnds(me, spot, fromLedge = me.anchor && baseOf(me.anchor)) {
  const goal = spotPoint(me, spot), { w, h } = wormholeSize(me), half = Math.ceil(w / 2) * me.s, tall = (h + 1) * me.s;
  const site = (ledge, x) => siteBeside(ledge, x, me.s, half, tall, x < env.W / 2 ? 1 : -1);
  return { here: fromLedge ? site(fromLedge, me.x) : null, there: goal ? site(baseOf(spot), goal.x) : null };
}

export async function wormholeTo(spot, g, fromLedge) {
  const me = g.me, p = me.pose, s = me.s, { w, h } = wormholeSize(me);
  const { here, there } = wormholeEnds(me, spot, fromLedge);
  if (!here || !there) return jetpackTo(spot, g);     // no room for one: fly instead
  setShape(me, 'normal', 'front');
  const dir = here.dir, arm = dir > 0 ? 'R' : 'L', armKey = 'arm' + arm;
  const hole = (site, ledge) => ({ kind: 'wormhole', owner: me, ledge, dx: site.dx, x: site.x, y: site.y, s, w, h, open: 0, disc: null, seed: rand(0, 99) });
  const entry = hole(here, fromLedge), exit = hole(there, baseOf(spot));
  // Out comes the disc, and it's thrown to where the wormhole goes.
  Object.assign(p, { holdArm: arm, hold: 'disc', [armKey]: 'hold', eyes: dir > 0 ? 'right' : 'left' });
  await wait(380, g);
  p[armKey] = 'up'; await wait(200, g);              // wind up
  p[armKey] = 'reach'; p.hold = null;
  const from = handPoint(me, arm);
  props.add(entry);
  await animate(380, g, t => { entry.disc = { x: lerp(from.x, entry.x, t), y: lerp(from.y, entry.y - 2 * s, t) - Math.sin(Math.PI * t) * 8 * s }; });
  entry.disc = null;
  p[armKey] = 'side';
  // It springs open, and a matching one opens over there.
  await openWormhole(entry, g);
  props.add(exit);
  await openWormhole(exit, g);
  await wait(250, g);
  // In it goes, pulled up into the middle of the swirl, spinning away.
  await walkOn(fromLedge, entry.x, g);
  const lift = Math.max(0, ((h - me.shape.bh - me.shape.leg) / 2) * s);   // up to the swirl's middle
  p.eyes = 'wide';
  me.rotAround = 'center';
  const y0 = me.y;
  await animate(620, g, t => { me.y = y0 - lift * easeOut(t); me.rot = dir * 3 * Math.PI * t * t; me.alpha = 1 - t * t; });
  me.alpha = 0;
  // Out of the other one it spins, while the first one closes behind it.
  me.s = spotScale(me, spot);
  await animate(620, g, t => {
    const k = 1 - t;
    me.x = exit.x; me.y = exit.y - lift * k * k;
    me.rot = -dir * 3 * Math.PI * k * k; me.alpha = 1 - k * k;
    entry.open = 1 - t * t;
  });
  shut(entry);
  me.rot = 0; me.rotAround = 'feet'; me.alpha = 1;
  pulse(me, 'squash'); p.eyes = 'center';
  await wait(220, g);
  // It steps out to the spot, and that one closes too.
  const pt = spotPoint(me, spot);
  if (pt) await walkOn(baseOf(spot), pt.x, g);
  await animate(320, g, t => { exit.open = 1 - t * t; });
  shut(exit);
}

export const WAYS = {
  jetpack: jetpackTo, jetpackOld: jetpackOldTo, parachute: parachuteTo, hook: hookTo, wormhole: wormholeTo,
  hop: (spot, g) => hopTo(() => spotPoint(g.me, spot), g, spotScale(g.me, spot)),
  skywindows: async (spot, g, start) => { if (!(await skyWindowsTo(spot, g, start))) await WAYS.hop(spot, g); },   // (too close for it: a hop)
};
