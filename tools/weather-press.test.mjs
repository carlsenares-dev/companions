// One's hand in the snow (engine/weather/press.js): whoever presses into a hill and drags has a snowball under the pointer, and everything else a person does at the edges of windows stays theirs. First in the real runtime
// with a mouse, then the boxes alone on made-up pages.
//   node --test tools/weather-press.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { env } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import * as fx from '../engine/particles.js';
import { initWorld, refreshWorld } from '../engine/world.js';
import { createPress } from '../engine/weather/press.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const S = 4, SECOND = 1000, MINUTE = 60 * SECOND, TOP = 520, FLOOR = 880, AGAIN = 10 * SECOND, { ball: own, press, windows: { still }, slips } = SNOW_WEATHER;
let desk = null;
afterEach(async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); });
// A page on which snow lies `lies` units deep everywhere, with nobody who would want any of it, once the hills on it can be pressed into. The mouse is above it.
async function page({ hills = 1, ...more } = {}) {
  await desk?.close(); desk = null;
  desk = await snowballDesk(['clawd'], { lies: 6, host: { idle: () => Infinity }, ...more });
  desk.world.place('clawd', 'floor', 100);
  desk.mouse.to({ x: 800, y: 300 });
  await desk.until(() => desk.hills().length >= hills, 5 * SECOND);
  await desk.play(300);
  return desk;
}
const ball = () => desk.ball(), ids = () => desk.hills().map(({ id }) => id), onWindows = () => desk.hills().filter(({ parts }) => parts[0].y < 600);
const at = (x = 800, y = TOP - 14) => ({ x, y });
const columns = (i = 0) => Array.from({ length: 300 }, (_, c) => +desk.depth(202 + c * S, i).toFixed(6));
const inside = (b, x, y) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height;
const overlap = (a, b) => a.x < b.x + b.width - 1e-6 && a.x + a.width > b.x + 1e-6 && a.y < b.y + b.height - 1e-6 && a.y + a.height > b.y + 1e-6;
// A ball that was pressed out of the hill at x, in the hand.
async function pressed(x = 800, y = TOP - 14) { const took = desk.mouse.press(at(x, y)); await desk.mouse.moves([{ x: x + 12, y, ms: 48 }]); return took; }

// ---------- pressed, dragged, thrown ----------
test('pressed into a hill and dragged, a ball is under the pointer with the third point of the way, not sooner, and it grows without a jump', async () => {
  await page();
  const before = columns(), { x, y } = at();
  assert.deepEqual(desk.mouse.press(at()), { thing: 'snow-1' });
  await desk.play(200);
  for (const way of [1, 2, press.begins - 0.1]) desk.mouse.to({ x: x + way, y });
  assert.equal(ball(), null, 'hardly moved');
  desk.mouse.to({ x: x + press.begins, y });
  assert.equal(ball()?.state, 'inHand', 'without a frame in between');
  await desk.play(1);
  assert.ok(Math.abs(ball().x - (x + press.begins)) < 0.01 && Math.abs(ball().y - y) <= ball().r * S, `at ${ball().x}, ${ball().y}`);
  assert.ok(Math.abs(ball().r - own.scoop.size) < 0.6, `${ball().r} units large at once`);
  assert.ok(before.some((h, i) => columns()[i] < h - 0.5), 'and the hill is lower there');
  let last = ball().r;
  for (let k = 1; k <= 40; k++) {
    desk.mouse.to({ x: x + 3 + 5 * k, y }); await desk.play(16);
    assert.ok(ball().r >= last && ball().r - last < 0.75, `${last} and then ${ball().r}`);
    assert.ok(Math.abs(ball().x - desk.mouse.at.x) < 0.01, 'under the pointer');
    last = ball().r;
  }
  assert.ok(last > 7, `${last} units after 200 pixels`);
});

test('through a whole hill in five seconds no snow is lost and none is won, and the track has soft slopes', async () => {
  // (The hills it has everywhere else. It has to lie there first, and then none comes any more.)
  await page({ lies: null, hills: 0, every: 250 });
  await desk.until(() => !hooks.weather.snows(), 8 * MINUTE);
  await desk.play(2 * MINUTE);
  desk.every = 16;
  const { parts: [low] } = onWindows()[0], sum = () => desk.snow(200, 1400), before = sum();
  desk.mouse.to({ x: low.x + 6, y: low.y + low.height / 2 }); await desk.play(200);
  assert.ok(desk.mouse.down());
  await desk.mouse.moves([{ x: low.x + low.width / 2, y: TOP - 10, ms: 2500 }, { x: low.x + low.width + 40, y: TOP - 10, ms: 2500 }]);
  await desk.play(16);
  const took = ball().r ** 2 / own.gains, left = sum();
  assert.ok(took > 60, `${took} units of snow in it`);
  assert.ok(Math.abs(left + took - before) < 0.02 * before + 1, `${before} before; ${left} left and ${took} in the ball`);
  await desk.play(1500);
  const heights = columns(), steps = heights.slice(1).map((h, i) => Math.abs(h - heights[i]));
  assert.ok(Math.max(...steps) < 2.2, `a step of ${Math.max(...steps)} units`);
}, { timeout: 120000 });

test('let go moving it flies, let go still it lies there and can be taken again at once, in the middle of the hill, too', async () => {
  await page();
  await pressed();
  await desk.mouse.moves([{ x: 900, y: TOP - 14, ms: 400 }, { x: 900, y: 420, ms: 300 }, { x: 960, y: 410, ms: 80 }]);
  desk.mouse.up();
  assert.deepEqual([ball().state, ball().vx > 0], ['flying', true]);
  await page();
  await pressed();
  await desk.mouse.moves([{ x: 860, y: TOP - 20, ms: 300 }]); await desk.play(160);
  desk.mouse.up();
  // (On the snow it is a snowman of one ball from then on: weather-stack.test.mjs.)
  await desk.until(() => desk.one().state === 'lying', 2 * SECOND);
  await desk.play(64);
  const { r } = desk.one();
  assert.ok(desk.boxes()?.some(box => inside(box, desk.mouse.at.x, desk.mouse.at.y)), 'it is there for the pointer that never left');
  assert.deepEqual(desk.mouse.down(), { thing: 'snowman-1' });
  desk.mouse.to({ x: desk.mouse.at.x + press.begins, y: desk.mouse.at.y });
  assert.deepEqual([ball().state, ball().r, hooks.weather.snowmen().men.length], ['inHand', r, 0]);
});

test('lifted off the edge it hangs with its middle at the pointer again, however large it grew under it', async () => {
  await page();
  await pressed();
  await desk.mouse.moves([{ x: 1100, y: TOP - 12, ms: 900 }]);
  assert.ok(ball().r > 8 && Math.abs(ball().y + ball().r * S - TOP) < 0.01, 'it stands on the edge');
  await desk.mouse.moves([{ x: 1100, y: 380, ms: 300 }]); await desk.play(700);
  assert.ok(Math.hypot(ball().x - 1100, ball().y - 380) < 3, `at ${ball().x}, ${ball().y}`);
});

test('a hand that is taken away lets go gently, and the hills are what they were', async () => {
  await page();
  await pressed();
  desk.hears({ type: 'cancel', pointerId: 1, x: 812, y: TOP - 14 });
  assert.deepEqual([ball().state, ball().let], ['flying', 'gently']);
  await desk.play(2 * SECOND);
  assert.ok(desk.hills().length >= 1);
});

// ---------- it gives way ----------
test('a press that didn\'t move changes no column: a small puff, and that hill takes nothing for ten seconds and until the pointer has left; the others go on', async () => {
  await page({ windows: [[200, 760, 520], [820, 1400, 520]], hills: 2 });
  const [one, other] = ids(), before = columns(), { x, y } = at(500);
  const its = desk.hills().find(({ parts }) => parts.some(box => inside(box, x, y))).id, rest = [one, other].find(id => id !== its);
  assert.deepEqual(desk.mouse.press({ x, y }), { thing: its });
  const calm = fx.count();
  desk.mouse.to({ x: x + 2, y }); desk.mouse.up();
  assert.ok(fx.count() > calm && fx.count() - calm <= press.puff, `${fx.count() - calm} specks`);
  assert.deepEqual([ball(), ids().includes(its), ids().includes(rest)], [null, false, true]);
  assert.equal(desk.mouse.down(), false, 'the next one is for what lies behind'); desk.mouse.up();
  await desk.play(SECOND);
  assert.deepEqual(columns().filter((h, i) => h < before[i] - 1e-6).length, 0);
  assert.deepEqual(desk.mouse.press(at(1100)), { thing: rest }, 'the other hill'); await desk.mouse.moves([{ x: 1120, y: TOP - 60, ms: 60 }]); desk.mouse.up();
  desk.mouse.to({ x, y }); await desk.play(AGAIN + 200);
  assert.equal(ids().includes(its), false, 'the pointer is still there');
  desk.mouse.to({ x: 5, y: 5 }); await desk.play(1200);
  assert.ok(ids().includes(its), 'and back');
});

test('the wheel over a hill and any other button than the left are for what lies behind it', async () => {
  for (const it of [{ type: 'activity', wheel: true }, { type: 'down', pointerId: 1, button: 2 }]) {
    await page();
    desk.mouse.to(at()); await desk.play(200);
    desk.hears({ ...it, ...at() });
    assert.deepEqual([ball(), desk.hills().some(({ parts }) => parts.some(box => inside(box, at().x, at().y)))], [null, false], it.type);
    desk.hears({ type: 'up', pointerId: 1, ...at() });
  }
});

test('where hardly any is left by the time of the press there is a puff and no ball, and what lies there stays', async () => {
  await page();
  desk.mouse.to(at()); await desk.play(200);
  for (let x = 742; x < 860; x += S) desk.take(x, desk.depth(x) - 0.7);
  const before = columns(), calm = fx.count();
  assert.ok(desk.mouse.down());
  desk.mouse.to(at(806));
  assert.deepEqual([ball(), columns()], [null, before]);
  assert.ok(fx.count() > calm);
  desk.mouse.up();
});

test('with less motion a press makes no puff', async () => {
  const had = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  try {
    await page();
    desk.mouse.press(at()); const calm = fx.count(); desk.mouse.up();
    assert.equal(fx.count(), calm);
  } finally { if (had) globalThis.matchMedia = had; else delete globalThis.matchMedia; }
});

// ---------- one is there already ----------
test('one that lies there without snow crumbles, one on its way bursts, and one that is held out ends that offer: the new one is in the hand', async () => {
  await page({ windows: [[200, 900, 520], [1000, 1400, 400]] });
  // Lying on an edge without any snow.
  await pressed(); await desk.mouse.moves([{ x: 1200, y: 300, ms: 400 }]); await desk.play(160);
  for (let x = 1002; x < 1400; x += S) desk.take(x, 99, 1);
  await desk.mouse.moves([{ x: 1200, y: 360, ms: 100 }]); await desk.play(160); desk.mouse.up();
  await desk.until(() => ball().state === 'lying', 2 * SECOND);
  const first = ball();
  await desk.play(1200);
  await pressed(400);
  assert.notEqual(ball(), first);
  assert.equal(ball().state, 'inHand');
  // On its way.
  await desk.mouse.moves([{ x: 820, y: 300, ms: 200 }, { x: 780, y: 180, ms: 80 }]); desk.mouse.up();
  const second = ball();
  assert.equal(second.state, 'flying');
  await desk.play(150);                                       // (one that came there only now takes nothing for a moment: things.js)
  await pressed(600);
  assert.notEqual(ball(), second);
  assert.equal(ball().state, 'inHand');
});

// (With a companion inside the other one: weather-caught.test.mjs.)

// ---------- when there are none ----------
test('switched off, with the snowballs or with the snow, no hill takes a press, and it does again afterwards', async () => {
  await page();
  for (const off of [{ balls: false }, { kind: 'none' }]) {
    desk.snows(off); await desk.play(1);
    assert.deepEqual(desk.hills(), [], JSON.stringify(off));
    assert.equal(desk.mouse.press(at()), false); desk.mouse.up();
    desk.mouse.to({ x: 800, y: 300 });
    desk.snows({ balls: true }); await desk.play(1); await desk.lie();
    await desk.until(() => desk.hills().length, 5 * SECOND);
    await desk.play(300);
  }
  // In the middle of a drag, too: the hand is empty.
  await pressed();
  desk.snows({ balls: false }); await desk.play(1);
  assert.deepEqual([ball(), desk.hills()], [null, []]);
});

test('none while a window moves and for half a second after, not even another one\'s; and nothing at the bottom while one covers the page', async () => {
  const two = [[200, 700, 520], [820, 1400, 520]];
  await page({ windows: two, hills: 2 });
  let from = 0;
  for (let k = 1; k <= 5; k++) { from = desk.world.now; desk.let([two[0], [820 + 6 * k, 1400 + 6 * k, 520]]); await desk.play(50); assert.deepEqual(desk.hills(), [], `step ${k}`); }
  await desk.play(slips.still); await desk.lie();             // (what it shook off, once snow stays there again)
  await desk.until(() => onWindows().length === 2, 5 * SECOND);
  assert.ok(desk.world.now - from >= still, `after ${desk.world.now - from} ms`);
  await page({ windows: [[200, 1400, 520, 800]], hills: 2 });
  assert.ok(desk.hills().some(({ parts }) => parts[0].y > 600), 'at the bottom');
  desk.let([[200, 1400, 520, 800], [0, 1600, 0, 900]]);
  await desk.play(3 * SECOND);
  assert.deepEqual(desk.hills().filter(({ parts }) => parts[0].y > 600), []);
});

test('what lies over the windows without being one keeps its presses, from the next frame on', async () => {
  await page();
  const wide = () => desk.hills().flatMap(({ parts }) => parts), palette = { x: 700, y: 400, width: 200, height: 200 };
  assert.ok(wide().some(box => overlap(box, palette)));
  desk.screen.over = [{ l: 700, t: 400, r: 900, b: 600 }];
  await desk.play(1);
  assert.equal(wide().some(box => overlap(box, palette)), false);
  await desk.play(1500);
  assert.equal(wide().some(box => overlap(box, palette)), false);
  assert.ok(wide().some(box => box.x + box.width <= 700) && wide().some(box => box.x >= 900), 'on both sides of it one can');
});

test('in the hand all boxes stay as they are, and snow that only lies tells the host nothing and asks for no frame', async () => {
  await page();
  await pressed();
  await desk.play(1);
  const hills = JSON.stringify(desk.hills()), told = desk.told();
  await desk.mouse.moves([{ x: 1300, y: TOP - 14, ms: 1500 }, { x: 300, y: TOP - 14, ms: 3000 }]);
  assert.deepEqual([JSON.stringify(desk.hills()), desk.told()], [hills, told]);
  await page();
  desk.snows({ started: Date.now() - 60 * MINUTE });          // (it is over)
  await desk.lie(); await desk.play(45 * SECOND);
  const calm = desk.told(), levels = new Set();
  desk.every = 333;
  for (let k = 0; k < 60; k++) { await desk.play(SECOND); levels.add(desk.weather.level()); }
  assert.deepEqual([desk.told() - calm, [...levels]], [0, ['still']]);
});

// ---------- the boxes, on made-up pages ----------
// One heap of snow on an edge, as deep as deep(c) says for each of its columns (units, drawn to half of one).
function heapOf(owner, x0, y, n, deep) {
  const m = 2, fine = Uint8Array.from({ length: m * n }, (_, k) => Math.round(m * deep((k + 0.5) / m)));
  return { owner, x0, y, n, first: 0, max: 12, goneAt: null, strip: { m, fine, bare: !fine.some(Boolean) } };
}
// The boxes alone, on a page with these windows ({ id, l, t, r, b, z }) and heaps. gives(): each thing's boxes, as the runtime asks for them once in a frame.
function alone({ size = 4, unit = 1, windows = [], heaps = [], over = [], men = [], has = null }) {
  const page = { windows, over, has, field: { S: size, W: 1600, H: 900, mark: 1, drawn: 1, heaps: new Map(heaps.map(heap => [heap.owner, heap])) }, things: [], now: 0 };
  Object.assign(env, { S: size, W: 1600, H: 900, unit });
  initWorld({ snapshot: () => ({ viewport: { width: 1600, height: 900 }, surfaces: [], floor: { x1: 0, x2: 1600, y: 880 }, occluders: page.windows, over: page.over }) });
  const one = createPress({ kind: SNOW_WEATHER, things: { add: thing => page.things.push(thing), lets() {} }, ball: { now: () => page.has, takes: () => null }, inTheWay: (heap, l, r) => men.some(man => man.l < r && man.r > l), covered: () => false });
  return Object.assign(page, {
    step(ms = 16) { page.now += ms; refreshWorld(); one.step(page.now, page.field); },
    gives: () => page.things.map(thing => thing.box() ?? []),
    settled() { page.step(); page.step(still + 1); return page.gives(); },
    draws(heap, deep) { heap.strip.fine = heapOf(heap.owner, 0, 0, heap.n, deep).strip.fine; page.field.drawn++; },
  });
}
const left = { env: { ...env } };
afterEach(() => { Object.assign(env, left.env); initWorld({ snapshot: () => ({ surfaces: [], occluders: [], floor: { x1: 0, x2: 1600, y: 880 } }) }); });

test('two hundred pages by chance: no box reaches into anything that is somebody else\'s, over what is drawn, or over another one', () => {
  const random = randomFrom(seedOf('hills by chance')), between = (lo, hi) => lo + random() * (hi - lo), one = list => list[Math.floor(random() * list.length)];
  let some = 0, two = 0;
  for (let n = 0; n < 200; n++) {
    const size = one([2, 3, 4, 5, 6, 8]), unit = one([1, 1, 1.25, 1.5, 2]), u = k => k * unit, l = Math.round(between(0, 500)), y = Math.round(between(150, 600)), columns = Math.floor(between(40, 1000) / size);
    const mine = { id: 'mine', l, t: y, r: l + columns * size, b: y + 200, z: 5 };
    const others = Array.from({ length: Math.floor(between(0, 5)) }, (_, i) => { const x = Math.round(between(-100, 1400)), t = Math.round(y + between(-300, 60)); return { id: `o${i}`, l: x, t, r: x + Math.round(between(60, 700)), b: t + Math.round(between(60, 500)), z: i }; });
    const bumps = Array.from({ length: 5 }, () => ({ at: between(0, columns), half: between(3, 60), high: between(0, 11) })), rough = random() < 0.3 ? between(0, 3) : 0;
    const shape = c => Math.min(12, Math.max(0, ...bumps.map(({ at, half, high }) => high * Math.cos(Math.min(1, Math.abs(c - at) / half) * Math.PI / 2) ** 2)) + rough * random());
    const over = random() < 0.4 ? [{ l: between(l, l + 400), t: y - 80, r: between(l + 400, l + 600), b: y + 40 }] : [], men = random() < 0.3 ? [{ l: l + 100, r: l + 160 }] : [];
    const heaps = [heapOf('mine', l, y, columns, shape), heapOf('floor', 0, 880, Math.floor(1600 / size), c => shape(c / 2))];
    const has = random() < 0.4 ? { state: 'lying', x: l + 80, y: y - 5 * size, r: 5 } : null;
    const page = alone({ size, unit, windows: [...others, mine], heaps, over, men, has }), gives = page.settled(), all = gives.flat();
    const say = what => `page ${n} (size ${size}, ${unit} pixels a point): ${what}`;
    assert.equal(gives.length, press.hills);
    if (all.length) some++;
    if (gives.some(boxes => boxes.length === 2)) two++;
    for (const boxes of gives) assert.ok(boxes.length <= 2, say('more than two'));
    all.forEach((box, i) => {
      const [x1, x2, y1, y2] = [box.x, box.x + box.width, box.y, box.y + box.height], heap = heaps.find(it => it.y > y1 && y2 <= it.y && (it.owner === 'mine' ? y1 > y - 13 * size : y1 > 880 - 13 * size)), reaches = (what, L, T, R, B) => assert.ok(x1 >= R - 1e-6 || x2 <= L + 1e-6 || y1 >= B - 1e-6 || y2 <= T + 1e-6, say(`${what}: ${JSON.stringify(box)}`));
      assert.ok(heap, say('on no edge'));
      for (const edge of [x1, x2, y1, y2]) assert.ok(Math.abs(edge / u(2) - Math.round(edge / u(2))) < 1e-6, say(`off the grid: ${edge}`));
      assert.ok(x2 - x1 >= u(12) - 1e-6 && y2 > y1, say('too narrow'));
      assert.ok(y2 <= heap.y - u(6) + 1e-6, say('at the edge, where the window is pulled larger'));
      for (let k = Math.floor((x1 - heap.x0) / size * 2); heap.x0 + k * size / 2 < x2 - 1e-6; k++) {
        const drawn = heap.strip.fine[k] * size / 2;
        assert.ok(drawn >= heap.y - y1 - 1e-6, say(`over the snow: ${drawn} pixels drawn, ${heap.y - y1} taken`));
        assert.ok(drawn >= 3 * size && drawn >= u(12) - 1e-6, say(`too little snow: ${drawn}`));
      }
      if (heap.owner === 'mine') assert.ok(x1 >= mine.l + u(14) - 1e-6 && x2 <= mine.r - u(14) + 1e-6, say('at a corner'));
      for (const w of [...others, ...(heap.owner === 'mine' ? [] : [mine])]) {
        reaches('its title bar', w.l, w.t, w.r, w.t + u(44));
        reaches('left of it', w.l - u(8), w.t, w.l, w.b); reaches('right of it', w.r, w.t, w.r + u(8), w.b); reaches('below it', w.l, w.b, w.r, w.b + u(8));
      }
      for (const w of over) reaches('something over the windows', w.l, w.t, w.r, w.b);
      for (const w of men) reaches('a snowman', w.l, -1e6, w.r, 1e6);
      if (has) reaches('the ball', has.x - has.r * size, has.y - has.r * size, has.x + has.r * size, has.y + has.r * size);
      for (const other of all.slice(i + 1)) assert.equal(overlap(box, other), false, say('one over another'));
    });
  }
  assert.ok(some > 100 && two > 30, `${some} pages had any, ${two} a hill with two`);
});

test('a hill counts from three units and twelve points drawn; most of it can be pressed on, and two tops are two hills', () => {
  for (const [size, unit, least] of [[2, 1, 6], [3, 1, 4], [4, 1, 3], [6, 1, 3], [6, 2, 4], [8, 2, 3]]) for (const [deep, any] of [[least - 0.5, false], [least, true]]) {
    const gives = alone({ size, unit, heaps: [heapOf('w', 100, 500, 100, () => deep)] }).settled().flat();
    assert.equal(gives.length > 0, any, `size ${size} at ${unit}: ${deep} units`);
  }
  const hill = (c, mid, high) => high * Math.max(0, Math.cos(Math.min(1, Math.abs(c - mid) / 50) * Math.PI / 2)), size = 4, page = alone({ heaps: [heapOf('w', 100, 500, 120, c => hill(c, 60, 9))] });
  const boxes = page.settled().flat(), area = boxes.reduce((sum, { width, height }) => sum + width * height, 0);
  let most = 0;
  for (let c = 0; c < 120; c++) { const high = hill(c + 0.5, 60, 9) * size; if (high >= 12) most += (high - 6) * size; }
  assert.equal(boxes.length, 2);
  assert.ok(area > 0.7 * most, `${Math.round(area)} of ${Math.round(most)} pixels`);
  const both = alone({ heaps: [heapOf('w', 100, 500, 220, c => Math.max(3, hill(c, 60, 9), hill(c, 160, 7)))] }).settled().filter(it => it.length);
  assert.equal(both.length, 2);
});

test('they are looked at once a second and stay as they are for a little more or less snow; what isn\'t drawn any more goes at once, and each keeps its hill', () => {
  const heap = heapOf('w', 100, 500, 300, c => 3 + 6 * Math.sin(c / 300 * 3 * Math.PI) ** 2), page = alone({ heaps: [heap] }), first = page.settled(), of = () => JSON.stringify(page.gives());
  assert.equal(first.filter(boxes => boxes.length).length, 3);
  // A little more snow here and there, for ten seconds.
  const was = of();
  for (let k = 1; k <= 600; k++) { if (k % 60 === 0) page.draws(heap, c => (c % 40 < 2 ? 3.5 : 3) + 6 * Math.sin(c / 300 * 3 * Math.PI) ** 2); page.step(); assert.equal(of(), was, `frame ${k}`); }
  // Much more: at the next look, not before.
  let changes = 0, last = was;
  for (let k = 0; k < 300; k++) { page.draws(heap, c => 3 + (6 + k / 60) * Math.sin(c / 300 * 3 * Math.PI) ** 2); page.step(); if (of() !== last) { last = of(); changes++; } }
  assert.ok(changes >= 1 && changes <= 5, `${changes} times in ${300 * 16} ms`);
  // One hill is taken away: its boxes are gone in that frame, the others keep theirs, in the same things.
  const before = page.gives();
  page.draws(heap, c => (c < 100 ? 0 : 3 + 11 * Math.sin(c / 300 * 3 * Math.PI) ** 2)); page.step();
  const now = page.gives(), gone = before.findIndex(boxes => boxes[0]?.x < 500);
  assert.deepEqual(now[gone], []);
  before.forEach((boxes, i) => { if (i !== gone) assert.deepEqual(now[i], boxes); });
  page.step(SECOND); page.step(SECOND);
  before.forEach((boxes, i) => { if (i !== gone && boxes.length) assert.ok(page.gives()[i].length && Math.abs(page.gives()[i][0].x - boxes[0].x) < 60, `hill ${i}`); });
});

// The lying snow sinks in one go every few seconds, and a little in every picture as it settles. A pointer that rests on a hill would have to leave it first if it had no boxes for as much as a frame (runtime/things.js).
test('a hill that sinks has boxes in every frame, and none of them is ever over the snow', () => {
  const hill = high => c => high * Math.cos(Math.min(1, Math.abs(c - 60) / 50) * Math.PI / 2) ** 2, fine = c => Math.round(2 * c) / 2, heap = heapOf('mine', 200, 500, 120, hill(9));
  const page = alone({ windows: [{ id: 'mine', l: 200, t: 500, r: 680, b: 700, z: 1 }], heaps: [heap] });
  const first = page.settled().flat(), high = all => Math.max(...all.map(({ y }) => 500 - y));
  assert.ok(first.length);
  for (let k = 1; k <= 500; k++) {                          // (eight seconds, from nine units down to five)
    const top = 9 - k / 125;
    page.draws(heap, hill(top)); page.step();
    const boxes = page.gives().flat();
    assert.equal(boxes.length, first.length, `frame ${k}`);
    for (const { x, y, width } of boxes) for (let c = Math.floor((x - 200) / 4); c < (x + width - 200) / 4; c++) for (const half of [0, 1]) assert.ok(500 - y <= 4 * fine(hill(top)(c + half / 2 + 0.25)) + 1e-6, `frame ${k}, column ${c}: ${500 - y} pixels, of ${4 * top}`);
  }
  assert.ok(high(page.gives().flat()) < high(first) - 8);
});

test('the same four things for good, whatever becomes of the hills; with one in the hand none of their boxes changes', () => {
  const heaps = Array.from({ length: 7 }, (_, i) => heapOf(`w${i}`, 20 + 220 * i, 500, 50, () => 5 + i / 2)), page = alone({ heaps }), gives = page.settled();
  assert.deepEqual(page.things.map(({ id, lets, front }) => [id, lets, front]), [1, 2, 3, 4].map(i => [`snow-${i}`, true, false]));
  assert.ok(gives.every(boxes => boxes.length) && gives.every(([{ x }]) => x > 600), 'the largest four');
  const was = JSON.stringify(gives);
  page.has = { state: 'inHand', x: 1400, y: 480, r: 5 };
  for (let k = 0; k < 200; k++) { page.draws(heaps[6], () => 1); page.step(); assert.equal(JSON.stringify(page.gives()), was); }
  page.has = null; page.step(SECOND);
  assert.notEqual(JSON.stringify(page.gives()), was);
  page.field.heaps.clear(); page.field.mark = 2; page.step(); page.step(SECOND);
  assert.deepEqual([page.things.length, page.gives().flat()], [4, []]);
});
