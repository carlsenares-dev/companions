// Companions with a hat on that somebody made, as the engine draws them: small pictures, and the head such a hat sits on.
import { laidFlat, standsAtRest } from '../../engine/at-rest.js';
import { clockNow } from '../../engine/clock.js';
import { drawCompanion, makeCompanion, setShape, snapShape } from '../../engine/companion.js';
import { env } from '../../engine/core.js';
import { bringHat } from '../../engine/outfits.js';
import { buildCompanion } from '../../engine/rig.js';
import { lookFor } from '../../engine/skins.js';
import { hangStill } from '../../ui/draw-portrait.js';

const MEASURE = 'my-hat-measured', MARK = '#010203';           // a hat that only shows where one of that width begins
const SHOWN = 'my-hat-shown';                                  // the one in the picture that is being drawn

// How it stands from a side ("front" or "side"; one without a drawing from there is seen from the front), and each square of that:
// [{ c, r, color }], counted as in engine/at-rest.js.
const flat = { front: new WeakMap(), side: new WeakMap() }, restOf = (design, view) => standsAtRest(design, view) ?? standsAtRest(design, 'front');
function squaresOf(design, view = 'front') {
  if (!flat[view].has(design)) {
    const { design: still, pose } = restOf(design, view), look = lookFor(design, 'original');
    flat[view].set(design, [...laidFlat(buildCompanion(still, { ...pose, eyeColors: look.eyes, extra: look.extra }, 0), look).values()]);
  }
  return flat[view].get(design);
}
// How many squares it is wide on each side of its middle, and high.
export function sizeOf(design) {
  const all = squaresOf(design), columns = all.map(({ c }) => c), rows = all.map(({ r }) => r);
  return { side: Math.max(-Math.min(...columns), Math.max(...columns) + 1), high: -Math.min(...rows) };
}

// What is where a hat of so many columns goes, and under it: [[column, row, color]], column 0 the hat's first one, row 0 the one under its
// lowest. (Ears are beside a hat, so their rows are below 0.)
export function headUnder(design, columns, view = 'front') {
  bringHat({ id: MEASURE, name: '', colors: { a: MARK }, rows: ['a'.repeat(columns)] });
  const { design: still, pose } = restOf(design, view), px = buildCompanion(still, { ...pose, outfit: { head: MEASURE, body: 'none' } }, 0).px.filter(([, , tag]) => tag === MARK);
  const first = Math.min(...px.map(([c]) => c)), under = px[0][1] + 1;
  return squaresOf(design, view).map(({ c, r, color }) => [c - first, r - under, color]);
}

// Puts a hat into the engine, as it's called there: { id, name, colors, rows } of hat-work.js. One that was drawn far to the side would hang
// in the air on a narrow head. There it goes towards the head, no further than until its lowest row rests on two squares of it. One that
// reaches over the head to both sides stays. That goes by how the companion stands, once for each side: in every pose it's the same, so the
// hat doesn't jump.
const RESTS = 2;
export function putIn(hat, id = hat.id) {
  const inRow = row => [...row].flatMap((letter, c) => (letter === '.' ? [] : [c])), wide = hat.rows[0].length, all = hat.rows.flatMap(inRow), known = { front: new WeakMap(), side: new WeakMap() };
  const lowest = inRow(hat.rows.find(row => /[^.]/.test(row)));
  function movedOn(design, view) {
    const head = new Set(headUnder(design, wide, view).filter(([, r]) => r === 0).map(([c]) => c)), want = Math.min(RESTS, lowest.length);
    if (Math.min(...all) <= Math.min(...head) && Math.max(...all) >= Math.max(...head)) return 0;
    let best = 0, by = 0;
    for (let far = 0; far <= wide && best < want; far++) for (const way of [-far, far]) {
      const on = Math.min(want, lowest.filter(c => head.has(c + way)).length);
      if (on > best) { best = on; by = way; }
    }
    return by;
  }
  bringHat({ ...hat, id }, (design, view) => { if (!known[view].has(design)) known[view].set(design, movedOn(design, view)); return known[view].get(design); });
  return id;
}

// Draws it into a canvas of so many CSS pixels, its feet on the lower edge. hat: one somebody made, one the engine has by its key, or null.
// scale: CSS pixels a square of it. isTurned: from the side, facing left.
export function drawWith(canvas, design, hat, { wide, high, scale, isTurned = false }) {
  const dpr = globalThis.devicePixelRatio || 1, k = Math.max(1, Math.round(scale * dpr)), pen = canvas.getContext('2d');
  const head = hat?.rows ? putIn(hat, SHOWN) : hat ?? 'none';
  canvas.width = Math.round(wide * dpr); canvas.height = Math.round(high * dpr);
  Object.assign(canvas.style, { width: `${wide}px`, height: `${high}px` });
  const one = Object.assign(makeCompanion(design, k), { look: lookFor(design, 'original'), outfit: { body: 'none', head }, x: Math.round(canvas.width / 2), y: canvas.height }), was = env.ctx;
  if (isTurned) { setShape(one, 'side', 'side', -1); snapShape(one); }
  hangStill(one);
  env.ctx = pen;
  try { drawCompanion(one, clockNow()); } finally { env.ctx = was; }
}
// The largest scale at which it fits there with a hat of so many rows, in whole and half pixels.
export function scaleFor(design, { wide, high, hat = 0, most = 12 }) {
  const { side, high: tall } = sizeOf(design);
  return Math.max(1, Math.min(most, Math.floor(2 * Math.min(wide / (2 * side), high / (tall + hat))) / 2));
}
