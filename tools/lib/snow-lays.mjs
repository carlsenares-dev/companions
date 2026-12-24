// Snow as deep as a test needs it, there at once: how it grows by itself is tested for its own sake (weather-field, weather-rules), and nobody else has to wait for that or know
// how long it takes.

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

// On a surface of engine/world.js, through what the weather gives the companions (hooks.weather), wherever it can be seen: how many units came to lie there. (`S`: how wide a column is.)
export function layOn({ depthAt, put }, ledge, S, units = Infinity) {
  const { x1, x2 } = ledge.geom();
  let more = 0;
  for (let x = x1 + S / 4; x < x2; x += S / 2) more += put(ledge, x, Math.max(0, Math.min(units, 9) - depthAt(ledge, x)));
  return more;
}

// For tests of what is done with the snow: from now on up to `units` of it can lie on every window (a little more on the floor, as ever), everywhere but at the ends. (Otherwise there are
// drifts of all heights, and on the floor nothing between them.) What this gives back ends it.
export function evenDrifts(kind, units = 5) {
  const { drifts, heights } = kind, none = { apart: 1000, half: [1, 1], tall: [0, 0], gone: 1 }, part = Math.min(0.98, units / heights.window);
  kind.drifts = { ...drifts, long: none, short: none, least: part / (1 - part ** 4) ** 0.25, bare: null };      // (moundCap's own curve, the other way round)
  return () => { kind.drifts = drifts; };
}
