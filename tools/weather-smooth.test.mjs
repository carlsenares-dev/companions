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
    assert.deepEqual(bumps(top, 5 * strip.across, 0.25 * size * d), [], what);
    // Its edge is soft, and nothing else is: along the outline most columns have a pixel that is neither clear nor empty.
    const soft = new Set([...strip.canvas.dots].filter(([, color]) => color >>> 24 < 255).map(([dot]) => dot % 10000));
    assert.ok(soft.size > 0.7 * top.filter(Boolean).length, `${what}: ${soft.size} soft columns`);
  });
});

test('it rises, settles, slides and melts without a jump: from one picture to the next nowhere by more than about a pixel of the page', () => {
  for (const size of SIZES) {
    const page = snowed(size, 1, 0), heap = page.heap('a');
    let was = null, pictures = 0, most = 0, drawn = 0;
    const look = asked => { page.goes(250, asked); page.draw(); if (page.field.drawn === drawn) return; drawn = page.field.drawn; const now = rowsOf(heap); if (was) most = Math.max(most, furthest(now, was)); was = now; pictures++; };
    for (let t = 0; t < 4 * MINUTE; t += 250) look();
    for (let t = 0; t < 4 * MINUTE; t += 250) look(0);
    assert.ok(pictures > 200 && most <= 1.25, `size ${size}: ${most} pixels, in ${pictures} pictures`);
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

test('while it only lies nothing is drawn, however often it is looked at, and a window that is moved takes its picture along', () => {
  const page = snowed(4, 1, 3 * MINUTE); page.dry(6 * MINUTE); page.draw();
  const { drawn } = page.field;
  for (let i = 0; i < 300; i++) { page.goes(250, 0); page.draw(); }
  assert.equal(page.field.drawn, drawn);
  for (let i = 1; i <= 20; i++) { page.see({ a: [40 + i, 150, 560 + i, 260] }); page.now += 100; page.sync(); page.draw(); }
  assert.equal(page.field.drawn, drawn, 'moved slowly');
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
