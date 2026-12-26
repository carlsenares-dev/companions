// Plays the animations a person drew for a companion, picture by picture ("plays" in its design; what each has is told in
// play-pictures.js). One plays where the companion would do something by itself: it walks, sleeps, meets a bug, does
// something now and then, dances, or a way of its own carries it through the air. What it would do otherwise stays in its design's
// "moves", so whenever there is no play, or it rests in the skin worn (playNow gives null), that comes.
//
//   playNow(me, as)                      the play for it, or null
//   walkIn(play, ledge, toX, g, options) as an ability's walk (abilities.js)
//   sleepIn(play)                        as an ability's sleep: made anew for each nap
//   attackIn(play)                       as an ability's attack
//   danceIn(play)                        one move of a dance (dance in together.js), made anew for each: { frame(me, beat), cutShort(me) }
//   flying(me, trip)                     runs a way of its own with the pictures on it
//   withPlays(design)                    the design as it runs: with the ones for now and then among its "idle" moves, and its
//                                        dances as "dance", which no design has in its file
//
// Each begins with its first picture. Only the editor's preview wants another beginning: `me.playFrom` is the number of a
// picture, which somebody just changed, or { ms }, how far into a round. The next one to play takes it, once.
//
// While a picture shows, the companion has the picture's size, and its limbs are those in the picture. However it ends,
// also cut off at any frame, or with the play taken out of the design or the skin changed: the look is off and the
// companion has its own size again at once.

import { clockNow } from './clock.js';
import { animate, tick } from './core.js';
import { seenBox, setShape, snapShape, standHere } from './companion.js';
import { registerAbilities } from './abilities.js';
import { killMite, miteTo, pestLeaves } from './pests.js';
import { SWITCHED, isSwitched } from './play-moments.js';
import { edgesOf, mirrors, pictureAt, playName, playNow, playOf, plays, playsOf, roomOf, roundMs, shapeIn, startOf, untilNext } from './play-pictures.js';
import { bringPlayer } from './plays-here.js';
import { buildCompanion } from './rig.js';
export { playNow, playOf, roomOf } from './play-pictures.js';

const PACE = 11;            // its squares per second as it walks, as the walk from the side has it (travel.js)
const TURNED = 700;         // the longest it waits until it is turned, ms
const COMES = 650;          // how long a bug takes to come up to it, ms
const BAR = 4;              // the beats of a bar
const HOP = 1.6;            // how high it hops on each beat of a dance with one picture, in its squares

// ---------- a picture on, and off again ----------
const shown = new WeakMap();                                   // companion -> { look, shape } as the last picture set them
// next: when the one after it comes, on the runtime's clock, where that's known (runtime/steps.js asks).
function show(me, play, i, next = Infinity) {
  const [look] = play.steps[i], shape = shapeIn(me.look.design || me.design, play, i);
  me.pose.variant = look;
  me.shape = shape;
  me.target = { ...shape, view: play.view, face: me.target.face };
  shown.set(me, { look, shape });
  me.nextPicture = next;
}
// How far into its first round it begins, ms.
function beginsAt(me, play) {
  const i = me.playFrom;
  if (i === undefined) return 0;
  me.playFrom = undefined;
  return i.ms ?? startOf(play, i);
}
// Its own drawing and size again, in the view it has. What something else has set since stays.
function takeOff(me) {
  const on = shown.get(me);
  if (!on) return;
  shown.delete(me);
  me.nextPicture = Infinity;
  if (me.pose.variant === on.look) me.pose.variant = null;
  if (me.shape !== on.shape) return;
  setShape(me, me.view === 'side' ? 'side' : 'normal', me.view, me.target.face);
  snapShape(me);
}

// Turns it to a view, and waits until it is turned and has its size there (morph in companion.js does it, a pixel at a
// time). each() is called every frame meanwhile.
async function turnTo(g, view, face = g.me.face, each = () => {}) {
  const me = g.me, turns = view === 'side' || me.design.body.faces === 'right', end = clockNow() + TURNED;
  setShape(me, view === 'side' ? 'side' : 'normal', view, face);
  const there = () => me.view === view && (!turns || me.face === face) && ['bw', 'bh', 'leg'].every(k => me.shape[k] === me.target[k]);
  while (!there() && clockNow() < end) { await tick(g); each(); }
  snapShape(me);
}
async function turnBack(g, each = () => {}) {
  if (g.me.view === 'front') return;
  setShape(g.me, 'normal', 'front');
  await animate(160, g, each);
}

// Shows its pictures for that many ms, or until it doesn't play any more. each(ms) is called with every picture on.
// from: how far into a round it begins, ms.
async function run(g, play, ms, each, from = 0) {
  const me = g.me, start = clockNow();
  try {
    for (let t = 0; t < ms && plays(me, play); t = (clockNow() - start) / (g.tempo ?? 1)) {
      show(me, play, pictureAt(play, from + t), start + (t + untilNext(play, from + t)) * (g.tempo ?? 1));
      each?.(t);
      await tick(g);
    }
  } finally { takeOff(me); }
}

// ---------- walking ----------
// Along the surface at an even pace; which picture shows goes by the distance, so its feet don't slide.
export async function walkIn(play, ledge, toX, g, { stayTurned = false } = {}) {
  const me = g.me, p = me.pose, geo = ledge.geom();
  if (!geo) return false;
  const goal = toX - geo.x1;                                   // (along the surface, which may move meanwhile and takes it along)
  let at = me.x - geo.x1, round = 0;
  const stay = () => { const now = ledge.geom(); if (now) { me.x = now.x1 + at; me.y = now.y; } return !!now; };
  if (Math.abs(goal - at) <= 0.5) return true;
  const dir = Math.sign(goal - at);
  p.eyes = dir < 0 ? 'left' : 'right';
  try {
    await turnTo(g, play.view, dir, stay);
    const from = beginsAt(me, play);
    for (let last = clockNow(); Math.abs(goal - at) > 0.5;) {
      // (Taken out on the way, it glides the rest of it as it is.)
      if (plays(me, play)) show(me, play, pictureAt(play, from + round * roundMs(play))); else takeOff(me);
      await tick(g);
      const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const step = Math.min(Math.abs(goal - at), PACE * me.s * (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1) * dt);
      at += dir * step;
      round += step / (play.stride * me.s);
      if (!stay()) return false;
    }
  } finally { takeOff(me); p.eyes = 'center'; }
  if (!stayTurned) await turnBack(g, stay);
  return stay();
}

// ---------- now and then ----------
async function idle(g, name) {
  const me = g.me, play = playOf(me, name);
  if (play?.as !== 'idle') return;                             // (since it was picked it can be gone, or have become a dance)
  standHere(me);
  await turnTo(g, play.view);
  const from = beginsAt(me, play);
  await run(g, play, play.times * roundMs(play) - from, null, from);
  await turnBack(g);
}

// ---------- sleeping ----------
// The nap goes on between these (sleepOn in acts.js), so the look comes off in the two that end it. Taken out meanwhile, it
// sleeps on as it is.
export function sleepIn(play) {
  let start = 0, from = 0;
  return {
    async fallAsleep(g) {
      standHere(g.me);
      await turnTo(g, play.view);
      start = clockNow(); from = beginsAt(g.me, play);
      if (plays(g.me, play)) show(g.me, play, pictureAt(play, from));
    },
    sleeping(me, now) {
      if (!plays(me, play)) { takeOff(me); return; }
      show(me, play, pictureAt(play, from + (now - start)), now + untilNext(play, from + (now - start)));
      me.pose.breath = false;                                  // (it would take the corners off the picture)
    },
    // Above the top of what is drawn.
    zeds: me => ({ x: me.x + (me.view === 'side' ? me.face : 1) * 3 * me.s, y: me.bbox ? me.bbox.t : me.y - (me.shape.bh + me.shape.leg) * me.s }),
    async wakeUp(g) { takeOff(g.me); await turnBack(g); },
    cutShort: takeOff,
  };
}

// ---------- a bug ----------
// The bug comes up to where the widest picture reaches it. In a duel `mite` stands for the other companion, which doesn't
// come (miteTo returns at once), and the one blow counts if it is in reach then (fights.js).
export const attackIn = play => async (g, mite) => {
  const me = g.me, dir = Math.sign(mite.x - me.x) || 1, design = me.look.design || me.design;
  let hit = false;
  const strike = () => { if (!hit) { hit = true; killMite(mite); } };
  standHere(me);
  me.pose.eyes = dir < 0 ? 'left' : 'right';
  await turnTo(g, play.view, dir);
  if (plays(me, play)) {
    const { left, right } = edgesOf(play, design);
    await miteTo(g, mite, me.x + dir * ((dir > 0 || mirrors(play, design) ? right : left) + 1) * me.s, COMES);
  }
  const from = beginsAt(me, play);
  await run(g, play, roundMs(play) - from, t => { if (from + t >= startOf(play, play.hit)) strike(); }, from);
  if (plays(me, play)) strike();                               // (a long frame went past it)
  await turnBack(g);
  // Cut before the hit, with another skin on or the play taken out: nothing hit the bug, and it goes by itself.
  if (!hit && !mite.foe) await pestLeaves(g, mite);
};

// For a duel, where the other answers in time: [ms until it hits, ms altogether].
const TURNS = 160;
const attackTime = (me, play) => [TURNS + startOf(play, play.hit), 2 * TURNS + roundMs(play)];

// ---------- dancing ----------
// Asked for every frame of the dance, since the beat waits for nobody: true while this move is on, false once it's over or the
// animation doesn't play any more, and then no picture of it is on. beat: { n, f, ms }, its number, how far into it (0..1) and how
// long one lasts.
//
// A round takes ¼, ½, 1, 2, 4, 8 or 16 beats (and so on, where a beat is short): whatever is closest by ratio to the time its
// pictures have, so each shows at most 1.4 times as long or as short. The move is one bar, or one round where that's longer. Both
// count from the beginning of the bar, also where the companion turns first: its pictures come in where they are by then.
export function danceIn(play) {
  let began, turned;
  const isTurned = ({ view, face, target, design }) => view === play.view && (face === target.face || !(view === 'side' || design.body.faces === 'right'));
  const end = me => { if (shown.has(me)) me.jump = 0; takeOff(me); return false; };
  return {
    frame(me, { n, f, ms }) {
      if (!plays(me, play)) return end(me);
      const round = roundMs(play), beats = 2 ** Math.round(Math.log2(round / ms)), pace = round / beats;       // (of its own ms, in a beat)
      if (began === undefined) {
        began = n - n % BAR - beginsAt(me, play) / pace;
        turned = clockNow() + TURNED;
        setShape(me, play.view === 'side' ? 'side' : 'normal', play.view);
      }
      const at = n + f - began;
      if (at >= Math.max(BAR, beats)) return end(me);
      if (!isTurned(me)) { if (clockNow() < turned) return true; snapShape(me); }
      show(me, play, pictureAt(play, at * pace), clockNow() + untilNext(play, at * pace) * ms / pace);
      // (With one picture there would be nothing to see of a dance. Its size stays: a squash would squeeze the picture.)
      if (play.steps.every(([look]) => look === play.steps[0][0])) me.jump = HOP * me.s * Math.sin(Math.PI * f);
      return true;
    },
    cutShort: end,
  };
}

// ---------- in the air ----------
// Runs a trip with a way of its own; the pictures only change how it looks on it (artBody in rig.js asks pose.fly). Its
// size, turns and height stay the way's: these pictures have the size of its drawing.
export async function flying(me, trip) {
  const play = playNow(me, 'fly'), start = clockNow();
  if (!play) return trip();
  const from = beginsAt(me, play);
  // (By the clock, not by the time it is drawn for: that stands still with reduced motion, where Show me still plays them.)
  const fly = me.pose.fly = (_, view) => (view === play.view && plays(me, play) ? play.steps[pictureAt(play, from + (clockNow() - start))][0] : null);
  try { return await trip(); } finally { if (me.pose.fly === fly) me.pose.fly = null; }
}

// ---------- how far they reach ----------
// What can be seen of each that plays now, in the skin it wears: [[play, { left, right, up }], ...], in squares from the
// middle of its feet. plain: the pose it stands in (reachOf in companion.js).
function edgesSeen(me, plain) {
  const { look } = me, design = look.design || me.design;
  return playsOf(me).map(play => {
    const edges = { left: 0, right: 0, up: 0 };
    play.steps.forEach(([variant], i) => {
      if (play.steps.findIndex(([look]) => look === variant) < i) return;
      const b = seenBox(buildCompanion(design, { ...plain, ...shapeIn(design, play, i), view: play.view, variant }, 0).px, look, 0);
      Object.assign(edges, { left: Math.max(edges.left, -b.c0), right: Math.max(edges.right, b.c1 + 1), up: Math.max(edges.up, -b.r0) });
    });
    return [play, edges];
  });
}

// ---------- into its design ----------
// The one place that makes them moves of the companion. What is registered for a name holds no design and no picture: it
// looks for its play each time, so it's never an older one.
export function withPlays(design) {
  const own = (design.plays || []).filter(play => isSwitched(play.as)), moves = { ...design.moves };
  if (!own.length) return design;
  for (const as of SWITCHED) {
    const names = own.filter(play => play.as === as).map(play => playName(design, play));
    if (names.length) moves[as] = [...new Set([...(moves[as] || []), ...names])];
  }
  registerAbilities(Object.fromEntries(own.map(play => { const name = playName(design, play); return [name, { label: play.label, idle: g => idle(g, name) }]; })));
  return { ...design, moves };
}

// What the engine asks for, of a companion that has some.
bringPlayer({ attackIn, attackTime, danceIn, edgesSeen, flying, playNow, playOf, roomOf, sleepIn, walkIn });
