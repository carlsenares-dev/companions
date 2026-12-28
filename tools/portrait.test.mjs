// The menu's pictures (ui/portrait.js) when the browser gives nothing back for a canvas that is read, as WebKit does when
// the process it draws in is gone or too busy: they are drawn and read once more, and an empty one is never kept. And what is
// there already when that process is gone (ui/lost.js): it's empty then, and is drawn again.
//   node --test tools/portrait.test.mjs
import { openPage, send } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test, { beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { design as read } from './live-runtime.mjs';
import { makeCompanion } from '../engine/companion.js';
import { lazyPicture, sprite, sprites } from '../ui/portrait.js';
import { pic, EVEN } from '../ui/menu/pics.js';
import { seenOn } from '../ui/recolor.js';
import { glance, whenLost } from '../ui/lost.js';

// How the next readings go: 'nothing' (empty pixels), 'error', and after those all of them work: a red picture.
// isGone: the process that draws has ended since the last picture was drawn (engine/lost.js looks at a single pixel for that).
let next = [], reads = 0, made = 0, isGone = false;
const create = document.createElement;
document.createElement = tag => {
  const el = create(tag);
  if (tag === 'canvas') made++;
  if (tag === 'canvas') el.getContext('2d').getImageData = (x, y, w, h) => {
    if (el.width === 1 && el.height === 1) { const was = isGone; isGone = false; return { data: [0, 0, 0, was ? 0 : 255] }; }
    reads++;
    const how = next.shift();
    if (how === 'error') throw new Error('The object is in an invalid state.');
    const data = new Uint8ClampedArray(w * h * 4);
    if (!how) for (let i = 0; i < data.length; i += 4) data.set([200, 40, 40, 255], i);
    return { data };
  };
  return el;
};
// What is in view: told a moment after it's asked for, all together, and by comes() when something comes into it.
const inView = new Set(), watched = new Set();
let look = null, asked = [];
globalThis.IntersectionObserver = class {
  constructor(tell) { look = all => { const now = all.filter(one => watched.has(one)); if (now.length) tell(now.map(target => ({ target, isIntersecting: true }))); }; }
  observe(canvas) { watched.add(canvas); if (asked.push(canvas) === 1) queueMicrotask(() => { const all = asked.filter(one => inView.has(one)); asked = []; look(all); }); }
  unobserve(canvas) { watched.delete(canvas); }
};
const comes = (...all) => { for (const one of all) inView.add(one); look(all); };
console.warn = () => {};

const design = read('bit'), looks = {}, lookOf = name => (looks[name] ??= { ...makeCompanion(design, 1).look, id: `test ${name}` });   // (each test draws one nobody has drawn before)
openPage();
// (The clock is the tests' own. Before each one whatever the last one left is over, and a picture can be read again.)
mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e6 });
const passes = async ms => { for (; ms > 0; ms -= 500) { mock.timers.tick(500); await null; await null; } };
beforeEach(async () => { inView.clear(); next = []; isGone = false; await passes(70000); glance(); reads = 0; });

test('a row of tiles asking for each picture twice fits on one sheet', () => {
  const tiles = Array.from({ length: 25 }, (_, i) => lookOf('tile ' + i));
  const drawn = sprites(tiles.flatMap(look => [[design, look], [design, look, { head: 'none', body: 'none' }]]));
  assert.equal(reads, 1);
  assert.equal(new Set(drawn).size, tiles.length);
  tiles.forEach((look, i) => assert.equal(drawn[i * 2], drawn[i * 2 + 1]));
});

for (const how of ['nothing', 'error']) {
  test(`${how} once: it is drawn and read once more, and that picture is kept`, async () => {
    next = [how];
    const first = sprite(design, lookOf(how));
    assert.equal(reads, 2);
    assert.ok(!first.missed && first.w > 10 && first.h > 10, `${first.w} x ${first.h}`);
    assert.equal(sprite(design, lookOf(how)), first);
    assert.equal(reads, 2);
  });

  test(`${how} twice: an empty picture that is not kept`, async () => {
    next = [how, how];
    const name = `${how} twice`, [red, blue] = sprites([[design, lookOf(name)], [design, lookOf(`${name}, another`)]]);
    assert.deepEqual([red.missed, red.w, red.h, blue.missed], [true, 1, 1, true]);
    const again = sprite(design, lookOf(name));
    assert.ok(!again.missed && again.w > 10);
  });
}

test('a picture in a list that could not be read is there a little later, or when it comes into view again', async () => {
  const canvas = lazyPicture([design, lookOf('list')], { w: 36, h: 32 }), there = lazyPicture([design, lookOf('beside it')], { w: 36, h: 32 });
  const painted = one => one.getContext('2d').colors.size > 0;
  document.body.append(canvas, there);
  await null;                                                  // (it's told that neither is in view)
  next = Array(4).fill('nothing');
  comes(canvas, there);
  assert.deepEqual([painted(canvas), painted(there)], [false, false]);
  await passes(1500);
  assert.deepEqual([painted(canvas), reads], [false, 4]);
  await passes(1500);
  assert.deepEqual([painted(canvas), painted(there), reads], [true, true, 5]);
  // It never works: it isn't tried for ever, and is painted when somebody comes back to it.
  const late = lazyPicture([design, lookOf('late')], { w: 36, h: 32 });
  document.body.append(late);
  await passes(70000);
  next = Array(8).fill('nothing');
  comes(late);
  await passes(60000);
  assert.deepEqual([painted(late), next.length], [false, 0]);
  comes(late);
  assert.ok(painted(late));
});

test('one that is no longer on the page is not tried again', async () => {
  const canvas = lazyPicture([design, lookOf('gone')], { w: 36, h: 32 });
  next = ['nothing', 'nothing'];
  look([canvas]);
  await passes(60000);
  assert.equal(reads, 2);
});

test('what can be clicked to recolor it is read once more, and else found the next time', async () => {
  const tux = read('tux');
  next = Array(4).fill('nothing');                            // (its pictures, both times)
  const first = seenOn(tux);
  assert.ok(first.length && first.every(({ squares }) => squares.every(its => !its.length)));
  next = [undefined, 'error', 'error'];                       // (the sheet they are laid out on, both times; the pictures themselves are kept)
  const second = seenOn(tux);
  assert.ok(second !== first && !next.length);
  next = ['error'];
  const third = seenOn(tux);
  assert.ok(third !== second && reads === 9, `${reads}`);
  assert.equal(seenOn(tux), third);
  assert.equal(reads, 9);
});

// Somebody comes back to the window, `later` ms after it was looked at last.
const comesBack = async (later = 2500) => { await passes(later); send(document.defaultView, 'focus'); };
test('what was drawn is gone when somebody comes back: nothing of it is kept, and who shows some draws again, once', async () => {
  let draws = 0;
  const unheard = whenLost(() => { draws++; }), had = sprite(design, lookOf('was there'));
  await comesBack();
  assert.deepEqual([sprite(design, lookOf('was there')) === had, draws], [true, 0], 'nothing happened');
  isGone = true;
  await comesBack();
  assert.equal(draws, 1);
  const anew = sprite(design, lookOf('was there'));
  assert.ok(anew !== had && !anew.missed && anew.w > 10);
  await comesBack();
  await passes(5000);
  assert.equal(draws, 1);
  unheard();
  isGone = true;
  await comesBack();
  await passes(5000);
  assert.equal(draws, 1, 'and nobody who has left');
});

test('a reading that fails because all is gone takes along what was drawn before it, and all is drawn again at once; one that fails alone does not', async () => {
  let draws = 0;
  const unheard = whenLost(() => { draws++; }), had = sprite(design, lookOf('before it'));
  next = ['nothing'];
  assert.ok(!sprite(design, lookOf('alone')).missed);
  assert.deepEqual([sprite(design, lookOf('before it')) === had, draws], [true, 0]);
  next = ['nothing']; isGone = true;
  assert.ok(!sprite(design, lookOf('that one')).missed);
  assert.deepEqual([sprite(design, lookOf('before it')) === had, draws], [false, 1]);
  unheard();
});

test('the arms the engine keeps are drawn anew as well', async () => {
  const unheard = whenLost(() => {});                          // (a menu is there)
  const ginger = read('gingerbread'), plain = makeCompanion(ginger, 1).look, draws = name => { const before = made; sprite(ginger, { ...plain, id: `test ${name}` }); return made - before; };
  const first = draws('one'), kept = draws('another');
  assert.ok(kept < first, `${kept} canvases, ${first} the first time`);
  await comesBack();
  isGone = true;
  await comesBack();
  assert.equal(draws('a third'), first, 'as the first time');
  unheard();
});

test('when what is drawn ends the process each time, it is not drawn for ever', async () => {
  let draws = 0;
  const unheard = whenLost(() => { if (++draws < 50) { isGone = true; next = Array(4).fill('nothing'); sprite(design, lookOf('deadly')); } });
  isGone = true; next = Array(4).fill('nothing');
  sprite(design, lookOf('deadly'));
  await passes(60000);
  assert.ok(draws > 0 && draws <= 4, `${draws} times`);
  unheard();
});

test('once the menu is gone nobody listens on the page any more', async () => {
  let left = 0;
  const page = document.defaultView, { addEventListener, removeEventListener } = page;
  page.addEventListener = function (...what) { left++; return addEventListener.apply(this, what); };
  page.removeEventListener = function (...what) { left--; return removeEventListener.apply(this, what); };
  const unheard = whenLost(() => {});
  document.body.append(lazyPicture([design, lookOf('left behind')], { w: 36, h: 32 }));
  assert.ok(left > 0);
  unheard(); unheard();
  assert.equal(left, 0);
  Object.assign(page, { addEventListener, removeEventListener });
});

test('when it never works, it is not tried for ever', async () => {
  let draws = 0;
  const unheard = whenLost(() => { draws++; sprite(design, lookOf('never')); });
  await comesBack();
  next = Array(100).fill('error');
  sprite(design, lookOf('never'));
  await passes(60000);
  assert.equal(draws, 3);
  next = [];
  await passes(70000); await comesBack();                                  // (much later it's gone once more)
  isGone = true;
  await comesBack();
  await passes(1);
  assert.equal(draws, 4);
  unheard();
});

test('a side bar picture that could not be read is tried again when it comes into view', async () => {
  const canvas = document.createElement('canvas'), me = makeCompanion(design, 1);
  document.body.append(canvas);
  pic(me, { ...EVEN.row, look: lookOf('side bar') }).props.paint(canvas);
  await null;
  next = ['error', 'error'];
  comes(canvas);
  assert.deepEqual([watched.has(canvas), reads], [true, 2]);
  comes(canvas);
  assert.deepEqual([watched.has(canvas), reads], [false, 3]);
  assert.ok(canvas.getContext('2d').colors.size);
});
