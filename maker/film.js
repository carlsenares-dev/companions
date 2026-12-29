// Small pictures of a companion doing one of its moves, for whoever picks its moves (editor/moves.js). The real engine
// plays the move on a clock of its own, much faster than it is, and one of what it looks like meanwhile is the picture.
// So a new move needs no picture of its own, and what makes it what it is (a cloud, a bed, a hole in the ground) is in it.
// This runs in a worker (film-worker.js): it takes over the engine's clock and the random numbers, so never on a page
// where a companion lives. One film at a time.
//
//   await loadMoves(design)                         (a design that has the move: withMove in film-moves.js, and checked)
//   await picture(design, { as, id }, { width, height, within, makeCanvas, settle, stopped })
//                                                   → { image, scale }, null when it was stopped or has nothing to show
//   await moving(design, { as, id }, { ..., scale, wait, show })
//                                                   plays it once at its own speed, show(image) gets every step
//
//   as, id   the place in its "moves" and the move: see film-moves.js
//   within   how much of the width is sure to be seen, in the middle: it's as large as fits there
//   makeCanvas(width, height)   settle(): resolves once everything the last step set off has run
//   stopped(): whether to give it up       wait(n): resolves when step n is due
//
// The same move on the same drawing always gives the same picture: every film starts at the same time with the same random
// numbers and an empty world, and puts everything back when it's over, also when the move throws.
import { cast, drawCompanion, heightOf, makeCompanion, morph, snapShape, spotPoint } from '../engine/companion.js';
import { clamp, Cancelled, env, hash, startRun } from '../engine/core.js';
import { ability, importMoves, loadWanted } from '../engine/abilities.js';
import { arrive, fallDown, travelTo } from '../engine/travel.js';
import { discoverLedges, FLOOR, initWorld } from '../engine/world.js';
import { drawStage, drawStageFront, props } from '../engine/stage.js';
import { pestFight, sleep } from '../engine/acts.js';
import { lookFor, skinEffects } from '../engine/skins.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { clearOf, play as playWithPointer, pointerInput, resetPointer } from '../engine/pointer.js';
import { useClock } from '../engine/clock.js';
import * as fx from '../engine/particles.js';
import { ARROW, drawArrow } from './arrow.js';
import { GENERAL, STAND } from './film-moves.js';

const STEP = 32, EVERY = 3;                                    // ms between two steps, and how many of them there are to a look
const LONGEST = 9000, ASLEEP = 2000;                           // ms of a film, and of it asleep, at most
const START = 100000, TEN_TEN = new Date(2026, 0, 1, 10, 10).getTime();   // the clock's time and the day's when it begins
const GROUND = 'rgba(128, 134, 145, .42)';                     // shows on a light and on a dark page

// The world: a floor with two windows over it for the ways to travel, in the companion's own pixels.
const WIDE = 420, HIGH = 240, FLOOR_AT = 210;
const WINDOWS = { low: { y: 180, ends: [20, 130] }, high: { y: 165, ends: [250, 400] } }, PLACES = { floor: 190, low: 75 };
// The pointer it plays with stays where it is: so far beside where it stands at first, and so high over its head, clear of it.
// It's the same size in every picture: so much of its height is one of the pointer's own pixels.
const AWAY = 26, OVER = 2, DOT = 1.5 / 64;

export async function loadMoves(design) { await importMoves([design]); await loadWanted(); }

// ---------- a clock and chance of its own ----------
function begin(seed) {
  let now = START, frames = [], timers = [], n = 0, drawn = 0;
  const was = { random: Math.random, day: Date.now, env: { ...env } };
  Math.random = () => hash(seed, ++drawn, 0);
  Date.now = () => TEN_TEN + now - START;
  useClock({ now: () => now, frame(cb) { frames.push(cb); }, later(cb, ms = 0) { timers.push({ cb, at: now + ms, n: ++n }); return n; } });
  const empty = () => { props.clear(); fx.clear(); cast.length = 0; resetPointer(); };
  const frame = () => { const due = frames; frames = []; for (const cb of due) cb(now); };
  empty();
  return {
    now: () => now,
    step() {
      now += STEP;
      timers.sort((a, b) => a.at - b.at || a.n - b.n);
      while (timers.length && timers[0].at <= now) timers.shift().cb();
      frame();
    },
    frame,
    // What is still waiting for something now waits for good, and never gets into the next film.
    end() {
      useClock({ now: () => now, frame() {}, later: () => 0 });
      Math.random = was.random; Date.now = was.day;
      empty();
      initWorld({ snapshot: () => ({ surfaces: [], occluders: [] }) });
      Object.assign(env, was.env);
    },
  };
}
const seedOf = text => [...text].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261);

// ---------- playing it ----------
// Its own pixels as large as fits with some room to move, in whole pixels.
function scaleFor(me, width, height) {
  const { bw, bh, leg } = me.shapes.normal;
  return Math.max(1, Math.min(Math.floor(width / (Math.max(bw, me.shapes.side.bw) + 7)), Math.floor(height / (bh + leg + 8))));
}
// The pointer in a picture that is so high: how large each of its pixels is, and how high its tip is over the ground.
function pointerFor(me, height) {
  const size = Math.max(1, Math.round(height * DOT));
  return { size, up: heightOf(me) + Math.max(clearOf(me) + OVER * me.s, ARROW.height * size + me.s) };
}
// look(one) gets it as it stands there, and then every `every` steps: { ms, seen, shut, asleep, pest, aside, scale, pen }. pest:
// where the bug is, or the pointer. "enough" ends the film.
async function film(canvas, design, { as, id }, { within, scale = 0, every = EVERY, look, settle, wait, stopped = () => false }) {
  const clock = begin(seedOf(`${as}:${id}`));
  let me = null, failed = null;
  try {
    const { width, height } = canvas, pen = canvas.getContext('2d', { willReadFrequently: true });
    me = makeCompanion(design, 1);
    env.unit = 1;
    me.s = scale || scaleFor(me, within, height);
    while (as === 'pointer' && !scale && me.s > 1 && pointerFor(me, height).up + 3 * me.s > height) me.s--;
    const S = me.s, { bh, leg } = me.shapes.normal, tall = bh + leg, wide = Math.max(me.shapes.normal.bw, me.shapes.side.bw);
    Object.assign(env, { S, W: WIDE * S, H: HIGH * S, MIN_S: 1, MAX_S: 99, READ_S: 0 });
    const surfaces = as === 'travel' ? Object.entries(WINDOWS).map(([name, { y, ends }]) => ({ id: name, kind: 'edge', ownerId: `window-${name}`, x1: ends[0] * S, x2: ends[1] * S, y: y * S })) : [];
    initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H }, surfaces, floor: { y: FLOOR_AT * S }, occluders: [] }) });
    const ledges = { floor: FLOOR, ...Object.fromEntries(discoverLedges().map(ledge => [ledge.id, ledge])) };
    const spot = (name, x = PLACES[name]) => ({ ledge: ledges[name], dx: x * S - ledges[name].geom().x1, rest: 'stand' });
    // A short trip up to a window, or down from it for a way that only goes down.
    const [from, to] = as !== 'travel' ? ['floor'] : MADE_MOVES[id]?.down ? ['low', 'floor'] : ['floor', 'low'];
    arrive(me, spot(from)); snapShape(me);
    me.look = lookFor(design);
    me.nextBlink = Infinity;                                   // (no eyes that are shut only by chance)
    cast.push(me);
    const pointer = as === 'pointer' ? { x: (PLACES.floor + AWAY) * S, ...pointerFor(me, height) } : null;
    if (pointer) { pointer.y = FLOOR_AT * S - pointer.up; pointerInput({ type: 'move', x: pointer.x, y: pointer.y }); }
    const PLAY = {
      walk: g => travelTo(spot('floor', PLACES.floor - 40), g, 'walk'),
      hop: g => travelTo(spot('floor', PLACES.floor + 14), g, 'hop'),
      travel: g => travelTo(spot(to), g, id === GENERAL ? 'jetpack' : id),
      sleep: g => sleep(g, () => true, { minMs: LONGEST, bed: true }),
      attack: g => pestFight(g, me.anchor, 'bug'),
      pointer: g => playWithPointer(g, { shown: true }),
      idle: g => ability(id).idle(g),
    };
    const ground = Math.round(1.6 * S), room = height - ground, floor = FLOOR_AT * S;
    function draw() {
      const pest = as === 'attack' ? [...props].find(one => one.kind === 'pest') : null;
      // It stays in the middle. With a bug beside it, or the pointer, both of them do, as far as it is still all there.
      const other = pest ? { x: pest.x, half: 4 * S, there: pest.alive && pest.alpha > 0.5 } : pointer && { x: pointer.x + ARROW.width * pointer.size / 2, half: ARROW.width * pointer.size / 2, there: true };
      let middle = me.x;
      if (other) { const slack = Math.max(0, within / 2 - (wide / 2 + 1) * S); middle += clamp((other.x - me.x) / 2, -slack, slack); }
      const left = Math.round(middle - width / 2), top = Math.min(floor - room, Math.round(me.y - me.jump - (tall + 6) * S)), now = clock.now();
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, width, height);
      pen.setTransform(1, 0, 0, 1, -left, -top);
      pen.fillStyle = GROUND;
      pen.fillRect(0, floor, env.W, ground);
      for (const { x1, x2, y } of surfaces) pen.fillRect(x1, y, x2 - x1, ground);
      env.ctx = pen;
      drawStage(now); drawCompanion(me, now); drawStageFront(now); fx.draw(now);
      if (pointer) drawArrow(pen, pointer.x, pointer.y, pointer.size);
      pen.setTransform(1, 0, 0, 1, 0, 0);
      return { ms: now - START, scale: S, pen, aside: Math.round(me.x - width / 2) - left, asleep: me.sleeping,
        seen: me.bbox ? me.alpha * (1 - clamp(me.sink, 0, 1)) : 0, shut: me.pose.blink || me.pose.eyes === 'closed' || me.pose.eyes === 'sleep',
        pest: other?.there ? { far: Math.abs(other.x - me.x) / S, whole: Math.abs(other.x - middle) + other.half <= within / 2 } : null };
    }
    let over = as === STAND.as;
    if (look(draw()) === 'enough') over = true;
    if (!over) PLAY[as](startRun(me)).catch(error => { if (!(error instanceof Cancelled)) failed = error; }).finally(() => { over = true; });
    for (let n = 1; !over && !stopped() && n * STEP <= LONGEST; n++) {
      await wait?.(n);
      clock.step();
      await settle();
      const now = clock.now();
      morph(me, now); skinEffects(me, now);
      const place = me.anchor && !me.moving && spotPoint(me, me.anchor);
      if (place) { me.x = place.x; me.y = place.y; }
      if (n % every === 0 && look(draw()) === 'enough') break;
    }
  } finally {
    // It's cut short like any run, so it cleans up after itself first.
    try { if (me) { me.gen++; clock.frame(); await settle(); } } finally { clock.end(); }
  }
  if (failed) throw failed;
}

// ---------- the picture ----------
// What a look has to say: one point from the middle of each of its own pixels, with it in the middle column. it: their
// colors, one number each, row by row from below.
function cells({ pen, scale, aside }, within) {
  const { width, height } = pen.canvas, image = pen.getImageData(0, 0, width, height), colors = new Uint32Array(image.data.buffer);
  const cols = Math.floor(within / scale) | 1, rows = Math.floor(height / scale), half = scale >> 1, left = (width >> 1) + aside - (cols >> 1) * scale, it = new Uint32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = left + c * scale + half; if (x >= 0 && x < width) it[r * cols + c] = colors[(height - 1 - half - r * scale) * width + x]; }
  return { it, image, cols, rows };
}
const solid = color => color >>> 24;
function same(a, b) {
  if (a === b || (solid(a) < 40 && solid(b) < 40)) return true;
  return Math.abs(solid(a) - solid(b)) <= 90 && [0, 8, 16].reduce((sum, at) => sum + Math.abs((a >> at & 255) - (b >> at & 255)), 0) <= 60;
}
function apart(a, b) { let n = 0; for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) n++; return n; }

// Which of the looks at a move is its picture. One rule for all of them, and no word about any of them by itself:
//   - at least half of it shows: how solid it is, times how much of it is above the ground. Asleep, it is asleep. With a
//     bug, the bug is in the picture as a whole, and so is the pointer, which it plays with awake;
//   - of those the one most different from how it stands (the first look), and rather one it stays in than one it only
//     passes through, with its eyes open, and a bug or the pointer as near as it gets.
// looks: [{ it, seen, asleep, shut, pest }, ...]
const shows = one => one.seen >= 0.5, BESIDE = new Set(['attack', 'pointer']), says = (one, as) => (as !== 'sleep' || one.asleep) && (as !== 'pointer' || !one.asleep) && (!BESIDE.has(as) || !!one.pest?.whole);
export function choose(looks, as) {
  const [stands] = looks, body = Math.max(1, stands.it.reduce((n, color) => n + (solid(color) > 200), 0));
  const fit = [one => shows(one) && says(one, as), shows, () => true].map(rule => looks.filter(rule)).find(some => some.length);
  let best = null, most = -1;
  for (const one of fit) {
    const stays = fit.reduce((n, other) => n + (apart(one.it, other.it) / body < 0.12), 0) / looks.length;
    const score = apart(one.it, stands.it) / body * (1 + Math.sqrt(stays)) * (one.shut && as !== 'sleep' ? 0.7 : 1) * (BESIDE.has(as) && one.pest ? 1 / (6 + one.pest.far) : 1);
    if (score > most) { best = one; most = score; }
  }
  return best;
}
// How much of itself is cut off in a look: squares in one of the colors it stands there in, at the upper edge or at a side
// above the ground.
export function cutOff({ it, cols, rows }, { it: stands }) {
  const own = new Set(stands.filter(color => solid(color) > 200)), at = (r, c) => own.has(it[r * cols + c]);
  let n = 0;
  for (let c = 0; c < cols; c++) if (at(rows - 1, c)) n++;
  for (let r = 1; r < rows - 1; r++) for (const c of [0, 1, cols - 2, cols - 1]) if (at(r, c)) n++;
  return n;
}

export async function picture(design, move, { width, height, within = width, makeCanvas, settle, stopped = () => false }) {
  const canvas = makeCanvas(width, height);
  async function looksAt(scale) {
    const looks = [];
    let since = null;                                          // when it fell asleep
    await film(canvas, design, move, { within, scale, settle, stopped, look(one) {
      looks.push({ ...one, pen: null, ...cells(one, within) });
      if (one.asleep) since ??= one.ms;
      return since !== null && one.ms - since > ASLEEP ? 'enough' : null;
    } });
    return looks;
  }
  let looks = await looksAt(0);
  if (stopped()) return null;
  let best = choose(looks, move.as);
  // The one that says most is cut off, or there was no room for the bug or the pointer: once more, smaller.
  if ((cutOff(best, looks[0]) > 1 || (BESIDE.has(move.as) && !says(best, move.as))) && best.scale > 2) {
    looks = await looksAt(Math.max(2, Math.floor(best.scale * 0.7)));
    if (stopped()) return null;
    best = choose(looks, move.as);
  }
  return { image: best.image, scale: best.scale };
}
export async function moving(design, move, { width, height, within = width, makeCanvas, settle, stopped, scale, wait, show }) {
  await film(makeCanvas(width, height), design, move, { within, scale, every: 1, settle, stopped, wait, look({ pen, ms }) { if (ms) show(pen.getImageData(0, 0, width, height)); } });
}
