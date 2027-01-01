// How many pixels an overlay's canvas has: one for each point where the screen has two, all of them with "Extra sharp".
// The rule itself, then the settings window and two overlays, the real pages with one store, on a screen with two pixels
// to a point and one with one beside it (fake-app.mjs), in a headless Chrome.   node --test desktop/tests/sharp.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { STRINGS } from '../../ui/strings.js';
import { canvasDpr } from '../app/sharp.js';
import { KEYS } from '../app/store.js';
import { servePages, startApp } from './fake-app.mjs';

const W = 1200;
const browser = await launchBrowser();
test.after(() => browser.close());

async function start(t, { store = {}, pixels = [2, 1], alive = false } = {}) {
  const server = await servePages();
  const app = await startApp({ browser, server, pixels, frozen: !alive, kept: { files: new Map(), store: { language: 'en', ...store }, cast: ['bit', 'clippy'] } });
  t.after(async () => { await app.close(); server.close(); });
  app.cast.find(m => m.id === 'clippy').monitor = 1;
  const overlays = [await app.openOverlay(0), await app.openOverlay(1)];
  const settings = await app.openSettings();
  return { app, overlays, settings };
}
const canvasOf = win => win.evaluate(`(c => [c.width, c.clientWidth])(document.getElementById('stage'))`);
const has = (win, wide) => win.until(`document.getElementById('stage').width === ${wide}`, `${win.label}: a canvas of ${wide}`);
const click = settings => settings.evaluate(`document.querySelector('[data-focus="extraSharp"]').click()`);

test('the canvas has one pixel to a point where the screen has more, unless it is to be extra sharp', () => {
  const dpr = (pixels, more = {}) => canvasDpr({ pixels, halves: true, sharp: false, size: 3, ...more });
  for (const [pixels, off, on] of [[1, 1, 1], [2, 1, 2], [3, 1, 3], [1.25, 1, 1], [1.5, 1, 1], [2.5, 1, 1]]) {
    assert.deepEqual([dpr(pixels), dpr(pixels, { sharp: true })], [off, on], `${pixels} to a point`);
    assert.equal(dpr(pixels, { halves: false }), on, `${pixels}, on a system whose overlays have all of them`);
  }
  for (const [size, is] of [[2, 1], [2.5, 2], [3, 1], [3.5, 2], [8, 1]]) assert.equal(dpr(2, { size }), is, `size ${size}: whole squares`);
  assert.equal(dpr(1, { size: 2.5 }), 1, 'more than the screen has is never drawn');
});

test('the switch changes the screen it is for, at once, and nobody jumps, stops or loses its snow', { timeout: 180000 }, async t => {
  const { app, overlays: [fine, plain], settings } = await start(t, { store: { weather: 'snow', 'weather.often': 'often', 'weather.started': String(Date.now() - 60000) } });
  assert.deepEqual([await canvasOf(fine), await canvasOf(plain)], [[W, W], [W, W]], 'off for whoever never chose');
  // (A window for the snow to lie on.)
  const win = { id: 'win:1', z: 1, l: 700, t: 300, r: 1100, b: 600 }, viewport = { width: W, height: 800, dpr: 2 }, floor = { x1: 0, x2: W, y: 760, z: 9, weight: 0.4 };
  fine.send({ type: 'world', world: { viewport, floor, surfaces: [{ id: 'win:1:top', ownerId: 'win:1', kind: 'edge', x1: 704, x2: 1096, y: 300, weight: 2 }], occluders: [win] } });
  // (More of it is asked for, until a real layer lies there: the first trace is drawn in one moment and too thin for that in the next, whatever the canvas does.)
  for (let n = 0; n < 2; n++) assert.equal(await settings.evaluate('__companions.runtime.commands.moreSnow()'), true);
  await fine.evaluate(`Promise.all(['hooks', 'world'].map(name => import('/engine/' + name + '.js'))).then(([{ hooks }, { discoverLedges }]) => {
    // (Somewhere on the window: it lies in hills, and between two of them there may be next to nothing.)
    window.depths = () => { const ledge = discoverLedges().find(l => l.id === 'win:1:top'); return ledge ? Array.from({ length: 38 }, (_, i) => hooks.weather?.depthAt(ledge, 715 + 10 * i) ?? 0) : []; };
  }) && 0`);
  await fine.until(`window.depths?.().some(d => d >= 1.5) && (n => n?.flakes > 20 && n.heaps > 0)(__companions.runtime.inspect.weatherCounts())`, 'it snows', 40000);
  // Every frame from here on: where it is, what it does and the snow, and whether a canvas that was given a size was drawn on by the time anybody can see it.
  await fine.evaluate(`(() => {
    const { runtime } = __companions, me = runtime.inspect.all.bit, canvas = document.getElementById('stage'), size = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width');
    window.seen = []; window.empty = 0; let bare = false;
    Object.defineProperty(canvas, 'width', { get() { return size.get.call(this); }, set(n) { size.set.call(this, n); bare = true; setTimeout(() => { if (bare) empty++; }); } });
    runtime.on('drawn', () => { bare = false; const { flakes, heaps } = runtime.inspect.weatherCounts(); seen.push({ wide: canvas.width, x: me.x, y: me.y - me.jump, s: me.s, gen: me.gen, moving: me.moving, flakes, heaps, at: performance.now() }); });
  })()`);
  // (A long way through the air: longer than any of its own.)
  await fine.evaluate(`Promise.all(['travel', 'world'].map(name => import('/engine/' + name + '.js'))).then(([{ travelTo }, { discoverLedges }]) => {
    const { runtime } = __companions, ledge = discoverLedges().find(l => l.id === 'win:1:top');
    runtime.commands.run(runtime.inspect.all.bit, g => travelTo({ ledge, dx: 300, rest: 'stand' }, g, 'jetpack'));
  }) && 0`);
  await fine.until(`seen.length > 5 && seen.at(-1).moving && seen.at(-1).y < seen[0].y - 40`, 'it is on its way');
  for (const [wide, on] of [[2 * W, 'true'], [W, 'false'], [2 * W, 'true']]) {
    const before = await fine.evaluate('performance.now()');
    await click(settings);
    await has(fine, wide);
    assert.ok(await fine.evaluate(`seen.find(e => e.wide === ${wide} && e.at > ${before}).at - ${before}`) < 1500, 'at once');
    assert.equal(app.kept.store[KEYS.extraSharp], on);
    assert.deepEqual(await canvasOf(plain), [W, W], 'the other screen has one pixel to a point anyway');
    await sleep(150);
  }
  const { seen, empty } = await fine.evaluate('({ seen, empty })'), from = seen.findIndex(e => e.wide === 2 * W), all = seen.slice(from - 3);
  assert.equal(empty, 0, 'never an empty picture');
  assert.equal(all.filter((e, i) => i && e.wide !== all[i - 1].wide).length, 3);
  assert.deepEqual([...new Set(all.map(e => e.gen))], [all[0].gen], 'the same move all along');
  assert.deepEqual([...new Set(all.map(e => e.s))], [3]);
  // (As fast as it flies between any two frames: a jump on a canvas of another size would stand out.)
  const pace = i => Math.hypot(all[i].x - all[i - 1].x, all[i].y - all[i - 1].y) / Math.max(8, all[i].at - all[i - 1].at), paces = all.slice(1).map((_, i) => pace(i + 1));
  for (let i = 1; i < all.length; i++) if (all[i].wide !== all[i - 1].wide) assert.ok(pace(i) <= Math.max(0.3, 2 * Math.max(...paces.filter((_, k) => all[k + 1].wide === all[k].wide))), `a jump: ${JSON.stringify(all.slice(i - 1, i + 1))}`);
  // (How many flakes there are goes up and down a little by itself, whatever the canvas does.)
  const least = { flakes: Math.min(...all.map(e => e.flakes)), heaps: Math.min(...all.map(e => e.heaps)) };
  assert.ok(least.flakes > 10 && least.heaps > 0, `it snows on: at the least ${JSON.stringify(least)}`);
  assert.deepEqual(app.errors, []);
});

test('it looks the same with half the pixels, square for square, and takes clicks at the same places', { timeout: 120000 }, async t => {
  const { app, overlays: [fine], settings } = await start(t);
  await fine.until(`(me => me.idle && !me.moving && me.anchor)(__companions.runtime.inspect.all.bit)`, 'it stands');
  // The pixels around it, each point as [its color with one pixel, or with four of one color].
  const picture = (blink = false) => fine.evaluate(`new Promise(done => {
    const { runtime, pacer } = __companions, me = runtime.inspect.all.bit;
    // The first candidate at half resolution lands in a blink. Its next frame is past the blink.
    // (Where it took clicks before it goes on taking them for 12 seconds, engine/clickable.js: here only what it shows now counts.)
    const once = runtime.on('draw', () => { once(); me.hit = null; if (${blink}) { me.pose.blink = true; me.nextBlink = -1000; } });
    let skipped = 0;
    const off = runtime.on('drawn', () => {
      if (me.pose.blink) { skipped++; pacer.boost(100); return; }
      off();
      const canvas = document.getElementById('stage'), k = canvas.width / ${W}, { l, t, r, b } = me.bbox;
      const x = Math.floor(l) - 4, y = Math.floor(t) - 4, w = Math.ceil(r - l) + 8, h = Math.ceil(b - t) + 8;
      const { data } = canvas.getContext('2d').getImageData(x * k, y * k, w * k, h * k), at = (c, r) => data.slice(4 * (r * w * k + c), 4 * (r * w * k + c) + 4).join();
      const points = []; let uneven = 0;
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
        const first = at(c * k, r * k); points.push(first);
        for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) if (at(c * k + i, r * k + j) !== first) uneven++;
      }
      done({ k, uneven, skipped, points: points.join(' '), drawn: points.filter(p => !p.endsWith(',0')).length });
    });
    pacer.boost(100);
  })`);
  const regions = () => app.asked.filter(a => a.from === 'overlay-0' && a.command === 'set_hit_regions');
  const told = regions().length, half = await picture(true);
  // (Where it takes clicks is told a moment after it moved: on a slow computer the last that was told can still be of a step.
  // Standing still it says so again about once a second: until it was the same three times.)
  const last = () => regions().slice(told).slice(-3).map(({ args }) => JSON.stringify(args.regions));
  for (const end = Date.now() + 20000; (last().length < 3 || new Set(last()).size > 1) && Date.now() < end;) await sleep(100);
  const before = regions();
  assert.ok(half.skipped > 0, 'the first picture waited for open eyes');
  assert.ok(before.at(-1).args.regions.length, 'it takes clicks');
  await click(settings); await has(fine, 2 * W);
  const whole = await picture();
  assert.deepEqual([half.k, half.uneven, whole.k, whole.uneven], [1, 0, 2, 0]);
  assert.ok(half.drawn > 200, `${half.drawn} points of it`);
  assert.equal(whole.points, half.points);
  const after = regions().length;
  for (const end = Date.now() + 1200; regions().length === after; await sleep(20)) {
    if (Date.now() >= end) assert.fail('the overlay did not renew its click regions');
  }
  for (const { args } of regions().slice(before.length)) assert.deepEqual(args.regions, before.at(-1).args.regions, 'the same boxes for clicks');
});

test('a size between two whole ones keeps all of the screen’s pixels, and the canvas follows the size', { timeout: 120000 }, async t => {
  const { app, overlays: [fine, plain], settings } = await start(t, { store: { [KEYS.size]: '2.5' } });
  const scale = win => win.evaluate('__companions.runtime.inspect.cast[0].s'), resize = size => settings.evaluate(`__companions.runtime.setOptions({ size: ${size} })`);
  assert.deepEqual([await canvasOf(fine), await scale(fine), await canvasOf(plain), await scale(plain)], [[2 * W, W], 2.5, [W, W], 3]);
  await resize(3); await has(fine, W);
  assert.equal(await scale(fine), 3);
  await resize(3.5); await has(fine, 2 * W);
  await fine.until('__companions.runtime.inspect.cast[0].s === 3.5');
  await resize(4); await has(fine, W);
  assert.deepEqual([await scale(fine), await canvasOf(plain)], [4, [W, W]]);
  assert.deepEqual(app.errors, []);
});

test('it is kept: on from the first picture where it was switched on, and off for anything but that in the file', { timeout: 120000 }, async t => {
  for (const [saved, wide] of [['true', 2 * W], ['false', W], ['yes', W]]) {
    const { overlays: [fine, plain], settings } = await start(t, { store: { [KEYS.extraSharp]: saved } });
    assert.deepEqual([(await canvasOf(fine))[0], (await canvasOf(plain))[0]], [wide, W], saved);
    assert.equal(await settings.evaluate(`document.querySelector('[data-focus="extraSharp"]').getAttribute('aria-checked')`), String(saved === 'true'));
  }
});

test('the switch is there while a screen has two pixels to a point, also one that is plugged in later', { timeout: 120000 }, async t => {
  const { app, settings } = await start(t, { pixels: [1, 1] });
  const row = `document.querySelector('[data-focus="extraSharp"]')?.closest('[data-section]').textContent ?? null`;
  assert.equal(await settings.evaluate(row), null);
  settings.send({ type: 'fineScreen', on: true });
  await settings.until(`(${row}) !== null`, 'the switch');
  assert.equal(await settings.evaluate(row), STRINGS.extraSharp + STRINGS.extraSharpCosts);
  await click(settings);
  await settings.until(`document.querySelector('[data-focus="extraSharp"]').getAttribute('aria-checked') === 'true'`, 'it is on');
  settings.send({ type: 'stored', key: KEYS.extraSharp, value: 'false' });
  await settings.until(`document.querySelector('[data-focus="extraSharp"]').getAttribute('aria-checked') === 'false'`, 'off again, switched elsewhere');
  settings.send({ type: 'fineScreen', on: false });
  await settings.until(`(${row}) === null`, 'no switch any more');
  assert.equal(app.kept.store[KEYS.extraSharp], 'true', 'what was chosen stays, for the next such screen');
});
