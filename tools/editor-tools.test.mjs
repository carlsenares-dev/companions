// The editor's tools (maker/editor/tools.js): where the pointer was goes in, a changed drawing comes out. Strokes made
// by chance, always the same for a number, are compared with a plain painter of this file, which knows only colors.
//   node --test tools/editor-tools.test.mjs                    300 drawings by chance, seconds
//   STROKES=5000 node --test tools/editor-tools.test.mjs       so many
import './lib/wear-design.mjs';                                // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { colorWord, fromHsv, keepPlaces, readHex, STARTER, toHsv } from '../maker/editor/colors.js';
import { gripOn, wayRound } from '../maker/editor/canvas.js';
import { added } from '../maker/editor/marks.js';
import * as S from '../maker/editor/selection.js';
import * as T from '../maker/editor/tools.js';
import { known, noteAt, problem } from '../maker/editor/words.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { cleanSource, createHistory, emptySource, hasRoomFor, PAINT_LETTERS } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { STRINGS } from '../ui/strings.js';

const MANY = Math.max(300, Number(process.env.STROKES) || 0), RED = '#e5484d', BLUE = '#3db4f5';
const freeze = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); } return value; };
const empty = (w, h) => freeze(emptySource('noLegs', w, h));
const mid = (...squares) => squares.map(square => square.map(v => v + 0.5));                 // the middles of squares
const colorsOf = (source, view = 'front') => source[view].art.map(row => [...row].map(ch => source.colors[ch] ?? null));
const drawn = (source, view = 'front') => colorsOf(source, view).map(row => row.map(color => (color ? '#' : '.')).join(''));
const stroke = (source, squares, more = {}) => T.use(source, more.view ?? 'front', mid(...squares), { tool: 'pencil', color: RED, ...more });

// ---------- pencil and eraser ----------
test('a stroke has no gaps, however far apart the places are', () => {
  assert.deepEqual(drawn(stroke(empty(6, 4), [[0, 0], [5, 3]])), ['#.....', '.##...', '...##.', '.....#']);
  assert.deepEqual(drawn(stroke(empty(6, 4), [[0, 0], [5, 0], [5, 3], [0, 3]])), ['######', '.....#', '.....#', '######']);
  for (let c = 0; c < 48; c += 5) for (let r = 0; r < 48; r += 7) {
    const line = T.squaresBetween([20, 30], [c, r]);
    assert.deepEqual([line[0], line.at(-1)], [[20, 30], [c, r]]);
    for (let i = 1; i < line.length; i++) assert.ok(Math.max(Math.abs(line[i][0] - line[i - 1][0]), Math.abs(line[i][1] - line[i - 1][1])) <= 1, 'every square touches the one before');
  }
});
test('a stroke that leaves the drawing goes on where it comes back, and colors nothing at the edge in between', () => {
  assert.deepEqual(drawn(stroke(empty(5, 4), [[3, 0], [8, 0], [8, 3], [3, 3]])), ['...##', '.....', '.....', '...##']);
  const out = empty(5, 4);
  assert.equal(stroke(out, [[-3, 1], [-3, 9], [40, 9]]), out, 'one that is only outside changes nothing');
});
test('a wider pencil has the pointer in its middle and is cut off at the edges', () => {
  assert.deepEqual(drawn(stroke(empty(5, 5), [[2, 2]], { tip: 3 })), ['.....', '.###.', '.###.', '.###.', '.....']);
  assert.deepEqual(drawn(stroke(empty(5, 5), [[0, 0]], { tip: 3 })), ['##...', '##...', '.....', '.....', '.....']);
  // Two squares: the corner nearest to the pointer is in the middle.
  assert.deepEqual(drawn(T.use(empty(4, 4), 'front', [[2.1, 2.1]], { tool: 'pencil', color: RED, tip: 2 })), ['....', '.##.', '.##.', '....']);
  assert.deepEqual(drawn(T.use(empty(4, 4), 'front', [[1.9, 1.9]], { tool: 'pencil', color: RED, tip: 2 })), ['....', '.##.', '.##.', '....']);
});
test('the eraser empties, and what isn\'t used any more isn\'t among the colors', () => {
  const two = stroke(stroke(empty(4, 4), [[0, 0], [3, 0]]), [[0, 1], [3, 1]], { color: BLUE }), one = stroke(two, [[0, 1], [3, 1]], { tool: 'eraser' });
  assert.deepEqual(T.colorsIn(two).map(([, color]) => color), [RED, BLUE]);
  assert.deepEqual(T.colorsIn(one).map(([, color]) => color), [RED]);
  assert.deepEqual(drawn(one), ['####', '....', '....', '....']);
});

test('a missing suggestion stays locked and a side with nothing left starts empty', () => {
  const blank = empty(8, 8), work = createWork({ source: blank });
  work.look('side'); work.press([2, 2]);
  assert.equal(work.canEdit(), false);
  assert.equal(work.now().source, blank);
  const front = drawing(['........', '........', '..BBBB..', '..BBBB..', '..BBBB..', '..BBBB..', '........', '........'], { mouth: [2, 2, 5, 5], side: { from: 'plain' } });
  assert.ok(build(front).notes.includes('side-gone'));
  const plain = createWork({ source: front });
  plain.look('side');
  assert.ok(plain.suggestion().art.every(row => /^\.+$/.test(row)));
  plain.tool('eraser'); plain.press([0, 0]); assert.equal(plain.now().source, front);
  plain.tool('pencil'); plain.choose(RED); plain.press([0, 0]);
  assert.equal(plain.now().source.side.from, 'drawn');
  assert.equal(plain.now().source.side.art.join('').replaceAll('.', '').length, 1);
  plain.undo(); assert.equal(plain.now().source, front);
});

test('the suggested side shows the same ready eyes and arms before and after the first stroke', () => {
  const body = drawing(['..........', ...Array(8).fill('.BBBBBBBB.'), '..........']);
  const source = added(added(body, 'front', 'eyes', 'round'), 'front', 'arms', 'block');
  const work = createWork({ source });
  work.look('side');
  const squares = () => {
    const { art, colors, ready } = work.picture(), pixels = (art ?? work.suggestion().art).map(row => [...row].map(ch => colors[ch] ?? null));
    for (const [c, r, color] of ready) if (pixels[r]?.[c] !== undefined) pixels[r][c] = color;
    return pixels;
  };
  const before = squares();
  work.side('drawn');
  const ready = work.picture().ready;
  assert.equal(work.now().source.side.eyes.how, 'added');
  assert.equal(work.now().source.side.arms.how, 'added');
  assert.ok(ready.length > 0);
  assert.deepEqual(squares(), before);
  work.undo();
  work.choose(RED); work.press([0, 0]);
  before[0][0] = RED;
  assert.deepEqual(squares(), before);
});

// ---------- mirroring ----------
test('mirroring colors column width - 1 - c as well; the middle column of an odd width is its own mirror', () => {
  assert.deepEqual(drawn(stroke(empty(6, 4), [[0, 0], [2, 2]], { mirror: true })), ['#....#', '.#..#.', '..##..', '......']);
  assert.deepEqual(drawn(stroke(empty(5, 4), [[0, 0], [2, 2]], { mirror: true })), ['#...#', '.#.#.', '..#..', '.....']);
  assert.deepEqual(drawn(stroke(empty(6, 4), [[1, 1]], { mirror: true, tip: 2 })), ['......', '.####.', '.####.', '......']);
  const { to } = T.createStroke({ width: 5, height: 4, mirror: true });
  assert.deepEqual(to([2.5, 0.5]), [[2, 0]], 'only once');
  assert.deepEqual(to([3.5, 0.5]), [[3, 0], [1, 0]]);
  assert.deepEqual(to([1.5, 0.5]), [], 'a square is new only once');
});

// ---------- fill ----------
test('fill takes the squares of one color that touch, and mirrored both areas there were before', () => {
  const wall = stroke(empty(7, 5), [[3, 0], [3, 4]]);
  assert.deepEqual(drawn(stroke(wall, [[0, 0]], { tool: 'fill', color: BLUE })), Array(5).fill('####...'));
  assert.deepEqual(drawn(stroke(wall, [[0, 0]], { tool: 'fill', color: BLUE, mirror: true })), Array(5).fill('#######'));
  // Diagonal squares don't touch.
  const steps = stroke(empty(4, 4), [[0, 3], [3, 0]]);
  assert.deepEqual(drawn(stroke(steps, [[0, 0]], { tool: 'fill', color: BLUE })), ['####', '###.', '##..', '#...']);
  // The other half has another color there: both are filled, neither goes on into the other's.
  const halves = stroke(stroke(empty(6, 4), [[0, 0], [2, 0], [2, 1], [0, 1]]), [[3, 0], [5, 0], [5, 1], [3, 1]], { color: BLUE });
  const both = colorsOf(stroke(halves, [[0, 0]], { tool: 'fill', color: '#ffffff', mirror: true }));
  assert.deepEqual(both[0], Array(6).fill('#ffffff'));
  assert.deepEqual(both[2], Array(6).fill(null));
  assert.equal(stroke(wall, [[3, 0]], { tool: 'fill' }), wall, 'the same color again changes nothing');
});

// ---------- a selection ----------
test('a box is cut at the edges, and none is outside', () => {
  assert.deepEqual(T.boxBetween([4.2, 3.9], [1.1, 0.2], [6, 6]), [1, 0, 4, 3]);
  assert.deepEqual(T.boxBetween([-3, 2], [2, 90], [6, 6]), [0, 2, 2, 5]);
  assert.equal(T.boxBetween([7, 7], [9, 9], [6, 6]), null);
  assert.deepEqual(T.within([1, 1, 2, 2], [-9, 9], [6, 6]), [-2, 4], 'a square of it stays on the drawing');
});
test('moving, flipping and emptying touch only the box, and empty squares cover nothing', () => {
  const source = drawing(['R.....', 'RR....', '......', '..BBBB'], { colors: { R: RED, B: BLUE } });
  assert.deepEqual(S.moved(source, 'front', [0, 0, 1, 1], [2, 2]).front.art, ['......', '......', '..R...', '..RRBB']);
  assert.deepEqual(S.flipped(source, 'front', [0, 0, 1, 1], 'across').front.art, ['.R....', 'RR....', '......', '..BBBB']);
  assert.deepEqual(S.flipped(source, 'front', [0, 0, 1, 1], 'down').front.art, ['RR....', 'R.....', '......', '..BBBB']);
  assert.deepEqual(S.emptied(source, 'front', [0, 0, 1, 3]).front.art, ['......', '......', '......', '..BBBB']);
  assert.equal(S.moved(source, 'front', [0, 0, 1, 1], [0, 0]), source);
});
test('eyes that are moved with their squares are still its eyes', () => {
  const source = drawing(['BBBBBB', 'BKBBKB', 'BBBBBB', 'BBBBBB', 'BBBBBB'], { eyes: marked([1, 1, 1, 1], [4, 1, 4, 1]) });
  assert.deepEqual(S.moved(source, 'front', [0, 1, 5, 1], [0, 1]).front.eyes.boxes, [[1, 2, 1, 2], [4, 2, 4, 2]]);
});

// ---------- the whole drawing ----------
test('shifting takes everything along, and says before how many colored rows an edge would lose', () => {
  const source = drawing(['......', '.RR...', '.RR...', 'B.....', '......'], { colors: { R: RED, B: BLUE } });
  assert.deepEqual(T.shifted(source, 'front', [1, -1]).front.art, ['..RR..', '..RR..', '.B....', '......', '......']);
  assert.deepEqual([1, 2, 3].map(n => T.linesLost(source, 'front', 'top', n)), [0, 1, 2]);
  assert.deepEqual([1, 2].map(n => T.linesLost(source, 'front', 'bottom', n)), [0, 1]);
  assert.deepEqual([1, 2].map(n => T.linesLost(source, 'front', 'left', n)), [1, 2]);
  assert.deepEqual([3, 4].map(n => T.linesLost(source, 'front', 'right', n)), [0, 1]);
  assert.deepEqual(T.resized(source, 'front', { left: 1, bottom: -1 }).front.art, ['.......', '..RR...', '..RR...', '.B.....']);
  assert.equal(T.fitsEdges(source, 'front', { top: -2 }), false);
  assert.equal(T.fitsEdges(source, 'front', { top: -1 }), true);
  assert.equal(T.fitsEdges(empty(48, 48), 'front', { right: 1 }), false);
});

// ---------- colors ----------
test('a color that is changed is changed everywhere, in front and at the side', () => {
  const source = drawing(['RR..', 'RB..', '....', '....'], { colors: { R: RED, B: BLUE }, side: { from: 'drawn', art: ['.RR.', '.R..', '....', '....'] } });
  const next = T.recolored(source, T.letterOf(source, RED.toUpperCase()), '#96d35f');
  assert.deepEqual(colorsOf(next)[1], ['#96d35f', BLUE, null, null]);
  assert.deepEqual(colorsOf(next, 'side')[0], [null, '#96d35f', '#96d35f', null]);
  assert.equal(T.letterOf(next, RED), null);
  assert.equal(T.colorAt(next, 'front', [1, 1]), BLUE);
  assert.equal(T.colorAt(next, 'front', [9, 9]), null);
});
test('64 colors are the most: one more changes nothing, and one that was painted over makes room', () => {
  let full = empty(8, 8);
  for (let i = 0; i < PAINT_LETTERS.length; i++) full = stroke(full, [[i % 8, Math.floor(i / 8)]], { color: `#0000${(i + 16).toString(16)}` });
  assert.equal(T.colorsIn(full).length, 64);
  assert.equal(hasRoomFor(full, RED), false);
  assert.equal(stroke(full, [[0, 0]]), full);
  const less = stroke(full, [[0, 0]], { tool: 'eraser' });
  assert.equal(hasRoomFor(less, RED), true);
  assert.equal(T.colorAt(stroke(less, [[0, 0]]), 'front', [0, 0]), RED);
});
test('a color goes to hue and shade and back, and is read as people type it', () => {
  for (const color of [...STARTER, '#000000', '#010203', '#fefefe', '#7f7f80']) assert.equal(fromHsv(toHsv(color)), color);
  assert.deepEqual(['#3DB4F5', ' 3db4f5 ', '3bf', '#12', 'blue', '#12345g'].map(readHex), [BLUE, BLUE, '#33bbff', null, null, null]);
  assert.equal(new Set(STARTER).size, 16);
  const words = color => { const { word, tone } = colorWord(color); return [tone, word].filter(Boolean).join(' '); };
  assert.deepEqual(['#000000', '#ffffff', RED, '#ffd34e', '#2f9e5b', '#8b5a2b', '#1b2a40', '#ff8fb8'].map(words), ['black', 'white', 'red', 'yellow', 'green', 'brown', 'dark blue', 'light pink']);
});
test('every color keeps its place: drawn with, changed, taken back, and when others come and go', () => {
  const places = keepPlaces(), [A, B, C, D] = ['#111111', '#222222', '#333333', '#444444'];
  assert.deepEqual(places([], []), []);
  assert.deepEqual(places([['a', STARTER[4]]], []), [], 'one of the starter palette stays where it is');
  assert.deepEqual(places([], [A]), [A]);
  assert.deepEqual(places([], [B, A]), [A, B], 'the newest comes last, though it is told first');
  assert.deepEqual(places([['a', B]], [A]), [A, B], 'drawn with');
  assert.deepEqual(places([['a', B], ['b', C]], [A]), [A, B, C]);
  assert.deepEqual(places([['a', D], ['b', C]], [A]), [A, D, C], 'changed');
  assert.deepEqual(places([['a', B], ['b', C]], [A]), [A, B, C], 'and taken back');
  assert.deepEqual(places([['b', C]], [A]), [A, C], 'painted over');
  assert.deepEqual(places([['b', STARTER[0]]], [A]), [A], 'changed to one of the starter palette');
  assert.deepEqual(places([['a', A], ['b', A]], []), [A], 'two letters of one color are one');
});

// ---------- by chance, against a painter that knows only colors ----------
// Its own way of doing each: lines in whole numbers, an area that grows until nothing is added.
function painter(w, h) {
  let cells = Array.from({ length: h }, () => Array(w).fill(null));
  const copy = () => cells.map(row => [...row]), inside = (c, r) => c >= 0 && r >= 0 && c < w && r < h;
  const round = (n, d) => Math.floor((2 * n + d) / (2 * d));
  return {
    cells: () => cells,
    stroke(places, { color, tip, mirror }) {
      const next = copy(), dab = (c, r) => { for (let y = 0; y < tip; y++) for (let x = 0; x < tip; x++) for (const at of mirror ? [c + x, w - 1 - c - x] : [c + x]) if (inside(at, r + y)) next[r + y][at] = color; };
      const corners = places.map(([x, y]) => [x, y].map(v => Math.floor(v - [0, 0, 0.5, 1][tip])));
      dab(...corners[0]);
      for (let i = 1; i < corners.length; i++) {
        const [[a, b], [c, d]] = [corners[i - 1], corners[i]], n = Math.max(Math.abs(c - a), Math.abs(d - b));
        for (let k = 1; k <= n; k++) dab(round(a * n + (c - a) * k, n), round(b * n + (d - b) * k, n));
      }
      cells = next;
    },
    fill([x, y], { color, mirror }) {
      const next = copy(), was = cells;
      for (const c0 of mirror ? [Math.floor(x), w - 1 - Math.floor(x)] : [Math.floor(x)]) {
        const area = new Set([`${c0},${Math.floor(y)}`]), of = was[Math.floor(y)][c0];
        for (let grew = true; grew;) {
          grew = false;
          for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (was[r][c] === of && !area.has(`${c},${r}`) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => area.has(`${c + dx},${r + dy}`))) { area.add(`${c},${r}`); grew = true; }
        }
        for (const key of area) { const [c, r] = key.split(',').map(Number); next[r][c] = color; }
      }
      cells = next;
    },
    move([c0, r0, c1, r1], [dx, dy]) {
      const next = copy(), was = cells, picked = (c, r) => c >= c0 && c <= c1 && r >= r0 && r <= r1;
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (picked(c, r)) next[r][c] = null;
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (picked(c - dx, r - dy) && was[r - dy][c - dx]) next[r][c] = was[r - dy][c - dx];
      cells = next;
    },
    shift: ([dx, dy]) => { const was = cells; cells = was.map((row, r) => row.map((_, c) => was[r - dy]?.[c - dx] ?? null)); },
    recolor: (from, to) => { cells = cells.map(row => row.map(color => (color === from ? to : color))); },
  };
}
test('whatever is drawn by chance is what a plain painter draws, in one step of undo each', () => {
  const done = { stroke: 0, fill: 0, move: 0, shift: 0, recolor: 0 };
  for (let seed = 0; seed < MANY; seed++) {
    const random = randomFrom(seedOf(`stroke ${seed}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
    const w = whole(4, random() < 0.1 ? 48 : 18), h = whole(4, random() < 0.1 ? 48 : 18), plain = painter(w, h), history = createHistory(empty(w, h)), past = [plain.cells()];
    const place = far => [random() * (w + 2 * far) - far, random() * (h + 2 * far) - far];
    for (let i = 0; i < 6; i++) {
      const before = history.now(), color = one(STARTER), mirror = random() < 0.5, what = one(['stroke', 'stroke', 'stroke', 'fill', 'move', 'shift', 'recolor']);
      let next;
      if (what === 'stroke') {
        const tip = one(T.TIPS), tool = one(['pencil', 'pencil', 'eraser']), places = Array.from({ length: whole(1, 6) }, () => place(random() < 0.3 ? 6 : 0));
        next = T.use(before, 'front', places, { tool, color, tip, mirror });
        plain.stroke(places, { color: tool === 'eraser' ? null : color, tip, mirror });
      } else if (what === 'fill') {
        const at = place(0);
        next = T.use(before, 'front', [at], { tool: 'fill', color, mirror });
        plain.fill(at, { color, mirror });
      } else if (what === 'move') {
        const box = T.boxBetween(place(2), place(2), [w, h]), by = [whole(-5, 5), whole(-5, 5)];
        if (!box) continue;
        next = S.moved(before, 'front', box, by);
        plain.move(box, by);
      } else if (what === 'shift') {
        const by = [whole(-1, 1), whole(-1, 1)];
        next = T.shifted(before, 'front', by);
        plain.shift(by);
      } else {
        const [letter, from] = one(T.colorsIn(before).length ? T.colorsIn(before) : [[null, null]]);
        if (!letter || T.colorsIn(before).some(([, other]) => other === color)) continue;
        next = T.recolored(before, letter, color);
        plain.recolor(from, color);
      }
      done[what]++;
      assert.deepEqual(colorsOf(next), plain.cells(), `drawing ${seed}, step ${i}: ${what}`);
      assert.deepEqual(cleanSource(next), next, `drawing ${seed}, step ${i}: a clean source`);
      if (next !== before) past.push(plain.cells());
      history.push(freeze(next));
    }
    for (const cells of past.slice(0, -1).reverse()) assert.deepEqual(colorsOf(history.undo()), cells, `drawing ${seed}: undone`);
    assert.equal(history.can().undo, false, `drawing ${seed}: one step each`);
  }
  assert.ok(Object.values(done).every(n => n > MANY / 5), JSON.stringify(done));
});

// ---------- the eraser ----------
test('the eraser can empty the whole area of one color, both halves at once with Mirror, and the pencil never does', () => {
  // A background with something in the middle that the same color stands in, too.
  const photo = ['GGGGGG', 'GBBBBG', 'GBGGBG', 'GBBBBG', 'B....B'], rest = ['......', '.BBBB.', '.BGGB.', '.BBBB.', 'B....B'], steps = [], work = createWork({ source: drawing(photo) }, { kept: about => steps.push(about) }), art = () => work.now().source.front.art, click = place => { work.down(place); work.up(); };
  work.mirror(); work.tool('eraser'); work.tip('area'); click([0.5, 0.5]);
  assert.deepEqual([art(), steps.length, work.colors().last], [rest, 1, []], 'one click, one step, and no color was used');
  click([0.5, 0.5]);
  assert.equal(steps.length, 1, 'where nothing is there is nothing to do');
  click([0.5, 4.5]);
  assert.equal(art()[4], '.....B');
  work.undo(); work.mirror(); click([0.5, 4.5]);
  assert.equal(art()[4], '......', 'with Mirror the other half, too');
  // It stays the eraser's while somebody changes tools; the pencil colors one square with it.
  work.undo(); work.tool('pencil');
  assert.deepEqual([work.state().tip, work.state().area], [1, false]);
  work.mirror(); work.choose('#e5484d'); work.press([1, 1]);
  assert.equal(art()[1].slice(2), 'BBB.', 'the pencil');
  work.tool('eraser');
  assert.equal(work.state().area, true);
  work.tip(2);
  assert.deepEqual([work.state().tip, work.state().area], [2, false]);
});

// ---------- what it says ----------
test('there are words for everything the build step says about a drawing, one sentence at a time', () => {
  const said = key => { assert.ok(STRINGS[`editor.${key}`], key); return key; }, eyes = marked([1, 1, 1, 1]);
  for (const result of [{ problem: 'empty' }, { problem: 'flat' }, { problem: 'empty', what: 'side' }, ...['all', 'legs', 'arms', 'hanging'].map(what => ({ problem: 'too-big', what }))]) said(problem(result));
  const body = ['BBBB', 'BKBB', 'BBBB', 'B..B'], both = drawing(body, { kind: 'legs', eyes, legs: { how: 'auto', boxes: [] }, side: { art: body, eyes } });
  const AT = { eyes: ['eyes-cut', 'eyes-open', 'eyes-bare', 'eyes-still'], arms: ['arms-far', 'arms-out', 'arms-height'], legs: ['no-legs', 'legs-cut', 'legs-short', 'legs-part'], hanging: ['hanging-in'] };
  for (const [part, codes] of Object.entries(AT)) for (const code of codes) assert.equal(said(noteAt({ notes: [code] }, both, 'front', part)), `note.${code}`);
  for (const [part, code] of [['arms', 'side-only'], ['arms', 'side-arms'], ['legs', 'side-legs']]) assert.deepEqual([noteAt({ notes: [code] }, both, 'front', part), said(noteAt({ notes: [code] }, both, 'side', part))], [null, `note.${code}`], 'said where the side is looked at');
  assert.deepEqual(['front', 'side'].map(view => noteAt({ notes: ['side-bare', 'eyes-still'] }, both, view, 'eyes')), ['note.eyes-still', 'note.eyes-bare']);
  for (const [aside, said] of [['side-far', 'note.arms-far'], ['side-height', 'note.arms-height']]) assert.deepEqual(['front', 'side'].map(view => noteAt({ notes: [aside] }, both, view, 'arms')), [null, said], 'only where it is seen');
  assert.deepEqual(['front', 'side'].map(view => noteAt({ notes: ['eyes-bare', 'eyes-still'] }, both, view, 'eyes')), ['note.eyes-bare', 'note.eyes-still']);
  assert.equal(noteAt({ notes: ['arms-out', 'arms-far'] }, both, 'front', 'arms'), 'note.arms-far', 'the most useful one');
  assert.equal(noteAt({ notes: [], problem: 'empty' }, both, 'front', 'eyes'), null);
  assert.deepEqual([{ problem: 'empty' }, { problem: 'flat', what: 'side' }].map(problem), ['no.empty', 'no.side'], 'too little on the side is said of the side');
  // What was said of its legs in front is no thing to tell somebody again.
  assert.equal(noteAt({ notes: ['no-legs'] }, drawing(body, { kind: 'legs' }), 'front', 'legs'), null);
  assert.equal(said(noteAt({ notes: [] }, drawing(body, { side: { art: body, arms: eyes } }), 'side', 'arms')), 'needs.arms');
  assert.deepEqual([{}, { eyes }].map(own => noteAt({ notes: [] }, drawing(body, { eyes, side: { art: body, eyes: { how: 'auto', boxes: [] }, ...own } }), 'side', 'eyes')), ['needs.eyes', null], 'a side somebody colored blinks with eyes of its own');
  assert.equal(said(noteAt({ notes: [] }, drawing(body, { eyes: marked([1, 1, 1, 1], [1, 3, 2, 3]) }), 'front', 'eyes')), 'blankThere');
  for (const [how, key] of [[eyes, 'has.set'], [{ how: 'auto', boxes: [[1, 1, 1, 1]] }, 'has.found'], [{ how: 'auto', boxes: [] }, 'has.notYet'], [{ how: 'none' }, 'has.none'], [{ how: 'added', at: [[1, 1]], color: '#112233' }, 'has.added']]) assert.equal(said(known(drawing(body, { eyes: how }), 'front', 'eyes').key), key);
  // Drawings that are too much for the engine really say so.
  assert.equal(problem(build(empty(8, 8))), 'no.empty');
  assert.equal(problem(build(stroke(empty(8, 8), [[0, 0], [7, 0]]))), 'no.flat');
});

// ---------- what a press takes hold of ----------
const HAT = { id: 'head', how: 'head', box: [3, 4, 8, 4], sizes: [true, false] }, FRAME = { id: 'eyes:0', how: 'painted', box: [3, 4, 5, 6], sizes: [true, true] }, TURN = { id: 'turn:0', how: 'turn', at: [6, 9], sizes: [false, false] };
test('the middle of a square beside the hat\'s line or a frame is for coloring, however small squares are', () => {
  for (const sq of [6, 8, 12, 20, 64]) for (const kind of ['mouse', 'touch']) for (const [marks, chosen] of [[[HAT], null], [[HAT], 'head'], [[FRAME], null], [[FRAME], FRAME.id], [[{ ...FRAME, how: 'added', sizes: [false, false] }], FRAME.id], [[FRAME, TURN], FRAME.id], [[FRAME, TURN], TURN.id]]) {
    for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) {
      const isIn = marks[0] !== HAT && c >= 3 && c <= 5 && r >= 4 && r <= 6, what = `${marks.map(one => one.id)}, ${chosen} taken, square ${c},${r} of ${sq} pixels, ${kind}`;
      for (const [dx, dy] of [[0, 0], [0.1, 0.1], [-0.1, 0.1], [0.1, -0.1], [-0.1, -0.1]]) assert.equal(!!gripOn(marks, chosen, [c + 0.5 + dx, r + 0.5 + dy], sq, kind), isIn, what);
    }
  }
});
test('the line, its ends, and the edges and corners of a frame can still be taken hold of, on small squares too', () => {
  for (const sq of [6, 20]) for (const kind of ['mouse', 'touch']) {
    const grip = (one, chosen, place) => gripOn([one], chosen, place, sq, kind);
    assert.deepEqual([[6, 4], [3, 4], [9, 4], [2.9, 3.9], [9.1, 4.1]].map(place => grip(HAT, null, place)?.way), [null, [-1, 0], [1, 0], [-1, 0], [1, 0]], `${sq} ${kind}`);
    assert.deepEqual([[4.5, 5.5], [2.9, 5.5], [6.1, 7.1], [4.5, 3.9]].map(place => grip(FRAME, FRAME.id, place)?.way), [null, [-1, 0], [1, 1], [0, -1]], `${sq} ${kind}`);
    assert.deepEqual(grip({ ...HAT, box: [3, 4, 3, 4] }, 'head', [3.5, 4]), { id: 'head', way: null }, 'also one of a single column can be moved');
    assert.equal(gripOn([FRAME, TURN], null, [3, 4.5], sq, kind).id, TURN.id);
  }
});
test('it says that its eyes blink only when something does', () => {
  const body = ['BBBBBB', 'BGBBGB', 'BPBBPB', 'BGBBGB', 'BBBBBB', 'BBBBBB'], on = marked([1, 1, 1, 3], [4, 1, 4, 3]), beside = marked([2, 4, 2, 5], [3, 4, 3, 5]), said = (view, more) => { const source = drawing(body, more), got = build(source); return [noteAt(got, source, view, 'eyes'), !!got.design.body.eyes.closed]; };
  assert.deepEqual(said('front', { eyes: on }), ['note.eyes-still', true]);
  assert.deepEqual(said('front', { eyes: beside }), ['note.eyes-bare', false], 'around squares of the body');
  assert.deepEqual(said('front', { eyes: marked([1, 1, 1, 3], [3, 4, 3, 5]) }), ['note.eyes-still', true], 'one of them does');
  const aside = (front, side) => ['front', 'side'].map(view => said(view, { eyes: front, side: { art: body, eyes: side } })[0]);
  assert.deepEqual([aside(on, beside), aside(beside, on), aside(beside, beside)], [['note.eyes-still', 'note.eyes-bare'], ['note.eyes-bare', 'note.eyes-still'], ['note.eyes-bare', 'note.eyes-bare']]);
});

test('the outline of a picture has every edge between something and nothing once, straight ones in one piece', () => {
  assert.equal(wayRound(['..', '..']), '');
  assert.equal(wayRound(['AB', 'BA']), 'M0 0h2M0 2h2M0 0v2M2 0v2', 'also at the edge of the paper, and whatever the colors are');
  assert.equal(wayRound(['....', '.AA.', '.A..', '....']), 'M1 1h2M2 2h1M1 3h1M1 1v2M2 2v1M3 1v1');
  assert.equal(wayRound(['AAA', 'A.A', 'AAA']), 'M0 0h3M1 1h1M1 2h1M0 3h3M0 0v3M1 1v1M2 1v1M3 0v3', 'a hole has one, too');
});
