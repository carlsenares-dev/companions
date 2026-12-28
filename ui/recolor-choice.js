// What takes the picked color and what stays, as the menu shows and changes it (recolor.js): whole areas of its colors (colorgroups.js), by
// the names of their letters, and single squares over that (engine/paint-squares.js). Needs no page.
//
//   const choice = choiceOf(design, paint, key)       paint: the setting; key: the skin it wears
//   choice.takes({ letter, key, col, row })           whether that square takes the color (placesOn in colorgroups.js)
//   choice.area(group)                                'all', 'some' or 'none' of it
//   choice.withArea(group, on)                        the setting after that area was switched: all of it, also its single squares
//   choice.withSquares(squares, on)                   and after these squares were
import { drawingOf } from '../engine/drawings.js';
import { choose } from '../engine/paint.js';
import { marksOn } from '../engine/paint-squares.js';
import { SKINS, choicesOf, lookFor, skinsFor, usualIn } from '../engine/skins.js';

const hasColor = key => !!SKINS[key]?.color;
// Whether there is anything to choose for: a shared skin with a color.
export const canChoose = design => skinsFor(design).some(hasColor);

export function choiceOf(design, paint, worn) {
  const { names } = choicesOf(design), { squares, ...letters } = paint, usual = usualIn(design), { body } = design;
  const { keep } = lookFor(design, hasColor(worn) ? worn : skinsFor(design).find(hasColor), letters);
  const markAt = ({ key, col, row }) => (key && marksOn(body, squares, key)?.[row][col]) || '.';
  // The marks that lie on these letters: [[key, row, col], ...].
  const marksIn = those => Object.keys(squares ?? {}).flatMap(key => {
    const rows = drawingOf(body, key), marks = marksOn(body, squares, key);
    return rows && marks ? marks.flatMap((line, r) => [...line].flatMap((mark, c) => (mark !== '.' && those.includes(rows[r]?.[c]) ? [[key, r, c]] : []))) : [];
  });
  // The marks after some of them were changed: all: [[key, row, col, mark], ...]. Undefined when none is left.
  function marked(all) {
    const next = Object.fromEntries(Object.entries(squares ?? {}).filter(([key]) => marksOn(body, squares, key)).map(([key, rows]) => [key, rows.map(row => [...row])]));
    for (const [key, r, c, mark] of all) (next[key] ??= drawingOf(body, key).map(row => Array(row.length).fill('.')))[r][c] = mark;
    const left = Object.entries(next).map(([key, rows]) => [key, rows.map(row => row.join(''))]).filter(([, rows]) => rows.some(row => /[+-]/.test(row)));
    return left.length ? Object.fromEntries(left) : undefined;
  }
  const setting = (its, marks) => ({ ...its, ...(marks && { squares: marks }) });
  const switched = (those, on) => choose(names, letters, usual, new Set(those.map(letter => names.get(letter))), on), lettersOf = g => [...g.letters, ...g.hidden];
  const its = {
    takes: square => ({ '+': true, '-': false })[markAt(square)] ?? !keep.has(square.letter),
    area(g) {
      const stay = g.letters.filter(letter => keep.has(letter)).length;
      return marksIn(g.letters).length || (stay && stay < g.letters.length) ? 'some' : stay ? 'none' : 'all';
    },
    withArea: (g, on) => setting(switched(lettersOf(g), on), marked(marksIn(lettersOf(g)).map(one => [...one, '.']))),
    // (No mark where its letter says the same in every color. A limb in one color has no squares: all of it is switched.)
    withSquares(all, on) {
      const saysSo = letter => !keep.has(letter) === on && (letters[names.get(letter)] === on || usual.every(stays => stays.has(letter) === !on)), whole = [...new Set(all.filter(one => !one.key).map(({ letter }) => letter))];
      return setting(whole.length ? switched(whole, on) : letters, marked(all.filter(one => one.key).map(({ letter, key, col, row }) => [key, row, col, saysSo(letter) ? '.' : on ? '+' : '-'])));
    },
  };
  return its;
}
