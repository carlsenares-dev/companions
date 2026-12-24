// A companion as it stands, for somebody who colors it (maker/editor/figure.js), and its other poses (poses.js): each
// square knows where it comes from, what lights up under the pointer is what a click changes, and nothing is missing.
//   node --test tools/skin-figure.test.mjs           EVERY=1: all our companions, not only some
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atRest } from '../engine/at-rest.js';
import { asDrawing } from '../engine/block.js';
import { drawingOf } from '../engine/drawings.js';
import { lookFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';
import { colorThings, createFigures, inkOf, thingAt } from '../maker/editor/figure.js';
import { edgesOf } from '../maker/editor/glow.js';
import { poseOf, posesOf, statesOf } from '../maker/editor/poses.js';

const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const load = id => asDrawing(frozen(read(`${id}/design.json`)));    // (Clawd, a block: as the drawing there is of him)
// (Which looks are shown quickly one after the other is measured (engine/look-groups-data.js) and can change. Kratt under another
// id has none of that: each of its looks is a pose by itself.)
const alone = () => frozen({ ...load('kratt'), id: 'kratt-alone' });
const ID = 'my-000000000001', RED = '#ff0000', LIME = '#00ff01';
// (With arms in one color, arms of a drawing, a tail, eight legs, what hangs behind, an idle animation, things in its hands,
// a front that faces a way, two sizes, and a block.)
const SOME = ['clawd', 'bit', 'medusa', 'bee', 'qubit', 'kratt', 'spider', 'dog', 'ares', 'cupid', 'jellyfish', 'santa', 'ghost', 'fox'];
const every = process.env.EVERY ? read('index.json') : SOME.filter(id => read('index.json').includes(id));

function open(id, more = {}) {
  const design = typeof id === 'string' ? load(id) : id, coloring = openColoring(design, { id: ID, name: 'Sunset', ...more }), figures = createFigures(design, ID);
  const views = ['front', ...(design.body.side?.art ? ['side'] : []), ...(design.body.side?.left ? ['left'] : [])];
  return { design, coloring, figures, views, at: pose => figures.at(pose, coloring.worn()), colors: pose => figures.colors(pose, coloring.worn()), things: colorThings(design, coloring.worn(), ID),
    thing(pose, i) { return thingAt(this.at(pose), i, { things: this.things, skin: coloring.worn() }); } };
}

test('all of a companion is on the grid, once, and each square is one of a drawing, a part in one color, or a thing it holds', () => {
  for (const id of every) {
    const one = open(id), poses = [...one.views, ...posesOf(one.design, one.coloring.drawings()).flatMap(({ poses }) => poses)];
    for (const pose of poses) {
      const figure = one.at(pose), colors = one.colors(pose), { body } = one.design, called = `${id} ${pose}`;
      assert.ok(figure, `${called}: something is seen`);
      assert.ok(figure.squares.every(({ c, r }) => c >= 0 && r >= 0 && c < figure.w && r < figure.h), `${called}: inside`);
      assert.equal(figure.index.size, figure.squares.length, `${called}: one square each`);
      assert.ok(colors.length === figure.squares.length && colors.every(color => /^#[0-9a-f]{6}$/.test(color)), `${called}: a color each`);
      for (const { key, col, row, letter, part } of figure.squares) {
        if (key) assert.ok(drawingOf(body, key)[row][col] === letter && letter !== '.' && !part, `${called}: ${key} ${col},${row} is ${letter}`);
        else assert.ok(part || letter, `${called}: a square that is nothing`);
      }
    }
  }
});

test('at rest it has the colors the resting companion has, from the front and from the side', () => {
  for (const id of every) {
    const one = open(id);
    for (const view of one.views.filter(view => view !== 'left')) {
      const rest = atRest(one.design, view);
      if (!rest) continue;
      const count = list => Object.entries(Object.groupBy(list, color => color)).map(([color, all]) => `${color} ${all.length}`).sort();
      // (That one draws the eyes in the colors of its drawing, which are the same here.)
      assert.deepEqual(count(one.colors(view)), count([...rest.squares.values()].map(({ color }) => color)), `${id} ${view}`);
    }
  }
});

test('a square painted by where it comes from is the one that changes, on the body, an arm, a leg or a tail', () => {
  for (const id of every) for (const view of open(id).views) {
    const one = open(id), { squares } = one.at(view), before = one.colors(view), keys = [...new Set(squares.map(({ key }) => key).filter(Boolean))];
    for (const key of keys) {
      const own = squares.flatMap((square, i) => (square.key === key ? [i] : [])), i = own[own.length >> 1], { col, row } = squares[i];
      if (!one.coloring.paint(key, [[col, row]], LIME)) assert.fail(`${id} ${view}: ${key} can't be painted`);
      const after = one.colors(view), changed = after.flatMap((color, at) => (color === before[at] ? [] : [at]));
      assert.ok(changed.includes(i), `${id} ${view}: ${key} ${col},${row} isn't where it's painted`);
      // (Two arms or legs that are one drawing go together.)
      assert.ok(changed.every(at => after[at] === LIME && squares[at].key?.replace(/R?(\.\d+)?$/, '') === key.replace(/R?(\.\d+)?$/, '')), `${id} ${view}: ${key}, and more changed`);
      one.coloring.undo();
    }
  }
});

test('what lights up is what a click changes, for each thing on it', () => {
  for (const id of every) for (const view of open(id).views) {
    const one = open(id), { squares } = one.at(view), before = one.colors(view), done = new Set();
    squares.forEach((_, i) => {
      const thing = one.thing(view, i);
      assert.ok(thing, `${id} ${view}: nothing to color at ${i}`);
      assert.ok(thing.squares.includes(i), `${id} ${view}: the square that is pointed at isn't lit`);
      if (done.has(thing.letters.join())) return;
      done.add(thing.letters.join());
      assert.ok(one.coloring.choose(thing.letters, LIME), `${id} ${view}: ${thing.letters} can't be colored`);
      const after = one.colors(view), changed = after.flatMap((color, at) => (color === before[at] ? [] : [at]));
      // (The lightest shade of a thing can be white in every color: the gopher's teeth.)
      assert.deepEqual(changed, thing.squares.filter(at => after[at] !== before[at] || before[at] !== '#ffffff'), `${id} ${view}: ${thing.letters}`);
      one.coloring.undo();
    });
  }
});

test('Clawd is one thing with his arms and legs, from both sides, and a click on an arm or a leg means those alone; every square of his body is one to paint', () => {
  const one = open('clawd');
  for (const [view, w, all, own, eyes, arms, legs] of [['front', 16, 56, 46, 2, 4, 4], ['side', 12, 43, 34, 2, 3, 4]]) {
    const { squares, ...size } = one.at(view), at = test => squares.findIndex(test), whole = one.thing(view, at(({ letter }) => letter === 'B')).squares;
    assert.deepEqual([size.w, size.h, squares.length], [w, 5, all], view);
    assert.equal(squares.filter(({ key }) => key === view).length, own, view);
    assert.equal(whole.length, all - eyes, view);
    for (const [name, many] of [['arms', arms], ['legs', legs]]) { const its = one.thing(view, at(({ part }) => part === name)); assert.deepEqual([its.letters, its.squares.length, its.squares.every(i => whole.includes(i))], [[name], many, true], `${view} ${name}`); }
    assert.equal(one.thing(view, at(({ part }) => part === 'eye')).squares.length, eyes, view);
  }
  assert.deepEqual(posesOf(one.design, one.coloring.drawings()), []);
});

test('a jacket goes with its sleeves, a hand with the face, and an arm in one color is colored by itself', () => {
  const one = open('medusa'), { squares } = one.at('front'), of = (key, letter) => one.thing('front', squares.findIndex(square => square.key === key && square.letter === letter));
  const jacket = of('arm', 'D'), skin = of('arm', 'S');
  assert.deepEqual([jacket.squares, skin.squares], [of('front', 'D').squares, of('front', 'S').squares]);
  assert.ok(['front', 'arm'].every(key => [jacket, skin].every(({ squares: lit }) => lit.some(i => squares[i].key === key))));
  const chrome = open('chrome'), all = chrome.at('front').squares, arm = chrome.thing('front', all.findIndex(({ part }) => part === 'arms'));
  assert.deepEqual([arm.letters, arm.squares], [['arms'], all.flatMap(({ part }, i) => (part === 'arms' ? [i] : []))]);
});

test('eyes that have the color of a letter go with it until they have one of their own', () => {
  const one = open('skeleton'), { squares } = one.at('front'), white = squares.findIndex(({ part }) => part === 'white'), hole = squares.findIndex(({ letter, key }) => key === 'front' && letter === 'K');
  assert.ok(one.thing('front', hole).squares.includes(white) && !one.thing('front', white).squares.includes(hole));
  one.coloring.choose(['white'], RED);
  assert.ok(!one.thing('front', hole).squares.includes(white));
});

test('where somebody painted, it’s the paint that is meant: what lies together in one color. The thing under it goes on without that', () => {
  const one = open('bit'), { squares, index, w } = one.at('front'), at = (c, r) => index.get(r * w + c), whole = one.thing('front', at(4, 4)).squares.length;
  one.coloring.paint('front', [[3, 9], [4, 10], [5, 9], [9, 3]], RED); one.coloring.paint('front', [[6, 9]], LIME);
  const paint = one.thing('front', at(4, 10));
  assert.deepEqual([paint.paint, paint.letters, paint.squares.sort((a, b) => a - b)], [true, null, [at(3, 9), at(5, 9), at(4, 10)]], 'also corner to corner, not what is another color or somewhere else');
  const rest = one.thing('front', at(4, 4));
  assert.ok(!rest.paint && rest.squares.length < whole && rest.squares.every(i => !inkOf(squares[i], one.coloring.worn())));
});

test('paint on an arm or a leg lights up on both, where they are one drawing', () => {
  let both = 0;
  for (const id of every) for (const view of open(id).views) {
    const one = open(id), { squares } = one.at(view), twice = [...Map.groupBy(squares.keys(), i => (squares[i].key ? `${squares[i].key} ${squares[i].col} ${squares[i].row}` : '')).entries()].filter(([name, all]) => name && all.length > 1);
    for (const [, all] of new Map(twice.map(([name, all]) => [name.split(' ')[0], [name, all]])).values()) {
      const { key, col, row } = squares[all[0]];
      one.coloring.paint(key, [[col, row]], RED);
      for (const i of all) assert.deepEqual(one.thing(view, i).squares, all, `${id} ${view} ${key}`);
      both++;
      one.coloring.undo();
    }
  }
  assert.ok(both >= 5, `${both}`);
});

test('from the front the grid is as wide on both sides of its middle, so what mirrors a stroke finds the other half', () => {
  let halves = 0;
  for (const id of every) {
    const { body } = load(id);
    if (body.faces) continue;
    const figure = open(id).at('front'), eyes = figure.squares.filter(({ part }) => ['eye', 'white', 'iris'].includes(part)), { at } = body.eyes ?? {};
    if (!figure.axis) continue;
    halves++;
    if (body.eyes?.style === 'none' || at?.length !== 2 || at[0][0] + at[1][0] + (body.eyes.w ?? 2) !== body.art[0].length) continue;   // (its eyes are in the middle of its drawing)
    assert.ok(eyes.every(({ c, r }) => figure.squares[figure.index.get(r * figure.w + figure.w - 1 - c)]?.part), `${id}: its eyes lie across from each other`);
  }
  assert.ok(halves > every.length / 2, 'most have two halves');
  assert.deepEqual(['medusa', 'clippy', 'dino'].map(id => open(id).at('front').axis), [true, false, false], 'one bent from wire and one that looks to the right have none');
  assert.equal(open('medusa').at('side').axis, false);
});

test('in a skin of ours with things of its own these are on the grid, too', () => {
  const design = load('bit'), from = Object.keys(design.skins).find(name => design.skins[name].extra || design.skins[name].body);
  if (!from) return;
  const one = open(design, { from }), look = lookFor({ ...design, skins: { ...design.skins, [ID]: one.coloring.worn() } }, ID);
  assert.equal(one.at('front').squares.length >= open(design).at('front').squares.length, true);
  assert.ok(look && one.colors('front').length);
});

// ---------- its other poses ----------
test('which pose a drawing is seen in', () => {
  const poses = { 'front.sit': 'front.sit', 'side@10x6': 'side@10x6', 'tail.sit': 'side.sit', 'leftTailTip.sit': 'left.sit', 'behind.flap.0': 'front.flap', 'sideBehind.flap.2': 'side.flap', 'leftBehind.flap.0': 'left.flap', 'side.nap2': 'side.nap2',
    front: null, side: null, arm: null, armSide: null, 'leg.1': null, tail: null, 'behind.0': null, 'sideBehind.1': null, 'hanging.3': null };
  assert.deepEqual(Object.fromEntries(Object.keys(poses).map(key => [key, poseOf(key)])), poses);
});

test('each drawing is in one entry or on the grid as it stands, and those shown in turn are one entry', () => {
  for (const id of every) {
    const one = open(id), drawings = one.coloring.drawings(), all = posesOf(one.design, drawings), standing = new Set(one.views.flatMap(view => one.at(view).squares.map(({ key }) => key)));
    const inPoses = all.flatMap(({ keys }) => keys);
    assert.equal(new Set(inPoses).size, inPoses.length, `${id}: once`);
    assert.deepEqual(drawings.map(({ key }) => key).filter(key => !inPoses.includes(key) && poseOf(key)), [], id);
    for (const { key, group } of drawings) if (poseOf(key)) for (const other of group) if (poseOf(other)) assert.equal(all.find(({ keys }) => keys.includes(key)), all.find(({ keys }) => keys.includes(other)), `${id}: ${key} and ${other}`);
    assert.ok(standing.size, id);
  }
  const [flying] = posesOf(load('bee'), open('bee').coloring.drawings());
  assert.deepEqual([flying.poses, flying.stands, flying.moves], [['front.flap', 'front.pollen', 'front.snug'], true, true], 'a bee’s wings go with how it stands');
});

test('what they are called: a word where the look has a known name, else a number, or what its owner called it', () => {
  const poses = design => posesOf(design, open(design).coloring.drawings()), named = id => Object.fromEntries(poses(typeof id === 'string' ? load(id) : id).map(({ id: pose, name }) => [pose, name]));
  assert.deepEqual(named(alone()), { 'front.oh': { word: 'surprised' }, 'front.grin': { word: 'happy' }, 'front.flat': { n: 1 }, 'front.stowed': { n: 2 }, 'side.oh': { word: 'surprised' }, 'side.grin': { word: 'happy' }, 'side.flat': { n: 3 } });
  assert.deepEqual([named('medusa')['front.peek1'], named('medusa')['front.peek2']], [{ word: 'peeking' }, { word: 'peeking', nth: 2 }], 'two with one word are told apart');
  const bit = structuredClone(load('bit')), play = 'my-0123456789ab';
  bit.body.variants = Object.fromEntries([0, 1].map(i => [`${play}-${i}`, { art: bit.body.art }])); bit.plays = [{ id: play, name: 'Hula' }];
  assert.deepEqual(poses(bit).map(({ poses: all, name }) => [all.length, name]), [[2, { text: 'Hula' }]]);
});

test('the line around what lights up: every side that has none of its squares behind it, once', () => {
  const sides = squares => (edgesOf(squares).match(/M\d+ \d+[hv]1/g) ?? []).sort();
  assert.deepEqual(sides([[2, 3]]), ['M2 3h1', 'M2 3v1', 'M2 4h1', 'M3 3v1']);
  assert.deepEqual(sides([[0, 0], [1, 0]]), ['M0 0h1', 'M0 0v1', 'M0 1h1', 'M1 0h1', 'M1 1h1', 'M2 0v1']);
  const ring = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => [c, r])).filter(([c, r]) => c !== 1 || r !== 1);
  assert.equal(sides(ring).length, 12 + 4, 'around the hole in it, too');
});

test('those in plain colors against somebody’s wish come first, and those they want plain are named so', () => {
  const design = alone(), { coloring } = open(design), all = posesOf(design, coloring.drawings()), states = () => statesOf(all, coloring.drawings());
  assert.ok(states().every(({ state }) => state === 'colored') && states().map(({ id }) => id).join() === all.map(({ id }) => id).join(), 'nothing is colored yet: the companion’s own order');
  coloring.paint('front', coloring.drawings()[0].on.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]]))), RED);
  const plain = coloring.drawings().find(({ key, state }) => key.startsWith('front.') && state === 'follows').key;
  coloring.setPlain(plain, true);
  const now = states(), unsure = coloring.drawings().filter(({ state }) => state === 'unsure').map(({ key }) => poseOf(key)).filter(Boolean);
  assert.equal(now.find(({ poses }) => poses.includes(plain)).state, 'plain');
  assert.deepEqual(now.slice(0, new Set(unsure).size).map(({ state }) => state), [...new Set(unsure)].map(() => 'unsure'));
  assert.deepEqual(now.filter(({ state }) => state !== 'unsure').map(({ id }) => id), all.map(({ id }) => id).filter(id => !unsure.includes(id)), 'the others stay in their order');
});
