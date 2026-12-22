// Copying in the editor (maker/editor/work.js): what is copied, where it's pasted, and that it holds for another view and
// another drawing.
//   node --test tools/editor-copy.test.mjs
import './lib/wear-design.mjs';                                // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { createWork } from '../maker/editor/work.js';
import { cleanSource, emptySource, paint, PAINT_LETTERS } from '../maker/source.js';

const RED = '#e5484d', BLUE = '#3db4f5', at = (c, r) => [c + 0.5, r + 0.5];
const FRONT = ['........', '.RR.....', '.R......', '........', '..BBBB..', '..BBBB..', '..B..B..', '..B..B..'];
const START = drawing(FRONT, { colors: { R: RED, B: BLUE }, eyes: marked([1, 1, 1, 1]), side: { from: 'drawn', art: FRONT.map((row, r) => (r > 3 ? '...BB...' : '........')) } });
const rows = (work, view = 'front', { source } = work.now()) => source[view].art.map(row => row.replace(/[^.]/g, ch => ({ [RED]: 'R', [BLUE]: 'B' })[source.colors[ch].toLowerCase()] ?? '?'));
const shown = work => { const { art, colors } = work.picture(); return art.map(row => row.replace(/[^.]/g, ch => ({ [RED]: 'R', [BLUE]: 'B' })[colors[ch].toLowerCase()] ?? '?')); };
const press = (work, copies, ...places) => { work.down(places[0], null, copies); for (const place of places.slice(1)) work.move([place]); };
const select = (work, from, to) => { work.tool('select'); press(work, false, from, to); work.up(); };
function open(source = START, clipboard = { piece: null }) {
  const steps = [], work = createWork({ source }, { kept: about => steps.push(about), clipboard });
  return { work, steps, clipboard };
}

test('copied and pasted, it floats over where it was, is moved, and put down as one step', () => {
  const { work, steps } = open();
  assert.equal(work.canPaste(), false);
  work.paste();
  assert.equal(work.isOpen(), false, 'nothing was copied yet');
  select(work, at(1, 1), at(2, 2));
  work.copy();
  assert.deepEqual([steps.length, work.isOpen(), String(work.selected()), work.canPaste()], [0, false, '1,1,2,2', true], 'copying changes nothing');
  work.paste();
  assert.deepEqual([work.isOpen(), String(work.selected()), shown(work)], [true, '1,1,2,2', rows(work)]);
  work.nudge([2, 0]); work.nudge([0, 3]);
  assert.equal(steps.length, 0);
  assert.deepEqual(shown(work).slice(4, 6), ['..BRRB..', '..BRBB..'], 'seen while it floats; what is empty in it covers nothing');
  work.confirm([0, 0]);
  assert.deepEqual([rows(work).slice(1, 6), steps.length], [['.RR.....', '.R......', '........', '..BRRB..', '..BRBB..'], 1]);
  assert.deepEqual(cleanSource(work.now().source), work.now().source);
  work.undo();
  assert.deepEqual(rows(work), FRONT);
});

test('a drag with Alt leaves what was there, a drag without it takes it along', () => {
  for (const copies of [true, false]) {
    const { work, steps } = open();
    select(work, at(1, 1), at(2, 2));
    press(work, copies, at(1, 1), at(5, 1)); work.up();
    assert.equal(work.isOpen(), true, 'it floats until it’s put down');
    work.confirm([0, 0]);
    assert.deepEqual([rows(work)[1], rows(work)[2], steps.length], copies ? ['.RR..RR.', '.R...R..', 1] : ['.....RR.', '.....R..', 1]);
  }
  // Without going anywhere it's a click on what is selected.
  const { work, steps } = open();
  select(work, at(1, 1), at(2, 2));
  press(work, true, at(1, 1), at(3, 1), at(1, 1)); work.up();
  assert.deepEqual([work.isOpen(), steps.length, String(work.selected())], [false, 0, '1,1,2,2']);
  // One copy after the other.
  press(work, true, at(1, 1), at(4, 1)); work.up(); press(work, true, at(4, 1), at(6, 1)); work.up(); work.end();
  assert.deepEqual([rows(work)[1], steps.length], ['.RR.RRRR', 2]);
});

test('cut, it’s gone from there as one step; of what floats only that is taken, not what lies under it', () => {
  const { work, steps, clipboard } = open();
  select(work, at(1, 1), at(2, 2));
  work.copy(true);
  assert.deepEqual([rows(work)[1], rows(work)[2], steps.length], ['........', '........', 1]);
  work.paste(); work.nudge([1, 0]); work.end();
  assert.deepEqual([rows(work)[1], rows(work)[2], steps.length], ['..RR....', '..R.....', 2]);
  work.nudge([1, 0]); work.nudge([0, 3]);
  work.copy();
  assert.deepEqual([clipboard.piece.at, clipboard.piece.cells.map(([, , color]) => color)], [[3, 4], [RED, RED, RED]], 'only what floated');
});

test('Cut on what floats leaves what is under it', () => {
  for (const pasted of [false, true]) {
    const { work, clipboard } = open();
    select(work, at(1, 1), at(2, 2));
    if (pasted) { work.copy(); work.paste(); }
    work.nudge([1, 0]); work.nudge([0, 3]);
    clipboard.piece = null;
    work.copy(true);
    assert.deepEqual([rows(work).slice(1, 6), clipboard.piece.cells.length], [[pasted ? '.RR.....' : '........', pasted ? '.R......' : '........', '........', '..BBBB..', '..BBBB..'], 3]);
  }
});

test('it holds from the front to the side and from one drawing to the next, in its colors', () => {
  const { work, clipboard } = open();
  select(work, at(1, 1), at(2, 2));
  work.copy(); work.look('side'); work.paste(); work.end();
  assert.deepEqual([rows(work, 'side').slice(1, 3), rows(work)], [['.RR.....', '.R......'], FRONT]);
  work.close();
  const next = open(emptySource('noLegs', 8, 8), clipboard);
  next.work.paste();
  assert.deepEqual(shown(next.work).slice(1, 3), ['.RR.....', '.R......'], 'in colors that drawing doesn’t have yet');
  next.work.end();
  assert.deepEqual(rows(next.work).slice(1, 3), ['.RR.....', '.R......']);
  assert.equal(open(emptySource('noLegs', 8, 8)).work.canPaste(), false, 'another clipboard has nothing of it');
});

test('where the place it was copied from isn’t there, it comes to the middle', () => {
  const clipboard = { piece: null }, large = open(paint(emptySource('noLegs', 20, 20), 'front', [[15, 15], [16, 15]], RED), clipboard).work, small = open(emptySource('noLegs', 8, 8), clipboard).work;
  select(large, at(15, 15), at(16, 15)); large.copy(); small.paste();
  assert.equal(String(small.selected()), '3,3,4,3');
  // One that is larger than the drawing: what is outside is left out.
  const all = open(paint(emptySource('noLegs', 20, 20), 'front', Array.from({ length: 20 }, (_, c) => [c, c]), RED), clipboard).work, tiny = open(emptySource('noLegs', 8, 8), clipboard).work;
  select(all, at(0, 0), at(19, 19)); all.copy(); tiny.paste();
  assert.equal(String(tiny.selected()), '0,0,7,7');
  tiny.end();
  assert.deepEqual(rows(tiny).map(row => row.indexOf('R')), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('Escape takes back what was pasted, and Undo too, also where it changed nothing', () => {
  for (const back of ['takeBack', 'undo']) {
    const { work } = open();
    work.press([7, 0]);
    const before = work.now();
    select(work, at(1, 1), at(2, 2)); work.copy(); work.paste();
    work[back]();
    assert.deepEqual([work.now() === before, work.isOpen()], [true, false], `${back}: just where it was`);
    work.paste(); work.nudge([1, 0]); work[back]();
    assert.deepEqual([work.now() === before, work.isOpen()], [true, false], back);
  }
});

test('nothing colored there: it says so, and what was copied before stays', () => {
  const { work, clipboard } = open();
  select(work, at(1, 1), at(2, 2)); work.copy();
  const { piece } = clipboard;
  select(work, at(6, 0), at(7, 1)); work.copy(true);
  assert.deepEqual([work.state().message.key, clipboard.piece === piece], ['nothingThere', true]);
  work.unselect(); work.copy();
  assert.equal(clipboard.piece, piece);
});

test('more colors than a drawing can have are refused in words, and nothing floats', () => {
  const clipboard = { piece: null }, colors = n => `#0000${(n + 16).toString(16)}`;
  let full = emptySource('noLegs', 8, 8);
  for (let i = 0; i < PAINT_LETTERS.length; i++) full = paint(full, 'front', [[i % 8, Math.floor(i / 8)]], colors(i));
  const one = open(START, clipboard).work, { work } = open(full, clipboard);
  select(one, at(1, 1), at(2, 2)); one.copy(); work.paste();
  assert.deepEqual([work.isOpen(), work.state().message.key, work.now().source === full], [false, 'tooManyPasted', true]);
});

test('a side that is made from the front takes no paste', () => {
  const { work } = open(drawing(FRONT, { colors: { R: RED, B: BLUE } }));
  select(work, at(1, 1), at(2, 2)); work.copy(); work.look('side'); work.paste();
  assert.deepEqual([work.isOpen(), work.state().message.at], [false, 'locked']);
});
