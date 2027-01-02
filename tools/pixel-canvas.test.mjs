// The canvases without a browser that have pixels (lib/pixel-canvas.mjs), where what draws on one was taken before they had any: it is the same
// pen as one that is asked for later, with the same color, and keeps and gives back what it has like a browser's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PaintedCanvas } from './live-runtime.mjs';
import { pixelCanvases } from './lib/pixel-canvas.mjs';

const canvas = () => Object.assign(new PaintedCanvas(), { width: 4, height: 2 }), RED = [255, 0, 0, 255], BLACK = [0, 0, 0, 255], NONE = [0, 0, 0, 0];
const early = Array.from({ length: 4 }, () => { const one = canvas(); return { one, pen: one.getContext('2d') }; });
early[3].pen.fillStyle = '#ff0000'; early[3].pen.setTransform(1, 0, 0, 1, 2, 0);
pixelCanvases();
const at = ({ one }, x, y) => [...one.getContext('2d').getImageData(x, y, 1, 1).data];

test('a pen that was taken before gives back its color and how solid it is', () => {
  const [it] = early, { pen } = it;
  pen.save(); pen.fillStyle = '#ff0000'; pen.globalAlpha = 0.5; pen.restore();
  assert.deepEqual([pen.fillStyle, pen.globalAlpha], ['#000000', 1]);
  pen.fillRect(0, 0, 1, 1);
  assert.deepEqual(at(it, 0, 0), BLACK);
});

test('it is the same pen as the one that is asked for later', () => {
  const [, it] = early, { pen, one } = it, later = one.getContext('2d');
  later.fillStyle = '#ff0000'; pen.fillRect(0, 0, 1, 1);
  pen.fillStyle = '#000000'; later.fillRect(1, 0, 1, 1);
  later.save(); pen.fillStyle = '#ff0000'; pen.translate(2, 0); later.fillRect(0, 0, 1, 1); pen.restore(); later.fillRect(0, 1, 1, 1);
  assert.deepEqual([at(it, 0, 0), at(it, 1, 0), at(it, 2, 0), at(it, 0, 1)], [RED, BLACK, RED, BLACK]);
});

test('another size makes it a new one, and what it had before that stays until then', () => {
  const [, , it, before] = early;
  before.pen.fillRect(0, 0, 1, 1);
  assert.deepEqual([at(before, 0, 0), at(before, 2, 0)], [NONE, RED]);
  it.pen.fillStyle = '#ff0000'; it.pen.fillRect(0, 0, 4, 2);
  it.one.width = 3;
  assert.deepEqual(at(it, 0, 0), NONE);
  it.pen.fillRect(0, 0, 1, 1);
  assert.deepEqual(at(it, 0, 0), BLACK);
});
