// Where a hat that somebody made sits on a head: its middle over the middle of the head, on everybody, as it was drawn. Only one that would
// hang in the air there, beside a narrow head, goes towards it, no further than until its lowest row rests on two squares of it. One that
// lies with more than its lowest row against what stands on the head stays (it's cut out around a flame, or beside an ear), and so does one
// whose lowest row reaches over the head to both sides. That goes by how the companion stands, once for each side: in every pose it's the
// same, so the hat doesn't jump.
import { laidFlat, standsAtRest } from './at-rest.js';
import { showHat } from './outfits.js';
import { buildCompanion } from './rig.js';
import { lookFor } from './skins.js';

const RESTS = 2, MARK = '#010203';                             // MARK: the color of a hat that only shows where one of that width begins

// How it stands from a side ("front" or "side"; one without a drawing from there is seen from the front), and each square of that:
// [{ c, r, color }], counted as in at-rest.js. Without a hat of its own, like the snowman's: that comes off under any other (rig.js), also under BARE, on
// which there is nothing.
const BARE = { colors: {}, rows: ['.'] };
const flat = { front: new WeakMap(), side: new WeakMap() }, restOf = (design, view) => standsAtRest(design, view) ?? standsAtRest(design, 'front');
export function squaresOf(design, view = 'front') {
  if (!flat[view].has(design)) {
    const { design: still, pose } = restOf(design, view), look = lookFor(design, 'original');
    flat[view].set(design, [...laidFlat(buildCompanion(still, { ...pose, eyeColors: look.eyes, extra: look.extra, outfit: { head: showHat(BARE, undefined, 'bare'), body: 'none' } }, 0), look).values()]);
  }
  return flat[view].get(design);
}

// What is where a hat of so many columns goes, and under it: [[column, row, color]], column 0 the hat's first one, row 0 the one under its
// lowest. (Ears are beside a hat, so their rows are below 0.)
export function headUnder(design, columns, view = 'front') {
  const { design: still, pose } = restOf(design, view), head = showHat({ colors: { a: MARK }, rows: ['a'.repeat(columns)] }, undefined, 'measured');
  const px = buildCompanion(still, { ...pose, outfit: { head, body: 'none' } }, 0).px.filter(([, , tag]) => tag === MARK), first = Math.min(...px.map(([c]) => c)), under = px[0][1] + 1;
  return squaresOf(design, view).map(({ c, r, color }) => [c - first, r - under, color]);
}

// The columns of the top of its head, for a hat of so many columns: what is right under the middle of the hat, and on to both sides as far as
// it goes, over single gaps. A tail that is as high up isn't its head.
export function topOf(design, columns, view = 'front') {
  const there = new Set(headUnder(design, columns, view).filter(([, r]) => r === 0).map(([c]) => c)), away = c => Math.abs(c - (columns - 1) / 2);
  const head = new Set([...there].sort((a, b) => away(a) - away(b)).slice(0, 1));
  for (const c of head) for (const next of [c - 2, c - 1, c + 1, c + 2]) if (there.has(next)) head.add(next);
  return head;
}

// For bringHats and showHat (outfits.js): moved(design, view).
export function placeOf({ rows }) {
  const first = rows.findIndex(one => /[^.]/.test(one)), row = rows[first], known = { front: new WeakMap(), side: new WeakMap() };
  if (!row) return () => 0;                                    // (nothing is drawn on it yet)
  const wide = row.length, drawn = one => [...one].flatMap((letter, c) => (letter === '.' ? [] : [c])), lowest = drawn(row);
  const higher = rows.flatMap((one, up) => (up === first ? [] : drawn(one).map(c => [c, -1 - up])));
  // How many squares above its lowest row are on or beside something that stands on the head. from, to: the columns of the top of the head.
  function held(design, view, from, to) {
    const there = new Set(headUnder(design, wide, view).filter(([c, r]) => r < 0 && c >= from && c <= to).map(([c, r]) => `${c} ${r}`));
    return higher.filter(([c, r]) => [[c, r], [c, r + 1], [c - 1, r], [c + 1, r]].some(([c, r]) => there.has(`${c} ${r}`))).length;
  }
  function movedOn(design, view) {
    const head = topOf(design, wide, view), from = Math.min(...head), to = Math.max(...head), want = Math.min(RESTS, lowest.length);
    if ((Math.min(...lowest) <= from && Math.max(...lowest) >= to) || held(design, view, from, to) >= RESTS) return 0;
    let best = 0, by = 0;
    for (let far = 0; far <= wide && best < want; far++) for (const way of [-far, far]) {
      const on = Math.min(want, lowest.filter(c => head.has(c + way)).length);
      if (on > best) { best = on; by = way; }
    }
    return by;
  }
  return (design, view) => { if (!known[view].has(design)) known[view].set(design, movedOn(design, view)); return known[view].get(design); };
}
