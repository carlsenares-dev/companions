// The snowball that a person takes, rolls bigger through the snow and throws. There is one on a page at most, and it is this file's in every
// state it is in; no companion's run ever holds more than an offer of it (offers.js). The numbers are `ball` in snow.js.
//
//   offered   somebody holds it out, or it lies beside their feet: it is where the offer says ({ g: their run's token, at(): the place of its middle,
//             r: how large, ready: it can be taken }), until that offer ends, in whatever way. Then it falls from there.
//   forming   it rolls together by itself on a heap
//   lying     on an edge or on the floor: it goes along with that, and waits for somebody
//   inHand    it hangs at the pointer, and takes the snow it comes past; also one that wasn't there before, out of a hill (press.js, takes())
//   flying    thrown, let go, or fallen off something
//   rolling   along an edge, slower and slower
//
// A large one takes somebody along (hits.js decides whom, ride.js is about who sits in it). All it knows of that is its seat, and with somebody in there it never
// comes to lie anywhere: it bursts.
//
// It is one thing of the runtime's (runtime/README.md, Things that can be grabbed). One that lies has boxes. Before it falls, crumbles or sinks away by
// itself it has none, and only goes once the host was told so (`going`): a click meant for it never lands on what is behind it. On its way it has none.
//
// How it moves goes by the time since it was let go, in pieces of the same length (`tick`), however many frames that were: the same throw always
// ends in the same place. A piece is shorter than the ball is, so it never skips anything, neither a window's edge nor a companion.
//
// x and y are its middle and vx and vy its speed, in page pixels (a second); r is its radius in units.
import { env, clamp, lerp, rand, pick, isCurrent } from '../core.js';
import { clockNow } from '../clock.js';
import { idleIsHeld } from '../companion.js';
import { distanceFrom, meetsRound } from '../clickable.js';
import * as world from '../world.js';
import { boxesLeft, cut } from '../cover.js';
import * as fx from '../particles.js';
import { splat, SNOW } from '../abilities/snowball.js';
import { columnAt, heapOn, take, press, put, shareOf } from './field.js';
import { columnsUnder, seatOf } from './ground.js';
import { createBallLook, drawnRadius, onPixels, boxesOn } from './balllook.js';
import { drawFeetRow } from './heaps.js';
import { awayFrom, besideOver, freeNear, isFree } from './room.js';

const FLOOR = 'floor', QUARTER = Math.PI / 2;

// `things`: the runtime's. cast(): everybody on the page. hit(me, ball) says what a companion does about one that touches it: 'through', 'over' (it goes on, with
// a share of its speed less) or 'stop'; each is asked once in a throw. upToNow() brings the field to this moment, before anything of it is changed. thrown(): the person threw it.
// `men`: the snowmen (snowman.js), which it touches and is stopped by as well. stacks(): the person's own ones (stacks.js): a ball that was in their hand (`mine`) stays on one, or becomes one.
export function createBall({ kind, things, cast, hit, men = null, stacks = () => null, upToNow, thrown = () => {} }) {
  const own = kind.ball, { riding, hits: { costs } } = kind, look = createBallLook(kind), SECOND = 1000;
  let field = null, ball = null;
  let fresh = false;                                     // the field is at this moment already
  let edges = null;                                      // what it can come down on, in this step
  const boxes = { of: null, x: 0, y: 0, r: 0, top: 0, mark: 0, list: [] }, drawn = { x: 0, y: 0, R: 0, angle: 0, sky: 0, ground: Infinity, twinkles: false, gold: false, shadow: 0 };      // (kept: nothing is made in a frame while it lies)

  let clicked = -Infinity;                               // when it was last clicked and not moved since: a second time soon after is meant for what lies behind it, and it gives way

  // (placed: the person let go of it there just now, and may take it right up again.)
  const thing = { id: 'snowball', front: true, get lets() { return ball?.state === 'lying'; }, box: () => besideOver(box()), down, placed: () => ball?.state === 'lying' && ball.left !== null && clockNow() - ball.lies < kind.press.fresh && Math.abs(ball.x - ball.left) < radius() };
  const radius = (r = ball.r) => r * field.S;
  const sky = () => world.ceiling() ?? 0;                // where the screen begins
  const turns = () => !idleIsHeld();

  function begin(state, x, y, r, more) {
    ball = { state, x, y, r, angle: 0, vx: 0, vy: 0, at: clockNow(), rest: 0, offer: null, going: null, hand: null, mine: false, aside: 0,
      on: null, lies: 0, sunk: 0,                        // lying: what on (rests), since when, how far it has sunk away
      let: null, top: y, met: null, left: null,          // on its way: how it was let go ('gently', 'dropped', 'thrown'), its highest point since, whom it met, and where the person let go of it
      pushed: null, to: null,                            // how it gets on with what pushes it (isStuck), and where it rolls to from a place without room for it (lie)
      ...EMPTY, still: false, shown: { x, y }, ...more };
    ball.seat = seatIn(ball);
    things.add(thing);
  }
  function end() { if (ball) { ball = null; things.remove(thing); } }
  // It is one of the person's own on the snow from now on (stacks.js).
  function setDown() { ball.put = true; end(); }
  // Before it goes by itself: no click is taken any more, and once the host knows it goes ('fall', 'crumble' or 'sink').
  function goes(how) { if (ball.going !== 'crumble') ball.going = how; }

  // ---------- who is in it ----------
  // Its seat: free, somebody's who was hit and has yet to get in (`rider`), or taken (`since` when). Whoever it is for is { current(): whether it still does
  // that, reaches(angle, R): how far under the middle of a ball of R pixels it gets with the ball turned like that, put(shown): puts it into place in one that is
  // shown there }. `lift`: the ball is drawn so many pixels higher than it is, over a head that is under it. That takes `needed`; `bumped`: it is past the
  // highest point of that. `trembles`: for how long it does.
  const EMPTY = { rider: null, since: null, lift: 0, needed: 0, bumped: false, trembles: 0 };
  const onItsWay = () => ball.state === 'flying' || ball.state === 'rolling', taken = () => ball.since !== null;
  const seatIn = mine => ({
    free: () => ball === mine && !mine.rider,
    reserve(rider) { mine.rider = rider; },
    // It gets in. False when it can't: the ball is gone by now, or lies there, and then its seat is nobody's any more.
    take(rider) {
      if (ball !== mine || mine.rider !== rider) return false;
      mine.since = clockNow();
      return true;
    },
    // It isn't in there any more, or won't be: the ball goes on alone. (A second time that changes nothing.)
    leave(rider) { if (mine.rider === rider) Object.assign(mine, { rider: null, since: null, trembles: 0 }); },
    holds: rider => ball === mine && mine.rider === rider && taken(),
  });
  // Once in a frame, after the last piece of its way: where the ball is shown, over a head that is under it, and whoever is in it goes there with it.
  function carries(dt) {
    const { rider, lift, needed } = ball, edge = taken() ? edgeUnder(ball.x, ball.y) : null;
    ball.lift = 0; view();
    const needs = edge ? Math.max(0, Math.ceil(drawn.y + rider.reaches(ball.angle, drawn.R) - edge.y)) : 0;
    ball.lift = Math.max(needs, lift - riding.falls * field.S * dt / SECOND); ball.needed = needs;
    if (!needs) ball.bumped = false;
    else if (needs < needed && !ball.bumped) { ball.bumped = true; specks(riding.specks, ball.x, edge.y, ball.vx); }
    if (taken()) { view(); rider.put(drawn); }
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
  function wallBetween(x0, x1, y) {
    const to = Math.sign(x1 - x0), R = radius();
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
    Object.assign(ball, { state: 'lying', on, lies: at, vx: 0, vy: 0, let: null, met: null, going: null, ...EMPTY });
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
      if (c < 0 && (heap.owner !== FLOOR || ball.x < 0 || ball.x > field.W)) { goes('fall'); return false; }
      if (c >= 0) on.units = Math.min(on.units, seat(heap, ball.x)); else if (on.units === Infinity) on.units = 0;      // (one that forms where something is in front)
      if (on.snowy && c >= 0 && !snowUnder(heap, ball.x)) goes('sink');      // (it melted)
    } else {
      const g = on.ledge?.geom();
      if (!g || on.at > g.x2 - g.x1 || !(on.ledge === world.FLOOR || world.showsAt(on.ledge, g.x1 + on.at, g.y + 1))) { goes('fall'); return false; }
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
  function specks(n, x, y, speed) {
    const { S } = field;
    for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-0.5, 0.5) * radius(), y, vx: speed * rand(-0.35, 0.15) + rand(-9, 9) * S, vy: -rand(8, 24) * S, g: 90 * S,
      life: rand(260, 420), size: rand(0.5, 1), color: pick(SNOW), fade: 1 });
  }

  // ---------- in the hand ----------
  function down(pt) {
    if (!ball || (ball.state !== 'lying' && ball.state !== 'offered')) return null;
    const R = radius(), t = clockNow();
    Object.assign(ball, { state: 'inHand', mine: true, offer: null, going: null, on: null, sunk: 0, at: t, hand: { ...handAt(pt, t, clamp(ball.x - pt.x, -R, R), clamp(ball.y - pt.y, -R, R)), lay: ball.state === 'lying' } });
    return held();
  }
  const handAt = (pt, t, dx, dy) => ({ x: pt.x, y: pt.y, dx, dy, near: null, drawnX: 0, drawnY: 0, on: null, over: 0, slips: 0, grown: 0, swells: Infinity, snow: 0, from: pt, went: 0, trail: [{ t, x: pt.x, y: pt.y }] });
  function held() {
    const mine = ball, holds = () => ball === mine && ball.state === 'inHand';
    return {
      move(at) { if (holds()) point(at); },
      up(at) { if (holds()) { point(at); letGo(); } },
      cancel() { if (holds()) { carry(); falls('gently'); } },
    };
  }
  // Pressed into a hill (press.js): one is in the hand from nothing, of the snow around that place. Any other one makes room for it. Null when that can't be: somebody is in the other one, or too little lies there.
  function takes(pt, heap) {
    if (!field || field.heaps.get(heap.owner) !== heap || heap.goneAt != null || (ball && taken())) return null;
    const r = scoops(heap, pt.x);
    if (!r) return null;
    makesRoom();
    begin('inHand', pt.x, pt.y, r, { mine: true, hand: { ...handAt(pt, clockNow(), 0, 0), swells: r } });
    return held();
  }
  function makesRoom() { if (ball) { if (onItsWay()) bursts(); else crumbles(); } }
  // The uppermost one of a stack, its middle at (x, y): it is in the hand from now on, where it was. Null as above.
  function lifts(pt, { x, y, r, angle }) {
    if (!field || (ball && taken())) return null;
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
  }

  // ---------- on its way ----------
  // Let go from where it is: 'gently' (an offer that ended, only clicked, taken out of the hand, thrown back) it hits nobody and lies wherever it comes down; 'dropped' by
  // the person, or 'thrown'.
  function falls(how, vx = 0, vy = 0) {
    Object.assign(ball, { state: 'flying', let: how, vx, vy, at: clockNow(), rest: 0, top: ball.y, met: new Set(), left: null, pushed: null, to: null, offer: null, going: null, hand: null, on: null });
  }
  function moves(at, dt) {
    lookAround();
    if (ball.rider && !ball.rider.current()) ball.seat.leave(ball.rider);
    if (taken() && at - ball.since >= riding.lasts) { bursts(ball.state === 'rolling' ? edgeUnder(ball.x, ball.y) : null); return; }
    for (ball.rest += dt; ball?.rest >= own.tick && (ball.state === 'flying' || ball.state === 'rolling'); ball && (ball.rest -= own.tick)) (ball.state === 'flying' ? fly : roll)(own.tick / SECOND);
    if (ball) carries(dt);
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
    const slides = ball.mine && !taken() ? stacks()?.meets(ball, { x, y, vx, vy }, s) : null;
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
    if (ball.let === 'thrown' && ball.r < own.small) { bursts(edge); return; }
    // It comes down with its weight.
    specks(Math.round(clamp(ball.r * speed / field.S / 60, 2, 16)), ball.x, ball.y + radius(), 0);
    if (edge.heap) dent(edge.heap);
    const aside = makesWay();
    ball.vx = aside || (ball.let === 'thrown' ? ball.vx * own.keeps : 0);
    if (Math.abs(ball.vx) > own.stops * field.S || taken()) Object.assign(ball, { state: 'rolling', vy: 0 }); else lie(edge, clockNow());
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
  const makesWay = () => (ball.mine && !taken() && !stacks()?.isHard(ball) ? (stacks()?.pushes(ball) ?? 0) * kind.stack.slides.along * field.S : 0);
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
    ball.vx = to * Math.max(0, Math.abs(ball.vx) - (taken() ? riding : own).slows * S * s);
    const R = radius(), x1 = x0 + ball.vx * s, side = to < 0 && x1 - R <= 0 ? 0 : to > 0 && x1 + R >= W ? W : wallBetween(x0, x1, y0);
    if (met()) return;
    const blocked = side !== null || (here?.ledge === world.FLOOR && world.home() && x1 > here.x2);
    if (blocked && (taken() || Math.abs(ball.vx) >= own.throws.least * S)) { bursts(here); return; }
    if (blocked && aside) { gives(); return; }
    if (here && !taken() && (blocked || Math.abs(ball.vx) <= own.stops * S)) { settles(here); return; }
    const edge = edgeUnder(x1, y0), lies = edge && edge.y - seat(edge.heap, x1) * S;
    if (turns()) ball.angle += (x1 - x0) / R;
    ball.x = x1;
    if (!edge || lies - y0 - R > (own.sits + 1) * S) { Object.assign(ball, { state: 'flying', vy: 0, top: y0, to: null }); return; }
    ball.y += clamp(lies - y0 - R, -own.follows * S * s, own.follows * S * s);
    // (With somebody in it, it never comes to lie there.)
    if (taken() && Math.abs(ball.vx) <= own.stops * S) { ball.vx = 0; ball.trembles += s * SECOND; if (ball.trembles >= riding.trembles) bursts(edge); return; }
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
    for (const me of cast()) if (me.hit && !ball.met.has(me) && meetsRound(me.hit, x, y, radius())) {
      const { l, r: right, t, b } = me.bbox;
      (touched ??= []).push({ who: me, far: distanceFrom(me.hit, x, y), at: { x: (l + right) / 2, y: (t + b) / 2 }, asks: hit });
    }
    for (const man of men?.touchable() ?? []) if (!ball.met.has(man) && (!man.own || taken() || stacks().isHard(ball))) {
      const { far, at } = men.nearest(man, x, y);
      if (far <= radius()) (touched ??= []).push({ who: man, far, at, asks: men.hit });
    }
    if (touched?.length > 1) touched.sort((a, b) => a.far - b.far);
    for (const { who, at, asks } of touched ?? []) {
      if (vx * (at.x - x) + vy * (at.y - y) <= 0) continue;
      const mine = ball;
      ball.met.add(who);
      const answer = asks(who, { x, y, r, vx, vy, thrown: ball.let === 'thrown', seat: ball.seat, met: ball.met });
      if (ball !== mine) return true;                    // (it was taken away meanwhile)
      if (answer === 'stop') { bursts(); return true; }
      if (answer === 'over') ball.vx *= 1 - costs;
    }
    return false;
  }
  // Where no snow may lie at the bottom of the screen a ball does all the same, as on any edge without snow. Only one that bursts there leaves nothing.
  const bare = edge => edge.ledge === world.FLOOR && !field.bottom;
  // It bursts: against something, or on an edge, which keeps some of its snow.
  function bursts(edge = null) {
    const { x, y, r } = ball, { S } = field, R = radius(), heap = edge?.heap, power = clamp(r / own.size, 0.8, 1.8), pieces = Math.min(r * 2.5, own.bursts - Math.ceil(14 * power) - 1);
    splat(x, edge ? y + R / 2 : y, S, { power, ground: edge && !heap && !bare(edge) ? { x, y: edge.y } : null });
    for (let k = 0; k < pieces; k++) fx.emit({ kind: 'square', x: x + rand(-0.8, 0.8) * R, y: y + rand(-0.6, 0.8) * R, vx: ball.vx * rand(-0.15, 0.2) + rand(-1, 1) * (12 + 3 * r) * S, vy: -rand(4, 16 + 2 * r) * S, g: 130 * S,
      life: rand(380, 620), size: rand(1, 1 + r / 5), color: pick(SNOW), fade: 1 });
    if (heap) leaves(heap);
    end();
  }
  // Its snow comes down on as many columns as it is wide, most of it in the middle.
  function leaves(heap) {
    const { r } = ball, n = Math.max(1, Math.round(2 * r)), units = own.holds * r * r * kind.lumps.leaves, x = within(heap, ball.x) - (n - 1) / 2 * field.S;
    upToNow();
    for (let i = 0; i < n; i++) put(field, heap, x + i * field.S, units * shareOf(i, n), field.fell);
    if (heap.dirty) heap.waits = false;
  }

  // ---------- each frame ----------
  function step(at, now) {
    field = now; fresh = false;
    if (!ball) return;
    if (ball.state === 'inHand') { carry(); return; }
    const dt = clamp(at - ball.at, 0, kind.steps.longest);
    ball.at = at;
    const shut = () => !things.open(thing);
    if (ball.state === 'offered') {
      if (!isCurrent(ball.offer.g)) goes('fall');
      if (ball.going && shut()) falls('gently');
    } else if (ball.state === 'forming') {
      forms(at, dt);
    } else if (ball.state === 'lying') {
      const lies = rests(), { going } = ball;
      if (ball.sunk) { if (lies) sinks(dt); else end(); return; }
      if (turns()) straightens(dt);
      if (lies && !going && at - ball.lies >= (ball.r > own.lies.from ? own.lies.big : own.lies.other)) goes('sink');
      if (!ball.going || !shut()) return;
      if (ball.going === 'fall') falls('gently');
      else if (ball.going === 'crumble') crumbles();
      else sinks(dt);
    }
    if (ball && onItsWay()) moves(at, dt);
  }
  // It comes to lie straight, whichever of its four sides is down.
  const askew = () => ball.angle - Math.round(ball.angle / QUARTER) * QUARTER;
  function straightens(dt) { const off = askew(), step = own.rights * dt / SECOND; ball.angle -= Math.abs(off) <= step ? off : Math.sign(off) * step; }
  function sinks(dt) { ball.sunk += Math.max(dt, 1) / own.sinks; if (ball.sunk >= 1) end(); }
  function crumbles() {
    splat(ball.x, ball.y, field.S, { power: 0.7 });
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

  // One that is held out is where its offer says, and as large.
  function heldNow() { const { offer } = ball; Object.assign(ball, offer.at()); ball.r = offer.r; }
  // Where it is drawn: between two pieces of its way, where it would be by now.
  function view() {
    const { sunk, trembles } = ball, ahead = onItsWay() ? ball.rest / SECOND : 0, R = drawnRadius(ball.r);
    const aside = trembles ? (Math.floor(trembles / 50) % 2 ? 1 : -1) * riding.shakes * field.S : 0;
    drawn.R = R; drawn.angle = ball.angle;
    drawn.x = onPixels(ball.x + ball.vx * ahead + aside, R);
    drawn.y = onPixels(ball.y + ball.vy * ahead + 2 * sunk * radius() - ball.lift, R);
  }
  function draw(now) {
    if (!ball) return;
    const { state, sunk } = ball;
    if (state === 'offered') heldNow();
    if (!taken()) view();                                // (with somebody in it that is done already)
    ball.still = Math.abs(ball.x - ball.shown.x) <= 0.5 && Math.abs(ball.y - ball.shown.y) <= env.S;
    ball.shown.x = ball.x; ball.shown.y = ball.y;
    drawn.ground = sunk ? ball.y + radius() : Infinity; drawn.sky = sky();
    drawn.twinkles = state === 'lying' && !ball.going; drawn.gold = state === 'offered' && !ball.going;
    drawn.shadow = state !== 'lying' || sunk || ball.on.hangs ? 0 : ball.on.units >= 1 ? 2 : 1;
    cut(state === 'offered' ? ball.offer.g.me.behind : null, () => look(ball.r, now, drawn));      // (held out, it is behind the windows that one is behind)
    if (drawn.shadow === 2 && ball.on.heap) drawFeetRow(field, inSnow(drawn, ball.on.heap.y));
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
    return ball.offer ? boxesLeft(ball.offer.g.me, boxes.list) : boxes.list;      // (held out, it is cut there like whoever holds it: draw)
  }

  return {
    step, draw,
    // What it needs of the next frame: all there are in the hand and in the air, less while it moves by itself on something, and nothing while it lies.
    level() {
      if (!ball) return 'still';
      if (ball.state === 'inHand' || ball.state === 'flying') return 'fast';
      return ball.state === 'rolling' || ball.state === 'forming' || ball.going || ball.sunk || (ball.state === 'lying' && turns() && Math.abs(askew()) > 1e-6) ? 'active' : 'still';
    },
    // Somebody has one now, and holds it out. False when there is one already.
    offer(offer) {
      if (ball || !field) return false;
      const { x, y } = offer.at();
      begin('offered', x, y, offer.r, { offer });
      return true;
    },
    takes, lifts,
    // How deep in the snow it would lie at x on a surface (units above the edge).
    seatOn: (ledge, x) => seat(field && heapOn(field, ledge), x, own.size),
    // Whether a click can still come for it.
    open: () => things.open(thing),
    // Whether it is still that offer's; and that offer ends: if it is, it falls.
    offeredBy: g => ball?.state === 'offered' && ball.offer.g === g,
    leave(g) { if (ball?.state === 'offered' && ball.offer.g === g) goes('fall'); },
    // Whether it could throw it from there so that it lies at x, near the height y; and it does (false: it can't).
    reaches: (x, y) => ball?.state === 'offered' && !!wayTo(x, y),
    lob(x, y) {
      const way = ball?.state === 'offered' && wayTo(x, y);
      if (way) falls('gently', way.vx, way.vy);
      return !!way;
    },
    // One rolls together on this heap, towards x (`to`: from which side) over `along` units, within `ms`.
    form(heap, x, to, { along = own.along, ms = own.forms } = {}) {
      if (ball || !field) return;
      const from = x - to * along * field.S;
      begin('forming', from, heap.y, 1, { to, along, ms, sofar: 0 });
      ball.on = { heap, at: ball.x - heap.x0 + heap.first * field.S, snowy: snowUnder(heap, within(heap, x)), units: Infinity };
      rests();
    },
    // One that lies there gets so many units of snow more: it grows, as far as it can on that heap.
    fatter(units) { if (ball?.state === 'lying' && ball.on.heap) { grow(Math.min(units, wants(ball.on.heap))); ball.lies = clockNow(); } },
    // One that lies there makes room for another.
    crumble() { if (ball?.state === 'lying') goes('crumble'); },
    // Gone at once, out of the hand, too, and there is none before the next step.
    clear() { end(); field = null; },
    // For whoever wants to know: { state, x, y, r, ... } or null. Only to look at.
    now: () => ball,
  };
}
