// The companions of one app's icon, made beside the page (maker/app-icon/reader.js, marked.js): a worker for each icon that ends
// with its answer, and a page without workers does it itself. What the characters look like: tools/app-icon.test.mjs. The icons
// here are made up and drawn in the test.   node --test tools/app-icon-reader.test.mjs
import './lib/pretend-page.mjs';                               // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './lib/test-pictures.mjs';
import { cleanSource } from '../engine/made-source.js';
import { appIconCharacters } from '../maker/app-icon/index.js';
import { HINTS } from '../maker/app-icon/hints.js';
import { createMarker } from '../maker/app-icon/marked.js';
import { readIcon } from '../maker/app-icon/reader.js';
import { build } from '../maker/plans/free.js';

const tile = sign => drawn(96, 96, (x, y) => (Math.min(x, y) < 8 || Math.max(x, y) > 87 ? [0, 0, 0, 0] : sign(x, y) ? [250, 250, 250] : [30, 110, 240]));
const RING = tile((x, y) => { const far = Math.hypot(x - 48, y - 48); return far > 16 && far < 28; }), CLEAR = drawn(32, 32, () => [0, 0, 0, 0]), NO_PICTURE = { width: 4, height: 4, data: new Uint8ClampedArray(3) };
const APP = { name: 'Pebble Notes', category: 'public.app-category.productivity' }, WANTED = createMarker(RING)(APP), rest = ms => new Promise(done => setTimeout(done, ms));

// Workers that do what `does` says with the picture and the wish: the real work, unless it's told otherwise.
function helper(does = (picture, wish) => createMarker(picture)(wish)) {
  const workers = [], heard = [];
  const start = () => {
    let picture;
    const one = { isOver: false, terminate() { one.isOver = true; }, postMessage(message) {
      heard.push(message);
      picture = message.picture ?? picture;
      if (message.wish) setTimeout(() => { const got = does(picture, message.wish, one); if (got && !one.isOver) one.onmessage({ data: got }); });
    } };
    workers.push(one);
    return one;
  };
  return { start, workers, heard };
}
// The answers that come within `ms`, and whether one came before readIcon returned.
async function answers(picture, how, { ms = 40, app = APP } = {}) {
  const got = [];
  let isBack = false, early = false;
  const reading = readIcon(picture, app, answer => { early ||= !isBack; got.push(answer); }, how);
  isBack = true;
  assert.deepEqual(Object.keys(reading), ['close']);
  await rest(ms);
  assert.equal(early, false);
  return got;
}

test('each character comes with its design and with the mark that it\'s from an icon', () => {
  const { characters } = appIconCharacters(RING, APP);
  assert.equal(WANTED.characters.length, characters.length);
  assert.ok(characters.length > 1);
  WANTED.characters.forEach((one, i) => {
    assert.deepEqual(Object.keys(one).sort(), ['design', 'source']);
    assert.deepEqual(one.source, { ...characters[i].source, icon: true });
    assert.deepEqual(cleanSource(one.source), one.source);
    assert.deepEqual(one.design, build(one.source, { name: APP.name }).design);
    assert.equal(one.design.name, APP.name);
    assert.deepEqual(structuredClone(one), one, 'a worker can send it');
  });
});

test('a problem has a name the page knows, whatever happens in there', () => {
  assert.deepEqual([CLEAR, NO_PICTURE, null].map(picture => createMarker(picture)(APP)), [{ problem: 'empty' }, { problem: 'broken' }, { problem: 'broken' }]);
  const { faults: [fault, ...more], ...answer } = createMarker({ get width() { throw new Error('Something broke'); } })(APP);
  assert.deepEqual([answer, more], [{ problem: 'failed' }, []]);
  assert.ok(fault.includes('Something broke'), 'and says what it was');
  assert.equal(createMarker(RING)().characters.length, WANTED.characters.length, 'and an app nothing is known of has three as well');
});

test('a worker is asked once, with the picture and what is known of the app, and ends with its answer', async () => {
  const helps = helper();
  assert.deepEqual(await answers(RING, helps), [WANTED]);
  assert.deepEqual([helps.heard, helps.workers.map(one => one.isOver)], [[{ picture: RING }, { wish: APP }], [true]]);
  assert.deepEqual(await answers(CLEAR, helps), [{ problem: 'empty' }]);
  assert.deepEqual(helps.workers.map(one => one.isOver), [true, true]);
});

test('the worker\'s own file does the same', async () => {
  const { onmessage: before = null, postMessage: said } = globalThis, got = [];
  Object.assign(globalThis, { onmessage: null, postMessage: answer => got.push(answer) });
  try {
    await import('../maker/app-icon/worker.js');
    globalThis.onmessage({ data: { picture: RING } });
    globalThis.onmessage({ data: { wish: APP } });
  } finally { globalThis.onmessage = before; globalThis.postMessage = said; }
  assert.deepEqual(got, [WANTED]);
});

test('where there is no worker, or it can\'t be loaded or breaks, the page gives the same', async t => {
  const { mock: warned } = t.mock.method(console, 'warn', () => {});
  assert.deepEqual(await answers(RING, { start() { throw new Error('No workers here'); } }, { ms: 1500 }), [WANTED]);
  const breaks = helper((picture, wish, one) => { one.onerror({ message: 'It broke' }); });
  assert.deepEqual(await answers(RING, breaks, { ms: 1500 }), [WANTED]);
  assert.deepEqual([breaks.workers.length, breaks.workers[0].isOver, warned.callCount()], [1, true, 2]);
  assert.ok(!JSON.stringify(warned.calls.map(call => call.arguments.map(String))).includes('Pebble'), 'which app it was isn\'t written down');
});

test('what goes wrong in there is told as plain words, also when another way gave a character, and only the page\'s log gets it', async t => {
  t.after(() => { delete HINTS['broken notes']; });
  Object.defineProperty(HINTS, 'broken notes', { configurable: true, enumerable: true, value: { get size() { throw new Error('One way broke'); } } });
  const app = { name: 'Broken Notes', category: null }, made = createMarker(RING)(app);
  assert.ok(made.characters.length > 0 && made.faults.length > 0 && made.faults.every(fault => typeof fault === 'string' && fault.includes('One way broke')));
  assert.deepEqual(structuredClone(made), made);
  const { mock: warned } = t.mock.method(console, 'warn', () => {});
  assert.deepEqual(await answers(RING, helper(), { app }), [{ characters: made.characters }]);
  const said = fault => fault.split('\n')[0];                    // (the rest is where it happened)
  assert.deepEqual(warned.calls.map(call => said(call.arguments[1])), made.faults.map(said));
  assert.deepEqual(await answers(RING, helper()), [WANTED], 'nothing to log where nothing went wrong');
  assert.equal(warned.callCount(), made.faults.length);
});

test('one that stays silent is called off after a while', async () => {
  const helps = helper(() => null);
  assert.deepEqual(await answers(RING, { ...helps, wait: 20 }, { ms: 80 }), [{ problem: 'slow' }]);
  assert.equal(helps.workers[0].isOver, true);
});

test('closed, it says nothing any more: not from its worker, not from the page', async t => {
  t.mock.method(console, 'warn', () => {});
  const helps = helper(), got = [];
  readIcon(RING, APP, answer => got.push(answer), helps).close();
  assert.equal(helps.workers[0].isOver, true);
  helps.workers[0].onmessage({ data: WANTED });
  helps.workers[0].onerror({ message: 'late' });
  readIcon(RING, APP, answer => got.push(answer), { start() { throw new Error('No workers here'); } }).close();
  await rest(300);
  assert.deepEqual(got, []);
});
