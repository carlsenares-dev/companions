// The menu's big picture where it doesn't live (ui/menu/still.js): who stands there, and where the pointer finds them.
//   node --test tools/still.test.mjs
import { PaintedCanvas, design } from './live-runtime.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStill } from '../ui/menu/still.js';

const FIFTEEN = ['clawd', 'bit', 'chrome', 'fox', 'raccoon', 'santa', 'ares', 'bat', 'octopus', 'ghost', 'tux', 'cat', 'duck', 'snail', 'medusa'];
const line = (ids, more = {}) => ({ scene: 'line', size: 5, cast: ids.map(id => ({ id, design: design(id), settings: {} })), ...more });
// Every point of the picture, four apart: who is there, and in which box.
function found(still, { width, height }) {
  const all = new Map();
  for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) { const one = still.at(x, y); if (one) all.set(one.id, one.box); }
  return all;
}

test('the pointer finds everybody who stands there, at any width and on any screen', t => {
  t.after(() => { globalThis.devicePixelRatio = 1; });
  for (const dpr of [1, 1.25, 2]) for (const [width, height] of [[866, 284], [851, 284], [586, 202], [571, 202]]) {
    globalThis.devicePixelRatio = dpr;
    const still = createStill(new PaintedCanvas()), view = { width, height, floorHigh: 18 }, about = `${width} x ${height}, ${dpr} pixels to a point`;
    still.draw(line(FIFTEEN), view);
    const all = found(still, view), beyond = ({ x, y, width: wide, height: high }) => Math.max(-x, -y, x + wide - width, y + high - height);
    assert.deepEqual(FIFTEEN.filter(id => !all.has(id)), [], about);
    assert.deepEqual([...all].filter(([, box]) => beyond(box) > 2).map(([id, { x, y, width: wide, height: high }]) => `${id} ${x} ${y} ${wide} ${high}`), [], `${about}: all of them is in the picture`);
    for (const [id, { x, y, width: wide, height: high }] of all) assert.equal(still.at(x + wide / 2, y + high / 2).id, id, `${about}: in the middle of ${id}`);
  }
});
