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
// Places are in the canvas's pixels, `unit` of them to one of the page's (scene.js). Heights that go by the companions are in
// their own pixels, S of the canvas's to one.
import { sizeAlone, sizeFor } from '../ui/menu/line-up.js';

export const SCENES = ['close', 'chute', 'line', 'wide', 'storm'];

const TALL = 23, LOW = 12;       // how high the two windows are, in a companion's pixels
const BEAM = 21;                 // ... and the beam: whoever hangs from it is clear of the floor
const STORM = 88;                // how far up the giant in the storm and the clouds over it go (engine/abilities/wrath.js)
const HEAD = 24;                 // the tallest that still stands on the tall window with all of it in the picture. (Taller ones are cut off there.)

// How large they are drawn. body: { up, side, bare } as in ui/menu/line-up.js.
export function sizeIn(scene, view, body) {
  if (scene === 'wide') return sizeFor([Math.min(body.up, HEAD) + TALL + 3, 92], view, 8);
  if (scene === 'storm') return sizeFor([STORM, 110], view, 6);
  return sizeAlone(body, view, scene === 'chute');
}

// What there is in a scene: { world, boxes }. world: floor, surfaces, occluders and undersides for the runtime; boxes: what the
// page shows, { kind: 'window' | 'bar' | 'text' | 'shelf', left, top, width, height }.
//   view   { width, floor, unit }: floor is how far down it is
//   rows   how far down the shelves of a line are, from below
//   beam   whether there is one
export function layOut(scene, { width, floor, unit }, S, { rows = [], beam = false } = {}) {
  const surfaces = [], occluders = [], undersides = [], boxes = [], shelf = SHELF * unit;
  let from = 0;
  const box = (kind, left, top, wide, high) => boxes.push({ kind, left: Math.round(left), top: Math.round(top), width: Math.round(wide), height: Math.round(high) });
  const lines = (left, right, ...all) => { for (const [top, part] of all) box('text', left, top, (right - left) * part, LINE * unit); };
  if (scene === 'wide') {
    const tall = { l: Math.round(-20 * unit), r: Math.round(Math.max(width * 0.2, 19 * S)), t: Math.round(floor - TALL * S), b: floor - 1 };
    const low = { l: Math.round(Math.min(width * 0.66, width - 34 * S)), r: Math.round(width - 5 * S), t: Math.round(floor - LOW * S), b: floor - 1 };
    const line = low.b - 3 * S, end = low.l + Math.round((low.r - low.l) * 0.42);
    from = tall.r;
    surfaces.push(
      { id: 'tall', kind: 'edge', ownerId: 'tall', weight: 2, x1: 0, x2: tall.r - 1, y: tall.t },
      { id: 'low', kind: 'edge', ownerId: 'low', weight: 2, x1: low.l + 3 * unit, x2: low.r - 3 * unit, y: low.t },
      { id: 'low:text', kind: 'text', ownerId: 'low', weight: 1, x1: end + 3 * unit, x2: low.r - 2 * unit, y: line, s: Math.max(2 * unit, Math.min(S, 3 * unit)) });
    occluders.push({ id: 'tall', z: 1, ...tall }, { id: 'low', z: 1, ...low });
    for (const { l, r, t } of [tall, low]) { box('window', l, t, r - l, floor - t); box('bar', l, t, r - l, BAR * unit); }
    lines(12 * unit, tall.r - 12 * unit, ...[0.7, 0.9, 0.5, 0.8, 0.6].map((part, i) => [tall.t + (24 + i * 18) * unit, part]).filter(([top]) => top < tall.b - 8 * unit));
    lines(low.l + 10 * unit, low.r - 10 * unit, [line - 4.5 * S - 3 * unit, 0.62], [line - 3 * unit, 0.42]);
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
