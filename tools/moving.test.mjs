// Companions that move on the spot in a page of the menu (ui/moving.js): what is drawn and when, on canvases that only write
// down what is drawn on them. What it looks like is for eyes.   node --test tools/moving.test.mjs
import './lib/pretend-page.mjs';                               // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawing } from './lib/drawn-sources.mjs';
import { LoggedCanvas } from './lib/logged-canvas.mjs';
import { env } from '../engine/core.js';
import { holdIdle, idleIsHeld } from '../engine/companion.js';
import { look } from '../engine/lost.js';
import { build } from '../maker/plans/free.js';
import { movingPictures } from '../ui/moving.js';

const ART = ['.BBBBBB.', 'BBBBBBBB', 'BBWBBWBB', 'BBBBBBBB', '.BBBBBB.'], EYES = { how: 'added', style: 'pupil', at: [[2, 2], [5, 2]] };
const DARK = '#1f78c2', of = (kind, more = {}) => build(drawing(ART, { kind, eyes: EYES, ...more }), { name: 'Pebble' }).design;
const WALKS = of('legs', { legs: { how: 'added', style: 'block', cols: [1, 5], width: 2, length: 2, color: DARK } }), HOPS = of('noLegs'), FLOATS = of('floats');
assert.deepEqual([WALKS, HOPS, FLOATS].map(({ body: { legs } }) => [legs.style ?? 'stick', legs.length > 0]), [['block', true], ['none', false], ['none', true]]);
const MS = 10;                                                 // one frame

// A page whose frames come when they're told to. calm: less motion is set in the system. ratio: the screen's pixels for each of the page's.
const REAL = [[globalThis, 'requestAnimationFrame'], [globalThis, 'cancelAnimationFrame'], [globalThis, 'matchMedia'], [globalThis, 'devicePixelRatio'], [performance, 'now'], [document, 'createElement'], [document, 'visibilityState']]
  .map(([where, key]) => [where, key, Object.getOwnPropertyDescriptor(where, key)]);
function page(t, { calm = false, ratio = 1 } = {}) {
  let now = 5000, wanted = new Map(), n = 0;
  const asked = new Map(), set = (key, value, where = globalThis) => Object.defineProperty(where, key, { value, configurable: true, writable: true });
  t.after(() => { for (const [where, key, own] of REAL) if (own) Object.defineProperty(where, key, own); else delete where[key]; });
  set('now', () => now, performance);
  set('createElement', () => Object.assign(new LoggedCanvas(), { addEventListener() {} }), document);
  set('requestAnimationFrame', does => { wanted.set(++n, does); return n; });
  set('cancelAnimationFrame', id => wanted.delete(id));
  set('devicePixelRatio', ratio);
  set('matchMedia', query => {
    if (!asked.has(query)) asked.set(query, { matches: query.includes('reduced-motion') && calm, heard: new Set(), addEventListener(_, does) { this.heard.add(does); }, removeEventListener(_, does) { this.heard.delete(does); } });
    return asked.get(query);
  });
  const hide = on => { set('visibilityState', on ? 'hidden' : 'visible', document); document.hear({ type: 'visibilitychange' }); };
  const canvas = (w = 160, h = 120) => Object.assign(new LoggedCanvas(w, h), { style: {} });
  return {
    canvas, hide, waiting: () => wanted.size, heard: () => [...asked.values()].reduce((sum, { heard }) => sum + heard.size, 0),
    calm(on) { const all = [...asked].filter(([query]) => query.includes('reduced-motion')); for (const [, one] of all) { one.matches = on; for (const does of one.heard) does(); } },
    zoom(to) { set('devicePixelRatio', to); for (const [query, one] of asked) if (query.includes('resolution')) for (const does of [...one.heard]) does(); },
    later(ms) { now += ms; },
    // ms go by, a frame at a time. each(ms): after every one.
    run(ms, each) { for (let i = 1; i <= ms / MS; i++) { now += MS; const due = [...wanted.values()]; wanted = new Map(); for (const does of due) does(now); each?.(i * MS); } },
    start(designs, { size } = {}) { const list = designs.map(design => ({ design, canvas: canvas(...size ?? []) })), moving = movingPictures(list); t.after(moving.stop); return { ...moving, list, seen: () => list.map(one => shown(one.canvas)) }; },
  };
}
// What is on a canvas, in a word: the same word, the same picture.
const shown = canvas => `${canvas.size} ${canvas.own.copy().digest('hex')}`;
// The pictures one shows in `ms`, in a row, each with when it came.
function film(p, m, ms, n = 0) {
  const row = [{ at: 0, pic: m.seen()[n] }];
  p.run(ms, at => { const pic = m.seen()[n]; if (pic !== row.at(-1).pic) row.push({ at, pic }); });
  return row;
}
const kinds = row => new Set(row.map(({ pic }) => pic)).size;

test('one with legs walks for two seconds, a step every 110 ms, stands for one, and begins again; and it blinks', t => {
  const p = page(t), m = p.start([WALKS]), row = film(p, m, 12000);
  assert.deepEqual(row.slice(0, 6).map(({ at }) => at), [0, 110, 220, 330, 440, 550]);
  assert.deepEqual([row[0].pic === row[2].pic, row[1].pic === row[3].pic, row[0].pic === row[1].pic], [true, true, false]);
  assert.ok(!row.some(({ at }) => at > 2100 && at < 3000), 'it stands');
  assert.deepEqual(row.filter(({ at }) => at > 3000 && at < 3400).map(({ at }) => at), [3110, 3220, 3330], 'and walks on');
  assert.equal(kinds(row.filter(({ at }) => at < 1900)), 2, 'two steps, by turns');
  assert.ok(kinds(row) > 2, 'and with its eyes shut');
});

test('one without legs hops: down, up in small ways, down; a floating one rises and sinks once', t => {
  const p = page(t), hops = p.start([HOPS]), row = film(p, hops, 2000);
  assert.equal(row.filter(({ pic }) => pic === row[0].pic).length >= 4, true, 'four hops, each begins alike');
  assert.ok(kinds(row) > 10, `${kinds(row)}`);
  hops.stop();
  const floats = p.start([FLOATS]), way = film(p, floats, 3000), first = way.filter(({ at }) => at < 1000), then = way.filter(({ at }) => at > 1000 && at < 1900);
  assert.ok(first.length > 10, `${first.length}`);
  assert.equal(new Set(first.map(({ pic }) => pic)).size, first.length, 'all the way up');
  assert.ok(then.every(({ pic }) => first.some(one => one.pic === pic)), 'and down the same way');
  assert.equal(way.at(-1).pic, first[0].pic);
});

// Every box that is drawn on a canvas from now on, turned ones by the box around them: [left, top, right, bottom], and whether it lies on whole pixels.
function boxes(canvas) {
  const drawn = [], { pen } = canvas, stack = [];
  let at = { x: 0, y: 0, turn: 0 };
  const add = (x, y, w, h) => {
    const c = Math.cos(at.turn), s = Math.sin(at.turn), all = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([u, v]) => [at.x + u * c - v * s, at.y + u * s + v * c]), box = [Math.min(...all.map(q => q[0])), Math.min(...all.map(q => q[1])), Math.max(...all.map(q => q[0])), Math.max(...all.map(q => q[1]))];
    drawn.push({ box, whole: !at.turn && box.every(Number.isInteger) });
  };
  const does = {
    save: () => stack.push(at), restore: () => { at = stack.pop(); }, translate(x, y) { assert.equal(at.turn, 0); at = { ...at, x: at.x + x, y: at.y + y }; }, rotate(turn) { at = { ...at, turn: at.turn + turn }; },
    fillRect: add, drawImage: (_, x, y, w, h) => add(x, y, w, h),
  };
  canvas.getContext = () => new Proxy(pen, { get: (_, key) => (Object.hasOwn(does, key) ? (...args) => { does[key](...args); pen[key](...args); } : pen[key]), set: (_, key, value) => { pen[key] = value; return true; } });
  return { drawn, clear: () => drawn.splice(0) };
}

test('nothing is cut off, whatever it does, and what isn\'t turned lies on whole pixels', t => {
  const wide = ['BBBBBBBBBBBBBBBBBBBB', 'BBBBWBBBBBBBBBWBBBBB', 'BBBBBBBBBBBBBBBBBBBB', 'BBBBBBBBBBBBBBBBBBBB'], arms = { how: 'added', style: 'block', row: 1, width: 2, length: 4, color: DARK, hand: DARK };
  const long = build(drawing(wide, { kind: 'legs', eyes: { how: 'added', style: 'pupil', at: [[4, 1], [14, 1]] }, arms, legs: { how: 'added', style: 'block', cols: [1, 5, 13, 17], width: 2, length: 4, color: DARK } }), { name: 'Pebble' }).design;
  const stick = of('legs', { legs: { how: 'added', cols: [1, 6], color: DARK }, arms: { how: 'added', row: 2, color: DARK } });
  assert.deepEqual([long.body.arms?.style, stick.body.arms?.row], ['block', 2]);
  // (Alone and in a low canvas it's the height that says how large one is.)
  const LOW = [[400, 44]], groups = [[[WALKS, HOPS, FLOATS, long, stick], [[160, 120], [90, 90], [61, 200]]], [[HOPS], LOW], [[FLOATS], LOW], [[WALKS], LOW]];
  for (const ratio of [1, 1.25, 2]) for (const [designs, sizes] of groups) for (const size of sizes) {
    const p = page(t, { ratio }), list = designs.map(design => ({ design, canvas: p.canvas(...size) })), all = list.map(({ canvas }) => boxes(canvas)), moving = movingPictures(list);
    p.run(7000);
    moving.stop();
    const feet = [];
    all.forEach(({ drawn }, i) => {
      const { design, canvas: { size: [w, tall] } } = list[i], label = `${i} of ${designs.length} at ${ratio} in ${size}`, out = drawn.find(({ box: [l, top, r, b] }) => !(l >= 0 && top >= 0 && r <= w && b <= tall));
      assert.ok(drawn.length > 100, label);
      assert.equal(out, undefined, `${label}: ${JSON.stringify(out)}`);
      assert.ok(drawn.some(({ whole }) => whole), label);
      if (design === HOPS || design === FLOATS) assert.ok(drawn.every(({ whole }) => whole), label);
      if (design !== FLOATS && Number.isInteger(ratio)) feet.push(Math.max(...drawn.filter(({ whole }) => whole).map(({ box }) => box[3])));
    });
    assert.ok(new Set(feet).size <= 1, `their feet are on one line: ${feet}`);
  }
});

test('in every second step all of it is a little higher, so walking shows from the front as well', t => {
  const p = page(t), canvas = p.canvas(), { drawn, clear } = boxes(canvas), moving = movingPictures([{ canvas, design: WALKS }]);
  const body = () => { const top = Math.min(...drawn.map(({ box }) => box[1])); clear(); return top; }, low = body();
  p.run(110);
  const high = body();
  p.run(110);
  assert.ok(high < low, `${high} above ${low}`);
  assert.equal(body(), low);
  moving.stop();
});

test('they stand on one line, and a square is as large in each of them', t => {
  const p = page(t, { calm: true }), big = build(drawing(Array(20).fill('B'.repeat(24)), { eyes: EYES }), { name: 'Pebble' }).design, list = [HOPS, big].map(design => ({ design, canvas: p.canvas() })), all = list.map(({ canvas }) => boxes(canvas));
  const moving = movingPictures(list), around = all.map(({ drawn }) => [0, 1, 2, 3].map(n => Math[n < 2 ? 'min' : 'max'](...drawn.map(({ box }) => box[n]))));
  assert.equal(around[0][3], around[1][3], 'one line');
  const wide = around.map(([l, , r]) => r - l), s = wide[1] / 24;
  assert.ok(Number.isInteger(s) && s > 1, `${s}`);
  assert.equal(wide[0], 8 * s);
  assert.ok(Math.abs((around[0][0] + around[0][2]) / 2 - 80) <= s, 'in the middle');
  moving.stop();
});

test('several don\'t move in step', t => {
  const p = page(t), m = p.start([WALKS, WALKS, WALKS]);
  let together = 0, stand = [0, 0, 0], before = m.seen();
  p.run(9000, () => { const now = m.seen(), changed = now.map((pic, i) => pic !== before[i]); if (changed.every(Boolean)) together++; changed.forEach((yes, i) => { if (yes) stand[i]++; }); before = now; });
  assert.equal(together, 0, 'at any time one of them stands');
  assert.ok(stand.every(n => n > 40), stand.join());
});

test('it draws only what changed, and leaves the engine as it was', t => {
  const was = idleIsHeld(); holdIdle(false); t.after(() => holdIdle(was));      // (others before this may have left them held)
  const p = page(t), before = env.ctx, m = p.start([WALKS]);
  let sizes = 0;
  const { canvas } = m.list[0], own = Object.getOwnPropertyDescriptor(LoggedCanvas.prototype, 'width');
  Object.defineProperty(canvas, 'width', { get: own.get, set(v) { sizes++; own.set.call(this, v); } });
  p.run(1100);
  assert.equal(sizes, 10, '110 frames, ten steps');
  assert.deepEqual([env.ctx === before, idleIsHeld()], [true, false]);
});

test('each square is a whole number of the screen\'s pixels, on every screen, and they stand as large in the page', t => {
  for (const ratio of [1, 1.25, 1.5, 2, 3]) {
    const p = page(t, { ratio }), m = p.start([WALKS, FLOATS]);
    for (const { canvas } of m.list) assert.deepEqual([canvas.size, canvas.style.width, canvas.style.height], [[Math.round(160 * ratio), Math.round(120 * ratio)], '160px', '120px']);
    m.stop();
  }
  const p = page(t), m = p.start([WALKS]), small = m.seen()[0];
  p.zoom(2);
  assert.deepEqual([m.list[0].canvas.size, m.list[0].canvas.style.width], [[320, 240], '160px']);
  assert.notEqual(m.seen()[0], small);
  p.zoom(1);
  assert.equal(m.list[0].canvas.size[0], 160, 'and back');
});

test('with less motion they stand, and only the one that is pointed at moves', t => {
  const p = page(t, { calm: true }), m = p.start([WALKS, HOPS, FLOATS]), still = m.seen();
  assert.equal(p.waiting(), 0, 'nothing is waited for');
  p.run(3000);
  assert.deepEqual(m.seen(), still);
  m.point(1);
  const moved = [new Set(), new Set(), new Set()];
  p.run(2000, () => m.seen().forEach((pic, i) => moved[i].add(pic)));
  assert.deepEqual([moved[0].size, moved[1].size > 5, moved[2].size], [1, true, 1]);
  m.point(2);
  assert.equal(m.seen()[1], still[1], 'the one before stands at once');
  p.run(500);
  assert.notEqual(m.seen()[2], still[2]);
  m.point(null);
  assert.deepEqual(m.seen(), still);
  p.run(100);
  assert.equal(p.waiting(), 0);
  // Changed while they're there.
  p.calm(false);
  assert.equal(p.waiting(), 1);
  const now = [new Set(), new Set(), new Set()];
  p.run(3000, () => m.seen().forEach((pic, i) => now[i].add(pic)));
  assert.ok(now.every(({ size }) => size > 1));
  p.calm(true);
  assert.deepEqual(m.seen(), still);
});

test('at rest they stand and nothing is asked for; a hidden page asks for nothing either; after both they go on', t => {
  const p = page(t), m = p.start([WALKS, HOPS]);
  p.run(700);
  m.rest(true);
  const still = m.seen();
  assert.equal(p.waiting(), 0);
  m.point(0);
  p.run(500);
  assert.deepEqual([m.seen(), p.waiting()], [still, 0]);
  m.rest(false);
  assert.equal(p.waiting(), 1);
  p.run(300);
  assert.notDeepEqual(m.seen(), still);
  p.hide(true);
  const hidden = m.seen();
  assert.equal(p.waiting(), 0);
  p.later(60000);
  p.hide(false);
  assert.deepEqual([m.seen(), p.waiting()], [hidden, 1], 'where they were');
});

test('lost pictures are drawn again, also with less motion and at rest', t => {
  const p = page(t, { calm: true }), m = p.start([WALKS, HOPS]), still = m.seen(), lose = () => { for (const { canvas } of m.list) canvas.width = canvas.width; };
  lose();
  assert.notDeepEqual(m.seen(), still);
  look(true);
  assert.deepEqual(m.seen(), still);
  m.rest(true);
  lose();
  look(true);
  assert.deepEqual(m.seen(), still);
});

test('stopped, nothing of it is left: no frame, nobody listening, no drawing', t => {
  const p = page(t), m = p.start([WALKS]);
  p.run(200);
  m.stop();
  const last = m.seen();
  assert.deepEqual([p.waiting(), p.heard()], [0, 0]);
  m.point(0); m.rest(true); m.rest(false); m.stop();
  p.hide(true); p.hide(false);
  look(true);
  p.run(500);
  assert.deepEqual([m.seen(), p.waiting()], [last, 0]);
  // (Pictures that got lost are laid out anew, for which the screen's pixels are asked for: nobody does that any more.)
  let asked = 0;
  Object.defineProperty(globalThis, 'devicePixelRatio', { configurable: true, get() { asked++; return 1; } });
  for (const { canvas } of m.list) canvas.width = canvas.width;
  look(true);
  assert.equal(asked, 0);
});

test('one that can\'t be drawn leaves its place empty, and the others move', t => {
  const { mock: said } = t.mock.method(console, 'error', () => {}), p = page(t), m = p.start([{ ...HOPS, body: null }, WALKS]);
  assert.equal(said.callCount(), 1);
  const [empty, walks] = m.seen();
  p.run(500);
  assert.equal(m.seen()[0], empty);
  p.run(110);
  assert.notEqual(m.seen()[1], walks);
  assert.equal(said.callCount(), 1, 'said once');
  const none = p.start([]);
  none.point(0); none.rest(true); none.stop();
});
