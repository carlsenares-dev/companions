// What the website script asks the browser (web/under.js): how a companion that rests is asked about, which of the floor is
// offered, and how many questions a frame and a look have. Without a browser: a page here is a list of boxes, the last one
// on top, and only its buttons are controls. (With one, and with every kind of control: web/test/controls.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { reading } from '../web/dom.js';
import { createUnder, CONTROL } from '../web/under.js';
import { make, pageOf } from './lib/small-dom.mjs';

// Boxes on a page: [element, left, top, right, bottom]. `cost`: ms one question takes.
function stage({ cost = 0 } = {}) {
  const doc = pageOf(make('main')), boxes = [], at = [];
  const page = { t: 1000, epoch: 0, looks: 1, quiet: true, resting: [], surfaces: [], busy: [], rest: [[0, 800]], boxes, at, broken: false };
  doc.elementsFromPoint = (x, y) => {
    at.push([x, y]); page.t += cost;
    if (page.broken) throw new TypeError('Not a function');
    return [...boxes.filter(([, l, t, r, b]) => x >= l && x < r && y >= t && y < b).map(b => b[0]).reverse(), ...(x >= 0 && x < 800 && y >= 0 && y < 600 ? [doc.body, doc.documentElement] : [])];
  };
  const dom = reading(doc), css = new Map();
  dom.style = el => ({ cursor: 'auto', ...css.get(el) });
  dom.matches = (el, what) => (what === CONTROL ? dom.localName(el) === 'button' : what === ':defined' && !!css.get(el)?.defined);
  const under = createUnder(doc, dom, el => el === page.ours, () => page.t);
  return Object.assign(page, { under, css, doc,
    put(el, l, t, r, b) { doc.body.append(el); boxes.push([el, l, t, r, b]); return el; },
    // One frame of 33 ms; how many points were asked about in it.
    frame() {
      const before = at.length, from = page.t;
      page.busy = under.frame(page.t, page.quiet && `${page.epoch}|${page.looks}`, { x1: 0, x2: 800, y: 594, rest: page.rest }, page.resting, page.surfaces, 4);
      page.took = page.t - from; page.t += 33;
      return at.length - before;
    } });
}
const one = (x, y) => ({ l: x, r: x + 56, t: y, b: y + 44 });
const run = (page, frames) => Array.from({ length: frames }, () => page.frame());

test('a component that does not show its inside counts as a control, as does a page that cannot be asked', () => {
  const s = stage(), card = s.put(make('x-card'), 200, 0, 300, 100);
  s.put(make('app-root'), 0, 0, 100, 100); s.css.set(card, { defined: true });
  assert.equal(s.under.controlAt(5, 5), false, 'an unknown element');
  assert.equal(s.under.controlAt(205, 5), true, 'a component');
  assert.equal(s.under.controlAt(400, 5), false, 'the page itself');
  assert.equal(s.under.controlAt(-5, 5), undefined, 'outside the window');
  s.broken = true;
  assert.equal(s.under.controlAt(400, 5), true);
});

test('the settings button skips a partly occupied corner and gives up when checking takes too long', () => {
  const places = [[12, 552], [752, 552]], s = stage(), slow = stage({ cost: 2 });
  s.put(make('button'), 32, 572, 48, 588);
  assert.deepEqual(s.under.corner(places), places[1]);
  assert.equal(slow.under.corner(places), undefined);
  assert.equal(slow.at.length, 2);
});

test('the companions themselves are looked through', () => {
  const s = stage();
  s.put(make('button'), 0, 0, 100, 100);
  s.ours = s.put(make('companions-overlay'), 0, 0, 800, 600);
  assert.equal(s.under.controlAt(5, 5), true);
  assert.equal(s.under.controlAt(400, 5), false);
});

test('one that comes to rest over a control: the control is known within half a second, and nobody goes there again', () => {
  const s = stage();
  s.put(make('button'), 30, 420, 54, 444);                     // (24 px, in the middle of its body)
  run(s, 3);
  s.resting = [one(10, 410), one(200, 410)];
  run(s, 15);
  const there = s.busy;
  assert.ok(there.length && there.every(({ x, y }) => x >= 30 && x < 54 && y >= 420 && y < 444), JSON.stringify(there));
  s.resting = [];
  run(s, 200);
  assert.ok(s.busy.length, 'as long as it is there');
  s.boxes.length = 0;
  run(s, 40);
  assert.deepEqual(s.busy, [], 'and forgotten once it has gone');
});

// (To a browser a button is there from the pixel on that it begins in.)
test('one that stands on top of a button is not over it, though browsers round the point they are asked about', () => {
  for (const top of [500, 500.1, 500.4, 500.6, 500.9]) {
    const s = stage(), exact = s.doc.elementsFromPoint;
    s.rest = [];                                                 // (nothing of the floor is asked about here)
    s.doc.elementsFromPoint = (x, y) => exact(Math.round(x), Math.round(y));
    s.put(make('button'), 0, Math.floor(top), 400, 544);
    s.resting = [{ l: 99.5, r: 155.5, t: top - 32, b: top }];
    run(s, 200);
    assert.deepEqual(s.busy, [], `a button from ${top}`);
    s.resting = [{ l: 99.5, r: 155.5, t: top - 28, b: top + 4 }];      // (sitting there its legs are over it)
    run(s, 40);
    assert.ok(s.busy.length > 0);
  }
});

test('a control known right beside one that rests says nothing of what is under it: there it is still asked', () => {
  const s = stage();
  s.rest = [];
  s.put(make('button'), 60, 425, 126, 435);                    // (its last five columns are under the body)
  s.surfaces = [{ x1: 100, x2: 140, y: 446 }];                 // (known from a place: the point 120, 430)
  run(s, 5);
  assert.deepEqual(s.busy.map(q => [q.x, q.y]), [[120, 430]]);
  s.resting = [{ l: 120.4, r: 176.4, t: 410, b: 454 }];
  run(s, 300);
  assert.ok(s.busy.some(q => q.x >= 121), JSON.stringify(s.busy));
});

test('every point asked about is a whole pixel, wherever a place or a body lies between two; a box without one is not asked about', () => {
  const s = stage();
  s.rest = [[0.4, 90.7]];
  s.surfaces = [{ x1: 10.3, x2: 201, y: 460.7 }, { x1: 300.2, x2: 380.9, y: 200.4, at: 'x2' }];
  s.resting = [{ l: 99.5, r: 155.5, t: 410.3, b: 454.8 }, { l: 500.2, r: 501.9, t: 400, b: 440 }];
  run(s, 60);
  assert.ok(s.at.length > 100 && s.at.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y)), JSON.stringify(s.at.find(([x, y]) => !Number.isInteger(x + y))));
  assert.deepEqual(s.at.filter(([x]) => x > 480 && x < 520), []);
});

test('a control that only passes by under one drives nobody away', () => {
  const s = stage();
  s.resting = [one(10, 410)];
  run(s, 3);
  s.put(make('button'), 0, 400, 100, 500);
  for (let i = 0; i < 30 && !s.at.slice(-10).some(([x, y]) => x < 100 && y > 400 && y < 500); i++) s.frame();
  s.boxes.length = 0;
  run(s, 60);
  assert.deepEqual(s.busy, []);
});

test('a control that appears under one that has long been there is found, also after a scroll', () => {
  for (const scrolled of [false, true]) {
    const s = stage();
    s.resting = [0, 1, 2, 3, 4].map(i => one(100 * i, 410));
    run(s, 100);
    s.put(make('button'), 400, 400, 500, 500);                 // (under the last of five)
    if (scrolled) s.epoch++;
    let frames = 0;
    while (!s.busy.length && frames < 100) { s.frame(); frames++; }
    assert.ok(frames * 33 < (scrolled ? 700 : 1200), `${frames} frames${scrolled ? ' after a scroll' : ''}`);
  }
});

test('a place over a control is known before anybody goes there', () => {
  const s = stage();
  s.put(make('button'), 0, 400, 300, 500);
  s.surfaces = [{ x1: 10, x2: 200, y: 460 }, { x1: 10, x2: 200, y: 300 }];
  run(s, 20);
  assert.deepEqual(s.busy.map(q => [q.x, q.y]), [[105, 444]]);
});

test('what is at the places is known in the first frame of all, so nobody starts over a control', () => {
  const s = stage();
  s.put(make('button'), 300, 100, 500, 144);
  s.surfaces = Array.from({ length: 120 }, (_, i) => ({ x1: 5 * i, x2: 5 * i + 10, y: 500 }));
  s.surfaces.push({ x1: 350, x2: 450, y: 140 });               // (the last of them all: the end of a line inside a button)
  s.frame();
  assert.deepEqual(s.busy.map(q => [q.x, q.y]), [[400, 124]]);
  // At the end of a line one sits right after the last word (or before it, from right to left), wherever the line goes on.
  for (const [at, x] of [['x1', 316], ['x2', 584]]) {
    const line = stage();
    line.put(make('button'), x - 10, 480, x + 10, 500);
    line.surfaces = [{ x1: 300, x2: 600, y: 500, at }];
    line.frame();
    assert.deepEqual(line.busy.map(q => [q.x, q.y]), [[x, 484]], at);
  }
  // On a slow page the rest waits its turn.
  const slow = stage({ cost: 2 });
  slow.surfaces = s.surfaces;
  slow.frame();
  assert.ok(slow.took <= 7, `${slow.took} ms`);
});

test('a control over the floor is known, as high as a body stands there', () => {
  const s = stage();
  s.put(make('button'), 300, 535, 316, 551);                    // (16 x 16 px, high up beside a head)
  s.put(make('button'), 500, 300, 700, 520);                    // (above every head)
  s.put(make('button'), 760, 560, 800, 600);
  run(s, 20);
  assert.deepEqual(s.busy.map(q => q.x).sort(), [304, 768, 768, 784, 784, 799, 799]);
});

test('the floor is asked about a little in each frame, only what the walk leaves of it; then nothing is asked until the page has changed or scrolled, and settled', () => {
  const s = stage({ cost: 0.004 });
  const first = () => { const each = run(s, 30); assert.ok(Math.max(...each) <= 24, `${Math.max(...each)} in one frame`); return each.reduce((a, b) => a + b); };
  assert.equal(first(), 51 * 4);
  assert.equal(first(), 0, 'nobody rests, nothing changes');
  s.epoch++; s.quiet = false;
  assert.equal(first(), 0, 'while it scrolls');
  s.quiet = true; s.rest = [[0, 100], [700, 800]];
  assert.equal(first(), 2 * 8 * 4, 'once it has stopped');
  s.looks++; s.rest = [];
  assert.equal(first(), 0, 'no floor left');
});

test('five at rest: a few questions a frame, and never more', () => {
  const s = stage({ cost: 0.004 });
  s.resting = [0, 1, 2, 3, 4].map(i => one(100 * i, 410));
  s.surfaces = Array.from({ length: 80 }, (_, i) => ({ x1: 10, x2: 200, y: 40 + 5 * i }));
  s.frame();
  const each = run(s, 300);
  assert.ok(Math.max(...each) <= 24, `${Math.max(...each)} in one frame`);
  assert.ok(each.reduce((a, b) => a + b) / 300 < 14, 'on average');
});

test('after a pause those who rest are asked about first: a control that came meanwhile is known at once, however long the queue is', () => {
  const s = stage({ cost: 0.05 });                              // (five questions a frame)
  for (let i = 0; i < 12; i++) s.put(make('button'), 60 * i, 200, 60 * i + 40, 240);
  s.surfaces = Array.from({ length: 12 }, (_, i) => ({ x1: 60 * i, x2: 60 * i + 40, y: 236 }));
  s.resting = [one(10, 410)];
  run(s, 400);
  assert.equal(s.busy.length, 12, 'the queue: controls that are asked about again and again');
  s.put(make('button'), 0, 400, 100, 500);
  s.t += 5000; s.epoch++; s.under.back();
  const from = s.at.length;
  s.frame();
  const first = s.at.slice(from);
  assert.ok(first.length > 2 && first.every(([, y]) => y >= 410), JSON.stringify(first));
  let frames = 1;
  while (!s.busy.some(q => q.y >= 410) && frames < 50) { s.frame(); frames++; }
  assert.ok(frames * 33 <= 250, `known after ${frames} frames`);
  run(s, 60);
  assert.ok(s.at.slice(-60).some(([, y]) => y < 300), 'then the queue goes on');
  s.boxes.length = 0;
  run(s, 60);
  assert.deepEqual(s.busy, []);
});

test('where one question takes long there are fewer, and the floor and all who rest still get their turn', () => {
  const s = stage({ cost: 0.4 });                               // (a flat list of 20,000 rows)
  s.put(make('button'), 400, 400, 500, 500); s.put(make('button'), 700, 560, 800, 600);
  s.resting = [0, 1, 2, 3, 4].map(i => one(100 * i, 410));
  let all = 0, frames = 0;
  s.frame();
  assert.ok(s.took < 0.9, `the first frame took ${s.took} ms`);
  while (!s.busy.length && frames < 400) { s.frame(); all += s.took; frames++; }
  assert.ok(frames * 33 < 5000, `found after ${frames} frames`);
  assert.ok(all / frames < 0.3, `${all / frames} ms a frame`);
  run(s, 1500);
  assert.ok(s.busy.some(q => q.x > 700), 'the floor too');
});
