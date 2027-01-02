// Travel in Ambient and Relaxed. A refusal still has the original pose and
// anchor. Once a trip starts, losing the goal ends the run even for scripts
// that catch the cancellation and wait only on the other participants.
import { Cancelled, still, isCurrent, env, clockNow, tick } from './core.js';
import { modeOf, screenMode } from './modes.js';
import { sizeOf, row, louder, spreads } from './mode-rules.js';
import { doing } from './records.js';
import { ability } from './abilities.js';
import { can, walkStyle, readyTravel, forEveryone } from './catalog.js';
import { hooks } from './hooks.js';
import { arrive, bodyAt, spotPoint, spotScale, baseOf, cast } from './companion.js';
import { FLOOR, newName, floorStretches, castleLeft, planRoute } from './world.js';
import { allowed, fallDown, hopStop, waysFor, openSky, wormholeEnds, travelTo } from './travel.js';
import { findSpots } from './acts.js';
import { freeBeside } from './apart.js';
import { coversOn, showsWholeAt, unseen } from './cover.js';
import { isPlayName } from './plays-here.js';
import { breath, far, onItsWay, pull, quietWay, setOut, step, takesSteps, underway, waits, wayOf } from './mode-steps.js';
import { glance, watch } from './spread.js';

function quiet(me, purpose) {
  const travel = row(modeOf(me))?.travel;
  return travel && (travel.limit !== 'big' || purpose === 'crossing');
}

// Geometry and drawing sizes are already in canvas pixels. Compare and
// report screen distances in points, independently of the host's density.
const points = length => length / env.unit;
const nearby = (distance, hops = 0) => distance <= 120 && hops <= 4;
const place = (me, spot) => allowed(me, newName(spot), newName);

const active = new WeakMap();
const calmly = me => row(modeOf(me))?.travel.limit === 'small';
function recolor(me) {
  const trip = active.get(me);
  if (!trip || !calmly(me)) return true;
  if (trip.colors.used) return false;
  return trip.colors.used = true;
}

// A trip of its own choice: somewhere (life), or to where there is more room (room: spread.js).
const ofItsOwn = purpose => purpose === 'life' || purpose === 'room';
function context(g, how, purpose, furniture, outer) {
  const { me } = g, { travel } = row(modeOf(me)) ?? {}, record = doing(me);
  const parent = outer && isCurrent(outer.g) && outer;
  const check = { g, me, how, purpose, colors: parent?.colors ?? {}, travel };
  if (purpose === 'quiet') return { ...check, rescue: true };
  if (purpose === 'step') return { ...check, step: true, limit: 'small' };
  if (record?.kind === 'crossing' && record.approach) return { ...check, crossing: record, unlimited: true };
  // A visitor can be leaving from inside settle, without a leave record.
  if (furniture || purpose === 'leave' || purpose === 'return' || record?.asked) return { ...check, unlimited: true };
  if (parent) return { ...check, limit: parent.limit, unlimited: parent.unlimited, rescue: parent.rescue };
  for (let r = record; r; r = r.outer) {
    if (['scene', 'leave', 'enter', 'fall'].includes(r.id)) return { ...check, unlimited: true };
    if (['nap', 'bed', 'down'].includes(r.id)) return { ...check, limit: 'small' };
    if (r.id === 'pointer' && travel?.pointer) return { ...check, limit: travel.pointer };
    if (r.size) return { ...check, limit: r.size };
    if (ofItsOwn(purpose) && ['near', 'far', 'shuffle'].includes(r.id)) break;
  }
  // (To where there is more room it goes without another roll: that it is roomier there is what it was chosen for.)
  const room = purpose === 'room';
  return { ...check, life: ofItsOwn(purpose), room, ...(room && { far: true }), limit: purpose === 'down' ? 'small' : travel.limit };
}

// Predict the hop out of a search bar without standing up. A route includes
// every approach, including a hopper's small steps between two landings.
function path(me, spot, from, after, exit, measuring = false) {
  const goal = spotPoint(me, spot), start = from && baseOf(newName(from)), target = baseOf(spot);
  if (!goal) return null;
  const a = start?.geom(), b = target.geom();
  if (!b) return null;
  if (!after && a && points(Math.abs(a.y - me.y)) > 2) {
    const x = Math.max(a.x1, Math.min(me.x, a.x2));
    exit = { x, y: a.y, distance: Math.hypot(x - me.x, a.y - me.y) };
  }
  const x = after ? me.x : exit?.x ?? me.x, y = after ? me.y : exit?.y ?? me.y;
  const dy = goal.y - y, direct = Math.hypot(goal.x - x, dy);
  const style = walkStyle(me.design), same = start?.id === target.id;
  const route = !measuring && !same && a && !['chair', 'caret'].includes(start.kind) && planRoute(start, target, env.S, 4, hopStop(me));
  const short = direct < 26 * me.s && dy > -12 * me.s;
  const own = !measuring && readyTravel(me.design).find(id => can(me, id) && ability(id)?.travel);
  const ground = same ? 'walk' : route ? { route } : short ? 'hop' : null;
  function measure(way) {
    const name = way.route ? 'route' : way;
    let distance = exit?.distance ?? 0, hops = exit ? 1 : 0;
    const steps = length => {
      distance += length;
      if (style === 'hop') hops += Math.ceil(Math.max(0, length - .5 * env.unit) / (9 * me.s));
    };
    if (way.route || way === 'walk') {
      let at = x;
      for (const h of way.route ?? []) {
        const first = h.from.geom(), last = h.to.geom();
        if (!first || !last) return null;
        steps(Math.abs(at - h.takeoff));
        distance += Math.hypot(h.land - h.takeoff, last.y - first.y);
        hops++;
        at = h.land;
      }
      steps(Math.abs(goal.x - at));
      if (points(Math.abs(b.y - goal.y)) > 2) { distance += Math.abs(b.y - goal.y); hops++; }
    } else {
      distance += direct;
      if (way === 'hop') hops++;
    }
    const local = same && ['walk', 'hop'].includes(name) && style !== 'fly' && style !== 'none';
    distance = points(distance);
    const near = local || nearby(distance, hops);
    const small = ['walk', 'hop', 'route'].includes(name) || near && !isPlayName(name) && (style === 'none' && ability(name)?.travel ||
      quiet(me) && ability(name)?.smallTrip?.(me, goal.x - x, dy));
    const size = small ? 'small' : sizeOf(me, { id: name });
    return { way, name, size, distance, hops, near };
  }
  function actual(way) {
    if (way && own && (style === 'none' && ['walk', 'hop'].includes(way) ||
      way.route && (style === 'none' || style === 'fly'))) return own;
    return way;
  }
  return { me, spot, start, exit, direct: points(direct), dy, style, ground, actual, measure };
}

function friends(asker, guest) {
  if (!asker || !calmly(asker) && !calmly(guest) || doing(asker)?.asked) return true;
  if (!asker.anchor || !guest.anchor) return false;
  const p = path(guest, asker.anchor, guest.anchor);
  if (!p) return false;
  const way = p.actual(p.ground) ?? readyTravel(guest.design).find(id => can(guest, id));
  return !!way && !!p.measure(way)?.near;
}

function fits(check, choice) {
  if (!choice) return false;
  if (check.rescue) return true;
  if (louder(choice.size, check.limit)) return false;
  return check.life ? !choice.near || choice.size === 'small' : check.limit !== 'small' || choice.near;
}

// Whoever has ways of its own goes by those, also where a trip has to be: the jetpack is none of them. (As for its switches: onByDefault in catalog.js.)
export const hasOwn = me => readyTravel(me.design).length > 0;
function available(p, rescue) {
  const { me, spot, start, dy } = p;
  return waysFor(me, dy, spot, start).filter(([way]) => {
    if (way === 'skywindows' && !openSky(me)) return false;
    if (way === 'wormhole') {
      const { here, there } = wormholeEnds(me, spot, start);
      if (!here || !there) return false;
    }
    return can(me, way) || rescue && !ability(way)?.travel && !hasOwn(me) && me.does?.[way] !== false &&
      !me.design.moves?.no?.includes(way) && forEveryone(way) !== false;
  });
}

// A trip that has to be takes the first of them that there is: its own small way, its own medium one, a general medium one, the
// others. Instead of a big one of its own it goes the quiet way there is for everybody (mode-steps.js), and so does who has no other.
export const rankOf = (name, size) => ability(name)?.travel ? { small: 1, medium: 2, big: 7 }[size] : size === 'medium' ? 4 : 5;
function quietly(p) {
  const way = quietWay(p.me);
  return { ...p.measure('hop'), way, name: way.name, size: 'small' };
}
function rescueWays(p) {
  const ways = [];
  if (p.ground && p.actual(p.ground) === p.ground && p.style !== 'none') {
    const walk = p.measure(p.ground);
    if (walk) ways.push({ ...walk, rank: 0 });
  }
  for (const [name] of available(p, true)) {
    const choice = p.measure(name), rank = rankOf(name, choice.size);
    if (rank < 7) ways.push({ ...choice, rank });
  }
  ways.push({ ...quietly(p), rank: hasOwn(p.me) ? 3 : 6 });
  return ways.sort((a, b) => a.rank - b.rank);
}

// Out from under the windows that cover it on its own surface: the closest
// place beside them with room for all of it, or none. Null where they leave
// it that room already. Only a few steps are quieter than another way to
// something close, so not any farther.
const ASIDE = 300, GAP = 3;
function besideWindows(me, near, apart) {
  const own = me.anchor && baseOf(me.anchor), y = own?.geom()?.y;
  if (y === undefined) return null;
  const s = spotScale(me, { ledge: own }), body = bodyAt(me, 0, y, s), half = Math.max(body.r, 8 * s);   // (8: where visibleOn looks)
  let free = [[-Infinity, Infinity]];
  for (const w of coversOn(me, own)) {
    if (w.t > y + 1 || w.b <= Math.min(body.t, y - 7 * s)) continue;
    const l = w.l - GAP * env.unit - half, r = w.r + GAP * env.unit + half;
    free = free.flatMap(([a, b]) => [[a, Math.min(b, l)], [Math.max(a, r), b]].filter(([p, q]) => p <= q));
  }
  if (free.some(([a, b]) => me.x >= a && me.x <= b)) return null;
  // All of it also on the screen. (The world has just had a look at its windows: compare.)
  const lo = Math.max(me.x - ASIDE * env.unit, half), hi = Math.min(me.x + ASIDE * env.unit, env.W - half), to = c => Math.abs(c.x - near.x);
  return free.map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)]).filter(([a, b]) => a <= b)
    .flatMap(part => findSpots(me, { near: { x: near.x, y }, filter: l => l.id === own.id, apart, lean: false, standing: true, part, again: false }))
    .sort((a, b) => to(a) - to(b)).slice(0, 1);
}

// One comparison across all places. Keep the alternatives so a recording
// can check a departure against what was open in that very frame.
function compare(me, reason, near = me, skip) {
  const filter = l => reason === 'back' ? l !== FLOOR : reason !== 'aside' || l.id !== (me.anchor && baseOf(me.anchor).id);
  const choices = [];
  for (const apart of [undefined, 8]) {
    // When two overlap, placeAside already found the closest free place
    // on this surface. Only a lost attempt needs another surface.
    const spots = reason === 'over' && !skip ? [{ spot: near }] :
      findSpots(me, { near: reason === 'over' ? me : near ?? me, filter, apart, standing: true });
    // (Any other place of its own surface, farther away or without that room, is for when there is nothing else.)
    const beside = reason === 'moveOn' || reason === 'sight' ? besideWindows(me, near ?? me, apart) : null;
    const last = c => beside && !beside.includes(c) && baseOf(c.spot).id === baseOf(me.anchor).id;
    for (const candidate of beside ? [...spots, ...beside] : spots) {
      const spot = place(me, candidate.spot);
      if (!spot || spot.ledge.id === skip?.ledge.id) continue;
      const p = path(me, spot, me.anchor);
      if (!p || p.direct <= 2 && me.anchor && baseOf(spot) === baseOf(me.anchor)) continue;
      if (reason === 'sight' && !showsWholeAt(me, spot)) continue;
      for (const way of rescueWays(p)) choices.push({ ...way, ...(last(candidate) && { rank: 8 }), spot, direct: p.direct });
    }
    if (choices.length) break;
  }
  choices.sort((a, b) => a.rank - b.rank || a.direct - b.direct);
  return { best: choices[0], choices };
}

async function rescue(g, reason, near) {
  const { me } = g;
  let skip;
  for (let attempt = 0; attempt < 2; attempt++) {
    still(g);
    const { best } = compare(me, reason, near, skip);
    if (!best) break;
    skip = best.spot;
    if (await travelTo(best.spot, g, best.way, false, 'quiet') === 'there' && (reason !== 'sight' || !unseen(me))) return 'there';
  }
  return 'refused';
}

// A window moving while it stands may change the available weights,
// but never buys it another chance.
function ofItsWays(check, p) {
  if (check.rescue) return rescueWays(p)[0];
  const way = p.actual(check.how || p.ground);
  if (way) return p.measure(way);
  const choices = available(p, check.rescue).map(([id, weight]) => ({ ...p.measure(id), weight }));
  const pool = choices.filter(c => fits(check, c));
  if (!pool.length) return null;
  if (pool.length === 1) return pool[0];
  const draw = check.ticket ??= Math.random();
  let at = draw * pool.reduce((sum, c) => sum + c.weight, 0);
  return pool.find(c => (at -= c.weight) <= 0) ?? pool.at(-1);
}
// To where there is more room everybody gets, also whose own ways are all too much here: the quiet way then.
function select(check, p) {
  const choice = ofItsWays(check, p);
  return check.room && !fits(check, choice) ? quietly(p) : choice;
}

function plan(check, spot, from, after = false) {
  if (check.crossing) {
    const { approach, valid } = check.crossing;
    const p = path(check.me, spot, from, after, check.exit, true);
    const choice = p?.measure(approach.way);
    if (!choice || !valid() || louder(choice.size, approach.size)) return false;
    check.exit = p.exit;
    check.choice = choice;
    return true;
  }
  if (check.unlimited) return true;
  const p = path(check.me, spot, from, after, check.exit);
  if (!p) return false;
  if (check.step) {
    check.exit = p.exit;
    check.choice = wayOf(check.me, p, check.choice?.way);
    return true;
  }
  if (check.rescue) {
    const here = spotPoint(check.me, spot);
    if (!here) return false;
    const { x, y } = here;
    const scale = Math.min(env.S, spot.ledge.geom()?.s ?? env.S);
    if (!freeBeside(check.me, { least: 8 })(x, x, y, scale).length) return false;
  }
  check.exit = p.exit;
  const choice = select(check, p);
  if (!fits(check, choice)) return false;
  if (check.rescue && check.how && choice.name !== (check.how.route ? 'route' : check.how.name ?? check.how)) return false;
  if (check.life && !choice.near) {
    check.far ??= check.travel.far > 0 && Math.random() < check.travel.far;
    if (!check.far) return false;
  }
  check.choice = choice;
  return true;
}

// An automatic crossing commits to the approach before anyone stands up.
// Keep the actual route, including the takeoffs, through the handoff to travelTo.
function approach(me, spot) {
  const p = path(me, spot, me.anchor);
  if (!p) return;
  return select({ limit: 'big' }, p) ?? p.measure('hop');
}

function edgeLeg(me, spot, way, from) {
  const start = from && spotPoint(me, from);
  const at = start ? { ...me, ...start } : me;
  return path(at, spot, null, false, null, true)?.measure(way);
}

// The running trip keeps the actual departure, even where nothing limits
// the choice. Measuring an already selected way never draws another.
function note(record, way, spot, from, check, purpose) {
  if (!record || !modeOf(record.asker)) return;
  const me = record.asker;
  const choice = check?.choice?.way === way ? check.choice : path(me, spot, from, false, null, true)?.measure(way);
  if (!choice) return;
  record.trip = { ...choice, rescue: check?.rescue || purpose === 'quiet' };
  const events = screenMode.events;
  if (events && record.revision !== events.revision && !events.beforeWay(record)) throw new Cancelled();
}

function substitute(g, way, spot) {
  const check = active.get(g.me);
  const r = doing(g.me);
  if (check?.crossing || r?.kind === 'crossing') throw new Cancelled();
  if (!check || check.unlimited || !isCurrent(check.g)) {
    if (r?.trip && isCurrent(g)) note(r, way, spot, null, check);
    return way;
  }
  const p = path(g.me, spot, null);
  if (!p) throw new Cancelled();
  // (A step whose way finds that it can't after all: a hop.)
  if (check.step) {
    check.choice = { ...p.measure('hop'), step: true };
    if (r?.trip) note(r, 'hop', spot, null, check);
    return 'hop';
  }
  const options = available(p, check.rescue).map(([id]) => id), general = check.rescue && hasOwn(g.me) ? [] : ['jetpack', 'hook', 'skywindows'];
  for (const id of new Set([...(general.length || ability(way)?.travel ? [way] : []), ...general, 'hop'])) {
    if (id !== 'hop' && !options.includes(id)) continue;
    const choice = p.measure(id);
    if (!fits(check, choice) || check.life && !choice.near && !check.far) continue;
    check.choice = choice;
    if (r?.trip) note(r, id, spot, null, check);
    return id;
  }
  throw new Cancelled();
}

function land(g, spot) {
  still(g);
  const { me } = g;
  const here = place(me, spot);
  const at = here && spotPoint(me, here);
  if (!at || !(points(Math.hypot(me.x - at.x, me.y - at.y)) <= 2)) return;
  arrive(me, here);
  return 'there';
}

async function go(spot, g, how, ownHop, purpose, journey) {
  const { me } = g;
  // Only the seat it just unfolded. Getting to the floor is still a trip.
  const kind = spot?.ledge.kind;
  const onto = how === 'hop' && ['chair', 'bed'].includes(kind) && me[kind]?.owner === me &&
    spot.ledge.id === `${kind}:${me.design.id}`;
  const off = how === 'hop' && ['chair', 'bed'].includes(me.anchor?.ledge.kind) && spot?.ledge === FLOOR;
  const outer = active.get(me), check = context(g, how, purpose, onto || off, outer);
  active.set(me, check);
  let answer;
  try {
    answer = await journey(spot, g, how, ownHop, check);
  } catch (e) {
    // An intercepted descent can already be at rest. A stopped token
    // belongs to whoever stopped it, including a local stop in a chase.
    if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
  } finally {
    if (active.get(me) === check) {
      if (outer && isCurrent(outer.g)) active.set(me, outer);
      else active.delete(me);
    }
  }
  still(g);
  if (answer === 'there') return answer;
  if (check.crossing) throw new Cancelled();
  if (answer === 'refused') {
    if (purpose === 'floor' || purpose === 'down' || purpose === 'step' || ofItsOwn(purpose) && (check.life || check.unlimited)) return answer;
    // Its preferred sleeping place is optional. Only before setting out,
    // with its own ground still there, can it use the no-place fallback.
    if (!onto && !off && me.napState && !me.napState.slept && doing(me)?.id === 'nap' &&
        me.anchor && spotPoint(me, me.anchor)) return answer;
    if (off) await fallDown(g);
  } else if (!me.anchor || !spotPoint(me, me.anchor)) await fallDown(g);
  if (off || purpose === 'return' || check.rescue) return 'refused';
  // Even if settling starts the same impossible trip again, yield a frame.
  // A different command during that frame cuts this token before goOn.
  await tick(g);
  hooks.lostTrip?.(g);
  throw new Cancelled();
}

// The clock belongs to the companion, independent of which script is
// walking it along the floor. A trip away resets it only on arrival.
const floors = new WeakMap();
let climbing;
function off(me) {
  const time = floors.get(me);
  if (time) { time.last = null; time.ready = false; }
}
function floorTime(me, now) {
  const minutes = row(modeOf(me))?.travel.back;
  if (spreads(me)) watch(now);
  if (me.atHome) { floors.delete(me); return; }
  if (!minutes) { off(me); return; }
  const base = me.anchor && baseOf(me.anchor);
  if (base && base !== FLOOR && !['bed', 'chair'].includes(base.kind)) { floors.delete(me); return; }
  const time = floors.get(me) ?? { age: 0, retry: 0, last: now };
  const floor = base === FLOOR || me.along?.id === FLOOR.id ||
    !base && me.dest && baseOf(me.dest) === FLOOR && points(Math.abs(me.y - FLOOR.geom().y)) <= 2;
  if (floor && !me.sleeping && !me.held) time.age += now - (time.last ?? now);
  time.last = now;
  time.ready = base === FLOOR && !me.sleeping && !me.held && now >= time.retry && time.age >= minutes * 60000;
  floors.set(me, time);
}

function due(me) {
  if (!floors.get(me)?.ready || !me.anchor || baseOf(me.anchor) !== FLOOR || climbing && isCurrent(climbing) && cast.includes(climbing.me) || takesSteps(me) && waits(me)) return false;
  let oldest;
  for (const one of cast) {
    const t = floors.get(one);
    if (!t?.ready || onItsWay(one) || !one.idle || one.living !== one.gen || one.lost || !one.anchor || baseOf(one.anchor) !== FLOOR) continue;
    if (!oldest || t.age > floors.get(oldest).age) oldest = one;
  }
  return oldest === me;
}

// Nowhere to go just now: it asks again after a while.
function askAgain(me) {
  const time = floors.get(me);
  if (time) { time.retry = clockNow() + 120000; time.ready = false; }
}

async function back(g) {
  if (takesSteps(g.me)) {
    // To the nearest surface there is a way to. (Its first step; the others are its next things to do.)
    const { me } = g, up = { filter: l => l !== FLOOR, standing: true, lean: false }, far = c => Math.hypot(c.x - me.x, c.y - me.y);
    const places = [undefined, 8].map(apart => findSpots(me, { ...up, apart })).find(list => list.length) ?? [];
    for (const { spot } of places.sort((a, b) => far(a) - far(b)).slice(0, 4)) if (await setOut(g, spot, true)) return;
    askAgain(g.me);
    return;
  }
  climbing = g;
  try {
    if (await rescue(g, 'back') === 'refused') askAgain(g.me);
  } finally { if (climbing === g) climbing = null; }
}

// Check the whole height and width again with today's floor and scale.
// On an unrestricted floor it needs room only on the side it will use.
function room(me, w, dir, tall) {
  const s = env.S, end = me.x + dir * (w + 10) * s, floor = FLOOR.geom();
  return me.anchor?.ledge === FLOOR && points(Math.abs(me.y - floor.y)) <= 2 &&
    floorStretches(Math.max(floor.x1, 12 * s), Math.min(floor.x2, castleLeft() - 12 * s), 0, tall)
      .some(([a, b]) => Math.min(me.x, end) >= a && Math.max(me.x, end) <= b);
}

// Free trips (including a flight past the edge) have no planned choice.
function bumble(me, distance) {
  return calmly(me) && (active.get(me)?.choice?.near ?? nearby(points(distance)));
}

export const trips = { note, quiet, go, land, room, place, plan, calmly: bumble, recolor, substitute, friends, rescue, compare,
  approach, edgeLeg, floorTime, off, due, back, breath, far, glance, pull, spreads, step, takesSteps, underway, onItsWay };
