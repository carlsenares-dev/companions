// A drawing has its own body and a copy of the page's animations. Skins
// belong to neither. A shared color matters to both.
import { markOf } from '../engine/made-file.js';
import { same } from '../engine/made-source.js';
import { lettersPlayed, lettersUsed } from './source.js';

const known = new WeakMap();
export function drawingMarks(source) {
  if (known.has(source)) return known.get(source);
  const { skins, plays, follows, picks, pointerOn, colors, names = {}, ...body } = source;
  const drawn = lettersUsed(source), used = lettersPlayed(plays, follows);
  const palette = letters => Object.fromEntries(letters.map(ch => [ch, [colors[ch], names[ch]]]));
  const marks = {
    body: markOf({ ...body, colors: palette(Object.keys(colors).filter(ch => drawn.has(ch) || !used.has(ch))) }),
    acts: markOf({ plays, follows, picks, pointerOn, colors: palette([...used]) }),
  };
  known.set(source, marks);
  return marks;
}

// Changing a body color can change letters in the pictures too. A change
// to the pictures alone (including carrying a stroke) is work on them.
export function changedActs(before, after) {
  if (!before || before === after) return false;
  if (!same(before.picks, after.picks) || before.pointerOn !== after.pointerOn) return true;
  if (!before.plays && !after.plays) return false;
  const a = drawingMarks(before), b = drawingMarks(after);
  if (a.acts === b.acts) return false;
  const about = source => source.plays?.map(({ pictures, ...play }) => play);
  return a.body === b.body || !same(about(before), about(after));
}
