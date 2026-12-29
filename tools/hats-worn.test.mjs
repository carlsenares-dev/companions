// Hats that people made, on companions (engine/outfits.js, engine/hat-place.js): who can wear which, what it's called where it's worn, and
// where it sits. What the runtime does with them: hats-live.test.mjs.
//   node --test tools/hats-worn.test.mjs
import { designs } from './lib/live.mjs';                     // (first: it brings what the engine needs of a page while it loads)
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { bringHats, drawOutfit, hatAside, hatHeight, hatHere, OUTFITS, showHat, wardrobe } from '../engine/outfits.js';
import { headUnder, placeOf, squaresOf, topOf } from '../engine/hat-place.js';
import { buildCompanion } from '../engine/rig.js';

const id = n => `my-${String(n).padStart(12, '0')}`, STRAW = id(1), OWN = id(2);
const hat = (which, more = {}) => ({ id: which, name: 'Straw hat', for: 'everyone', colors: { a: '#E9C46A', b: '#2A9D8F' }, rows: ['aaaaaaaaaa', '..bbbbbb..', '..aaaaaa..'], ...more });
const px = (head, design = designs.bit) => buildCompanion(design, { view: 'front', face: 1, sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', nod: 0, tail: 0, pace: 0, holdArm: 'R', wrist: 0, outfit: { head, body: 'none' } }, 0).px;
const NONE = { design: {}, L0: 0, R0: 7, top: 0, eyes: [], eyeSquares: new Set(), bodyPx: [], put() {} };
afterEach(() => bringHats([]));

test('everybody can wear one that is for everybody, and only its companion one that is for that one', () => {
  bringHats([hat(STRAW), hat(OWN, { for: 'cat', name: 'Bow' })], placeOf);
  const own = design => Object.entries(wardrobe(design, 'head')).filter(([key]) => !Object.hasOwn(OUTFITS.head, key));
  assert.deepEqual([own(designs.cat), own(designs.bit)], [[[STRAW, 'Straw hat'], [OWN, 'Bow']], [[STRAW, 'Straw hat']]]);
  assert.deepEqual([hatHere(designs.bit, OWN), hatHere(designs.bit, id(9)), hatHere(designs.bit, 'crown')], ['none', 'none', 'crown']);
  assert.match(hatHere(designs.cat, OWN), new RegExp(`^${OWN}:\\d+$`));
  assert.ok(!Object.keys(OUTFITS.head).some(key => key.startsWith('my-')), 'the list of ours is ours alone');
  bringHats([]);
  assert.equal(wardrobe(designs.cat, 'head'), OUTFITS.head);
});

test('a hat that nobody has is none, whatever it is called, and says how high the rest reaches', () => {
  bringHats([hat(STRAW)], placeOf);
  for (const name of [id(9), 'constructor', '__proto__', 'toString', 'shown', '', undefined, null]) {
    assert.deepEqual([hatHere(designs.bit, name), hatHeight(name), hatAside(name, 4)], ['none', 0, 0], String(name));
    assert.equal(drawOutfit({ head: name, body: 'none', own: { clothes: { draw: () => -4 } } }, {}, NONE), -4, String(name));
  }
});

test('its name says which one of its changes it is; the same again keeps it, and both names draw the same', () => {
  bringHats([hat(STRAW)], placeOf);
  const first = hatHere(designs.bit, STRAW);
  bringHats([hat(OWN), hat(STRAW)], placeOf);
  assert.equal(hatHere(designs.bit, STRAW), first);
  bringHats([hat(STRAW, { rows: ['aaaaaa'] })], placeOf);
  const next = hatHere(designs.bit, STRAW);
  assert.notEqual(next, first);
  assert.deepEqual([hatHeight(STRAW), hatHeight(next), hatHere(designs.bit, next)], [1, 1, next]);
  assert.deepEqual(px(STRAW), px(next));
  assert.equal(px(next).filter(([, , color]) => color === '#E9C46A').length, 6);
});

test('it lies on the head with its lowest row, its middle over the middle of the head', () => {
  bringHats([hat(STRAW, { rows: ['..aa......', '..........', 'b........b'] })], placeOf);
  for (const who of ['bit', 'clawd', 'cat']) for (const view of ['front', 'side']) {
    const under = headUnder(designs[who], 10, view);
    assert.ok(under.some(([, r]) => r === 0), `${who} ${view}: something of its head is right under it`);
  }
  assert.ok(squaresOf(designs.bit).length > 20);
});

test('what is under a hat has no hat of its own: that comes off under any other', () => {
  for (const who of ['snowman', 'elf', 'pinocchio']) for (const view of ['front', 'side']) {
    const under = headUnder(designs[who], 10, view);
    assert.ok(under.some(([, r]) => r === 0), `${who} ${view}: something of its head is right under it`);
    assert.deepEqual(under.filter(([, r]) => r < 0), [], `${who} ${view}: and nothing is higher up`);
  }
});

test('one on which nothing is drawn yet is seen as none', () => {
  for (const rows of [['....'], ['...', '...']]) assert.deepEqual(px(showHat({ colors: {}, rows }, placeOf)), px('none'));
});

test('one drawn far to the side goes towards a narrow head, one that covers the head stays', () => {
  const far = hat(STRAW, { rows: ['aaa.....................'] }), wide = hat(OWN, { rows: ['aaaaaaaaaaaaaaaaaaaaaaaa'] });
  assert.ok(placeOf(far)(designs.clippy, 'front') > 0);
  assert.equal(placeOf(wide)(designs.clippy, 'front'), 0);
});

test('one whose lowest row is only at a side rests on the head, however far the rest of it reaches', () => {
  const small = hat(STRAW, { rows: ['......aa', 'aaaaaaaa'] });
  for (const who of ['ziggy', 'bit', 'clawd', 'cat']) for (const view of ['front', 'side']) {
    const top = topOf(designs[who], 8, view), by = placeOf(small)(designs[who], view);
    assert.equal([6, 7].filter(c => top.has(c + by)).length, 2, `${who} ${view}: moved by ${by}, over ${[...top]}`);
  }
  assert.ok(placeOf(small)(designs.ziggy, 'side') < 0);
});

test('one that touches the companion where it was drawn stays there: cut out around a flame, or against an ear', () => {
  const above = headUnder(designs.spark, 16).filter(([, r]) => r < 0 && r >= -4), rows = Array.from({ length: 4 }, () => Array(16).fill('a'));
  assert.ok(above.length > 3, 'its flame stands above its head');
  rows[0].fill('.', 2);
  for (const [c, r] of above) if (rows[-1 - r]?.[c]) rows[-1 - r][c] = '.';
  assert.equal(placeOf(hat(STRAW, { rows: rows.map(row => row.join('')) }))(designs.spark, 'front'), 0);
});

test('a hat for a picture only is in no wardrobe and leaves the others alone', () => {
  bringHats([hat(STRAW)], placeOf);
  const before = hatHere(designs.bit, STRAW), name = showHat(hat(id(7), { rows: ['aa', 'aa'] }), placeOf);
  assert.deepEqual([hatHeight(name), hatHere(designs.bit, name), hatHere(designs.bit, id(7)), hatHere(designs.bit, STRAW)], [2, 'none', 'none', before]);
  assert.notEqual(showHat(hat(id(7), { rows: ['aa'] }), placeOf), name);
});
