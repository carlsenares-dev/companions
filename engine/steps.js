// How somebody gets to a place far away in steps: along what it stands on, over to something nearer, along that, and on. Plain
// numbers in, plain numbers out. surfaces: [{ id, x1, x2, y }], from: { id, x }, to: { id, x }, `unit`: what a point is in these
// numbers, `margin`: how far it keeps from the ends and beside what it goes up at, `flies`: one that can't walk, so that it
// gets along a surface in short trips as well.
// `only`: a surface's id -> the one place it can land on there (Map).
// -> [{ id, x, by: 'walk' | 'trip', long }], in order, or null where there is no way. `long`: farther than a short trip, which
// comes only where nothing nearer lies between.
const SHORT = 200;               // the longest short trip (points)
const STROLL = 420;              // a walk longer than this gets a stop in between (points)
const LONG = 4000;               // a longer trip is worth so much walking, and much more for every bit that it is longer

export function inSteps(surfaces, from, to, margin, unit = 1, flies = false, only = null) {
  const by = new Map(surfaces.map(q => [q.id, q]));
  if (!by.has(from.id) || !by.has(to.id)) return null;
  const inside = (q, x) => Math.max(Math.min(q.x1 + margin, (q.x1 + q.x2) / 2), Math.min(Math.max(q.x2 - margin, (q.x1 + q.x2) / 2), x));
  const key = (id, x) => id + ' ' + Math.round(x / (24 * unit));
  const cost = far => far + (far > SHORT ? LONG + 20 * (far - SHORT) : SHORT * (far / SHORT) ** 3);
  const walk = (legs, id, a, b) => strolls(legs, id, a, b, unit, flies ? SHORT : STROLL);
  const open = [{ id: from.id, x: from.x, spent: 0, legs: [] }], done = new Set();
  while (open.length) {
    let least = 0;
    for (let i = 1; i < open.length; i++) if (open[i].spent < open[least].spent) least = i;
    const [at] = open.splice(least, 1), here = by.get(at.id);
    if (at.end) return at.legs;
    if (done.has(key(at.id, at.x))) continue;
    done.add(key(at.id, at.x));
    if (at.id === to.id) open.push({ ...at, end: true, spent: at.spent + Math.abs(to.x - at.x) / unit, legs: walk(at.legs, at.id, at.x, to.x) });
    for (const next of surfaces) {
      if (next === here) continue;
      // Onto its near end, or either end, and off where that is nearest: up beside a window rather than in front of what's in it.
      const fixed = only?.get(next.id);
      for (const land of fixed === undefined ? new Set([inside(next, at.x), inside(next, next.x1), inside(next, next.x2)]) : [fixed]) {
        const left = land < (next.x1 + next.x2) / 2, edge = left ? next.x1 : next.x2;
        const off = inside(here, next.y < here.y && Math.abs(land - edge) < 3 * margin ? edge + (left ? -margin : margin) : land);
        if (done.has(key(next.id, land))) continue;
        const far = Math.hypot(land - off, next.y - here.y) / unit;
        open.push({ id: next.id, x: land, spent: at.spent + Math.abs(off - at.x) / unit + cost(far),
          legs: [...walk(at.legs, at.id, at.x, off), { id: next.id, x: land, by: 'trip', long: far > SHORT }] });
      }
    }
  }
  return null;
}

function strolls(legs, id, a, b, unit, most) {
  const far = Math.abs(b - a) / unit;
  if (far < 8) return legs;
  const n = Math.ceil(far / most);
  return [...legs, ...Array.from({ length: n }, (_, k) => ({ id, x: a + (b - a) * (k + 1) / n, by: 'walk' }))];
}
