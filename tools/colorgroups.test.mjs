// A design's colors as a person sees them (ui/colorgroups.js): what belongs together, and where it is.
//   node --test tools/colorgroups.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { colorGroups } from '../ui/colorgroups.js';
import { choicesOf } from '../engine/skins.js';
import { eyeSquares } from './lib/eye-squares.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { testDesign } from './skin/test-design.mjs';

const read = id => JSON.parse(fs.readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const ours = JSON.parse(fs.readFileSync(new URL('../companions/index.json', import.meta.url), 'utf8')).map(read), skins = Object.keys(TEST_SKINS).map(testDesign);
// A small drawing of its own: 4 x 3, one letter a color, with nothing else on it.
const small = (art, palette, more = {}) => ({ id: 'small', name: 'Small', body: { kind: 'art', art, palette, main: art[0][0], eyes: { style: 'none', at: [] }, arms: { style: 'none' }, legs: { cols: [], art: [] }, ...more } });
const lettersOf = design => colorGroups(design).groups.map(g => [...g.letters].sort().join(''));

test('hair, face, jacket and shoes are a group each, with their shades', () => {
  const { groups, views } = colorGroups(testDesign('gardener')), at = hex => groups.find(g => g.colors.includes(hex));
  assert.deepEqual([at('#B4441F').part, at('#B4441F').colors], ['head', ['#B4441F', '#96340F']]);
  assert.deepEqual([at('#F0C09A').part, at('#F0C09A').bare], ['head', false]);
  assert.deepEqual([at('#4E9B47').part, at('#4E9B47').bare, at('#4E9B47').colors], ['top', false, ['#4E9B47', '#3B7A38']]);
  assert.deepEqual(groups.filter(g => g.bare).map(g => [g.part, g.colors]), [['top', ['#F0C09A']]]);
  assert.deepEqual(at('#5A3418').part, 'legs');
  // From its top left on: its hair first, its boots last.
  assert.deepEqual([groups[0], groups.at(-1)], [at('#B4441F'), at('#5A3418')]);
  assert.deepEqual(views, ['front', 'right', 'left']);
  assert.deepEqual(groups[0].squares.front[0], [-4, -16]);
});

test('a player skin always has the same three views; of others the left side is there when it shows something that the rest don\'t', () => {
  for (const design of skins) assert.deepEqual(colorGroups(design).views, ['front', 'right', 'left'], design.id);
  const alike = skins.filter(({ body }) => !body.side.left);
  assert.ok(alike.length > 0, 'one without a left side of its own');
  for (const design of alike) for (const { squares } of colorGroups(design).groups) assert.deepEqual(squares.left.map(([c, r]) => [-1 - c, r]).sort(), squares.right.toSorted(), `${design.id}: mirrored`);
  assert.ok(ours.some(design => colorGroups(design).views.join() === 'front,right'));
  const one = testDesign('gardener'), { side } = one.body;
  const patch = { ...one, body: { ...one.body, palette: { ...one.body.palette, '\u01D0': '#1030F0' }, side: { ...side, left: { art: side.art.map((row, r) => (r === 2 ? row.slice(0, 3) + '\u01D0' + row.slice(4) : row)), arm: one.body.arms.art, leg: one.body.legs.sideArt } } } };
  assert.deepEqual(colorGroups(patch).views, ['front', 'right', 'left']);
  assert.ok(colorGroups(patch).groups.some(g => g.colors[0] === '#1030F0' && g.squares.left.length === 1 && !g.squares.front.length));
});

test('shades that touch belong together, other colors and far shades that don\'t touch don\'t', () => {
  const palette = { a: '#3060C0', b: '#4070D0', c: '#C03030', d: '#80A8F0' };
  assert.deepEqual(lettersOf(small(['aabb', 'aabb', 'cccc'], palette)), ['ab', 'c']);
  assert.deepEqual(lettersOf(small(['aacc', 'cccc', 'ccdd'], palette)), ['a', 'c', 'd']);
  // The same two shades: one thing where they touch, two where they don't.
  const shades = { a: '#3060C0', b: '#6090D8', c: '#C03030' };
  assert.deepEqual(lettersOf(small(['aabb', 'aabb', 'cccc'], shades)), ['ab', 'c']);
  assert.deepEqual(lettersOf(small(['aacc', 'cccc', 'ccbb'], shades)), ['a', 'c', 'b']);
  // At a corner is touching.
  assert.deepEqual(lettersOf(small(['aac', 'ccb', 'ccc'], palette)), ['ab', 'c']);
  // Nearly the same color is one thing wherever it is.
  assert.deepEqual(lettersOf(small(['aacc', 'cccc', 'ccee'], { ...palette, e: '#3262C2' })), ['ae', 'c']);
  // Never by a chain: the two ends of many small steps are two things.
  const steps = Object.fromEntries([...'abcdefgh'].map((ch, i) => [ch, `#${(0x20 + i * 0x1C).toString(16)}40${(0xE4 - i * 0x1C).toString(16)}`]));
  assert.ok(lettersOf(small(['abcdefgh', 'abcdefgh'], steps)).length > 1);
});

test('the same color on two parts of a player skin is two groups', () => {
  for (const design of skins) for (const { letters, part, bare } of colorGroups(design).groups) {
    assert.ok(['head', 'top', 'legs'].includes(part));
    if (part !== 'head') for (const ch of letters) assert.equal(bare, !!design.body.paint && !design.body.paint.includes(ch));
  }
  for (const design of ours) for (const { part, bare } of colorGroups(design).groups) assert.deepEqual([part, bare], [null, false]);
});

test('every square of every companion is in the group of its color, once', () => {
  for (const design of [...ours, ...skins]) {
    const { groups, views } = colorGroups(design), { colors, names } = choicesOf(design), all = groups.flatMap(g => [...g.letters, ...g.hidden]);
    assert.equal(new Set(all).size, all.length, design.id);
    assert.ok(all.every(letter => names.has(letter)), design.id);
    for (const g of groups) {
      assert.deepEqual(new Set(g.letters.map(letter => colors[letter])), new Set(g.colors));
      assert.ok(Object.values(g.squares).some(list => list.length), `${design.id}: ${g.letters} is nowhere`);
    }
    for (const view of views) {
      const own = groups.flatMap(g => g.squares[view]);
      assert.equal(new Set(own.map(String)).size, own.length, `${design.id}: a square in two groups`);
      // Feet on the ground: nothing is far below them.
      assert.ok(own.every(([, r]) => r < 6), design.id);
    }
  }
});

test('its eyes are in no group, and nor is what can\'t be seen', () => {
  const { groups } = colorGroups(testDesign('gardener')), isIn = (c, r) => groups.some(g => g.squares.front.some(square => square.join() === `${c},${r}`));
  assert.deepEqual([isIn(-3, -13), isIn(-3, -12), isIn(-6, -16)], [true, false, false]);
  assert.deepEqual(lettersOf(small(['aac', 'ccc'], { a: '#3060C000', c: '#C03030' })), ['c']);
});

// Its squares, whatever they are drawn with: Neko's highlight is in the color of its coat.
test('no square of an eye is in a group, also where it\'s in a color of the body', () => {
  const wrong = [], shared = new Set();
  for (const design of [...ours, ...skins]) {
    const { groups, views } = colorGroups(design), { names } = choicesOf(design);
    for (const view of views) {
      const its = eyeSquares(design, view === 'front' ? {} : { view: 'side', face: view === 'left' ? -1 : 1 }), list = groups.flatMap(g => g.squares[view]).filter(square => its.has(square.join()));
      for (const tag of its.values()) if (names.has(tag.replace(/^@[~^_+]?/, ''))) shared.add(design.id);
      if (list.length) wrong.push(`${design.id} ${view}: ${list.join(' ')}`);
    }
  }
  assert.deepEqual(wrong, []);
  assert.ok(shared.has('neko'), `${[...shared]}`);
});

test('what shows in no view goes along with the nearest color that is treated alike', () => {
  const mouth = keep => small(['aacc', 'aacc', 'cccc'], { a: '#3060C0', c: '#C03030', m: '#C83838' }, { variants: { open: { art: ['aacc', 'aamm', 'cccc'] } }, keep });
  assert.deepEqual(colorGroups(mouth([])).groups.map(g => g.hidden), [[], ['m']]);
  // Its design keeps the red and paints the mouth: then the blue has it, which is painted too.
  assert.deepEqual(colorGroups(mouth(['c'])).groups.map(g => g.hidden), [['m'], []]);
  // Nothing else stays as it is: it's in none, and a click never colors it.
  assert.deepEqual(colorGroups(mouth(['m'])).groups.map(g => g.hidden), [[], []]);
});

test('it takes only the design, leaves it as it is, and gives the same again', () => {
  for (const design of [testDesign('knight'), read('unicorn')]) {
    const before = JSON.stringify(design), first = JSON.stringify(colorGroups(design));
    assert.equal(JSON.stringify(colorGroups(design)), first);
    assert.equal(JSON.stringify(design), before);
  }
  assert.equal(typeof document, 'undefined', 'without a page');
});
