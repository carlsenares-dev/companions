// The parts of the bench for places in web pages (lines/) that need no browser and no compiler: what counts as a line that
// a person can see.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodePng } from '../../web/test/png.mjs';
import { closed, left, opened } from './lines/follow.mjs';
import { linesIn, longLines, seenAlong } from './lines/lines.mjs';
import { counts, measure } from './lines/measure.mjs';
import { encodePng } from './lines/png.mjs';

const WHITE = [255, 255, 255];
// A picture in one color, with boxes on it: [x1, y1, x2, y2, color].
function picture(width, height, boxes, back = WHITE) {
  const data = new Uint8Array(width * height * 4);
  const fill = (x1, y1, x2, y2, color) => { for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) data.set([...color, 255], (y * width + x) * 4); };
  fill(0, 0, width, height, back);
  for (const box of boxes) fill(...box);
  return { width, height, data };
}
const along = (p, x1, x2, y) => seenAlong(linesIn(p), x1, x2, y);

test('the edge of a box and a pale hairline are lines, a box in nearly the same color is none', () => {
  const p = picture(300, 200, [[50, 60, 250, 120, [40, 90, 200]], [0, 160, 300, 161, [221, 221, 221]]]);
  assert.equal(along(p, 60, 240, 60), 1);
  assert.equal(along(p, 60, 240, 120), 1);
  assert.equal(along(p, 0, 300, 160), 1);
  assert.equal(along(picture(300, 200, [[50, 60, 250, 120, [251, 251, 251]]]), 60, 240, 60), 0);
  // Two colors that are equally light.
  assert.equal(along(picture(300, 200, [[50, 60, 250, 120, [150, 110, 110]]], [105, 125, 105]), 60, 240, 60), 1);
});

test('a line is found up to two pixels above and below, and as much of a stretch as it runs along', () => {
  const p = picture(300, 200, [[100, 80, 300, 200, [0, 0, 0]]]);
  assert.deepEqual([77, 78, 80, 82, 83].map(y => along(p, 100, 300, y)), [0, 1, 1, 1, 0]);
  assert.equal(along(p, 0, 200, 80), 0.5);
});

test("a photo's noise and the tops of letters are no lines", () => {
  let seed = 1;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const noise = picture(300, 200, []), letters = [];
  for (let i = 0; i < noise.data.length; i++) if (i % 4 < 3) noise.data[i] = Math.floor(random() * 256);
  assert.deepEqual(linesIn(noise).runs, []);
  for (let x = 20; x < 280; x += 12) letters.push([x, 50, x + 8, 62, [20, 20, 20]]);
  assert.equal(along(picture(300, 200, letters), 20, 280, 50), 0);
});

test('long lines: the two sides of a thin one count once, one with too little room above it not at all', () => {
  const p = picture(400, 300, [[20, 5, 380, 6, [0, 0, 0]], [20, 100, 380, 101, [200, 200, 200]], [20, 110, 380, 111, [200, 200, 200]], [20, 200, 60, 260, [0, 0, 0]]]);
  assert.deepEqual(longLines(linesIn(p), { long: 54, room: 21 }), [{ y: 100, x1: 20, x2: 380 }]);
});

test('places are told apart by whether they are on a line, and lines by whether they have one', () => {
  const p = picture(1000, 600, [[100, 200, 500, 300, [30, 60, 90]], [600, 200, 900, 300, [30, 60, 90]]]);
  const places = [{ id: 'a', x1: 110, x2: 490, y: 200, byHand: false }, { id: 'b', x1: 110, x2: 490, y: 400, byHand: true }];
  const found = measure({ view: [0, 0, 1000, 600] }, p, places, 3);
  assert.deepEqual(found.places.map(one => one.seen), [true, false]);
  assert.deepEqual(counts(found), { free: [1, 1], hand: [0, 1], guess: [0, 0], lines: [1, 4] });
});

test('a picture is written as a PNG that reads as the same picture', () => {
  const p = picture(7, 5, [[1, 1, 4, 3, [1, 2, 3]]]), again = decodePng(encodePng(p));
  assert.deepEqual([again.width, again.height, Buffer.from(again.data).equals(Buffer.from(p.data))], [7, 5, true]);
});

test('places follow a panel when nobody chooses what it hides soon after, and all of them come back', () => {
  const place = (y, more) => ({ x1: 10, x2: 90, y, byHand: false, line: `${y} Top`, hidden: true, ...more }), hand = { byHand: true }, stays = place(300, { hidden: false });
  const before = [place(100), place(200, hand), stays];
  // Noticed after 700 ms: by hand from then on, and gone one after the other.
  const history = [{ after: 0, places: before }, { after: 700, places: [place(100, hand), place(200, hand), { ...stays, ...hand }] }, { after: 1500, places: [place(200, hand), stays] }, { after: 2600, places: [stays] }];
  assert.deepEqual(opened(history), { hides: 2, noticed: 700, safe: 700, gone: 2600 });
  // One is chosen again for a moment: only from then on nobody does. To the end: never.
  assert.equal(opened([...history.slice(0, 3), { after: 3100, places: [place(100), stays] }, history[3]].map((h, i) => ({ ...h, after: [0, 700, 1500, 3100, 4000][i] }))).safe, 4000);
  assert.deepEqual(opened(history.slice(0, 1)), { hides: 2, noticed: null, safe: null, gone: null });
  // The one it leaves free is by hand for a moment, too, and chosen again while it is still open.
  assert.deepEqual([1, 2].map(k => left(before, history[k])), [{ all: 1, chosen: 0 }, { all: 1, chosen: 1 }]);
  // Another stretch of that line will do, another line as high up won't.
  const beside = { ...stays, x1: 200, x2: 280 };
  assert.deepEqual([beside, { ...beside, line: 'other Top' }].map(p => left(before, { places: [{ ...stays, ...hand }, p] }).chosen), [1, 0]);
  // It closes: a place is back when it is what it was, also if it begins a little further on.
  const back = [{ after: 0, places: [stays] }, { after: 900, places: [place(100, hand), stays] }, { after: 1800, places: [place(100, { x1: 20 }), stays] }, { after: 2500, places: before }];
  assert.deepEqual(closed(before, back), { noticed: 1800, back: 2500 });
  assert.deepEqual(closed(before, back.slice(0, 3)), { noticed: 1800, back: null });
});

test('behind a notice that was there from the start nobody may choose a line at any moment, and all are chosen once it closed', () => {
  const place = (y, more) => ({ x1: 10, x2: 90, y, byHand: false, line: `${y} Top`, hidden: true, ...more }), shows = place(300, { hidden: false }), hand = place(100, { byHand: true });
  // Nothing at first, then the one that shows: safe at every moment. By hand it may be there.
  const quiet = [{ after: 0, places: [] }, { after: 400, places: [hand, shows] }];
  assert.equal(opened(quiet).safe, 0);
  // Chosen for a moment, however late, or to the end.
  const later = [...quiet, { after: 9000, places: [place(100), shows] }, { after: 9200, places: [hand, shows] }];
  assert.deepEqual([opened(later).safe, opened(later.slice(0, 3)).safe], [9200, null]);
  // It closed: what it hid is known from the page itself, not from what was found before.
  const row = [place(100, { x1: 6, x2: 94 }), place(200)], at = (after, ...places) => ({ after, places });
  assert.equal(closed(row, [at(0, shows), at(700, hand, shows), at(1500, place(101), shows), at(2300, place(101), place(200), shows)]).back, 2300);
  for (const wrong of [hand, place(104), place(100, { x1: 95, x2: 180 })]) assert.equal(closed(row, [at(0, shows), at(900, wrong, place(200), shows)]).back, null);
});
