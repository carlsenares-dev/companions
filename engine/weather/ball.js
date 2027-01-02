// The snowball that a person takes, rolls bigger through the snow and throws. There is one on a page at most, and it is this file's in every
// state it is in; no companion's run ever holds more than an offer of it (offers.js). The numbers are `ball` in snow.js.
//
//   offered   somebody holds it out, or it lies beside their feet: it is where the offer says ({ g: their run's token, at(): the place of its middle,
//             r: how large, ready: it can be taken, units: how much snow it was made of }), until that offer ends. Then whoever made it has it for something
//             else (gives, endings.js), or was interrupted, and it bursts where it is.
//   forming   the person rubbed it out of the snow (rub.js): it rolls together on a heap
//   lying     on an edge or on the floor: it goes along with that. It is the person's, and waits for them; only one that somebody threw back to them (`from`) lies there for a moment, too, and crumbles
//   inHand    it hangs at the pointer, and takes the snow it comes past; also one that wasn't there before, out of a hill (press.js, takes())
//   flying    thrown, let go, or fallen off something
//   rolling   along an edge, slower and slower
//   stuck     it sits on an edge with somebody in it who it has just caught, moves as they move in it (stuck.js), and falls in two when they break out
//
// A large one takes somebody along, up to three, and a middle one can catch somebody (hits.js decides whom, ride.js and stuck.js are about who sits in it). All it knows of that is their seats, and with somebody in there
// it never comes to lie anywhere: it bursts. One that catches somebody grows around them, mostly with snow that is only drawn (its `shell`): nobody gets that ball. It bursts as soon as nobody is in it, and
// leaves what it took for that and its own snow, no more.
//
// One that a companion made gives back just the snow it was made of (`made`), whatever becomes of it, until the person takes it: from then on it is theirs, and like any other.
//
// It is one thing of the runtime's (runtime/README.md, Things that can be grabbed). One that lies has boxes. Before it bursts, falls, crumbles or sinks away by
// itself it has none, and only goes once the host was told so (`going`): a click meant for it never lands on what is behind it. On its way it has none.
//
// How it moves goes by the time since it was let go, in pieces of the same length (`tick`), however many frames that were: the same throw always
// ends in the same place. A piece is shorter than the ball is, so it never skips anything, neither a window's edge nor a companion.
//
// Where windows lie over each other (engine/cover.js) it is behind some of them (`behind`), and drawn cut off there: held out, behind those that whoever has it is behind; where it lies or sits, behind those in front of that edge. Only at the bottom of the
// screen the person's own lies before all of them, where they let go of it. In the hand and on its way it is in front of everything, but for those that it, or whoever got into it, was behind until then, until all of it has been clear of them once (`past`).
// So whoever is in it is behind the same ones: it takes them along (footing.js). It stays on an edge that a window is put in front of, and is there again when that one goes.
//
// x and y are its middle and vx and vy its speed, in page pixels (a second); r is its radius in units.
import { env, clamp, lerp, rand, pick, isCurrent, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { idleIsHeld } from '../companion.js';
import { distanceFrom, meetsRound } from '../clickable.js';
import { pointerAt } from '../pointer.js';
import * as world from '../world.js';
import { boxesLeft, coveredAt, cut, thingBehind } from '../cover.js';
import * as fx from '../particles.js';
import { splat, SNOW } from '../abilities/snowball.js';
import { carries as takesAlong } from '../abilities/footing.js';
import { columnAt, heapOn, take, press, put, putBack, shareOf } from './field.js';
import { columnsUnder, seatOf } from './ground.js';
import { createBallLook, drawnRadius, onPixels, boxesOn } from './balllook.js';
import { drawFeetRow } from './heaps.js';
import { inFrontOf, isHidden, reachInto } from './hidden.js';
import { awayFrom, besideOver, freeNear, isFree } from './room.js';
import { createHalves, movesOf } from './stuck.js';

const FLOOR = 'floor', QUARTER = Math.PI / 2, NONE = [];

// `things`: the runtime's. cast(): everybody on the page. hit(me, ball) says what a companion does about one that touches it: 'through', 'over' (it goes on, with
// a share of its speed less) or 'stop'; each is asked once in a throw. upToNow() brings the field to this moment, before anything of it is changed. thrown(): the person threw it.
// `men`: the snowmen (snowman.js), which it touches and is stopped by as well. stacks(): the person's own ones (stacks.js): a ball that was in their hand (`mine`) stays on one, or becomes one.
export function createBall({ kind, things, cast, hit, men = null, stacks = () => null, upToNow, thrown = () => {} }) {
  const own = kind.ball, { riding, caught, hits: { costs } } = kind, look = createBallLook(kind), halves = createHalves(kind), SECOND = 1000;
  let field = null, ball = null, halvesOn = null;        // (and the surface that the halves of the last one lie on)
  let fresh = false;                                     // the field is at this moment already
  let edges = null;                                      // what it can come down on, in this step
  const boxes = { of: null, x: 0, y: 0, r: 0, top: 0, mark: 0, list: [] }, drawn = { x: 0, y: 0, R: 0, angle: 0, sky: 0, ground: Infinity, twinkles: false, gold: false, shadow: 0, press: 0, crack: 0, splits: 0 };      // (kept: nothing is made in a frame while it lies)

  let clicked = -Infinity;                               // when it was last clicked and not moved since: a second time soon after is meant for what lies behind it, and it gives way

  // (placed: the person let go of it there just now, and may take it right up again.)
  const thing = { id: 'snowball', front: true, get lets() { return ball?.state === 'lying'; }, box: () => besideOver(box()), down, placed: () => ball?.state === 'lying' && ball.left !== null && clockNow() - ball.lies < kind.press.fresh && Math.abs(ball.x - ball.left) < radius() };
  const radius = (r = ball.r) => r * field.S;
  const sky = () => world.ceiling() ?? 0;                // where the screen begins
  const turns = () => !idleIsHeld();

  function begin(state, x, y, r, more) {
    ball = { state, x, y, r, angle: 0, vx: 0, vy: 0, at: clockNow(), rest: 0, offer: null, going: null, hand: null, mine: false, aside: 0,
      made: null,                                        // of how much snow a companion made it (null: it is the person's)
      on: null, lies: 0, sunk: 0,                        // lying: what on (rests), since when, how far it has sunk away
      let: null, from: null, top: y, met: null, left: null,      // on its way: how it was let go ('gently', 'dropped', 'thrown') and by which companion (null: the person), its highest point since, whom it met, and where the person let go of it
      pushed: null, to: null,                            // how it gets on with what pushes it (isStuck), and where it rolls to from a place without room for it (lie)
      behind: NONE, past: NONE,                          // the windows it is behind, by their ids, and those of them it hasn't been clear of on its way
      shell: null, stuck: null, broke: false,            // it caught somebody: what it grows by, where they are stuck in it, and that they broke out
      ...empty(), still: false, shown: { x, down: y + radius(r) }, ...more };
    ball.seat = seatIn(ball);
    things.add(thing);
  }
  function end() { if (ball) { for (const { rider } of inIt(ball)) rider.bare(); ball = null; things.remove(thing); } }
  // It is one of the person's own on the snow from now on (stacks.js).
  function setDown() { ball.put = true; end(); }
  // Before it goes by itself: no click is taken any more, and once the host knows it goes ('fall', 'crumble', 'sink' or 'burst').
  function goes(how) { if (ball.going !== 'crumble') ball.going = how; }

  // ---------- who is in it ----------
  // Its seats: `riders`, everybody who was hit and has yet to get in, or is in there (`since` when): each { rider, since }. A rider (ride.js) is { current(): whether they still do that, reaches(angle, R): how far under the middle of a
  // ball of R pixels they get with the ball turned like that, put(shown): puts them into place in one that is shown there, bare(): it is gone, side(angle) and goes(...): to which side their head is, ... }. `lift`: the ball is drawn so many pixels higher than it
  // is, over what sticks out of it below. That takes `needed`; `bumped`: it is past the highest point of that. `trembles`: for how long it does.
  const empty = () => ({ riders: [], lift: 0, needed: 0, bumped: false, trembles: 0 });
  const onItsWay = () => ball.state === 'flying' || ball.state === 'rolling', isIn = one => one.since !== null, inIt = mine => mine.riders.filter(isIn), taken = () => ball.riders.some(isIn);
  const full = () => taken() || ball.shell !== null;     // (or about to be: it closes round somebody)
  const seatIn = mine => ({
    // Whether nobody is in it, or on the way into it. And whether there is room for another: for their face beside those of the others, `rider` (ride.js) of whoever that is.
    free: () => ball === mine && !mine.riders.length,
    hasRoom: rider => ball === mine && !mine.shell && mine.riders.length < riding.most && facesFit([...mine.riders.map(one => one.rider), rider], radius(mine.r)),
    reserve(rider) { mine.riders.push({ rider, since: null }); },
    // It gets in, and the others make room. False when it can't: the ball is gone by now, or lies there, and then its seat is nobody's any more.
    take(rider) {
      const one = ball === mine && mine.riders.find(each => each.rider === rider);
      if (!one) return false;
      one.since = clockNow();
      mine.past = [...new Set([...mine.past, ...rider.me.behind ?? NONE])];
      takesAlong(mine, rider.me, () => mine.riders.includes(one));
      return true;
    },
    // Whoever has just got in is in there now, in the shape they have in it: each has a side of its own from now on.
    settles(rider) { if (ball === mine && inIt(mine).length > 1) spreadOut(rider); },
    // It isn't in there any more, or won't be: the ball goes on alone, or with the others. (A second time that changes nothing.)
    leave(rider) {
      const at = mine.riders.findIndex(one => one.rider === rider);
      if (at < 0) return;
      const was = isIn(mine.riders[at]);
      mine.riders.splice(at, 1);
      if (!mine.riders.length) mine.trembles = 0;
      if (was && ball === mine && taken()) spreadOut();
    },
    holds: rider => ball === mine && mine.riders.some(one => one.rider === rider && isIn(one)),
    // One that catches somebody, who stands at (x, y): as large as `r` units it could go on with them ('rolls') or sit there ('stuck'), or neither (null). `head`: how far they stick out of the top of it then, and lift it with their feet (units).
    wayFor: at => (ball === mine ? wayFor(at) : null),
    // And it closes round them, that large and in that way. `dir`: to which side it went.
    closes(way, at) { if (ball === mine) closes(way, at); },
    // How it moves with whoever is stuck in it (stuck.js), and whether they broke out of it.
    moves: () => mine.stuck?.how ?? null,
    broke: () => mine.broke,
  });
  // Whether the faces of all those have room in one of R pixels, each at its own side.
  function facesFit(riders, R) {
    if (riders.length === 1) { const [{ me, it }] = riders; return it.size + 0.4 <= R / me.s; }
    const sizes = riders.map(({ me, it }) => it.size * me.s), out = sizes.map(size => R - size - 0.6 * field.S), apart = Math.cos(2 * Math.PI / riders.length);
    return out.every((a, i) => a > 0 && out.every((b, k) => k === i || Math.sqrt(a * a + b * b - 2 * a * b * apart) >= sizes[i] + sizes[k]));
  }
  // Those in it share it: the one that has just got in (`last`) stays upright, and the others go over to sides of their own, by the shortest way; one alone has it for itself again.
  function spreadOut(last = null) {
    const all = inIt(ball).map(one => one.rider), n = all.length, first = last ?? all[0], out = n > 1 ? 1 : 0, from = first.side(ball.angle), rest = all.filter(one => one !== first);
    first.goes(ball.angle, from, out, first === last);
    const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), sides = rest.map((_, i) => from + (i + 1) * 2 * Math.PI / n), now = rest.map(one => one.side(ball.angle));
    if (n === 3 && near(now[0], sides[1]) + near(now[1], sides[0]) < near(now[0], sides[0]) + near(now[1], sides[1])) sides.reverse();
    rest.forEach((one, i) => one.goes(ball.angle, sides[i], out));
  }
  // Once in a frame, after the last piece of its way: where the ball is shown, over what sticks out under it, and whoever is in it goes there with it.
  function carries(dt) {
    const { lift, needed } = ball, riders = inIt(ball), edge = taken() ? edgeUnder(ball.x, ball.y) : null;
    ball.lift = 0; view();
    const needs = edge ? Math.max(0, ...riders.map(({ rider }) => Math.ceil(drawn.y + rider.reaches(ball.angle, drawn.R) - edge.y))) : 0;
    ball.lift = Math.max(needs, lift - riding.falls * field.S * dt / SECOND); ball.needed = needs;
    if (!needs) ball.bumped = false;
    else if (needs < needed && needed >= field.S && !ball.bumped) { ball.bumped = true; specks(riding.specks, ball.x, edge.y, ball.vx); }
    if (riders.length) { view(); for (const { rider } of riders) rider.put(drawn); }
  }

  // ---------- it catches somebody ----------
  function wayFor({ x, y, r, head }) {
    const { S, W } = field, R = r * S, to = Math.sign(ball.vx), edge = edgeUnder(x, y - S), stands = edge && Math.abs(edge.y - y) <= 2;
    if (Math.abs(ball.vx) >= caught.rolls * S) {
      const x1 = ball.x + to * caught.ahead * S, home = stands && edge.ledge === world.FLOOR && world.home() && x1 > edge.x2;
      if (x1 - R > 0 && x1 + R < W && !home && ball.y + radius() - 2 * R >= sky() && wallBetween(ball.x - to * (R - radius()), x1, ball.y, R) === null) return 'rolls';
    }
    if (!stands || !sitsAt(edge, x, R)) return null;
    return y - (seat(edge.heap, x, r) + head) * S - 2 * R >= sky() ? 'stuck' : null;
  }
  // Whether one of R pixels has room at x on that edge: on the screen, and with no window beside it in the way.
  const sitsAt = (edge, x, R) => shows(edge, x) && x - R >= 0 && x + R <= field.W && [-R, R].every(far => wallBetween(x, x + far, edge.y - R, 0) === null);
  function closes(way, { x, y, r, dir }) {
    const { S } = field, edge = edgeUnder(x, y - S), heap = edge?.heap?.n && Math.abs(edge.y - y) <= 2 ? edge.heap : null, at = clockNow(), n = Math.ceil(caught.reach * r);
    // What it takes of each column there, most of it from the middle, and no more than it grows by.
    const shares = Array.from({ length: 2 * n + 1 }, (_, i) => 1 - ((i - n) / (n + 1)) ** 2), more = (r * r - ball.r ** 2) / own.gains, each = Math.min(caught.most, more / shares.reduce((a, b) => a + b));
    ball.shell = { at, from: ball.r, to: r, part: 0, added: 0, heap, place: heap && placeIn(heap, x), n, takes: shares.map(share => share * each), took: shares.map(() => 0) };
    specks(8, ball.x, ball.y, 0);
    if (way === 'rolls') { ball.top = ball.y; return; }
    const on = heap ? { heap, at: placeIn(heap, x), snowy: false, units: Infinity } : { ledge: edge.ledge === world.FLOOR ? edge.ledge : world.discoverLedges().find(l => l.id === edge.ledge.id), at: x - edge.x1, units: 0 };
    const low = edge.y - seat(edge.heap, x, r) * S, hops = pick(caught.stuck.hops);
    const its = { at, dir, hops, x: on.at, fromX: ball.x - x, fromY: ball.y - (low - radius()), aims: false, crumbs: 0, how: null, splits: null, moves: movesOf(caught, { dir, hops, aside: 0, step: 0 }) };
    Object.assign(ball, { state: 'stuck', on, stuck: its, vx: 0, vy: 0, rest: 0, let: null, to: null, pushed: null });
  }
  const placeIn = (heap, x) => within(heap, x) - heap.x0 + heap.first * field.S, isThere = heap => heap.goneAt == null && field.heaps.get(heap.owner) === heap;
  // It gets larger, with a little snow of the edge.
  function grows(at) {
    const { shell } = ball, part = Math.min(1, (at - shell.at) / caught.grows), more = part - shell.part;
    if (!more) return;
    const added = lerp(shell.from, shell.to, part) ** 2 - shell.from ** 2, was = radius();
    ball.r = Math.sqrt(ball.r ** 2 + added - shell.added);
    Object.assign(shell, { part, added });
    if (onItsWay()) ball.y -= radius() - was;            // (its underside stays where it is)
    const { heap, takes: each } = shell;
    if (!heap || !isThere(heap)) return;
    if (!fresh) { upToNow(); fresh = true; }
    each.forEach((units, i) => {
      const x = columnOf(shell, i), c = columnAt(field, heap, x);
      if (c >= 0) shell.took[i] += take(field, heap, x, Math.min(units * more, Math.max(0, heap.h[c] - own.leaves)));
    });
    if (heap.dirty) heap.waits = false;
  }
  const columnOf = ({ heap, place, n }, i) => heap.x0 + place + (i - n - heap.first) * field.S, borrowed = shell => (shell ? shell.took.reduce((a, b) => a + b, 0) : 0);
  // What it took for that is where it was again (`part` of it), if that is still there.
  function givesBack(shell, part = 1) {
    const { heap, took } = shell;
    if (!field || !heap || !isThere(heap) || !borrowed(shell)) return;
    upToNow();
    took.forEach((units, i) => putBack(field, heap, columnOf(shell, i), units * part, field.fell));
    if (heap.dirty) heap.waits = false;
  }
  // Each frame it sits there with somebody in it: where it is shown, and they with it, goes by the time since the touch.
  function sits(at, dt) {
    const { on, riders: [{ rider } = {}], shell, stuck: its } = ball, { S } = field, ms = at - its.at;
    if (rider && !rider.current()) ball.seat.leave(rider);
    if (rider) its.splits ??= rider.splits(drawnRadius(shell.to));
    let how = its.moves.at(ms);
    if (how.what === 'hops' && !its.aims) { aims(); how = its.moves.at(ms); }
    if (on.heap) on.units = Infinity;
    on.at = its.x + how.along * S;
    grows(at);
    const there = rests() && !on.hangs;
    if (!there || !ball.riders.length || !turns() || (!taken() && ms > caught.waits)) { lookAround(); bursts(there ? edgeUnder(ball.x, ball.y) : null); return; }
    its.how = how;
    if (how.over) { breaks(); return; }
    // It comes over them from where it hit, as they get to their place in it.
    const late = 1 - easeOut(Math.min(1, ms / caught.grows)), low = ball.y + radius(), R = drawnRadius(shell.to), turned = how.roll + how.lean, x = ball.x + R * how.roll + how.shift * S;
    // (Nothing of them gets under the edge: it stands on their feet, turned they lift it, and pressed down it gives with them.)
    const gives = 2 * R * how.press, deep = taken() ? rider.reaches(turned, R, gives) - R - on.units * S : 0;
    // (Feet that kick and hands that wave don't shake it: rocking it comes down again only so fast.)
    ball.lift = Math.max(0, Math.ceil(deep), how.up * S, how.what === 'rocks' ? ball.lift - caught.stuck.sinks * S * dt / SECOND : 0);
    // (Straining they duck into it, but not with eyes that look out over it.)
    const out = rider?.it.stalks ? Math.max(0, how.out) : how.out;
    if (taken()) rider.put({ x, y: low - R - ball.lift + Math.min(gives - out * S, ball.lift - deep), R, angle: turned, gives });
    const now = drawnRadius(ball.r);
    Object.assign(drawn, { R: now, angle: ball.angle + how.roll, x: onPixels(x + its.fromX * late, now), y: onPixels(ball.y + its.fromY * late - ball.lift, now), press: how.press, crack: how.crack, splits: its.splits });
    for (; its.crumbs < how.crumbs; its.crumbs++) crumb(how.to || pick([-1, 1]));
  }
  // Off it hops, away from the pointer, as far as there is room; else it hops where it is.
  function aims() {
    const { on, stuck: its } = ball, { S } = field, { far } = caught.stuck, R = radius(), p = pointerAt(), aside = p && Math.abs(p.x - ball.x) > S ? Math.sign(ball.x - p.x) : its.dir;
    lookAround();
    const edge = edgeUnder(ball.x, ball.y);
    let free = 0;
    if (edge && (edge.heap ?? null) === (on.heap ?? null)) while (free < its.hops * far && sitsAt(edge, ball.x + aside * (free + 1) * S, R) && shows(edge, ball.x + aside * ((free + 1) * S + R / 2))) free++;
    Object.assign(its, { aims: true, moves: movesOf(caught, { dir: its.dir, hops: its.hops, aside: free ? aside : 0, step: free / its.hops }) });
  }
  // A piece of it falls off on that side.
  function crumb(to) {
    const { S } = field;
    for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: drawn.x + to * drawn.R * rand(0.75, 1), y: drawn.y + drawn.R * rand(-0.35, 0.1), vx: to * rand(4, 13) * S, vy: -rand(2, 12) * S, g: 120 * S, life: rand(300, 420), size: k ? rand(0.6, 1) : rand(1.3, 1.7), color: pick(SNOW), fade: 1 });
  }
  // They are out: it falls in two, and where the halves come to lie they are snow.
  function breaks() {
    const { on, r, angle, shell, x, stuck: { splits } } = ball, { S } = field, mine = ball;
    mine.broke = true;
    splat(x, ball.y, S, { power: 0.7 });
    const units = ownUnits(), { heap } = on, at = on.at, deep = on.units;
    halvesOn = ledgeOf(on);
    // (Goes along with the edge, as the ball did.)
    const where = () => {
      if (!field) return null;
      const g = heap ? isThere(heap) && { x1: heap.x0 - heap.first * field.S, y: heap.y } : on.ledge?.geom();
      return g ? { x: g.x1 + at, y: g.y - deep * field.S - radius(r) } : null;
    };
    halves.begin({ r, angle, splits, where, lands(sides) {
      // (Whoever got out may be far away by now: what comes off them is behind the windows that they are behind themselves.)
      if (sides) { const both = { behind: thingBehind({ ledge: halvesOn }) }; for (const side of sides) if (!coveredAt(both, side.x, side.y)) specks(4, side.x, side.y, 0, r); }
      givesBack(shell);
      if (!sides || !heap || !isThere(heap)) return;
      upToNow();
      for (const side of sides) spreads(heap, side.x, units / 2, 2 * r);
    } });
    end();
  }

  // ---------- what it lies on ----------
  const heapOf = (owner, y) => { const heap = field.heaps.get(owner); return heap && heap.goneAt == null && heap.y === y ? heap : null; };
  function lookAround() {
    const { surfaces, floor } = world.surfacesNow();
    edges = [{ ledge: world.FLOOR, ...floor, heap: field.bottom ? heapOf(FLOOR, floor.y) : null }];
    for (const one of surfaces) if (one.kind !== 'pill' && one.kind !== 'text') edges.push({ ledge: one, x1: one.x1, x2: one.x2, y: one.y, heap: one.kind === 'edge' && !one.app ? heapOf(one.ownerId, one.y) : null });
  }
  // (Less than what the ball itself leaves in its groove is no snow to lie in.)
  function snowUnder(heap, x) {
    const [from, to] = columnsUnder(field, heap, x, ball.r);
    for (let c = from; c <= to; c++) if (heap.show[c] && heap.h[c] > own.leaves / 2) return true;
    return false;
  }
  const within = (heap, x) => clamp(x, heap.x0 + 0.5 * field.S, heap.x0 + (heap.n - 0.5) * field.S);      // (an edge may end with half a column)
  function shows({ ledge, x1, x2, y, heap }, x) {
    if (x < x1 || x > x2) return false;
    if (ledge === world.FLOOR) return true;
    return heap ? heap.n > 0 && columnAt(field, heap, within(heap, x)) >= 0 : world.showsAt(ledge, x, y + 1);
  }
  // How far above the edge one of r units lies in the snow at x (ground.js).
  const seat = (heap, x, r = ball.r) => (heap?.n ? seatOf(field, heap, within(heap, x), r, own) : 0);
  // The nearest edge under a point.
  function edgeUnder(x, y) {
    let best = null;
    for (const edge of edges) if (edge.y >= y && (!best || edge.y < best.y) && shows(edge, x)) best = edge;
    return best;
  }
  // The side of a window it comes against between x0 and x1: one that stands in front of the edge below it and rises beside it, as a wall does for
  // companions. (Any other window it flies past, in front of it.) Where that is.
  function wallBetween(x0, x1, y, R = radius()) {
    const to = Math.sign(x1 - x0);
    if (!to) return null;
    for (const w of world.windowList()) {
      const side = to > 0 ? w.l : w.r;
      if ((x0 + to * R - side) * to > 0.01 || (x1 + to * R - side) * to < 0 || y <= w.t || y >= w.b) continue;
      const below = edgeUnder(x0, y);
      if (below && !world.showsAt(below.ledge, side + to, below.y + 1, [w]) && world.showsAt({ ownerId: w.id }, side + to, y)) return side;
    }
    return null;
  }
  const surfaceOf = ({ heap, ledge }) => (ledge === world.FLOOR ? ledge : { ownerId: heap?.owner ?? ledge.ownerId });
  // How much of the page it takes, lying there on an edge, with the row under that: from t to b. And whether no window in front reaches into that.
  const takesUp = edge => { const low = edge.y - seat(edge.heap, ball.x) * field.S; return { t: low - 2 * drawnRadius(ball.r), b: edge.y + 1 }; }, half = () => drawnRadius(ball.r) - field.S / 2;
  const hasRoom = edge => isFree(surfaceOf(edge), { l: ball.x - half(), r: ball.x + half(), ...takesUp(edge) });
  function lie(edge, at) {
    const { x, y } = ball, { heap, ledge } = edge, R = radius(), room = !ball.mine || hasRoom(edge);
    // One of the person's that has no room under or beside a window in front rolls out of there, if that isn't far, else it bursts. (At the bottom of the screen all windows are in front of it: there it lies before them, as a companion stands there.)
    if (!room && ledge !== world.FLOOR) {
      const to = ball.to === null ? freeNear(surfaceOf(edge), x, half() + field.S / 2, takesUp(edge), kind.stack.slides.aside * field.S) : null;
      if (to === null) bursts(edge); else Object.assign(ball, { state: 'rolling', vy: 0, to });
      return;
    }
    const on = { units: Math.max(0, (edge.y - y - R) / field.S) };
    if (heap?.n) Object.assign(on, { heap, at: within(heap, x) - heap.x0 + heap.first * field.S, snowy: snowUnder(heap, within(heap, x)) });
    else { on.ledge = ledge === world.FLOOR ? ledge : world.discoverLedges().find(l => l.id === ledge.id); on.at = x - edge.x1; }
    // (On snow one of the person's is a snowman of one ball from now on, if there may be more of those.)
    if (ball.mine && room && on.snowy && stacks()?.lays({ heap, x, r: ball.r, angle: ball.angle, units: on.units, left: ball.left })) { setDown(); return; }
    // (One that was thrown back waits only once: where it falls to when what it lay on goes, its time runs on.)
    Object.assign(ball, { state: 'lying', on, lies: (ball.from && ball.lies) || at, vx: 0, vy: 0, let: null, met: null, going: null, ...empty() });
  }
  // ---------- behind windows ----------
  // Those in front of what it lies on (looked for only when something moved).
  const ledgeOf = ({ heap, ledge }) => (!heap ? ledge : heap.owner === FLOOR ? world.FLOOR : { ownerId: heap.owner });
  function frontOf(on) {
    if (on.mark !== field.mark) { const ledge = ledgeOf(on); Object.assign(on, { mark: field.mark, front: ball.mine && ledge === world.FLOOR ? NONE : inFrontOf(ledge, on.front) }); }
    return on.front;
  }
  // Whether one of them covers that place on it. (And not one that nothing is cut off at: there it can't stay.)
  const isUnder = (on, x, y) => coveredAt({ behind: frontOf(on) }, x, y - 1);
  function behind() {
    const { state, offer, on, past } = ball;
    if (state === 'offered') return offer.g.me.behind ?? NONE;
    if (state === 'inHand') return NONE;
    const front = on ? frontOf(on) : NONE;
    return !past.length ? front : !front.length ? past : [...new Set([...front, ...past])];
  }
  // Whether one of them covers that point of it.
  const isAway = (x, y) => coveredAt({ behind: behind() }, x, y);
  // Each frame, when it is where it is in it.
  function looksBehind() {
    if (ball.past.length && ball.state !== 'offered') {
      const { x, y } = ball, R = drawnRadius(ball.r), all = [{ l: x - R, t: y - R, r: x + R, b: y + R }, ...inIt(ball).map(({ rider }) => rider.me.bbox ?? NONE)];
      if (!all.some(box => reachInto(ball.past, box))) ball.past = NONE;
    }
    ball.behind = behind();
  }

  // It goes along with what it lies on. False when it isn't on it any more.
  function rests() {
    const { on } = ball, { heap } = on;
    let edge;
    if (heap) {
      if (field.heaps.get(heap.owner) !== heap) { goes(field.away.get(heap.owner) === heap ? 'crumble' : 'fall'); return false; }
      on.hangs = heap.goneAt != null;                    // (its window is gone: the snow hangs there for a moment, and it does, too)
      if (on.hangs) return true;
      ball.x = heap.x0 - heap.first * field.S + on.at; edge = heap.y;
      const c = columnAt(field, heap, ball.x);
      if (c < 0 && (heap.owner !== FLOOR || ball.x < 0 || ball.x > field.W) && !(heap.pieces.some(({ x1, x2 }) => ball.x >= x1 && ball.x < x2) && isUnder(on, ball.x, edge))) { goes('fall'); return false; }
      if (c >= 0) on.units = Math.min(on.units, seat(heap, ball.x)); else if (on.units === Infinity) on.units = 0;      // (one that forms where something is in front)
      if (on.snowy && c >= 0 && !snowUnder(heap, ball.x)) { if (heap.shedding) on.snowy = false; else goes('sink'); }      // (shaken off its window, or melted)
    } else {
      const g = on.ledge?.geom();
      if (!g || on.at > g.x2 - g.x1 || !(on.ledge === world.FLOOR || world.showsAt(on.ledge, g.x1 + on.at, g.y + 1) || isUnder(on, g.x1 + on.at, g.y))) { goes('fall'); return false; }
      ball.x = g.x1 + on.at; edge = g.y;
    }
    ball.y = edge - on.units * field.S - radius();
    return true;
  }

  // ---------- the snow it takes ----------
  // How large it can get on that heap, and how many units of snow that still takes; none for one that is as large already, wherever it became that. (Close under the
  // top of the screen only so large that about half of it can still be seen there.)
  const mostOn = heap => Math.min(heap.owner === FLOOR ? own.most.floor : own.most.window, own.most.page * Math.min(field.W, field.H) / field.S, (heap.y - sky()) / field.S);
  // (One that the hand has only just taken from a hill swells: it isn't larger yet than it can be by then.)
  function wants(heap) { const units = (Math.min(mostOn(heap), ball.hand?.swells ?? Infinity) ** 2 - ball.r ** 2) / own.gains; return units > 1e-6 ? units : 0; }
  // On its way from one place to another it takes the snow it is in, and what is up to `reach` units under its middle half, and leaves `leaves` of each column: one
  // column after the other as it comes to them, until it is full. How many units.
  function gather(x0, y0, x1, y1, reach) {
    const { S } = field, { r } = ball, R = r * S, left = Math.min(x0, x1), right = Math.max(x0, x1), low = Math.max(y0, y1) + R, high = Math.min(y0, y1) + R, to = x1 < x0 ? -1 : 1;
    let got = 0;
    for (const heap of field.heaps.values()) {
      if (heap.goneAt != null || low < heap.y - (heap.max + reach) * S || high > heap.y + R) continue;
      let room = wants(heap) - got;
      if (room <= 0) continue;
      if (!fresh) { upToNow(); fresh = true; }
      const first = Math.max(0, Math.floor((left - R - heap.x0) / S)), last = Math.min(heap.n - 1, Math.floor((right + R - heap.x0) / S));
      for (let c = to > 0 ? first : last; c >= first && c <= last && room > 0; c += to) {
        if (!heap.show[c] || heap.h[c] <= own.leaves) continue;
        const x = heap.x0 + (c + 0.5) * S, near = clamp(x, left, right), y = x1 === x0 ? y1 : lerp(y0, y1, (near - x0) / (x1 - x0)), off = Math.abs(x - near) / S;
        const under = (heap.y - y) / S - Math.sqrt(Math.max(0, r * r - off * off)), more = heap.h[c] - Math.max(own.leaves, off > r / 2 ? under : under - reach);
        if (!(more > 0)) continue;
        const took = take(field, heap, x, Math.min(more, room));
        room -= took; got += took;
      }
      if (heap.dirty) heap.waits = false;                // (the groove shows at once: it's right under the person's eyes)
    }
    return got;
  }
  const grow = units => { ball.r = Math.sqrt(ball.r ** 2 + own.gains * units); };
  // Going through the snow in the hand it throws some of it up, as crumbs: most hop off in front of it, as fast as it goes (`speed`), and now and then one is left behind. Each is gone where it comes down again.
  function sprays(got, speed) {
    const { hand, x, y } = ball, { S } = field, R = radius(), { units, most, fastest } = own.sprays, to = Math.sign(speed), along = clamp(speed, -fastest * S, fastest * S), g = 150 * S;
    hand.snow = Math.min(hand.snow + got, most * units);
    for (; hand.snow >= units; hand.snow -= units) {
      const front = to && Math.random() < 0.88, side = front ? to : -to || pick([-1, 1]), out = x + side * R * rand(0.75, 1.1), high = hand.on ? depthOn(hand.on, out) * S : R;
      const from = front ? Math.max(y, y + R - high) - S : y + R * rand(0.2, 0.8), down = front ? 0 : y + R - from, up = rand(18, 40) * S;
      fx.emit({ kind: 'square', x: out, y: from, vx: along * (front ? rand(0.95, 1.3) : rand(0.2, 0.5)) + side * rand(2, 14) * S, vy: -up, g, life: (up + Math.sqrt(up * up + 2 * g * down)) / g * SECOND, size: rand(0.7, 1.4), color: pick(SNOW), fade: 1 });
    }
  }
  const depthOn = (heap, x) => { const c = columnAt(field, heap, x); return c < 0 ? 0 : heap.h[c]; };
  // Some of it jumps up where it comes down or rolls.
  function specks(n, x, y, speed, r = ball.r) {
    const { S } = field;
    for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-0.5, 0.5) * radius(r), y, vx: speed * rand(-0.35, 0.15) + rand(-9, 9) * S, vy: -rand(8, 24) * S, g: 90 * S,
      life: rand(260, 420), size: rand(0.5, 1), color: pick(SNOW), fade: 1 });
  }

  // ---------- in the hand ----------
  function down(pt) {
    if (!ball || (ball.state !== 'lying' && ball.state !== 'offered')) return null;
    const R = radius(), t = clockNow();
    if (ball.offer) ball.offer.taken = true;             // (whoever held it out hears of it)
    Object.assign(ball, { state: 'inHand', mine: true, from: null, made: null, offer: null, going: null, on: null, sunk: 0, at: t, hand: { ...handAt(pt, t, clamp(ball.x - pt.x, -R, R), clamp(ball.y - pt.y, -R, R)), lay: ball.state === 'lying', way: [{ t, x: ball.x, y: ball.y }] } });
    return held();
  }
  const handAt = (pt, t, dx, dy) => ({ x: pt.x, y: pt.y, dx, dy, near: null, drawnX: 0, drawnY: 0, on: null, over: 0, slips: 0, grown: 0, swells: Infinity, snow: 0, from: pt, went: 0, trail: [{ t, x: pt.x, y: pt.y }], way: [] });
  function held() {
    const mine = ball, holds = () => ball === mine && ball.state === 'inHand';
    return {
      move(at) { if (holds()) point(at); },
      up(at) { if (holds()) { point(at); letGo(); } },
      cancel() { if (holds()) { carry(); falls('gently'); } },
    };
  }
  // Pressed into a hill (press.js): one is in the hand from nothing, of the snow around that place. Any other one makes room for it, also one with somebody in it: nobody has to wait for that. Null when that can't be: too little lies there.
  function takes(pt, heap) {
    if (!field || field.heaps.get(heap.owner) !== heap || heap.goneAt != null) return null;
    const r = scoops(heap, pt.x);
    if (!r) return null;
    makesRoom();
    begin('inHand', pt.x, pt.y, r, { mine: true, hand: { ...handAt(pt, clockNow(), 0, 0), swells: r } });
    return held();
  }
  // (One that is held out bursts there, and its snow is where it stands again.)
  function makesRoom() { if (ball && !frees()) { if (onItsWay()) bursts(); else if (ball.state === 'offered') scatters(); else crumbles(); } }
  // Whoever is in it is out at once. Whether somebody was.
  function frees() {
    if (!ball || !full()) return false;
    lookAround();
    bursts(ball.state === 'flying' ? null : edgeUnder(ball.x, ball.y));
    return true;
  }
  // The uppermost one of a stack, its middle at (x, y): it is in the hand from now on, where it was. Null as above.
  function lifts(pt, { x, y, r, angle }) {
    if (!field) return null;
    makesRoom();
    begin('inHand', x, y, r, { mine: true, angle, hand: handAt(pt, clockNow(), x - pt.x, y - pt.y) });
    return held();
  }
  // The snow for it, most of it from right there; where that isn't enough some from further out. How large it gets of that, or 0: then all of it is where it was.
  function scoops(heap, x) {
    upToNow();
    const { size, wide, least } = own.scoop, units = size ** 2 / own.gains, { S } = field, took = [];
    let got = 0;
    for (const n of wide) for (let i = 0; i < n; i++) {
      const at = x + (i - (n - 1) / 2) * S, c = columnAt(field, heap, at);
      if (c < 0 || got >= units) continue;
      const some = take(field, heap, at, Math.min(units - got, units * shareOf(i, n), Math.max(0, heap.h[c] - own.leaves)));
      got += some; took.push([at, some]);
    }
    if (got < least ** 2 / own.gains) { for (const [at, some] of took) put(field, heap, at, some, field.fell); return 0; }
    heap.waits = false;
    return Math.sqrt(own.gains * got);
  }
  function point({ x, y }) {
    const { hand } = ball, t = clockNow(), { trail } = hand;
    Object.assign(hand, { x, y, went: Math.max(hand.went, Math.hypot(x - hand.from.x, y - hand.from.y)) });
    trail.push({ t, x, y });
    while (trail.length > 2 && trail[1].t <= t - own.throws.over) trail.shift();
  }
  // To where the hand is, on the screen and above the floor. An edge with snow on it that it comes down on holds it up until the hand is well below that; then it
  // slips past; the floor holds it however far below that the hand is. (On one close under the top of the screen it stands out over that, a large one that got there from elsewhere also with its middle.)
  function carry() {
    const { hand, x: x0, y: y0 } = ball, { S } = field, now = clockNow(), dt = now - ball.at;
    ball.at = now;
    hand.swells += dt / own.scoop.swells;
    // (Off the edge it comes back to where the hand holds it.)
    if (!hand.on) hand.grown *= Math.exp(-dt / own.sags);
    const at = onPage(hand.x + hand.dx, hand.y + hand.dy - hand.grown);
    // Near its place on a stack it is drawn there a little.
    const near = hand.near = hand.on ? null : stacks()?.draws(ball.r, at.x, at.y) ?? null, part = 1 - Math.exp(-dt / kind.stack.pulls.eases);
    hand.drawnX += ((near?.x ?? 0) - hand.drawnX) * part; hand.drawnY += ((near?.y ?? 0) - hand.drawnY) * part;
    const x = at.x + hand.drawnX, goal = at.y + hand.drawnY;
    const bottom = Math.min(hand.y + hand.dy - hand.grown + radius(), world.floorY()), holds = heap => heap.goneAt == null && field.heaps.get(heap.owner) === heap && bottom <= heap.y + own.gives * S && snowUnder(heap, x);
    const was = hand.on;
    if (was && (!holds(was) || bottom < was.y - (was.max + own.reach) * S)) { hand.on = null; if (bottom >= was.y) hand.slips = y0 - goal; }
    if (!hand.on) for (const heap of field.heaps.values()) {
      if (heap !== was && y0 + radius() <= heap.y + S && bottom > heap.y - own.reach * S && holds(heap) && (!hand.on || heap.y < hand.on.y)) hand.on = heap;
    }
    hand.slips = Math.abs(hand.slips) < 0.5 ? 0 : hand.slips * Math.exp(-dt / own.eases);
    // (One that takes no more there rolls on top of the snow: it comes up onto it as gently.)
    const over = hand.on && !wants(hand.on) ? seat(hand.on, x) * S : 0;
    hand.over = hand.on ? over + (hand.over - over) * Math.exp(-dt / own.eases) : 0;
    const y = hand.on ? Math.min(goal, lowest()) : goal + hand.slips;
    const got = gather(x0, y0, x, y, own.reach), touches = got > 0 || (hand.on && y >= lowest() - 0.5);
    Object.assign(ball, { x, y });
    if (touches && turns()) ball.angle += (x - x0) / radius();
    if (got) {
      const before = radius();
      grow(got);
      // It grows upwards: the hand stays as far above its underside as it was, or a grown one would soon be too low for its edge.
      if (hand.on) { hand.grown += radius() - before; ball.y = Math.min(ball.y, lowest()); }
      sprays(got, (x - x0) * SECOND / Math.max(dt, 8));
    }
    const there = onPage(ball.x, ball.y);
    ball.x = there.x; if (!hand.on) ball.y = there.y;
    hand.way.push({ t: now, x: ball.x, y: ball.y });
    while (hand.way.length > 2 && hand.way[1].t <= now - own.throws.over) hand.way.shift();
  }
  // Where its middle is when it lies on the edge that holds it up. And the place next to (x, y) where it is on the screen, as large as it is now: all of it between
  // the sides and above the floor, and its middle under the top, so that it can be lifted off an edge close to that.
  const lowest = () => ball.hand.on.y - ball.hand.over - radius();
  function onPage(x, y) {
    const R = radius();
    return { x: clamp(x, R, field.W - R), y: Math.max(sky(), Math.min(y, world.floorY() - R)) };
  }
  // Let go with its middle above an edge and its underside below that, as one that was brought there from the side: it was meant to lie there, and would fall
  // into the window, onto its title bar. It hops up onto the edge. (Not where only a piece of it would be on the screen then.)
  function hopsUp() {
    lookAround();
    const { x, y } = ball, { S } = field, R = radius(), edge = edgeUnder(x, y);
    if (!edge || y + R <= edge.y + S) return false;
    const lies = edge.y - seat(edge.heap, x) * S;
    if (lies - R < sky()) return false;
    falls('gently', 0, -Math.sqrt(2 * own.gravity * S * (y + R - lies + 2 * S)));
    ball.left = x;
    return true;
  }
  // How fast the hand was over the last moment.
  function speedOf({ trail }) {
    const last = trail.at(-1), then = clockNow() - own.throws.over;
    let i = 0;
    while (i + 1 < trail.length && trail[i + 1].t <= then) i++;
    const a = trail[i], b = trail[i + 1], part = b && a.t < then ? (then - a.t) / (b.t - a.t) : 0;
    return { vx: (last.x - (part ? lerp(a.x, b.x, part) : a.x)) * SECOND / own.throws.over, vy: (last.y - (part ? lerp(a.y, b.y, part) : a.y)) * SECOND / own.throws.over };
  }
  function letGo() {
    fresh = false;
    carry();
    const before = clicked, { hand } = ball, { vx, vy } = speedOf(hand), speed = Math.hypot(vx, vy) / field.S, { least, most } = own.throws;
    clicked = -Infinity;
    // Let go near its place on a stack, and not thrown, it is on it.
    if (hand.near && speed < kind.stack.slow) { stacks().sets(hand.near.man, { ...ball, vy: 0, left: ball.x }); setDown(); return; }
    if (speed < least && hopsUp()) return;
    // (One that was only clicked stays where it is: it would fall on whoever holds it out.)
    if (speed < least) {
      const still = hand.went < own.throws.clicks * field.S, again = still && hand.lay && clockNow() - before < kind.press.twice;
      falls(still ? 'gently' : 'dropped');
      ball.left = ball.x;
      if (still && hand.lay) clicked = clockNow();         // (one that was held out was meant)
      if (again) things.lets(thing);
      return;
    }
    // Rolled along and let go, it rolls on.
    const rolls = hand.on && ball.y >= lowest() - 0.5 && vy > -0.3 * Math.abs(vx), slower = Math.min(1, most / speed);
    falls('thrown', vx * slower, vy * slower);
    if (rolls) Object.assign(ball, { state: 'rolling', vy: 0 });
    thrown();
    if (ball) metInHand(hand.way, vy * slower);
  }
  // A quick hand has often gone past somebody by the time it lets go. Whoever the ball touched in that last moment on its way there (`way`), this side of any window's side, is hit as if it had been let go right there: it goes on from there.
  function metInHand(way, vy) {
    const mine = ball, { x, y, state } = ball, then = clockNow() - own.throws.over, step = Math.max(1, radius() / 2);
    lookAround();
    let first = way.length - 1;
    while (first > 0 && way[first].t > then && wallBetween(way[first - 1].x, way[first].x, way[first - 1].y) === null) first--;
    for (let i = first + 1; i < way.length; i++) {
      const a = way[i - 1], b = way[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step);
      for (let k = a.t < then ? Math.ceil(n * (then - a.t) / (b.t - a.t)) : 0; k < n; k++) {
        const at = { x: lerp(a.x, b.x, k / n), y: lerp(a.y, b.y, k / n) };
        Object.assign(ball, at, { top: at.y }, state === 'rolling' && (at.y < y - 1 ? { state: 'flying', vy } : { state, vy: 0 }));      // (one that rolls in the end came down onto the edge first)
        if (met() || ball !== mine || ball.overs) return;
      }
    }
    Object.assign(ball, { x, y, top: y, state, vy: state === 'rolling' ? 0 : vy });
  }

  // ---------- on its way ----------
  // Let go from where it is: 'gently' (only clicked, taken out of the hand, thrown back) it hits nobody and lies wherever it comes down; 'dropped' by
  // the person, or 'thrown'.
  function falls(how, vx = 0, vy = 0, from = null) {
    Object.assign(ball, { state: 'flying', let: how, from, past: behind(), vx, vy, at: clockNow(), rest: 0, top: ball.y, met: new Set(), overs: 0, left: null, pushed: null, to: null, offer: null, going: null, hand: null, on: null });
  }
  function moves(at, dt) {
    // (Whoever threw it is behind a window by now, and so is the place where it is.)
    if (ball.from && isHidden(ball.from) && coveredAt(ball.from, ball.x, ball.y)) { end(); return; }
    lookAround();
    for (const { rider } of [...ball.riders]) if (!rider.current()) ball.seat.leave(rider);
    const alone = ball.shell && (!ball.riders.length || (!taken() && at - ball.shell.at > caught.waits));
    if (ball.shell) grows(at);
    if (alone || (taken() && at - Math.min(...inIt(ball).map(one => one.since)) >= riding.lasts)) { bursts(ball.state === 'rolling' ? edgeUnder(ball.x, ball.y) : null); return; }
    for (ball.rest += dt; ball?.rest >= own.tick && (ball.state === 'flying' || ball.state === 'rolling'); ball && (ball.rest -= own.tick)) (ball.state === 'flying' ? fly : roll)(own.tick / SECOND);
    if (ball && onItsWay()) carries(dt);
  }
  // A piece of the way through the air of one that is there and so fast: where it is after that, or what it comes against before (`side`: where that is, of
  // the screen or a window; `down`: the edge it comes down on, and how low it gets there).
  function piece({ x: x0, y: y0, vx, vy: was }, s) {
    const { S, W } = field, R = radius(), vy = was + own.gravity * S * s, x = x0 + vx * s, y = y0 + (was + vy) / 2 * s;
    const side = vx < 0 && x - R <= 0 ? 0 : vx > 0 && x + R >= W ? W : wallBetween(x0, x, y0);
    return { x, y, vx, vy, side, down: side === null && vy > 0 ? edgeBetween(x0, y0 + R, x, y + R) : null };
  }
  // The first it meets on a piece of its way: somebody who stops it, a side of the screen, a window's, an edge.
  function fly(s) {
    const { x: x0, vx } = ball, { H } = field, R = radius(), { x, y, vy, side, down } = piece(ball, s);
    if (side !== null) {
      const at = side - Math.sign(vx) * R;
      if ((at - x0) * vx > 0) ball.x = at;               // (never backwards)
      if (ball.let === 'gently') ball.vx = 0;            // (something came into its way: it falls there)
      else if (!met()) bursts();
      return;
    }
    // One of the person's stays on a stack, or slides off whatever snowman it comes down on.
    const slides = ball.mine && !full() ? stacks()?.meets(ball, { x, y, vx, vy }, s) : null;
    if (slides === 'stays') { setDown(); return; }
    if (isStuck(!!slides, s)) return;
    if (slides) {
      if (turns()) ball.angle += (slides.x - x0) / R;
      const low = edgeBetween(x0, ball.y + R, slides.x, slides.y + R);
      Object.assign(ball, slides, { top: slides.y });
      if (low) { ball.y = low.bottom - R; lands(low.edge); }
      return;
    }
    Object.assign(ball, { x, y: (down?.bottom ?? Math.min(y + R, H)) - R, vy, top: Math.min(ball.top, y) });
    if (turns()) ball.angle += own.spin * vx * s / R;
    if (met()) return;
    if (down) lands(down.edge);
    else if (y + R >= H) bursts();
  }
  // The edge its underside comes down on between two points, and how low it gets there.
  function edgeBetween(x0, from, x1, to) {
    const { S } = field, R = radius();
    let best = null;
    for (const edge of edges) {
      const { x1: l, x2: r, y } = edge, corner = x0 < l || x0 > r;      // (round a corner: it needs only about half of it above the edge)
      if (from > y + (corner ? R / 2 : S) || !shows(edge, x1)) continue;
      const lies = y - seat(edge.heap, x1) * S;       // (the snow of a lower one can reach above a higher one)
      if (to >= lies && (!best || lies < best.lies)) best = { edge, lies, bottom: Math.max(lies, Math.min(from, y)) };
    }
    return best;
  }
  function lands(edge) {
    const fell = (ball.y - ball.top) / field.S, speed = Math.hypot(ball.vx, ball.vy);
    if (ball.let !== 'gently' && fell > own.breaks) { bursts(edge); return; }
    if (ball.let === 'thrown' && ball.r < own.small && !full()) { bursts(edge); return; }
    // It comes down with its weight.
    specks(Math.round(clamp(ball.r * speed / field.S / 60, 2, 16)), ball.x, ball.y + radius(), 0);
    if (edge.heap) dent(edge.heap);
    const aside = makesWay();
    ball.vx = aside || (ball.let === 'thrown' ? ball.vx * own.keeps : 0);
    if (Math.abs(ball.vx) > own.stops * field.S || full()) Object.assign(ball, { state: 'rolling', vy: 0 }); else lie(edge, clockNow());
  }
  // How fast one that is held out has to go to come to lie at x, on the edge nearest to the height y that it gets to: { vx, vy }, or null where it can't. It
  // goes in an arc (`arc` in snow.js), and that is gone through to the end: nothing may be in its way.
  function wayTo(x, y) {
    heldNow();
    lookAround();
    const { x: x0, y: y0 } = ball, { S } = field, G = own.gravity * S, across = Math.abs(x - x0), highest = sky() + radius();
    for (const edge of edges.filter(one => shows(one, x)).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))) {
      const y1 = edge.y - seat(edge.heap, x) * S - radius(), higher = Math.min(y0, y1), top = Math.max(highest, higher - own.arc.high * S - own.arc.higher * across);
      if (higher - top < own.arc.least * S) continue;
      const up = Math.sqrt(2 * (y0 - top) / G), down = Math.sqrt(2 * (y1 - top) / G), way = { vx: (x - x0) / (up + down), vy: -G * up };
      if (Math.hypot(way.vx, way.vy) <= own.throws.most * S && comesTo(edge, { x: x0, y: y0, ...way })) return way;
    }
    return null;
  }
  function comesTo(edge, from) {
    for (let at = from; ;) {
      at = piece(at, own.tick / SECOND);
      if (at.down || at.side !== null || at.y > field.H) return at.down?.edge === edge;
    }
  }
  function dent(heap) {
    upToNow();
    const half = Math.round(ball.r * 0.6);
    for (let i = -half; i <= half; i++) press(field, heap, ball.x + i * field.S, 1);
  }
  // How fast one of the person's rolls out of the way of a snowman that stands there, or 0. (One that is too fast for that hits it.)
  const makesWay = () => (ball.mine && !full() && !stacks()?.isHard(ball) ? (stacks()?.pushes(ball) ?? 0) * kind.stack.slides.along * field.S : 0);
  // One of the person's that others push, in this piece of its way or not (`pushed`). Between two of them, or one and a wall, it would hang and tremble, or roll to and fro, for good: when it has hardly moved for a moment, or hasn't
  // got away from them for longer than that takes, it goes onto the nearest that has room for it, or bursts. Whether it did.
  function isStuck(pushed, s) {
    const { lasts, stands, free } = kind.stack.slides, { x, y } = ball, ms = s * SECOND;
    if (pushed) ball.pushed ??= { x, y, ms: 0, stood: 0, free: 0 };
    const it = ball.pushed;
    if (!it) return false;
    it.free = pushed ? 0 : it.free + ms;
    if (it.free < free) { it.ms += ms; it.stood += ms; }
    if (Math.hypot(x - it.x, y - it.y) > field.S) Object.assign(it, { x, y, stood: 0 });
    if (it.ms < lasts && it.stood < stands) return false;
    gives();
    return true;
  }
  const gives = () => { if (stacks().takesIn(ball)) setDown(); else bursts(edgeUnder(ball.x, ball.y)); };
  function roll(s) {
    const { x: x0, y: y0 } = ball, here = edgeUnder(x0, y0), aside = makesWay();
    const { S, W } = field, { along } = kind.stack.slides, far = ball.to === null ? 0 : ball.to - x0;
    if (isStuck(!!aside, s)) return;
    // (Where it goes to it comes to lie, ever slower.)
    if (aside) ball.vx = aside; else if (ball.to !== null) ball.vx = Math.sign(far) * Math.min(along * S, Math.sqrt((own.stops * S) ** 2 + 2 * own.slows * S * Math.abs(far)));
    const to = Math.sign(ball.vx);
    ball.vx = to * Math.max(0, Math.abs(ball.vx) - (full() ? riding : own).slows * S * s);
    const R = radius(), x1 = x0 + ball.vx * s, side = to < 0 && x1 - R <= 0 ? 0 : to > 0 && x1 + R >= W ? W : wallBetween(x0, x1, y0);
    if (met()) return;
    const blocked = side !== null || (here?.ledge === world.FLOOR && world.home() && x1 > here.x2);
    if (blocked && (full() || Math.abs(ball.vx) >= own.throws.least * S)) { bursts(here); return; }
    if (blocked && aside) { gives(); return; }
    if (here && !full() && (blocked || Math.abs(ball.vx) <= own.stops * S)) { settles(here); return; }
    const edge = edgeUnder(x1, y0), lies = edge && edge.y - seat(edge.heap, x1) * S;
    if (turns()) ball.angle += (x1 - x0) / R;
    ball.x = x1;
    if (!edge || lies - y0 - R > (own.sits + 1) * S) { Object.assign(ball, { state: 'flying', vy: 0, top: y0, to: null }); return; }
    ball.y += clamp(lies - y0 - R, -own.follows * S * s, own.follows * S * s);
    // (With somebody in it, it never comes to lie there.)
    if (full() && Math.abs(ball.vx) <= own.stops * S) { ball.vx = 0; ball.trembles += s * SECOND; if (ball.trembles >= riding.trembles) bursts(edge); return; }
    // (On its way to where it has room it stays as large as it is.)
    const got = ball.to === null ? gather(x0, y0, x1, ball.y, 0) : 0;
    if (got) { const was = radius(); grow(got); ball.y -= radius() - was; ball.x = clamp(ball.x, radius(), W - radius()); if (Math.random() < 0.25) specks(1, ball.x, ball.y + radius(), ball.vx); }
  }
  function settles(edge) {
    ball.y = Math.min(ball.y, edge.y - radius());
    lie(edge, clockNow());
  }
  // Whether somebody it touches there stopped it, or a snowman. Asked is only who it really flies at, the nearest first, and each once in a throw; one that was let go
  // gently touches nobody.
  function met() {
    const { x, y, r, vx, vy } = ball;
    if (ball.let === 'gently' || Math.hypot(vx, vy) < own.throws.least * field.S) return false;
    let touched = null;
    // (Where a window is in front of one it goes past before that, and touches what shows of it when it comes out over that.)
    for (const me of cast()) if (me.hit && !ball.met.has(me) && !coveredAt(me, x, y) && meetsRound(me.hit, x, y, radius())) {
      const { l, r: right, t, b } = me.bbox;
      (touched ??= []).push({ who: me, far: distanceFrom(me.hit, x, y), at: { x: (l + right) / 2, y: (t + b) / 2 }, asks: hit });
    }
    for (const man of men?.touchable(x, y) ?? []) if (!ball.met.has(man) && (!man.own || full() || stacks().isHard(ball))) {
      const { far, at } = men.nearest(man, x, y);
      if (far <= radius()) (touched ??= []).push({ who: man, far, at, asks: men.hit });
    }
    if (touched?.length > 1) touched.sort((a, b) => a.far - b.far);
    for (const { who, at, asks } of touched ?? []) {
      if (vx * (at.x - x) + vy * (at.y - y) <= 0) continue;
      const mine = ball;
      ball.met.add(who);
      const answer = asks(who, { x, y, r, vx, vy, thrown: ball.let === 'thrown', from: ball.from, seat: ball.seat, met: ball.met });
      if (ball !== mine) return true;                    // (it was taken away meanwhile)
      if (answer === 'stop') { bursts(); return true; }
      if (answer === 'over') { ball.vx *= 1 - costs; ball.overs++; }
      if (answer === 'holds') return true;
    }
    return false;
  }
  // Where no snow may lie at the bottom of the screen a ball does all the same, as on any edge without snow. Only one that bursts there leaves nothing.
  const bare = edge => edge.ledge === world.FLOOR && !field.bottom;
  // It bursts: against something, or on an edge, which keeps some of its snow. (`below`: what that comes down on, where it bursts above it.)
  function bursts(edge = null, below = edge) {
    const { x, y, r } = ball, { S } = field, R = radius(), heap = below?.heap, power = clamp(r / own.size, 0.8, 1.8), pieces = Math.min(r * 2.5, own.bursts - Math.ceil(14 * power) - 1);
    // (Behind a window: nobody sees that, and nothing of it comes down in front of that one.)
    if (isAway(x, y)) { if (ball.shell) givesBack(ball.shell); end(); return; }
    splat(x, edge ? y + R / 2 : y, S, { power, ground: edge && !heap && !bare(edge) ? { x, y: edge.y } : null });
    for (let k = 0; k < pieces; k++) fx.emit({ kind: 'square', x: x + rand(-0.8, 0.8) * R, y: y + rand(-0.6, 0.8) * R, vx: ball.vx * rand(-0.15, 0.2) + rand(-1, 1) * (12 + 3 * r) * S, vy: -rand(4, 16 + 2 * r) * S, g: 130 * S,
      life: rand(380, 620), size: rand(1, 1 + r / 5), color: pick(SNOW), fade: 1 });
    if (heap) leaves(heap); else if (ball.shell) givesBack(ball.shell);
    end();
  }
  // Its snow comes down on as many columns as it is wide, most of it in the middle.
  function leaves(heap) {
    upToNow();
    // (What it had taken for its shell first: what has no room here goes back to where that was.)
    const { shell } = ball, more = borrowed(shell);
    if (more) givesBack(shell, 1 - spreads(heap, ball.x, more, 2 * ball.r, putBack) / more);
    spreads(heap, ball.x, ownUnits(), 2 * ball.r);
  }
  // One that nobody has any more bursts where it is, and its snow comes down there.
  function scatters() { heldNow(); lookAround(); bursts(null, edgeUnder(ball.x, ball.y)); }
  // (What it grew by round somebody isn't its own.)
  const ownUnits = () => ball.made ?? own.holds * (ball.r ** 2 - (ball.shell?.added ?? 0)) * kind.lumps.leaves;
  // So much over so many columns; how much of it stays. (`adds`: put, or putBack for what it only borrowed: field.js.)
  function spreads(heap, at, units, wide, adds = put) {
    const n = Math.max(1, Math.round(wide)), x = within(heap, at) - (n - 1) / 2 * field.S;
    let stays = 0;
    for (let i = 0; i < n; i++) stays += adds(field, heap, x + i * field.S, units * shareOf(i, n), field.fell);
    if (heap.dirty) heap.waits = false;
    return stays;
  }

  // ---------- each frame ----------
  function step(at, now) {
    moved(at, now);
    if (ball) looksBehind();
  }
  function moved(at, now) {
    field = now; fresh = false;
    halves.step(at);
    if (!ball) return;
    if (ball.state === 'inHand') { carry(); return; }
    const dt = clamp(at - ball.at, 0, kind.steps.longest);
    ball.at = at;
    const shut = () => !things.open(thing);
    if (ball.state === 'offered') {
      if (!isCurrent(ball.offer.g)) goes('burst');
      if (ball.going && shut()) scatters();
    } else if (ball.state === 'forming') {
      forms(at, dt);
    } else if (ball.state === 'lying') {
      const lies = rests(), { going } = ball;
      if (ball.sunk) { if (lies) sinks(dt); else end(); return; }
      if (turns()) straightens(dt);
      if (lies && !going && at - ball.lies >= (ball.from ? own.lies.back : ball.r > own.lies.from ? own.lies.big : own.lies.other)) goes(ball.from ? 'crumble' : 'sink');
      if (!ball.going || !shut()) return;
      if (ball.going === 'fall') falls('gently', 0, 0, ball.from);      // (one that was thrown back stays one)
      else if (ball.going === 'crumble') crumbles();
      else sinks(dt);
    }
    if (ball && onItsWay()) moves(at, dt);
    if (ball?.state === 'stuck') sits(at, dt);
  }
  // It comes to lie straight, whichever of its four sides is down.
  const askew = () => ball.angle - Math.round(ball.angle / QUARTER) * QUARTER;
  function straightens(dt) { const off = askew(), step = own.rights * dt / SECOND; ball.angle -= Math.abs(off) <= step ? off : Math.sign(off) * step; }
  function sinks(dt) { ball.sunk += Math.max(dt, 1) / own.sinks; if (ball.sunk >= 1) end(); }
  function crumbles() {
    const { x, y, made, on } = ball;
    if (!isAway(x, y)) splat(x, y, field.S, { power: 0.7 });
    if (made !== null && on?.heap && isThere(on.heap)) leaves(on.heap);
    end();
  }
  // It rolls together: a little further along its heap in each step, until it is a ball.
  function forms(at, dt) {
    const part = Math.min(1, ball.sofar + dt / ball.ms), went = (part - ball.sofar) * ball.along * field.S * ball.to;
    ball.sofar = part; ball.on.at += went;
    ball.r = lerp(1, own.size, part);
    if (!rests()) { ball.state = 'lying'; return; }
    if (turns()) ball.angle += went / radius();
    gather(ball.x - went, ball.y, ball.x, ball.y, 0);
    if (part === 1) Object.assign(ball, { state: 'lying', lies: at });
  }

  const offeredBy = g => ball?.state === 'offered' && ball.offer.g === g;
  // One that is held out is where its offer says, and as large.
  function heldNow() { const { offer } = ball; Object.assign(ball, offer.at()); ball.r = offer.r; }
  // Where it is drawn: between two pieces of its way, where it would be by now.
  function view() {
    const { sunk, trembles } = ball, ahead = onItsWay() ? ball.rest / SECOND : 0, R = drawnRadius(ball.r);
    const aside = trembles ? (Math.floor(trembles / 50) % 2 ? 1 : -1) * riding.shakes * field.S : 0;
    drawn.R = R; drawn.angle = ball.angle; drawn.press = drawn.crack = 0;
    drawn.x = onPixels(ball.x + ball.vx * ahead + aside, R);
    drawn.y = onPixels(ball.y + ball.vy * ahead + 2 * sunk * radius() - ball.lift, R);
  }
  function draw(now) {
    if (!ball) return;
    const { state, sunk } = ball;
    if (state === 'offered') heldNow();
    if (!taken() && state !== 'stuck') view();           // (with somebody in it that is done already)
    // (By its underside: one that grows where it lies hasn't moved, and whoever has the pointer on it can take it.)
    const down = ball.y + radius();
    ball.still = Math.abs(ball.x - ball.shown.x) <= 0.5 && Math.abs(down - ball.shown.down) <= env.S;
    ball.shown.x = ball.x; ball.shown.down = down;
    drawn.ground = sunk ? ball.y + radius() : Infinity; drawn.sky = sky();
    drawn.twinkles = state === 'lying' && !ball.going; drawn.gold = state === 'offered' && !ball.going;
    // (One with somebody stuck in it can be over the edge for a moment.)
    const lies = state === 'lying' || (state === 'stuck' && Math.abs(drawn.y + drawn.R - ball.y - radius()) < field.S);
    drawn.shadow = !lies || sunk || ball.on.hangs ? 0 : ball.on.units >= 1 ? 2 : 1;
    const shown = { x: drawn.x, y: drawn.y, r: ball.r, angle: drawn.angle }, riders = inIt(ball).map(one => one.rider);
    cut(state === 'offered' ? ball.offer.g.me.behind : ball.behind, () => {
      for (const rider of riders) rider.behind(shown);
      look(ball.r, now, drawn);
      for (const rider of riders) rider.shows(shown, now);
      if (drawn.shadow === 2 && ball.on.heap) drawFeetRow(field, inSnow(drawn, ball.on.heap.y));
    });
  }
  // (It lies in the snow as whoever stands there: with the drift in front of it.)
  const lone = [{ y: 0, rot: 0, bbox: { l: 0, r: 0, t: 0, b: 0 } }];
  function inSnow({ x, y, R }, edge) { Object.assign(lone[0].bbox, { l: x - R, r: x + R, t: y - R, b: edge }); lone[0].y = edge; return lone; }
  // A round one, as boxes (balllook.js). A click beside it is somebody else's. The same ones as long as it stays where it is.
  function box() {
    if (!ball || ball.going || !ball.still || ball.on?.hangs || !(ball.state === 'lying' || (ball.state === 'offered' && ball.offer.ready))) return null;
    const { x, y, r, on } = ball, top = sky(), { mark } = field;
    if (boxes.of !== ball || boxes.x !== x || boxes.y !== y || boxes.r !== r || boxes.top !== top || boxes.mark !== mark) {
      const list = boxesOn(r, x, y, top), free = on && on.ledge !== world.FLOOR && on.heap?.owner !== FLOOR;
      Object.assign(boxes, { of: ball, x, y, r, top, mark, list: free ? awayFrom(surfaceOf(on), list, kind.press.beside * env.unit, field.S) : list });
    }
    return boxesLeft(ball.offer ? ball.offer.g.me : ball, boxes.list);      // (nor where it is cut: draw)
  }

  return {
    step, draw,
    // The two halves of one, behind whoever got out of it, and the windows in front of what they lie on.
    drawBehind(now) { if (halves.any()) cut(thingBehind({ ledge: halvesOn }), () => halves.draw(now)); },
    // What it needs of the next frame: all there are in the hand and in the air, less while it moves by itself on something, and nothing while it lies.
    level() {
      if (!ball) return halves.any() ? 'active' : 'still';
      if (ball.state === 'inHand' || ball.state === 'flying') return 'fast';
      return ball.state === 'rolling' || ball.state === 'stuck' || ball.state === 'forming' || halves.any() || ball.going || ball.sunk || (ball.state === 'lying' && turns() && Math.abs(askew()) > 1e-6) ? 'active' : 'still';
    },
    // Somebody has one now, and holds it out. False when there is one already.
    offer(offer) {
      if (ball || !field) return false;
      const { x, y } = offer.at();
      begin('offered', x, y, offer.r, { offer, made: offer.units ?? null });
      return true;
    },
    takes, lifts, frees,
    // Whether somebody is in it.
    full: () => ball !== null && full(),
    // How deep in the snow it would lie at x on a surface (units above the edge).
    seatOn: (ledge, x) => seat(field && heapOn(field, ledge), x, own.size),
    // Whether a click can still come for it.
    open: () => things.open(thing),
    // Whether it is still that offer's; and that offer ends: if it is, it bursts.
    offeredBy,
    leave(g) { if (offeredBy(g)) goes('burst'); },
    // Whoever holds it out has it for themselves from now on, and here there is none any more: { x, y, r, angle, units } as it was, nothing of it bursts or falls. Null when it isn't that offer's.
    gives(g) {
      if (!offeredBy(g)) return null;
      heldNow();
      const { x, y, r, angle, made } = ball;
      end();
      return { x, y, r, angle, units: made ?? 0 };
    },
    // Whether it could throw it from there so that it lies at x, near the height y; and it does (false: it can't).
    reaches: (x, y) => ball?.state === 'offered' && !!wayTo(x, y),
    lob(x, y, from = null) {
      const way = ball?.state === 'offered' && wayTo(x, y);
      if (way) falls('gently', way.vx, way.vy, from);
      return !!way;
    },
    // One rolls together on this heap, towards x (`to`: from which side) over `along` units, within `ms`.
    form(heap, x, to, { along, ms }) {
      if (ball || !field) return;
      const from = x - to * along * field.S;
      begin('forming', from, heap.y, 1, { to, along, ms, sofar: 0 });
      ball.on = { heap, at: ball.x - heap.x0 + heap.first * field.S, snowy: snowUnder(heap, within(heap, x)), units: Infinity };
      rests();
    },
    // One that lies there gets so many units of snow more, by the person's rubbing: it grows, as far as it can on that heap, and is theirs.
    fatter(units) {
      if (ball?.state !== 'lying' || !ball.on.heap) return;
      const was = radius();
      grow(Math.min(units, wants(ball.on.heap)));
      Object.assign(ball, { y: ball.y - radius() + was, lies: clockNow(), from: null, made: null });      // (its underside stays where it is)
    },
    // One that lies there makes room for another.
    crumble() { if (ball?.state === 'lying') goes('crumble'); },
    // Gone at once, out of the hand, too, and there is none before the next step. (`stays`: the snow does; what it borrowed of that is where it was again.)
    clear(stays = false) {
      const shell = ball?.shell;
      if (stays && field && ball?.offer) scatters();       // (somebody had it for the person)
      if (!stays) field = null;
      end(); halves.clear();
      if (shell) givesBack(shell);
      field = null;
    },
    // For whoever wants to know: { state, x, y, r, ... } or null. Only to look at.
    now: () => ball,
  };
}
