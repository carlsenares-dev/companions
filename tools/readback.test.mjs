// Reading what is on a canvas (engine/readback.js) where only one in the computer's memory can be read, as with the WebKit of
// macOS 27 on GitHub's machines: what reads its own drawings has them there, too, and nothing in the product reads any other way.
// (Lost drawings: tools/lost.test.mjs. What browsers really do: tools/check-readback.mjs.)
//   node --test tools/readback.test.mjs
import './lib/pretend-page.mjs';                              // (first: it sets up a page without a browser)
import { pixelCanvases } from './lib/pixel-canvas.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { design as read } from './live-runtime.mjs';
import { gilded, statueOf } from '../engine/abilities/gilded.js';
import { makeCompanion } from '../engine/companion.js';
import { env } from '../engine/core.js';
import { inMemory, readBack } from '../engine/readback.js';
import { props } from '../engine/stage.js';
import { paint } from '../engine/weather/snowpaint.js';
import { sprite } from '../ui/portrait.js';
import { seenOn } from '../ui/recolor.js';

pixelCanvases({ plain: false });
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const at = ({ data, width }, x, y) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];

test('a canvas is read through a copy, and one that is kept for it has nothing of the last time', () => {
  const plain = canvas(3, 2), ctx = plain.getContext('2d'), copy = inMemory(3, 2);
  assert.throws(() => ctx.getImageData(0, 0, 1, 1), { name: 'InvalidStateError' });
  ctx.fillStyle = '#c86432';
  ctx.fillRect(1, 0, 1, 2);
  for (const into of [undefined, copy]) {
    const seen = readBack(plain, into);
    assert.deepEqual([seen.width, seen.height, at(seen, 1, 1), at(seen, 0, 0)], [3, 2, [200, 100, 50, 255], [0, 0, 0, 0]]);
  }
  ctx.clearRect(0, 0, 3, 2);
  assert.ok(readBack(plain, copy).data.every(v => !v));
});

test('the menu has its pictures, and knows what is on them', () => {
  const design = read('bit'), { look } = makeCompanion(design, 1), its = sprite(design, look);
  assert.ok(!its.missed && its.w > 10 && its.h > 10, `${its.w} x ${its.h}`);
  assert.ok(readBack(its.canvas).data.some(Boolean));
  assert.ok(seenOn(design).every(({ squares }) => squares.some(all => all.length)));
});

test('a pest turned to gold is a statue in gold', () => {
  const s = 4, mite = { x: 60, y: 60, s, draw() { env.ctx.fillStyle = '#4060a0'; env.ctx.fillRect(this.x - 2 * s, this.y - 4 * s, 4 * s, 4 * s); } };
  const before = env.ctx, screen = inMemory(120, 120);
  try {
    const statue = statueOf(null, mite);
    statue.gold = 1;
    env.ctx = screen;
    statue.drawFront(0);
    props.delete(statue);
  } finally { env.ctx = before; }
  const [r, g, b] = at(screen.getImageData(0, 0, 120, 120), 60, 52);
  assert.equal('#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join(''), gilded('#4060a0').toLowerCase());
});

test('snow in a color that is written another way is in that color', () => {
  const drawn = colors => {
    const ctx = inMemory(8, 8), n = 8, full = new Array(n).fill(4);
    paint(ctx, { fine: full, light: full, lips: [0, 0], m: 1, up: 6, q: 1, across: 1 }, new Array(n).fill(true), n, [0, 0], { corner: 0, over: 0, rim: 1 }, colors);
    return [...ctx.getImageData(0, 0, 8, 8).data];
  };
  const hex = drawn({ edge: '#ffffff', top: '#c86432', body: '#326496', front: '#0a141e' });
  assert.ok(hex.some(Boolean));
  assert.deepEqual(drawn({ edge: 'rgb(255 255 255)', top: 'rgb(200, 100, 50)', body: 'rgb(50, 100, 150)', front: 'rgb(10, 20, 30)' }), hex);
});

// A new place that reads a canvas goes through engine/readback.js, or its canvas is in memory because it's made to be read.
test('no other place of the product reads a canvas, or makes a file or a bitmap of one', () => {
  const READS = {
    'engine/readback.js': ['getImageData'],
    'engine/weather/snowpaint.js': ['getImageData'],          // (one pixel that is painted to be read)
    'maker/film.js': ['getImageData', 'getImageData'],        // (every canvas of its worker is in memory: maker/film-page.js)
    'maker/picture-file.js': ['createImageBitmap', 'getImageData'],   // (the bitmap is made of a file)
  };
  const root = new URL('../', import.meta.url), found = {};
  for (const folder of ['engine', 'runtime', 'ui', 'maker', 'web', 'desktop/app', 'i18n']) for (const entry of readdirSync(new URL(folder, root), { recursive: true })) {
    const name = `${folder}/${entry}`.replaceAll('\\', '/');
    if (!/\.(js|html)$/.test(name) || /(^|\/)(node_modules|dist|test)\//.test(name)) continue;
    const code = readFileSync(new URL(name, root), 'utf8').replace(/^\s*\/\/.*$/gm, ''), calls = [...code.matchAll(/\b(getImageData|toDataURL|toBlob|convertToBlob|createImageBitmap|captureStream|transferToImageBitmap)\b\s*\(/g)].map(([, call]) => call);
    if (calls.length) found[name] = calls;
  }
  assert.deepEqual(found, READS);
});

test('the checks that run in the browser engines read a canvas through their one reader', () => {
  const folder = new URL('webkit/', import.meta.url), direct = readdirSync(folder).filter(name => name.endsWith('.js') && /\.(getImageData|toDataURL|toBlob)\(/.test(readFileSync(new URL(name, folder), 'utf8')));
  // (readback-ways.js tries every way there is, and scene-cost.js waits for its own canvas with one.)
  assert.deepEqual(direct.sort(), ['readback-ways.js', 'scene-cost.js']);
});
