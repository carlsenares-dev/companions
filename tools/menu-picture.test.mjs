// The big picture's colors (ui/menu/picture.js): the frame with the living picture is a page of its own, so the menu tells it which colors
// it has, at the beginning and whenever they are other ones. What it looks like in a browser: tools/webkit/scene.js and page-settings.js.
//   node --test tools/menu-picture.test.mjs
import { openPage } from './lib/pretend-page.mjs';            // (first: the small pictures want a page while they load)
import test from 'node:test';
import assert from 'node:assert/strict';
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
  return { got, last: () => { const { 'floor-high': floor, 'stage-window-edge': edge, ...colors } = got.at(-1); assert.deepEqual([floor, edge], ['4px', '8px']); return colors; }, picture: createPicture(body, { scene: () => scene }) };
}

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
