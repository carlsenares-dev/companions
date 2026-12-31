// Animations with things in them in which the companion shows pictures somebody drew of it, for tests.
//   drawnView(design, view, sizes)    what a file has for that view of the companion: it as it stands, once for each of these: { left, right, up }, so many
//                                     columns and rows more on that side, with a painted square in the outer corner of them, so it can be seen where they are
//   drawnScene(design, { n, views, sizes })    a `scene` that shows all of these one after the other, from both sides, looking both ways, beside a block; its
//                                     own figure is seen before and after. n: its id
//   SIZES                             some of them: as it stands, odd and even, higher, and more on one side than on the other
import { mainOf } from '../../engine/at-rest.js';
import { jointsOf } from '../../engine/fit-scene.js';
import { sceneParts } from '../../engine/scene-file.js';
import { madeUpScene } from './made-up-scenes.mjs';
import { madeOf } from './our-plays.mjs';
import { idOf } from './plain-scenes.mjs';

export const SIZES = [{}, { right: 1 }, { left: 3, right: 1, up: 2 }, { left: 1, right: 4, up: 5 }];

// Keep the random turns, with pictures and moving parts the companion actually has.
export function* turningFigures(design, count) {
  for (let seed = 0; count; seed++) {
    const file = madeUpScene(seed), self = file.scene.rows.find(row => row.is === 'self');
    if (!self.steps.some(step => step.turn)) continue;
    for (const step of self.steps) if (step.at) step.at[0] /= 2;  // room to stand on the window even at scale eight
    file.for = design.id;
    delete self.uses;
    for (const view of ['front', 'side']) if (self[view]) self[view] = drawnView(design, view);
    for (const step of self.steps) if (step.joints) {
      const view = step.side ? 'side' : 'front', parts = jointsOf(design, view);
      for (const part of Object.keys(step.joints)) {
        if (!parts[part]) delete step.joints[part];
        else ((self.uses ??= {})[view] ??= {})[part] = parts[part];
      }
      if (!Object.keys(step.joints).length) delete step.joints;
    }
    const valid = sceneParts(file);
    if (valid) { yield { seed, scene: valid.scene }; count--; }
  }
}

export function drawnView(design, view, sizes = SIZES) {
  // (Made as for one of ours: an animation without things for a companion somebody made is never a file of its own.)
  const { colors, follows, on: { palette, art: main }, play: { pictures: [{ art, head }] } } = madeOf({ ...design, id: 'ares' }, 'still', 'idle', { view }), [letter] = Object.keys(colors);
  return { on: { palette, art: main }, colors, follows, pictures: sizes.map(({ left = 0, right = 0, up = 0 }) => {
    const w = left + art[0].length + right, rows = [...Array(up).fill('.'.repeat(w)), ...art.map(row => '.'.repeat(left) + row + '.'.repeat(right))];
    if (left || up) rows[0] = letter + rows[0].slice(1);
    if (right) rows[0] = rows[0].slice(0, -1) + letter;
    return { art: rows, ...(head && { head: { cols: head.cols.map(col => col + left), top: head.top + up } }) };
  }) };
}

export function drawnScene(design, { n = 1, views = ['front', 'side'], sizes = SIZES } = {}) {
  const there = views.filter(view => mainOf(design, view)), its = Object.fromEntries(there.map(view => [view, drawnView(design, view, sizes)]));
  const shown = there.flatMap(view => sizes.flatMap((_, pic) => [false, true].map(left => ({ ms: 120, pic, at: [pic - 1, pic], ...(view === 'side' && { side: true }), ...(left && { left: true }), ...(pic === 1 && { glide: 'even' }) }))));
  const block = { is: 'thing', name: 'Block', colors: { a: '#808080' }, pictures: [{ art: ['aa', 'aa'] }], steps: [{ ms: 300, pic: 0, at: [12, 0] }] };
  return { id: idOf(n), name: `Drawn ${n}`, as: 'idle', times: 1, rows: [block, { is: 'self', ...its, steps: [{ ms: 200 }, ...shown, { ms: 200 }] }] };
}
