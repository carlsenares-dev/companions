// The picture of the lying snow (engine/weather/heaps.js, snowpaint.js), in single pixels: its outline is one calm line without steps, at every size and on every canvas; it rises and sinks without
// jumping; whoever asks how high it is drawn hears what can be seen; and at rest nothing is drawn.   node --test tools/weather-smooth.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { lands, field as snow, SNOW, heaps, env, between, beginning, forSeeds, SECOND, MINUTE, ASKED } from './lib/snow-lands.mjs';
import { bumps, furthest, largestStep } from './lib/calm-line.mjs';

const { mounds } = SNOW, WINDOW = { a: [40, 150, 560, 260] }, SIZES = [3, 4, 5], CANVASES = [1, 1.5, 2], had = env.dpr;
afterEach(() => { env.dpr = had; });

// A window of size `size` and a canvas of `d` pixels to one of the page, on which it has snowed for so long. (`dry`: nothing comes down any more.)
function snowed(size, d, ms, windows = WINDOW, more = {}) {
  env.dpr = d;
  const page = lands(windows, { w: 700, h: 400, size, at: beginning(more.seed ?? 3), ...more }), t0 = page.field.at;
  page.goes = (time, asked = t0) => { page.now += time; snow.advance(page.field, page.wall = page.field.at + time, ASKED, asked); };
  page.dry = time => { for (let t = 0; t < time; t += 250) page.goes(250, 0); };
  for (let t = 0; t < ms; t += 250) page.goes(250);
  return page;
}
// Of each column of its picture how many rows over the edge there is snow, a pixel at its edge for as much as it is clear.
function rowsOf({ strip: { canvas, up } }) {
  const rows = new Array(canvas.width).fill(0);
  for (const [dot, color] of canvas.dots) { const x = dot % 10000; if ((dot - x) / 10000 < up) rows[x] += (color >>> 24) / 255; }
  return rows;
}

test('its outline has no steps and no narrow bumps, at every size of the companions and on every canvas', () => {
  for (const size of SIZES) for (const d of CANVASES) forSeeds('smooth', 3, (random, seed) => {
    const page = snowed(size, d, between(random, 90, 240) * SECOND, WINDOW, { seed });
    page.dry(MINUTE); page.draw();
    const heap = page.heap('a'), { strip } = heap, rows = rowsOf(heap), what = `size ${size}, ${d} pixels to one of the page`;
    assert.ok(Math.max(...rows) > 1.5 * size * d, `${what}: hardly any snow`);
    // (What is beside the edge at either end is round there and steep: that is the corner's.)
    const lips = strip.lips.map(units => Math.ceil(units * strip.across)), top = rows.slice(lips[0], rows.length - lips[1]);
    assert.ok(largestStep(top) <= d, `${what}: ${largestStep(top)} of its pixels from one column to the next`);
    assert.deepEqual(bumps(top, 5 * strip.across, 0.35 * size * d), [], what);
    // Its edge is soft, and nothing else is: along the outline most columns have a pixel that is neither clear nor empty.
    const soft = new Set([...strip.canvas.dots].filter(([, color]) => color >>> 24 < 255).map(([dot]) => dot % 10000));
    assert.ok(soft.size > 0.7 * top.filter(Boolean).length, `${what}: ${soft.size} soft columns`);
  });
});

test('it rises, settles and melts away without a jump: from one picture to the next nowhere by more than about a pixel of the page', () => {
  for (const size of SIZES) {
    const page = snowed(size, 1, 0), heap = page.heap('a');
    let was = null, pictures = 0, most = 0, drawn = 0;
    const look = asked => { page.goes(250, asked); page.draw(); if (page.field.drawn === drawn) return; drawn = page.field.drawn; const now = rowsOf(heap); if (was) most = Math.max(most, furthest(now, was)); was = now; pictures++; };
    for (let t = 0; t < 4 * MINUTE; t += 250) look();
    for (let t = 0; t < 4 * MINUTE; t += 250) look(0);
    assert.ok(pictures > 200 && most <= 1.25, `size ${size}: ${most} pixels, in ${pictures} pictures`);
    // Then it lies for a long time, and melts, until none is left.
    const { lies, melts } = SNOW.melting, before = pictures, lay = Math.max(...was);
    page.goes(lies - 5 * MINUTE, 0);
    for (let t = 0; t < 5 * MINUTE + melts + MINUTE; t += 250) look(0);
    assert.ok(lay > size && !Math.max(...was) && heap.strip.bare, `size ${size}: ${lay} high before, ${Math.max(...was)} after`);
    assert.ok(pictures > before + 10 && most <= 1.25, `size ${size}, melting: ${most} pixels, in ${pictures - before} pictures`);
  }
});

test('how high it is drawn is what whoever asks for it hears, in units and in halves of a column', () => {
  for (const size of SIZES) for (const d of CANVASES) {
    const page = snowed(size, d, 3 * MINUTE); page.dry(MINUTE); page.draw();
    const heap = page.heap('a'), { strip } = heap, { m, q, across, lips } = strip, rows = rowsOf(heap);
    for (let c = 1; c < heap.n - 1; c++) {
      const from = Math.round((c + lips[0]) * across), its = rows.slice(from, Math.round((c + 1 + lips[0]) * across)), seen = its.reduce((a, b) => a + b, 0) / its.length / q;
      assert.ok(Math.abs(snow.tallAt(heap, c) - seen) < 0.5 / size, `column ${c} at size ${size}, ${d}: ${snow.tallAt(heap, c)} units, ${seen} to be seen`);
      assert.ok(Math.abs((snow.fineAt(heap, m * c) + snow.fineAt(heap, m * c + 1)) / m / 2 - snow.tallAt(heap, c)) < 1e-6);
      // (And that is about as much as lies there.)
      if (c > 12 && c < heap.n - 13) assert.ok(Math.abs(snow.tallAt(heap, c) - heap.h[c]) < 0.4, `column ${c}: ${heap.h[c]} units lie there, ${snow.tallAt(heap, c)} are drawn`);
    }
  }
});

test('while it only lies nothing is drawn, however often it is looked at, and a window that is moved by a hair takes its picture along', () => {
  const page = snowed(4, 1, 3 * MINUTE); page.dry(6 * MINUTE); page.draw();
  const { drawn } = page.field;
  for (let i = 0; i < 300; i++) { page.goes(250, 0); page.draw(); }
  assert.equal(page.field.drawn, drawn);
  const { x0 } = page.heap('a'), by = SNOW.windows.nudge, [was] = placed(page);       // (by more than that it is shaken off)
  page.see({ a: [40 + by, 150, 560 + by, 260] }); page.now += 100; page.sync(); page.draw();
  assert.deepEqual([page.field.drawn, page.heap('a').x0], [drawn, x0 + by]);
  assert.deepEqual(placed(page), [[was[0] + by, ...was.slice(1)]]);
});

test('where a window in front or the end of the screen cuts it off, the light falls on it as beside that: no strip in another shade', () => {
  let cut = 0;
  forSeeds('cut off', 12, (random, seed) => {
    const at = Math.round(between(random, 180, 420)), windows = seed % 2 ? { a: [40, 150, 560, 260], b: [at, 90, at + 300, 240] } : { a: [40, 150, 900, 260] };
    const page = snowed(4, 1, 4 * MINUTE, windows, { seed }); page.dry(2 * MINUTE); page.draw();
    const heap = page.heap('a'), { m, light, fine } = heap.strip;
    for (let k = 1; k < light.length; k++) {
      if (!(fine[k] > 2 * m) || !(fine[k - 1] > 2 * m)) continue;
      const beside = !fine[Math.min(fine.length - 1, k + 8 * m)] || k + 8 * m >= fine.length;
      if (beside) cut++;
      assert.ok(Math.abs(light[k] - light[k - 1]) / m <= 0.3, `the light goes ${light[k - 1] / m} units down at ${(k - 1) / m} and ${light[k] / m} beside it, of ${heap.n} columns`);
    }
  });
  assert.ok(cut > 20, `${cut} places near an end`);
});

// Where on the page the pictures of the lying snow are put: [x, y, width, height] of each.
function placed(page) {
  const { ctx } = env, all = [];
  env.ctx = { save() {}, restore() {}, fillRect() {}, drawImage: (image, ...at) => all.push(at.slice(-4)) };
  try { heaps.drawHeaps(page.field, page.now, page.wall); } finally { env.ctx = ctx; }
  return all;
}
test('on a screen with more or fewer pixels to a point it is as high as before, although it only lies there', () => {
  for (const [from, to] of [[1, 2], [2, 1], [1, 1.5]]) {
    const page = snowed(4, from, 3 * MINUTE); page.dry(6 * MINUTE); page.draw();
    const heap = page.heap('a'), was = placed(page), high = Math.max(...rowsOf(heap)) / from, { drawn } = page.field;
    env.dpr = to;
    const is = placed(page), { up, top, down } = heap.strip;
    assert.equal(is.length, was.length);
    is.forEach((box, i) => box.forEach((v, k) => assert.ok(Math.abs(v - was[i][k]) <= 1 / from + 2 / to, `${from} to ${to}: ${box}, before ${was[i]}`)));
    assert.ok(Math.abs(Math.max(...rowsOf(heap)) / to - high) < 1, `${from} to ${to}: ${Math.max(...rowsOf(heap)) / to} high, before ${high}`);
    assert.ok(is.some(box => Math.abs(box[3] - (up - top + down) / to) < 1e-9));
    const { drawn: once } = page.field;
    assert.ok(once > drawn); placed(page); assert.equal(page.field.drawn, once, 'and once is enough');
  }
});

test('where no snow lies there is no picture to speak of: not before the first, and none is kept after the last', () => {
  const page = snowed(4, 2, 0), heap = page.heap('a'), sized = () => heap.strip.canvas.width * heap.strip.canvas.height;
  page.draw();
  assert.ok(heap.strip.bare && sized() <= 1, `${sized()} pixels for nothing`);
  for (let t = 0; t < 2 * MINUTE; t += 250) page.goes(250);
  page.draw();
  assert.ok(!heap.strip.bare && sized() > 1000);
  page.goes(SNOW.melting.lies, 0);
  for (let t = 0; t < SNOW.melting.melts + MINUTE; t += SECOND) { page.goes(SECOND, 0); page.draw(); }
  assert.ok(heap.strip.bare && sized() <= 1, `${sized()} pixels are kept for nothing`);
});

test('what is no number presses nothing down', () => {
  const page = snowed(4, 1, 2 * MINUTE), heap = page.heap('a'), x = heap.x0 + 80;
  assert.equal(snow.press(page.field, heap, x, 0, NaN), false);
  assert.equal(snow.press(page.field, heap, x, NaN, 0), false);
  assert.ok([...heap.h, ...heap.trod].every(Number.isFinite));
});

test('what is laid over somebody\'s feet never reaches the soft edge of the snow, so that is the same everywhere', () => {
  const page = snowed(4, 1, 4 * MINUTE); page.dry(MINUTE); page.draw();
  const heap = page.heap('a'), { ctx } = env, line = [];
  let cuts = 0;
  env.ctx = { save() {}, restore() {}, beginPath() { line.length = 0; }, moveTo() {}, lineTo: (x, y) => line.push([x, heap.y - y]), closePath() {}, drawImage() {}, clip() {
    cuts++;
    for (const [x, high] of line) if ((x - heap.x0) % 2 === 1) {      // (in the middle of a place, not at its end)
      const k = Math.min(heap.strip.fine.length - 1, Math.max(0, Math.floor((x - heap.x0) / 4 * mounds.fine))), tall = heap.strip.fine[k] / mounds.fine * 4;
      assert.ok(high <= Math.max(0, tall - 0.5), `${high} pixels up where the snow is ${tall} high`);
    }
  } };
  try {
    for (let x = heap.x0; x < heap.x0 + heap.n * 4; x += 23) for (const deep of [1, 4, 40]) {
      const me = { y: heap.y, rot: 0, bbox: { l: x - 28, r: x + 28, t: heap.y - 56, b: heap.y } };
      heaps.drawFeetRow(page.field, [me], () => deep);
      heaps.drawOver(page.field, heap, x - 30, x + 30);
    }
  } finally { env.ctx = ctx; }
  assert.ok(cuts > 100, `${cuts}`);
});
