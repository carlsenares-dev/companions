// The menu's pictures (ui/portrait.js) when the browser gives nothing back for a canvas that is read, as WebKit does when
// the process it draws in is gone or too busy: they are drawn and read once more, and an empty one is never kept.
//   node --test tools/portrait.test.mjs
import { openPage } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { design as read } from './live-runtime.mjs';
import { makeCompanion } from '../engine/companion.js';
import { lazyPicture, mainColor, sprite, sprites } from '../ui/portrait.js';
import { seenOn } from '../ui/recolor.js';

// How the next readings go: 'nothing' (empty pixels), 'error', and after those all of them work: a red picture.
let next = [], reads = 0;
const create = document.createElement;
document.createElement = tag => {
  const el = create(tag);
  if (tag === 'canvas') el.getContext('2d').getImageData = (x, y, w, h) => {
    reads++;
    const how = next.shift();
    if (how === 'error') throw new Error('The object is in an invalid state.');
    const data = new Uint8ClampedArray(w * h * 4);
    if (!how) for (let i = 0; i < data.length; i += 4) data.set([200, 40, 40, 255], i);
    return { data };
  };
  return el;
};
let look = null;
globalThis.IntersectionObserver = class { constructor(tell) { look = tell; } observe() {} unobserve(canvas) { this.done = canvas; } };
console.warn = () => {};

const design = read('bit'), looks = {}, lookOf = name => (looks[name] ??= { ...makeCompanion(design, 1).look, id: `test ${name}` });   // (each test draws one nobody has drawn before)
beforeEach(() => { next = []; reads = 0; openPage(); });

for (const how of ['nothing', 'error']) {
  test(`${how} once: it is drawn and read once more, and that picture is kept`, () => {
    next = [how];
    const first = sprite(design, lookOf(how));
    assert.equal(reads, 2);
    assert.ok(!first.missed && first.w > 10 && first.h > 10, `${first.w} x ${first.h}`);
    assert.equal(sprite(design, lookOf(how)), first);
    assert.equal(reads, 2);
  });

  test(`${how} twice: an empty picture that is not kept`, () => {
    next = [how, how];
    const name = `${how} twice`, [red, blue] = sprites([[design, lookOf(name)], [design, lookOf(`${name}, another`)]]);
    assert.deepEqual([red.missed, red.w, red.h, blue.missed], [true, 1, 1, true]);
    const again = sprite(design, lookOf(name));
    assert.ok(!again.missed && again.w > 10);
  });
}

test('a picture in a list that could not be read is there a little later, or when it comes into view again', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const canvas = lazyPicture([design, lookOf('list')], { w: 36, h: 32 }), there = lazyPicture([design, lookOf('beside it')], { w: 36, h: 32 });
  const painted = one => one.getContext('2d').colors.size > 0, comes = (...all) => look(all.map(target => ({ target, isIntersecting: true })));
  document.body.append(canvas, there);
  next = Array(4).fill('nothing');
  comes(canvas, there);
  assert.deepEqual([painted(canvas), painted(there)], [false, false]);
  t.mock.timers.tick(1500);
  assert.deepEqual([painted(canvas), reads], [false, 4]);
  t.mock.timers.tick(1500);
  assert.deepEqual([painted(canvas), painted(there), reads], [true, true, 5]);
  // It never works: it isn't tried for ever, and is painted when somebody comes back to it.
  const late = lazyPicture([design, lookOf('late')], { w: 36, h: 32 });
  document.body.append(late);
  next = Array(6).fill('nothing');
  comes(late);
  for (let i = 0; i < 40; i++) t.mock.timers.tick(1500);
  assert.deepEqual([painted(late), next.length], [false, 0]);
  comes(late);
  assert.ok(painted(late));
});

test('one that is no longer on the page is not tried again', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const canvas = lazyPicture([design, lookOf('gone')], { w: 36, h: 32 });
  next = ['nothing', 'nothing'];
  look([{ target: canvas, isIntersecting: true }]);
  for (let i = 0; i < 40; i++) t.mock.timers.tick(1500);
  assert.equal(reads, 2);
});

test('the color of a page is found the next time', () => {
  const its = sprite(design, lookOf('color'));
  next = ['error', 'nothing'];
  assert.equal(mainColor(its), null);
  assert.equal(mainColor(its), '#c82828');
});

test('what can be clicked to recolor it is found the next time', () => {
  const tux = read('tux');
  next = ['nothing', 'nothing'];                              // (its pictures)
  const first = seenOn(tux);
  assert.ok(first.length && first.every(({ squares }) => squares.every(its => !its.length)));
  next = [undefined, 'error', 'error'];                       // (the sheet they are laid out on)
  const second = seenOn(tux), third = seenOn(tux);
  assert.notEqual(second, first);
  assert.notEqual(third, second);
  assert.equal(seenOn(tux), third);
});
