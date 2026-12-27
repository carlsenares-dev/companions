// Companions behind windows. Everything is drawn over all of the host's windows; where the host says that these really lie
// over each other (`layered` in its world), a window in front of the one a companion is on is in front of that companion,
// too: it is drawn cut off there, with all it has with it, takes no clicks there, and is seen again when the window goes.
//
// me.behind: the ids of the windows it is behind, worked out once a frame from where everything is now (lookBehind).
//   At rest and moving along a surface: those in front of what it is on (the floor lies on what the host says: world.js).
//   In a hop, a flight or a fall: those it was behind as it set off, until all of it has been clear of all of them once. From
//   then on it is in front of everything until it arrives. One that arrives before that stays behind them until it is clear.
//   In the hand and up in the air it is in front of everything. On somebody's head, or carried by somebody (me.carrier:
//   abilities/footing.js), it is behind what that one is behind.
//   Whoever a big attack in a duel is about (bigAttack in duel.js) is in front of everything from then on until the duel is over, unless the
//   host's world says `attacksInFront: false`. After it one goes back behind a window only once clear of it, so that nobody vanishes from one frame to the next,
//   and doesn't stay there: it moves on to where it can be seen (runtime/sight.js). Clicks there are the window's all the while.
// A window with `cuts: false` hides what is under it, and nothing is cut there (the strip of a Dock is wider than the Dock).
//
// Without `layered` nobody is ever behind anything, and the website's script has nothing of this file (web/build.mjs).
import { env, clamp } from './core.js';
import { clockNow } from './clock.js';
import { baseOf, bodyAt, bodyHere, cast, spotPoint, spotScale } from './companion.js';
import { bigAttack } from './duel.js';
import { hooks } from './hooks.js';
import { FLOOR, attacksInFront, ceiling, layered, standing, viewport, windowList, zOfLedge } from './world.js';

const NONE = [];

// ---------- rectangles: { l, t, r, b } ----------
const meet = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
const around = (a, b) => ({ l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b) });
const grown = ({ l, t, r, b }, by) => ({ l: l - by, t: t - by, r: r + by, b: b + by });
// What is left of a box without what lies in these, however they overlap: boxes beside each other, none over another.
export function without(box, holes) {
  let left = [box];
  for (const h of holes) left = left.flatMap(q => (meet(q, h) ? beside(q, h) : [q]));
  return left;
}
function beside({ l, t, r, b }, h) {
  const top = Math.max(t, h.t), bottom = Math.min(b, h.b);
  return [{ l, t, r, b: top }, { l, t: bottom, r, b }, { l, t: top, r: h.l, b: bottom }, { l: h.r, t: top, r, b: bottom }].filter(q => q.l < q.r && q.t < q.b);
}

// ---------- who is behind which windows ----------
// A companion's way: the surface it is on (null: on its way), the one it came from, and the windows from there that it hasn't been clear of yet.
const ways = new WeakMap(), START = { on: null, from: null, past: NONE };
// The windows it belongs behind, and those of them it is in front of all the same, for a big attack. me.behind is what is left: where it is drawn cut off.
const under = new WeakMap(), above = new WeakMap();
const belongs = me => under.get(me) ?? me.behind ?? NONE;   // (a snowball or a snowman, which is no companion, says itself what it is behind)
// The windows that keep their clicks from it: those, and all of them while a big attack has it up in the air, wherever it was before. That is
// about clicks only, and over with the frame in which it's down again: nobody is behind a window because of it, nor has to go away from one.
// (Its own feet count, not those of whoever throws it, and a hop counts, too: it bounces as it comes down.)
const aloft = new WeakMap(), keepClicks = me => aloft.get(me) ?? belongs(me);

// Whether its feet are on a surface that it only moves along (a hop's goal is me.along from its beginning). It comes in and goes off
// along the floor from beyond its ends.
function feetOn(me, l) {
  const g = l?.geom();
  return !!g && Math.abs(g.y - me.y) <= 2 && (l === FLOOR || (me.x >= g.x1 - 2 && me.x <= g.x2 + 2));
}
// What it rests on, moves along, or has just begun to leave. (A chair and a bed stand on the floor: acts.js, furnitureLedge.)
function surfaceOf(me, way) {
  if (me.anchor && !me.moving) { const base = baseOf(me.anchor); return !base.geom() ? null : base.kind === 'chair' || base.kind === 'bed' ? FLOOR : base; }
  return [me.along, way.on, me.dest ? null : way.from].find(l => feetOn(me, l)) ?? null;      // (from: back on it from a move of its own by hand)
}
const known = l => l === FLOOR || windowList().some(w => w.id === l.ownerId);
const inFrontOf = l => (known(l) ? windowList().filter(w => w.z > zOfLedge(l) && w.cuts !== false).map(w => w.id) : NONE);
// Those of these windows it still is behind on its way from there: not one that was closed, nor one that its own was put in front of.
function stillBehind(me, ids, from) {
  if (!ids.length) return NONE;
  const front = from && known(from) ? inFrontOf(from) : windowList().map(w => w.id), still = ids.filter(id => front.includes(id));
  return holes(still).some(h => meet(h, withAll(me))) ? still : NONE;
}
function behindOf(me) {
  if (me.held || me.atHome) { ways.delete(me); return NONE; }
  const way = ways.get(me) ?? START, on = surfaceOf(me, way);
  if (!on) {
    const past = stillBehind(me, belongs(me), way.from);
    ways.set(me, { on, from: way.from, past });
    return past;
  }
  const front = inFrontOf(on), past = stillBehind(me, way.past, way.from).filter(id => !front.includes(id));
  ways.set(me, { on, from: past.length ? way.from : on, past });
  return past.length ? [...front, ...past] : front;
}
// Who takes it along: whoever has it (footing.js), or whose head it sits on.
const hostOf = me => me.carrier?.by ?? ways.get(me)?.on?.host;
// Once a frame, when everybody is where they are in it, and before they are drawn.
export function lookBehind() {
  const all = layered(), big = all && attacksInFront() ? bigAttack() : null;
  for (const me of cast) {
    if (me.carrier && !me.carrier.has()) me.carrier = null;  // (set down: that's over for good)
    under.set(me, all ? behindOf(me) : NONE);
  }
  for (const me of cast) {                                   // (somebody else may take that one along)
    let host = hostOf(me);
    for (let n = cast.length; n > 0 && host && hostOf(host); n--) host = hostOf(host);
    if (host) under.set(me, belongs(host));
    const ids = belongs(me), was = above.get(me) ?? NONE, inIt = !!big?.includes(host ?? me);
    if (inIt && (!ways.get(me)?.on || me.jump > 0)) aloft.set(me, windowList().filter(w => w.cuts !== false).map(w => w.id)); else aloft.delete(me);
    const front = inIt ? ids : was.length ? was.filter(id => ids.includes(id) && holes([id]).some(h => meet(h, withAll(me)))) : NONE;
    if (front !== was) above.set(me, front);
    me.behind = front.length ? ids.filter(id => !front.includes(id)) : ids;
    if (!host) continue;
    // Let go of, it is on its way from where that one is.
    const { on, from } = ways.get(host) ?? START;
    if (!ways.get(me)?.on?.host) ways.set(me, { on: null, from: on ?? from, past: NONE });
  }
  standing(all ? cast.flatMap(me => {
    const on = ways.get(me)?.on;                             // (of an edge in pieces, the one under its feet: edges.js)
    return on ? [{ me, ledge: on.pieceAt?.(me.x) ?? on }] : NONE;
  }) : NONE);
  for (const me of cast) if (!unseen(me)) hidden.delete(me); else if (!hidden.has(me)) hidden.set(me, clockNow());
}
// It is put somewhere by hand or by the host: what it was behind doesn't count any more.
export function leavesAll(me) { for (const map of [ways, hidden, under, above, aloft]) map.delete(me); me.behind = NONE; }

// ---------- how long ----------
const hidden = new WeakMap();                              // a companion -> since when all of it has been covered, in one go
export const hiddenFor = me => (hidden.has(me) ? clockNow() - hidden.get(me) : 0);
// Whether it came to rest in front of windows that still cover some of it, from behind of which it came.
export const pastWindows = me => !!ways.get(me)?.past.length && !me.moving;
// Whether some of it shows over windows that it belongs behind, now that the big attack is over.
export const overWindows = me => !me.moving && !bigAttack() && cutAt(me, above.get(me));
// It found nowhere to go: it isn't asked again for as long, and what it rests on is in front of windows it only came from behind of.
export function staysHidden(me) { const { on } = ways.get(me) ?? START; if (on) ways.set(me, { on, from: on, past: NONE }); above.delete(me); hidden.set(me, clockNow()); }

// ---------- where it is ----------
// The box around its body as it is now: standing or sitting there, and as it was last drawn (an arm raised, wings), where that is by now.
const bodyNow = me => around(bodyHere(me), drawnNow(me));
// Only what was drawn of it (nothing yet: its body). Whoever leans at a window's side is narrower than that body.
function drawnNow(me) {
  const { bbox, hit } = me;
  if (!bbox || !hit) return bodyHere(me);
  const x = me.x - hit.x, y = me.y - me.jump + me.bob - hit.y;
  return { l: bbox.l + x, t: bbox.t + y, r: bbox.r + x, b: bbox.b + y };
}
// With what it carries, or hangs from.
const withAll = me => grown(bodyNow(me), (me.chute > 0 ? 16 : me.pose.hold ? 8 : 0) * me.s);

// Where these windows are drawn over what is behind them: one that moves, where it will be by the time the picture shows.
const holes = ids => (ids.length ? windowList().filter(w => ids.includes(w.id)).map(w => w.ahead ?? w) : NONE);

// Whether windows cover all of it that is on the screen, and whether they cover any of it.
export function unseen(me) {
  if (!me.behind?.length) return false;
  const on = onScreen(bodyNow(me));
  return on.l < on.r && on.t < on.b && !without(on, holes(me.behind)).length;
}
const cutAt = (me, ids) => !!ids?.length && holes(ids).some(h => meet(h, onScreen(drawnNow(me))));
export const cutOff = me => cutAt(me, me.behind);
function onScreen({ l, t, r, b }) {
  const top = ceiling() ?? 0;
  return { l: clamp(l, 0, env.W), t: clamp(t, top, env.H), r: clamp(r, 0, env.W), b: clamp(b, top, env.H) };
}
// Whether nothing would cover any of it in a place it could go to, neither what is in front of that nor what it is behind now.
export function showsWholeAt(me, spot) {
  const pt = spotPoint(me, spot);
  if (!pt) return false;
  const body = bodyAt(me, pt.x, pt.y, spotScale(me, spot), spot.rest);
  return !holes([...inFrontOf(baseOf(spot)), ...belongs(me)]).some(h => meet(h, body));
}
// Whether at least half of its body, as large as it is on this surface at x, would be behind the windows in front of that: no place to come down
// on, to be put down on or to go to. Not so for the surface it is on, or has just left: who gets covered where it is stays there.
export function hiddenOn(me, ledge, x) {
  const g = layered() && ledge !== FLOOR && ledge.geom(), { on, from } = ways.get(me) ?? START;
  if (!g || ledge.id === (on ?? from)?.id) return false;
  const body = onScreen(bodyAt(me, x, g.y, spotScale(me, { ledge }))), area = q => (q.r - q.l) * (q.b - q.t);
  return area(body) > 0 && 2 * without(body, holes(inFrontOf(ledge))).reduce((sum, q) => sum + area(q), 0) <= area(body);
}
// The windows that somebody behind them isn't cut off at: whoever these hide would lie over them, and moves on (visibleOn in
// world.js, for the runtime's follow). Where the windows don't cover anybody that's all of them.
export const hiding = () => (layered() ? windowList().filter(w => w.cuts === false) : windowList());
// Whether that point of it is a window's, for clicks: also one it is in front of only for a big attack.
export const coveredAt = (me, x, y) => holes(keepClicks(me)).some(h => x >= h.l && x < h.r && y >= h.t && y < h.b);

// What is left of its boxes for clicks ({ x, y, width, height } each) beside those windows. The parts that such a window cuts, or lies right
// beside, are `exact`: a click over it is the window's own, so a host makes none of them any larger (desktop/app/regions.js).
const BESIDE = 4;                                          // px
export function boxesLeft(me, boxes) {
  const over = holes(keepClicks(me));
  return over.length ? boxes.flatMap(box => {
    const { x, y, width, height } = box, whole = { l: x, t: y, r: x + width, b: y + height }, near = over.filter(h => meet(grown(h, BESIDE), whole));
    return near.length ? without(whole, near).map(({ l, t, r, b }) => ({ x: l, y: t, width: r - l, height: b - t, exact: true })) : [box];
  }) : boxes;
}

// ---------- drawing ----------
// What a thing on the screen is behind: whatever its owner is. One of nobody goes by whom it is about, or by what it stands on.
export function thingBehind({ owner, me = owner, ledge }) {
  return me ? me.behind ?? NONE : ledge && layered() ? inFrontOf(ledge) : NONE;
}
// Draws with everything cut off at these windows, sharply along their edges: they are one area, wherever they overlap. `box`
// gives one in which all of the drawing lies, when that is known: nothing is cut while none of them comes near.
export function cut(ids, draw, box = null) {
  let near = NONE;
  if (ids?.length) { const all = holes(ids), its = box?.(); near = its ? all.filter(h => meet(h, its)) : all; }
  if (!near.length) return draw();
  const { ctx } = env, dpr = viewport().dpr ?? 1, on = v => Math.round(v * dpr) / dpr;      // (whole pixels of the screen: no soft seam between two of them)
  ctx.save(); ctx.beginPath();
  for (const { l, t, r, b } of without({ l: -1e5, t: -1e5, r: 1e5, b: 1e5 }, near)) ctx.rect(on(l), on(t), on(r) - on(l), on(b) - on(t));
  ctx.clip();
  draw();
  ctx.restore();
}
// The box in which all of it is drawn: with a hat put on, a parachute that opens.
export const drawnIn = me => () => grown(me.bbox ?? bodyHere(me), 24 * me.s);

// An effect that begins at a point is the companion's it begins at, the nearest one's: it goes on behind the same windows. Null: it can't
// be seen at all, as nothing of that companion can.
function effectBehind(x, y, owner) {
  if (owner) return unseen(owner) ? null : owner.behind ?? NONE;
  let best = null, least = Infinity;
  if (layered()) for (const me of cast) {
    if (me.alpha <= 0 || !meet(grown(bodyNow(me), 6 * me.s), { l: x, t: y, r: x + 1, b: y + 1 })) continue;
    const far = Math.hypot(x - me.x, y - (me.y - me.jump - me.shape.bh * me.s / 2));
    if (far < least) { least = far; best = me; }
  }
  return !best ? NONE : unseen(best) ? null : best.behind ?? NONE;
}
// (Effects are also made where there are no companions, and no page to draw them on: particles.js asks for these if they are there.)
Object.assign(hooks, { effectBehind, cut });
