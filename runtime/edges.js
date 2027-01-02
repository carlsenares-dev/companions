// Leaving and coming in over a screen edge, for hosts with one runtime per screen (the desktop
// app's monitors). Each goes its own way: off the side it walks, rolls, hops, waddles or slides
// along the floor (one that floats flies), off the top it flies up (its own way or
// the jetpack), and off the bottom it hops down. It comes in the same way: along the floor from
// the side, from above it falls and opens its parachute, from below it jumps up onto the floor.
import { doing } from '../engine/records.js';
import { modeOf } from '../engine/modes.js';
import { louder, row } from '../engine/mode-rules.js';
import { trips } from '../engine/mode-trips.js';
import { spotPoint } from '../engine/companion.js';
import { env, clamp, rand, still, Cancelled } from '../engine/core.js';
import { FLOOR, floorY } from '../engine/world.js';
import { travelTo, walkOn, fallDown, hopTo, arrive, ownTrip, WAYS, generalWay } from '../engine/travel.js';
import { can, walkStyle, readyTravel } from '../engine/catalog.js';
import { ability } from '../engine/abilities.js';

export const SIDES = new Set(['left', 'right', 'top', 'bottom']);

const tallOf = me => (Math.max(me.shapes.normal.bh, me.shapes.side.bh) + me.shapes.normal.leg) * me.s;
// How far past the edge its feet must be for all of it to be just out of sight (its widest
// drawing and its arms), so it crosses from one screen to the next without a long gap.
const outside = me => (Math.max(me.shapes.normal.bw, me.shapes.side.bw) / 2 + 2) * me.s;
// A spot just past an edge, for the ways of travel that go to a spot.
const past = (x, y) => ({ ledge: { id: 'edge:past', kind: 'edge', ownerId: null, weight: 0, geom: () => ({ x1: x - 1, x2: x + 1, y }) }, dx: 1, rest: 'stand' });
// Its own way of travelling, if it has one it may use (a flier's flight).
const ownWay = (me, ok = () => true) => readyTravel(me.design).find(w => can(me, w, true) && ability(w)?.travel && ok(ability(w)));

function floorSpot(me, x) {
  const f = FLOOR.geom(), s = me.s;
  const lo = f.x1 + 10 * s, hi = Math.max(lo, f.x2 - 10 * s);
  return { ledge: FLOOR, dx: clamp(x, lo, hi) - f.x1, rest: 'stand' };
}

function moveFree(me) {
  me.anchor = null; me.moving = true; me.dest = null;
}

// Along the floor to x (on or off screen), its own way.
async function along(g, x) {
  const me = g.me;
  if (walkStyle(me.design) !== 'none') return walkOn(FLOOR, x, g, { stayTurned: true });
  const own = ownWay(me);
  if (own) await ownTrip(own, past(x, floorY()), g);
  else me.x = x;
  return true;
}

// A visitor after a Show me, or a companion walking over to the next screen.
export async function leaveSide(g, side) {
  const me = g.me, s = me.s, f = FLOOR.geom();
  const dir = side === 'right' ? 1 : -1;
  if (me.anchor?.ledge !== FLOOR) await travelTo(floorSpot(me, dir > 0 ? f.x2 - 40 * s : f.x1 + 40 * s), g, undefined, false, 'leave');
  moveFree(me);
  if (!await along(g, dir > 0 ? env.W + outside(me) : -outside(me))) throw new Cancelled();
  me.alpha = 0;
}

// Whether it wanders off to another screen by itself, as its mode has it.
const wanders = me => row(modeOf(me)).travel.leaves;

// A monitor crossing is optional. A visitor leaving after a show still
// uses leaveSide directly, without borrowing the monitor's decision.
export function planExit(me, side, away) {
  if (import.meta.companionsModes === false || !modeOf(me)) return {};
  if (!wanders(me)) return null;
  if (away) return { size: 'small' };
  if (!me.anchor || me.inLeap || me.moving) return null;
  const top = side === 'top', bottom = side === 'bottom', right = side === 'right';
  const f = FLOOR.geom(), s = me.s, width = env.W, height = env.H;
  const spot = !top && me.anchor.ledge !== FLOOR && floorSpot(me, bottom ? me.x : right ? f.x2 - 40 * s : f.x1 + 40 * s);
  const approach = spot && trips.approach(me, spot);
  if (spot && !approach) return null;
  const x = spot ? f.x1 + spot.dx : me.x;
  const goal = top ? past(clamp(x, 0, width), -tallOf(me) - 6 * s)
    : bottom ? past(x + (x < width / 2 ? 1 : -1) * 12 * s, height + tallOf(me) + 4 * s)
    : past(right ? width + outside(me) : -outside(me), floorY());
  // A climb can take its own alternative from the ledge it sets out on.
  // The goal above the screen has no wall of its own.
  const up = a => !a.down && (!a.withoutWall || can(me, a.withoutWall));
  const way = top ? (can(me, 'jetpack') && 'jetpack') || ownWay(me, up) || 'hop'
    : bottom ? 'hop' : walkStyle(me.design) === 'none' ? ownWay(me) || 'hop' : 'walk';
  const leg = trips.edgeLeg(me, goal, way, spot);
  if (!leg) return null;
  const size = louder(approach?.size, leg.size) ? approach.size : leg.size;
  const enabled = way => way.route || way === 'walk' || way === 'hop' || can(me, way);
  const valid = () => {
    const floor = FLOOR.geom();
    return width === env.W && height === env.H && floor.x1 === f.x1 && floor.x2 === f.x2 && floor.y === f.y &&
      enabled(way) && (!approach || enabled(approach.way));
  };
  return { size, spot, approach, leg, goal, valid };
}

async function cross(g, plan) {
  const { me } = g, { spot, approach, leg, goal, valid } = plan;
  if (!valid() || !wanders(me)) throw new Cancelled();
  if (spot) {
    Object.assign(doing(me), { approach, valid });
    if (await travelTo(spot, g, approach.way, false, 'crossing') !== 'there') throw new Cancelled();
    still(g);
    if (me.anchor?.ledge !== FLOOR || Math.abs(me.anchor.dx - spot.dx) > 2 * env.unit) throw new Cancelled();
  }
  if (!valid() || !wanders(me)) throw new Cancelled();
  const { way } = leg;
  const actual = trips.edgeLeg(me, goal, way);
  if (!actual || louder(actual.size, leg.size)) throw new Cancelled();
  moveFree(me);
  if (way === 'walk') {
    if (!await walkOn(FLOOR, spotPoint(me, goal).x, g, { stayTurned: true })) throw new Cancelled();
  } else if (way === 'hop') await hopTo(() => spotPoint(me, goal), g);
  else if (WAYS[way]) {
    if (await WAYS[way](goal, g) === false) throw new Cancelled();
  } else await ownTrip(way, goal, g);
  still(g);
  const end = spotPoint(me, goal);
  if (!valid() || !wanders(me) || Math.hypot(me.x - end.x, me.y - end.y) > 2 * env.unit) throw new Cancelled();
  me.alpha = 0;
}

// It goes out of sight over `side`. Resolves once it is gone; throws Cancelled when interrupted.
export async function leaveOver(g, side, plan) {
  if (import.meta.companionsModes !== false && plan?.leg) return cross(g, plan);
  if (side === 'left' || side === 'right') return leaveSide(g, side);
  const me = g.me, s = me.s, f = FLOOR.geom();
  if (side === 'top') {
    const spot = past(clamp(me.x, 0, env.W), -tallOf(me) - 6 * s);
    const up = generalWay(me, 'up', way => can(me, way) && way === 'jetpack');
    const own = ownWay(me, a => !a.down);
    if (up) await WAYS[up](spot, g);
    else if (own) await ownTrip(own, spot, g);
    else await hopTo(() => ({ x: spot.ledge.geom().x1 + 1, y: spot.ledge.geom().y }), g);
  } else {
    if (me.anchor?.ledge !== FLOOR) await travelTo(floorSpot(me, me.x), g, undefined, false, 'leave');
    moveFree(me);
    const x = me.x + (me.x < env.W / 2 ? 1 : -1) * 12 * s;
    await hopTo(() => ({ x, y: env.H + tallOf(me) + 4 * s }), g);
  }
  me.alpha = 0;
}

// Just past `side` (`at` 0..1 along the top or bottom), where it comes in from.
export function placeOutside(me, side, at = 0.5) {
  const s = me.s, x = clamp(at, 0, 1) * env.W;
  if (side === 'left' || side === 'right') { me.x = side === 'left' ? -outside(me) : env.W + outside(me); me.y = floorY(); }
  else if (side === 'top') { me.x = clamp(x, 12 * s, env.W - 12 * s); me.y = -4 * s; }
  else { me.x = clamp(x, 12 * s, env.W - 12 * s); me.y = env.H + tallOf(me) + 4 * s; }
  moveFree(me);
  me.jump = me.bob = 0; me.alpha = 1;
}

async function quietEntry(g, side) {
  const { me } = g;
  if (side === 'top') return fallDown(g);
  const f = FLOOR.geom(), bottom = side === 'bottom';
  const x = bottom ? me.x : side === 'left' ? f.x1 + 12 * me.s : f.x2 - 12 * me.s;
  const spot = floorSpot(me, x);
  if (bottom) await hopTo(() => spotPoint(me, spot), g);
  else if (walkStyle(me.design) !== 'none') await walkOn(FLOOR, f.x1 + spot.dx, g, { stayTurned: true });
  else if (await travelTo(spot, g, undefined, false, 'quiet') === 'there') return;
  arrive(me, floorSpot(me, x));
}

// In over `side` from where placeOutside put it, onto the floor (or, from above, whatever it lands on).
export async function comeIn(g, side) {
  if (import.meta.companionsModes !== false && trips?.quiet(g.me)) return quietEntry(g, side);
  if (modeOf(g.me)) doing(g.me).kind = 'arriving';
  const me = g.me, s = me.s, f = FLOOR.geom();
  moveFree(me);
  if (side === 'top') { await fallDown(g); return; }
  let spot;
  if (side === 'bottom') {
    spot = floorSpot(me, me.x);
    await hopTo(() => ({ x: f.x1 + spot.dx, y: floorY() }), g);
  } else {
    const from = side === 'left' ? f.x1 : f.x2, dir = side === 'left' ? 1 : -1;
    spot = floorSpot(me, from + dir * rand(30, 80) * s);
    await along(g, f.x1 + spot.dx);
  }
  arrive(me, spot);
}
