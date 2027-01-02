// A companion: its design, where it is, what shape and pose it has, and how it's drawn.
// Every companion on screen is one of these; `cast` lists them all.

import { clockNow } from './clock.js';
import { env, density, clamp } from './core.js';
import { FARTHEST, answersAsBefore, isNear, buildCompanion, buildToKeep, shapesOf, squareAt } from './rig.js';
import { colorOf, blit, bounds } from './pixels.js';
import { canSee, clickable } from './clickable.js';
import { keeps } from './lost.js';
import { lookFor, evilLook } from './skins.js';
import { eyeColorsIn } from './sunglasses.js';
import { chutePixels, thinkPixels, itemAt } from './props.js';
import { hatHeight, hatRow, clothesOf, hatOn, outfitHere, wornNow } from './outfits.js';
import { pillWallX, ceiling, FLOOR, busyIn, anywhereByHand, discoverLedges, windowOf } from './world.js';
import { placesHeld, piecesUnder } from './edges.js';
import { playsFor } from './plays-here.js';
import { ability } from './abilities.js';
import { hooks } from './hooks.js';

export const cast = [];
// Where each of them is on a surface, or going to, and its baby crabs.
placesHeld.push(() => cast.flatMap(me => [me.anchor, me.dest, ...me.babies.flatMap(b => [b, b.trip?.to])]));

// tilt is only used by the old jetpack, kept for comparison; everything else turns with rot.
const restPose = () => ({ sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', variant: null,
  blink: false, glasses: false, breath: false, capDown: false, pack: null, flame: 0, hold: null, holdArm: 'R', flying: false,
  nod: 0,      // nod: how far its head is lowered at the neck, 0..1 (a sheep grazing; needs "neck" in its side view)
  pace: 1,     // pace: how fast its idle animation ("cycle") runs, 1 as designed (a sinking ghost's hem ripples faster)
  tail: 0,     // tail: how much further its tail turns, in radians (a wag; needs "tail" in its side view)
  legsTurn: 0, // legsTurn: how far its block legs turn on top of how they stand or walk, in radians (upright legs under a bent body)
  legTurns: null, // legTurns: the same for each of them by itself, [radians, ...]: one that has no number here turns with the others
  armsFront: false,   // armsFront: both block arms drawn over the body (fists on its chest)
  apart: null,        // apart: { L, R, legs }: its arms so much further out and its legs so much further down than they are, with something over what is between (a snowball it is in)
  grip: null, wrist: 0 });   // grip: an item in its block hand that turns with the arm (a sword), wrist: turned that much further

export function makeCompanion(design, s) {
  playsFor(design);                                         // (without the code for its animations it says so now, not when it first walks)
  const shapes = shapesOf(design), always = design.moves?.always;
  let scale = s;
  const me = {
    design, shapes, gen: 0,
    // Its scale. A move that makes it bigger or smaller on its way goes there in whole numbers (Math.round): where its own
    // (scaleOf) lies between two, as at size 2.5, the one next to it stands for it, or it would grow with every hop.
    get s() { return scale; },
    set s(v) { const own = scaleOf(this); scale = v === Math.round(own) ? own : v; },
    look: lookFor(design),                                  // its colors now: the design in a skin, for a moment also in another
    outfit: { body: 'none', head: 'none' },
    x: 0, y: 0, jump: 0, bob: 0, alpha: 1, tint: null,
    sink: 0,                                            // how far it's dug into the ground, 0..1 (the gopher)
    // rot: a smooth rotation of the whole drawing (radians, clockwise), around 'feet', 'top' or 'center'.
    rot: 0, rotAround: 'feet',
    view: 'front', face: 1, shape: { ...shapes.normal }, target: { ...shapes.normal, view: 'front', face: 1 }, nextMorph: 0,
    pose: restPose(),
    anchor: null, dest: null, moving: false, steady: false, idle: false, lost: false,
    atHome: false, think: false, typing: false, sleeping: false, held: false,
    braced: 0,                                          // how it holds on to a window that goes too quickly (holdon.js), as one number: 0 when it doesn't
    aside: false, staysUntil: 0,                        // it is to step aside for somebody; until when nobody asks it to (apart.js)
    beneath: null,                                      // at whose feet it sleeps on purpose (underfoot.js)
    atIt: 0,                                            // the run (gen) in which it does one of its own things just now (acts.js)
    evil: null,                                         // while it's evil: { until, chased } (fights.js)
    chute: 0,
    ...(!import.meta.companionsEmbed && { around: null }),   // while an animation with things in it plays: { play, draw, end } (scenes.js)
    bbox: null,                                         // the box around everything it was drawn with, seen or not
    hit: null,                                          // what of it takes clicks (clickable.js)
    // What was chosen for it (settings.js). `look` and `outfit` above and the parachute below are what it wears of that: a
    // skin somebody made can be chosen and not be there, and a nightcap is on for the night only (wornForNow, else null).
    chosen: { skin: 'original', chute: 'match', outfit: { body: 'none', head: 'none' }, pattern: 'plain', activity: null, does: {} },
    wornForNow: null,
    // The parachute: 'match' (the color of its skin) or a skin's key, in one of CHUTE_PATTERNS.
    parachute: { color: 'match', pattern: 'plain' }, fall: null, win: null, atop: false, rig: null, babies: [], chair: null, bed: null,
  };
  // What it does all the time, whatever else it does ("always" in its moves: eyes that never leave the pointer): letters of
  // its drawing drawn as others, or some laid over it, asked for each time it is drawn (pose.swap and pose.patch in rig.js;
  // resetPose leaves them alone).
  if (always) for (const how of ['swap', 'patch']) me.pose[how] = () => ability(always)?.[how]?.(me) ?? null;
  return me;
}

// ---------- shape changes ----------
// The shape moves one pixel step at a time toward its target, so it reshapes smoothly. A
// change between front and side view passes through the turned width.
export function setShape(me, name, view = 'front', face = me.face) {
  me.target = { ...(me.shapes[name] || me.shapes.normal), view, face };
}
export function snapShape(me) {
  me.view = me.target.view; me.face = me.target.face;
  me.shape = { bw: me.target.bw, bh: me.target.bh, leg: me.target.leg };
}
// An instant squash or stretch; the morph brings it back by itself.
export function pulse(me, name) { me.shape = { ...(me.shapes[name] || me.shapes.normal) }; me.nextMorph = clockNow() + 90; }

const step = (v, to) => (v < to ? v + 1 : v > to ? v - 1 : v);
export function morph(me, now) {
  if (now < me.nextMorph) return;
  me.nextMorph = now + 45;
  const t = me.target, sh = me.shape, TURN = me.shapes.side.bw;
  // A front drawing that faces a way ("faces": a 3/4 view) turns around like a side view.
  const turnsAround = t.face !== me.face && (me.view === 'side' || me.design.body.faces === 'right');
  if (t.view !== me.view) {
    sh.bh = step(sh.bh, t.bh); sh.leg = step(sh.leg, t.leg);
    if (me.view === 'front') { if (sh.bw > TURN || (turnsAround && sh.bw > TURN - 3)) { sh.bw--; return; } me.view = 'side'; me.face = t.face; return; }
    // Its own side drawing narrows before it turns to the front, so a side view longer than its
    // front (a long body) never shows its face stretched wide on the way.
    if (me.design.body.side?.art) { if (sh.bw > t.bw) { sh.bw--; return; } me.view = 'front'; return; }
    if (sh.bw < TURN) { sh.bw++; return; }
    me.view = 'front'; return;
  }
  if (turnsAround) {                                         // turning around: narrow, flip, widen
    if (sh.bw > TURN - 3) { sh.bw--; return; }
    me.face = t.face;
  }
  sh.bw = step(sh.bw, t.bw); sh.bh = step(sh.bh, t.bh); sh.leg = step(sh.leg, t.leg);
}

// ---------- resting poses ----------
// lean: turned a little, its back against the wall, on longer legs with arms folded. The whole
// drawing turns smoothly around its feet until the top of its back touches the wall.
export const LEAN_ROT = 0.15;

export function resetPose(me) { Object.assign(me.pose, restPose()); me.rot = 0; me.rotAround = 'feet'; }

// A host can say a surface is only for standing (`sit: false`: a website's line of text, where
// legs hanging over the edge, or a lean's turned feet, would cover the letters under it).
// Companions stand there as they do on the floor, also when they doze off.
export const standOnly = spot => (spot.base || spot.ledge)?.geom?.()?.sit === false;
// So they do on an edge with something right under it that nobody may stay over (`busy` in world.js: a card of a web page
// that is a control), wherever along it that was found, and under its own legs in any case: they would hang over it. Asked
// each time one comes to rest, of what is known then, so it holds for as long as that is there and no longer.
const sits = rest => rest === 'sit' || rest === 'lounge';
function maySit(me, spot) {
  if (standOnly(spot)) return false;
  const g = spot.ledge.geom?.();
  if (!g) return true;
  // (From the pixel on that the edge lies in: standing, its body ends before it; sitting, it is over all of it.)
  const s = spotScale(me, spot), legs = bodyAt(me, g.x1 + (spot.dx ?? 0), g.y, s, 'sit');
  return !busyIn({ l: Math.min(g.x1, legs.l), r: Math.max(g.x2, legs.r), t: Math.floor(g.y), b: legs.b }, spot.ledge);
}

// Whoever is about to sleep standing on an edge sits down on it. On the floor they stay as they are, also at its end, where the ledge they have is the wall. Whether they do.
export function sitsToSleep(me) {
  if (me.anchor?.rest !== 'stand' || baseOf(me.anchor) === FLOOR) return false;
  me.anchor.rest = 'sit'; applyRest(me, me.anchor);
  return true;
}
export function applyRest(me, spot) {
  if (sits(spot.rest) && !maySit(me, spot)) spot.rest = 'stand';
  if (spot.ledge.kind === 'air') spot.rest = 'air';         // up in the air it only hovers (wander.js)
  const p = me.pose, keepGlasses = p.glasses && spot.rest === 'lean';
  resetPose(me);
  p.glasses = keepGlasses;
  switch (spot.rest) {
    case 'sit': p.sit = true; setShape(me, 'normal'); break;
    case 'lounge': Object.assign(p, { sit: true, armR: 'head', eyes: 'closed' }); setShape(me, 'normal'); break;
    case 'lean': {
      const right = spot.wallSide === 'R';
      Object.assign(p, { armR: 'crossed', armL: 'none' });   // the back arm is against the wall
      me.rot = right ? LEAN_ROT : -LEAN_ROT;
      setShape(me, 'lean', 'side', right ? -1 : 1);          // facing away from the wall
      break;
    }
    case 'chair': Object.assign(p, { sit: true, armR: 'head', glasses: true }); setShape(me, 'normal'); break;
    case 'bed': Object.assign(p, { sit: true, legs: 'none', eyes: 'sleep', capDown: true }); setShape(me, 'lie'); break;
    // hang: by its feet under a surface (an underside: world.js), upside down, its feet at the spot.
    case 'hang': me.rot = Math.PI; setShape(me, 'normal', 'front'); break;
    default: setShape(me, 'normal');
  }
}

// Hanging, it lets go: upright where its body was, with nothing under it (it falls or flies next).
export function letGo(me) {
  if (import.meta.companionsEmbed || me.anchor?.rest !== 'hang') return;
  me.anchor = null; me.rot = 0; me.rotAround = 'feet';
  me.y += (me.shape.bh + me.shape.leg) * me.s;
}

// Its scale (screen pixels per pixel of its drawing): the screen's size made bigger or smaller by
// the person's size for this companion (SIZES), on a spot that may be smaller still (text).
export const SIZES = { '-2': 'Tiny', '-1': 'Small', 0: 'Normal', 1: 'Big', 2: 'Huge' };
export const scaleOf = me => Math.max(Math.min(env.S, 2), env.S + Math.round((me.size || 0) * env.unit));   // a smaller one stays at least 2
export const spotScale = (me, spot) => Math.min(scaleOf(me), spot.ledge.geom()?.s ?? scaleOf(me));
// A host can say how much room a surface has above it (`room`, in pixels: a website's line of text
// above a heading). A companion only takes a spot it fits under, so its head never covers that,
// nor the hat it wears (its own, its skin's, or the nightcap while it sleeps).
const rowsOf = (me, own) => me.shapes.normal.bh + me.shapes.normal.leg + hatAbove(me, own);
export const heightOf = (me, s = me.s) => Math.max(rowsOf(me) + 2, drawnReach(me).up) * s;   // (steam or a string may rise higher than its body)
// `own`: the hat it wears by itself, not one it has on for a while (the nightcap of a nap, a dance's top hat: wearForNow).
// The hat sits where its drawing marks the head: that of the skin it wears, and it turns, so from the side as well, whichever is higher.
// (`own` is how it stands there: from the front.)
export function hatAbove(me, own = false) {
  const worn = (own && me.wornForNow ? outfitHere(me) : me.outfit).head, chosen = worn !== 'none', head = chosen ? worn : me.look.wear?.head;
  const { body } = me.look.design || me.design, capDown = !own && me.pose.capDown, { normal, side } = me.shapes;
  const above = (view, eyes, { bh, leg }) => {
    const { cols: [L0, R0], top = 0 } = (body.hat && view.hat?.head) || view.head || { cols: [0, 0] };
    return hatHeight(head, capDown) - hatRow(head, { L0, R0, top, eyes }, { capDown }) + bh + leg - normal.bh - normal.leg;
  };
  const hat = head ? Math.max(0, above(body, body.eyes?.at, normal), !own && body.side ? above(body.side, body.side.eyes, side) : 0) : 0;
  const { high = 0, hatted } = clothesOf(me) || {};                    // (clothes that reach past its head: a helmet)
  return !chosen ? Math.max(hat, high) : hatted === undefined ? hat : Math.max(hatted + hat, high);
}
// Where a person put it by hand it may stay, whatever it covers (me.put: that surface).
export const fits = (me, ledge, s = spotScale(me, { ledge })) => {
  const room = ledge.geom()?.room;
  return (room == null || room >= heightOf(me, s) || (!!me.put && me.put.id === ledge.id)) && clearsTop(me, ledge, s);
};
// Whether it would still fit there with something else on its head (the nightcap, before it puts that on).
export function fitsWearing(me, ledge, head) {
  const outfit = me.outfit;
  me.outfit = { ...outfit, head };
  try { return fits(me, ledge); } finally { me.outfit = outfit; }
}
// The same for the top of the screen, on every surface alike: all of it, to its hat or its steam, is below the
// world's ceiling, if the host gives one. (Hanging under something, its body is below that anyway.
// The floor always counts: there is nothing further down to go to.)
export function clearsTop(me, ledge, s = spotScale(me, { ledge })) {
  const g = ledge === FLOOR ? null : ledge.geom();
  if (g?.clearance != null && heightOf(me, s) > g.clearance) return false;
  return !g || ceiling() === null || (g.told ?? g.y) >= (ledge.kind === 'under' ? ceiling() : highest(me, s));
}
// How high its feet can be for all of it to be below that.
export const highest = (me, s = me.s) => (ceiling() ?? 0) + Math.max(rowsOf(me), drawnReach(me).up) * s;

// Its body at a place: the one box that says whether something of the world's own is under it (`busy` in world.js) for
// everything that asks: choosing a place, a walk along a surface, coming to rest, staying. It is the same at a place whatever
// the companion does there (a yawn, a stretch, a hop, a nightcap, an arm raised): as wide and as high as it is drawn while it
// just stands, with its own hat; sitting, as much lower as it sits, with its legs under the edge. Where the box it is drawn in
// at the moment decided instead, a place that was fine when chosen was not a moment later, and it left, came back and left
// again. And no wider or higher than it is drawn at rest: what is under that is what a host has looked at once it has been
// there for a moment, so nothing is first found under its body when it stretches. (x, y): its feet; hanging, it is under them.
export function bodyAt(me, x, y, s = me.s, rest = 'stand') {
  const reach = drawnReach(me), half = Math.max(...spanOf(me).map(Math.abs)) * s, tall = Math.max(rowsOf(me, true), reach.tall) * s;
  if (!import.meta.companionsEmbed && rest === 'hang') return { l: x - half, r: x + half, t: y, b: y + tall };
  const down = sits(rest) ? Math.max(3, reach.down) * s : 0, lower = sits(rest) ? Math.max(0, reach.tall - reach.seated) * s : 0;
  return { l: x - half, r: x + half, t: y - tall + lower, b: y + down };
}
export const bodyHere = me => bodyAt(me, me.x, me.y, me.s, me.anchor?.rest);
// Whether it fits where it is on this surface. When its window is dragged along, it can come to stand under a camera notch or halfway beside it.
export function fitsHere(me, ledge) {
  const { l, r } = bodyHere(me);
  return piecesUnder(ledge, l, r).every(piece => fits(me, piece, me.s));
}

// The box around these pixels of it, which ends FARTHEST from the middle of its feet to every side, however far out
// something of it lies. seenBox: around what can be seen of them in this look.
const near = n => clamp(n, -FARTHEST, FARTHEST - 1);
const boxOf = (px, counts) => { const { c0, c1, r0, r1 } = bounds(px, counts); return { c0: near(c0), c1: near(c1), r0: near(r0), r1: near(r1) }; };
export const seenBox = (px, look, now) => boxOf(px, canSee(look, now));

// How far it reaches out to either side of its middle, in its pixels (arms, claws, wings, splayed
// legs, what hangs from it at its widest turn), standing or sitting, seen from the front; worked out
// once per look. A host can ask for the whole body to stay between a surface's ends (`inside: true`:
// right after the last word of a line of text), where the usual margin would let a wide one cover the
// word.
export const reachOf = me => drawnReach(me).side;
// That, and how far it reaches up from its feet, in every frame of its idle animation, with what its
// skin adds (a toadstool on its back): what can be seen of it, and never further than its box goes. (Not in the
// animations somebody drew for it: each of those asks for its room when it is chosen, playHere in plays.js.)
// tall: how high it is drawn as it stands; seated, down: how high above its seat as it sits, and how far below.
const reaches = new WeakMap();                                 // look -> measurements on its design
function drawnReach(me) {
  // A new drawing can still have the same skin name.
  const { look } = me;
  let reach = reaches.get(look);
  if (!reach) {
    reach = { side: 0, up: 0, tall: 0, seated: 0, down: 0, round: false, span: null };
    try { measureReach(me, look.design || me.design, reach); } catch { /* it can't be drawn: said where it's drawn, and here it's an ordinary one */ }
    reaches.set(look, reach);
  }
  return reach;
}
const standingPose = me => ({ ...restPose(), ...me.shapes.normal, view: 'front', face: 1, extra: me.look.extra, outfit: { body: 'none', head: 'none' } });
function measureReach(me, design, reach) {
  const { look } = me;
  const cycle = design.body.cycle, frames = cycle ? cycle.variants.map((_, k) => k * cycle.every) : [0];
  const plain = standingPose(me);
  for (const sit of [false, true]) for (const now of frames) {
    const pose = { ...plain, sit };
    const { px, swings = [] } = buildCompanion(design, pose, now), b = seenBox(px, look, now), shown = swings.filter(q => q.px.some(canSee(look, now)));
    reach.side = Math.max(reach.side, -b.c0, b.c1 + 1, ...shown.flatMap(q => [near(Math.ceil(q.left)), near(Math.ceil(q.right))]));
    reach.up = Math.max(reach.up, -b.r0, ...shown.map(q => near(Math.ceil(q.up))));
    if (sit) { reach.down = Math.max(reach.down, b.r1 + 1); reach.seated = Math.max(reach.seated, -b.r0); }
    if (!sit) { reach.span = reach.span ? [Math.min(reach.span[0], b.c0), Math.max(reach.span[1], b.c1 + 1)] : [b.c0, b.c1 + 1]; reach.tall = Math.max(reach.tall, -b.r0); }
  }
  // (What fills a corner of its box is no ball, and most do.)
  const art = design.body.art, corner = !art || (art[0]?.[0] ?? '.') !== '.' || (art[0]?.at(-1) ?? '.') !== '.';
  if (corner) return;
  const ball = buildCompanion(design, { ...plain, legs: 'none', armL: 'none', armR: 'none' }, 0), body = ball.px.filter(([, r]) => r >= ball.top);
  let i = 1;
  while (i < 16 && Math.abs(lowestOf(ball, body, i * Math.PI / 8) - (ball.bottom + 1)) <= 1) i++;
  reach.round = i === 16;
}
// The margin it keeps from the ends of such a surface, in screen pixels at scale s.
export const insideMargin = (me, s) => Math.max(9, reachOf(me) + 1) * s;
// The margin it keeps from the ends of any surface (its geometry g).
export const marginOn = (me, g, s) => (g.inside ? insideMargin(me, s) : 9 * s);
// Where its middle may go on a surface between lo and hi (the margins from its ends kept): where all of its
// body is on the screen, or else the one place closest to that. A surface can end where the screen does, and
// a wide one would stand there with a part of it gone. (No reason to leave a surface out: on a phone's page
// there may be no other.)
export function onScreen(me, s, lo, hi, side = reachOf(me)) {
  const a = clamp(side * s, lo, hi), b = clamp(env.W - side * s, lo, hi);
  return a <= b ? [a, b] : [(a + b) / 2, (a + b) / 2];
}
// A place to stay also has to fit what it wears standing up (a player's antlers, for instance).
// On a stretch too short for that, keep the old choices: first as far on screen as possible,
// then anywhere between the margins (also for a fixed seat or a place by the pointer).
export function restOnScreen(me, s, lo, hi, margin, anywhere = false, side = standingReach(me)) {
  if (hi - lo + 2 * margin >= 2 * side * s) return onScreen(me, s, lo, hi, side);
  return anywhere ? [lo, hi] : onScreen(me, s, lo, hi);
}
// Where on this surface it stands closest to x with all of it on the screen, from where the surface begins.
export const standsAt = (me, s, g, x) => clamp(x, ...restOnScreen(me, s, g.x1, g.x2, 0, true)) - g.x1;
// How it stands there in what it has on.
const wornBy = me => ({ body: me.over?.key ?? me.outfit.body, head: hatOn(me, me.look.wear) });
export const dressedPose = me => {
  const { look } = me, glasses = !!look.wear?.glasses;
  return { ...standingPose(me), outfit: wornBy(me), glasses, form: me.pose.form, eyeColors: eyeColorsIn(look, me.design, glasses) };
};
// Keep the last dressed width with the reach of this skin. Measure the complete outfit at rest,
// even if it is only half on, without advancing the clothes' animation or using the pose of a move.
export function standingReach(me) {
  const reach = drawnReach(me), { look } = me, { form } = me.pose, { body, head } = wornBy(me), last = reach.worn;
  if (last && last.body === body && last.head === head && last.form === form) return last.side;
  const pose = dressedPose(me);                                // (only now: it may be asked for every place there is)
  // A seat can turn into a lounge without another choice of place. The hand
  // behind its head (and what it carries in it) can reach past both other poses.
  let { side } = reach;
  try {
    for (const rest of [{}, { sit: true }, { sit: true, armR: 'head' }]) {
      const b = seenBox(buildCompanion(look.design || me.design, { ...pose, ...rest }, 0).px, look, 0);
      side = Math.max(side, -b.c0, b.c1 + 1);
    }
  } catch { /* (as in drawnReach) */ }
  reach.worn = { body, head, form, side };
  return side;
}
// A surface can be a seat at one end rather than a stretch to walk along (`at: 'x1'` or `'x2'`: right
// after the last word of a line). Where its middle goes there, keeping its margin; null elsewhere.
export function seatX(me, g, s, anchor = {}) {
  if (g.at !== 'x1' && g.at !== 'x2') return null;
  // Follow the line as it reflows, but don't slide along it for a change of clothes.
  anchor.side ??= standingReach(me);
  const half = (anchor.margin ??= marginOn(me, g, 1)) * s, lo = g.x1 + half, hi = g.x2 - half;
  return clamp(g.at === 'x2' ? hi : lo, ...restOnScreen(me, s, lo, hi, half, true, anchor.side));
}

// A line can reflow under a resting companion. Keep a seat at its end, even when the old
// offset would now be outside the line. A seat too small to land on is gone.
export function followRest(me) {
  const a = me.anchor;
  if (a.ledge === FLOOR || a.rest === 'hang' || a.rest === 'lean') return true;
  const g = a.ledge.geom();
  if (!g) return true;
  me.s = spotScale(me, a);
  const x = seatX(me, g, me.s, a);
  if (x != null) {
    if (!landsOn(me, a.ledge)) return false;
    a.dx = x - g.x1;
  } else if (!import.meta.companionsEmbed && me.atop && me.win && me.win.id === a.ledge.ownerId) {
    // Keep a resting rider inside the new end of a narrower window. A piece
    // shortened by clipping or a notch is still part of the same long edge.
    const now = windowOf(me.win.id);
    if (now && now.t === g.y && now.r - now.l < me.win.r - me.win.l && g.to == null) {
      const half = marginOn(me, g, me.s), lo = g.x1 + half, hi = g.x2 - half;
      if (hi >= lo && g.x2 >= now.r - half) a.dx = clamp(g.x1 + a.dx, ...restOnScreen(me, me.s, lo, hi, half)) - g.x1;
    }
  }
  if (sits(a.rest) && standOnly(a)) {
    a.rest = 'stand';
    if (me.sleeping) me.pose.sit = false;
    else applyRest(me, a);
  }
  return true;
}
// Whether its place, and the one it is going to, are taken for the others: it is on screen, or on its way unseen (in
// a wormhole, behind sky windows). Everything that looks for a place asks this: where one part offers a place that
// another refuses, a companion chooses it again and again.
export const takesPlace = o => o.alpha > 0 || o.moving;
// The surface a spot stands on (a lean spot stands on a ledge; inside the search bar it's reached over the bar's top).
export const baseOf = spot => spot.base || spot.ledge.base || spot.ledge;
// ... and the one whose room it is in there (inside a search bar that is the bar's own, not its top's).
export const roomIn = spot => (spot.ledge.kind === 'pill' ? spot.ledge : baseOf(spot));
// The surfaces there are for one companion. One that is by hand only (`byHand` in world.js) is there for whoever a person put on it,
// and for whoever is on it or on the way there: a line can become one, while the host doesn't know whether something lies over it.
export function ledgesFor(me, options) {
  const its = [me.put, me.along, me.anchor && baseOf(me.anchor), me.dest && baseOf(me.dest)].map(l => l?.id);
  return discoverLedges({ ...options, byHand: true }).filter(l => !l.byHand || its.includes(l.id));
}
// It's at a spot now, and stays there.
export function arrive(me, spot) {
  if (spot.back) { spot = { ...spot }; delete spot.back; }
  if (baseOf(spot).id !== me.put?.id) me.put = null;
  me.moving = me.steady = false; me.dest = null; me.anchor = spot;
  me.s = spotScale(me, spot);
  const pt = spotPoint(me, spot);
  if (pt) { me.x = pt.x; me.y = pt.y; }
  me.jump = 0; me.bob = 0;
  applyRest(me, spot);
}
// Gets up where it is: sitting, lounging or leaning becomes standing on the same surface. (Whoever leaned at the
// screen's own side takes the room to stand there: its feet were as near as its tilted back needs.)
// to: what is done with that spot, for whoever only wants to know where it will be.
export function standHere(me, to = arrive) {
  const a = me.anchor;
  if (!a || a.rest === 'stand') return;
  const geo = a.ledge.geom();
  if (!geo) return;
  return to(me, { ledge: a.ledge, base: a.base, dx: a.rest === 'lean' ? standsAt(me, me.s, geo, me.x) : clamp(me.x, geo.x1, geo.x2) - geo.x1, rest: 'stand' });
}

// Whether it can land on a surface: it fits there, and there is room for it between the ends (as where
// it chooses to go: chooseSpot in acts.js). Falling, let go of or put down, it goes past any other.
export function landsOn(me, ledge) {
  return longEnough(me, ledge) && fits(me, ledge);
}
// Whether a person can put it there: as landsOn, but it may cover something, where the world lets a person decide that.
export function goesByHand(me, ledge) {
  return longEnough(me, ledge) && (anywhereByHand() ? clearsTop(me, ledge) : fits(me, ledge));
}
function longEnough(me, ledge) {
  const g = ledge.geom();
  return !!g && g.x2 - g.x1 >= 2 * marginOn(me, g, spotScale(me, { ledge }));
}

// Where the lean puts the top corner of its back, relative to its feet, after turning.
function leanCorner(me, s) {
  const sh = me.shapes.lean, half = Math.floor(sh.bw / 2), top = -(sh.leg + sh.bh);
  const cos = Math.cos(LEAN_ROT), sin = Math.sin(LEAN_ROT);
  return { x: half * s * cos - top * s * sin, y: half * s * sin + top * s * cos };
}

// How far to lift it so its lowest pixel meets the ground after turning. Use the last drawing.
// The lift is in its pixels, around its middle by default. Keep hats in the count with dressed.
export function groundLift(me, angle, { dressed = false, around = 'center' } = {}) {
  const seen = canSee(me.look, clockNow()), px = (me.rig?.px || []).filter(q => (dressed || isNear(q)) && seen(q));
  return px.length ? lowestOf(me.rig, px, angle, around === 'feet' ? 0 : undefined) : 0;
}
// The lowest any of these pixels of it gets, turned by `angle` around its middle (0: the ground).
function lowestOf(rig, px, angle, mid = (rig.top + rig.bottom + 1) / 2) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  let lowest = -Infinity;
  for (const [c, r] of px) {
    for (const [x, y] of [[c, r], [c + 1, r], [c, r + 1], [c + 1, r + 1]]) lowest = Math.max(lowest, mid + x * sin + (y - mid) * cos);
  }
  return lowest;
}
// Whether its body, seen from the front, is a ball that rolls smoothly: whichever way it's turned, it
// reaches as far down as it does standing, give or take a pixel.
export const isRound = me => drawnReach(me).round;
// From where to where it's drawn as it stands, arms and all and in every frame of its idle animation, from its
// middle (its pixels).
export const spanOf = me => drawnReach(me).span || [-me.shapes.normal.bw / 2, me.shapes.normal.bw / 2];

export function spotPoint(me, spot) {
  const g = spot.ledge.geom();
  if (!g) return null;
  if (spot.rest === 'lean') {
    const s = spotScale(me, spot), right = spot.wallSide === 'R', k = leanCorner(me, s);
    const wallX = g.pill ? pillWallX(g.pill, spot.wallSide, g.y + k.y) : g.wallX;
    const x = right ? wallX - k.x : wallX + k.x;
    const reach = 7 * s;                                                 // how far it stands out from the wall
    if (right ? x - reach < g.x1 - 1 : x + reach > g.x2 + 1) return null;   // no room to stand there any more
    return { x, y: g.y };
  }
  const x = g.x1 + spot.dx;
  if (x < g.x1 - 2 || x > g.x2 + 2) return null;                       // the surface shrank away under it
  return { x, y: g.y };
}
// How long a trip to a spot is, in its own pixels (0 when the spot is gone).
export function tripLength(me, spot) {
  const end = spotPoint(me, spot);
  return end ? Math.hypot(end.x - me.x, end.y - me.y) / me.s : 0;
}

// Where a pixel of its drawing ([col, row] in the art it's drawn with now, front or side view)
// is on screen, at the pixel's middle: it follows the shape, sitting or hovering, jumps and bobs,
// and the mirroring when it faces left. For abilities that shoot or breathe from its mouth.
export function pointOf(me, cell) {
  const body = me.design.body;
  return pointIn(me, cell, (me.view === 'side' && body.side?.art) || body.art);   // (a side view can be without a drawing: Dino's front is one)
}
// The same for a pixel of `art`, one of its drawings, or of the look it has on (without `art`, for a
// design that's resized with care).
export function pointIn(me, cell, art) {
  const now = clockNow(), look = me.look || {}, pose = drawnPose(me, look, { ...me.outfit, head: hatOn(me, look.wear) });
  const [c, r] = squareAt(look.design || me.design, pose, idleIsHeld(me) ? 0 : now, cell, art && [art[0].length, art.length]);
  return { x: me.x + c * me.s, y: me.y - me.jump - liftOf(me) + me.bob + hoverBob(me, now) + r * me.s };
}

// Where its hand is on screen, at the hand pixel's middle, as last drawn: it follows jumps and
// bobs and the turn of the whole drawing (rot, as drawTurned does it). For something held that's
// drawn on its own (the grappling hook's gun).
export function handPoint(me, arm) {
  const rig = me.rig, h = rig?.hand[arm] || [arm === 'R' ? 7 : -8, -3], s = me.s;
  const X = Math.round(me.x), Y = Math.round(me.y - me.jump - liftOf(me) + me.bob + hoverBob(me, clockNow()));
  const x = X + (h[0] + 0.5) * s, y = Y + (h[1] + 0.5) * s;
  if (Math.abs(me.rot) < 0.001 || !rig) return { x, y };
  const { pivot } = putAt(me, rig, X, Y), cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  return { x: X + (x - X) * cos - (y - pivot) * sin, y: pivot + (x - X) * sin + (y - pivot) * cos };
}

// A host can hold what a drawing does by itself still (reduced motion, or a visitor's "Still"):
// legs swinging as it sits, a light that blinks, a floater's bob. They're drawn as at one moment
// (what hangs from it hangs straight down).
let idleHeld = false;
export function holdIdle(on) { idleHeld = !!on; }
export const idleIsHeld = me => idleHeld || !!me && standsStill(me);
// (One companion alone: its skin stands still, too. The hook: "Less flashing", opened.js)
const standsStill = me => me.frozenPose || hooks.standsStill?.(me);

// Something under it lifts it so many pixels on screen, in the drawing alone (0: nothing does any more): what somebody puts under
// a sleeper leaves alone what that one does, where it is and its own jump (abilities/playerbedgift.js).
const lifts = new WeakMap();
export function liftUp(me, high) { if (high) lifts.set(me, high); else lifts.delete(me); }
export const liftOf = me => lifts.get(me) || 0;

// A floater's own gentle bob ("bob": [pixels, ms] in its body: Mallow hovering in place), on
// whenever it's up in the air by itself: not while it sits, sleeps, travels, dances or is carried, nor while a move holds
// it `steady` (a tower on its back).
export function hoverBob(me, now) {
  const b = me.design.body.bob;
  if (!b || idleIsHeld(me) || me.pose.sit || me.sleeping || me.moving || me.steady || me.dancing || me.held) return 0;
  return Math.round(Math.sin(now * 2 * Math.PI / b[1]) * b[0]) * me.s;
}

// Just above its head (the head its design marks, at the top of what's drawn), or null.
export function aboveHead(me) {
  const body = me.design.body, head = (me.view === 'side' && body.side?.head) || body.head;
  if (!head || !me.bbox || body.kind !== 'art') return null;
  return { x: pointOf(me, [(head.cols[0] + head.cols[1]) / 2, head.top]).x, y: me.bbox.t };
}

// Its pose as the rig draws it, in a look and with an outfit on: where it looks, its shape and all it has on.
function drawnPose(me, look, outfit) {
  const eyes = me.pose.eyes === 'center' && me.gaze && !me.frozenPose ? me.gaze : me.pose.eyes;   // it watches the pointer when it's close
  const glasses = me.pose.glasses || (!!look.wear?.glasses && me.pose.eyes !== 'sleep');   // (its skin's sunglasses, while awake)
  const pose = { ...me.pose, eyes, glasses, outfit, eyeColors: eyeColorsIn(look, me.design, glasses), extra: look.extra, view: me.view, face: me.face, ...me.shape };
  if (idleIsHeld(me)) pose.pace = 0;
  if (me.frozenPose) { pose.blink = false; pose.time ??= me.frozenPose.time; }
  return pose;
}

// ---------- drawing ----------
const lookNow = me => (me.evil ? evilLook(me.design, me.look) : me.look);   // evil: glowing eyes (fights.js)
// Its pixels as it is now. Nobody changes anything in a rig that comes from here: it's the one of the frame before for as long as it can be.
export const rigOf = (me, now) => drawingOf(me, now).rig;
// Mostly a companion stands, sits or sleeps, and making the same squares anew for every frame would take the most memory of all it does.
// So of each the last drawing is kept, until something it was made of is another, and gone with the companion:
//   design, pose, answers   what it was made of. (The pose is a copy, with its outfit, its swapped letters and any other list in it: moves change
//                           those in place, too.)
//   rig, layers             what is drawn, the item in its hand as the last layer
//   box                     the box around the rig's squares, and at its feet if there are none
//   whole                   the one around all of the layers, or null
const drawings = new WeakMap();
function drawingOf(me, now) {
  // What it has on: its own outfit, and its skin's hat when no other hat is on. (Clothes that draw themselves go by whatever they like: with
  // those on, it's drawn anew each time.)
  const look = lookNow(me), pose = drawnPose(me, look, wornNow(me, look.wear, now)), design = look.design || me.design;   // (a skin with drawings of its own: an outfit)
  const at = idleIsHeld(me) ? 0 : now, last = drawings.get(me);
  // What a move gives as a function (pose.swap) counts by what it says now. (pose.fly is asked by the time, where it's drawn: flown in rig.js.)
  // (Object.keys, here and below: a page may have given every object something of its own, which is none of a pose.)
  for (const key of Object.keys(pose)) if (typeof pose[key] === 'function' && key !== 'fly') pose[key] = pose[key]();
  if (last && last.design === design && !pose.outfit?.own && isSame(last.pose, pose, DEEP) && answersAsBefore(last.answers, at)) return last;
  const { rig, answers } = buildToKeep(design, pose, at), layers = [...(rig.layers || [{ px: rig.px }])], { px } = rig;
  let all = px;
  if (pose.hold) {
    const arm = rig.holder || pose.holdArm || 'R', held = itemAt(pose.hold, rig.hand[arm], pose.view === 'side' ? pose.face : arm === 'L' ? -1 : 1);
    layers.push({ px: held });
    all = [...px, ...held];
  }
  const made = { design, pose: copyOf(pose, DEEP), answers, rig, layers, box: px.length ? boxOf(px) : { c0: 0, c1: -1, r0: 0, r1: -1 }, whole: all.length ? boxOf(all) : null };
  drawings.set(me, made);
  return made;
}
// A pose, the lists in it and the lists in those: what is in them is compared, and what lies deeper has to be the very same.
const DEEP = 3, isList = v => typeof v === 'object' && v !== null;
function isSame(a, b, deep) {
  if (a === b || !deep || !isList(a) || !isList(b)) return a === b;
  for (const key of Object.keys(b)) if (!Object.hasOwn(a, key)) return false;
  for (const key of Object.keys(a)) if (!isSame(a[key], b[key], deep - 1)) return false;
  return true;
}
function copyOf(v, deep) {
  if (!deep || !isList(v)) return v;
  const copy = { ...v };
  for (const key of Object.keys(copy)) copy[key] = copyOf(copy[key], deep - 1);
  return copy;
}
const off = document.createElement('canvas'), offCtx = off.getContext('2d');

const HANGS = new Set(['arm', 'item', 'tail']);             // (limbs: rig.js)

export function drawCompanion(me, now, enlarged = false) {
  if (standsStill(me)) now = 0;
  const before = import.meta.companionsEmbed ? me.hit : me.hit?.upright ?? me.hit;
  me.bbox = me.hit = null;
  if (me.alpha <= 0) return;
  const ctx = env.ctx, s = me.s, look = lookNow(me), drawing = drawingOf(me, now), { rig, box: b } = drawing;
  const sunk = sunkBy(me);
  const hover = hoverBob(me, now), X = me.x, Y = me.y - me.jump - liftOf(me) + me.bob + hover + sunk;
  const turned = Math.abs(me.rot) >= 0.001, at = putAt(me, rig, X, Y);
  if (sunk) { ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, me.y + 1e5); ctx.clip(); }
  ctx.globalAlpha = me.alpha;
  if (me.chute > 0) {
    const { color, pattern } = me.parachute;
    const ch = chutePixels(me.chute, rig.hatTop, rig.hand.L, rig.hand.R, pattern);
    blit(ch.strings, X, Y, s, now, null);
    blit(ch.canopy, X, Y, s, now, color === 'match' ? look.whole ?? look : lookFor(me.design, color));
  }
  // (What somebody who can't be seen shows in its place: `veil`, from its squares.)
  const shown = me.veil?.(rig, now) ?? drawing.layers;
  // blit rounds to whole screen coordinates. A window edge can lie between them.
  const dpr = density(), dy = me.anchor && !turned && Y === me.y ? Math.round(Y * dpr) / dpr - Math.round(Y) : 0;
  const paint = layers => {
    if (turned) return drawTurned({ layers, whole: drawing.whole }, at, s, now, look, me);
    if (dy) { ctx.save(); ctx.translate(0, dy); }
    paintLayers(ctx, layers, X, Y, s, now, look, me.tint, enlarged);
    if (dy) ctx.restore();
  };
  // In snow nothing of it shows below the edge it is on (engine/weather/heaps.js), but what hangs down there from it.
  const edge = sunk ? null : hooks.weather?.downTo?.(me, X + b.c0 * s, X + (b.c1 + 1) * s) ?? null;
  if (edge === null) paint(shown);
  else {
    const between = (top, high, layers) => { ctx.save(); ctx.beginPath(); ctx.rect(-1e5, top, 2e5, high); ctx.clip(); paint(layers); ctx.restore(); };
    between(-1e5, edge + 1e5, shown);
    const hanging = shown.filter(({ limb, of = limb }) => HANGS.has(of?.kind));
    if (hanging.length) between(edge, 1e5, hanging);
  }
  if (me.think) blit(thinkPixels(now, rig.hatTop), X, Y, s, now, look);
  ctx.globalAlpha = 1;
  if (sunk) ctx.restore();
  me.bbox = { l: X + b.c0 * s, r: X + (b.c1 + 1) * s, t: Y + b.r0 * s, b: Y + (b.r1 + 1) * s };
  if (Math.cos(me.rot) < 0) me.bbox = turnedBox(me.bbox, me.rot, at);
  // (A floater's bob doesn't count as moving: its squares are counted from where it hovers.)
  const y = at.y - hover;
  // (While something else draws it lying down, clicks go by the squares that shows: `lies`, counted from its feet.)
  me.hit = clickable(me.lies ?? rig.px, look, now, { x: at.x, y, lift: Math.round(hover / s), s, rot: turned ? me.rot : 0, pivot: turned ? at.pivot : y,
    floor: sunk ? me.y : edge ?? Infinity, reach: turned ? FARTHEST : Infinity }, before);
  me.rig = rig;
}

// It and all that is around it in an animation with things in it.
export const drawWhole = (me, now) => (me.around ? me.around.draw(now) : drawCompanion(me, now));

// Where its (0, 0) is put on the screen, and how far down the screen the point is it's turned around (rotAround): its
// top, its feet, or its middle, which is the point that stays where it is when something in it stays level.
export function putAt(me, rig, X, Y) {
  const y = Math.round(Y), s = me.s;
  return { x: Math.round(X), y, pivot: me.rotAround === 'top' ? y + rig.top * s : me.rotAround === 'center' ? y + middleRow(rig) * s : y };
}
export const middleRow = rig => rig.level?.[1] ?? (rig.top + rig.bottom + 1) / 2;
// Dug into the ground it's drawn so much lower, and cut off at the surface.
export const sunkBy = me => (me.sink > 0 ? me.sink * (me.shape.bh + me.shape.leg) * me.s : 0);

// Turned more than a quarter turn (hanging upside down), its box is where the turned drawing is
// (turned as drawTurned turns it), so it's clicked and grabbed where it shows.
function turnedBox(box, rot, at) {
  const cos = Math.cos(rot), sin = Math.sin(rot), xs = [], ys = [];
  for (const x of [box.l, box.r]) for (const y of [box.t, box.b]) {
    xs.push(at.x + (x - at.x) * cos - (y - at.pivot) * sin); ys.push(at.pivot + (x - at.x) * sin + (y - at.pivot) * cos);
  }
  return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
}

// Paints the layers in order: pixels, and block limbs turned to an angle off the pixel grid.
// (x, y) is the companion's (0, 0).
function paintLayers(ctx, layers, x, y, s, now, look, tint, enlarged) {
  for (const layer of layers) {
    if (layer.px) blit(layer.px, x, y, s, now, look, tint, ctx);
    else drawLimb(ctx, layer.limb, x, y, s, now, look, tint, enlarged);
  }
}

// A limb is drawn upright into a small canvas of its own, then placed turned around its joint, so it
// keeps its exact shape at any angle.
// It only turns: its picture stays the same for as long as its colors do, so it's kept (by what is on it) and not drawn
// again for every frame. A canvas that gets new contents costs far more than one that is only placed, above all in
// WebKit, where another process does the drawing. Not those whose colors change all the time (a moving skin, a tint):
// they would push out all the others.
// (`named`: what a limb's squares are called there, { s, dpr, color, key }, so one that comes again needs no new name.)
const LIMBS_KEPT = 300, limbs = new Map(), spareLimb = document.createElement('canvas'), named = new WeakMap();
keeps(() => limbs.clear());
function limbPicture(limb, s, now, look, tint, enlarged) {
  const dpr = density();
  let key = '', canvas = spareLimb;
  // A growing figure can pass through many large sizes in a single glide. Reuse the spare for all of them.
  if (!enlarged && !tint && !look.fx) {
    const name = named.get(limb.px), { color } = look;
    if (name && name.s === s && name.dpr === dpr && name.color === color && look.steady === color) key = name.key;
    else {
      key = `${s} ${dpr} ${limb.w} ${limb.n}`;
      for (const q of limb.px) key += ` ${q[0]} ${q[1]} ${colorOf(q[2], q[0], q[1], now, look, q[3])}`;
      named.set(limb.px, { s, dpr, color, key });
    }
    canvas = limbs.get(key);
    if (canvas) { limbs.delete(key); limbs.set(key, canvas); return canvas; }     // (the last one used is the last to go)
    if (limbs.size < LIMBS_KEPT) canvas = document.createElement('canvas');
    else { const [oldest] = limbs.keys(); canvas = limbs.get(oldest); limbs.delete(oldest); }
    limbs.set(key, canvas);
  }
  const limbCtx = canvas.getContext('2d'), w = limb.w * s, h = limb.n * s;
  canvas.width = Math.ceil(w * dpr); canvas.height = Math.ceil(h * dpr);
  limbCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  limbCtx.clearRect(0, 0, w, h);
  blit(limb.px, 0, 0, s, now, look, tint, limbCtx);
  return canvas;
}
function drawLimb(ctx, limb, x, y, s, now, look, tint, enlarged) {
  const picture = limbPicture(limb, s, now, look, tint, enlarged);
  ctx.save();
  ctx.translate(Math.round(x) + limb.pivot[0] * s, Math.round(y) + limb.pivot[1] * s);
  ctx.rotate(limb.angle);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(picture, limb.ox * s, limb.oy * s, limb.w * s, limb.n * s);
  ctx.restore();
}

// Draw the pixels upright into a spare canvas, then place that turned: the body's edges stay
// straight lines instead of breaking into steps.
function drawTurned({ layers, whole: b }, at, s, now, look, me) {
  if (!b) return;                                                              // (nothing to turn)
  const pad = 1, dpr = density();
  const w = (b.c1 - b.c0 + 1 + 2 * pad) * s, h = (b.r1 - b.r0 + 1 + 2 * pad) * s;
  off.width = Math.ceil(w * dpr); off.height = Math.ceil(h * dpr);
  offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  offCtx.clearRect(0, 0, w, h);
  paintLayers(offCtx, layers.filter(l => !l.level), -(b.c0 - pad) * s, -(b.r0 - pad) * s, s, now, look, me.tint);
  const ctx = env.ctx;
  // What stays level ("level" in its body) goes where its middle turns to, upright.
  for (const { px: upright, level } of layers) if (level) {
    const cos = Math.cos(me.rot), sin = Math.sin(me.rot), x = level[0] * s, y = at.y + level[1] * s - at.pivot;
    blit(upright, at.x + x * cos - y * sin - x, at.pivot + x * sin + y * cos - level[1] * s, s, now, look, me.tint, ctx);
  }
  ctx.save();
  ctx.translate(at.x, at.pivot); ctx.rotate(me.rot); ctx.translate(-at.x, -at.pivot);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, at.x + (b.c0 - pad) * s, at.y + (b.r0 - pad) * s, w, h);
  ctx.restore();
}
