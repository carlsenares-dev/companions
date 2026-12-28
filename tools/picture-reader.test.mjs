// Drawings of a picture that are worked out beside the page (maker/picture-reader.js, picture-part.js): one at a time, the newest
// wish wins, and a page without workers does it itself.   node --test tools/picture-reader.test.mjs
import './lib/pretend-page.mjs';                               // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrawer, partOf } from '../maker/picture-part.js';
import { createReader } from '../maker/picture-reader.js';
import { drawingOf, readPicture } from '../maker/picture.js';
import { drawn, pictureOf } from './lib/test-pictures.mjs';

const picture = drawn(200, 120, (x, y) => (Math.hypot(x - 100, y - 60) < 50 ? [230, 90 + x / 4, 60] : [40 + x / 2, 60 + y, 120]));
const rest = ms => new Promise(done => setTimeout(done, ms));

test('what a drawer gives is what both steps give, for each part and each number', () => {
  const draw = createDrawer(picture), part = [40, 10, 120, 100], cut = partOf(picture, part);
  assert.deepEqual([cut.width, cut.height, [...cut.data.slice(0, 4)]], [120, 100, [...picture.data.slice((10 * 200 + 40) * 4, (10 * 200 + 40) * 4 + 4)]]);
  for (const from of [null, part]) for (const how of [{}, { size: 40 }, { size: 24, colors: 16 }, { size: 12, colors: 4, background: true }]) {
    const its = from ? cut : picture, { art, colors, kept } = drawingOf(its, readPicture(its), how);
    assert.deepEqual(draw({ part: from, ...how }), { art, colors, kept });
  }
});

test('pixel art keeps its squares and colors, whatever the numbers say', () => {
  const colors = ['#e5484d', '#3db4f5', '#96d35f', '#fdf6e3', '#1d2433'], rows = Array.from({ length: 20 }, (_, r) => Array.from({ length: 20 }, (_, c) => colors[(r * 7 + c * c) % 5]));
  for (const pitch of [1, 9]) {
    const got = createDrawer(pictureOf(rows, { pitch }))({ size: 12, colors: 2 });
    assert.deepEqual([got.art.length, got.kept.colors, got.kept.as !== 'small'], [20, 5, true]);
  }
});

test('nothing to draw is a problem with a name', () => {
  assert.deepEqual(createDrawer(drawn(50, 50, () => [9, 9, 9]))({}), { problem: 'one-color' });
  assert.deepEqual(createDrawer({ width: 4, height: 4, data: new Uint8ClampedArray(3) })({}), { problem: 'broken' });
});

// A worker that answers when it's told to.
function helper() {
  const heard = [], workers = [];
  const start = () => { const one = { postMessage: message => heard.push(message), terminate() { one.isOver = true; } }; workers.push(one); return one; };
  return { heard, workers, start, wishes: () => heard.filter(({ wish }) => wish).map(({ wish }) => wish.size), answer: got => workers.at(-1).onmessage({ data: got }) };
}

test('one at a time: of what is asked meanwhile only the newest is done', () => {
  const helps = helper(), got = [], reader = createReader(picture, (drawing, isNewest) => got.push([drawing, isNewest]), helps);
  for (const size of [20, 21, 22, 23]) reader.ask({ size });
  assert.deepEqual([helps.workers.length, helps.heard[0].picture === picture, helps.wishes()], [1, true, [20]]);
  helps.answer('a');
  assert.deepEqual([got, helps.wishes()], [[['a', false]], [20, 23]]);
  helps.answer('b');
  assert.deepEqual([got.at(-1), helps.wishes()], [['b', true], [20, 23]]);
  reader.ask({ size: 30 });
  assert.deepEqual([helps.workers.length, helps.wishes()], [1, [20, 23, 30]], 'the picture is sent once');
  reader.close();
  helps.answer('c');
  assert.deepEqual([got.length, helps.workers[0].isOver], [2, true]);
});

test('one that takes too long is called off, and the next wish is done by a new worker', async () => {
  const helps = helper(), got = [], reader = createReader(picture, drawing => got.push(drawing), { ...helps, wait: 20 });
  reader.ask({ size: 20 });
  await rest(60);
  assert.deepEqual([got, helps.workers[0].isOver], [[{ problem: 'slow' }], true]);
  reader.ask({ size: 21 });
  helps.answer('a');
  assert.deepEqual([got.at(-1), helps.workers.length], ['a', 2]);
  reader.close();
});

test('without a worker, or with one that can’t be loaded, the page does it itself', async t => {
  t.mock.method(console, 'warn', () => {});
  const wanted = createDrawer(picture)({ size: 30 }), asked = how => new Promise(done => { createReader(picture, drawing => done(drawing), how).ask({ size: 30 }); });
  assert.deepEqual(await asked({ start() { throw new Error('No workers here'); } }), wanted);
  const helps = helper(), waits = asked(helps);
  helps.workers[0].onerror({ message: 'It couldn’t be loaded' });
  assert.deepEqual(await waits, wanted);
});

test('a large picture never gets worked out in the page when its worker fails', async t => {
  t.mock.method(console, 'warn', () => {});
  for (const failure of ['start', 'picture', 'wish', 'error', 'messageerror']) {
    const helps = helper(), got = [];
    let tried = false;
    const reader = createReader({ width: 2048, height: 2048 }, answer => got.push(answer), {
      draws() { tried = true; return () => ({}); },
      start() {
        if (failure === 'start') throw new Error();
        const worker = helps.start();
        worker.postMessage = message => { if (failure in message) throw new Error(); };
        return worker;
      },
    });
    reader.ask({ size: 20 });
    const worker = helps.workers[0];
    if (failure.endsWith('error')) {
      worker['on' + failure]({});
      worker.onmessage({ data: {} });
    }
    await Promise.resolve();
    assert.deepEqual([tried, got], [false, [{ problem: 'broken' }]], failure);
    if (worker) assert.ok(worker.isOver);
    reader.close();
  }
});
