// The small world of the live preview (stage.js): a floor and two shelves with a gap between them, all measured from
// the frame, and how big a companion is drawn in it: the largest whole number of pixels at which it fits
// everywhere it goes, with its hat, a jump and the nightcap it may put on. One too tall for the
// shelves has only the floor, and one too tall for that at the smallest size is a still picture.
// With an animation that has things in it (engine/scenes.js) there is only the floor, and all of that fits, down to one pixel for each of its own.
//
// Sizes and heights here are in the companion's own pixels ("rows") unless they say otherwise; places in the
// world are in the canvas's pixels.
import { clamp, env } from '../engine/core.js';
import { drawCompanion, heightOf, makeCompanion, marginOn } from '../engine/companion.js';
import { outfitHere } from '../engine/outfits.js';
import { can, ownTravel, sleepStyle, walkStyle } from '../engine/catalog.js';
import { ability, BUILT_IN } from '../engine/abilities.js';
import { differ } from '../engine/arms.js';
import { playNow, playsOf } from '../engine/play-pictures.js';
import { boxIn } from '../engine/plays.js';

const EDGE = 9;                  // what the engine keeps from the ends of a surface at least (marginOn in engine/companion.js)
const JUMP = 3;                  // a hop on the spot, and a stretch
const LEANS = 3;                 // how much further than standing it reaches to the side as it walks
const SHELF = [6, 11];           // how high above the floor the higher shelf is (from the floor a hop reaches 13)
const STEP = 2;                  // how much lower the other one is
const WALK = 5;                  // what there is at least to walk along on a shelf, and on a floor without shelves
const GAP = 8;                   // between the shelves, at least
const LONGEST = 0.4;             // of the frame's width: a shelf at most

// How far above both ends of a trip a way to travel goes, above the companion's own height: the general ways, and
// the shared ones a drawing can have as its own. A way that isn't here counts as OTHER. The
// parachute, the wormhole and the sky windows look for their room themselves (runtime/showme.js). A duel
// and a party jump that high too.
const RISE = { jetpack: 11, hook: 8, fly: 12, swim: 13, waft: 8, driftdown: 8, teleport: 0, burrow: 8, leap: 18, bounce: 18, flipdown: 22,
  'fight.duel': 17, 'party.host': 7, 'party.join': 7 };
const OTHER = 12;
// The same for a small jump, by the way it hops ("hop" in its moves).
const HOP = { leap: 7 };
const HOP_OTHER = 6;
// ... and how much higher than on the ground a picture of its own gets on the way, in the hops and trips of stage-loop.js.
const LIFTS = { hop: 8, travel: 7 };
const FINDS_ROOM = new Set(['parachute', 'wormhole', 'skywindows']);

// ---------- the companion ----------
// How much room its drawing takes, front and side, standing and sitting, with everything on it, and the pictures of its own
// animations: `up` rows above its feet, `side` columns to either side of its middle, `rows` in all with a jump or, asleep, the
// nightcap, or the highest of its pictures on its way. `rise`: what it needs above that to get onto a shelf, in the way it gets
// about. `edge`: what is kept from the ends of the floor for it: by the engine, or for its pictures (stage-loop.js). `rooms`: roomsOf, only where
// it has an animation with things in it.
export function measure(me) {
  const { design } = me, outfit = outfitHere(me), c = makeCompanion(design, 1);
  Object.assign(c, { look: me.look, x: 0, y: 0 });
  const cycle = design.body.cycle, frames = cycle ? cycle.variants.map((_, k) => k * cycle.every) : [0];
  const pictures = document.createElement('canvas').getContext('2d'), before = env.ctx;
  const box = (view, sit, head, face = 1) => {
    Object.assign(c, { view, face, outfit: { ...outfit, head }, shape: { ...c.shapes[view === 'side' ? 'side' : 'normal'] } });
    c.pose.sit = sit;
    const boxes = frames.map(now => { drawCompanion(c, now); return c.bbox; });
    return { up: Math.max(...boxes.map(b => -b.t)), side: Math.max(...boxes.map(b => Math.max(-b.l, b.r))) };
  };
  env.ctx = pictures;
  try {
    // (Arms that differ: turned the other way it shows the other one.)
    const awake = [['front'], ['side'], ...(differ(design.body.arms) ? [['side', -1]] : [])].flatMap(([view, face]) => [false, true].map(sit => box(view, sit, outfit.head, face)));
    const stands = Math.max(...awake.map(b => b.up)), asleep = BUILT_IN.has(sleepStyle(design)) ? box('front', true, 'nightcap').up : 0;
    const own = picturesIn(c, outfit), up = Math.max(stands, own.up), side = Math.max(own.side, ...awake.map(b => b.side));
    const roomsAt = scale => roomsOf(c, side, scale), rooms = roomsAt();
    return { up, side, rows: Math.max(stands + JUMP, asleep, up, own.high), rise: riseOf(me), edge: Math.max(marginOn(me, {}, 1), own.side), ...(rooms && { rooms, roomsAt }) };
  } finally { env.ctx = before; }
}
// How far the pictures of its animations go as it is dressed: { up, side, high (on its way) }. (In the air they are as large as its
// main drawing, and one for a fight goes over to somebody else: only how high that is counts.)
function picturesIn(c, outfit) {
  const all = { up: 0, side: 0, high: 0 };
  c.outfit = outfit;
  for (const play of playsOf(c)) {
    const box = play.as === 'fly' || play.scene ? null : boxIn(c, play);
    if (!box) continue;
    all.up = Math.max(all.up, box.up);
    all.high = Math.max(all.high, box.up + (LIFTS[play.as] ?? 0));
    if (play.as !== 'fight') all.side = Math.max(all.side, box.left, box.right);
  }
  return all;
}
// How much each of its animations with things in it takes, by its id: { left, right, up, down }, from where its feet are as it begins. To the side
// that is also what it needs itself wherever it goes in there, for it stays at the last of these places, and walks back from there. null: it has none.
function roomsOf(c, side, scale) {
  const own = marginFor({ side }), rooms = playsOf(c).filter(({ scene }) => scene).flatMap(play => {
    const box = boxIn(c, play, undefined, scale);
    if (!box) return [];                                       // (it can't be drawn: said when it is)
    const { steps } = play.scene.rows.find(({ is }) => is === 'self'), xs = [0, ...steps.map(({ at = [0] }) => at[0])];
    return [[play.id, { left: Math.ceil(Math.max(box.left, own - Math.min(...xs))), right: Math.ceil(Math.max(box.right, own + Math.max(...xs))), up: Math.ceil(box.up), down: Math.ceil(Math.max(box.down, box.legs)) }]];
  });
  return rooms.length ? Object.fromEntries(rooms) : null;
}
// How far from the ends of the frame its middle stays.
const marginFor = ({ side }) => Math.max(EDGE, side + LEANS);
// How high a pointer has to be over its feet to be over it, also as it plays with that in pictures of its own: in the canvas's pixels.
export function highWithPointer(me) {
  const play = playNow(me, 'pointer');
  return Math.max(heightOf(me), ((play && boxIn(me, play)?.up) || 0) * me.s);
}
// One that floats or flies takes its own way for every trip (travelTo in engine/travel.js); the others hop.
function riseOf(me) {
  const [own] = ownWays(me);
  if (own && ['none', 'fly'].includes(walkStyle(me.design))) return RISE[own] ?? OTHER;
  return HOP[me.design.moves?.hop] ?? HOP_OTHER;
}
// Its own ways to get about, those that are on. The first is the one it takes along the ground (travelTo).
export const ownWays = me => ownTravel(me.design).filter(way => can(me, way) && ability(way)?.travel);
// The rows above its head that a Show me needs where it is highest.
export const rowsFor = (me, key) => (FINDS_ROOM.has(key) ? 0 : RISE[key] ?? (ownTravel(me.design).includes(key) ? OTHER : 0));
export const roomFor = (fit, me, key) => !fit.still && rowsFor(me, key) <= fit.above;

// ---------- the sizes there are ----------
// The runtime's size goes up to 8, times the host's pixelScale, rounded. With this pixelScale its sizes from 3 on are every
// whole number of canvas pixels from a small `min` on; the stage has no use for the runtime's smaller ones. `unit`: canvas
// pixels to a CSS pixel. (Two CSS pixels at most, at which the largest drawing still has room. The largest size there is
// grows with the smallest.)
const LEAST = 3;
export function sizesFor(unit) {
  const min = Math.max(2, Math.floor(2 * unit)), pixelScale = (min + 0.49) / LEAST;
  return { min, max: Math.round(env.MAX_S * pixelScale), pixelScale, option: size => clamp(size / pixelScale, LEAST, env.MAX_S) };
}

// ---------- the frame ----------
// Where everything goes in a frame of width x height canvas pixels, for a companion as measured:
// { size, still, floor: { x1, x2, y }, shelves: [{ id, x1, x2, y }], above, over }. above: the rows left over
// its head where it stands highest, over: those on the floor.
// Where an animation with things in it needs it smaller than the smallest size there is, the world has so many times as many pixels to each side as
// the frame (`zoom`, missing: 1), and size and places are in those: spaceOf.
export function fitStage({ width, height, unit = 1, dpr = 1 }, body, { min, max }) {
  const y = height - Math.round(clamp(height * 0.06, 8 * unit, 14 * unit)), margin = marginFor(body), ends = margin - Math.max(EDGE, body.edge ?? 0);
  const floorAt = size => ({ x1: ends * size, x2: width - ends * size, y });
  if (body.rooms) {
    for (let size = max; size >= 1; size--) {
      // Enlarged squares round to canvas pixels at this size, including when the stage is zoomed out.
      const zoom = Math.ceil(min / size), rooms = body.roomsAt?.({ s: size * zoom, dpr: dpr / zoom }) ?? body.rooms;
      const all = Object.values(rooms), most = of => Math.max(...all.map(of)), rows = Math.max(body.rows, most(({ up }) => up)), wide = Math.max(2 * margin + WALK, most(({ left, right }) => left + right));
      const ground = Math.min(y, height - most(({ down }) => down) * size), { x1, x2 } = floorAt(size), over = Math.floor(ground / size) - body.up;
      if (rows * size > ground || wide * size > width) continue;
      return { size: size * zoom, still: false, floor: { x1: x1 * zoom, x2: x2 * zoom, y: ground * zoom }, above: over, over, shelves: [], rooms, ...(zoom > 1 && { zoom }) };
    }
    return { size: 1, still: true, floor: { x1: 0, x2: width, y }, above: 0, over: 0, shelves: [] };
  }
  for (let size = max; size >= min; size--) {
    const free = Math.floor(y / size) - body.up, need = Math.max(body.rise, body.rows - body.up);
    const long = Math.min(Math.floor((width - GAP * size) / 2), Math.max(Math.round(width * LONGEST), (2 * margin + WALK) * size));
    if (free - need < SHELF[0] || long < (2 * margin + WALK) * size) continue;
    // As high as leaves room for the general ways to travel, if there is any.
    const high = clamp(free - Math.max(need, RISE.jetpack), ...SHELF);
    return { size, still: false, floor: floorAt(size), above: free - high, over: free,
      shelves: [{ id: 'shelf:left', x1: 0, x2: long, y: y - (high - STEP) * size }, { id: 'shelf:right', x1: width - long, x2: width, y: y - high * size }] };
  }
  for (let size = max; size >= min; size--) {
    if (body.rows * size > y || (2 * margin + WALK) * size > width) continue;
    return { size, still: false, floor: floorAt(size), above: Math.floor(y / size) - body.up, over: Math.floor(y / size) - body.up, shelves: [] };
  }
  return { size: 1, still: true, floor: { x1: 0, x2: width, y }, above: 0, over: 0, shelves: [] };
}

// The frame as the world has it with this fit: its size, and how many pixels of the screen and of the page go to one of its own.
export const spaceOf = ({ width, height, dpr, unit }, { zoom = 1 } = {}) => ({ width: width * zoom, height: height * zoom, dpr: dpr / zoom, unit: unit * zoom });

// ---------- the world, for the runtime ----------
// Its body stays inside the frame on every surface (`inside`), and it takes none where its hat would
// be cut off (`ceiling`). offer(ids): only these shelves are there to go to, until the next offer (none:
// all of them). A move that takes it somewhere else on the floor would choose a shelf otherwise.
export function createStageWorld() {
  let now = { viewport: { width: 1, height: 1, dpr: 1 }, surfaces: [], occluders: [] }, all = [];
  const listeners = new Set();
  const change = to => { now = { ...now, ...to }; for (const listener of [...listeners]) listener(); };
  return {
    snapshot: () => now,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    set({ width, height, dpr }, { floor, shelves }) {
      all = shelves.map(shelf => ({ ...shelf, kind: 'edge', weight: 2, inside: true }));
      change({ viewport: { width, height, dpr }, floor, ceiling: 0, surfaces: all });
    },
    offer(ids = null) { change({ surfaces: ids ? all.filter(shelf => ids.includes(shelf.id)) : all }); },
  };
}
