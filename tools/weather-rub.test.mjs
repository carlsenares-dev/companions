// A snowball of one's own (engine/weather/rub.js): the pointer rubbed to and fro through the snow on an edge rolls one together beside it, and whatever else a pointer does there changes nothing.
//   node --test tools/weather-rub.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { hooks } from '../engine/hooks.js';
import * as fx from '../engine/particles.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const S = 4, SECOND = 1000, { rub, ball: { size } } = SNOW_WEATHER, TOP = 520;
let desk = null;
afterEach(async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); });
const page = async (more = {}) => { await desk?.close(); desk = null; desk = await snowballDesk(['clawd'], more); desk.world.place('clawd', 'floor', 100); return desk; };
// To and fro between two places at one height, so many times, each in so many ms; it comes there from above.
const strokes = (n, { x = 800, wide = 16 * S, y = TOP - 2 * S, ms = 260 } = {}) => [{ x, y: y - 60, ms: 200 }, { x, y, ms: 60 }, ...Array.from({ length: n }, (_, i) => ({ x: i % 2 ? x : x + wide, y, ms }))];
const snow = () => Array.from({ length: 300 }, (_, c) => +desk.depth(202 + c * S).toFixed(6));
const untouched = async (what, does) => {
  const before = snow(); let fast = 0;
  await does();
  if (hooks.weather && desk.weather.level() === 'fast') fast++;
  await desk.play(700);
  assert.deepEqual([desk.ball(), fast, snow().filter((h, i) => h < before[i] - 1e-6).length], [null, 0, 0], what);      // (it snows: a track from before fills up again)
};
const quiet = more => ({ host: { idle: () => Infinity }, lies: 2.5, ...more });      // (nobody there for the companions' first one, and too little snow to press into: tools/weather-press.test.mjs)

test('three strokes to and fro through the snow, and a ball rolls together beside the pointer; it lies there and twinkles, and can be taken and thrown', async () => {
  for (const every of [16, 333]) {                                        // (as few frames as a page may draw while snow only lies)
    await page(quiet({ every }));
    desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
    const before = snow().reduce((a, b) => a + b, 0);
    await desk.mouse.moves(strokes(3));
    await desk.play(every * 3);
    assert.ok(desk.ball(), `a frame every ${every} ms`);
    await desk.play(rub.forms + 100);
    const it = desk.ball(), p = desk.mouse.at;
    assert.deepEqual([it.state, it.r], ['lying', size]);
    assert.ok(Math.abs(it.y - (TOP - 3 * S)) <= size * S, 'on that edge');
    const far = Math.abs(it.x - p.x) / S;
    assert.ok(far >= size + rub.beside - 0.5 && far <= 24, `${far} units from the pointer`);
    assert.ok(snow().reduce((a, b) => a + b, 0) < before - 5, 'there is a track');
    await desk.grab();
    assert.equal(desk.ball().state, 'inHand');
  }
});

test('the first turn already leaves a track and asks for every frame, and no frame more once the pointer is still', async () => {
  await page(quiet());
  desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
  const before = snow();
  await desk.mouse.moves(strokes(1));
  assert.deepEqual([desk.weather.level() === 'fast', snow()], [false, before], 'one stroke is nothing');
  await desk.mouse.moves([{ x: 800, y: TOP - 2 * S, ms: 200 }]);
  assert.equal(desk.weather.level(), 'fast');
  const lower = snow().filter((h, i) => h < before[i] - 0.1).length;
  assert.ok(lower >= 4 && lower <= 18, `${lower} columns lower`);
  await desk.play(2500);
  assert.notEqual(desk.weather.level(), 'fast');
  assert.equal(desk.ball(), null, 'two strokes are no ball');
});

test('a click at the pointer right after the rubbing is not for the ball, also where the pointer went over it; once it was beside it, it is', async () => {
  await page(quiet());
  desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
  await desk.mouse.moves(strokes(3));
  assert.equal(desk.mouse.down(), false, 'as it begins'); desk.mouse.up();
  await desk.until(() => desk.ball());
  const { x, y } = desk.ball();
  desk.mouse.to({ x, y });
  await desk.until(() => desk.ball().state === 'lying');
  desk.mouse.to({ x: desk.ball().x, y: desk.ball().y });
  await desk.play(500);
  assert.deepEqual([desk.boxes(), desk.mouse.down()], [null, false], 'under the pointer'); desk.mouse.up();
  desk.mouse.to({ x: desk.ball().x, y: desk.ball().y - 100 }); await desk.play(200);
  assert.ok(desk.boxes());
  assert.ok(desk.mouse.press(), 'pressed on');
  assert.equal(desk.ball().state, 'inHand');
});

test('where a hill can be pressed into nobody has to rub: the pointer going to and fro there changes nothing, and a press is for the hill', async () => {
  await page(quiet({ lies: 6 }));
  desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
  await untouched('rubbed', () => desk.mouse.moves(strokes(6)));
  assert.equal(desk.mouse.down().thing, desk.hills().find(({ parts }) => parts[0].y < TOP).id);
  desk.mouse.up();
});

test('whatever else a pointer does there changes no column and gives no ball', async () => {
  await page(quiet());
  desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
  const low = TOP - 2 * S;
  await untouched('one long pass', () => desk.mouse.moves(strokes(1, { wide: 400, ms: 500 })));
  await untouched('across it, down and up', () => desk.mouse.moves([{ x: 700, y: 400, ms: 100 }, { x: 760, y: 600, ms: 160 }, { x: 800, y: 420, ms: 160 }, { x: 820, y: 640, ms: 160 }]));
  await untouched('small strokes', () => desk.mouse.moves(strokes(8, { wide: (rub.wide - 1) * S, ms: 120 })));
  await untouched('along the title bar, under the edge', () => desk.mouse.moves(strokes(5, { y: TOP + 3 })));
  await untouched('well above the snow', () => desk.mouse.moves(strokes(5, { y: TOP - (3 + rub.above + 2) * S })));
  await untouched('up and down at the edge for its size', () => desk.mouse.moves([{ x: 800, y: low, ms: 100 }, ...Array.from({ length: 10 }, (_, i) => ({ x: 800 + (i % 2), y: i % 2 ? TOP + 4 : low, ms: 90 }))]));
  // (Slow ones leave a track, but there is no ball.)
  await desk.mouse.moves(strokes(4, { ms: rub.within })); await desk.play(700);
  assert.equal(desk.ball(), null, 'slow ones');
});

test('with a button down it is somebody else\'s drag, and for a second after it, too; and with the wheel', async () => {
  await page(quiet());
  desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
  await desk.mouse.moves(strokes(0));
  await untouched('dragging', async () => { desk.mouse.down(); await desk.mouse.moves(strokes(5).slice(2)); desk.mouse.up(); await desk.play(rub.after); });
  await desk.mouse.moves(strokes(0));
  // A press in the middle of it: the first strokes don't count any more. (They left their track.)
  await desk.mouse.moves(strokes(2).slice(2));
  desk.mouse.down(); desk.mouse.up();
  await desk.mouse.moves(strokes(2, { ms: 200 }).slice(2));
  await desk.play(rub.after);
  assert.equal(desk.ball(), null, 'a press in the middle');
  await desk.play(3 * SECOND);
  await untouched('right after a press', async () => { desk.mouse.down(); desk.mouse.up(); await desk.mouse.moves(strokes(3, { ms: 220 }).slice(2)); });
  await desk.play(3 * SECOND);
  await untouched('while it scrolls', async () => { for (let i = 0; i < 4; i++) { desk.hears({ type: 'activity' }); await desk.mouse.moves(strokes(1).slice(2).map(one => ({ ...one, x: i % 2 ? 800 : 864 }))); } });
});

test('switched off, nothing; and with less motion the same without specks', async () => {
  const specks = async () => { let most = 0; for (const step of strokes(3)) { await desk.mouse.moves([step]); most = Math.max(most, fx.count()); } return most; };
  await page(quiet());
  desk.snows({ balls: false });
  desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
  await untouched('no snowballs', () => desk.mouse.moves(strokes(4)));
  const had = globalThis.matchMedia;
  try {
    for (const matches of [false, true]) {
      globalThis.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} });
      await page(quiet());
      desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
      const n = await specks();
      assert.equal(n > 0, !matches, `${n} specks`);
      await desk.play(900);
      assert.equal(desk.ball()?.state, 'lying');
    }
  } finally { if (had) globalThis.matchMedia = had; else delete globalThis.matchMedia; }
});

test('rubbing on beside one that lies there makes it larger; one that lies somewhere else makes room for the new one', async () => {
  await page(quiet({ windows: [[200, 760, 520], [820, 1400, 520]] }));
  desk.mouse.to({ x: 500, y: 300 }); await desk.play(1500);
  await desk.mouse.moves(strokes(3, { x: 480 }));
  await desk.play(rub.forms + 200);
  const first = desk.ball();
  await desk.mouse.moves(strokes(4, { x: 480 }).slice(3));    // (three more, from where it is)
  await desk.play(300);
  assert.equal(desk.ball(), first);
  assert.ok(first.r > size + 0.8, `${first.r}`);
  await desk.mouse.moves(strokes(3, { x: 1100 }));
  await desk.play(rub.forms + 400);
  assert.notEqual(desk.ball(), first);
  assert.deepEqual([desk.ball().state, desk.ball().r, desk.ball().x > 820], ['lying', size, true]);
});

test('one that lies there and is rubbed larger can be taken at once: it grows where it lies, also under the pointer', async () => {
  // (Rubbed on from its left and from its right. `over`: to and fro across it, and it grows with the pointer on it; otherwise up to its middle, and it grows just before the pointer comes to it.)
  for (const every of [16, 33]) for (const side of [-1, 1]) for (const over of [true, false]) {
    await page(quiet({ every }));
    desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
    await desk.mouse.moves(strokes(3));
    await desk.until(() => desk.ball()?.state === 'lying'); await desk.play(300);
    const { x, r } = desk.ball(), y = TOP - 2 * S, from = x + side * (over ? 8 : 16) * S, to = over ? x - side * 8 * S : x, way = `a frame every ${every} ms, side ${side}, ${over ? 'across' : 'up to'} it`;
    const low = desk.ball().y + r * S, on = () => Math.abs(desk.mouse.at.x - x) < 2.5 * S;
    desk.mouse.to({ x: from, y: y - 60 }); await desk.play(200);
    assert.ok(desk.boxes(), 'it can be taken');
    await desk.mouse.moves([{ x: from, y, ms: 60 }, { x: to, y, ms: 240 }, { x: from, y, ms: 240 }]);
    // The stroke with which it grows, until the pointer is well on it; in all that time the host has its boxes in every frame.
    for (let k = 0; k < 240 && !(desk.ball().r > r && on()); k += 8) {
      const p = desk.mouse.at; await desk.mouse.moves([{ x: p.x + Math.sign(to - from) * Math.min(Math.abs(to - p.x), 2.4), y, ms: 8 }]);
      assert.ok(desk.boxes(), `${way}: its boxes, ${k} ms on`);
      assert.ok(Math.abs(desk.ball().y + desk.ball().r * S - low) < 0.5, `${way}: on the edge, ${k} ms on`);
    }
    assert.ok(desk.ball().r > r && on(), `${way}: larger, and the pointer on it`);
    await desk.world.frame(every); await desk.world.frame(every);
    assert.ok(desk.mouse.down(), `${way}: pressed on`);
    assert.equal(desk.ball().state, 'inHand', way);
    desk.mouse.up();
  }
});

test('where hardly any snow lies there is none, and none where a snowball hangs in the hand', async () => {
  await page(quiet({ lies: 0.4 }));
  desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
  await desk.mouse.moves(strokes(4, { y: TOP - 6 }));
  await desk.play(900);
  assert.equal(desk.ball(), null);
});

test('a thousand crossings, drags along title bars and pulls at an edge give no ball and change no column', async () => {
  await page(quiet({ every: 48, lies: 3 }));                  // (also where one can press into the snow: at the edge itself that isn't so)
  desk.mouse.to({ x: 800, y: 300 }); await desk.play(1500);
  const random = randomFrom(seedOf('a thousand ways')), between = (lo, hi) => lo + random() * (hi - lo), before = snow();
  for (let n = 0; n < 1000; n++) {
    const what = n % 3;
    if (what === 0) await desk.mouse.moves([{ x: between(150, 1450), y: between(300, 500), ms: between(40, 160) }, { x: between(150, 1450), y: between(540, 860), ms: between(60, 300) }]);
    else {
      const x = between(220, 1380), y = what === 1 ? between(TOP + 1, TOP + 28) : between(TOP - 5, TOP + 5);
      await desk.mouse.moves([{ x, y: what === 1 ? y : TOP - 60, ms: 40 }, { x, y, ms: 30 }]);
      desk.mouse.down();
      for (let k = 0; k < 4; k++) await desk.mouse.moves([what === 1 ? { x: x + between(-80, 80), y: y + between(-30, 8), ms: 60 } : { x: x + between(-60, 60), y: y + between(-20, 20), ms: 60 }]);
      desk.mouse.up();
      await desk.mouse.moves([{ x: x + between(-40, 40), y: TOP + between(60, 200), ms: 60 }]);
    }
    assert.equal(desk.ball(), null, `way ${n}`);
  }
  assert.deepEqual(snow().filter((h, i) => Math.abs(h - before[i]) > 1e-6).length, 0);
});
