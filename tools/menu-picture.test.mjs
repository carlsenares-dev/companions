// The big picture's colors (ui/menu/picture.js): the frame with the living picture is a page of its own, so the menu tells it which colors
// it has, at the beginning and whenever they are other ones. What it looks like in a browser: tools/webkit/scene.js and page-settings.js.
//   node --test tools/menu-picture.test.mjs
import { openPage, send } from './lib/pretend-page.mjs';      // (first: the small pictures want a page while they load)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLORS } from '../ui/menu/css/look.js';

// The computer's light or dark, and what the menu's element has: its colors come out as they would in a browser.
const computer = Object.assign(new EventTarget(), { matches: false }), forced = Object.assign(new EventTarget(), { matches: false }), menu = { color: 'sky', theme: 'system' };
const colorNow = name => COLORS[menu.color][menu.theme === 'dark' || (menu.theme === 'system' && computer.matches) ? 'dark' : 'light'][name] ?? { 'floor-high': '4px', 'stage-window-edge': '8px' }[name];
Object.assign(globalThis, {
  matchMedia: query => (query.includes('color-scheme') ? computer : query.includes('forced-colors') ? forced : { matches: false, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
  getComputedStyle: node => new Proxy({}, { get: (_, side) => (side === 'getPropertyValue' ? name => colorNow(name.slice(2)) ?? '' : colorNow(/^var\(--([\w-]+)\)$/.exec(node.style[side] ?? '')?.[1])) }),
});
const { createPicture } = await import('../ui/menu/picture.js');
const NAMES = ['stage', 'cloud', 'floor', 'shelf', 'stage-window', 'stage-window-bar', 'stage-text', 'stage-shade'], listOf = (color, mode) => Object.fromEntries(NAMES.map(name => [name, COLORS[color][mode][name]]));

function open() {
  Object.assign(menu, { color: 'sky', theme: 'system' }); computer.matches = false;
  const got = [], { body } = openPage(), scene = { dress: values => got.push(values), show() {}, halt() {}, rest() {}, destroy() {} };
  let heard;
  const picture = createPicture(body, { scene: (_, { onState }) => { heard = onState; return scene; } });
  return { got, last: () => { const { 'floor-high': floor, 'stage-window-edge': edge, ...colors } = got.at(-1); assert.deepEqual([floor, edge], ['4px', '8px']); return colors; }, picture, heard, body };
}

test('a change of scene waits only in sight and keeps its first deadline', t => {
  const { picture, heard, body } = open(), pending = new Map();
  let now = 100;
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { pending.set(fn, ms); return fn; });
  t.mock.method(globalThis, 'clearTimeout', id => pending.delete(id));
  const design = JSON.parse(readFileSync(new URL('../companions/bit/design.json', import.meta.url), 'utf8'));
  picture.put(body, { cast: [{ id: 'bit', design }] });
  heard({ state: 'shown' });
  heard({ state: 'changing' });
  const [wait] = pending.values();
  assert.ok(wait > 1);
  document.hidden = true;
  send(document, 'visibilitychange');
  const asleep = pending.size;
  now += 1;
  document.hidden = false;
  send(document, 'visibilitychange');
  assert.equal(asleep, 0);
  assert.deepEqual([...pending.values()], [wait - 1]);
  picture.rest(true);
  assert.equal(pending.size, 0);
  now += 1;
  picture.rest(false);
  assert.deepEqual([...pending.values()], [wait - 2]);
  picture.rest(true);
  now += wait;
  picture.rest(false);
  assert.equal(pending.size, 0);
  assert.ok(body.querySelector('.little').hasAttribute('data-still'));
  picture.destroy();
});

test('it has the menu’s colors from the start, and those of another color as soon as that is picked', () => {
  const { last, picture } = open();
  assert.deepEqual(last(), listOf('sky', 'light'));
  for (const color of Object.keys(COLORS)) { menu.color = color; picture.dress(); assert.deepEqual(last(), listOf(color, 'light'), color); }
  menu.theme = 'dark'; picture.dress();
  assert.deepEqual(last(), listOf('peach', 'dark'));
  picture.destroy();
});

test('when the computer turns dark while the menu is open, so does the picture, and back; a closed one hears nothing more', () => {
  const { got, last, picture } = open(), turn = isDark => { computer.matches = isDark; computer.dispatchEvent(new Event('change')); };
  menu.color = 'mint'; picture.dress();
  turn(true); assert.deepEqual(last(), listOf('mint', 'dark'));
  turn(false); assert.deepEqual(last(), listOf('mint', 'light'));
  const before = got.length;
  forced.dispatchEvent(new Event('change'));
  assert.equal(got.length, before + 1, 'and when the system begins to draw everything in its own few colors');
  picture.destroy();
  const { length } = got;
  turn(true); forced.dispatchEvent(new Event('change'));
  assert.equal(got.length, length);
});
