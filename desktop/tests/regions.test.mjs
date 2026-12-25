// The boxes that take clicks, on their way to the app (app/regions.js): a companion's are rounded outwards, a thing's
// inwards, so that the page takes every press the app takes for a thing. What the app makes of a thing's box is tested in
// src-tauri/src/overlay/desktop.rs.   node --test desktop/tests/regions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { toRegions } from '../app/regions.js';
import { createThings } from '../../runtime/things.js';
import { createGesture } from '../../runtime/gesture.js';
import { randomFrom } from '../../preview/gallery/random.js';

const BOX = { x: 10.2, y: 20.8, width: 30.5, height: 4.4 };

test("a companion's part is the whole pixels around it, a thing's those within it", () => {
  assert.deepEqual(toRegions([{ id: 'bit', x: 0, y: 0, width: 0, height: 0, parts: [BOX, { ...BOX, x: 60 }] }]),
    [{ id: 'bit', x: 10, y: 20, width: 31, height: 6 }, { id: 'bit', x: 60, y: 20, width: 31, height: 6 }]);
  assert.deepEqual(toRegions([{ id: 'ball', exact: true, parts: [BOX] }]), [{ id: 'ball', x: 11, y: 21, width: 29, height: 4, exact: true }]);
  const whole = { x: 10, y: 20, width: 30, height: 40 };
  assert.deepEqual(toRegions([{ id: 'ball', exact: true, parts: [whole] }]), [{ id: 'ball', ...whole, exact: true }]);
});

test('so are those of a companion beside a window that covers the rest of it', () => {
  assert.deepEqual(toRegions([{ id: 'bit', x: 0, y: 0, width: 0, height: 0, parts: [{ ...BOX, exact: true }, { ...BOX, x: 60 }] }]),
    [{ id: 'bit', x: 11, y: 21, width: 29, height: 4, exact: true }, { id: 'bit', x: 60, y: 20, width: 31, height: 6 }]);
});

test('a part of a thing without a whole pixel in it takes nothing', () => {
  for (const part of [{ ...BOX, width: 0.7 }, { ...BOX, height: 1.1 }, { x: 10.5, y: 10.5, width: 1.4, height: 9 }]) {
    assert.deepEqual(toRegions([{ id: 'ball', exact: true, parts: [part, BOX] }]).length, 1, JSON.stringify(part));
  }
});

test('whatever the app takes for a thing, the page takes, at every scale and zoom', () => {
  const random = randomFrom(7), asked = [];
  let box = null;
  const things = createThings({ gesture: createGesture(), shown: () => true, release() {}, changed() {} });
  things.group(e => { throw e; }).add({ id: 'ball', front: false, box: () => box, down: pt => { asked.push(pt); return null; } });
  let points = 0;
  for (const scale of [1, 1.25, 1.5, 1.75, 2]) for (const zoom of [1, 0.8, 1.1, 4 / 3]) {
    const unit = scale * zoom;                                 // the screen's pixels in one of the page's
    for (let i = 0; i < 200; i++) {
      box = [0, 1].map(() => ({ x: random() * 1500, y: random() * 900, width: random() * 30, height: random() * 30 }));
      for (const r of toRegions(things.regions())) {
        const [left, top] = [r.x, r.y].map(v => Math.ceil(v * unit)), [right, bottom] = [r.x + r.width, r.y + r.height].map(v => Math.floor(v * unit));
        if (right <= left || bottom <= top) continue;
        for (const x of [left, right - 1]) for (const y of [top, bottom - 1]) {
          // Where the browser says that pixel is: exactly, in single precision, or in whole pixels.
          for (const as of [v => v, Math.fround, v => Math.floor(v + 1e-6)]) {
            asked.length = 0;
            things.press(1, { x: as(x / unit), y: as(y / unit) }, false);
            assert.equal(asked.length, 1, JSON.stringify({ unit, box, x, y }));
            points++;
          }
        }
      }
    }
  }
  assert.ok(points > 50000, String(points));
});
