// Who makes a snowball for the person (ball.js), and when: somebody who stands in the snow, has nothing else to do and may ("In the weather" among its
// actions). Twice there is a reason. When enough of it lies for the first time in a snowfall somebody makes one, or when nobody is free for that one
// rolls together by itself. And while snow lies there is another one whenever the pointer comes to rest beside somebody. The numbers are `offers` in snow.js.
//
// It scoops up snow and holds the ball out beside the pointer, never under it. One without hands pushes it together beside its feet, and there it
// lies. After a while it is put down. However that ends, by itself or because it is picked up, clicked or sent off: a ball that nobody took by then
// lies there afterwards, and one the person has in their hand is theirs.
//
// It is asked for as a companion rests (notice in engine/acts.js), so nobody is ever stopped in the middle of something for it. One that was hit makes its
// ball here, too, and throws it back (throwback.js).
import { env, tick, animate, lerp, pick, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { handPoint, spanOf, baseOf } from '../companion.js';
import { can } from '../catalog.js';
import { armOf, armsKind } from '../arms.js';
import { speak } from '../speech.js';
import { props } from '../stage.js';
import { standHere, happyHop } from '../acts.js';
import { pointerAt, calm, restingFor, distanceTo, clearOf, eyesOn } from '../pointer.js';
import * as world from '../world.js';
import { scoop } from '../abilities/snowball.js';
import { nudge, handless } from '../abilities/snowballfight.js';
import { standsInIt } from './moves.js';

const OUT = 300, DOWN = 260;                             // how long it takes to hold it out, and to put it down (ms)

// `ball`: ball.js. idle(): how long nobody has touched the computer, resting(): how long the person hasn't worked. hint(): whether "Throw it!" may be said.
// inTheWay(heap, x1, x2): whether a snowman stands between there, or is being built.
export function createOffers({ kind, ball, cast, idle, resting = () => Infinity, hint, inTheWay = () => false }) {
  const own = kind.offers, size = kind.ball.size, there = kind.noticing.there;
  let frame = 0, at = 0, field = null, snowfall = null;
  const asked = new WeakMap();                           // a companion -> the frame in which it last asked whether there is something: it rests
  let turn = null;                                       // whose turn it is in this frame: { me, side, first }
  let used = null, quiet = -Infinity;                    // where the pointer was given one already; when there is another one after one that nobody took
  let first = null, ready = null, looked = -Infinity;    // the snowfall that had its first one; since when there is enough snow for that, looked for when
  let hinted = null;                                     // the snowfall in which "Throw it!" was said
  let maker = null;                                      // whoever makes one or holds it out (their run's token)

  const radius = () => size * env.S;
  // Nobody makes one, and none is held out, in the hand or on its way. (One that lies there makes room.)
  const nobodyHas = () => !maker && (ball.now()?.state ?? 'lying') === 'lying';
  // Whether a ball fits beside it on that side, held out and then on the ground: on the surface and the screen, and clear of the pointer.
  function roomAt(me, side, p) {
    const ledge = baseOf(me.anchor), g = ledge.geom(), R = radius(), { body } = me.look?.design || me.design, bare = handless(me);
    if (!g || (!bare && armsKind(body) === 'block' && armOf(body.arms, side > 0 ? 'R' : 'L').missing)) return false;
    const x = groundX(me, side), out = bare ? x : heldX(me, side), y = bare ? me.y - R : me.y - (me.shape.leg + me.shape.bh * 0.4) * me.s, clear = R + own.clear * env.S;
    const inside = q => q >= R && q <= env.W - R;
    return x > g.x1 && x < g.x2 && inside(x) && inside(out) && world.showsAt(ledge, x, g.y + 1) && !(p && (Math.hypot(p.x - out, p.y - y) < clear || Math.hypot(p.x - x, p.y - me.y + R) < clear));
  }
  const groundX = (me, side) => me.x + side * ((me.shape.bw / 2 + 1) * me.s + radius());
  const heldX = (me, side) => me.x + side * (Math.abs(spanOf(me)[side > 0 ? 1 : 0]) * me.s + 0.5 * radius());
  // On the pointer's side if there is room, else on the other; 0: on neither.
  function sideFor(me, p) {
    const to = (p ? Math.sign(p.x - me.x) : Math.sign(me.face)) || 1;
    return roomAt(me, to, p) ? to : roomAt(me, -to, p) ? -to : 0;
  }
  const may = me => can(me, 'weather') && !me.evil && standsInIt(me) && (hooks.joins?.(me, null) ?? true);
  // The pointer is beside this one (not on it: the person may be about to pick it up).
  function beside(me, p) { const d = distanceTo(me, p); return d > clearOf(me) && d < own.near * me.s; }
  // A pointer that could be given one: somebody there, not busy with it, and with none already.
  function wants(p) {
    if (!p || !p.hover || used || at < quiet || !field || !calm() || restingFor() > own.until || !nobodyHas()) return false;
    const has = ball.now();
    return !has || Math.hypot(has.x - p.x, has.y - p.y) > own.away * env.S;
  }

  // `began`: the snowfall that is on, or null.
  function step(now, snow, began) {
    frame++; at = now; field = snow; snowfall = began ?? snowfall; turn = null;
    const p = pointerAt(), state = ball.now()?.state;
    if (used && (!p || Math.hypot(p.x - used.x, p.y - used.y) > own.away * env.S)) used = null;
    if (state === 'inHand') quiet = -Infinity;
    if (restingFor() >= own.rests && wants(p)) {
      let nearest = Infinity;
      for (const me of cast()) if (asked.get(me) === frame - 1 && beside(me, p) && distanceTo(me, p) < nearest && may(me)) {
        const side = sideFor(me, p);
        if (side) { nearest = distanceTo(me, p); turn = { me, side, first: false }; }
      }
    }
    if (!turn && began !== null && first !== began) firstOne(p);
  }
  function firstOne(p) {
    if (idle() >= there) { ready = null; return; }       // (nobody there to throw it: when they are back)
    if (ball.now()) { first = snowfall; ready = null; return; }
    if (!nobodyHas() || resting() < own.free) return;    // (somebody at work: once they pause)
    if (ready === null) {
      if (at - looked < 1000) return;
      looked = at;
      if (!deepest()) return;
      ready = at;
    }
    const free = cast().filter(me => asked.get(me) === frame - 1 && may(me) && sideFor(me, p));
    if (free.length) {
      const me = p ? free.reduce((a, b) => (distanceTo(b, p) < distanceTo(a, p) ? b : a)) : pick(free);
      turn = { me, side: sideFor(me, p), first: true };
    } else if (at - ready >= own.waits) {
      const place = deepest();
      ready = null;
      if (!place) return;
      first = snowfall;
      ball.form(place.heap, place.x, pick([-1, 1]));
    }
  }
  // Where the most snow lies on `columns` side by side that have `deep` units each: { heap, x }, a little beside their middle. Or null.
  function deepest() {
    let best = null, most = 0;
    for (const heap of field.heaps.values()) {
      if (heap.goneAt != null) continue;
      for (let c = 0, n = 0, sum = 0; c < heap.n; c++) {
        if (!heap.show[c] || heap.h[c] < own.deep) { n = sum = 0; continue; }
        n++; sum += heap.h[c];
        if (n > own.columns) { n--; sum -= heap.h[c - own.columns]; }
        const x = heap.x0 + (c + 1 - own.columns / 2) * field.S, half = (own.columns / 2 + kind.ball.along) * field.S;
        if (n === own.columns && sum > most && !inTheWay(heap, x - half, x + half)) { most = sum; best = { heap, x }; }
      }
    }
    return best;
  }

  // Asked by one that rests: its script, or null.
  function notice(me) {
    asked.set(me, frame);
    if (turn?.me !== me) return null;
    const { side, first: its } = turn, now = snowfall, p = pointerAt();
    turn = null;
    if (its) { first = now; ready = null; } else used = { x: p.x, y: p.y };
    return g => holdOut(g, side, {
      never: () => { if (its && first === now) first = null; },              // (then somebody else makes the first one)
      left: () => { if (!its) quiet = clockNow() + own.ignored; },
    });
  }
  // One will come for the pointer if it goes on resting beside this one, so that it doesn't begin to play with it first.
  const waits = me => { const p = pointerAt(); return wants(p) && beside(me, p) && may(me) && sideFor(me, p) !== 0; };

  // Makes one and holds it out on that side. never(): it didn't come to that. left(): nobody took it. throws({ arm, low, keeps, inHand, atFeet }): throws it
  // first, once it has it in that arm's hand (inHand(): where that is), or beside its feet (`low`: it has no hands or is smaller than its ball; atFeet()); keeps(at):
  // the ball is at at() from now on. Then it's held out only if that says so; else, if it still has it, it puts it down at once.
  async function holdOut(g, side, { never = () => {}, left = () => { quiet = clockNow() + own.ignored; }, throws = null }) {
    const { me } = g, p = me.pose, arm = side > 0 ? 'armR' : 'armL', hand = side > 0 ? 'R' : 'L', bare = handless(me), offer = { g, r: 1, ready: false, at: null };
    let made = null, given = false, taken = false, bubble = null;
    const look = () => { const q = pointerAt(); if (q) eyesOn(me, q); else p.eyes = side > 0 ? 'right' : 'left'; };
    // On the ground beside it (as deep in the snow as it will lie there), and at the end of the arm it holds out.
    const ground = () => { const x = groundX(me, side); return { x, y: me.y - (offer.r + ball.seatOn(baseOf(me.anchor), x)) * env.S }; };
    // (One that is smaller than its ball stands beside it, a little further off, so that what it says can be read.)
    const tooSmall = () => me.bbox && me.y - me.bbox.t < 2 * offer.r * env.S;
    const inHand = () => { const h = handPoint(me, hand), R = offer.r * env.S; return { x: h.x + side * 0.5 * R, y: Math.min(ground().y, h.y - 0.7 * R) }; };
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
      made = bare ? await nudge(g, side) : await scoop(g);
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

  return { step, notice, waits, nobodyHas, sideFor, holdOut };
}
