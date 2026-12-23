// What a person paints on single squares of a drawing (engine/ink.js), in small designs: which color wins, that a square
// takes its paint along wherever it is copied, and what the check lets in. Then every companion with one painted square.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './lib/pretend-stage.mjs';                             // (first: it sets up a page without a browser)
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { drawingOf, squareColor } from '../engine/drawings.js';
import { lookFor, evilLook, skinsFor } from '../engine/skins.js';
import { colorOf, mirror, shift, blit } from '../engine/pixels.js';
import { coat } from '../engine/abilities/paintover.js';
import { dyed } from '../engine/abilities/dyed.js';
import { cleanDesign, cleanInk } from '../engine/design-check.js';
import { keyShown } from '../engine/ink.js';
import { useClock } from '../engine/clock.js';
import { openColoring } from '../maker/coloring.js';
import { skinName } from '../ui/content.js';

const MINE = 'my-aaaaaaaaaaaa', A = '#ff5fa2', B = '#336699', PLAIN = '#123456', CHOSEN = '#abcdef', OURS = { B: '#808080', C: '#404040', L: '#202020', W: '#f0f0f0' };
const NONE = { style: 'none', length: 0 };
// A made-up companion of `body`, painted with `ink`; `skin`: what else its skin has.
const painted = (body, ink, skin = {}) => ({ id: 'mine', name: 'Mine', body: { kind: 'art', main: 'B', palette: OURS, eyes: { style: 'none', at: [] }, legs: NONE, ...body },
  skins: { [MINE]: { label: 'Mine', ink: { colors: { a: A, b: B }, plain: {}, drawings: {}, ...ink }, ...skin } } });
const pose = (d, more = {}, shape = 'normal') => ({ armL: 'none', armR: 'none', legs: 'stand', eyes: 'center', outfit: { body: 'none', head: 'none' }, view: 'front', face: 1, ...shapesOf(d)[shape], ...more });
const drawn = (d, more, now = 0, shape) => { const look = lookFor(d, MINE); return buildCompanion(look.design || d, pose(look.design || d, more, shape), now); };
// The colors of a drawing, row by row from the top, "." where nothing is drawn; `look`: another look than the painted one.
function colors(d, more, { now = 0, look = lookFor(d, MINE), shape } = {}) {
  const { px } = drawn(d, more, now, shape), at = new Map(px.map(([c, r, tag, ink]) => [`${c},${r}`, colorOf(tag, c, r, now, look, ink)]));
  const cs = px.map(q => q[0]), rs = px.map(q => q[1]), out = [];
  for (let r = Math.min(...rs); r <= Math.max(...rs); r++) out.push(Array.from({ length: Math.max(...cs) - Math.min(...cs) + 1 }, (_, i) => at.get(`${i + Math.min(...cs)},${r}`) || '.'));
  return out;
}
const grid = (rows, key) => rows.map(row => [...row].map(ch => key[ch] || ch));
const K = { a: A, b: B, p: PLAIN, c: CHOSEN, ...OURS };
const is = (got, rows, what = 'its colors') => assert.deepEqual(got, grid(rows, K), what);

// ---------- which color wins ----------
test('a painted square has its paint, the others ours', () => {
  is(colors(painted({ art: ['BBBB', 'BCCB'] }, { drawings: { front: ['a...', '.b..'] } })), ['aBBB', 'BbCB']);
});

test('a letter\'s own choice colors what is not painted; the paint lies over it', () => {
  is(colors(painted({ art: ['BBBB', 'BCCB'] }, { drawings: { front: ['a...', '.b..'] } }, { colors: { C: CHOSEN, B: CHOSEN } })), ['accc', 'cbcc']);
});

test('the plain color goes on a drawing without a grid, under the letter\'s own choice, and never beside paint', () => {
  const body = { art: ['BBBB', 'BCCB'], variants: { up: { art: ['BCCB', 'BBBB'] } } }, plain = { B: PLAIN, C: PLAIN };
  is(colors(painted(body, { plain, drawings: { front: ['a...', '....'] } })), ['aBBB', 'BCCB'], 'its grid');
  is(colors(painted(body, { plain, drawings: { front: ['a...', '....'] } }), { variant: 'up' }), ['pppp', 'pppp'], 'no grid');
  is(colors(painted(body, { plain, drawings: { front: ['a...', '....'] } }, { colors: { C: CHOSEN } }), { variant: 'up' }), ['pccp', 'pppp'], 'no grid, a letter chosen');
});

test('arms, legs, tail and what it holds have the plain color, also beside a painted drawing', () => {
  const d = painted({ art: ['BBBB', 'BBBB', 'BBBB'], arms: { style: 'block', row: 1, width: 1, length: 2, color: '#AA0000', hand: '#00AA00' }, legs: { style: 'block', cols: [0, 3], width: 1, length: 1, color: '#0000AA' } },
    { plain: { B: PLAIN, arms: PLAIN, legs: PLAIN, hands: PLAIN }, drawings: { front: ['....', '.a..', '....'] } });
  const look = lookFor(d, MINE), { layers } = drawn(d, { armL: 'side', armR: 'side' }), all = layers.flatMap(l => l.px || l.limb.px), body = all.filter(q => q[2] === '@B'), limbs = all.filter(q => q[2] !== '@B');
  for (const tag of ['@arms', '@legs']) assert.ok(limbs.some(q => q[2] === tag), `${tag} are drawn`);
  for (const [c, r, tag, ink] of limbs) assert.equal(colorOf(tag, c, r, 0, look, ink), PLAIN, tag);
  assert.deepEqual([...new Set(body.map(([c, r, tag, ink]) => colorOf(tag, c, r, 0, look, ink)))].sort(), [OURS.B, A].sort());
});

test('a letter changed for the moment shows itself, not the paint on it', () => {
  const eyes = { style: 'letters', at: [], letters: ['L'], closed: 'B' }, front = { front: ['aaaa', 'aaaa'] };
  // A letter another one is shown for, and one that flickers: where the letter stays, the paint does too.
  is(colors(painted({ art: ['BCCB', 'BBBB'] }, { drawings: front }), { swap: { C: 'L' } }), ['aLLa', 'aaaa'], 'swapped');
  const d = painted({ art: ['BLLB', 'BBBB'], eyes }, { drawings: front }), open = drawn(d), shut = drawn(d, { eyes: 'closed' });
  assert.ok(open.px.every(q => q[3] === 'a'), 'open: all painted');
  const lids = shut.px.filter(q => q[3] !== 'a');
  for (const q of shut.px) assert.equal(q[3] === 'a', q[2] === open.px.find(p => p[0] === q[0] && p[1] === q[1])[2], `${q}`);
  assert.ok(lids.every(q => q[3] === '.'), 'a lid over paint is no drawing without a grid');
});

test('a look over it for a while colors the paint too, and what it has no color for shows the paint', () => {
  const d = painted({ art: ['BBBB', 'CCCC'] }, { drawings: { front: ['a..b', 'a..b'] } }), me = { design: d, look: lookFor(d, MINE), shape: { bh: 2, leg: 0 }, pose: {}, rig: { top: -2 } };
  let t = 1000, late = [];
  useClock({ now: () => t, frame: () => {}, later: (cb, ms = 0) => { late.push(cb); return late.length; } });
  try {
    const own = me.look, gold = lookFor(d, 'gold'), over = Object.assign(Object.create(gold), { has: tag => tag === '@B' }), state = coat(me, 'gold', 60000, over);
    const at = (c, r, tag, ink) => me.look.color(tag, c, r, t, ink);
    assert.equal(at(-2, -2, '@B', 'a'), A, 'dry');
    state.progress = 1;
    assert.equal(at(-2, -2, '@B', 'a'), gold.color('@B', -2, -2, t), 'wet');
    assert.equal(at(1, -1, '@C', 'b'), B, 'no color for that letter');
    assert.equal(at(1, -1, '@C', '.'), own.color('@C', 1, -1, t, '.'));
    t = 1e7;
    assert.equal(at(-2, -2, '@B', 'a'), A, 'faded');
  } finally { useClock(null); }
});

test('a dye turns the paint too, from the color it is, and leaves it where the dye is not', () => {
  const d = painted({ art: ['BBBB', 'BBBB'] }, { drawings: { front: ['a..b', 'a..b'] } }), me = { design: d, look: lookFor(d, MINE), shape: { bh: 2, leg: 0 }, pose: {}, rig: { top: -2 } }, own = me.look;
  const asked = [], dye = dyed(me, hex => { asked.push(hex); return '#123456'; }), at = (c, r, ink) => me.look.color('@B', c, r, 0, ink);
  assert.deepEqual([at(-2, -2, 'a'), at(-2, -1, 'a')], [A, A], 'nothing yet');
  dye.to = 0.5;
  assert.deepEqual([at(-2, -2, 'a'), at(-2, -1, 'a'), at(1, -1, 'b')], ['#123456', A, B], 'down to its middle');
  assert.deepEqual(asked, [A]);
  dye.off();
  assert.equal(me.look, own);
});

test('evil eyes glow over paint, and everything else keeps it', () => {
  const d = { ...painted({ art: ['BLLB', 'BBBB'] }, { drawings: { front: ['aaaa', '...b'] } }), evil: { colors: { L: '#FF2020' } } };
  assert.deepEqual(colors(d, {}, { look: evilLook(d, lookFor(d, MINE)) }), [[A, '#FF2020', '#FF2020', A], [OURS.B, OURS.B, OURS.B, B]]);
});

test('a painted square is as see-through as its letter, once', () => {
  const d = painted({ art: ['BBCC', 'BBCC'], opacity: { C: 0.5 } }, { drawings: { front: ['a..b', '....'] } }), bare = painted({ art: ['BBCC', 'BBCC'], palette: { ...OURS, C: B }, opacity: { C: 0.5 } }, {});
  const [[solid, , , through]] = colors(d), [[, , , same]] = colors(bare);
  assert.equal(solid, A);
  assert.notEqual(through, B);
  assert.equal(through.toLowerCase(), same.toLowerCase());
});

test('a skin that moves (sparks, rainbow) leaves the painted squares alone', () => {
  const d = painted({ art: ['BBBB', 'BBBB'] }, { drawings: { front: ['a..a', '....'] } }, { fx: 'rainbow' });
  for (const now of [0, 333, 5000]) { const got = colors(d, {}, { now }); assert.deepEqual([got[0][0], got[0][3]], [A, A]); assert.notEqual(got[1][0], OURS.B); }
});

// Letters with one more color each: L has only ours, W one from a skin of ours too, C is also painted ("plain"), B also
// chosen. The same with its limbs: feet, legs, hands, arms.
const FROM = '#a0522d', LIMBS = { feet: '#000011', legs: '#000022', hands: '#000033', arms: '#000044' }, STEPS = { L: OURS.L, W: FROM, C: PLAIN, B: CHOSEN, feet: LIMBS.feet, legs: FROM, hands: PLAIN, arms: CHOSEN };
const layered = (skin = {}, ink = {}) => painted({ art: ['BCWL', 'LWCB', 'BCWL'], variants: { up: { art: ['LWCB', 'BCWL', 'LWCB'] } },
  side: { art: ['CBWL', 'BWLC', 'CBWL'], eyes: [], tail: { at: [0, 1], art: ['BL', 'CW'], angle: 50 } }, arms: { style: 'block', row: 0, width: 1, length: 3, sleeve: 1, color: LIMBS.arms, hand: LIMBS.hands, grip: 'flag' },
  legs: { style: 'block', cols: [0, 3], width: 1, length: 2, color: LIMBS.legs, foot: LIMBS.feet } },
{ plain: { C: PLAIN, B: PLAIN, hands: PLAIN, arms: PLAIN }, drawings: { front: ['a...', '....', '...a'] }, ...ink },
{ colors: { B: CHOSEN, arms: CHOSEN, C: FROM, W: FROM, hands: FROM, legs: FROM }, under: ['C', 'W', 'hands', 'legs'], ...skin });
const holding = d => ({ ...d, items: { flag: { art: ['BC', 'WL'], grip: [0, 1] } } });
// Every square of it with its color, by what it belongs to: [tag, ink, color, where]. (Arms and tail are held at an
// angle: straight ones are drawn as squares of the body.)
const allOf = (d, more, look, shape, now = 0) => buildCompanion(lookFor(d, MINE).design, pose(d, { armL: 0.5, armR: 0.5, ...more }, shape), now).layers
  .flatMap(l => (l.px || l.limb.px).map(([c, r, tag, ink]) => [tag, ink, colorOf(tag, c, r, now, look, ink), l.px ? 'body' : l.limb.kind]));

test('the color of a letter: chosen, else painted, else that of the skin it was started from, else ours, on everything drawn', () => {
  const d = holding(layered()), look = lookFor(d, MINE), evil = { ...d, evil: { colors: { W: '#FF2020' } } }, seen = new Set();
  const step = (tag, ink) => (ink === 'a' ? A : ink === '.' && tag === '@C' ? FROM : STEPS[tag.slice(1)]);
  for (const [more, shape, what] of [[{}, 'normal', 'front'], [{ variant: 'up' }, 'normal', 'a look'], [{ view: 'side' }, 'side', 'side'], [{ view: 'side', face: -1 }, 'side', 'the other side']]) {
    for (const [tag, ink, color, part] of allOf(d, more, look, shape)) {
      assert.equal(color, step(tag, ink), `${what}: ${tag} ${ink} of its ${part}`);
      seen.add(`${what} ${tag}${ink ?? ''}`).add(`${what} ${part} ${tag}`);
    }
    for (const [tag, ink, color] of allOf(d, more, evilLook(evil, look), shape)) assert.equal(color, tag === '@W' ? '#FF2020' : step(tag, ink), `evil, ${what}: ${tag} ${ink}`);
  }
  for (const what of ['front', 'a look', 'side', 'the other side']) for (const tag of ['@B', '@C', '@W', '@L', '@arms', '@legs']) assert.ok(seen.has(what + ' ' + tag), `${what}: ${tag} is drawn`);
  for (const one of ['front @Ba', 'front @B.', 'front @C.', 'front @hands', 'front @feet', ...['@B', '@C', '@W', '@L'].flatMap(tag => [`side tail ${tag}`, `front item ${tag}`])]) assert.ok(seen.has(one), one);
  // In a coat that has a color for B only, all others are as without it.
  const me = { design: d, look, shape: { bh: 3, leg: 2 }, pose: {}, rig: { top: -5 } };
  useClock({ now: () => 0, frame: () => {}, later: () => 1 });
  try {
    coat(me, 'gold', 60000, { has: tag => tag === '@B', color: () => '#010101' }).progress = 1;
    for (const [tag, ink, color] of allOf(d, {}, me.look, 'normal')) assert.equal(color, tag === '@B' ? '#010101' : step(tag, ink), `coat: ${tag} ${ink}`);
  } finally { useClock(null); }
  // Without "under" all of its colors are the person's.
  const own = lookFor(layered({ under: undefined }), MINE);
  assert.deepEqual(['@B', '@C', '@W', '@L'].map(tag => own.color(tag, 0, 0, 0)), [CHOSEN, FROM, FROM, OURS.L]);
});

test('a color chosen for both arms goes over the one a skin of ours has for the right arm alone', () => {
  const arms = { style: 'block', row: 0, width: 1, length: 2, color: '#000044', right: { color: '#000055' } }, at = skin => { const look = lookFor(painted({ art: ['BBBB'], arms }, {}, skin), MINE); return ['@arms', '@armsR'].map(tag => look.color(tag, 0, 0, 0)); };
  assert.deepEqual(at({ colors: { arms: CHOSEN, armsR: FROM }, under: ['armsR'] }), [CHOSEN, CHOSEN]);
  assert.deepEqual(at({ colors: { arms: FROM, armsR: CHOSEN }, under: ['arms'] }), [FROM, CHOSEN]);
  assert.deepEqual(at({ colors: { arms: FROM, armsR: B }, under: ['arms', 'armsR'] }), [FROM, B]);
});

test('an effect of the skin it was started from moves over that one\'s colors and ours, not over what was chosen or painted', () => {
  for (const fx of ['rainbow', 'aurora', 'gold', 'diamond', 'sparkle', 'lava', 'galaxy', 'charged', 'matrix']) {
    // (Colors near the main one's: some effects leave out the others, a face.)
    const d = layered({ fx }), look = lookFor({ ...d, body: { ...d.body, palette: { ...OURS, C: '#707070', W: '#909090' } } }, MINE), moved = new Set();
    for (let now = 0; now < 6000; now += 250) for (let c = -6; c < 6; c++) for (let r = -6; r < 0; r++) {
      for (const tag of ['@B', '@C', '@arms', '@hands']) assert.equal(look.color(tag, c, r, now), STEPS[tag.slice(1)], `${fx}: ${tag}`);
      assert.equal(look.color('@B', c, r, now, '.'), CHOSEN, fx);
      for (const [tag, ink] of [['@W'], ['@C', '.']]) if (look.color(tag, c, r, now, ink) !== FROM) moved.add(tag);
    }
    assert.ok(moved.size, `${fx} is there`);
  }
});

test('what the skin it was started from adds on top is left out where its main drawing is painted', () => {
  const extra = { front: [[0, -1, ['WW', 'WW']], [2, 0, ['LL']]], side: [[0, 0, ['WWWW']]] }, d = painted({ art: ['BBBB', 'BBBB'], side: { art: ['BBBB', 'BBBB'], eyes: [] } }, { drawings: { front: ['a..b', '....'] } }, { extra });
  const look = lookFor(d, MINE), seen = new Map(drawn(d, { extra: look.extra }).layers.flatMap(l => l.px || []).map(([c, r, tag, ink]) => [`${c},${r}`, colorOf(tag, c, r, 0, look, ink)]));
  const [left, up] = [0, 1].map(i => Math.min(...[...seen.keys()].map(at => +at.split(',')[i]))), row = r => [0, 1, 2, 3].map(c => seen.get(`${left + c},${up + r}`));
  assert.deepEqual([row(0), row(1)], [[OURS.W, OURS.W, undefined, undefined], [A, OURS.W, OURS.L, B]]);
  assert.deepEqual(look.extra.side, extra.side, 'the side isn\'t painted');
  assert.equal(lookFor({ ...d, skins: { flower: { label: 'Flower', extra } } }, 'flower').extra, extra, 'a skin of ours');
});

// ---------- which drawing's paint ----------
const SIDE = { art: ['BBBC', 'BBBB'], eyes: [] };       // (its width is always drawn even)
test('from the side it has the side\'s paint, mirrored with it, and none of the front\'s', () => {
  const d = painted({ art: ['BBBB', 'BBBB'], side: SIDE }, { plain: { B: PLAIN }, drawings: { front: ['aaaa', 'aaaa'], side: ['a...', '.b..'] } });
  is(colors(d, { view: 'side' }, { shape: 'side' }), ['aBBC', 'BbBB']);
  is(colors(d, { view: 'side', face: -1 }, { shape: 'side' }), ['CBBa', 'BBbB']);
  is(colors(painted({ art: ['BBBB', 'BBBB'], side: SIDE }, { plain: { B: PLAIN }, drawings: { front: ['aaaa', 'aaaa'] } }), { view: 'side' }, { shape: 'side' }), ['pppC', 'pppp'], 'only the front has a grid');
});

test('a left side drawn by itself has its own paint, not the right one\'s', () => {
  const left = { art: ['CBBB', 'BBBB'], eyes: [], variants: { up: { art: ['CCBB', 'BBBB'] } } }, body = { art: ['BBBB', 'BBBB'], side: { ...SIDE, left, variants: { down: { art: ['BBBB', 'CCCC'] } } } };
  const d = painted(body, { drawings: { side: ['a...', '....'], left: ['...b', '....'], 'left.up': ['bb..', '....'] } });
  is(colors(d, { view: 'side' }, { shape: 'side' }), ['aBBC', 'BBBB']);
  is(colors(d, { view: 'side', face: -1 }, { shape: 'side' }), ['bBBC', 'BBBB'], 'mirrored, as the drawing itself');
  is(colors(d, { view: 'side', face: -1, variant: 'up' }, { shape: 'side' }), ['BBbb', 'BBBB']);
});

test('a look has the paint of its own drawing, and one without a drawing that of the plain one', () => {
  const d = painted({ art: ['BBBB', 'BBBB'], variants: { shy: { art: ['CCCC', 'BBBB'] } } }, { plain: { C: PLAIN }, drawings: { front: ['a...', '....'], 'front.shy': ['..b.', '....'] } });
  is(colors(d, { variant: 'shy' }), ['CCbC', 'BBBB']);
  is(colors(d, { variant: 'unknown' }), ['aBBB', 'BBBB']);
});

test('resized, a square has the paint of the one it shows; a drawing made for a size has its own', () => {
  const body = { art: ['BBBB', 'BBBB'], sized: { '6x3': { art: ['BBBBBB', 'BCCCCB', 'BBBBBB'], eyes: [] } } }, d = painted(body, { drawings: { front: ['a..b', '....'], 'front@6x3': ['a....b', '.bbbb.', '......'] } });
  is(colors(d, { bw: 8, bh: 4 }), ['aaBBBBbb', 'aaBBBBbb', 'BBBBBBBB', 'BBBBBBBB'], 'twice as large');
  is(colors(d, { bw: 6, bh: 3 }), ['aBBBBb', 'BbbbbB', 'BBBBBB'], 'its own size');
  for (const fit of [undefined, 'careful']) for (const [bw, bh] of [[3, 2], [5, 2], [7, 5]]) {
    const plain = drawn(painted({ ...body, sized: undefined, fit }, {}), { bw, bh }), paint = drawn(painted({ ...body, sized: undefined, fit }, { drawings: { front: ['a..b', '....'] } }), { bw, bh });
    assert.deepEqual(paint.px.map(q => q.slice(0, 3)), plain.px, 'the letters decide what a size keeps, not the paint');
    assert.ok(paint.px.some(q => q[3] === 'a'));
  }
});

test('in an idle animation under a look, what moves has the paint of its step and the rest that of the look', () => {
  const body = { art: ['BBBB', 'BBBB'], variants: { up: { art: ['CCBB', 'BBBB'] }, sit: { art: ['CBBC', '.BB.'] } }, cycle: { variants: ['', 'up'], every: 100, under: ['sit'] } };
  const front = ['a...', 'aaaa'], up = ['.b..', 'bbbb'], sit = ['aaaa', '.aa.'], ink = drawings => ({ plain: { B: PLAIN, C: PLAIN }, drawings });
  const at = (drawings, now) => colors(painted(body, ink(drawings)), { variant: 'sit' }, { now });
  // The first two squares of the top row move: C there is the same letter as the look's, and still the step's.
  is(at({ front, 'front.up': up, 'front.sit': sit }, 0), ['aBaa', '.aa.']);
  is(at({ front, 'front.up': up, 'front.sit': sit }, 100), ['Cbaa', '.aa.']);
  is(at({ 'front.sit': sit }, 100), ['ppaa', '.aa.'], 'the step has no grid');
  is(at({ front, 'front.up': up }, 100), ['Cbpp', '.pp.'], 'the look has no grid');
  is(at({ front }, 100), ['pppp', '.pp.'], 'neither: the plain drawing\'s is not shown');
  // Two skins of one design, one after the other: each its own.
  const d = painted(body, ink({ 'front.up': up, 'front.sit': sit })), other = { ...d, skins: { [MINE]: { ...d.skins[MINE], ink: { ...ink({ 'front.up': ['a...', '....'], 'front.sit': ['....', '....'] }), colors: { a: A } } } } };
  is(colors(d, { variant: 'sit' }, { now: 100 }), ['Cbaa', '.aa.']);
  is(colors(other, { variant: 'sit' }, { now: 100 }), ['aCBC', '.BB.']);
  is(colors(d, { variant: 'sit' }, { now: 100 }), ['Cbaa', '.aa.']);
});

test('a drawing of a skin\'s own is painted by the same keys', () => {
  is(colors(painted({ art: ['BBBB', 'BBBB'] }, { drawings: { front: ['...a', '....'] } }, { body: { art: ['CCCB', 'BBBB'] } })), ['CCCa', 'BBBB']);
});

// ---------- copies ----------
test('mirrored, moved and drawn, a square keeps its paint, and one without stays as it was', () => {
  const px = [[0, 0, '@B', 'a'], [1, 0, '@B', '.'], [2, 0, '@B']], fills = [];
  assert.deepEqual(mirror(px), [[-1, 0, '@B', 'a'], [-2, 0, '@B', '.'], [-3, 0, '@B']]);
  assert.deepEqual(shift(px, 1, 2), [[1, 2, '@B', 'a'], [2, 2, '@B', '.'], [3, 2, '@B']]);
  const ctx = { fillStyle: '', fillRect() { fills.push(this.fillStyle); } }, d = painted({ art: ['BBB'] }, { plain: { B: PLAIN } });
  blit(px, 0, 0, 1, 0, lookFor(d, MINE), null, ctx);
  assert.deepEqual([...new Set(fills)], [A, OURS.B, PLAIN]);
});

test('a move that draws squares itself gets the color of each from squareColor', () => {
  const d = painted({ art: ['BC.'], variants: { up: { art: ['CC.'] } }, side: { art: ['CB'], eyes: [] } }, { plain: { C: PLAIN }, drawings: { front: ['a..'], side: ['.b'] } }), me = { design: d, look: lookFor(d, MINE) };
  assert.deepEqual([0, 1, 2, 3].map(c => squareColor(me, 'front', c, 0, 0)), [A, OURS.C, null, null]);
  assert.deepEqual([squareColor(me, 'front.up', 0, 0, 0), squareColor(me, 'side', 1, 0, 0), squareColor(me, 'side.none', 1, 0, 0)], [PLAIN, B, null]);
  assert.equal(squareColor({ ...me, evil: true, design: { ...d, evil: { colors: { B: '#FF2020' } } } }, 'front', 0, 0, 0), '#FF2020');
});

// ---------- every companion ----------
const ids = JSON.parse(fs.readFileSync(new URL('../companions/index.json', import.meta.url))), designs = ids.map(id => JSON.parse(fs.readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)))).filter(d => d.body.art);
const keysOf = body => {
  const looks = [['front', body], ['side', body.side], ['left', body.side?.left]].flatMap(([view, of]) => (of ? [view, ...Object.keys(of.variants || {}).map(l => `${view}.${l}`), ...Object.keys(of.sized || {}).map(s => `${view}@${s}`)] : []));
  return looks.filter(key => drawingOf(body, key));
};

test('in every companion each square has the paint of the very square it shows, in every look, view and size', () => {
  let squares = 0;
  for (const d of designs) {
    const keys = keysOf(d.body), drawings = Object.fromEntries(keys.map(key => [key, drawingOf(d.body, key).map((row, r) => [...row].map((ch, c) => ({ key, ch, at: [c, r] })))]));
    const body = { ...d.body, ink: { drawings } }, shapes = shapesOf(d), looks = [null, ...new Set([...Object.keys(d.body.variants || {}), ...Object.keys(d.body.side?.variants || {})])];
    for (const variant of looks) for (const view of ['front', 'side']) for (const face of [1, -1]) for (const [shape, now] of [[view === 'side' ? 'side' : 'normal', 0], ['stretch', 1234]]) {
      const more = pose(d, { variant, view, face, ...shapes[shape], eyes: now ? 'closed' : 'center' }), got = buildCompanion({ ...d, body }, more, now), bare = buildCompanion(d, more, now), used = new Set();
      assert.deepEqual(got.px.map(q => q.slice(0, 3)), bare.px, `${d.id} ${variant} ${view}`);
      for (const [, , tag, ink] of got.px) if (ink?.key) { squares++; used.add(ink.key); assert.equal(tag, '@' + ink.ch, `${d.id} ${variant} ${view}: ${ink.key} ${ink.at}`); }
      // Only from the drawing it shows: its look's, or its view's (and in an idle animation a step's).
      const own = body.side?.left && face < 0 ? 'left' : 'side', chain = [...(view === 'side' && body.side ? [`${own}.${variant}`, own, 'side'] : []), `front.${variant}`, 'front'], cycle = d.body.cycle && (!variant || d.body.cycle.under?.includes(variant));
      const expected = chain.find(key => drawings[key]);
      if (!cycle) assert.ok([...used].every(key => key === expected || key.includes('@')), `${d.id} ${variant} ${view} ${face}: ${[...used]} for ${expected}`);
    }
  }
  assert.ok(squares > 100000, `${squares} squares`);
});

test('every companion with one painted square shows it turned round, in a hat, nodding and in a coat', () => {
  for (const d of designs) {
    const { hat, head, main } = d.body, art = d.body.art, hidden = new Set([...(hat?.letters || []), ...Object.keys(hat?.letters || {})]);
    // A square of its main color, as high up as there is one a hat leaves alone.
    const from = Math.floor(art.length * 0.4), order = [...art.keys()].sort((a, b) => Math.abs(a - from) - Math.abs(b - from));
    const cell = order.flatMap(r => [...art[r]].map((ch, c) => [c, r, ch])).find(([, , ch]) => ch === (main || 'B') && !hidden.has(ch)) || order.flatMap(r => [...art[r]].map((ch, c) => [c, r, ch])).find(([, , ch]) => ch !== '.' && !hidden.has(ch));
    if (!cell) continue;
    const one = art.map((row, r) => [...row].map((_, c) => (c === cell[0] && r === cell[1] ? 'a' : '.')).join(''));
    // (and on the steps of its idle animation, where they show the same letter there)
    const steps = Object.entries(d.body.variants || {}).filter(([name, v]) => d.body.cycle?.variants.includes(name) && v.art?.length === art.length && v.art[cell[1]][cell[0]] === cell[2] && v.art[cell[1]].length === art[0].length);
    const drawings = { front: one, ...Object.fromEntries(steps.map(([name]) => [`front.${name}`, one])) }, mine = { ...d, skins: { ...d.skins, [MINE]: { label: 'Mine', ink: { colors: { a: A }, plain: {}, drawings } } } };
    const look = lookFor(mine, MINE), cover = { nod: { nod: 0.6 }, 'the other way': { face: -1 }, hat: { outfit: { body: 'none', head: 'tophat' } }, coat: { outfit: { body: 'suit', head: 'none' } }, still: {} };
    for (const [name, more] of Object.entries(cover)) {
      const { layers } = buildCompanion(look.design, pose(mine, more), 0), all = layers.flatMap(l => l.px || l.limb.px), ours = all.filter(q => q[3] === 'a');
      assert.ok(ours.length >= 1, `${d.id}, ${name}: not drawn`);
      for (const [c, r, tag, ink] of ours) {
        assert.equal(tag, '@' + cell[2], `${d.id}, ${name}`);
        assert.equal(look.color(tag, c, r, 0, ink).slice(0, 7), A, `${d.id}, ${name}`);
      }
      for (const [c, r, tag, ink] of all) if (tag[0] === '@' && ink !== 'a') assert.equal(look.color(tag, c, r, 0, ink), lookFor(d, 'original').color(tag, c, r, 0), `${d.id}, ${name}: ${tag}`);
    }
  }
});

// ---------- the check ----------
const known = new Set(['B', 'C', 'main', 'arms']), BODY = { art: ['BB.', 'BCB'], variants: { shy: { art: ['BBB', '...'] } }, sized: { '2x1': { art: ['BB'] } }, side: { art: ['BB'], left: { art: ['CB'] } } };
const INK = { colors: { a: A }, plain: { B: PLAIN }, drawings: { front: ['a..', '..a'] } };
// (The jellyfish and Nessie, too: their steps are squeezed, so the square is there but not always in its place.)
test('one stroke on whoever never stands still is seen at every step of the idle animation', () => {
  const SEEN = '#fe01fd';
  for (const [id, inPlace] of [['qubit', true], ['lull', true], ['jellyfish', false], ['nessie', false]]) for (const view of ['front', 'side']) {
    const d = designs.find(one => one.id === id), { every, variants } = d.body.cycle, rows = drawingOf(d.body, view), squares = rows.flatMap((row, r) => [...row].flatMap((ch, c) => (/[. ]/.test(ch) ? [] : [[c, r]])));
    // (Every seventh, each beginning a coloring of its own. A step without a square there needn't show it.)
    for (const [c, r] of squares.filter((_, i) => i % 7 === 3)) {
      const coloring = openColoring(d, { id: MINE, name: 'Mine' });
      assert.ok(coloring.paint(view, [[c, r]], SEEN));
      const worn = { ...d, skins: { ...d.skins, [MINE]: coloring.worn() } }, look = lookFor(worn, MINE), from = look.design || worn, shape = view === 'side' ? 'side' : 'normal', places = new Set();
      variants.forEach((variant, step) => {
        if (/[. ]/.test(drawingOf(d.body, keyShown(d.body, view, variant))[r]?.[c] ?? '.')) return;
        const now = step * every + every / 2, { px } = buildCompanion(from, pose(from, { view }, shape), now), got = px.filter(([x, y, tag, ink]) => colorOf(tag, x, y, now, look, ink)?.slice(0, 7) === SEEN);
        assert.ok(got.length, `${id} ${view} ${c},${r}: ${variant || 'the main drawing'}`);
        places.add(got.map(([x, y]) => `${x},${y}`).join(' '));
      });
      if (inPlace) assert.equal(places.size, 1, `${id} ${view} ${c},${r} stays where it is`);
    }
  }
});

test('the check lets a sound ink in, as a copy', () => {
  const ink = structuredClone(INK), got = cleanInk(ink, BODY, k => known.has(k));
  assert.deepEqual(got, INK);
  assert.notEqual(got.drawings.front, ink.drawings.front);
  assert.deepEqual(cleanInk({ colors: {}, drawings: {} }, BODY, () => false), { colors: {}, plain: {}, drawings: {} });
  for (const [key, rows] of Object.entries({ 'front.shy': ['aaa', '...'], 'front@2x1': ['.a'], side: ['a.'], left: ['.a'] })) assert.ok(cleanInk({ ...INK, drawings: { [key]: rows } }, BODY, k => known.has(k)), key);
});

test('the check turns down an ink with anything wrong in it', () => {
  const wrong = { 'no object': 'a', 'a list': [], 'no colors': { drawings: {} }, 'no drawings': { colors: {} }, 'a field nobody knows': { ...INK, more: 1 },
    'a color that is none': { ...INK, colors: { a: 'red' } }, 'a see-through color': { ...INK, colors: { a: '#ff5fa280' } }, 'two letters': { ...INK, colors: { a: A, ab: A } }, 'a letter that is none': { ...INK, colors: { a: A, '.': A } },
    'the plain color of no letter': { ...INK, plain: { Z: PLAIN } }, 'a plain color that is none': { ...INK, plain: { B: 7 } },
    'no such drawing': { ...INK, drawings: { 'front.none': ['a..', '...'] } }, 'no such view': { ...INK, drawings: { back: ['a..', '...'] } }, 'a name of every object': { ...INK, drawings: { 'front.constructor': ['a'] } }, 'a letter of every object': { ...INK, drawings: { front: ['constructor', '...'] } },
    'too few rows': { ...INK, drawings: { front: ['a..'] } }, 'a row too long': { ...INK, drawings: { front: ['a...', '...'] } }, 'rows that are none': { ...INK, drawings: { front: [['a', '.', '.'], '...'] } },
    'paint on nothing': { ...INK, drawings: { front: ['..a', '...'] } }, 'a letter without a color': { ...INK, drawings: { front: ['b..', '...'] } } };
  for (const [what, ink] of Object.entries(wrong)) assert.equal(cleanInk(ink, BODY, k => known.has(k)), null, what);
  assert.equal(cleanInk({ ...INK, colors: { a: A, b: B } }, BODY, k => known.has(k), 1), null, 'more colors than there may be');
});

const checked = (key, skin) => cleanDesign({ id: 'made-aaaaaaaaaaaa', name: 'Mine', body: { kind: 'art', art: ['BBBB', 'BBBB'], main: 'B', palette: { B: '#808080' }, eyes: { style: 'none', at: [] }, legs: NONE }, moves: {}, skins: { [key]: { label: 'Mine', ...skin } } });
test('a design keeps the paint of a skin of a person\'s own, and nobody else\'s', () => {
  const ink = { colors: { a: A }, plain: { B: PLAIN }, drawings: { front: ['a...', '...a'] } };
  const mine = checked(MINE, { ink });
  assert.deepEqual(mine.design?.skins?.[MINE]?.ink, ink, JSON.stringify(mine));
  const other = checked('sunset', { ink, colors: { B: CHOSEN } });
  assert.equal(other.design.skins.sunset.ink, undefined);
  assert.ok(other.design.skins.sunset, 'the rest of that skin stays');
  const bad = checked(MINE, { ink: { ...ink, drawings: { front: ['a...'] } }, colors: { B: CHOSEN } });
  assert.equal(bad.design.skins?.[MINE], undefined, 'a skin with a wrong grid goes');
  assert.ok(bad.notes.length, 'and is told');
});

test('which colors came from a skin of ours is known in a skin of a person\'s own only, and only for colors it has', () => {
  const colors = { B: CHOSEN }, get = (id, under) => { const { design, notes } = checked(id, { colors, under }); return [design.skins[id].under, notes.map(({ code, path }) => `${code} ${path}`)]; };
  assert.deepEqual(get(MINE, ['B']), [['B'], []]);
  assert.deepEqual(get(MINE, []), [[], []]);
  assert.deepEqual(get(MINE, ['B', 'B', 'Z', 'constructor', ['B'], 1, null])[0], ['B']);
  for (const wrong of ['B', { B: CHOSEN }, ['Z'], [['B']], 7, null, Array(1000).fill('B')]) assert.deepEqual(get(MINE, wrong), [undefined, ['wrong skins.*.under']], JSON.stringify(wrong)?.slice(0, 40));
  assert.deepEqual(get('sunset', ['B']), [undefined, ['unknown skins.*.*']]);
});

test('a skin of a person\'s own is listed by its name as they wrote it', () => {
  const d = painted({ art: ['BB'] }, {}, { label: 'Gold' });
  assert.ok(skinsFor(d).includes(MINE));
  assert.equal(skinName(d, MINE), 'Gold');
});
