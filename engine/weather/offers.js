// Who makes a snowball for the person (ball.js), and when: somebody who stands in the snow, has nothing else to do and may ("In the weather" among its
// actions). Twice there is a reason. When enough of it lies for the first time in a snowfall somebody makes one, or when nobody is free for that one
// rolls together by itself. And while snow lies there is another one whenever the pointer comes to rest beside somebody. The numbers are `offers` in snow.js.
//
// Where nobody stands in the snow when the first one is due, somebody goes up into it for that (goingup.js). Where nothing on the page can hold any snow, or not enough of it, somebody
// makes the first one of the flakes it catches.
//
// The pointer doesn't have to come to them: to one that rests not far away the ball is lobbed over, to lie beside it (throwback.js), where that can be done.
//
// It scoops up snow, hops for joy and holds the ball out beside the pointer, never under it. One without hands pushes it together beside its feet, and there it
// lies. After a while it is put down. However that ends, by itself or because it is picked up, clicked or sent off: a ball that nobody took by then
// lies there afterwards, and one the person has in their hand is theirs.
//
// It is asked for as a companion rests (notice in engine/acts.js), so nobody is ever stopped in the middle of something for it. One that was hit makes its
// ball here, too, and throws it back (throwback.js).
import { env, tick, wait, animate, lerp, pick, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { handPoint, spanOf, baseOf, bodyHere } from '../companion.js';
import { can } from '../catalog.js';
import { armOf, armsKind } from '../arms.js';
import { speak } from '../speech.js';
import { props } from '../stage.js';
import { standHere, happyHop } from '../acts.js';
import { pointerAt, calm, restingFor, distanceTo, clearOf, eyesOn } from '../pointer.js';
import * as world from '../world.js';
import { eyeOut } from './reactions.js';
import { scoop } from '../abilities/snowball.js';
import { nudge, handless } from '../abilities/snowballfight.js';
import { catchFlakes, standsInIt, uprightOn } from './moves.js';

const OUT = 300, DOWN = 260;                             // how long it takes to hold it out, and to put it down (ms)

// `ball`: ball.js. idle(): how long nobody has touched the computer, resting(): how long the person hasn't worked. hint(): whether "Throw it!" may be said.
// inTheWay(heap, x1, x2): whether a snowman stands between there, or is being built. goingUp: goingup.js. throws(g, its, threw): throws it over to the pointer (holdOut below, throwback.js).
export function createOffers({ kind, ball, cast, idle, resting = () => Infinity, hint, inTheWay = () => false, goingUp = null, throws = null }) {
  const own = kind.offers, size = kind.ball.size, there = kind.noticing.there;
  let frame = 0, at = 0, field = null, snowfall = null;
  const asked = new WeakMap();                           // a companion -> the frame in which it last asked whether there is something: it rests
  let turn = null;                                       // whose turn it is in this frame: { me, side, first, airy, spot: where it goes up for it }
  let climbs = 0, sought = -Infinity;                    // how many went up for the first one of this snowfall, and when somebody was looked for who could
  let used = null, quiet = -Infinity, missed = 0;        // where the pointer was given one already, and until when that counts; when there is another one after one that nobody took, and how many those were since the last that somebody did
  let first = null, ready = null, looked = -Infinity;    // the snowfall that had its first one; since when there is enough snow for that, looked for when
  let airy = false;                                      // no edge holds enough: it is made of flakes
  let hinted = null;                                     // the snowfall in which "Throw it!" was said
  let maker = null;                                      // whoever makes one or holds it out (their run's token)

  const radius = () => size * env.S;
  // Nobody makes one, and none is held out, in the hand or on its way. (One that lies there makes room.)
  const nobodyHas = () => !maker && (ball.now()?.state ?? 'lying') === 'lying';
  // Where a ball is beside it on that side: held out, and then on the ground. (`at`: where it stands, { ledge, x, y }.)
  const standing = me => ({ ledge: baseOf(me.anchor), x: me.x, y: me.y });
  function ballsAt(me, side, { x, y }) {
    const R = radius(), ground = { x: x + side * ((me.shape.bw / 2 + 1) * me.s + R), y: y - R };
    return [handless(me) ? ground : { x: x + side * (Math.abs(spanOf(me)[side > 0 ? 1 : 0]) * me.s + 0.5 * R), y: y - (me.shape.leg + me.shape.bh * 0.4) * me.s }, ground];
  }
  const groundX = (me, side) => ballsAt(me, side, me)[1].x;
  // Whether it fits there both times: on the surface and the screen, and clear of the pointer.
  function roomAt(me, side, p, at = standing(me)) {
    const { ledge } = at, g = ledge.geom(), R = radius(), { body } = me.look?.design || me.design;
    if (!g || (!handless(me) && armsKind(body) === 'block' && armOf(body.arms, side > 0 ? 'R' : 'L').missing)) return false;
    const balls = ballsAt(me, side, at), { x } = balls[1];
    return x > g.x1 && x < g.x2 && balls.every(ball => ball.x >= R && ball.x <= env.W - R) && world.showsAt(ledge, x, g.y + 1) && !(p && balls.some(ball => Math.hypot(p.x - ball.x, p.y - ball.y) < R + own.clear * env.S));
  }
  // And whether it is in front of nobody else there, or so close that it nearly is.
  function hidesNobody(me, side, at = standing(me)) {
    const near = radius() + env.S, others = cast().filter(o => o !== me && !o.atHome && (o.bbox || o.anchor)).map(bodyHere);
    return !ballsAt(me, side, at).some(({ x, y }) => others.some(({ l, r, t, b }) => x + near > l && x - near < r && y + near > t && y - near < b));
  }
  // The side for it, 0: neither. One where it hides nobody comes before the pointer's, and that before the other.
  function sideFor(me, p) {
    const to = (p ? Math.sign(p.x - me.x) : Math.sign(me.face)) || 1, sides = [to, -to].filter(side => roomAt(me, side, p));
    return sides.find(side => hidesNobody(me, side)) ?? sides[0] ?? 0;
  }
  // Those who can have it beside them, { me, side }: only if none of them can without hiding somebody, any of them.
  function whoFor(p, free) {
    const all = free.map(me => ({ me, side: sideFor(me, p) })).filter(({ side }) => side), best = all.filter(({ me, side }) => hidesNobody(me, side));
    return best.length ? best : all;
  }
  const nearestTo = (p, all) => all.reduce((a, b) => (distanceTo(b.me, p) < distanceTo(a.me, p) ? b : a));
  const may = (me, airy = false) => can(me, 'weather') && !me.evil && (airy ? uprightOn(me) : standsInIt(me)) && (hooks.joins?.(me, null) ?? true);
  // The pointer is beside this one (not on it: the person may be about to pick it up).
  function beside(me, p) { const d = distanceTo(me, p); return d > clearOf(me) && d < own.near * me.s; }
  // Or so near that it can lob one over.
  const lobsTo = (me, p) => !!throws && distanceTo(me, p) > clearOf(me) && distanceTo(me, p) < own.lobs * env.S;
  // A pointer that could be given one: somebody there, not busy with it, and with none already.
  function wants(p) {
    if (!p || !p.hover || used || at < quiet || !field || !calm() || resting() < own.free || restingFor() > own.until || !nobodyHas()) return false;
    const has = ball.now();
    return !has || !isNear(has, p) || (has.r <= size && at - has.lies >= own.ignored[0]);
  }
  const isNear = (it, p) => Math.hypot(it.x - p.x, it.y - p.y) <= own.away * env.S;
  // Nobody took one: the next comes later each time.
  function wasLeft() {
    quiet = clockNow() + own.ignored[Math.min(missed++, own.ignored.length - 1)];
    if (used) used.until = quiet;
  }

  // `began`: the snowfall that is on, or null.
  function step(now, snow, began, flaky) {                  // (`flaky`: there are flakes to catch)
    if (began !== null && began !== snowfall) missed = climbs = 0;
    frame++; at = now; field = snow; snowfall = began ?? snowfall; turn = null;
    const p = pointerAt(), state = ball.now()?.state;
    if (state === 'inHand') { quiet = -Infinity; missed = 0; }
    if (used && (!p || !isNear(used, p) || at >= used.until)) used = null;
    if (restingFor() >= own.rests && wants(p)) {
      const all = whoFor(p, cast().filter(me => asked.get(me) === frame - 1 && (beside(me, p) || lobsTo(me, p)) && may(me)));
      if (all.length) turn = { ...nearestTo(p, all), first: false };
    }
    if (!turn && began !== null && first !== began) firstOne(p, flaky);
  }
  function firstOne(p, flaky) {
    if (idle() >= there) { ready = null; return; }       // (nobody there to throw it: when they are back)
    if (ball.now()) { first = snowfall; ready = null; return; }
    if (!nobodyHas() || resting() < own.free) return;    // (somebody at work: once they pause)
    if (ready === null) {
      if (at - looked < 1000) return;
      looked = at;
      const enough = deepest(), snowed = field.at - snowfall;
      airy = flaky && !enough && snowed >= (field.landOwner.every(owner => owner === null) ? own.catches : own.late);
      if (!enough && !airy) return;
      ready = at;
    }
    const free = whoFor(p, cast().filter(me => asked.get(me) === frame - 1 && may(me, airy)));
    if (free.length) turn = { ...(p ? nearestTo(p, free) : pick(free)), first: true, airy };
    else if (!airy && (turn = goesUp(p))) return;
    else if (at - ready >= own.waits) {
      const place = deepest();
      ready = null;
      if (!place) return;
      first = snowfall;
      ball.form(place.heap, place.x, pick(place.ways));
    }
  }
  // Nobody stands in it: one goes up for it, the nearest to the pointer that has a place beside that. (Looked for now and then only.)
  function goesUp(p) {
    if (!goingUp || climbs >= own.climbs || at - sought < 1000) return null;
    sought = at;
    const free = cast().filter(me => asked.get(me) === frame - 1 && can(me, 'weather') && !me.evil && !standsInIt(me) && (hooks.joins?.(me, null) ?? true));
    if (p) free.sort((a, b) => distanceTo(a, p) - distanceTo(b, p));
    // (There, too, not where the ball could only be in front of somebody, unless that is so everywhere.)
    const clearAt = (me, at) => { const sides = [1, -1].filter(side => roomAt(me, side, p, at)); return !sides.length || sides.some(side => hidesNobody(me, side, at)); };
    for (const me of free.slice(0, 2)) { const spot = goingUp.placeBeside(me, p, at => clearAt(me, at)); if (spot) return { me, first: true, spot }; }
    return null;
  }
  // Where the most snow lies on `columns` side by side that have `deep` units each: { heap, x, ways }, a little beside their middle, the ways it can roll there (from the left: 1) without coming from beyond the end
  // of the edge or of the screen, and where nobody stands if there is such a place. Or null.
  function deepest() {
    let best = null;
    for (const heap of field.heaps.values()) {
      if (heap.goneAt != null) continue;
      const least = Math.max(heap.x0, 0) + radius(), most = Math.min(heap.x0 + heap.n * field.S, env.W) - radius();
      // (One that isn't drawn just now, all in little pieces say, still stands there.)
      const stand = cast().filter(me => (me.bbox || me.anchor) && Math.abs(me.y - heap.y) < 1).map(me => me.bbox ?? bodyHere(me));
      for (let c = 0, n = 0, sum = 0; c < heap.n; c++) {
        if (!heap.show[c] || heap.h[c] < own.deep) { n = sum = 0; continue; }
        n++; sum += heap.h[c];
        if (n > own.columns) { n--; sum -= heap.h[c - own.columns]; }
        const x = heap.x0 + (c + 1 - own.columns / 2) * field.S, half = (own.columns / 2 + kind.ball.along) * field.S;
        if (n < own.columns || inTheWay(heap, x - half, x + half)) continue;
        const ways = [-1, 1].filter(to => { const from = x - to * kind.ball.along * field.S; return Math.min(from, x) >= least && Math.max(from, x) <= most; });
        if (!ways.length) continue;
        const free = !stand.some(({ l, r }) => l < x + half && r > x - half);
        if (!best || (free === best.free ? sum > best.sum : free)) best = { heap, x, ways, free, sum };
      }
    }
    return best;
  }

  // Asked by one that rests: its script, or null.
  function notice(me) {
    asked.set(me, frame);
    if (turn?.me !== me) return null;
    const { side, first: its, airy: caught, spot } = turn, now = snowfall, p = pointerAt();
    turn = null;
    // It didn't come to that: then somebody else makes the first one, and a pointer that still rests there gets another one after a while.
    const never = () => { if (its) { if (first === now) first = null; } else if (used?.until === Infinity) { used = null; quiet = clockNow() + own.ignored[0]; } };
    if (its) { first = now; ready = null; } else used = { x: p.x, y: p.y, until: Infinity };
    const gives = (g, to) => holdOut(g, to, {
      caught, never, throws: q => overTo(g, q),
      // (The first one is for whoever is there: one that was held out somewhere else nobody has turned down.)
      left: () => { const q = pointerAt(), has = ball.now(); if (!its || (q && has && isNear(has, q))) wasLeft(); },
    });
    if (!spot) return g => gives(g, side);
    climbs++;
    return async g => {
      let there = false;
      maker = g;
      try { there = await goingUp.goesUp(g, spot); } finally { if (maker === g) maker = null; if (!there) never(); }
      const to = there && nobodyHas() && resting() >= own.free ? sideFor(me, pointerAt()) : 0;
      if (to) await gives(g, to); else if (there) never();
    };
  }
  // It has one for the pointer: if that rests, not beside it but not far either, it lobs it over (false: that's done). There it waits as one that was put down does.
  // (One that has only just stopped it watches for a moment, whether it stays.)
  async function overTo(g, its) {
    if (!throws) return true;
    const near = () => { const p = pointerAt(); return p?.hover && calm() && !beside(g.me, p) && lobsTo(g.me, p) ? p : null; };
    for (const until = clockNow() + 2 * own.rests; near() && restingFor() < own.rests && clockNow() < until;) await tick(g);
    const p = near();
    if (!p || restingFor() < own.rests) return true;
    return throws(g, its, () => { used = { x: p.x, y: p.y, until: Infinity }; wasLeft(); });
  }
  // One will come for the pointer if it goes on resting beside this one, so that it doesn't begin to play with it first.
  const waits = me => { const p = pointerAt(); return wants(p) && beside(me, p) && may(me) && sideFor(me, p) !== 0; };

  // Makes one and holds it out on that side. never(): it didn't come to that. left(): nobody took it. throws({ arm, low, keeps, inHand, atFeet }): throws it
  // first, once it has it in that arm's hand (inHand(): where that is), or beside its feet (`low`: it has no hands or is smaller than its ball; atFeet()); keeps(at):
  // the ball is at at() from now on. `caught`: it makes it of flakes, where no snow lies. Then it's held out only if that says so; else, if it still has it, it puts it down at once.
  async function holdOut(g, side, { never = () => {}, left = wasLeft, throws = null, caught = false }) {
    const { me } = g, p = me.pose, arm = side > 0 ? 'armR' : 'armL', hand = side > 0 ? 'R' : 'L', bare = handless(me), offer = { g, r: 1, ready: false, at: null };
    let made = null, given = false, taken = false, bubble = null;
    const look = () => { const q = pointerAt(); if (q) eyesOn(me, q); else p.eyes = side > 0 ? 'right' : 'left'; };
    // On the ground beside it (as deep in the snow as it will lie there), and at the end of the arm it holds out.
    const ground = () => { const x = groundX(me, side); return { x, y: me.y - (offer.r + ball.seatOn(baseOf(me.anchor), x)) * env.S }; };
    // (One that is smaller than its ball stands beside it, a little further off, so that what it says can be read.)
    const tooSmall = () => me.bbox && me.y - me.bbox.t < 2 * offer.r * env.S;
    const inHand = () => { const h = handPoint(me, hand), R = offer.r * env.S, y = Math.min(ground().y, h.y - 0.7 * R); return { x: besideEyes(h.x + side * 0.5 * R, y, R), y }; };
    // Far enough out that it hides none of its eyes: a short arm right under a wide face would hold it there.
    const besideEyes = (x, y, R) => {
      const eye = eyeOut(me, side), off = eye ? Math.max(0, eye.top - y, y - eye.bottom) : R;
      return off >= R ? x : side * Math.max(side * x, side * eye.x + Math.sqrt(R * R - off * off));
    };
    const atFeet = () => { const { x, y } = ground(); return { x: bare ? x : x + side * 0.5 * offer.r * env.S, y }; };
    const held = () => (tooSmall() ? atFeet() : inHand());
    // The ball is at at() from now on. (Where it was, once its surface is gone: this run is about to end.)
    const keeps = at => { let was = at(); offer.at = () => (me.anchor ? was = at() : was); };
    // From one of these places to another, in so many ms.
    const goes = (from, to, ms, each = () => {}) => {
      let part = 0;
      keeps(() => { const a = from(), b = to(), k = easeOut(part); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }; });
      return () => animate(ms, g, t => { part = t; each(t); });
    };
    maker = g;
    standHere(me);
    try {
      ball.crumble();                                    // (one that still lies somewhere)
      if (caught && bare) await catchFlakes(g);
      made = bare ? await nudge(g, side) : await scoop(g, undefined, caught ? () => catchFlakes(g) : undefined);
      const q = bare ? { x: made.x, y: made.y } : made.held(), small = 1.5 * me.s / env.S;
      const out = goes(() => q, bare ? ground : held, OUT, t => { offer.r = lerp(small, size, t); });
      offer.r = small;
      if (!ball.offer(offer)) return;
      given = true;
      props.delete(made); made = null;
      if (!bare) Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', [arm]: 'hold' });
      look();
      await out();
      if (!throws || await throws({ arm, low: bare || !!tooSmall(), keeps, inHand, atFeet })) {
        // Look what it has! (Before it can be taken: nobody could click on one that goes up and down.)
        p.eyes = 'closed';
        await happyHop(g, 1);
        look();
        offer.ready = true;
        const until = clockNow() + own.holds, says = hint() && hinted !== snowfall;
        if (says) { hinted = snowfall; bubble = await speak(g, 'Throw it!'); }
        const quietAt = clockNow() + own.says;
        while (clockNow() < until && ball.offeredBy(g) && can(me, 'weather')) {
          look();
          if (bubble && clockNow() >= quietAt) { const said = bubble; bubble = null; await said.close(); }
          await tick(g);
        }
      }
      if (ball.offeredBy(g)) {
        // Nobody wants it now: down beside its feet, once no click can come for it any more.
        offer.ready = false;
        while (ball.offeredBy(g) && ball.open()) await tick(g);
        if (ball.offeredBy(g) && !bare) {
          const down = goes(held, ground, DOWN);
          p.eyes = 'down'; p[arm] = 'side';
          await down();
        }
      }
      if (bubble) { const said = bubble; bubble = null; await said.close(); }
      taken = !ball.offeredBy(g);
      if (taken && ball.now()?.state === 'lying' && hint() && hinted !== snowfall) {       // (thrown over: now it lies there)
        hinted = snowfall; bubble = await speak(g, 'Throw it!');
        await wait(own.says, g);
        const said = bubble; bubble = null; await said.close();
      }
      if (!taken || !ball.now()) return;                 // (or there is no weather any more)
      p[arm] = 'side'; p.eyes = 'closed';
      await happyHop(g, 1);
    } finally {
      if (made) props.delete(made);
      if (bubble) props.delete(bubble);
      if (!given) never(); else if (!taken && ball.offeredBy(g)) left();
      ball.leave(g);
      if (maker === g) maker = null;
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null, blink: false });
      Object.assign(me, { rot: 0, jump: 0 });
    }
  }

  return { step, notice, waits, nobodyHas, makes: me => maker?.me === me, sideFor, holdOut };
}
