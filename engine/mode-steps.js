// Far places in Ambient. A place too far for one trip becomes the companion's goal, and it gets there in steps (steps.js): it walks
// a little, makes a short trip to something nearer, rests, and goes on. One goal at a time on the whole screen. The way is worked
// out anew before each step, from where everything is by then, so a window may move or close meanwhile.
import { ability } from './abilities.js';
import { can, ownTravel, walkStyle } from './catalog.js';
import { clockNow } from './clock.js';
import { env, rand, still, wait, weighted } from './core.js';
import { baseOf, cast } from './companion.js';
import { findSpots, lookAround } from './acts.js';
import { discoverLedges, FLOOR, newName } from './world.js';
import { allowed, travelTo, waysFor } from './travel.js';
import { modeOf } from './modes.js';
import { row, sizeOf } from './mode-rules.js';
import { isPlayName } from './plays-here.js';
import { highJump } from './abilities/highjump.js';
import { inSteps } from './steps.js';
import { glance, lasts, noWayTo, roomier } from './spread.js';

// Its own ways that are small enough for a short trip here: little moves beside its body, without a burst or a flash. (Measured,
// with one friend at most.) Whoever has none goes the quiet way one of its abilities has for this (`calm`), or jumps.
const SMALL = new Set(`alwayssideways antennacopter arrowflight babyflight batflight batlift beeline bigjump bitstream bloomring bonehop bootsfirst bound
  bunnyhop burrow capdive catleap cornertrip craneflight crossroads curlroll desertwind dipaway dotpop dustdrift emptylist facedown firedash
  fishleap flitahead foldplane foxfirewarp goatleap gorgonwings grinlast gustride henflap kobanslide leafboat nekoleap nethops newtswim
  oldonerise owlflight owlform pegasusflight petalcarpet pigeonwings pogo postage pronk pumpkinroll quantumtunnel rabbithole rightangles
  rocketfeet sandstream scramble shadowpool sixfeetunder snowdive snowroll somersault sootpuff soundwave starfloat steamroll stickclimb stiffhop
  stringclimb swim tailcopter talaria throwsitself transfer trunkrun typeover vanish waft wallrun waxlift windstride wingflight woolcloud zoomies
  bitcascade blockdrop capchute catfall chaindrop driftdown drip eaglelift flipdown flitter flutter flutterdown paperfall propeller rosefall
  shelldrop sled slide soulfall springcoil starfall stringdrop twirldown umbrelladrift`.split(/\s+/));
// Whether a way of its own is one it goes here.
export function smallWay(id) { return SMALL.has(id) || !!ability(id)?.calm; }
const calm = id => ({ name: id, go: (spot, g, from) => ability(id).calm(spot, g, from) });
const jump = () => ({ name: 'hop', go: (spot, g) => highJump(g, spot) });
// The quiet way there is for everybody, however far it is: the one an ability of its own has for this, or the jump.
export function quietWay(me) {
  const id = ownTravel(me.design).find(id => can(me, id) && ability(id)?.calm);
  return id ? calm(id) : jump();
}

const LONGEST = 5 * 60000, MOST = 16;       // a goal is given up after so long, or so many steps
const MARGIN = 14;                          // from the ends of a surface, and beside what it goes up at (its pixels)
let goal = null;                            // { me, ledge, dx, rest, since, steps, on, x, until, up }

// (Functions, not constants: this file and mode-trips.js load each other, whichever comes first.)
export function takesSteps(me) { return !!row(modeOf(me))?.travel.steps; }
// Whose goal counts just now, if anybody's.
function holder() {
  const me = goal?.me;
  if (me && !(takesSteps(me) && newName(goal).ledge.geom() && cast.includes(me) && !me.atHome && !me.held && !me.sleeping && clockNow() - goal.since < LONGEST && goal.steps < MOST)) goal = null;
  return goal?.me ?? null;
}
export function taken() { return holder() !== null; }
// Whether it is on its way somewhere: still where its last step ended. (A person put it somewhere else, it fell, or something took
// it along: then that is over.)
export function underway(me) {
  if (holder() !== me || !me.anchor) return false;
  const here = baseOf(newName(me.anchor));
  if (here.id === baseOf(newName(goal.on)).id && Math.abs(me.x - goal.x) <= 60 * env.unit) return true;
  // (The window it stands on moved, and took it along.)
  if (here.id === baseOf(newName(goal.on)).id && Math.abs(me.anchor.dx - goal.on.dx) <= 60 * env.unit) return true;
  goal = null;
  return false;
}
// How long it rests after a step: until then, once (0: as long as ever).
export function breath(me) {
  if (!goal?.until || !underway(me)) return 0;
  const { until } = goal;
  goal.until = 0;
  return until;
}

// Whether one that has to get up from the floor waits: somebody else is in the middle of a step. And whose goal there is: that
// one is on its way already.
export function waits(me) { return holder() !== null && goal.me !== me && goal.me.moving; }
export function onItsWay(me) { return holder() === me; }

// Somewhere far becomes its goal, and it makes the first step. False where somebody else has one, or there is no way. `first`: it
// has to get up there, anywhere on it, so somebody who only rests between two steps stays where it is for it.
export async function setOut(g, spot, first = false) {
  const { me } = g;
  if (!me.anchor || !spot || holder() && goal.me !== me && !(first && !goal.me.moving)) return false;
  goal = { me, ledge: baseOf(spot), dx: spot.dx, rest: spot.rest === 'lean' ? 'stand' : spot.rest, since: clockNow(), steps: 0, until: 0, up: first };
  here(me);
  return step(g);
}
// (As one of the things its life has for it: somewhere with more room, if there is any. spread.js. Who takes no steps goes there in one
// trip, by its own ways, and waits for nobody's goal.)
export function pull(me) { return me.anchor && !(takesSteps(me) && taken()) ? roomier(me) : null; }
export async function far(g, { spot }) {
  const steps = takesSteps(g.me);
  if (steps ? await setOut(g, spot) : await travelTo(spot, g, undefined, true, 'room') === 'there') return;
  noWayTo(spot);
  await (steps ? glance : lookAround)(g);
}
function here(me) { goal.on = me.anchor; goal.x = me.x; }

export async function step(g) {
  const { me } = g, mine = goal;
  if (!underway(me)) return false;
  for (let more = true; more;) {
    const leg = nextStep(me);
    if (!leg) { goal = null; break; }
    mine.steps++;
    const answer = await travelTo(leg.spot, g, undefined, false, 'step');
    still(g);
    if (holder() !== me || goal !== mine) return answer === 'there';       // (another mode meanwhile, say)
    if (answer !== 'there') { goal = null; break; }
    here(me);
    if (leg.last) { goal = null; return true; }
    // Where it goes up from it only takes a breath. The rest comes where it has got to.
    more = leg.by === 'walk' && nextStep(me)?.by === 'trip';
    if (more) await wait(420, g);
    if (holder() !== me || goal !== mine) return true;
  }
  if (goal !== mine) return false;
  mine.until = clockNow() + rand(3000, 5000);
  return true;
}

// Its next step from here: the first one on the way that gets it anywhere, onto a real free place there.
function nextStep(me) {
  const unit = env.unit, margin = MARGIN * env.S, out = new Set(), only = new Map(), from = { id: baseOf(newName(me.anchor)).id, x: me.x };
  const end = newName(goal), to = baseOf(end).geom();
  if (!to) return null;
  const place = (id, x) => {
    const ledge = id === FLOOR.id ? FLOOR : ledges.find(l => l.id === id), y = ledge?.geom()?.y;
    if (y === undefined) return null;
    // (Closer to the others only where it has to get up there.)
    for (const apart of goal.up ? [undefined, 8] : [undefined]) {
      const [found] = findSpots(me, { near: { x, y }, filter: l => l.id === id, apart, standing: true, lean: false });
      if (found) return found;
    }
    return null;
  };
  // (A window that has only just opened is nobody's way, unless it has to get up there.)
  const ledges = discoverLedges().filter(l => l.kind === 'edge' && (goal.up || lasts(l.geom())) || l.id === baseOf(end).id || l.id === from.id);
  for (let tries = 0; tries < 6; tries++) {
    const surfaces = [FLOOR, ...ledges].filter(l => !out.has(l.id)).map(l => ({ id: l.id, ...l.geom() })).filter(q => q.x2 > q.x1);
    const legs = inSteps(surfaces, from, { id: baseOf(end).id, x: to.x1 + end.dx }, margin, unit, walkStyle(me.design) === 'none', only);
    if (!legs?.length) return null;
    let refused = null, again = false;
    for (const [k, leg] of legs.entries()) {
      const final = k === legs.length - 1, last = final || goal.up && leg.by === 'trip' && leg.id === baseOf(end).id, own = final && allowed(me, { ledge: baseOf(end), dx: end.dx, rest: end.rest });
      const found = place(leg.id, leg.x);
      if (!found) { refused = leg.id; break; }
      // (It can't land there, but farther along: then it may set off somewhere else.)
      if (leg.by === 'trip' && Math.abs(found.x - leg.x) > 40 * unit && !only.has(leg.id)) { only.set(leg.id, found.x); again = true; break; }
      // (A walk that wouldn't get it anywhere: somebody stands there, say. It sets off from here.)
      // (Where it has to get up, also from here if the place to set off from isn't free.)
      if (leg.by === 'walk' && (Math.abs(found.x - me.x) < 12 * unit || goal.up && !last && Math.abs(found.x - leg.x) > 40 * unit)) { if (last) return null; continue; }
      const spot = last && own && Math.abs(found.x - leg.x) < 2 * unit ? own : last ? { ...found.spot, rest: end.rest } : found.spot;
      return { spot, by: leg.by, last };
    }
    if (again) continue;
    if (!refused || refused === from.id || refused === baseOf(end).id) return null;
    out.add(refused);
  }
  return null;
}

// How a step goes: on foot where it can, with a hop or some where that is near, else its own small way, the quiet one of its
// abilities, or a jump. `p`: the path (mode-trips.js). `kept`: what it chose before it stood up, if that is still to be had. Always small, whatever the distance; `near` stays what it is.
export function wayOf(me, p, kept) {
  const as = (way, more) => ({ ...p.measure(way.go ? 'hop' : way), ...(way.go && { way, name: way.name }), size: 'small', step: true, ...more });
  if (kept?.route && p.measure(kept)?.near) return as(kept);
  const same = p.ground === 'walk';
  if (p.ground && p.actual(p.ground) === p.ground && p.style !== 'none') {
    const choice = p.measure(p.ground);
    if (choice && (same || choice.near)) return as(p.ground);
  }
  const ways = waysFor(me, p.dy, p.spot, p.start).filter(([id]) => can(me, id)), own = ways.filter(([id]) => ability(id)?.travel && (smallWay(id) || isPlayName(id) && sizeOf(me, { id }) === 'small'));
  // Down it goes the way it comes down, if it has one.
  const down = p.dy > 26 * me.s, falls = down ? own.filter(([id]) => ability(id).down) : [];
  const name = kept?.name ?? kept, [id] = own.find(([id]) => id === name) ?? weighted(falls.length ? falls : own, o => o[1]) ?? (down ? ways.find(([id]) => id === 'parachute') : null) ?? [];
  return as(!id ? jump() : ability(id)?.calm ? calm(id) : id);
}
