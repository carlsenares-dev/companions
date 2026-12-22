import test from 'node:test';
import assert from 'node:assert/strict';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { buildCompanion, shapesOf } from '../engine/rig.js';

// A small made-up companion: a body of four by two pixels on two legs.
const design = (body = {}) => ({ body: { kind: 'art', art: ['BBBB', 'BBBB'], eyes: { style: 'none', at: [] }, ...body } });
const legs = art => ({ style: 'block', cols: [0, 2], width: 2, length: 1, art });
const draw = (d, pose = {}, shape = 'normal') => buildCompanion(d, { armL: 'none', armR: 'none', legs: 'stand', outfit: { body: 'none', head: 'none' }, face: 1, ...shapesOf(d)[shape], ...pose }, 0);
// What is drawn last at each pixel of a row, from left to right.
const row = (drawn, r) => {
  const at = new Map(drawn.px.filter(q => q[1] === r).map(([c, , tag]) => [c, tag]));
  return [...at.keys()].sort((a, b) => a - b).map(c => at.get(c));
};

test('one drawing for the legs is mirrored on the right, a list is drawn leg by leg as it is', () => {
  assert.deepEqual(row(draw(design({ legs: legs(['ab']) })), -1), ['@a', '@b', '@b', '@a']);
  assert.deepEqual(row(draw(design({ legs: legs([['ab'], ['cd']]) })), -1), ['@a', '@b', '@c', '@d']);
});

test('a leg with an empty drawing is not there', () => {
  assert.deepEqual(row(draw(design({ legs: legs([['ab'], []]) })), -1), ['@a', '@b']);
  assert.deepEqual(row(draw(design({ legs: legs([[], ['cd']]) })), -1), ['@c', '@d']);
  assert.deepEqual(row(draw(design({ legs: legs([]) })), -1), []);
});

test('turned to the side it is the same', () => {
  const side = { art: ['BBBB', 'BBBB'], legs: [0, 2] }, turned = art => row(draw(design({ legs: legs(art), side }), { view: 'side' }, 'side'), -1);
  assert.deepEqual(turned(['ab']), ['@a', '@b', '@b', '@a']);
  assert.deepEqual(turned([['ab'], ['cd']]), ['@a', '@b', '@c', '@d']);
});

test('sunglasses cover the whole of a wide eye', () => {
  const eyes = { style: 'bead', at: [[1, 0]], w: 3, h: 2 }, art = ['BBBBB', 'BBBBB'];
  const drawn = draw(design({ art, eyes, legs: { style: 'none', length: 0 } }), { glasses: true });
  assert.deepEqual(row(drawn, -1), Array(5).fill('#121212'));
});

const arms = more => ({ style: 'block', row: 0, width: 1, length: 2, sleeve: 1, art: ['a', 'b'], ...more });
const turnedBody = { art: ['BBBB', 'BBBB'], legs: [0, 2], armCol: 1 };
const all = drawn => new Set(drawn.px.map(q => q[2]));

test('the arm that shows side-on can have a drawing of its own', () => {
  const body = more => design({ arms: arms(more), side: turnedBody, legs: legs(['ll']) });
  const side = more => all(draw(body(more), { view: 'side', armR: 'side' }, 'side')), front = more => all(draw(body(more), { armL: 'side', armR: 'side' }));
  assert.ok(side({}).has('@a') && side({ artR: ['c', 'd'] }).has('@c'));
  for (const artR of [undefined, ['c', 'd']]) {
    assert.deepEqual(['@a', '@b', '@c', '@d', '@s', '@t'].filter(t => side({ artR, sideArt: ['s', 't'] }).has(t)), ['@s', '@t']);
    assert.ok(!front({ artR, sideArt: ['s', 't'] }).has('@s'));
  }
});

test('painted eyes look to a side by swapping letters, and shut whatever way they look', () => {
  const d = design({ art: ['WIIW', 'BBBB'], eyes: { style: 'none', at: [], closed: { W: 'K', I: 'K' }, gaze: { left: { I: 'W', W: 'I' }, right: { W: 'B' } } } });
  const eyes = pose => row(draw(d, pose), -3);
  assert.deepEqual(eyes({ eyes: 'center' }), ['@W', '@I', '@I', '@W']);
  assert.deepEqual(eyes({ eyes: 'left' }), ['@I', '@W', '@W', '@I']);
  assert.deepEqual(eyes({ eyes: 'right' }), ['@B', '@I', '@I', '@B']);
  assert.deepEqual(eyes({ eyes: 'left', blink: true }), Array(4).fill('@K'));
});

test('facing left, a side view with a left side shows nothing drawn for the right one', () => {
  const sized = { '5x2': { art: ['SSSSS', 'SSSSS'] } }, variants = { look: { art: ['VVVV', 'VVVV'] } };
  const right = { ...turnedBody, behind: [[-1, 0, ['h']]], sized, variants };
  const body = left => design({ arms: arms({ sideArt: ['s', 's'] }), legs: { ...legs([['cc'], ['dd']]), sideArt: ['ee'] }, side: { ...right, ...(left && { left }) } });
  const drawn = (left, face, pose = {}, shape = 'side') => [...all(draw(body(left), { view: 'side', armR: 'side', face, ...pose }, shape))].sort().join(' ');
  const plain = '@B @e @h @s', bare = { art: ['LMMM', 'LMMM'] };
  assert.equal(drawn(null, 1), plain);
  assert.equal(drawn(null, -1), plain);
  // Its left side drawn in full, and the right one as before. It is mirrored: L is at its back, on the right.
  const full = { ...bare, behind: [[-1, 0, ['i']]], arm: ['t', 't'], leg: ['ff'] };
  assert.equal(drawn(full, 1), plain);
  assert.equal(drawn(full, -1), '@L @M @f @i @t');
  assert.deepEqual(row(draw(body(full), { view: 'side', face: -1 }, 'side'), -3), ['@M', '@M', '@M', '@L', '@i']);
  // What it leaves out: nothing behind it, and the arm and leg the front view has.
  assert.equal(drawn(bare, -1), '@L @M @a @b @c @d');
  // A look and a size: its own, or its plain drawing.
  for (const [pose, shape, mark] of [[{ variant: 'look' }, 'side', '@V'], [{}, 'sideSquash', '@S']]) {
    assert.ok(drawn(full, 1, pose, shape).includes(mark));
    assert.ok(!drawn(full, -1, pose, shape).includes(mark) && drawn(full, -1, pose, shape).includes('@M'));
  }
  const own = { ...full, sized: { '5x2': { art: ['TTTTT', 'TTTTT'] } }, variants: { look: { art: ['UUUU', 'UUUU'] } } };
  assert.ok(drawn(own, -1, { variant: 'look' }).includes('@U') && drawn(own, -1, {}, 'sideSquash').includes('@T'));
});

// A drawing of w by h pixels with only one painted, at (c, r).
const dot = (w, h, c, r) => design({ art: Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (x === c && y === r ? 'B' : '.')).join('')),
  legs: { style: 'none', length: 0 }, palette: { B: '#3E8E5A' } });

test('a drawing of a few pixels never vanishes, however narrow or flat it gets', () => {
  for (const [w, h] of [[5, 5], [4, 7], [8, 4], [11, 9], [32, 32]]) for (let c = 0; c < w; c++) for (let r = 0; r < h; r++) {
    const d = dot(w, h, c, r);
    for (const breath of [false, true]) for (const view of ['front', 'side']) for (const name of Object.keys(shapesOf(d))) {
      assert.ok(draw(d, { view, breath }, name).px.length, `the pixel at ${c}, ${r} of ${w} x ${h} is gone in the shape "${name}"${breath ? ', breathing' : ''}`);
    }
  }
});

test('nor on screen, upright or turned: its size and place stay numbers', async () => {
  globalThis.document = { createElement: () => new BoundsCanvas() };
  globalThis.window = { devicePixelRatio: 1 };
  const { makeCompanion, drawCompanion } = await import('../engine/companion.js');
  const { env } = await import('../engine/core.js');
  const { squish } = await import('../engine/abilities/bounce.js');
  const me = makeCompanion({ id: 'dot', ...dot(5, 5, 2, 2) }, 4);
  const at = [];                                                    // each place and size it's drawn turned at
  for (const rot of [0, 0.3]) for (let k = -3; k <= 3; k++) {
    squish(me, k);
    me.rot = rot;
    env.ctx = Object.create(new BoundsCanvas().getContext('2d'), { drawImage: { value: (canvas, ...a) => { at.push(a); } } });
    drawCompanion(me, 0);
    const numbers = [...Object.values(me.bbox), ...(rot ? at.pop() : [])];
    assert.ok(numbers.every(Number.isFinite), `${me.shape.bw} by ${me.shape.bh} pixels, turned by ${rot}: its box and where it's drawn are ${numbers.join(', ')}`);
  }
});

test('its eyes look where the pose says on the screen, also when the drawing is mirrored', () => {
  const eyes = { style: 'pupil', at: [[1, 0]] }, art = ['BBBB', 'BBBB'], legs = { style: 'none', length: 0 };
  // Its eye's two lower pixels as they show, from left to right.
  const eye = (d, pose) => row(draw(d, pose, pose.view === 'side' ? 'side' : 'normal'), -1).filter(tag => tag !== '@B');
  const turned = design({ art, eyes, legs, side: { art, eyes: [[1, 0]] } }), faces = design({ art, eyes, legs, faces: 'right' });
  for (const [d, view] of [[turned, 'side'], [faces, 'front']]) for (const face of [1, -1]) {
    assert.deepEqual(eye(d, { view, face, eyes: 'left' }), ['E', '#FFFFFF'], `${view}, facing ${face}`);
    assert.deepEqual(eye(d, { view, face, eyes: 'right' }), ['#FFFFFF', 'E'], `${view}, facing ${face}`);
  }
});

test('a number on it is never mirrored', () => {
  const art = ['Babc', 'Bdef'], reads = ['abc', 'def'], legs = { style: 'none', length: 0 };
  const shown = (d, face) => row(draw(d, { view: 'side', face }, 'side'), -1);
  assert.deepEqual(shown(design({ art, legs, side: { art } }), -1), ['@f', '@e', '@d', '@B']);
  assert.deepEqual(shown(design({ art, legs, side: { art }, reads }), -1), ['@d', '@e', '@f', '@B']);
  assert.deepEqual(shown(design({ art, legs, side: { art }, reads }), 1), ['@B', '@d', '@e', '@f']);
  // Letters its moves draw as others (a digit's pixels, lit or not) go by where they show.
  const lit = design({ art, legs, side: { art }, reads });
  assert.deepEqual(row(draw(lit, { view: 'side', face: -1, swap: { d: 'N' } }, 'side'), -1), ['@N', '@e', '@f', '@B']);
});

test('what is written on something it carries is never mirrored either', () => {
  // A flag held upright, two letters on it.
  const arms = { style: 'block', row: 0, width: 1, length: 2, sleeve: 1, color: 'B', hand: 'B', grip: 'flag', upright: true, wrist: -Math.PI / 2 };
  const shown = (reads, face) => {
    const d = { ...design({ arms, faces: 'right', legs: { style: 'none', length: 0 } }), items: { flag: { art: ['Pxyq'], grip: [0, 0], reads } } };
    return draw(d, { view: 'front', face, armR: 'side' }).px.filter(q => /^@[Pxyq]$/.test(q[2])).sort((a, b) => a[0] - b[0]).map(q => q[2][1]).join('');
  };
  assert.equal(shown(undefined, 1), 'Pxyq');
  assert.equal(shown(undefined, -1), 'qyxP');
  assert.equal(shown([1, 0, 2, 1], 1), 'Pxyq');
  assert.equal(shown([1, 0, 2, 1], -1), 'qxyP');
});

// A host leaves room for it by these two (a line of text above a heading, the last word of a line).
test('every companion is drawn within the room it asks for, steam, strings and spread wings too', async () => {
  globalThis.document ??= { createElement: () => new BoundsCanvas() };
  globalThis.window ??= { devicePixelRatio: 1 };
  const { readFileSync } = await import('node:fs'), { bounds } = await import('../engine/pixels.js');
  const { makeCompanion, heightOf, reachOf } = await import('../engine/companion.js');
  const { lookFor, skinsFor } = await import('../engine/skins.js');
  const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8')), wrong = [];
  for (const id of read('index.json')) {
    const me = makeCompanion(read(`${id}/design.json`), 1);
    for (const skin of skinsFor(me.design)) {
      const { extra, design: own } = me.look = lookFor(me.design, skin), design = own || me.design;
      for (const sit of [false, true]) for (let now = 0; now < (design.body.cycle ? 3000 : 70); now += 70) {
        const b = bounds(buildCompanion(design, { ...me.pose, ...me.shapes.normal, sit, extra, view: 'front', face: 1, outfit: { body: 'none', head: 'none' } }, now).px);
        if (-b.r0 > heightOf(me, 1) || Math.max(-b.c0, b.c1 + 1) > reachOf(me)) { wrong.push(`${id}, ${skin}, ${now} ms`); break; }
      }
    }
  }
  assert.deepEqual(wrong, []);
});
