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

test('Undo takes back what floats, not the stroke before it, also where putting it down would change nothing', () => {
  for (const [copies, from, to, where] of [[true, at(3, 4), at(3, 5), at(4, 4)], [false, at(4, 0), at(5, 1), at(7, 1)]]) {   // blue over blue, and squares that are empty
    const { work } = open();
    work.press([0, 7]);
    const before = work.now();
    select(work, from, to); press(work, copies, from, where); work.up();
    assert.deepEqual([work.isOpen(), work.can().undo], [true, true]);
    work.undo();
    assert.deepEqual([work.now() === before, work.isOpen(), String(work.selected())], [true, false, [...from, ...to].map(Math.floor).join()]);
    work.undo();
    assert.deepEqual(rows(work), FRONT, 'the next one takes back the stroke');
  }
});

test('a piece larger than the drawing goes only where there is room for its colors, and it says so', () => {
  const color = n => `#${(0x102030 + n * 0x010203).toString(16)}`, colored = (source, squares, from) => squares.reduce((of, square, i) => paint(of, 'front', [square], color(from + i)), source);
  // 54 colors at the top and at the bottom. In the piece one color that is seen when it's pasted, and ten that are beside the drawing then.
  const full = colored(emptySource('noLegs', 16, 16), Array.from({ length: 54 }, (_, i) => [i % 16, i < 48 ? Math.floor(i / 16) : 15]), 0);
  const wide = colored(emptySource('noLegs', 20, 10), [[2, 5], ...Array.from({ length: 10 }, (_, r) => [1, r])], 100), clipboard = { piece: null };
  const large = open(wide, clipboard).work, { work } = open(full, clipboard);
  select(large, at(0, 0), at(19, 9)); large.copy(); work.paste();
  const piece = () => work.picture().art.slice(3, 15).flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r + 3]])));
  assert.deepEqual([piece(), work.state().message], [[[0, 8]], null]);
  work.nudge([1, 0]);
  assert.deepEqual([piece(), work.state().message, work.isOpen()], [[[0, 8]], { at: 'top', key: 'tooManyPasted' }, true], 'it stays where all of it fits');
  work.nudge([0, 1]);
  assert.deepEqual([piece(), work.state().message], [[[0, 9]], null], 'and goes everywhere else');
  const { art } = work.picture();
  work.end();
  assert.deepEqual([work.now().source.front.art, work.state().message], [art, null]);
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

test('empty squares that were dragged somewhere are still nothing to copy, and what they lie over there stays', () => {
  for (const [called, copies] of Object.entries({ Copy: work => work.copy(), Cut: work => work.copy(true), 'a drag with Alt'(work) { press(work, true, at(1, 1), at(4, 3)); work.up(); work.end(); } })) {
    const { work, steps, clipboard } = open();
    select(work, at(6, 1), at(7, 2)); press(work, false, at(6, 1), at(1, 1)); work.up();
    assert.equal(String(work.selected()), '1,1,2,2', called);
    copies(work);
    assert.deepEqual([work.state().message?.key, clipboard.piece, steps.length, rows(work)], ['nothingThere', null, 0, FRONT], called);
  }
});

const colorOf = n => `#0000${(n + 16).toString(16)}`;
// As many colors as that, a square of each.
const colored = many => { let source = emptySource('noLegs', 8, 8); for (let i = 0; i < many; i++) source = paint(source, 'front', [[i % 8, Math.floor(i / 8)]], colorOf(i)); return source; };
test('once a paste brought the last color there is room for, the one in the hand is no longer changed into another new one', () => {
  const clipboard = { piece: null }, one = open(START, clipboard).work, { work } = open(colored(PAINT_LETTERS.length - 1), clipboard), NEW = '#00ff00';
  select(one, at(1, 1), at(1, 1)); one.copy();
  work.choose(NEW); work.paste(); work.nudge([6, 6]); work.end();   // (to the one square that is empty)
  assert.equal(new Set(work.now().source.front.art.join('')).size, PAINT_LETTERS.length);
  work.chooser(NEW);
  assert.deepEqual([work.open('color'), work.state().message], [null, { at: 'colors', key: 'tooMany' }]);
  // One that is in the drawing can be changed as before.
  work.chooser(colorOf(0)); work.mix(NEW); work.end();
  assert.ok(work.now().source.front.art[0][0] !== '.' && Object.values(work.now().source.colors).includes(NEW));
});

test('more colors than a drawing can have are refused in words, and nothing floats', () => {
  const clipboard = { piece: null }, full = colored(PAINT_LETTERS.length);
  const one = open(START, clipboard).work, { work } = open(full, clipboard);
  select(one, at(1, 1), at(2, 2)); one.copy(); work.paste();
  assert.deepEqual([work.isOpen(), work.state().message.key, work.now().source === full], [false, 'tooManyPasted', true]);
});

test('a pasted piece floats over a suggested side and makes it a side of its own when placed', () => {
  const { work, steps } = open(drawing(FRONT, { colors: { R: RED, B: BLUE } })), before = work.now().source;
  select(work, at(1, 1), at(2, 2)); work.copy(); work.look('side'); work.paste();
  work.nudge([4, 0]);
  assert.ok(work.open('float'));
  assert.equal(work.picture().source.side.from, 'drawn');
  assert.equal(work.now().source, before);
  assert.equal(work.takeBack(), true);
  assert.deepEqual(steps, []);
  work.paste(); work.nudge([4, 0]); work.end();
  assert.equal(work.now().source.side.from, 'drawn');
  assert.equal(steps.length, 1);
  work.undo();
  assert.equal(work.now().source, before);
});
