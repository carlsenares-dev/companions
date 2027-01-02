// How the editor gets the small pictures of its animations (maker/editor/films.js), with a made-up worker: one film at a time, what
// can be seen first, nothing about an older drawing, and what happens when the worker says nothing, can't draw or isn't there.
//   node --test tools/editor-films.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The page: canvases that remember what was put on them last, who watches them, and every worker that was started.
const workers = [], watchers = new Set();
class FakeWorker {
  constructor(url, options) { Object.assign(this, { url, options, said: [], ended: false }); workers.push(this); }
  postMessage(message) { this.said.push(message); }
  terminate() { this.ended = true; }
  tell(data) { this.onmessage?.({ data }); }
}
Object.assign(globalThis, { Worker: FakeWorker, devicePixelRatio: 1, document: Object.assign(new EventTarget(), { hidden: false, defaultView: new EventTarget(),
  createElement: () => ({ getContext: () => ({ fillRect() {}, clearRect() {}, drawImage() {}, getImageData: () => ({ data: [0, 0, 0, 255] }) }) }) }), ImageData: class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } },
  IntersectionObserver: class { constructor(tell) { Object.assign(this, { tell, all: new Set() }); watchers.add(this); } observe(one) { this.all.add(one); } disconnect() { this.all.clear(); }
    see(...canvases) { this.tell([...this.all].map(target => ({ target, isIntersecting: canvases.includes(target) }))); } } });
const { createFilms } = await import('../maker/editor/films.js');
const { look } = await import('../engine/lost.js');
const canvas = () => ({ width: 300, height: 150, shows: null, classList: { all: new Set(), add(one) { this.all.add(one); }, remove(one) { this.all.delete(one); }, contains(one) { return this.all.has(one); } }, getContext() { return { putImageData: image => { this.shows = image.data[0]; } }; } });
const pixels = n => new Uint8ClampedArray(128 * 64 * 4).fill(n).buffer;
const DESIGN = { name: 'Bo', body: { art: ['##'] }, moves: { walk: 'walk', idle: [] } }, OTHER = { ...DESIGN, body: { art: ['###'] } };

function begin(t, keys = ['a', 'b', 'c'], { design = DESIGN, ready = true } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  workers.length = 0;
  const filmed = [], told = { unable: 0 }, films = createFilms({ filmed: (key, image) => filmed.push([key, image && new Uint8Array(image)[0]]), unable: () => { told.unable++; } }), sight = [...watchers].at(-1);
  const tiles = keys.map(key => ({ key, move: { as: 'idle', id: key }, canvas: canvas() }));
  t.after(() => films.destroy());
  films.drawing(design); films.tiles(tiles);
  if (ready) workers[0].tell({ ready: true });
  const worker = () => workers.at(-1), last = () => worker().said.at(-1), asks = () => worker().said.filter(one => 'film' in one).map(one => (one.live ? 'live ' : '') + one.move.id);
  const answer = (n, more = {}, { film, drawing } = last()) => worker().tell({ film, drawing, done: true, image: n === null ? null : pixels(n), scale: 5, ...more });
  return { films, tiles, sight, filmed, told, worker, last, asks, answer, tick: ms => t.mock.timers.tick(ms) };
}

test('the worker is a file of its own, beside the films', t => {
  const { worker } = begin(t);
  assert.ok(existsSync(fileURLToPath(worker().url))); assert.deepEqual(worker().options, { type: 'module' });
});

test('one film at a time, those that can be seen first', t => {
  const { tiles, sight, asks, answer, last, filmed } = begin(t, ['a', 'b', 'c', 'd']);
  assert.deepEqual(asks(), ['a'], 'the first one, before anybody knows what can be seen');
  sight.see(tiles[2].canvas, tiles[3].canvas);
  assert.deepEqual(asks(), ['a'], 'and nothing more until it is done');
  answer(1); answer(2); answer(3); answer(4);
  assert.deepEqual(asks(), ['a', 'c', 'd', 'b']);
  assert.deepEqual(tiles.map(one => one.canvas.shows), [1, 4, 2, 3]);
  assert.deepEqual([tiles[0].canvas.width, tiles[0].canvas.height, last().width, last().within], [128, 64, 128, 88]);
  assert.deepEqual(filmed, [['a', 1], ['c', 2], ['d', 3], ['b', 4]]);
});

test('pictures the browser has lost are put on their tiles again, without a new film', t => {
  const { films, tiles, asks, answer } = begin(t);
  answer(1); answer(2);
  const lose = () => { for (const one of tiles) one.canvas.shows = null; look(true); };
  lose();
  assert.deepEqual([tiles.map(one => one.canvas.shows), asks()], [[1, 2, null], ['a', 'b', 'c']]);
  films.destroy(); lose();
  assert.deepEqual(tiles.map(one => one.canvas.shows), [null, null, null], 'and nothing after the editor is gone');
});

test('tiles with the same picture get it once', t => {
  const { asks, answer, tiles } = begin(t, ['stand', 'a', 'stand']);
  answer(1); answer(2);
  assert.deepEqual(asks(), ['stand', 'a']); assert.deepEqual(tiles.map(one => one.canvas.shows), [1, 2, 1]);
});

test('another drawing: what is being made stops, its answer is dropped, and the old picture stays until the new one', t => {
  const { films, tiles, sight, worker, asks, answer, last, tick, filmed } = begin(t, ['a', 'b']);
  sight.see(...tiles.map(one => one.canvas));
  answer(1);
  const old = last();
  films.drawing(OTHER);
  assert.deepEqual(last(), { stop: old.film });
  tick(300); films.drawing({ ...OTHER, body: { art: ['####'] } }); tick(300);
  answer(9, {}, old);
  assert.deepEqual([tiles[0].canvas.shows, tiles[1].canvas.shows, filmed.length], [1, null, 1], 'nothing of the older one is shown');
  assert.deepEqual(asks(), ['a', 'b'], 'and nothing is made while it goes on changing');
  tick(100);
  assert.deepEqual(asks(), ['a', 'b', 'a']);
  assert.notEqual(last().drawing, old.drawing); assert.deepEqual(JSON.parse(last().design).body.art, ['####']);
  answer(5);
  assert.equal(tiles[0].canvas.shows, 5); assert.equal(workers.length, 1); assert.equal(worker().ended, false);
});

test('another drawing: an old picture nobody sees is made anew only when somebody does, and one that was never made anyway', t => {
  const { films, tiles, sight, asks, answer, last, tick } = begin(t, ['a', 'b', 'c', 'd']), [a, b, c, d] = tiles.map(one => one.canvas);
  sight.see(a, b);
  answer(1); answer(2); answer(3);
  const film = last();
  films.drawing(OTHER); answer(null, {}, film); tick(400);
  answer(11); answer(12); answer(14); tick(5000);
  assert.deepEqual(asks(), ['a', 'b', 'c', 'd', 'a', 'b', 'd']); assert.deepEqual([a.shows, b.shows, c.shows, d.shows], [11, 12, 3, 14]);
  sight.see(c, d);
  assert.equal(asks().at(-1), 'c'); answer(13);
  assert.deepEqual([c.shows, asks().length], [13, 8]);
});

test('another name, other picks or animations of its own are no other drawing', t => {
  const { films, asks, answer } = begin(t, ['a']);
  answer(1);
  films.drawing({ ...DESIGN, name: 'Ada', moves: { walk: 'roll', idle: ['popup'] } });
  films.drawing({ ...DESIGN, plays: [{ id: 'my-000000000001' }] });
  assert.deepEqual(asks(), ['a']);
});

test('while somebody draws nothing is made', t => {
  const { films, asks, last, answer, tick } = begin(t, ['a']), film = last();
  films.wait(true);
  assert.deepEqual(last(), { stop: film.film });
  answer(null, {}, film); tick(5000);
  assert.deepEqual(asks(), ['a']);
  films.wait(false); tick(399); assert.deepEqual(asks(), ['a']);
  tick(1); assert.deepEqual(asks(), ['a', 'a'], 'it wasn’t finished, so it’s made again');
});

test('a worker that says nothing is ended after 3 seconds, its tile keeps its name, and another goes on', t => {
  const { asks, answer, worker, tick, filmed, last, tiles } = begin(t, ['a', 'b', 'c']);
  answer(1);
  tick(2900); worker().tell({ film: last().film, drawing: last().drawing, alive: true }); tick(2900);
  assert.equal(workers.length, 1, 'a sign of life is enough');
  tick(200);
  assert.deepEqual([workers.length, workers[0].ended, filmed.at(-1)], [2, true, ['b', null]]);
  worker().tell({ ready: true });
  assert.deepEqual(asks(), ['c']); answer(3);
  assert.deepEqual(tiles.map(one => one.canvas.shows), [1, null, 3]);
});

test('three workers at most for one drawing, and the next drawing begins anew', t => {
  const { films, tick, worker } = begin(t, ['a', 'b', 'c', 'd', 'e']);
  for (let i = 0; i < 6; i++) { tick(3000); if (!worker().ended) worker().tell({ ready: true }); }
  assert.deepEqual([workers.length, workers.every(one => one.ended)], [3, true]);
  films.drawing(OTHER); tick(400);
  assert.deepEqual([workers.length, worker().ended], [4, false]);
});

test('a row that is closed again and again takes none of the three', t => {
  const { films, tiles, tick, worker, last, asks } = begin(t, ['a']);
  for (let i = 0; i < 4; i++) { films.tiles([]); worker().tell({ film: last().stop, done: true, image: null }); tick(3000); assert.equal(worker().ended, true); films.tiles(tiles); worker().tell({ ready: true }); }
  assert.deepEqual([workers.length, worker().ended, asks()], [5, false, ['a']]);
});

test('a tile whose new picture never comes has its name, not the picture of the drawing before', t => {
  const { films, tiles, sight, answer, worker, tick } = begin(t, ['a', 'b']), shown = () => tiles.map(one => one.canvas.classList.contains('ed-drawn'));
  answer(1); answer(2);
  assert.deepEqual(shown(), [true, true]);
  films.drawing(OTHER); sight.see(...tiles.map(one => one.canvas)); tick(400); tick(3000);
  assert.deepEqual(shown(), [false, true], 'the other one may still get its own');
  worker().tell({ ready: true }); tick(3000);
  assert.deepEqual(shown(), [false, false]);
});

test('a row that opens while somebody draws keeps the worker', t => {
  const { films, tiles, tick, worker, last } = begin(t, ['a']);
  films.tiles([]); worker().tell({ film: last().stop, done: true, image: null });
  films.wait(true); films.tiles(tiles); tick(3000);
  assert.deepEqual([workers.length, worker().ended], [1, false]);
});

test('nothing old is shown when a row opens again after the last worker is gone', t => {
  const { films, tiles, sight, answer, worker, tick } = begin(t, ['a', 'b', 'c', 'd']), see = () => sight.see(...tiles.map(one => one.canvas));
  for (const n of [1, 2, 3, 4]) answer(n);
  films.drawing(OTHER); see(); tick(400);
  for (let i = 0; i < 3; i++) { if (i === 2) films.tiles(tiles.slice(0, 3)); see(); if (i) worker().tell({ ready: true }); tick(3000); }
  assert.deepEqual([workers.length, worker().ended], [3, true]);
  films.tiles(tiles); see();
  assert.deepEqual(tiles.map(one => one.canvas.classList.contains('ed-drawn')), [false, false, false, false]);
});

test('one that never starts is given up too', t => {
  begin(t, ['a'], { ready: false });
  t.mock.timers.tick(9999); assert.equal(workers[0].ended, false);
  t.mock.timers.tick(1); assert.deepEqual([workers.length, workers[0].ended], [2, true]);
});

test('a browser that can’t draw in one, or where it can’t load, has names only and never tries again', t => {
  for (const fails of [worker => worker.tell({ ready: false }), worker => worker.onerror({ preventDefault() {} })]) {
    const { films, told, tiles, tick } = begin(t, ['a'], { ready: false });
    fails(workers[0]);
    assert.deepEqual([told.unable, workers[0].ended], [1, true]);
    films.drawing(OTHER); films.tiles([]); films.tiles(tiles); films.point('a'); tick(20000);
    assert.equal(workers.length, 1);
    films.destroy(); t.mock.timers.reset();
  }
});

test('without tiles it stops at once and ends a little later, unless there are some again', t => {
  const { films, tiles, last, answer, tick } = begin(t, ['a', 'b']), film = last();
  films.tiles([]);
  assert.deepEqual(last(), { stop: film.film });
  answer(null, {}, film); tick(2900); films.tiles(tiles); tick(2900);
  assert.equal(workers[0].ended, false);
  answer(1); answer(2);
  films.tiles([]); tick(3000);
  assert.equal(workers[0].ended, true);
  tiles[0].canvas.shows = null; films.tiles(tiles);
  assert.deepEqual([tiles[0].canvas.shows, workers.length], [1, 1], 'the pictures are still there, so no worker is needed');
});

test('the one that is pointed at plays as large as its picture, again and again, and stands still afterwards', t => {
  const { films, tiles, sight, asks, answer, last, worker, tick } = begin(t, ['a', 'b', 'c']);
  sight.see(tiles[0].canvas, tiles[1].canvas);
  films.point('a');
  answer(1); assert.deepEqual(asks(), ['a', 'b'], 'pictures somebody can see come first');
  answer(2); assert.deepEqual(asks(), ['a', 'b', 'live a'], 'and it comes before the others');
  assert.equal(last().scale, 5);
  const live = last();
  worker().tell({ film: live.film, drawing: live.drawing, frame: pixels(77) });
  assert.equal(tiles[0].canvas.shows, 77);
  answer(null, {}, live);
  assert.deepEqual(asks().at(-1), 'c', 'between two times there is room for another picture'); answer(3);
  tick(700); assert.equal(asks().at(-1), 'live a');
  const again = last();
  films.point(null);
  assert.deepEqual([last(), tiles[0].canvas.shows], [{ stop: again.film }, 1]);
  worker().tell({ film: again.film, drawing: again.drawing, frame: pixels(78) });
  assert.equal(tiles[0].canvas.shows, 1, 'what still comes isn’t shown');
  answer(null, {}, again); tick(5000);
  assert.equal(asks().length, 5);
});

test('on a page that is hidden the one that is pointed at stops at once, and goes on when it shows again', t => {
  const { films, tiles, sight, asks, answer, last, tick } = begin(t, ['a']), hide = on => { document.hidden = on; document.dispatchEvent(new Event('visibilitychange')); };
  t.after(() => { document.hidden = false; });
  sight.see(tiles[0].canvas); films.point('a'); answer(1);
  const live = last();
  hide(true);
  assert.deepEqual([asks(), last()], [['a', 'live a'], { stop: live.film }]);
  answer(null, {}, live); tick(5000);
  assert.equal(asks().length, 2, 'and nothing begins there');
  hide(false); tick(1000);
  assert.deepEqual(asks(), ['a', 'live a', 'live a']);
});

test('after destroy() nothing is left', t => {
  const { films, worker, tick } = begin(t, ['a', 'b']);
  films.destroy(); tick(20000);
  assert.deepEqual([worker().ended, worker().onmessage, workers.length, [...watchers].at(-1).all.size], [true, null, 1, 0]);
});
