// Snow as deep as a test needs it, there at once: how it grows by itself is tested for its own sake (weather-field, weather-rules), and nobody else has to wait for that or know
// how long it takes.

import { brings, ends, fills, lend, sinksBack } from '../../engine/weather/lent.js';

// On a field (engine/weather/field.js): on every column that shows, and all of the floor where any may lie there, `units` or as much as it can hold, fallen `at` that time (as the field's
// clock has it).
export function lay(field, { units = Infinity, at = field.at } = {}) {
  for (const heap of field.heaps.values()) {
    if (heap.goneAt != null) continue;
    for (let c = 0; c < heap.n; c++) if (heap.show[c] || heap.owner === 'floor') { heap.h[c] = Math.min(units, heap.cap[c]); heap.trod[c] = 0; heap.got[c] = at; }
    heap.dirty = true; heap.waits = false;
  }
  field.fell = Math.max(field.fell, at);
  return field;
}

// So much more comes down on that heap at x, the way a Show me brings it (engine/weather/lent.js): up to what that would bring there, and it stays.
export function brought(field, heap, x, units) { const { S } = field; brings(field, lend(field, heap, x - 20 * S, x + 20 * S, field.kind.above.deep), heap, x, units); }
// All that it brings for somebody at x, there at once and only lent.
export function lentAt(field, heap, x) { const { S } = field; fills(field, lend(field, heap, x - 20 * S, x + 20 * S, field.kind.above.deep)); }
// And all of that is gone again.
export function allSunk(field) { for (const its of field.lends) ends(field, its); sinksBack(field, Infinity); }

// On a surface of engine/world.js, through what the weather gives the companions (hooks.weather), wherever it can be seen: how many units came to lie there. (`S`: how wide a column is.)
export function layOn({ depthAt, put }, ledge, S, units = Infinity) {
  const { x1, x2 } = ledge.geom();
  let more = 0;
  for (let x = x1 + S / 4; x < x2; x += S / 2) more += put(ledge, x, Math.max(0, Math.min(units, 9) - depthAt(ledge, x)));
  return more;
}

// Snow that stays where it came down or was put, and prints that stay, for tests of that alone. (How it settles: tools/weather-hills.test.mjs.)
export const STAYS = { settles: Infinity, fades: Infinity, steep: Infinity, soft: Infinity, evens: 0 };
// For tests of what is done with the snow: from now on it lies about as deep everywhere, up to `units` of it, also at the ends of an edge, and stays where
// it is. (Otherwise there are hills, and on the floor nothing between them.) What this gives back ends it.
export function evenDrifts(kind, units = 5) {
  const { hills, heights } = kind, wide = [1e6, 1e6], high = Math.ceil(units);
  kind.heights = { ...heights, window: high, floor: high };
  kind.hills = { ...hills, ...STAYS, more: [], apart: 1e9, part: [1, 1], at: [0.5, 0.5], half: { window: wide, floor: wide }, narrow: { from: units, window: 1e9, floor: 1e9 }, layer: { ...hills.layer, patches: [-1e6, -1e6] }, ends: { least: 1e-6, long: 0 }, grows: 0 };
  return () => { Object.assign(kind, { hills, heights }); };
}
