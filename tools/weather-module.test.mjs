// The weather as a whole (engine/weather/index.js with heaps.js, flakes.js and clumps.js): what is drawn and how often, what the next frame
// needs, when there are flakes, and what companions hear of it. On a made-up desktop, with a made-up host and a canvas that writes
// down what is drawn.   node --test tools/weather-module.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { bumps, largestStep } from './lib/calm-line.mjs';

// A canvas that keeps what is drawn on it: [what, ...its numbers, alpha, color or canvas], in the units of whoever draws. Nobody may touch
// the scale it comes with. `redrawn` counts how often it was wiped to be drawn anew. What is put into one pixel by pixel (the snow that lies) is in its `pixels`, four numbers each; and a line along which something is
// cut out is in `cuts`: how far that reaches, { l, t, r }.
class Context {
  constructor(canvas) { this.canvas = canvas; this.now = { globalAlpha: 1, fillStyle: '#000000', imageSmoothingEnabled: true, clipped: false, moved: 0 }; this.saved = []; this.log = []; this.cuts = []; this.line = []; this.keeps = true; }
  save() { this.saved.push({ ...this.now }); }
  restore() { assert.ok(this.saved.length, 'restore() without a save()'); this.now = this.saved.pop(); }
  beginPath() { this.line = []; }
  moveTo(...at) { this.line.push(at); }
  lineTo(...at) { this.line.push(at); }
  closePath() {}
  clip() { this.now.clipped = true; const [xs, ys] = [0, 1].map(k => this.line.map(at => at[k])); if (xs.length) this.cuts.push({ l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs) }); }
  translate() { this.now.moved++; }
  scale() { this.now.moved++; }
  setTransform() { assert.fail('the scale is the runtime\'s'); }
  resetTransform() { assert.fail('the scale is the runtime\'s'); }
  clearRect() { this.canvas.redrawn++; this.log = []; }
  createImageData(width, height) { return { width, height, data: new Uint8ClampedArray(4 * width * height) }; }
  // (In pieces, from the left: the first one of a picture that was there already is another drawing of it.)
  putImageData({ width, data }, x, y, l, t, w, h) {
    const { canvas } = this, wide = canvas.width;
    if (!x && canvas.pixels) canvas.redrawn++;
    canvas.pixels ??= new Uint8ClampedArray(4 * wide * canvas.height);
    for (let row = t; row < t + h; row++) canvas.pixels.set(data.subarray(4 * (row * width + l), 4 * (row * width + l + w)), 4 * ((y + row) * wide + x + l));
  }
  fillRect(...box) { this.draw('rect', box, this.fillStyle); }
  drawImage(image, ...box) { this.draw('image', box, image); }
  draw(what, box, of) {
    if (!this.keeps) return;
    for (const v of box) assert.ok(Number.isInteger(v), `${what} at ${box}: not on whole pixels`);
    this.log.push([what, ...box, this.globalAlpha, of]);
  }
}
for (const key of ['globalAlpha', 'fillStyle', 'imageSmoothingEnabled']) Object.defineProperty(Context.prototype, key, { get() { return this.now[key]; }, set(v) { this.now[key] = v; } });
class Canvas {
  constructor() { this.w = this.h = 0; this.redrawn = 0; this.pixels = null; this.ctx = new Context(this); }
  get width() { return this.w; }
  set width(v) { this.w = v; this.redrawn++; this.pixels = null; this.ctx.log = []; }
  get height() { return this.h; }
  set height(v) { this.h = v; this.pixels = null; this.ctx.log = []; }
  getContext() { return this.ctx; }
}
// (What engine/lost.js reads back: whether anything is painted there.)
Context.prototype.getImageData = function () { return { data: [0, 0, 0, this.log.length || this.canvas.pixels ? 255 : 0] }; };
const canvases = [];
globalThis.document = { createElement: () => { const canvas = new Canvas(); canvases.push(canvas); return canvas; } };
globalThis.window ??= { devicePixelRatio: 1 };
let calmPage = false;
globalThis.matchMedia = () => ({ get matches() { return calmPage; } });

const { env } = await import('../engine/core.js');
const { look } = await import('../engine/lost.js');
const { useClock } = await import('../engine/clock.js');
const { hooks } = await import('../engine/hooks.js');
const { holdIdle } = await import('../engine/companion.js');
const world = await import('../engine/world.js');
const { SNOW_WEATHER } = await import('../engine/weather/snow.js');
const { showerAt: shower, strengthAt } = await import('../engine/weather/showers.js');
const { createField } = await import('../engine/weather/field.js');
const { createFlakes, startFlakes, stepFlakes, drawNear } = await import('../engine/weather/flakes.js');
const { createWeather, showerAt } = await import('../engine/weather/index.js');

const SECOND = 1000, MINUTE = 60 * SECOND, NOON = Date.UTC(2026, 11, 22, 12), ASKED = 'only when asked for';      // (no word for how often: no shower of its own)
const { colors, heights, mounds } = SNOW_WEATHER, S = 4, OVER = Math.ceil(mounds.over * S), W = 1600, H = 900, FLOOR = H - 60;
const random = Math.random;
const pages = [];
afterEach(() => { for (const page of pages.splice(0)) page.weather.destroy(); holdIdle(false); calmPage = false; canvases.length = 0; useClock(null); Math.random = random; });

// windows: { name: [left, top, right, bottom] }, from the back to the front.
function desk(windows, ceiling = 0) {
  const list = Object.entries(windows).map(([id, [l, t, r, b]], i) => ({ id, z: i + 1, l, t, r, b }));
  return { viewport: { width: W, height: H }, ceiling, floor: { x1: 0, x2: W, y: FLOOR, z: 99 }, occluders: list,
    surfaces: list.map(({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l + 4, x2: r - 4, y: t })) };
}
const A = [100, 300, 700, 700], B = [800, 400, 1500, 750], APART = { a: A, b: B };

// A page with these windows and the weather on it, `scale` pixels of the canvas to one of the page.
function open(windows = APART, { scale = 1, wall = NOON, idle = 0, saving = false, cast = [], busy = 1, ceiling } = {}) {
  let snap = desk(windows, ceiling), at = 1000, drawing = 0;
  Math.random = randomFrom(seedOf('snow'));
  useClock({ now: () => at + drawing, frame() {}, later() {} });
  world.initWorld({ snapshot: () => snap });
  const canvas = new Canvas(), ctx = canvas.ctx, errors = [];
  Object.assign(env, { ctx, S, W, H }); Object.assign(ctx.now, { scale, imageSmoothingEnabled: false });
  const page = { cast, idle, saving, busy, wall, errors, ctx, layers: {}, cuts: {},
    see(next) { windows = next; snap = desk(next, ceiling); },
    // One frame, `ms` after the last; the computer's clock may go another way.
    frame(ms = 33, wallMs = ms) {
      at += ms; page.wall += wallMs; drawing = 0;
      world.refreshWorld();
      weather.step(at);
      drawing = page.busy;                                 // (so long do step and drawing take)
      page.draw();
    },
    draw() { for (const layer of ['drawBehind', 'drawFeet', 'drawFront']) { ctx.log = []; ctx.cuts = []; const before = { ...ctx.now }; weather[layer](at); page.layers[layer] = ctx.log; page.cuts[layer] = ctx.cuts; assert.deepEqual([ctx.now, ctx.saved.length], [before, 0], `${layer} leaves the canvas as it found it`); } },
    play(ms, each = 33) { for (let t = 0; t < ms; t += each) page.frame(each); },
    // So much time of the weather goes by in few frames.
    pass(ms, step = 1900) { for (let left = ms; left > 0; left -= step) page.frame(33, Math.min(step, left)); },
    // (With snow at the bottom, too: its switch is off for whoever hasn't touched it.)
    snow: (more = {}) => weather.set({ kind: 'snow', often: ASKED, started: page.wall, bottom: true, ...more }),
    off: () => weather.set({ kind: 'off', often: ASKED, started: 0 }),
    // What was drawn in the last frame: each heap's top edge -> its picture; the boxes of what is in the air, the flakes behind the companions and what falls off a window in front.
    heaps: () => page.layers.drawBehind.filter(([what]) => what === 'image'),
    air: () => [...page.layers.drawBehind.filter(([what, , , , , , color], i, all) => what === 'rect' && color !== colors.glint && all[i - 1]?.[6] !== colors.glint), ...page.layers.drawFront],
    // How many units are drawn of each column of the page, on the edge at height y. (A pixel of a heap's own canvas is one of the page; the last OVER rows of it hang over the edge.)
    tall(y) {
      const columns = new Array(Math.ceil(W / S)).fill(0);
      for (const [, , , , , dx, dy, , dh, , strip] of page.heaps()) {
        if (dy + dh !== y + OVER) continue;
        drawnIn(strip).forEach((tall, x) => { const k = Math.floor((dx + x) / S); columns[k] = Math.max(columns[k], tall / S); });
      }
      return columns;
    },
  };
  const weather = page.weather = createWeather({ cast: () => page.cast, idle: () => page.idle, saving: () => page.saving, wallNow: () => page.wall, report: e => errors.push(e) });
  pages.push(page);
  return page;
}
const sum = list => list.reduce((a, b) => a + b, 0);
// How many pixels over the edge there are in each column of a heap's picture: one at its edge counts as much as it is clear.
function drawnIn({ width, height, pixels }) {
  const tall = new Array(width).fill(0);
  if (pixels) for (let row = 0; row < height - OVER; row++) for (let x = 0; x < width; x++) tall[x] += pixels[4 * (row * width + x) + 3] / 255;
  return tall;
}
const redrawn = () => sum(canvases.map(canvas => canvas.redrawn));
const FLAKE = new Set([colors.under]);                     // (only flakes have this color)
const bright = page => Math.max(0, ...page.air().filter(one => one[6] === colors.top).map(one => one[5]));
const plain = one => one[6] === colors.far && one[5] > 0.95;                                              // (the smallest near ones, without a shadow; the far ones are fainter)
const flakes = page => page.air().filter(one => FLAKE.has(one[6]) || plain(one)).length;        // (the boxes they are made of; how many there are: counts())
const many = page => page.weather.counts().flakes;
// A companion as far as the weather looks at it: s units wide, standing at (x, y).
const someone = (id, x = 300, y = A[1]) => ({ design: { id }, x, y, bbox: { l: x - 24, r: x + 24, t: y - 40, b: y }, babies: [] });

test('it gives showerAt, for whoever wants to know when it snows', () => assert.equal(showerAt, shower));

// ---------- the lying snow ----------
test('a shower lays snow on window tops and at the bottom, in soft hills, and nowhere else', () => {
  for (const windows of [APART, {}]) {
    const page = open(windows);
    page.snow(); page.frame();
    assert.deepEqual(page.heaps(), [], 'nothing lies yet');
    page.pass(5 * MINUTE);
    for (const [y, l, r, most] of windows === APART ? [[A[1], A[0], A[2], heights.window], [B[1], B[0], B[2], heights.window]] : [[FLOOR, 0, W, heights.floor]]) {
      const tall = page.tall(y), on = tall.slice(l / S, r / S), open = on.filter(units => units > 0);
      assert.ok(Math.max(...on) >= most / 4 && Math.max(...on) <= most, `up to ${Math.max(...on)} of ${most} on the edge at ${y}`);
      if (y !== FLOOR) assert.ok(Math.min(...on.slice(16, -16)) >= 0.25, 'no hole in it (toward the ends it runs out)');
      else assert.ok(open.length > on.length / 4 && open.length < 0.8 * on.length, `at the bottom ${open.length} of ${on.length} columns, with bare ground between them`);
      assert.ok(new Set(on).size >= 5, 'not a flat bar');
      assert.equal(sum(tall), sum(on), 'nothing beside the window');
    }
    assert.equal(page.errors.length, 0);
    page.weather.destroy();
  }
});

test('the first of it is thin and comes in a few wide patches, and at any time its line is calm: no single point, no step, no fence', () => {
  for (const wall of [0, 23, 61, 100, 142].map(late => NOON + late * SECOND)) for (let page = open(APART, { wall }), s = 5; s <= 90; s += 5) {
    if (s === 5) page.snow();
    page.pass(5 * SECOND, 250);
    for (const y of [A[1], B[1]]) {
      const strip = page.heaps().find(([, , , , , , dy, , dh]) => dy + dh === y + OVER)?.at(-1), tall = strip ? drawnIn(strip) : [];
      if (s <= 20) assert.ok(Math.max(0, ...tall) <= 3.25 * S, `up to ${Math.max(...tall)} pixels after ${s} s`);
      assert.deepEqual(bumps(tall, 5 * S, 0.75 * S), [], `after ${s} s`);        // (a soft patch no higher than three pixels is none)
      assert.ok(largestStep(tall) <= 1, `a step of ${largestStep(tall)} pixels after ${s} s`);
    }
  }
});

test('its pixels: a hint of blue along the very top, white under it, more and more bluish inside, darkest in the drift in front; it runs out toward the ends, never lower than the round corner of the window, and nothing else is under it', () => {
  const page = open();
  page.snow(); page.pass(4 * MINUTE, 250);
  const strip = page.heaps()[0].at(-1), { width, height, pixels } = strip, high = height - OVER, all = page.heaps().filter(one => one.at(-1) === strip), [big] = all, tall = drawnIn(strip), hangs = [];
  const at = (x, row) => { const k = 4 * (row * width + x); return { clear: pixels[k + 3], red: pixels[k], blue: pixels[k + 2] }; }, red = color => parseInt(color.slice(1, 3), 16);
  let lightest = 0, darkest = 255;
  for (let x = 0; x < width; x++) {
    const its = Array.from({ length: height }, (_, row) => at(x, row)), first = its.findIndex(one => one.clear);
    if (first < 0) { assert.ok(x < 0.1 * width || x > 0.9 * width, `no snow on ${x}`); continue; }
    // One soft pixel at its edge (two where it is steep), and from there on down to the window's no hole.
    const over = its.slice(high).filter(one => one.clear).length, shown = its.slice(first, high + over), whole = shown.findIndex(one => one.clear === 255);
    assert.ok(shown.every(one => one.clear), `a hole in column ${x}`);
    if (over) hangs.push(x);
    if (tall[x] < 2 * S || x < 4 * S || x > width - 4 * S) continue;
    assert.ok(whole >= 0 && whole <= 2 && its.slice(first + whole, high).every(one => one.clear === 255), `not soft at its edge alone, column ${x}`);
    // From a hint of blue up to white, and then down into the blue, never back and never by a jump.
    const reds = its.slice(first, high).map(one => one.red), light = reds.indexOf(Math.max(...reds));
    assert.ok(light <= 1.5 * S && reds.every((r, i) => !i || (i <= light ? r >= reds[i - 1] : r <= reds[i - 1])), `column ${x}: ${reds}`);
    for (let i = light + 1; i < reds.length; i++) assert.ok(reds[i - 1] - reds[i] <= 18, `a jump in column ${x}: ${reds}`);
    assert.ok(its.slice(first, high).every(one => one.blue >= one.red), 'nothing but white and blue');
    lightest = Math.max(lightest, ...reds); darkest = Math.min(darkest, ...reds);
  }
  assert.ok(lightest >= 253 && darkest >= red(colors.front) && darkest < red(colors.body), `from ${lightest} to ${darkest}`);
  // (As far as the corner is round.)
  assert.ok(hangs.every(x => x < mounds.corner + S || x >= width - mounds.corner - S), `over the edge at ${hangs} of ${width}`);
  assert.deepEqual([all.length, big[6] + big[8]], [1, A[1] + OVER]);
  const floor = page.heaps().find(([, , , , , , y, , rows]) => y + rows === FLOOR + OVER).at(-1);
  assert.ok(Math.max(...drawnIn(floor)) > 3 * S && floor.pixels.subarray(4 * floor.width * (floor.height - OVER)).every(v => !v), 'at the bottom of the screen there is no edge to hang over');
});

test('at another scale of the screen everything is drawn at the same place of the page', () => {
  const seen = [1, 1.25, 2].map(scale => {
    const page = open(APART, { scale, cast: [someone('bit', 1100, B[1])] });     // (on the one that stays put: the other is shaken bare)
    page.snow(); page.pass(2 * MINUTE);
    page.see({ a: [140, 300, 740, 700], b: B }); page.play(200);         // (and some of it falls)
    assert.equal(page.ctx.now.scale, scale);
    const shape = Object.values(page.layers).map(log => log.map(one => one.slice(0, -1)));
    page.weather.destroy();
    return shape;
  });
  assert.ok(seen[0].every(layer => layer.length), 'each layer draws something');
  assert.deepEqual(seen[1], seen[0]); assert.deepEqual(seen[2], seen[0]);
});

test('a frame that is drawn twice is the same picture twice', () => {
  const page = open(APART, { cast: [someone('bit')] });
  page.snow(); page.pass(MINUTE);
  page.see({ a: [140, 300, 740, 700], b: B }); page.play(200);
  const { drawBehind, drawFeet, drawFront } = page.layers, strips = redrawn();
  page.draw();
  assert.deepEqual([page.layers.drawBehind, page.layers.drawFeet, page.layers.drawFront], [drawBehind, drawFeet, drawFront]);
  assert.equal(redrawn(), strips);
});

test('a heap is redrawn at most 4 times a second while it grows, once in 5 seconds while it melts, and never while it only lies', () => {
  const page = open();
  page.snow(); page.frame();
  for (let s = 0; s < 20; s++) {
    const before = canvases.map(canvas => canvas.redrawn);
    page.play(SECOND - 1);
    canvases.forEach((canvas, i) => assert.ok(canvas.redrawn - (before[i] ?? 0) <= 4, `${canvas.redrawn - before[i]} times in second ${s}`));
  }
  assert.ok(redrawn() > 6, 'it was seen growing');
  page.pass(4 * MINUTE + 40 * SECOND); page.play(20 * SECOND);           // (over, and the last flake down)
  page.pass(4 * MINUTE);                                                 // (and settled)
  let strips = redrawn();
  page.play(MINUTE);
  assert.equal(redrawn(), strips, 'lying');
  assert.equal(page.weather.level(), 'still');
  for (let left = 40 * MINUTE; left > 0; left -= 1900) page.frame(33, 1900);
  strips = canvases.map(canvas => canvas.redrawn);
  page.play(3 * MINUTE);
  canvases.forEach((canvas, i) => assert.ok(canvas.redrawn - strips[i] <= 37, `${canvas.redrawn - strips[i]} times in 3 minutes`));
  assert.ok(redrawn() > sum(strips), 'it melts');
  page.pass(12 * MINUTE);
  assert.deepEqual(page.heaps(), [], 'gone');
});

test('for a measurement it says how many flakes are in the air, how many heaps show and how high, and how many pictures of them it made', () => {
  const page = open();
  assert.deepEqual(page.weather.counts(), { flakes: 0, brought: 0, strips: 0, heaps: 0, high: 0, big: false }, 'before its first frame');
  page.snow(); page.pass(2 * MINUTE); page.play(SECOND);
  const falls = page.weather.counts(), before = redrawn();
  assert.equal(falls.heaps, new Set(page.heaps().map(one => one.at(-1))).size); assert.ok(falls.heaps > 1);
  assert.ok(falls.flakes >= flakes(page) && flakes(page) > 0, `${falls.flakes} in the air, ${flakes(page)} of them in front`);
  page.play(5 * SECOND);
  assert.equal(page.weather.counts().strips - falls.strips, redrawn() - before, 'each picture is counted once');
  page.pass(2 * MINUTE); page.play(SECOND);
  assert.ok(falls.high > 0 && page.weather.counts().high > falls.high, `${falls.high} px high after two minutes, ${page.weather.counts().high} after four`);
  page.pass(2 * MINUTE); page.play(20 * SECOND); page.pass(4 * MINUTE);
  const lies = page.weather.counts();
  assert.deepEqual([lies.flakes, lies.heaps], [0, falls.heaps]);
  page.play(MINUTE);
  assert.deepEqual(page.weather.counts(), lies, 'while it only lies nothing is drawn anew');
});

test('a window that comes in front takes the snow behind it out of the picture at once, and gives it back when it leaves', () => {
  const page = open();
  page.snow(); page.pass(4 * MINUTE);
  // (The picture from before may be a moment old: it may have changed a little since.)
  const free = page.tall(A[1]), over = [300, 100, 500, 600], same = (now, was) => assert.ok(now.length === was.length && now.every((units, k) => Math.abs(units - was[k]) <= 0.5), `${now} and ${was}`);
  page.see({ ...APART, c: over }); page.frame();
  const behind = page.tall(A[1]), from = over[0] / S, to = over[2] / S;
  assert.equal(sum(behind.slice(from, to)), 0);
  same(behind.slice(0, from - 6), free.slice(0, from - 6)); same(behind.slice(to + 6), free.slice(to + 6));
  page.see({ ...APART, c: [1450, 100, 1550, 300] }); page.frame();
  same(page.tall(A[1]), free);
});

test('in front of a window that reaches down to the floor only 3 units are drawn, in hills there, too', () => {
  const page = open({ big: [600, 0, 1600, FLOOR] });
  page.snow(); page.pass(4.8 * MINUTE);
  const low = page.tall(FLOOR).slice(600 / S, 1600 / S - 2), free = page.tall(FLOOR).slice(0, 590 / S);
  assert.ok(Math.max(...low) <= heights.under && Math.max(...low) >= 2, `${Math.max(...low)}`);
  assert.ok(low.filter(units => units === heights.under).length < 0.6 * low.length, 'not a flat bar');
  assert.ok(Math.max(...free) > heights.under);
});

test('who stands in the snow has its lowest row in front of the feet; somebody flying past has not', () => {
  const page = open(APART, { cast: [someone('bit', 300)] });
  page.snow(); page.pass(2 * MINUTE);
  const rows = page.layers.drawFeet, cuts = page.cuts.drawFeet;
  // (The same picture at the same place, cut out along a line.)
  assert.deepEqual(rows, page.layers.drawBehind.filter(([what, , , , , , dy, , dh]) => what === 'image' && dy + dh === A[1] + OVER));
  assert.ok(cuts.length === 1 && cuts[0].t < A[1] && cuts[0].t >= A[1] - (Math.ceil(mounds.hides * 40 / S) + mounds.bowl) * S, `up to its belly: ${cuts[0]?.t}`);
  assert.ok(cuts[0].l > 300 - 24 - S && cuts[0].r < 300 + 24 + S, 'only there');
  page.cast = [someone('bit', 300, A[1] + 20)]; page.frame();
  assert.deepEqual(page.layers.drawFeet, [], 'in the air');
  const mother = someone('bit', 1000, B[1] - 90); mother.babies = [{ c: someone('bit', 1000, B[1]) }];
  page.cast = [mother]; page.frame();
  assert.equal(page.layers.drawFeet.length, 1, 'a little one, too');
});

test('without the bottom switched on nothing lies there, and the flakes fall on past it; switched on and off again it goes in a few seconds', () => {
  const page = open({ a: A });
  page.snow({ bottom: false }); page.pass(3 * MINUTE); page.play(2 * SECOND);
  assert.ok(sum(page.tall(A[1])) > 50 && sum(page.tall(FLOOR)) === 0);
  let past = 0;
  for (let i = 0; i < 60; i++) { page.play(100); past += heightsOf(page).filter(y => y > FLOOR + 2 * S).length; }
  assert.ok(past > 10, `${past} below it`);
  page.weather.set({ kind: 'snow', often: ASKED, started: page.wall, bottom: true }); page.pass(4 * MINUTE); page.play(100);
  const lay = sum(page.tall(FLOOR)), window = sum(page.tall(A[1]));
  assert.ok(lay > 100);
  page.weather.set({ kind: 'snow', often: ASKED, started: page.wall - 6 * MINUTE, bottom: false });
  page.play(SECOND);
  assert.ok(sum(page.tall(FLOOR)) > 0.5 * lay, 'not at once');
  page.play(11 * SECOND);
  assert.equal(sum(page.tall(FLOOR)), 0); assert.ok(sum(page.tall(A[1])) >= window - 5, 'the windows keep theirs');
});

test('pictures of it that the browser has lost are drawn again from what lies there, the snowball\'s and the snowmen\'s too', () => {
  const page = open();
  page.snow(); page.pass(3 * MINUTE); page.frame();
  look();
  const before = page.heaps().map(one => one.at(-1).pixels.slice()), drawn = page.weather.counts().strips;
  assert.ok(before.length && before.some(all => all.some(Boolean)));
  page.wall += 0;
  for (const canvas of canvases) { canvas.ctx.log = []; canvas.pixels = null; }
  assert.equal(look(), true);
  const { wall } = page;
  page.draw();
  assert.equal(page.wall, wall);
  assert.deepEqual(page.heaps().map(one => one.at(-1).pixels), before, 'the same as before, at once');
  assert.ok(page.weather.counts().strips > drawn);
});

test('with less motion some lies there from the first picture on, when somebody asks for it and when a page opens in the middle of it', () => {
  const first = more => { const page = open(APART, more); page.snow({ started: NOON }); page.frame(); return sum(page.tall(A[1])); };
  assert.equal(first(), 0);
  calmPage = true;
  assert.ok(first() > 0);
  const opened = first({ wall: NOON + 2 * MINUTE });
  calmPage = false;
  assert.ok(opened > 100, `${opened}`);
  assert.ok(first({ wall: NOON + 2 * MINUTE }) > 100, 'as with any');
});

test('the flakes are the same whoever else throws dice on the page', () => {
  const seen = [1, 2].map(seed => {
    const page = open();
    Math.random = seed === 1 ? () => 0.5 : randomFrom(seedOf('another'));
    page.snow(); page.play(4 * SECOND);
    const air = page.air().map(one => one.slice(0, -1));
    page.weather.destroy();
    return air;
  });
  assert.ok(seen[0].length > 20);
  assert.deepEqual(seen[1], seen[0]);
});

// ---------- the flakes ----------
const heightsOf = page => page.air().filter(([, , , , , , color]) => color === colors.under).map(([, , y]) => y);

test('a shower somebody asked for is there at once, all over the page; one by itself comes in from the top', () => {
  const asked = open({});
  asked.snow(); asked.play(1200);
  const there = heightsOf(asked);
  assert.ok(there.length > 20 && Math.min(...there) < H / 4 && Math.max(...there) > H / 2, `${there.length} flakes`);
  asked.weather.destroy();
  let t = NOON;
  while (!shower(t, 'often', 0) || shower(t - SECOND, 'often', 0)) t += SECOND;
  const own = open({}, { wall: t - 2 * SECOND });
  own.weather.set({ kind: 'snow', often: 'often', started: 0, bottom: true });
  own.play(SECOND);
  assert.equal(own.weather.level(), 'still', 'before it begins');
  own.play(5 * SECOND);
  const first = heightsOf(own);
  assert.ok(first.length > 1 && Math.max(...first) < H / 2, `down to ${Math.max(...first)}`);
  own.weather.destroy();
  // A page that opens in the middle of one joins it.
  const later = open({}, { wall: shower(t, 'often', 0).start + MINUTE });
  later.weather.set({ kind: 'snow', often: 'often', started: 0, bottom: true }); later.play(1200);
  assert.ok(Math.max(...heightsOf(later)) > H / 2);
});

test('when it is over the flakes fall on for 15 seconds, then fade within 2; from then on no frame is asked for', () => {
  const page = open();
  page.snow(); page.pass(5 * MINUTE - 100); page.play(SECOND);
  assert.equal(showerAt(page.wall, ASKED, NOON), null);
  page.play(12 * SECOND);
  assert.ok(flakes(page) > 0); assert.equal(page.weather.level(), 'drift');
  assert.ok(bright(page) >= SNOW_WEATHER.flakes.faint, 'as bright as ever');
  page.play(3 * SECOND);
  assert.ok(bright(page) < 0.9 * SNOW_WEATHER.flakes.faint && bright(page) > 0.05, `fading: ${bright(page)}`);
  page.play(1500);
  assert.deepEqual(page.air(), []); assert.equal(page.weather.level(), 'still');
  assert.ok(page.heaps().length, 'the snow lies');
});

test('after a gap (the computer slept) nothing falls on from before it: the flakes are those of now, and what came off a window is down', () => {
  const chunks = page => page.air().filter(one => one[6] === colors.shade).length;
  const falling = () => {                                  // (in the middle of a shower, and a window was just dragged)
    const page = open();
    page.snow(); page.pass(30 * SECOND); page.play(SECOND);
    const before = flakes(page);
    page.see({ a: [140, 300, 740, 700], b: B }); page.play(200);
    assert.ok(before > 20 && chunks(page) > 5);
    return { page, before };
  };
  for (const away of [10 * MINUTE, 24 * 60 * MINUTE]) {
    const { page } = falling();
    page.frame(33, away);                                  // (dry by now)
    assert.deepEqual(page.air(), []); assert.equal(page.weather.level(), 'still'); assert.equal(hooks.weather.falling(), false);
    page.weather.destroy();
  }
  // It still snows, or again: flakes all over the page, coming softly like the first ones.
  const { page, before } = falling();
  page.frame(33, MINUTE);
  assert.equal(chunks(page), 0); assert.ok(bright(page) < 0.1, `${bright(page)}`);
  page.play(1100);
  const there = heightsOf(page);
  assert.ok(there.length > 0.6 * before && Math.min(...there) < H / 4 && Math.max(...there) > H / 2, `${there.length} flakes, before it ${before}`);
});

test('what the next frame needs: few while only flakes are in the air, more while snow comes off a window or is cleared away', () => {
  const page = open(), levels = ms => { const seen = new Set(); for (let t = 0; t < ms; t += 33) { page.frame(); seen.add(page.weather.level()); } return [...seen]; };
  page.frame();
  assert.equal(page.weather.level(), 'still');
  page.snow();
  assert.deepEqual(levels(40 * SECOND), ['drift'], 'flakes, and the snow grows');
  page.see({ a: [140, 300, 740, 700], b: B });
  assert.deepEqual(levels(5 * SECOND), ['active', 'drift'], 'a dragged window');
  page.see({ a: [140, 300, 740, 700] });
  assert.deepEqual(levels(5 * SECOND), ['active', 'drift'], 'a closed one: its snow hangs, then it falls');
  page.off();
  assert.deepEqual(levels(11 * SECOND), ['active', 'still'], 'switched off');
});

test('everything falls by the time that goes by: the same with many frames, with few and with a mixture', () => {
  const seen = [[16], [32], [64], [16, 112, 48, 80]].map(steps => {
    const page = open(), go = ms => { for (let t = 0, i = 0; t < ms; t += steps[i++ % steps.length]) page.frame(steps[i % steps.length]); };
    page.snow(); page.frame(0); go(2048);
    const near = page.air().filter(([, , , wide, high, , color]) => color === colors.top && wide === S && high === S).map(([, x, y]) => [x, y]);
    page.see({ a: [140, 300, 740, 700], b: B });
    page.pass(4 * MINUTE); page.see({ a: [180, 300, 780, 700], b: B }); page.frame(0); go(512);
    const lumps = page.air().filter(one => one[6] === colors.shade).map(([, x, y]) => [x, y]);
    page.weather.destroy();
    return { near, lumps };
  });
  const [{ near, lumps }] = seen, close = (a, b, by) => Math.abs(a[0] - b[0]) <= by && Math.abs(a[1] - b[1]) <= by;
  assert.ok(near.length > 10 && lumps.length > 10, `${near.length} flakes, ${lumps.length} chunks`);
  for (const other of seen.slice(1)) for (const what of ['near', 'lumps']) {
    const same = seen[0][what].filter(one => other[what].some(two => close(one, two, 1))).length;
    assert.ok(same >= 0.9 * seen[0][what].length, `${what}: ${same} of ${seen[0][what].length} in the same place`);
  }
});

test('the smallest near ones are one box each, the others have their shadow', () => {
  const boxes = look => {
    const one = { ...SNOW_WEATHER, flakes: { ...SNOW_WEATHER.flakes, thin: 1, sizes: [{ ...SNOW_WEATHER.flakes.sizes.find(size => !size.far && size.look === look), share: 1 }] } }, ctx = env.ctx = new Canvas().ctx;
    const field = createField(one, S, W, H, NOON), some = createFlakes(one, S, W, H);
    startFlakes(some, 0, true, field, 1); stepFlakes(some, field, [], 67, 1000); ctx.log = []; drawNear(some);
    return ctx.log.length / some.seen;
  };
  assert.ok(Math.abs(boxes('grain') - 1) < 0.02 && Math.abs(boxes('dot') - 2) < 0.02, `${boxes('grain')} and ${boxes('dot')}`);
});

test('no flake jitters: one that moves aside goes on that way for a while before it comes back', () => {
  const dot = SNOW_WEATHER.flakes.sizes.find(({ look }) => look === 'dot'), one = { ...SNOW_WEATHER, flakes: { ...SNOW_WEATHER.flakes, per: W * H / S / S, thin: 1, sizes: [{ ...dot, share: 1 }] } };
  let turns = 0;
  for (let seed = 0; seed < 60; seed++) for (const ms of [67, 33]) {
    const ctx = env.ctx = new Canvas().ctx, field = createField(one, S, W, H, NOON), flake = createFlakes(one, S, W, H), ways = [];
    ctx.now.imageSmoothingEnabled = false;
    startFlakes(flake, (seed % 5 - 2) / 10, true, field, seed); assert.equal(flake.n, 1); flake.y[0] = 0;
    for (let t = 0, was = null; t < 12 * SECOND; t += ms) {
      stepFlakes(flake, field, [], ms, 1000 + t); ctx.log = []; drawNear(flake);
      const x = ctx.log.find(entry => entry[6] === colors.top)?.[1];
      if (x === undefined) break;
      const aside = was === null ? 0 : Math.sign(x - was);
      if (was !== null && Math.abs(x - was) < 20 && aside) ways.push([t, aside]);
      was = x;
    }
    for (let i = 1; i < ways.length; i++) if (ways[i][1] !== ways[i - 1][1]) { turns++; assert.ok(ways[i][0] - ways[i - 1][0] >= 330, `there and back within ${ways[i][0] - ways[i - 1][0]} ms`); }
  }
  assert.ok(turns > 20, `${turns} turns seen`);
});

test('a flake sways as far aside as its kind says, and comes back, however long the frames are', () => {
  const dot = SNOW_WEATHER.flakes.sizes.find(({ look }) => look === 'dot'), { swing } = SNOW_WEATHER.flakes, tall = 40000;      // (a page so tall that it never comes down)
  const one = { ...SNOW_WEATHER, flakes: { ...SNOW_WEATHER.flakes, per: W * tall / S / S, thin: 1, pace: [1, 1], sizes: [{ ...dot, share: 1 }] } };
  for (const ms of [16.7, 33, 67, 250]) for (const seed of [1, 2, 3]) {
    const field = createField(one, S, W, tall, NOON), flake = createFlakes(one, S, W, tall);
    startFlakes(flake, 0, true, field, seed); assert.equal(flake.n, 1); flake.y[0] = 0; flake.x[0] = W / 2;
    const round = swing / flake.beat[0], wide = dot.sway * S / 1000 * round / Math.PI, at = [];
    for (let t = 0; t < 2 * round; t += ms) { stepFlakes(flake, field, [], ms, 1000 + t); at.push(flake.x[0]); }
    const goes = Math.max(...at) - Math.min(...at), left = at[Math.round(round / ms)] - at[0];
    assert.ok(Math.abs(goes - wide) < 0.03 * wide, `frames of ${ms} ms: ${goes.toFixed(2)} px aside, not ${wide.toFixed(2)}`);
    assert.ok(Math.abs(left) < 0.05 * wide, `frames of ${ms} ms: ${left.toFixed(2)} px from where it began, once round`);
    assert.ok(Math.abs(flake.y[0] - at.length * ms / 1000 * dot.speed * S) < 1, 'and down as fast as it says');
  }
});

test('a flake is always somewhere on the page: blown or swaying over an edge by a hair, and one that begins right at it', () => {
  // (Where one is, is kept in 32 bits. There a hair left of the page comes out as the page's whole width, and so does the last bit before its right edge.)
  const { flakes: rules } = SNOW_WEATHER, calm = { ...SNOW_WEATHER, flakes: { ...rules, sway: 0 } }, swaying = { ...SNOW_WEATHER, flakes: { ...rules, sway: 1e-7 } };
  for (const wide of [W, 1707, 1536.4]) {
    const last = Math.fround(wide) - 2 ** -13, ways = {
      'blown over the left edge': [calm, -1e-9, 0], 'blown to the right edge': [calm, 1e-6, last], 'swaying at the left edge': [swaying, 0, 0], 'swaying at the right edge': [swaying, 0, last],
      'beginning at the right edge': [calm, 0, null, 1 - 2 ** -53], 'beginning at the left edge': [calm, 0, null, 0],
    };
    for (const [how, [kind, wind, from, number]] of Object.entries(ways)) {
      Math.random = number === undefined ? randomFrom(seedOf(how)) : () => number;
      const field = createField(kind, S, wide, H, NOON), all = createFlakes(kind, S, wide, H);
      const check = () => all.x.forEach((x, i) => assert.ok(x >= 0 && x < wide, `${how} of ${wide}: flake ${i} is at ${x}`));
      startFlakes(all, wind, true);
      check();
      if (from !== null) all.x.fill(from);
      for (let i = 0; i < 40; i++) { all.y.fill(H / 2); stepFlakes(all, field, [], 33, 1000 + i * 33); check(); }
    }
  }
});

test('they are never thicker in one place: as many come in when windows cover the page', () => {
  const page = open({ big: [0, 200, 1600, 800] });
  page.snow(); page.play(MINUTE);
  let most = 0;
  for (let i = 0; i < 300; i++) { page.play(100); most = Math.max(most, flakes(page)); }
  // (Above the window is a quarter of the page, and the far ones that show below it.)
  assert.ok(most < 0.45 * W * H / SNOW_WEATHER.flakes.per, `${most} of ${Math.round(W * H / SNOW_WEATHER.flakes.per)}`);
});

test('far ones pass behind windows, near ones end where the snow lies, and over a window without room on top only a thin veil falls', () => {
  // (Which are far: half a unit wide.)
  const page = open({ a: A, full: [800, 0, 1600, 700] }), half = S / 2;
  page.snow(); page.pass(2 * MINUTE);
  const inside = ([l, t, r, b], x, y) => x >= l && x < r && y >= t && y < b;
  let veil = 0, open2 = 0, frames = 0;
  for (let i = 0; i < 400; i++) {
    page.play(200, 100); frames++;
    for (const [, x, y, wide, high, , color] of page.air()) {
      if (color !== colors.top) continue;
      if (wide === half && high === half) assert.ok(!inside([A[0] + S, A[1] + S, A[2] - S, A[3] - S], x, y) || page.air().some(([, x2, y2, w2]) => w2 > half && Math.abs(x - x2) <= 2 * S && Math.abs(y - y2) <= 2 * S), `a far one in front of a window at ${x}, ${y}`);
      if (wide !== S || high !== S) continue;
      assert.ok(!inside([A[0] + 2 * S, A[1] + S, A[2] - 2 * S, A[3]], x, y), `a near one below the window's top at ${x}, ${y}`);
      if (inside([800, 0, 1600, 280], x, y)) veil++; else if (inside([0, 0, 800, 280], x, y)) open2++;
    }
  }
  const share = veil / open2, { veil: wanted } = SNOW_WEATHER.flakes;
  assert.ok(share > 0.5 * wanted && share < 1.6 * wanted && wanted < 0.1, `${share.toFixed(3)} of them over ${frames} frames, ${wanted} wanted`);
});

const NONE = {
  'a host that holds everything still': page => holdIdle(true),
  'a computer that saves power': page => { page.saving = true; },
  'nobody there for 10 minutes': page => { page.idle = 10 * MINUTE + 1; },
  'more than 20 companions': page => { page.cast = Array.from({ length: 21 }, (_, i) => someone(`c${i}`)); },
};
for (const [why, rule] of Object.entries(NONE)) test(`no flakes, and the snow still grows: ${why}`, () => {
  const page = open();
  rule(page);
  page.snow(); page.play(3 * SECOND);
  assert.deepEqual(page.air(), []); assert.equal(page.weather.level(), 'still'); assert.equal(hooks.weather.falling(), false);
  page.pass(MINUTE);
  assert.ok(sum(page.tall(A[1])) > 100);
  // In the middle of one: those in the air go, and come back.
  holdIdle(false);
  const other = open();
  other.snow(); other.play(3 * SECOND);
  assert.ok(flakes(other) && hooks.weather.falling());
  rule(other); other.play(1100);
  if (why.startsWith('nobody') || why.startsWith('a computer')) {
    assert.deepEqual(other.air(), []);
    Object.assign(other, { idle: 0, saving: false }); other.play(3 * SECOND);
    assert.ok(flakes(other));
  } else assert.deepEqual(other.air(), []);
});

test('a page whose frames take too long gets none for the rest of the shower, and some again in the next', () => {
  const page = open(APART, { busy: SNOW_WEATHER.without.slow - 1 });
  page.snow(); page.play(6 * SECOND);
  assert.ok(flakes(page), 'just quick enough');
  page.busy = SNOW_WEATHER.without.slow + 1; page.play(5 * SECOND);
  assert.deepEqual(page.air(), []);
  page.busy = 1; page.play(10 * SECOND);
  assert.deepEqual(page.air(), [], 'not in this one');
  page.pass(6 * MINUTE);
  page.snow(); page.play(3 * SECOND);
  assert.ok(flakes(page));
});

// ---------- a big snowfall ----------
// (One asked for 100 ms after noon is one. Its flakes are a second set, drawn as strongly as there is of it: by that they are told from the others here.)
const BIG = NOON + 100;
const shares = page => [...new Set(page.air().filter(one => one[6] === colors.under).map(one => one[5]))].sort();
const share = page => { const all = shares(page); assert.ok(all.length <= 2 && (!all.length || all.at(-1) === 1), `${all}`); return all.length === 2 ? all[0] : null; };
test('a big snowfall begins like any other, has up to a third more flakes after 40 seconds, and calms down in its last 40', () => {
  assert.ok(shower(BIG, ASKED, BIG).heavy && !shower(NOON, ASKED, NOON).heavy);
  const few = open({}), count = { few: [], many: [] };
  few.snow(); few.play(3 * SECOND);
  const first = flakes(few);
  few.play(57 * SECOND);
  for (let i = 0; i < 60; i++) { few.play(500, 100); count.few.push(many(few)); }
  few.weather.destroy();
  const page = open({}, { wall: BIG }), strength = () => strengthAt(page.wall, ASKED, BIG);
  page.snow(); page.play(3 * SECOND);
  const now = page.air().filter(one => (one[6] === colors.under && one[5] === 1) || plain(one)).length;
  assert.ok(Math.abs(now - first) <= 0.15 * first, `${now} flakes after three seconds, else ${first}`);
  assert.ok(share(page) < 0.1, 'and the others hardly show');
  // There is as much of it as there should be, and never a jump.
  for (let was = share(page) ?? 0; page.wall < BIG + 39 * SECOND;) { page.frame(); const now = share(page) ?? was; assert.ok(Math.abs(now - was) <= 33 / 40000 + 1e-6, `from ${was} to ${now}`); assert.ok(Math.abs(now - strength()) < 0.01); was = now; }
  page.play(21 * SECOND);
  assert.deepEqual(shares(page), [1]);
  for (let i = 0; i < 60; i++) { page.play(500, 100); count.many.push(many(page)); }
  const times = sum(count.many) / sum(count.few);
  assert.ok(times > 1.15 && times < 1.45, `${times} times as many`);
  const made = more => createFlakes({ ...SNOW_WEATHER, flakes: { ...SNOW_WEATHER.flakes, ...more } }, S, W, H).n;
  assert.ok(made() + made(SNOW_WEATHER.heavier) <= W * H / 500, 'one per 500 square pixels at most');
  page.play(BIG + 4 * MINUTE + 40 * SECOND - page.wall);
  assert.ok(Math.abs(share(page) - 0.5) < 0.01, `${share(page)} of it 20 seconds before the end`);
  page.play(20 * SECOND);
  assert.deepEqual(shares(page), [1], 'the ordinary ones fall on');
  page.play(17 * SECOND);
  assert.deepEqual(page.air(), []); assert.equal(page.weather.level(), 'still');
});

// (What they cost goes with how many there are: a frame moves and draws each of them.)
test('a big snowfall adds a third as many flakes at most, on any page and with less motion, too, and larger and faster ones', () => {
  const { flakes: plain, heavier, calmer, heavierCalm } = SNOW_WEATHER, calm = { ...plain, ...calmer };
  const made = (own, of) => createFlakes({ ...SNOW_WEATHER, flakes: own }, ...of).n, pages = [[2, 1280, 720], [3, 1280, 720], [3, 1920, 1080], [6, 1920, 1080], [4, 3840, 2160]];
  for (const of of pages) for (const [name, own, more] of [['with all motion', plain, { ...plain, ...heavier }], ['with less', calm, { ...plain, ...heavier, ...calmer, ...heavierCalm }]]) {
    const few = made(own, of), added = made(more, of);
    assert.ok(added > 0.25 * few && added <= few / 3 + 1, `${name}, ${of}: ${added} on top of ${few}`);
  }
  const near = own => own.sizes.filter(({ far }) => !far), mean = (own, what) => sum(near(own).map(one => one.share * what(one))) / sum(near(own).map(one => one.share)), pace = own => (own.pace[0] + own.pace[1]) / 2;
  const large = one => (one.look === 'round' ? 1 : 0), fast = own => pace(own) * mean(own, one => one.speed);
  assert.ok(mean(heavier, large) > 3 * mean(plain, large), 'large ones');
  assert.ok(fast(heavier) > 1.5 * fast(plain), `${fast(heavier)} units a second, else ${fast(plain)}`);
});

test('a page that opens in the middle of one, or comes back to it, has all of it at once; one asked for in the middle of another, or on without that one, changes nothing at once', () => {
  let t = NOON;
  while (!shower(t, 'often', 0)?.heavy) t += MINUTE;
  const { start, end } = shower(t, 'often', 0), middle = (start + end) / 2;
  const own = () => { const page = open({}, { wall: middle - 30 * SECOND }); page.weather.set({ kind: 'snow', often: 'often', started: 0, bottom: true }); page.play(1100); return page; };
  const page = own();
  assert.deepEqual(shares(page), [1]);
  const all = flakes(page);
  page.frame(33, 5 * SECOND);
  assert.equal(shares(page).length, 1, 'they appear together'); page.play(1100);
  assert.ok(shares(page).length === 1 && flakes(page) > 0.8 * all);
  // An ordinary one is wanted now, and then one that is big itself.
  for (const heavy of [false, true]) {
    const other = own();
    let started = other.wall;
    while (!!shower(started, ASKED, started).heavy !== heavy) started++;
    other.wall = started;
    other.weather.set({ kind: 'snow', often: 'often', started, bottom: true });
    let was = 1;
    const calmly = () => { for (let i = 0; i < 600; i++) { other.frame(); const now = share(other) ?? was; assert.ok(Math.abs(now - was) <= 33 / 40000 + 1e-6, `from ${was} to ${now}`); was = now; } };
    calmly();
    assert.ok(flakes(other) > 0.75 * all, `${flakes(other)} of ${all}`);
    // Only the one asked for from now on: there is less of it at once, and that shows by and by.
    other.weather.set({ kind: 'snow', often: ASKED, started, bottom: true });
    calmly();
    assert.ok(Math.abs(was - (heavy ? 0.99 : 0.5)) < 0.02, `${was} after 20 seconds`);     // (a big one has grown as far itself by then)
  }
});

test('where the frames take too long the flakes of a big one go within a second for the rest of it; if that isn\'t enough, all of them do', () => {
  const page = open({}, { wall: BIG });
  page.snow(); page.play(60 * SECOND);
  const all = flakes(page);
  // (It takes the average of two seconds: those in which it began to take long may be over in the middle of it.)
  page.busy = SNOW_WEATHER.without.slow + 1;
  for (let i = 0; i < 125 && share(page) === null; i++) page.frame();
  assert.ok(share(page) > 0.9 && share(page) < 1, `they fade: ${share(page)}`);
  page.busy = 1; page.play(1100);
  assert.deepEqual(shares(page), [1]);
  assert.ok(flakes(page) < 0.7 * all && flakes(page) > 0.4 * all, `${flakes(page)} of ${all} are left`);
  page.play(30 * SECOND);
  assert.ok(flakes(page) < 0.7 * all, 'not again in this one');
  // The measuring begins again only when they are gone: a second for that, and two of frames that are still too long.
  page.busy = SNOW_WEATHER.without.slow + 1; page.play(5.5 * SECOND);
  assert.deepEqual(page.air(), []);
  // The next one has them again.
  page.busy = 1; page.pass(6 * MINUTE);
  while (!shower(page.wall, ASKED, page.wall).heavy) page.wall++;
  page.snow(); page.play(60 * SECOND);
  assert.ok(flakes(page) > 0.8 * all, `${flakes(page)} of ${all}`);
  // Too slow all along, from the middle of one on: two seconds until that is known, one in which they go, and only from then on two more for the ordinary ones.
  const late = open({}, { wall: BIG + MINUTE, busy: SNOW_WEATHER.without.slow + 1 });
  late.weather.set({ kind: 'snow', often: ASKED, started: BIG, bottom: true }); late.play(4.7 * SECOND);
  assert.deepEqual(shares(late), [1], 'the ordinary ones are all there');
  late.play(1.6 * SECOND);
  assert.deepEqual(late.air(), []);
  const slow = open({}, { wall: BIG, busy: SNOW_WEATHER.without.slow + 1 });
  slow.snow(); slow.play(2500);
  assert.ok(flakes(slow) > 0, 'an ordinary shower first');
  slow.play(4 * SECOND);
  assert.deepEqual(slow.air(), []);
});

// The near ones, small and large, by the shadow under each: [x, y].
const under = (page, wide, high = wide) => page.air().filter(([, , , w, h, , color]) => color === colors.under && w === wide && h === high).map(([, x, y]) => [x, y]);
test('in a big snowfall there are faster flakes than in any other, and gusts of wind that swell and drop blow all of them aside', () => {
  // Every small near one that can be found again 198 ms later: how far aside and how far down it went, those as slow as only the ordinary ones are and those faster than these can be.
  const at = wall => {
    const page = open({}, { wall }), aside = { slow: [], fast: [] };
    page.snow(); page.play(60 * SECOND);
    let n = 0, fast = 0;
    for (let i = 0; i < 24; i++) {                         // (a second each: three gusts)
      const went = { slow: [0, 0], fast: [0, 0] };
      for (let k = 0; k < 5; k++) {
        const before = under(page, S);
        page.play(198);
        const now = under(page, S);
        for (const [x, y] of before) {
          const there = now.filter(([a, b]) => Math.abs(a - x) < 14 && b > y && b < y + 24);
          if (there.length !== 1) continue;
          const [[a, b]] = there, speed = (b - y) / 0.198, one = speed < 48 ? went.slow : speed > 62 ? went.fast : null;
          n++; fast += speed > 62;
          if (one) { one[0] += a - x; one[1] += b - y; }
        }
      }
      for (const [name, [x, y]] of Object.entries(went)) if (y) aside[name].push(x / y);
    }
    page.weather.destroy();
    const range = list => (list.length ? Math.max(...list) - Math.min(...list) : 0);
    return { fast: fast / n, slow: range(aside.slow), quick: range(aside.fast) };
  };
  const ordinary = at(NOON), big = at(BIG);
  assert.ok(ordinary.fast < 0.002, `${ordinary.fast}`);       // (now and then another one is taken for it)
  assert.ok(big.fast > 0.1, `${big.fast} of them are faster`);
  assert.ok(big.slow > 0.15 && big.slow > 1.8 * ordinary.slow, `the ordinary ones: ${big.slow} aside, else ${ordinary.slow}`);
  assert.ok(big.quick > 0.15, `the others: ${big.quick}`);
});
test('more of them are large ones, too', () => {
  const large = wall => { const page = open({}, { wall }); let small = 0, big = 0; page.snow(); page.play(60 * SECOND, 100); for (let i = 0; i < 100; i++) { page.play(600, 100); small += page.air().filter(plain).length; big += under(page, S).length + under(page, 3 * S / 2, S / 2).length; } page.weather.destroy(); return big / (big + small); };
  const ordinary = large(NOON), big = large(BIG);
  assert.ok(big > 1.08 * ordinary, `${big} of the near ones, else ${ordinary}`);
});
test('its flakes are made anew for another size of the companions, and gone at once where everything is held still', () => {
  const page = open({}, { wall: BIG });
  page.snow(); page.play(60 * SECOND);
  env.S = 5; page.play(3 * SECOND);
  assert.ok(under(page, 5).length > 20); assert.deepEqual(under(page, S), [], 'none is as large as before');
  env.S = S;
  const held = open({}, { wall: BIG });
  held.snow(); held.play(60 * SECOND);
  holdIdle(true); held.frame();
  assert.deepEqual(held.air(), []);
});

test('switched off in the middle of a big one, all of them are gone within a second; and over a window that somebody reads few of them fall', () => {
  const page = open({}, { wall: BIG });
  page.snow(); page.play(50 * SECOND); page.off(); page.play(1100);
  assert.deepEqual(page.air(), []);
  const veil = wall => { const over = open({ full: [0, 0, W, FLOOR], small: [100, 500, 400, 700] }, { wall }); let n = 0; over.snow(); over.play(60 * SECOND, 100); for (let i = 0; i < 300; i++) { over.play(200, 100); n += flakes(over); } over.weather.destroy(); return n / 300; };
  const ordinary = veil(NOON), big = veil(BIG);
  assert.ok(big > ordinary && big < 1.4 * ordinary, `${big} on average, else ${ordinary}`);
});

test('switched off in the middle of a big one, and another size right after that: it is over all the same', () => {
  const page = open({}, { wall: BIG });
  page.snow(); page.play(50 * SECOND);
  page.off(); page.frame(); env.S = 5; page.frame(); page.play(12 * SECOND);
  env.S = S;
  assert.equal(page.weather.over(), true);
});

test('with less motion a big one is a few more flakes, which fall straight down, no faster than any', () => {
  calmPage = true;
  const at = wall => {
    const page = open({}, { wall }), columns = new Set();
    let n = 0, fastest = 0;
    page.snow(); page.play(60 * SECOND);
    const places = () => page.air().filter(one => one[6] === colors.under && one[3] === S && one[4] === S).map(([, x, y]) => [x, y]);
    for (let i = 0; i < 100; i++) {
      const before = new Map(places());
      page.play(198);
      for (const [x, y] of places()) if (before.has(x) && y > before.get(x)) fastest = Math.max(fastest, (y - before.get(x)) / 0.198);
      for (const [x] of places()) columns.add(x);
      n += many(page);
    }
    page.weather.destroy();
    return { n: n / 100, columns: columns.size, fastest };
  };
  const ordinary = at(NOON), big = at(BIG);
  assert.ok(big.n > 1.2 * ordinary.n && big.n < 1.8 * ordinary.n, `${big.n} on average, else ${ordinary.n}`);
  // (A flake keeps its column all the way down: hardly more columns than flakes that came.)
  assert.ok(big.columns < 2 * ordinary.columns + 10, `${big.columns} columns, else ${ordinary.columns}`);
  assert.ok(big.fastest <= 14 * 1.25 * S + 6, `${big.fastest} pixels a second`);
});

// ---------- what falls off a window ----------
test('a dragged window loses most of its snow, which falls and comes to lie below; the frames are asked for until it is down', () => {
  const page = open({ a: [100, 300, 700, 600], b: B });
  page.snow(); page.pass(30 * SECOND); page.wall += 0;
  page.weather.set({ kind: 'snow', often: ASKED, started: 0, bottom: true }); page.play(20 * SECOND);        // (over, and the flakes gone)
  assert.equal(page.weather.level(), 'still');
  const before = sum(page.tall(300)), floor = sum(page.tall(FLOOR));
  assert.deepEqual(page.air(), []);
  page.see({ a: [130, 300, 730, 600], b: B }); page.frame();
  assert.equal(page.weather.level(), 'active');
  page.play(100);
  assert.ok(page.air().length > 20, 'it falls');
  assert.ok(sum(page.tall(300)) < 0.6 * before);
  page.play(4 * SECOND);
  assert.deepEqual(page.air(), []); assert.equal(page.weather.level(), 'still');
  assert.ok(sum(page.tall(FLOOR)) > floor, 'some of it lies on the floor now');
});

test('a computer set to less motion: far fewer flakes, which fall straight down; also when that changes while it snows', () => {
  const shapes = page => page.air().map(([, x, y, wide, high, , color]) => ({ x, y, wide, high, color })).filter(q => q.color === colors.top);
  const ways = page => {                                     // how far aside flakes are after a second: the columns taken then and before
    const before = new Set(shapes(page).map(q => q.x)); page.play(SECOND);
    return shapes(page).filter(q => !before.has(q.x)).length / shapes(page).length;
  };
  const page = open({});                                   // (and none comes down on anything: it would lie there for a moment, in the middle of a column)
  page.snow({ bottom: false }); page.play(3 * SECOND);
  const all = many(page);
  assert.ok(ways(page) > 0.5, 'they drift');
  calmPage = true; page.play(3 * SECOND);
  const few = many(page);
  assert.ok(few > 0 && few < all / 2, `${few} of ${all}`);
  assert.ok(hooks.weather.falling() && page.weather.level() === 'drift');
  const aside = ways(page);
  assert.ok(aside < 0.2, `they fall straight: ${aside} are elsewhere`);
  calmPage = false; page.play(3 * SECOND);
  assert.ok(many(page) > all / 2);
});

test('the snow of a closed window hangs a moment, asking for frames, and falls; where everything is held still it is simply gone', () => {
  for (const calm of [false, true]) {
    const page = open({ a: A, b: B });
    page.snow(); page.pass(30 * SECOND);
    page.weather.set({ kind: 'snow', often: ASKED, started: 0, bottom: true }); page.play(20 * SECOND);
    holdIdle(calm);
    page.see({ b: B }); page.frame();
    assert.ok(sum(page.tall(A[1])) > 0, 'it hangs'); assert.equal(page.weather.level(), 'active');
    page.play(300);
    assert.equal(sum(page.tall(A[1])), 0);
    assert.equal(page.air().length > 0, !calm);
    if (calm) assert.equal(page.weather.level(), 'still');
    page.weather.destroy(); holdIdle(false);
  }
});

test('a closed window without snow to be seen on it asks for no frames: it had none, or all of it was behind another one', () => {
  const page = open(), levels = () => { const seen = new Set(); for (let i = 0; i < 20; i++) { page.frame(); seen.add(page.weather.level()); } return [...seen]; };
  page.weather.set({ kind: 'snow', often: ASKED, started: 0, bottom: true }); page.frame();
  page.see({ b: B });
  assert.deepEqual(levels(), ['still'], 'nothing has fallen yet');
  page.see({ a: A, b: B, c: [90, 200, 720, 720] }); page.frame();
  page.see({ a: A, b: B }); page.snow(); page.pass(MINUTE);
  page.weather.set({ kind: 'snow', often: ASKED, started: 0, bottom: true }); page.play(20 * SECOND);      // (over, and the flakes gone)
  const before = sum(page.tall(A[1]));
  assert.ok(before > 100);
  page.see({ a: A, b: B, c: [90, 200, 720, 720] }); page.frame();
  assert.equal(sum(page.tall(A[1])), 0);
  page.see({ b: B, c: [90, 200, 720, 720] });
  assert.deepEqual(levels(), ['still'], 'nobody could see it fall');
  assert.deepEqual(page.air(), []);
});

// ---------- the choices ----------
test('"how often" changed in the middle of a shower neither loses nor adds snow that fell before', () => {
  let t = NOON;
  while (!shower(t, 'often', 0) || shower(t, 'rarely', 0) || shower(t - SECOND, 'often', 0)) t += SECOND;
  // What lies there after as long when nobody changes anything.
  const still = open({}, { wall: t });
  still.weather.set({ kind: 'snow', often: 'often', started: 0, bottom: true });
  still.frame(); still.pass(6 * SECOND, SECOND); still.wall += 30 * SECOND; still.frame();
  const whole = sum(still.tall(FLOOR));
  still.weather.destroy();
  const page = open({}, { wall: t });
  page.weather.set({ kind: 'snow', often: 'often', started: 0, bottom: true });
  page.frame(); page.pass(6 * SECOND, SECOND);
  const early = sum(page.tall(FLOOR));
  page.wall += 30 * SECOND;                                // (the computer slept, and the choice came before the next frame)
  page.weather.set({ kind: 'snow', often: 'rarely', started: 0, bottom: true });
  assert.equal(shower(page.wall, 'rarely', 0), null);
  page.frame();
  const grown = sum(page.tall(FLOOR));
  assert.ok(grown > early + 40 && Math.abs(grown - whole) < 10, `what fell meanwhile lies there, too: ${early}, then ${grown}, and ${whole} with nothing changed`);
  page.play(20 * SECOND);
  // (Where it is thin less is drawn than lies there: as it settles that shows a little more.)
  const settled = sum(page.tall(FLOOR));
  assert.ok(settled < 1.02 * grown && settled > 0.88 * grown, `and nothing comes on top, it only settles: ${grown}, then ${settled}`);
  assert.equal(page.weather.level(), 'still', 'it ended like any other');
  page.wall += 30 * SECOND;
  page.weather.set({ kind: 'snow', often: 'often', started: 0, bottom: true }); page.frame();
  assert.ok(sum(page.tall(FLOOR)) < grown + 30, 'what would have fallen with the new choice did not');
});

test('switched off, the flakes are gone within a second and the snow within ten; then it is over', () => {
  const page = open();
  page.snow(); page.pass(4 * MINUTE); page.play(SECOND);
  page.off(); page.frame();
  assert.equal(page.weather.over(), false); assert.equal(page.weather.level(), 'active');
  page.play(SECOND);
  assert.deepEqual(page.air(), []); assert.ok(page.heaps().length); assert.equal(page.weather.level(), 'active');
  page.play(9500);
  assert.equal(page.weather.over(), true); assert.equal(page.weather.level(), 'still');
  assert.deepEqual(page.heaps(), []);
});

test('switched off with nothing lying it is over at once, also before the first step', () => {
  const page = open();
  page.off();
  assert.equal(page.weather.over(), true);
  page.frame();
  assert.equal(page.weather.over(), true); assert.equal(page.weather.level(), 'still');
});

test('a stopped big snowfall clears on its own clock and is gone from a late page', () => {
  const page = open(APART, { wall: BIG });
  page.snow({ more: 8 });
  page.play(500);
  assert.equal(page.weather.counts().big, true);
  page.pass(4 * MINUTE);
  assert.ok(page.heaps().length);
  const ended = page.wall;
  page.weather.set({ kind: 'off', often: ASKED, started: BIG, ended, more: 0, bottom: true });
  page.play(SECOND + 33);
  assert.equal(page.weather.counts().flakes, 0);
  page.play(9 * SECOND);
  assert.deepEqual([page.weather.over(), page.heaps().length], [true, 0]);
  page.snow({ started: BIG, ended, more: 8, piles: 'fast' });
  page.frame();
  assert.deepEqual([hooks.weather.snows(), page.heaps().length], [false, 0]);
  page.weather.destroy();
  const late = open(APART, { wall: ended + 20 * SECOND });
  late.snow({ started: BIG, ended, more: 8 });
  late.frame();
  assert.deepEqual([hooks.weather.snows(), late.heaps().length], [false, 0]);
  late.snow({ ended, started: late.wall });
  late.play(2 * SECOND);
  assert.equal(hooks.weather.snows(), true);
  late.weather.destroy();
});

test('switched on again while it is cleared away, it goes on with what still lies', () => {
  const page = open();
  page.snow(); page.pass(4 * MINUTE); page.play(SECOND);
  const full = sum(page.tall(FLOOR));
  page.off(); page.play(2 * SECOND);
  const left = sum(page.tall(FLOOR));
  assert.ok(left > 0 && left < full);
  page.snow(); page.play(2 * SECOND);
  assert.equal(page.weather.over(), false);
  assert.ok(flakes(page));
  assert.ok(sum(page.tall(FLOOR)) >= 0.9 * left, `${sum(page.tall(FLOOR))} of ${left}`);
});

test('another size of the page or of the companions begins again, with what fell since the shower began', () => {
  const page = open({ a: [100, 300, 400, 700], b: [1200, 400, 1500, 750] });
  page.snow(); page.pass(4 * MINUTE);
  const lay = sum(page.tall(FLOOR));
  env.S = 5; page.frame();
  assert.equal(new Set(page.heaps().map(one => one.at(-1))).size, 3, 'on every edge');
  page.play(2 * SECOND);
  assert.ok(flakes(page), 'it still snows');
  env.S = S; page.frame();
  assert.ok(Math.abs(sum(page.tall(FLOOR)) - lay) < 0.25 * lay, `${sum(page.tall(FLOOR))} units, before it ${lay}`);
  // After it as well, as long as that lies there; and then there is nothing to begin with.
  page.pass(6 * MINUTE); env.S = 5; page.frame(); env.S = S; page.frame();
  assert.ok(!flakes(page) && sum(page.tall(FLOOR)) > 0.4 * lay, `${sum(page.tall(FLOOR))} units after the shower`);
  page.pass(60 * MINUTE); env.S = 5; page.frame();
  assert.deepEqual(page.heaps(), []);
});

// ---------- a shower as if it had begun a while ago, whose snow settles in a moment ----------
const AGO = 150 * SECOND, { lasts } = SNOW_WEATHER.settling;
// How high it lies right now, on each column of every edge of the page.
const lies = () => world.discoverLedges().filter(({ id }) => id === 'floor' || id.endsWith(':top')).flatMap(ledge => {
  const { x1, x2 } = ledge.geom();
  return Array.from({ length: Math.floor((x2 - x1) / S) }, (_, c) => hooks.weather.depthAt(ledge, x1 + (c + 0.5) * S));
});
const asIfSince = (page, started, settles = true) => { page.weather.set({ kind: 'snow', often: ASKED, started, bottom: true }, { settles }); };
// (As the runtime tells of it: the rest of the choice stays.)
const goesOff = page => page.weather.set({ kind: 'off', often: ASKED, started: NOON, bottom: true });
const furthest = (a, b) => a.reduce((most, units, c) => Math.max(most, Math.abs(units - b[c])), 0);
// The ways to such a shower: the first word of any weather; a frame or some after it was switched on, with the first of its own snow there already; and switched on once more.
const WAYS = {
  'with the first word': () => open(),
  'in the frame after it was switched on': () => { const page = open(); page.snow(); page.frame(); return page; },
  'some frames after it was switched on': () => { const page = open(); page.snow(); page.play(700); assert.ok(sum(lies()) > 0); return page; },
  'switched on again': () => { const page = open(); page.snow(); page.pass(MINUTE); goesOff(page); page.play(11 * SECOND); assert.equal(page.weather.over(), true); return page; },
};
// What the same page has where all of it lies there at once.
const atOnce = way => { const page = WAYS[way](); asIfSince(page, page.wall - AGO, false); page.frame(); const first = lies(); page.play(lasts); const last = lies(); page.weather.destroy(); return { first, last }; };

for (const way of Object.keys(WAYS)) test(`a shower as if it had begun ${AGO / SECOND} seconds ago settles within 1.8 seconds, evenly, and then lies as it does where it is there at once: ${way}`, () => {
  const { first, last } = atOnce(way), page = WAYS[way]();
  asIfSince(page, page.wall - AGO); page.frame();
  let was = lies(), biggest = 0;
  assert.ok(sum(was) < 0.1 * sum(first), `${sum(was)} units: hardly any lies there at first`);
  const sums = [sum(was)], drawn = page.weather.counts().strips;
  for (let t = 0; t < lasts; t += 33) {
    assert.equal(page.weather.level(), 'active');
    page.frame();
    const now = lies();
    biggest = Math.max(biggest, furthest(now, was)); sums.push(sum(now)); was = now;
  }
  assert.equal(page.weather.level(), 'drift', 'it is over');
  assert.ok(biggest < 1.5, `${biggest} units from one frame to the next`);
  assert.ok(sums.every((units, i) => !i || units >= sums[i - 1] - 1e-6), 'it only gets more');
  const half = sums[sums.length >> 1];
  assert.ok(half > 0.2 * sum(last) && half < 0.8 * sum(last), `${half} of ${sum(last)} half way`);
  assert.ok(page.weather.counts().strips - drawn > 20, 'and all of that is drawn');
  assert.ok(furthest(was, last) < 0.5, `${furthest(was, last)} units more or less than at once`);
});

// How many flakes can be seen in the air, how strongly the clearest is drawn, and in how many of eight strips of the page, one below the other, there are at least two.
const inTheAir = page => {
  const all = page.air().filter(one => one[6] === colors.under), rows = new Array(8).fill(0);
  for (const [, , y] of all) if (y >= 0 && y < H) rows[Math.floor(y / H * 8)]++;
  return { n: all.length, bright: bright(page), rows: rows.filter(k => k > 1).length };
};
for (const [how, begins] of Object.entries({
  'on a page without any snow': () => open({}),
  'in a shower that has only just begun by itself, whose first flakes come in from the top': () => {
    const page = open({}, { wall: nextOften() - SECOND });
    page.weather.set({ kind: 'snow', often: 'often', started: 0, bottom: true }); page.play(3 * SECOND);
    assert.ok(inTheAir(page).rows < 5);
    return page;
  },
  'with less motion': () => { calmPage = true; return open({}); },
})) test(`the flakes of such a shower are all over the page within 0.2 seconds, as many as in the middle of one: ${how}`, () => {
  const page = begins(), often = how.startsWith('in a shower') ? 'often' : ASKED, first = page.wall;
  page.weather.set({ kind: 'snow', often, started: first - AGO, bottom: true }, { settles: true });
  let was = often === ASKED ? 0 : 1;
  for (let t = 0; t < 230; t += 33) { page.frame(); const { bright: now } = inTheAir(page); assert.ok(now >= was && now - was < 0.3, `${was} and then ${now}`); was = now; }
  const soon = inTheAir(page);
  // (In the middle of it: now and then over a quarter of a minute.)
  page.play(5 * SECOND, 100);
  let sum = 0;
  for (let k = 0; k < 30; k++) { page.play(500, 100); sum += inTheAir(page).n; }
  assert.ok(soon.bright > 0.95, `${soon.bright}`);
  assert.ok(soon.n > 0.8 * sum / 30, `${soon.n} of ${sum / 30}`);
  if (!calmPage) assert.equal(soon.rows, 8);
});
test('those of one that begins now appear as softly as ever, and nowhere else than ever', () => {
  const place = page => page.air().filter(one => one[6] === colors.under).map(one => one.slice(0, 5));
  const page = open({}); page.snow(); page.frame(); page.play(200);
  assert.ok(bright(page) > 0.1 && bright(page) < 0.35, `${bright(page)}`);
  const its = place(page); page.play(SECOND); assert.equal(bright(page), 1);
  page.weather.destroy();
  const other = open({}); asIfSince(other, other.wall); other.weather.set({ kind: 'snow', often: ASKED, started: other.wall, bottom: true }); other.frame(); other.play(200);
  assert.equal(place(other).length, its.length);
});

test('without a word that it is to settle, all of such a shower lies there with the next frame: on a page that opens in the middle of it, later from off to on, and where another page asked for it', () => {
  for (const way of Object.keys(WAYS)) {
    const page = WAYS[way]();
    page.weather.set({ kind: 'snow', often: ASKED, started: page.wall - AGO, bottom: true }); page.frame();
    const first = sum(lies());
    assert.ok(first > 850 && page.heaps().length === 3, `${way}: ${first} units`);
    assert.equal(page.weather.level(), 'drift', way);
    page.play(lasts);
    assert.ok(sum(lies()) < 1.05 * first, way);
    page.weather.destroy();
  }
});

test('one of now, or of a moment ago, settles as ever, whatever is said', () => {
  for (const ago of [0, SECOND]) {
    const page = open();
    asIfSince(page, page.wall - ago); page.frame();
    assert.equal(page.weather.level(), 'drift');
    page.play(lasts);
    assert.ok(sum(lies()) < 60, `${sum(lies())} units`);
    page.weather.destroy();
  }
});

test('where snow lies from before it only gets more, on every edge', () => {
  for (const dry of [0, 2 * MINUTE]) {
    const page = open();
    page.snow(); page.pass(2 * MINUTE);
    if (dry) page.pass(4 * MINUTE);
    const edges = () => { const all = lies(); return [all.slice(0, 148), all.slice(148, 321), all.slice(321)].map(sum); };
    page.frame();
    let was = edges();
    const before = was;
    asIfSince(page, page.wall - AGO);
    for (let t = 0; t < lasts + 100; t += 33) { page.frame(); const now = edges(); assert.ok(now.every((units, i) => units >= was[i] - 1e-6), `${was} and then ${now}`); was = now; }
    assert.ok(sum(was) > 1.05 * sum(before), `${before} and then ${was}`);
    page.weather.destroy();
  }
});

test('with less motion, or where everything is held still, all of it lies there at once, also when that comes in the middle', () => {
  const all = atOnce('with the first word').first;
  for (const [why, begins] of [['less motion', () => { calmPage = true; }], ['held still', () => holdIdle(true)], ['a gap', page => page.pass(3 * SECOND, 3 * SECOND)]]) for (const after of why === 'a gap' ? [600] : [0, 600]) {
    const page = open();
    if (!after) begins(page);
    asIfSince(page, page.wall - AGO); page.frame();
    if (after) { page.play(after); assert.ok(sum(lies()) < 0.5 * sum(all)); begins(page); page.frame(); }
    assert.ok(sum(lies()) > 0.98 * sum(all), `${why} after ${after}: ${sum(lies())} of ${sum(all)} units`);
    assert.notEqual(page.weather.level(), 'active', why);
    page.weather.destroy(); calmPage = false; holdIdle(false);
  }
});

test('switched off in the middle of that it is cleared away like any snow, and what hadn\'t settled never comes', () => {
  const page = open();
  asIfSince(page, page.wall - AGO); page.play(1100);
  goesOff(page);
  let was = sum(lies());
  assert.equal(was, 0, 'nobody hears of any');
  const drawn = () => sum([A[1], B[1], FLOOR].flatMap(y => page.tall(y)));
  page.frame();
  assert.ok((was = drawn()) > 100);
  for (let t = 0; t < 10 * SECOND; t += 33) { page.frame(); const now = drawn(); assert.ok(now <= was, `${was} and then ${now}`); if (t < SECOND) assert.ok(now > 0); was = now; }
  assert.deepEqual([was, page.weather.over()], [0, true]);
  // On again, it begins with nothing.
  page.snow({ started: page.wall }); page.play(500);
  assert.ok(sum(lies()) < 40); assert.equal(page.weather.level(), 'drift');
});

test('stopping while the start is still settling clears the snow that has arrived', () => {
  const page = open(), started = page.wall - AGO;
  asIfSince(page, started);
  page.play(700);
  assert.ok(page.heaps().length);
  const ended = page.wall;
  page.weather.set({ kind: 'off', often: ASKED, started, ended, bottom: true });
  page.play(11 * SECOND);
  page.snow({ started, ended });
  page.frame();
  assert.deepEqual([hooks.weather.snows(), page.heaps().length], [false, 0]);
  page.weather.destroy();
});

// Switched off and, while the snow still goes, on again. How many units lie on each of the three edges.
const onEach = () => { const all = lies(); return [all.slice(0, 148), all.slice(148, 321), all.slice(321)].map(sum); };
// The same shower on a page that begins at that moment.
const onNewPage = (wall, started, settles) => { const page = open(APART, { wall }); asIfSince(page, started, settles); page.play(lasts + 33); const its = onEach(); page.weather.destroy(); return its; };
// So long frame by frame: by how much any column got higher or lower from one to the next (`most`), and whether it was settling after the first (`settles`).
const watched = (page, ms) => {
  let was = [A[1], B[1], FLOOR].flatMap(y => page.tall(y)), most = 0, settles = null;
  for (let t = 0; t < ms; t += 33) { page.frame(); settles ??= page.weather.level() === 'active'; const now = [A[1], B[1], FLOOR].flatMap(y => page.tall(y)); most = Math.max(most, furthest(now, was)); was = now; }
  return { most, settles };
};
const AGAIN = {
  'at once as if since a while ago': page => { asIfSince(page, page.wall - AGO); return [page.wall - AGO, 0]; },
  'and some frames later as if since a while ago': page => { page.snow(); const { most } = watched(page, 200); asIfSince(page, page.wall - AGO); return [page.wall - AGO, most]; },
  'as if since a while ago, and all of that once more': (page, off) => { asIfSince(page, page.wall - AGO); page.play(900); goesOff(page); page.play(off); asIfSince(page, page.wall - AGO); return [page.wall - AGO, 0]; },
  'with the shower it had, and no word that it is to settle': (page, off, started) => { asIfSince(page, started, false); return [started, 0]; },
};
for (const how of Object.keys(AGAIN)) test(`switched off and on again while the snow still goes, ${how}: within 1.8 seconds no less lies on any edge than on a page that begins at that moment, and nothing jumps`, () => {
  for (const before of [20 * SECOND, 2 * MINUTE]) for (const off of [1, 3, 6, 9].map(seconds => seconds * SECOND)) {
    const page = open(), first = page.wall - AGO;
    asIfSince(page, first); page.play(lasts + 33); page.pass(before); page.play(SECOND);
    goesOff(page); page.play(off);
    const lay = [A[1], B[1], FLOOR].some(y => page.tall(y).some(Boolean)), [started, moved] = AGAIN[how](page, off, first), wall = page.wall, { most, settles } = watched(page, lasts + 33), now = onEach();
    page.weather.destroy();
    const least = onNewPage(wall, started, settles), which = `${off / SECOND} s off after ${before / SECOND}`;
    assert.ok(sum(least) > 700, which);
    now.forEach((units, i) => assert.ok(units > 0.99 * least[i] - 0.5, `${which}: ${now} units, on a new page ${least}`));
    // (Where nothing lies any more, and nobody said that it is to settle, it lies there with the next frame, as on a page that opens.)
    assert.ok(settles || (!lay && how === Object.keys(AGAIN).at(-1)), which);
    if (settles) assert.ok(Math.max(moved, most) <= 1.75, `${which}: ${Math.max(moved, most)} units from one frame to the next`);
  }
});

test('off and on again before anybody saw it go: no more lies there than did, or than on a page that begins then', () => {
  for (const ago of [MINUTE, AGO]) for (const off of [0, 100, 240]) {
    const page = open();
    asIfSince(page, page.wall - ago); page.play(lasts + 33); page.play(SECOND);
    const before = sum(onEach());
    goesOff(page); page.play(off);
    const { wall } = page;
    asIfSince(page, wall - ago); page.play(lasts + 33);
    const now = sum(onEach());
    page.weather.destroy();
    const its = sum(onNewPage(wall, wall - ago, true));
    assert.ok(now < 1.2 * Math.max(before, its), `${ago / SECOND} s, off for ${off} ms: ${before} and then ${now} units, on a new page ${its}`);
  }
});

// What a window covered while it snowed is bare once that window goes under a dry sky (tools/weather-dry.test.mjs). With the next snow it is an edge like any other. (The window reaches up to the top of the screen: none lies on it, to fall when it goes.)
for (const [what, l, r] of [['all of an edge', 100, 700], ['a part of an edge', 380, 480]]) for (const how of ['in a moment', 'with less motion, at once']) for (const [when, goes, dry] of [
  ['after minutes of a dry sky', page => page.pass(6 * MINUTE), SECOND], ['while the snow of before still went, switched off', page => { goesOff(page); page.play(2 * SECOND); }, 100],
]) test(`${what} was behind a window in the last shower, and out in the open ${when}: of one asked for as if since a while ago it gets as much as any, ${how}`, () => {
  calmPage = how.startsWith('with less');
  const [from, to] = [l, r].map(x => Math.max(0, Math.round((x - A[0] - 4) / S))), covered = () => { const its = lies().slice(0, 148).slice(from, to); return sum(its) / its.length; };
  const page = open({ a: A, b: B, front: [l, 0, r, 600] });
  asIfSince(page, page.wall - AGO); page.play(lasts + 33); page.play(SECOND);
  goes(page); page.see(APART); page.play(dry);
  assert.ok(covered() < 0.01, `${covered()} units on average there before it snows again`);
  const { wall } = page;
  asIfSince(page, wall - AGO); page.play(lasts + 33);
  const now = covered(), all = onEach()[0];
  page.weather.destroy();
  const [its] = onNewPage(wall, wall - AGO, true);
  // (More of it comes to lie than the thin layer that is blown in under a window. Where some lay beside it, the hills are where they were, and what lay there is still there.)
  assert.ok(now > 1.5, `${now} units on average`);
  if (what.startsWith('all') || dry < SECOND) assert.ok(Math.abs(all - its) < 0.02 * its, `${all} units, on a new page ${its}`);
});

test('of the same shower no more lies after that than if it had never been switched off', () => {
  for (const off of [0, 0.1, 1, 3, 6]) {
    const page = open(), started = page.wall - AGO;
    asIfSince(page, started); page.play(lasts); page.pass(20 * SECOND);
    goesOff(page); page.play(off * SECOND);
    const wall = page.wall;
    asIfSince(page, started, false); page.play(lasts + 33);
    const now = sum(onEach());
    page.weather.destroy();
    const its = sum(onNewPage(wall, started, false));
    assert.ok(Math.abs(now - its) < 0.02 * its, `after ${off} s ${now} units, else ${its}`);
  }
});

test('with less motion all of that is there with the next frame, and switched off in the middle of it what hadn\'t come by then never does', () => {
  const page = open();
  asIfSince(page, page.wall - AGO); page.play(lasts + 33);
  const full = sum(lies());
  goesOff(page); page.play(4 * SECOND);
  const drawn = () => sum([A[1], B[1], FLOOR].flatMap(y => page.tall(y))), left = drawn();
  assert.ok(left > 0 && left < 0.5 * full);
  asIfSince(page, page.wall - AGO); page.play(600);
  const middle = sum(lies());
  assert.ok(middle < 0.6 * full);
  goesOff(page); page.frame(); page.frame();
  assert.ok(drawn() < middle + 20);
  page.snow(); page.play(SECOND);
  assert.ok(sum(lies()) < middle + 20, 'it goes on with what still lies');
  goesOff(page); page.play(SECOND);
  calmPage = true;
  asIfSince(page, page.wall - AGO); page.frame();
  assert.ok(sum(lies()) > 700); assert.notEqual(page.weather.level(), 'active');
});

test('another size in the middle of that begins with all of it, and another choice changes nothing', () => {
  const all = atOnce('with the first word').first, page = open();
  asIfSince(page, page.wall - AGO); page.play(600);
  env.S = 5; page.frame(); env.S = S;
  assert.equal(page.weather.level(), 'drift'); assert.equal(page.heaps().length, 3);
  page.frame();
  assert.ok(sum(lies()) > 0.95 * sum(all));
  page.weather.destroy();
  // (The host's own word for what it was told comes back to it, or the person asks for more showers.)
  const other = open();
  asIfSince(other, other.wall - AGO); other.play(600);
  const middle = sum(lies());
  other.weather.set({ kind: 'snow', often: ASKED, started: NOON - AGO, bottom: true }); other.frame();
  assert.equal(other.weather.level(), 'active');
  assert.ok(sum(lies()) < 1.3 * middle, 'it goes on settling');
  other.play(lasts);
  assert.ok(sum(lies()) > 0.98 * sum(all) && sum(lies()) < 1.05 * sum(all));
});

test('who treads on it, takes some or puts some down in the middle of that finds what lies there then', () => {
  const page = open(APART, { cast: [someone('a'), someone('b', 1100, B[1])] });
  asIfSince(page, page.wall - AGO); page.play(1000);
  const ledge = world.discoverLedges().find(({ id }) => id === 'a:top'), x = 420, lay = hooks.weather.depthAt(ledge, x);
  assert.ok(lay > 0.5);
  assert.equal(hooks.weather.take(ledge, x, 0.5), 0.5);
  assert.ok(Math.abs(hooks.weather.depthAt(ledge, x) - lay + 0.5) < 1e-9);
  assert.ok(hooks.weather.put(ledge, x, 1) > 0.9);
  for (const me of page.cast) me.x += 60;
  page.play(1000);
  assert.ok(hooks.weather.depthAt(ledge, x) > lay);
  assert.deepEqual(page.errors, []);
});

test('the frames of that moment are not taken for a page that is slow', () => {
  const page = open(APART, { busy: 40 });
  asIfSince(page, page.wall - AGO); page.play(lasts);
  page.busy = 1; page.play(5 * SECOND);
  assert.ok(many(page) > 50, `${many(page)} flakes`);
});

test('destroy gives everything back, also a second time, and leaves what isn\'t its own', () => {
  const page = open();
  page.snow(); page.play(SECOND);
  assert.equal(typeof hooks.weather.notice, 'function');
  page.weather.destroy();
  assert.equal(hooks.weather, undefined);
  page.weather.destroy();
  assert.equal(page.weather.level(), 'still');
  const next = open();
  page.weather.destroy();
  assert.ok(hooks.weather, 'the next one\'s stay');
  next.weather.destroy();
});

// ---------- the companions ----------
const napper = (id, more = {}) => ({ ...someone(id), napping: true, sleeping: true, ...more });

test('the first flakes wake one that naps, once in a shower', () => {
  const page = open(APART, { cast: [napper('a'), napper('b')], idle: 2 * MINUTE });
  page.frame();
  page.snow(); page.play(SECOND);
  const woken = () => page.cast.filter(me => me.wakeRequest).map(me => me.design.id);
  assert.equal(woken().length, 1);
  for (const me of page.cast) delete me.wakeRequest;
  page.play(20 * SECOND);
  page.snow(); page.play(5 * SECOND);                      // (asked for again while it snows: the same snowfall)
  assert.deepEqual(woken(), []);
  page.pass(6 * MINUTE); page.snow(); page.play(SECOND);
  assert.equal(woken().length, 1, 'the next one');
});

test('a shower that begins by itself is told of once a flake can be seen, not while they are all above the page or the top of the screen', () => {
  let t = NOON;
  while (!shower(t, 'often', 0) || shower(t - SECOND, 'often', 0)) t += SECOND;
  for (const ceiling of [0, 60]) {
    let hidden = 0;
    for (const seed of ['one', 'two', 'three', 'four', 'five']) {
      const page = open({}, { wall: t - SECOND, cast: [napper('a')], ceiling }), watcher = someone('b');
      Math.random = randomFrom(seedOf(seed));
      page.weather.set({ kind: 'snow', often: 'often', started: 0, bottom: true });
      for (let i = 0, told = false; !told; i++) {
        page.frame(); told = hooks.weather.falling();
        const lowest = Math.max(-H, ...page.air().filter(one => one[5] > 0 && one[6] !== colors.under).map(([, , y]) => y)), what = `frame ${i}, the screen from ${ceiling}, the lowest flake at ${lowest}`;
        assert.ok(told ? lowest >= ceiling : lowest < ceiling + 1.5 * S, what);      // (a large one reaches a little below the place where it is)
        assert.equal(page.cast[0].wakeRequest === true, told, what);
        if (!told) { assert.equal(hooks.weather.notice(watcher), null); if (page.weather.level() === 'drift') hidden++; }
      }
      page.weather.destroy();
    }
    if (ceiling) assert.ok(hidden > 5, `${hidden} frames with flakes in the air that nobody can see`);      // (there are so many that one is right at the top of the page)
  }
});

test('flakes behind a window are not seen: who naps sleeps on, and noticing begins when it is out of the way', () => {
  const { flakes: rules } = SNOW_WEATHER, { sizes } = rules;
  rules.sizes = [{ ...sizes[0], share: 1, far: true }];    // (all of them behind the windows)
  try {
    const page = open({ all: [0, 0, W, H], small: [100, 500, 400, 700] }, { cast: [napper('a')] }), others = ['b', 'c', 'd', 'e'].map(id => someone(id));
    page.snow();
    for (let s = 0; s < 70; s++) {
      page.play(SECOND);
      assert.equal(page.weather.level(), 'drift');
      assert.deepEqual([hooks.weather.falling(), page.cast[0].wakeRequest, hooks.weather.notice(others[0])], [false, undefined, null], `after ${s} seconds`);
    }
    page.see({}); page.frame();
    assert.deepEqual([hooks.weather.falling(), page.cast[0].wakeRequest], [true, true]);
    const early = others.filter(me => hooks.weather.notice(me)).length;
    page.play(20 * SECOND);
    assert.deepEqual([early, others.filter(me => hooks.weather.notice(me)).length], [0, 4], 'each at a moment of its own from then on');
  } finally { rules.sizes = sizes; }
});

test('where windows leave nothing to see of it, it snows no flakes, asks for no frames and nothing comes down; it does once there is something to see', () => {
  const all = { 'one window over everything': { full: [0, 0, W, H] }, 'under a menu bar and over a Dock': { full: [0, 0, W, FLOOR + 6] }, 'two side by side, nearly': { left: [0, 0, W / 2 - 4, H], right: [W / 2 + 4, 0, W, H] },
    'with one behind it': { behind: A, full: [0, 0, W, H] } };
  for (const [what, windows] of Object.entries(all)) {
    // One that begins by itself: from its first moment on.
    const t = shower(NOON, 'often', 0)?.start ?? nextOften(), page = open(windows, { wall: t - SECOND });
    page.weather.set({ kind: 'snow', often: 'often', started: 0, bottom: true });
    for (let s = 0; s < 60; s++) { page.play(SECOND, 100); assert.deepEqual([many(page), page.weather.level(), page.heaps().length], [0, 'still', 0], `${what}, after ${s} s`); }
    assert.equal(hooks.weather.snows(), true, 'by the clock it snows');
    // Another place to land in front of it, or some sky: there they are, at once.
    page.see({ ...windows, small: [100, 500, 400, 700] }); page.play(3 * SECOND, 100);
    assert.ok(many(page) > 20 && page.weather.level() === 'drift', `${what}, with one in front: ${many(page)}`);
    page.see(windows); page.play(5 * SECOND, 100);
    assert.deepEqual([many(page), page.weather.level()], [0, 'still'], `${what}, without it again`);
    page.see(APART); page.play(20 * SECOND, 100);
    assert.ok(many(page) > 20 && sum(page.tall(A[1])) > 5, `${what}, with sky`);
    page.weather.destroy();
  }
  // One somebody asks for is seen, for its first moments.
  const page = open({ full: [0, 0, W, H] });
  page.snow(); page.play(5 * SECOND, 100);
  assert.ok(flakes(page) > 0, `${flakes(page)}`);
  page.play(20 * SECOND, 100);
  assert.deepEqual([many(page), page.weather.level(), page.heaps().length], [0, 'still', 0]);
  // And so is the next one, asked for while that one still falls.
  page.snow(); page.play(5 * SECOND, 100);
  assert.ok(flakes(page) > 0, `the second time: ${flakes(page)}`);
  // And one that is asked for as if it had begun a while ago: its first moments are those after somebody asked. Whoever only hears of it has none.
  for (const settles of [true, false]) {
    page.play(20 * SECOND, 100);
    assert.equal(many(page), 0);
    asIfSince(page, page.wall - AGO - (settles ? 0 : 7), settles); page.play(5 * SECOND, 100);
    assert.equal(flakes(page) > 0, settles, `asked for here: ${settles}, ${flakes(page)}`);
  }
});
test('a window that comes and covers the whole page takes the flakes with it at once, also just after somebody asked for them', () => {
  const full = { full: [0, 0, W, H] };
  for (const [what, after] of [['in the first moments', 5 * SECOND], ['later', 30 * SECOND]]) {
    const page = open(APART);
    page.snow(); page.play(after, 100);
    assert.ok(flakes(page) > 0, `${what}: ${flakes(page)} before`);
    page.see(full); page.frame(); page.frame();
    assert.equal(flakes(page), 0, `${what}: none over it`);
    for (let s = 0; s < 20; s++) { page.play(SECOND, 100); assert.equal(flakes(page), 0, `${what}: nor ${s + 1} s later`); }
    // Another one of that size, then back to where there is sky.
    page.see({ other: [0, 0, W, H] }); page.play(SECOND, 100);
    assert.equal(flakes(page), 0, `${what}: nor over another one`);
    page.see(APART); page.play(3 * SECOND, 100);
    assert.ok(flakes(page) > 0, `${what}: there again`);
    // Asked for while it is there already: that one is seen, as an answer.
    page.see(full); page.play(20 * SECOND, 100);
    page.snow(); page.play(5 * SECOND, 100);
    assert.ok(flakes(page) > 0, `${what}: asked for over it`);
    page.weather.destroy();
  }
});
test('also when the page was still for a while in between; but not when something small in front of one that was there already goes', () => {
  const full = { full: [0, 0, W, H] };
  const page = open(APART);
  page.snow(); page.play(5 * SECOND, 100);
  assert.ok(flakes(page) > 0);
  page.see(full); page.frame(2200);
  for (let s = 0; s < 20; s++) { page.play(SECOND, 100); assert.equal(flakes(page), 0, `${s + 1} s later`); }
  page.snow(); page.play(3 * SECOND, 100);
  assert.ok(flakes(page) > 0, 'asked for over it');
  page.see({ ...full, dialog: [600, 300, 1000, 500] }); page.play(2 * SECOND, 100);
  page.see(full); page.frame(); page.frame();
  assert.ok(flakes(page) > 0, 'the dialog is gone, the snow goes on');
  page.weather.destroy();
});
// A window that covers the whole page, with one behind it; and a small one in front of that.
const FULL = { behind: A, full: [0, 0, W, H] }, DIALOG = { dialog: [600, 300, 1000, 500] };
test('in front of a window that covers the whole page it snows once that is switched on: as many flakes as where there is none, also with a small one in front of it', () => {
  const falls = (windows, more) => {
    const page = open(windows); let drawn = 0;
    page.snow({ bottom: false, ...more }); page.play(40 * SECOND, 100);
    for (let i = 0; i < 50; i++) { page.play(200, 100); drawn += flakes(page) / 50; }
    const level = page.weather.level(), hears = hooks.weather.falling(), lies = page.heaps().length;
    page.weather.destroy();
    return { drawn, level, hears, lies };
  };
  const bare = falls({}), off = falls(FULL), on = falls(FULL, { overFull: true });
  assert.deepEqual([off.drawn, off.level, off.hears, off.lies], [0, 'still', false, 0]);
  assert.ok(bare.drawn > 50 && Math.abs(on.drawn - bare.drawn) < 0.05 * bare.drawn, `${on.drawn} a frame, without any window ${bare.drawn}`);
  assert.deepEqual([on.level, on.hears, on.lies], ['drift', true, 0]);
  const alone = falls(DIALOG), thin = falls({ ...FULL, ...DIALOG }), before = falls({ ...FULL, ...DIALOG }, { overFull: true });
  assert.ok(Math.abs(before.drawn - alone.drawn) < 0.1 * alone.drawn, `${before.drawn} a frame, without the large one ${alone.drawn}`);
  assert.ok(thin.drawn < 0.3 * alone.drawn, `${thin.drawn} a frame when it is off`);
  assert.equal(before.lies, 1, 'and it lies on the small one only');
});

test('that is switched on and off in the middle of a snowfall, and no window has to move for it', () => {
  const page = open(FULL), started = page.wall;
  const falls = () => [many(page) > 20, page.weather.level()];
  page.snow({ started, bottom: false }); page.play(25 * SECOND, 100);
  assert.deepEqual(falls(), [false, 'still']);
  page.snow({ started, bottom: false, overFull: true }); page.play(5 * SECOND, 100);
  assert.deepEqual(falls(), [true, 'drift']);
  page.snow({ started, bottom: false }); page.play(5 * SECOND, 100);
  assert.deepEqual([many(page), page.weather.level()], [0, 'still']);
});

test('in front of such a window it settles at the bottom of the screen only with both switches on, and lies no higher there than before any window', () => {
  for (const [bottom, overFull] of [[true, true], [false, true], [true, false]]) {
    const page = open(FULL);
    page.snow({ bottom, overFull }); page.pass(5 * MINUTE);
    const most = Math.max(...page.tall(FLOOR)), what = `up to ${most} units, at the bottom: ${bottom}, over full-screen windows: ${overFull}`;
    if (bottom && overFull) assert.ok(most >= 1 && most <= heights.under + 0.5, what); else assert.equal(most, 0, what);
    page.weather.destroy();
  }
});
function nextOften() { for (let wall = NOON; ; wall += MINUTE) { const next = shower(wall, 'often', 0); if (next) return next.start; } }

test('nobody is woken when nobody was there for 5 minutes, or where no flakes are drawn, nor one that is awake or sleeps in a way of its own', () => {
  for (const [change, why, how] of [[{ idle: 5 * MINUTE }, 'nobody there'], [{ saving: true }, 'no flakes'], [{}, 'awake', { sleeping: false }], [{}, 'no nap', { napping: false }]]) {
    const page = open(APART, { cast: [napper('a', how)] });
    Object.assign(page, change);
    page.snow(); page.play(3 * SECOND);
    assert.equal(page.cast[0].wakeRequest, undefined, why);
    page.weather.destroy();
  }
});

test('each notices the snow once in a shower, at a moment of its own within 20 seconds and not after a minute', () => {
  const cast = ['a', 'b', 'c', 'd', 'e', 'f'].map(id => someone(id)), page = open(APART, { cast });
  const { notice } = hooks.weather, at = new Map();
  page.frame();
  assert.equal(notice(cast[0]), null, 'no snow');
  page.snow();
  for (let t = 0; t <= 21 * SECOND; t += 100) {
    page.play(100, 100);
    for (const me of cast.slice(0, 5)) { const script = notice(me); if (script) { assert.equal(typeof script, 'function'); assert.ok(!at.has(me), 'once'); at.set(me, t); } }
  }
  assert.equal(at.size, 5);
  assert.ok(new Set(at.values()).size >= 4, `not all together: ${[...at.values()]}`);
  page.play(40 * SECOND, 100);
  assert.equal(notice(cast[5]), null, 'too late');
  page.pass(6 * MINUTE); page.snow(); page.play(20 * SECOND);
  assert.ok(cast.every(me => notice(me)), 'all of them in the next one');
  page.weather.destroy();
  const bare = open(APART, { cast, saving: true });
  bare.snow(); bare.play(25 * SECOND);
  assert.equal(hooks.weather.notice(cast[0]), null, 'no flake to notice');
});

test('where it snows always each notices it again every hour; that wakes nobody, and the flakes fall on as they did', () => {
  const cast = ['a', 'b', 'c', 'd'].map(id => someone(id)), page = open(APART, { cast }), noticed = () => cast.filter(me => hooks.weather.notice(me)).length;
  page.frame();
  page.snow({ often: 'always' }); page.play(20 * SECOND);
  assert.equal(noticed(), 4);
  page.pass(59 * MINUTE + 30 * SECOND - (page.wall - NOON)); page.play(20 * SECOND);
  assert.equal(noticed(), 0, 'at most once within the hour');
  cast.push(napper('e'));
  const wakes = [];
  let before = many(page), jump = 0;
  for (let t = 0; t < 40 * SECOND; t += 33) { page.frame(33); jump = Math.max(jump, Math.abs(many(page) - before)); before = many(page); if (page.cast[4].wakeRequest) wakes.push(t); }
  assert.ok(page.wall > NOON + 60 * MINUTE + 20 * SECOND);
  assert.equal(noticed(), 5);
  assert.deepEqual([wakes, jump < before / 8], [[], true], `${jump} of ${before} flakes at once`);
});

test('what it does then is catch a flake (moves.js), and an error in that is told to the host', async () => {
  const me = someone('a'), page = open(APART, { cast: [me] });
  page.snow(); page.play(20 * SECOND);
  const looked = [];
  await hooks.weather.notice(me)({ get me() { looked.push('me'); throw new Error('broken'); } });
  assert.deepEqual(looked, ['me']);
  assert.deepEqual(page.errors.map(e => e.message), ['broken']);
});

// ---------- what it costs ----------
test('a flake of a big snowfall costs a page no more to draw than one of an ordinary shower', () => {
  const each = wall => { const page = open(APART, { wall }); let drawn = 0, n = 0; page.snow(); page.play(60 * SECOND, 100); for (let i = 0; i < 200; i++) { page.play(100, 100); drawn += page.air().length; n += flakes(page); } page.weather.destroy(); return { drawn: drawn / 200, per: drawn / n }; };
  const ordinary = each(NOON), big = each(BIG);
  assert.ok(big.per < 1.1 * ordinary.per && big.drawn < 2.1 * ordinary.drawn, `${big.drawn} drawings a frame, else ${ordinary.drawn}; ${big.per} a flake, else ${ordinary.per}`);
});
test('while snow only lies nothing is made that has to be cleaned up', () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc'), page = open(APART, { cast: [someone('bit')] });
  page.snow({ more: 2 }); page.pass(5 * MINUTE); page.play(20 * SECOND);
  assert.equal(page.weather.level(), 'still');
  page.ctx.keeps = false;
  Object.assign(page.ctx, { save() {}, restore() {}, fillRect() {}, drawImage() {}, beginPath() {}, moveTo() {}, lineTo() {}, clip() {} });    // (what it writes down isn't the weather's)
  const { weather } = page, quiet = frames => { for (let i = 0; i < frames; i++) { weather.step(at); weather.drawBehind(at); weather.drawFeet(at); weather.drawFront(at); } };
  const at = 1e6;                                          // (always the same moment: no number is made for it)
  quiet(20000);
  // (The least of several tries: the compiler takes some now and then. What stays is a few times of day: 130 to 144 bytes, from one run to the next. An empty list more in every frame is about 30.
  // Round the feet of whoever stands there goes a soft line, whose heights are no whole numbers: 16 bytes each here, where the canvas is one of ours, and none in the browsers that keep such numbers as they are.)
  let points = 0;
  Object.assign(page.ctx, { lineTo() { points++; } }); weather.drawFeet(at); Object.assign(page.ctx, { lineTo() {} });
  assert.ok(points > 0 && points < 60, `${points} points`);
  const most = 152 + 16 * points;
  let each = Infinity;
  for (let i = 0; i < 40 && each >= most; i++) { gc(); const before = process.memoryUsage().heapUsed; quiet(2000); each = Math.min(each, (process.memoryUsage().heapUsed - before) / 2000); }
  assert.ok(each < most, `${each.toFixed(0)} bytes a frame, ${points} points`);
});

test('it reads the world once a frame at most: what the runtime has just read is enough, also for a host that tells everything anew each time', () => {
  const page = open();
  page.snow(); page.pass(MINUTE); page.play(20 * SECOND);
  let asked = 0;
  world.initWorld({ snapshot: () => { asked++; return desk(APART); } });   // (as the preview does, which measures its windows and lines of text for it)
  asked = 0;
  page.play(60 * 33);
  assert.equal(asked, 60);
});

test('switched off and melted, it keeps no pictures of its heaps, whoever still holds on to it', async () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc'), page = open(APART, { cast: [someone('bit')] });
  page.snow(); page.pass(5 * MINUTE); page.play(SECOND);
  const pictures = page.heaps().map(([, , , , , , , , , , strip]) => new WeakRef(strip)), { weather } = page;
  assert.ok(pictures.length >= 3 && weather.lies(page.cast[0]), 'on both windows and at the bottom');
  page.off(); page.pass(MINUTE); page.play(SECOND);
  assert.ok(weather.over());
  weather.destroy();
  canvases.length = 0; page.layers = {}; page.ctx.log = [];  // (what this page wrote down isn't the weather's)
  await new Promise(done => setTimeout(done));
  gc();
  // (A companion that naps still has what it chose last, a trip into the snow, and with that the whole weather.)
  assert.equal(typeof weather.step, 'function');
  assert.equal(pictures.filter(picture => picture.deref()).length, 0);
});

test('a window that is gone is forgotten: nothing of the hundreds that come and go stays in memory', async () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc'), page = open(), parts = [];
  page.snow(); page.play(SECOND);
  let id = 0;
  world.initWorld({ snapshot: () => {
    const now = desk({ [`w${id}`]: A });
    for (const surface of now.surfaces) { surface.more = { of: surface.id }; parts.push(new WeakRef(surface.more)); }   // (whoever keeps the surface, or a copy of it, keeps this)
    return now;
  } });
  for (id = 1; id <= 300; id++) page.frame();
  await new Promise(done => setTimeout(done));             // (what a WeakRef was asked for in this turn stays until it is over)
  gc();
  const kept = parts.filter(part => part.deref()).length;
  assert.ok(kept < 10, `${kept} of ${parts.length} are still there`);
});
