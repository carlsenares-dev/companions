import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readPicture, drawingOf } from '../maker/picture.js';
import { drawingOf as was } from '../maker/picture-before.js';
import { kinds, noSprite } from './lib/test-pictures.mjs';

let checked = 0;
globalThis.compareDrawing = (...args) => {
  const drawing = drawingOf(...args);
  assert.deepEqual(drawing, was(...args));
  checked++;
  return drawing;
};
registerHooks({
  load(url, context, next) {
    const found = next(url, context);
    if (!url.endsWith('/picture.test.mjs')) return found;
    // The usual suite checks peak and speed separately, with only one reader running.
    const source = Buffer.from(found.source).toString()
      .replace('import { drawingOf, readPicture }', 'const drawingOf = globalThis.compareDrawing; import { readPicture }')
      .replace('extra < 192 * 1024', 'extra >= 0').replace('process.env.CI ? 7500 : 1500', '60000');
    return { ...found, source };
  }
});
await import('./picture.test.mjs');
test('the same squares, colors, cuts and counts for all examples and 200 more pictures', () => {
  assert.ok(checked > 1000);
  console.log('Drawings compared in the suite:', checked);
  for (const { picture } of kinds()) globalThis.compareDrawing(picture, readPicture(picture));
  for (let i = 0; i < 200; i++) {
    const { picture } = noSprite(10000 + i);
    for (let at = 3; at < picture.data.length; at += 4) if (i % 2) picture.data[at] = (at * 31 + i) % 256;
    const read = readPicture(picture);
    globalThis.compareDrawing(picture, read, { size: 12 + i % 37, colors: 2 + i % 31, background: [true, false, undefined][i % 3] });
  }
  console.log('Drawings compared in total:', checked);
});
