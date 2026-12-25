// Where a companion comes down that is let go over a page: the engine's own choice (fallDown in engine/travel.js), asked
// for Bit at every point of a grid, with these places as the host tells them (system/mod.rs, to_world_in).
import { readFileSync } from 'node:fs';

const nothing = () => {}, gradient = () => ({ addColorStop: nothing });
const context = new Proxy({ canvas: {}, createLinearGradient: gradient, createRadialGradient: gradient, measureText: () => ({ width: 0 }), getImageData: () => ({ data: [] }) },
  { get: (known, name) => known[name] ?? nothing, set: () => true });
const canvas = () => ({ style: {}, width: 0, height: 0, getContext: () => context, addEventListener: nothing });
globalThis.document ??= { createElement: canvas, addEventListener: nothing };
globalThis.window ??= globalThis;
globalThis.devicePixelRatio ??= 1;

const { createRuntime } = await import('../../../runtime/index.js');
const { baseOf, fallDown } = await import('../../../engine/travel.js');
const design = JSON.parse(readFileSync(new URL('../../../companions/bit/design.json', import.meta.url), 'utf8'));

// As near to a line that is only a guess somebody has to be let go (system/spots.rs, NEAR_BY).
const NEAR = 8;
// The browser's window over the whole screen, its toolbar above the page.
const ABOVE = 88 + 33;

function world({ view: [left, top, right, bottom] }, places) {
  const width = right - left, height = bottom - top + ABOVE, y = v => v - top + ABOVE;
  return {
    viewport: { width, height, dpr: 2 }, ceiling: 33, floor: { x1: 0, x2: width, y: height, z: 9, weight: 0.4 }, byHand: true,
    surfaces: places.map(p => ({ id: `win:1:${p.id}:top`, ownerId: 'win:1', kind: 'edge', x1: Math.max(0, p.x1 - left), x2: Math.min(width, p.x2 - left), y: y(p.y), weight: p.weight, room: p.room,
      ...(p.standOnly && { sit: false }), ...(p.byHand && { byHand: true }), ...(p.kind === 'guess' && { near: Number(process.env.COMPANIONS_NEAR ?? NEAR) }) })),
    occluders: [{ id: 'win:1', z: 1, l: 0, t: 33, r: width, b: height }],
  };
}

// The points of a grid all over the page.
function grid([left, top, right, bottom], [across, down] = [50, 30]) {
  const points = [];
  for (let y = top + down; y < bottom; y += down) for (let x = left + across; x < right; x += across) points.push({ x, y });
  return points;
}

// For each of these points `{ x, y, on, x1, x2, to }` (the feet as they are let go): the place it lands on, the stretch of
// its line under its feet and how high that is; `on` null: past all of them, on the floor.
export async function landings(page, places, size, points = grid(page.view)) {
  const current = world(page, places), [left, top] = page.view, out = [];
  let frame = null, now = 0;
  const rt = await createRuntime({
    canvas: canvas(), designs: { bit: design }, world: { snapshot: () => current, subscribe: () => nothing }, input: { subscribe: () => nothing },
    storage: { getItem: () => null, setItem: nothing }, clock: { now: () => now, requestFrame(f) { frame = f; return 1; }, cancelFrame() { frame = null; } },
    options: { companions: ['bit'], size },
  });
  try {
    rt.start(); now += 33; frame?.();
    const [me] = rt.inspect.cast, half = 5 * me.s;
    for (const { x, y } of points) {
      Object.assign(me, { x: x - left, y: y - top + ABOVE, anchor: null, moving: false, jump: 0 });
      let to;
      // (A run begins once the one before it, which this ends, has cleaned up.)
      rt.commands.run(me, g => { const falling = fallDown(g, { dropped: true, byHand: true }); to = me.dest; return falling; }, { snap: false });
      for (let k = 0; to === undefined && k < 50; k++) { now += 33; const draw = frame; frame = null; draw?.(); await new Promise(done => setImmediate(done)); }
      const base = to && baseOf(to), at = base?.geom();
      const place = at && places.find(p => `win:1:${p.id}:top` === base.id);
      if (!place) { out.push({ x, y, on: null }); continue; }
      const feet = at.x1 + to.dx + left;
      out.push({ x, y, on: place.id, x1: Math.round(Math.max(place.x1, feet - half)), x2: Math.round(Math.min(place.x2, feet + half)), to: place.y, feet });
    }
  } finally { await rt.destroy(); }
  return out;
}
