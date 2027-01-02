// The small worlds of the menu's big picture (scene.js): what there is to stand on in each scene, how large the companions are
// drawn there, and the boxes the page shows for it. Only arithmetic: what happens in them is in scene-show.js, and how large one
// stands there alone, and several beside each other, in ui/menu/line-up.js.
//
//   close   only the floor, and one companion as large as the picture allows
//   chute   the same, hanging under its open parachute
//   line    only the floor, and everybody beside each other, on shelves above it where one row isn't enough
//   wide    room to move: a tall window at the left (high enough to jump off, and with a side to lean on), a low one with text
//           at the right, the floor between them, and a beam to hang from for a move that needs one
//   storm   only the floor, and everything small: two of them, with a giant and its clouds round them
//
// A move that takes more room than `wide` has says so (`needs` in engine/abilities.js), and has it for as long as it plays: a window
// is higher or wider, or there is none, and they are drawn smaller where all of it wouldn't go into the picture. Never larger.
//
// Places are in the canvas's pixels, `unit` of them to one of the page's (scene.js). Heights that go by the companions are in
// their own pixels, S of the canvas's to one.
import { env } from '../engine/core.js';
import { finest, sizeAlone, sizeFor } from '../ui/menu/line-up.js';

export const SCENES = ['close', 'chute', 'line', 'wide', 'storm'];

const TALL = 23, LOW = 12;       // how high the two windows are, in a companion's pixels
const LEFT = 0.2, EDGE = 19;     // how much of the picture's width the tall one takes, and at least so many of a companion's pixels
const BEAM = 21;                 // ... and the beam: whoever hangs from it is clear of the floor
const STORM = 88;                // how far up the giant in the storm and the clouds over it go (engine/abilities/wrath.js)
const HEAD = 24;                 // the tallest that still stands on the tall window with all of it in the picture. (Taller ones are cut off there.)
const LEDGE = 29, SIDE = 5;      // how wide the low window is at least, and what is free beside it at the right
const BETWEEN = 24;              // how much floor stays between the two, where one of them is wider than usual

// How much room a move takes in a scene, [rows, columns] of a companion's pixels. body: { up, side, bare } as in ui/menu/line-up.js.
// needs: what the move takes.
export function roomIn(scene, { up: itself }, { up = 0, down = 0, sky = 0, ledge = 0, floor = 0, bare = false } = {}) {
  if (scene === 'storm') return [STORM, 110];
  const over = Math.min(itself, HEAD), wide = Math.max(floor, ledge && ledge + BETWEEN + SIDE);
  return [Math.max(TALL + over, Math.max(up, down) + Math.max(sky, over)) + 3, Math.max(92, bare || !wide ? wide : Math.max(wide / (1 - LEFT), wide + EDGE))];
}
// How large they are drawn. A question of the move's own (needs.fits) is asked from the largest size on.
// view.square: so large and no other, for whoever reads the picture square by square (record.js).
export function sizeIn(scene, view, body, needs = {}) {
  if (view.square) return view.square;
  if (scene === 'wide') {
    const { fits = () => true } = needs, step = 1 / finest(view);
    let S = sizeFor(roomIn(scene, body, needs), view, 8);
    while (!fits(view.floor / S, S) && S - step >= env.MIN_S * (view.unit ?? 1)) S -= step;
    return S;
  }
  if (scene === 'storm') return sizeFor(roomIn(scene, body), view, 6);
  return sizeAlone(body, view, scene === 'chute');
}

// What there is in a scene: { world, boxes }. world: floor, surfaces, occluders and undersides for the runtime; boxes: what the
// page shows, { kind: 'window' | 'bar' | 'text' | 'shelf', left, top, width, height }.
//   view   { width, floor, unit }: floor is how far down it is
//   rows   how far down the shelves of a line are, from below
//   beam   whether there is one
//   needs  what the move takes that plays in it now
export function layOut(scene, { width, floor, unit }, S, { rows = [], beam = false, needs = {} } = {}) {
  const surfaces = [], occluders = [], undersides = [], boxes = [], shelf = SHELF * unit;
  let from = 0;
  const box = (kind, left, top, wide, high) => boxes.push({ kind, left: Math.round(left), top: Math.round(top), width: Math.round(wide), height: Math.round(high) });
  const lines = (left, right, ...all) => { for (const [top, part] of all) box('text', left, top, (right - left) * part, LINE * unit); };
  if (scene === 'wide' && !needs.bare) {
    const tall = { l: Math.round(-20 * unit), r: Math.round(Math.max(width * LEFT, EDGE * S)), t: Math.round(floor - Math.max(TALL, needs.down ?? 0) * S), b: floor - 1 };
    const low = { l: Math.round(Math.min(width * 0.66, width - (Math.max(LEDGE, needs.ledge ?? 0) + SIDE) * S)), r: Math.round(width - SIDE * S), t: Math.round(floor - Math.max(LOW, needs.up ?? 0) * S), b: floor - 1 };
    const line = low.b - 3 * S, end = low.l + Math.round((low.r - low.l) * 0.42);
    from = tall.r;
    surfaces.push(
      { id: 'tall', kind: 'edge', ownerId: 'tall', weight: 2, x1: 0, x2: tall.r - 1, y: tall.t },
      { id: 'low', kind: 'edge', ownerId: 'low', weight: 2, x1: low.l + 3 * unit, x2: low.r - 3 * unit, y: low.t },
      { id: 'low:text', kind: 'text', ownerId: 'low', weight: 1, x1: end + 3 * unit, x2: low.r - 2 * unit, y: line, s: Math.max(2 * unit, Math.min(S, 3 * unit)) });
    occluders.push({ id: 'tall', z: 1, ...tall }, { id: 'low', z: 1, ...low });
    for (const { l, r, t } of [tall, low]) { box('window', l, t, r - l, floor - t); box('bar', l, t, r - l, BAR * unit); }
    const written = (from, end) => [0.7, 0.9, 0.5, 0.8, 0.6].map((part, i) => [from + (24 + i * 18) * unit, part]).filter(([top]) => top < end - 8 * unit);
    lines(12 * unit, tall.r - 12 * unit, ...written(tall.t, tall.b));
    lines(low.l + 10 * unit, low.r - 10 * unit, ...(needs.up > LOW ? written(low.t, line - 6 * S) : []), [line - 4.5 * S - 3 * unit, 0.62], [line - 3 * unit, 0.42]);
    if (beam) {
      const x1 = Math.round(width * 0.34), x2 = Math.round(width * 0.62), y = Math.round(floor - BEAM * S);
      surfaces.push({ id: 'beam', kind: 'edge', ownerId: null, weight: 1, x1, x2, y });
      undersides.push({ id: 'beam:under', ownerId: null, x1, x2, y: y + shelf, room: floor - y - shelf });
      box('shelf', x1, y, x2 - x1, shelf);
    }
  }
  if (scene === 'line') rows.forEach((y, i) => {
    surfaces.push({ id: rowId(i + 1), kind: 'edge', ownerId: null, weight: 2, x1: 0, x2: width, y });
    box('shelf', 0, y, width, shelf);
  });
  return { boxes, world: { floor: { x1: from, x2: width, y: floor, z: 5 }, surfaces, occluders, undersides } };
}
const SHELF = 5, LINE = 4, BAR = 9;                            // how thick a shelf, a line of text and a window's bar are, in the page's pixels
export const rowId = row => `row:${row}`;                      // the shelf of a line, 1 the first above the floor

// The world for the runtime, which a scene is put into. behind: the color behind everything ("#RRGGBB"), for one that takes it on.
export function createSceneWorld() {
  let now = { viewport: { width: 1, height: 1, dpr: 1 }, ceiling: 0, floor: { x1: 0, x2: 1, y: 1 }, surfaces: [], occluders: [], undersides: [] }, behind = null;
  const listeners = new Set();
  return {
    snapshot: () => now,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    colorAt: () => behind,
    set({ width, height, dpr }, parts) { now = { viewport: { width, height, dpr }, ceiling: 0, ...parts }; for (const listener of [...listeners]) listener(); },
    behind(color) { behind = color; },
  };
}
