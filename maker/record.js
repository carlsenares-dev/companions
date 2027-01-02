// A move of a companion from its beginning to its end, read moment by moment: where the companion is and how it stands, and what else is to
// be seen. The menu's big picture (scene-show.js) plays it, hidden, on a clock of its own and much faster than it is, so everything a move
// needs around it is there: a window to lean on, a partner, a bug. record-cut.js makes pictures out of it. This runs in the worker that
// makes the small pictures (film-worker.js), one at a time, and never on a page where a companion lives.
//
//   await readMove(design, move, { bring, settle, stopped })   → { move, steps, drawings, scenes, colors, ground, reason }
//       move     { as, id }, its place among its moves and its name there, as in film-moves.js. What is asked for is what is played, or nothing: a
//                drawing of somebody's gets it, whatever else is picked there, and one of ours has to have it. id null is its own, whatever that is;
//                only for the hop and the pointer of a drawing of somebody's it is the plain one. In the answer it is the one that was played, with its
//                own place and name. Animations somebody made aren't played here: they are pictures already
//       bring    ids → designs of ours (a partner)     settle(): see own-time.js     stopped(): whether to give it up: then null
//       check    what makes the given design one that is safe to play (scene-check.js)     longest: ms after which it counts as one that never ends
//       reason   null, or why it can't be had in pictures: what Show me says (runtime/showme.js), or one of these:
//                "unknown": it hasn't that one, and can't have it, "long": it never ends, "faint": it is see-through, "wide": it fills the picture, "nothing": nothing of it is seen, or nothing happens
//   steps: one for each STEP of time,
//       { at: [right, up], turn, about: [right, up], size, stretch: [wide, high], view, left, sits, eyes, shut     of the companion, as far as it
//                    is drawn itself. stretch: beside how wide and high it usually is
//         joints: { part: radians from how it hangs at rest, as an animation has them (engine/scene-file.js). "itemL", "itemR": what it holds besides `held` }, parts: { part: { at: [right, up], front } }, off: [part]
//         drawing    which of `drawings` it is. usual: true: it is its usual body, with nothing turned in the drawing, and joints, parts and off say
//                    how it stands. Without that the drawing is all there is to know, and those are missing
//         colored    only while it is in other colors than its own (soot, the flash of a blow): which of `drawings` has all of it as it looks then
//         hidden     only while nothing of it is in the picture: it is below the floor, or went out of it at a side
//         gone       it isn't drawn itself
//         scene }    which of `scenes`: all that is seen beside it and in front of it. When it is gone, all there is
//   drawings, scenes: [{ left, up, wide, squares }]: rows from the top, each square the number of its color in `colors`, 0: nothing. left and
//       up: where its first square is, counted from where the companion stood when it began. (Of a drawing: from its feet.)
//
//   ground     [{ kind: "window", "text", ..., left, up, wide, high }]: what there is to stand on or lean on, in squares (scenery in scene-show.js)
//
// How far somebody goes on a walk or a trip, and so how long that takes, hangs on how wide the floor is here (WIDE): on a screen it is another walk.
//
// Places are in squares of the companion: to the right of where its feet were when the move began, and above the floor. In a drawing and a
// scene column 0 begins there, and row 1 is the lowest one above it. What is below the floor isn't seen: whoever sinks into it is cut off there.
import { createSceneShow } from './scene-show.js';
import { checkInScene } from './scene-check.js';
import { needsOf } from './scene-moves.js';
import { roomIn } from './scene-world.js';
import { GENERAL, withMove } from './film-moves.js';
import { measure } from './stage-world.js';
import { ARROW, drawArrow } from './arrow.js';
import { ownTime, seedOf } from './own-time.js';
import { STEP } from './record-cut.js';
import { loadAbilities } from '../engine/abilities.js';
import { attackMoves, attackStyle, ownDance, ownFight, ownIdle, ownTravel, sleepStyle, walkStyle } from '../engine/catalog.js';
import { drawCompanion, hoverBob, liftOf, makeCompanion, putAt, rigOf, sunkBy } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { jointsOf } from '../engine/fit-scene.js';
import { withoutPlays } from '../engine/lay-plays.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { isMadeId } from '../engine/made-name.js';
import { outfitHere, wornNow } from '../engine/outfits.js';
import { buildCompanion } from '../engine/rig.js';
import '../engine/weather/index.js';                           // (here already, so that nothing is waited for while a move plays)

const SQUARE = 3, MIDDLE = 1;                                  // the canvas's pixels to one of the companion's, and which of them says its color
const WIDE = 150, HIGH = 80, FLOOR = 6;                        // the scene, in its pixels. Larger for a move that takes more
const LONGEST = 45000, COMES = 400, AFTER = 6, CALM = 10;      // ms a move lasts at most; steps until it stands there, those after its end, and those before it
const SOLID = 150, PALE = 25, NEAR = 24;                       // from how solid on a square counts, and is there at all, and up to how far apart two colors are the same
const HAZY = 0.3;                                              // from how solid on somebody who is see-through is drawn itself: in pictures it is there then, all of it

// ---------- which move it is ----------
// The places of its moves that have one only, and which that is, and those with any number of them.
const ONE = { walk: walkStyle, sleep: sleepStyle, attack: attackStyle, hop: ({ moves }) => moves?.hop ?? null, pointer: ({ moves }) => moves?.pointer ?? null };
const SEVERAL = { travel: ownTravel, idle: ownIdle, dance: ownDance, fight: ownFight };

// What Show me calls it. One name can be for all there are in a place, so this says nothing about which of them comes: found().
export function keyOf(design, { as, id }) {
  if (as === 'walk') return 'near';
  if (as === 'fly') return 'far';
  if (as === 'sleep') return id === 'bed' ? 'bed' : 'nap';
  if (as === 'hop' || as === 'pointer') return as;
  if (as === 'attack') return id === attackStyle(design) ? 'attack' : id.startsWith('attack.') ? id : `attack.${attackStyle(design)}.${id}`;
  return id === GENERAL ? 'jetpack' : id;
}
// The design with the move in it that is asked for, and that move by its name.
function asked(given, { as, id }) {
  const isDrawn = isMadeId(given.id) && !given.plan, isPlain = isDrawn && (as === 'hop' || as === 'pointer'), move = { as, id: id ?? (isPlain ? null : ONE[as]?.(given) ?? null) };
  const isReady = move.id === null ? isPlain : move.id === GENERAL || (Object.hasOwn(MADE_MOVES, move.id) && MADE_MOVES[move.id].as.includes(as));
  return { given: isDrawn && isReady ? withMove(given, move) : given, move };
}
// The same with the place it has there, or null when another one would be played.
function found(design, move) {
  const { as, id } = move;
  if (as === 'attack' && id !== attackStyle(design)) return attackMoves(design).some(one => one.id === keyOf(design, move)) ? move : null;
  if (ONE[as]) return ONE[as](design) === id ? move : null;
  if (id === null) return as === 'fly' ? move : null;
  // (What it has in none of them can be one that everybody has: Show me knows.)
  return { as: [as, ...Object.keys(SEVERAL)].find(place => SEVERAL[place]?.(design).includes(id)) ?? as, id };
}

const pen = canvas => canvas.getContext('2d', { willReadFrequently: true });
function makeCanvas(width, height) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.style ??= {};                                         // (the runtime says how large it is on a page)
  return canvas;
}

export async function readMove(from, which, { bring, settle, stopped = () => false, check = checkInScene, longest = LONGEST }) {
  const { given, move: wanted } = asked(from, which), { scenes, ...checked } = await check(given), design = withoutPlays(checked), { id } = design, known = new Map();
  // All it may need is here before the clock begins: that one doesn't wait for a file, and a move would go another way.
  const have = async ids => { const some = ids.filter(one => one && !known.has(one)); if (!some.length) return; const all = await bring(some); await loadAbilities(all); for (const one of some) known.set(one, all[one]); };
  await loadAbilities({ [id]: design });
  const move = found(design, wanted);
  if (!move) return { move: wanted, reason: 'unknown' };
  const key = keyOf(design, move);
  await have(['bit', 'chrome']);
  let view = { width: WIDE * SQUARE, height: (HIGH + FLOOR) * SQUARE, dpr: 1, unit: 1, floorHigh: FLOOR * SQUARE, square: SQUARE };
  const needs = await needsFor(design, key, have);
  if (stopped()) return null;
  view = { ...view, width: Math.max(WIDE, needs.columns) * SQUARE, height: (Math.max(HIGH, needs.rows) + FLOOR) * SQUARE };

  const time = ownTime(seedOf(`${id} ${key}`), settle), canvas = makeCanvas(view.width, view.height), answers = new Map(), world = { floor: 0, boxes: [], arrow: null };
  let show = null;
  const step = async () => { await time.step(STEP); if (stopped()) throw STOPPED; };
  try {
    show = createSceneShow({ canvas, view: () => view, check: async one => one, bring: async ids => Object.fromEntries(ids.map(one => [one, structuredClone(known.get(one))])),
      scenery(boxes, floor) { Object.assign(world, { boxes, floor }); }, pretend(at) { world.arrow = at; }, tell(type, data) { if (data?.call) answers.set(data.call, data); } });
    show.design(id, 1, JSON.stringify(design));
    show.show({ scene: 'wide', cast: [{ id, settings: {} }], call: 1 });
    for (let n = 0; n < COMES && !answers.has(1); n++) await step();
    const me = show.runtime()?.inspect.all[id];
    if (!me || answers.get(1)?.missing.length) return { move, reason: 'failed' };
    for (let n = 0; n < CALM; n++) await step();
    const reader = createReader(me, canvas, world);
    onlyStands(show.runtime(), me, () => reader.begin());
    let failed = null;
    const stop = show.runtime().on('drawn', now => { try { reader.read(now); } catch (error) { failed ??= error; } });
    show.play(id, key, move.as === 'hop' ? { ready: true } : {}, 2);
    let after = 0;
    const until = time.now() + longest;
    while (time.now() < until && after < AFTER) { await step(); if (failed) throw failed; if (answers.has(2)) after++; }
    stop();
    const answer = answers.get(2);
    return { move, ...reader.done(!answer ? 'long' : answer.played ? null : answer.reason ?? 'nothing') };
  } catch (error) {
    if (error === STOPPED) return null;
    throw error;
  } finally {
    // It is cut short like any move, so it cleans up after itself first.
    try { const gone = show?.destroy(); for (let n = 0; n < AFTER; n++) await time.step(STEP); await gone; } finally { time.end(); }
  }
}
const STOPPED = new Error('Nobody waits for it any more.');

// How much room it takes, { rows, columns }, and whoever comes along for it is brought.
async function needsFor(design, key, have) {
  const me = makeCompanion(design, 1), { scene, needs, guest, visitor } = needsOf(me, key);
  await have([guest && !guest.twin ? guest.id : null, visitor]);
  const body = measure(me);
  let [rows, columns] = roomIn(scene, body, needs ?? undefined);
  while (needs?.fits && !needs.fits(rows, SQUARE) && rows < 2 * HIGH) rows++;
  return { rows, columns: Math.ceil(columns) };
}

// Whoever is put beside it for a move only stands there, and nobody joins in before they have begun with something of their own. (Some moves are asked
// for a second time, from another place: then it begins anew.)
function onlyStands({ showMe, inspect, commands, on }, me, begin) {
  const { play } = showMe;
  showMe.play = async (...what) => {
    const busy = inspect.cast.filter(one => one !== me && !one.idle);
    for (const one of busy) commands.run(one, async () => {});
    if (busy.length) await new Promise(done => { const off = on('frame', () => { if (busy.some(one => !one.idle && inspect.cast.includes(one))) return; off(); done(); }); });
    begin();
    return play(...what);
  };
}

// ---------- reading it ----------
// Its parts by name, as an animation's joints have them (PARTS in engine/scene-file.js), but for what it holds: that is "itemL" and "itemR" here.
// Each as it is before it's turned to the left: `of` is that already (rig.js), and the others are turned back.
const turnedBack = limb => ({ ...limb, pivot: [-limb.pivot[0], limb.pivot[1]], angle: -limb.angle, px: limb.px.map(([c, r, tag]) => [limb.w - 1 - c, r, tag]) });
function partsIn(layers, mirrored) {
  const parts = new Map(), count = { leg: 0, tail: 0, hanging: 0, head: 0 };
  for (const layer of layers) {
    const limb = layer.of ?? (layer.limb && mirrored ? turnedBack(layer.limb) : layer.limb);
    if (!limb) continue;
    const { kind, which } = limb, n = which ? null : count[kind]++;
    parts.set(which ? `${kind}${which}` : kind === 'tail' && !n ? 'tail' : `${kind}${kind === 'tail' ? n + 1 : n}`, { layer, limb });
  }
  return parts;
}
// Whether it is seen turned to the left: what its parts do is as if it looked right.
const isMirrored = ({ view, face, design }) => face < 0 && (view === 'side' || design.body.faces === 'right');
const bodyIn = layers => layers.flatMap(({ px, of }) => (px && !of ? px : []));
const sameSquares = (a, b, lower) => a.length === b.length && a.every(([c, r, tag], i) => c === b[i][0] && r === b[i][1] + lower && tag === b[i][2]);

function createReader(me, canvas, world) {
  const itself = makeCanvas(1, 1), alone = pen(itself), all = pen(canvas), { look, design } = me, worn = outfitHere(me), { cycle, blink, flicker } = design.body, isLively = !!(cycle || blink || flicker);
  const colors = [], numbers = new Map(), drawings = [], scenes = [], drawingIds = new Map(), sceneIds = new Map(), usual = new Map();
  let steps = [], ground = [], from = null, faint = 0, form;

  // Its color by number. What is nearly the same color is another one here: record-cut.js says what counts as the same.
  function numberOf(color) {
    let n = numbers.get(color);
    if (!n) { numbers.set(color, n = colors.length + 1); colors.push(`#${[color, color >> 8, color >> 16].map(v => (v & 255).toString(16).padStart(2, '0')).join('')}`); }
    return n;
  }
  // A grid of squares without its empty edges, once each: its number in `list`.
  function keep(list, ids, grid, cols, left, up) {
    let c0 = cols, c1 = -1, r0 = -1, r1 = -1;
    for (let at = 0; at < grid.length; at++) if (grid[at]) { const c = at % cols; r1 = (at - c) / cols; if (r0 < 0) r0 = r1; if (c < c0) c0 = c; if (c > c1) c1 = c; }
    const wide = Math.max(0, c1 - c0 + 1), squares = new Uint16Array(wide * (r1 < 0 ? 0 : r1 - r0 + 1));
    for (let r = r0, at = 0; wide && r <= r1; r++, at += wide) squares.set(grid.subarray(r * cols + c0, r * cols + c1 + 1), at);
    const one = wide ? { left: left + c0, up: up - r0, wide, squares } : { left: 0, up: 0, wide: 0, squares }, mark = `${one.left} ${one.up} ${wide} ${squares.join()}`;
    if (!ids.has(mark)) { ids.set(mark, list.length); list.push(one); }
    return ids.get(mark);
  }

  // Draws it by itself, as it is now, or upright and wholly there, in its own colors or in those of `tint`. Nothing of that stays on it, and
  // chance doesn't hear of it.
  function drawAlone(layers, now, upright, tint = null) {
    const was = { ctx: env.ctx, random: Math.random, bbox: me.bbox, hit: me.hit, rig: me.rig, rot: me.rot, alpha: me.alpha, tint: me.tint, veil: me.veil, chute: me.chute, think: me.think };
    Math.random = () => 0.5;
    alone.setTransform(1, 0, 0, 1, 0, 0);
    if (itself.width !== canvas.width || itself.height !== canvas.height) { itself.width = canvas.width; itself.height = canvas.height; } else alone.clearRect(0, 0, itself.width, itself.height);
    alone.imageSmoothingEnabled = false;
    env.ctx = alone;
    Object.assign(me, { veil: () => layers, chute: 0, think: false, ...(upright && { rot: 0, alpha: 1, tint }) });
    try { drawCompanion(me, now); } finally {
      env.ctx = was.ctx; Math.random = was.random;
      Object.assign(me, { bbox: was.bbox, hit: was.hit, rig: was.rig, rot: was.rot, alpha: was.alpha, tint: was.tint, veil: was.veil, chute: was.chute, think: was.think });
    }
    return new Uint32Array(alone.getImageData(0, 0, itself.width, itself.height).data.buffer);
  }

  // The figure it usually is, seen from where it is seen now, with its eyes as they are: what of it is another one is something a move does.
  function usualRig() {
    const { view, face, pose, shape: { bw, bh, leg } } = me, eyes = pose.eyes === 'center' && me.gaze && !me.frozenPose ? me.gaze : pose.eyes, key = `${view} ${face} ${!!pose.sit} ${eyes} ${!!pose.blink} ${bw} ${bh} ${leg}`;
    if (!usual.has(key)) {
      const { layers, bottom } = buildCompanion(look.design || design, { view, face, bw, bh, leg, sit: !!pose.sit, eyes, blink: pose.blink, form: pose.form, legs: 'stand', armL: 'side', armR: 'side',
        outfit: wornNow(me, look.wear, 0), glasses: !!look.wear?.glasses && eyes !== 'sleep', eyeColors: look.eyes, extra: look.extra }, 0);
      usual.set(key, { layers, bottom, drawing: null });
    }
    return usual.get(key);
  }
  // Which of the things it holds is `held` in an animation: the one that hangs there when it stands.
  function heldIn(rest) {
    if (rest.held !== undefined) return rest.held;
    const { held } = jointsOf(look.design || design, me.view), isIt = ([, { limb: { kind, pivot } }]) => kind === 'item' && Math.hypot(pivot[0] - held[0], pivot[1] + held[1]) < 0.5;
    return (rest.held = (held && [...partsIn(rest.layers, isMirrored(me))].find(isIt)?.[0]) ?? null);
  }
  // How large it is now beside how it usually is, [wide, high]: whoever lands gets wider and lower for a moment.
  function stretched() {
    const { bw, bh, leg } = me.shape, rest = me.shapes[me.view === 'side' ? 'side' : 'normal'], under = me.pose.sit ? 0 : 1;
    return [bw / rest.bw, (bh + leg * under) / (rest.bh + rest.leg * under)];
  }

  // How it stands: what of it is as usual, and what turned, moved or went. null: it's another drawing now. besides: the parts that aren't its own.
  function stands(rig) {
    if (me.veil || me.look !== look || me.pose.form !== form || me.evil || me.over || me.outfit.head !== worn.head || me.outfit.body !== worn.body) return null;
    const rest = usualRig(), mirrored = isMirrored(me), parts = partsIn(rig.layers, mirrored), its = partsIn(rest.layers, mirrored), joints = {}, moved = {}, off = [], besides = [];
    if (!sameSquares(bodyIn(rig.layers), bodyIn(rest.layers), rig.bottom - rest.bottom)) return null;
    for (const [part, { limb }] of parts) {
      const was = its.get(part)?.limb;
      if (limb.kind === 'item' && !(was && sameSquares(limb.px, was.px, 0))) { besides.push(part); if (was) off.push(part); continue; }
      if (!was || limb.w !== was.w || limb.n !== was.n || !sameSquares(limb.px, was.px, 0)) return null;
      // Turned as an animation has it (poseOf in engine/fit-scene.js): an arm outward, and what a hand holds beside how the arm takes it along.
      const { kind, which } = limb, by = limb.angle - was.angle, arm = `arm${which}`, along = kind === 'item' && !design.body.arms.upright && parts.has(arm) && its.has(arm) ? parts.get(arm).limb.angle - its.get(arm).limb.angle : 0;
      const turn = kind === 'item' ? (by - along) * (which === 'L' ? -1 : 1) : which === 'R' ? -by : by, at = [limb.pivot[0] - was.pivot[0], was.pivot[1] - limb.pivot[1] + rig.bottom - rest.bottom];
      if (Math.abs(turn) > 1e-3) joints[part === heldIn(rest) ? 'held' : part] = turn;
      // (What an arm holds and the end of a tail go along when those turn.)
      const follows = kind === 'item' || (kind === 'tail' && part !== 'tail'), front = kind !== 'item' && limb.layer !== was.layer && { front: limb.layer === 'front' };
      if (front || (!follows && at.some(n => Math.abs(n) > 0.01))) moved[part] = { ...(!follows && at.some(n => Math.abs(n) > 0.01) && { at }), ...front };
    }
    for (const part of its.keys()) if (!parts.has(part) && !off.includes(part)) off.push(part);
    return { rest, joints, parts: moved, off, lower: rest.bottom - rig.bottom, besides };
  }

  function read(now) {
    if (!from) return;
    const { width, height } = canvas, rig = me.rig, isSeen = me.alpha > HAZY && !!me.bbox && !!rig, isWhole = me.alpha > SOLID / 255, solid = SOLID * Math.min(1, me.alpha), X = me.x, Y = me.y - me.jump - liftOf(me) + me.bob + hoverBob(me, now) + sunkBy(me);
    // (What moves by itself in its drawing, wings or a flame, is no doing of the move: of that it has always the same moment.)
    const still = isSeen && isLively ? rigOf(me, 0) : rig, how = isSeen && stands(still);
    // (Without what it holds that isn't its own: that is one of the things around it.)
    const without = one => { const parts = partsIn(one.layers, isMirrored(me)), beside = how.besides.map(part => parts.get(part)?.layer); return one.layers.filter(layer => !beside.includes(layer)); };
    const layersOf = one => (how && how.besides.length ? without(one) : me.veil?.(one, now) ?? one.layers), layers = isSeen && layersOf(rig), mayBe = isSeen && layers.some(({ px, limb }) => limb || px.length);
    const own = mayBe ? drawAlone(layers, now, false) : null;
    if (world.arrow) drawArrow(all, Math.round(world.arrow.x), Math.round(world.arrow.y), 2);
    const seen = new Uint32Array(all.getImageData(0, 0, width, height).data.buffer);
    // What is seen beside it, in squares counted from where it stood at first.
    const x0 = ((from.x % SQUARE) + SQUARE) % SQUARE, cols = Math.floor((width - x0) / SQUARE), floor = Math.round(world.floor), rows = Math.floor(floor / SQUARE), y0 = floor - rows * SQUARE, grid = new Uint16Array(cols * rows);
    let covered = 0, its = 0, pale = 0;
    for (let r = 0, at = 0; r < rows; r++) for (let c = 0, k = (y0 + r * SQUARE + MIDDLE) * width + x0 + MIDDLE; c < cols; c++, at++, k += SQUARE) {
      const color = seen[k], mine = own ? own[k] : 0, isMine = mine >>> 24 > solid;
      if (isMine) its++; else if (mine >>> 24 > PALE * me.alpha) pale++;
      if (color >>> 24 <= SOLID || (isMine && apart(color, mine) <= NEAR + 3 * (255 - (mine >>> 24)))) continue;
      grid[at] = numberOf(color & 0xffffff); if (isMine) covered++;
    }
    // See-through as a whole, or in its colors. (What is there in its place, `veil`, can be no more than a glow: then it isn't drawn itself. RGB's three bars go about beside that.)
    const isPale = mayBe && pale > its, isThere = mayBe && !(isPale && me.veil);
    if (isSeen ? !isWhole || (isPale && isThere) : me.alpha > PALE / 255) faint++;
    const scene = keep(scenes, sceneIds, grid, cols, (x0 - from.x) / SQUARE, rows), place = { at: [(X - from.x) / SQUARE, (world.floor - Y) / SQUARE] };
    if (!isThere) { steps.push({ ...place, gone: true, scene }); return; }
    const at = putAt(me, rig, X, Y), turned = Math.abs(me.rot) >= 0.001;
    const step = { ...place, turn: turned ? me.rot : 0, about: turned ? [0, (at.y - at.pivot) / SQUARE] : [0, 0], size: me.s / SQUARE, stretch: [1, 1], view: me.view, left: isMirrored(me), sits: !!me.pose.sit, eyes: me.pose.eyes,
      shut: !!(me.pose.blink || me.pose.eyes === 'closed' || me.pose.eyes === 'sleep'), covered: its ? covered / its : 0, ...(!its && { hidden: true }), scene };
    // (Drawn by itself it is there as at the moment 0, and where it floats then. But what lies over its look, as Noodle's camouflage, has only now.)
    const then = me.look === look ? 0 : now, alike = (layers, tint) => keepDrawn(drawAlone(layers, then, true, tint), X, Y - hoverBob(me, now) + hoverBob(me, then));
    if (how) { step.at[1] += how.lower; steps.push({ ...step, stretch: stretched(), usual: true, drawing: how.rest.drawing ??= alike(how.rest.layers), joints: how.joints, parts: how.parts, off: how.off, ...(me.tint && { colored: alike(layersOf(still), me.tint) }) }); return; }
    // Another drawing: all of it as it is, upright.
    const drawing = turned || me.alpha < 1 || isLively ? alike(layersOf(still), me.tint) : keepDrawn(own, X, Y);
    steps.push(drawings[drawing].squares.length ? { ...step, drawing } : { ...place, gone: true, scene });
  }
  // What was drawn alone, upright and with its feet at X, Y, as one of `drawings`.
  function keepDrawn(pixels, X, Y) {
    const { width, height } = canvas, { s } = me, gx = Math.round(X), gy = Math.round(Y), left = Math.floor(gx / s), over = Math.floor(gy / s), wide = left + Math.floor((width - gx) / s), high = over + Math.floor((height - gy) / s), squares = new Uint16Array(wide * high);
    for (let r = 0, n = 0; r < high; r++) for (let c = 0, k = (gy - (over - r) * s + (s >> 1)) * width + gx - left * s + (s >> 1); c < wide; c++, n++, k += s) if (pixels[k] >>> 24 > SOLID) squares[n] = numberOf(pixels[k] & 0xffffff);
    return keep(drawings, drawingIds, squares, wide, -left, over);
  }
  return {
    begin() {
      steps = []; faint = 0; form = me.pose.form; from = { x: Math.round(me.x) };
      ground = world.boxes.map(({ kind, left, top, width, height }) => ({ kind, left: (left - from.x) / SQUARE, up: (world.floor - top) / SQUARE, wide: width / SQUARE, high: height / SQUARE })); },
    read,
    done(reason) {
      const some = steps.some(one => !one.gone && !one.hidden), area = Math.floor(canvas.width / SQUARE) * Math.floor(world.floor / SQUARE);
      reason ??= !some || steps.every(one => still(one) === still(steps[0])) ? 'nothing' : faint > steps.length * FAINT ? 'faint' : null;
      if (!reason) {
        const filled = scenes.map(({ squares }) => squares.reduce((n, one) => n + (one ? 1 : 0), 0) / area), before = filled[steps[0].scene];
        if (steps.filter(({ scene }) => filled[scene] - before > FULL).length > LASTS) reason = 'wide';
      }
      return { steps, drawings, scenes, colors, ground, area, faint: faint / Math.max(1, steps.length), reason };
    },
  };
}
// (Some look around when there is no room for what they would do. Its eyes alone are no move.)
const still = ({ eyes, shut, drawing, ...one }) => JSON.stringify(one.usual ? one : { ...one, drawing });
const FAINT = 0.4;                                             // of how much of its time it may be see-through
const FULL = 1 / 3, LASTS = 10;                                // how much of the picture may be filled by what wasn't there before, for more than so many moments: a storm is nothing to draw
const apart = (a, b) => Math.abs((a & 255) - (b & 255)) + Math.abs((a >> 8 & 255) - (b >> 8 & 255)) + Math.abs((a >> 16 & 255) - (b >> 16 & 255));
