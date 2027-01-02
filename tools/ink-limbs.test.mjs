// What a person paints on the squares of a companion's arms, legs and tail, of what lies behind it and of what hangs
// from it (engine/ink.js): the keys of those drawings, and that each square takes its paint along wherever the rig
// (engine/rig.js) puts it. First in small designs, as pictures; then every companion in every pose.
import './lib/pretend-stage.mjs';                             // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { armOf } from '../engine/arms.js';
import { partsOn } from '../engine/careful.js';
import { drawingOf, limbDrawings } from '../engine/drawings.js';
import { cleanDesign, cleanInk } from '../engine/design-check.js';
import { lookFor } from '../engine/skins.js';
import { colorOf } from '../engine/pixels.js';

const MINE = 'my-000000000001', A = '#ff5fa2', B = '#336699', PLAIN = '#123456';
const pose = (design, more = {}) => ({ armL: 'none', armR: 'none', legs: 'stand', eyes: 'center', outfit: { body: 'none', head: 'none' }, view: 'front', face: 1, ...shapesOf(design)[more.view === 'side' ? 'side' : 'normal'], ...more });
const design = (body, drawings, ink = {}) => ({ id: 'mine', name: 'Mine', body: { kind: 'art', main: 'B', palette: Object.fromEntries([...'BCDEFGH'].map((ch, i) => [ch, `#${i}0${i}0${i}0`])), eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 0 }, art: ['BBBB', 'BBBB', 'BBBB'], ...body },
  skins: { [MINE]: { label: 'Mine', ink: { colors: { a: A, b: B }, plain: {}, drawings, ...ink } } } });
const built = (d, more, now = 0) => { const { design: own } = lookFor(d, MINE); return buildCompanion(own, pose(own, more), now); };
// What is drawn, row by row: the letter of a square's paint, else that of its drawing ("." where nothing is).
function picture(d, more, now) {
  const at = new Map(built(d, more, now).px.map(([c, r, tag, ink]) => [`${c},${r}`, ink && ink !== '.' ? ink : tag[0] === '@' ? tag[1] : '#']));
  const [cs, rs] = [0, 1].map(i => [...at.keys()].map(cell => +cell.split(',')[i])), [c0, c1, r0, r1] = [Math.min(...cs), Math.max(...cs), Math.min(...rs), Math.max(...rs)];
  return Array.from({ length: r1 - r0 + 1 }, (_, r) => Array.from({ length: c1 - c0 + 1 }, (_, c) => at.get(`${c0 + c},${r0 + r}`) || '.').join(''));
}
const is = (d, more, rows, what) => assert.deepEqual(picture(d, more), rows, what);
// What is painted, by letter and paint, of all that is drawn.
const inkOf = (d, more) => built(d, more).px.filter(q => q[3] && q[3] !== '.').map(([, , tag, ink]) => tag[1] + ink).sort().join(' ');
const both = { armL: 'side', armR: 'side' };

// ---------- the keys ----------
const FULL = { art: ['BB'], variants: { flap: { behind: [[0, 0, ['D']], [1, 0, ['DD']]] }, still: { behind: [] } }, arms: { art: ['CD'], artR: ['DC'], sideArt: ['CC'] }, legs: { art: ['EF'], sideArt: ['EE'] }, behind: [[0, 0, ['G']], [1, 0, ['GG']]], hanging: { parts: [{ at: [0, 0], art: ['H'] }] },
  side: { art: ['BC'], tail: { at: [0, 0], art: ['BD'], tip: { art: ['DD'] } }, behind: [[0, 0, ['HG']]], hanging: { parts: [{ at: [0, 0], art: ['HH'] }] }, variants: { sit: { behind: [[0, 0, ['HD']]], tail: { art: ['BE'], tip: { art: ['EB'] } } }, nap: { tail: { angle: 20 } }, gone: { tail: false } },
    left: { art: ['CB'], arm: ['FC'], leg: ['FE'], behind: [[0, 0, ['BG']]], variants: { sit: { behind: [[0, 0, ['DG']]], tail: { art: ['BF'], tip: { art: ['FB'] } } } } } } };
test('every drawing beside the body has its key', () => {
  const keys = { arm: ['CD'], armR: ['DC'], armSide: ['CC'], leftArm: ['FC'], leg: ['EF'], legSide: ['EE'], leftLeg: ['FE'], tail: ['BD'], tailTip: ['DD'], 'tail.sit': ['BE'], 'tailTip.sit': ['EB'], 'leftTail.sit': ['BF'], 'leftTailTip.sit': ['FB'],
    'behind.0': ['G'], 'behind.1': ['GG'], 'behind.flap.0': ['D'], 'behind.flap.1': ['DD'], 'sideBehind.0': ['HG'], 'sideBehind.sit.0': ['HD'], 'leftBehind.0': ['BG'], 'leftBehind.sit.0': ['DG'], 'hanging.0': ['H'], 'sideHanging.0': ['HH'] };
  assert.deepEqual(Object.fromEntries(limbDrawings(FULL)), keys);
  for (const [key, rows] of Object.entries(keys)) assert.deepEqual(drawingOf(FULL, key), rows, key);
  const each = { legs: { art: [['EF'], ['FE']], sideArt: [['EE'], ['FF']] } };
  assert.deepEqual(Object.fromEntries(limbDrawings(each)), { 'leg.0': ['EF'], 'leg.1': ['FE'], 'legSide.0': ['EE'], 'legSide.1': ['FF'] });
});

test('no other word is a key, and none of a drawing that isn\'t there', () => {
  for (const key of ['', 'arms', 'armL', 'arm.0', 'leg.0', 'leg.', 'leg.constructor', 'tail.nap', 'tail.gone', 'tailTip.nap', 'tail.constructor', 'tail.', 'leftTail', 'leftTailTip', 'leftTail.nap', 'behind', 'behind.2', 'behind.00', 'behind.01', 'behind.-1', 'behind.1.0', 'behind.length', 'behind.flap', 'behind.flap.2', 'behind.flap.00', 'behind.flap.', 'behind.flap.0.0', 'behind.0.flap', 'behind.still.0', 'behind.sit.0', 'behind.constructor.0', 'behind.flap.length', 'sideBehind.flap.0', 'leftBehind.flap.0', 'leg.flap.0', 'hanging.flap.0', 'tail.sit.0', 'hanging', 'hanging.1', 'hanging.0.art',
    'leftHanging.0', 'constructor', '__proto__', 'toString', 'Arm', 'arm ', ' arm', 'arm@2x1']) assert.equal(drawingOf(FULL, key), undefined, key);
  const each = { legs: { art: [['EF'], ['FE']] } };
  for (const key of ['leg', 'leg.2', 'leg.01', 'leg.00', 'leg.1e0', 'legSide', 'legSide.0']) assert.equal(drawingOf(each, key), undefined, key);
  for (const bare of [{ art: ['B'] }, { art: ['B'], arms: false, legs: { style: 'none' }, side: { art: ['B'], left: {}, variants: { sit: { tail: { art: ['B'] } } } }, hanging: false }, { arms: { style: 'block', color: '#000000' }, legs: { style: 'block' }, side: null, behind: null }]) assert.deepEqual(limbDrawings(bare), []);
  // Not more of each than there may be.
  const many = n => Array.from({ length: n }, () => ['B']);
  assert.deepEqual(limbDrawings({ legs: { art: many(14) }, behind: many(6).map(rows => [0, 0, rows]), variants: { flap: { behind: many(6).map(rows => [0, 0, rows]) } }, hanging: { parts: many(9).map(art => ({ at: [0, 0], art })) } }).map(([key]) => key).filter(key => /\.(3|4|7|8|11|12)$/.test(key)), ['leg.3', 'leg.4', 'leg.7', 'leg.8', 'leg.11', 'behind.3', 'behind.flap.3', 'hanging.3', 'hanging.4', 'hanging.7']);
});

// ---------- arms ----------
const ARM = { style: 'block', row: 0, width: 2, length: 3, sleeve: 1, art: ['CD', 'CD', 'EF'] };
test('one drawing for both arms: painted once it shows on both, mirrored', () => {
  is(design({ arms: ARM }, { arm: ['a.', '..', '.b'] }), both, ['DaBBBBaD', 'DCBBBBCD', 'bEBBBBEb']);
  is(design({ arms: ARM }, { arm: ['a.', '..', '.b'] }), { armR: 'side' }, ['BBBBaD', 'BBBBCD', 'BBBBEb']);
});
test('a right arm of its own has its own paint, and none of the left one\'s', () => {
  const arms = { ...ARM, artR: ['GH', 'GH', 'GH'] };
  is(design({ arms }, { arm: ['a.', '..', '..'], armR: ['..', '.b', '..'] }), both, ['DaBBBBGH', 'DCBBBBGb', 'FEBBBBGH']);
  is(design({ arms }, { arm: ['a.', '..', '..'] }), both, ['DaBBBBGH', 'DCBBBBGH', 'FEBBBBGH']);
  // Longer than its drawing for that side: it shows the other one ("fitsArm"), with that one's paint.
  const long = { ...arms, art: ['CD', 'CD', 'EF', 'EF'], right: { length: 4 } };
  is(design({ arms: long }, { arm: ['..', '..', '..', 'ab'], armR: ['bb', '..', '..'] }), { armR: 'side' }, ['BBBBCD', 'BBBBCD', 'BBBBEF', '....ab']);
  // A bar in one color has no drawing, and no paint: only "plain".
  const bar = design({ arms: { ...arms, right: { length: 5 }, color: '#000001', hand: '#000002' } }, { arm: ['aa', 'aa', 'aa'], armR: ['aa', 'aa', 'aa'] });
  assert.ok(built(bar, { armR: 'side' }).px.filter(([, , tag]) => /R$/.test(tag)).length === 10 && built(bar, { armR: 'side' }).px.every(q => q.length === 3));
});
test('with one arm there is one drawing, on either side and turned', () => {
  for (const [only, front] of [['left', ['DaBBBB', 'DCBBBB', 'FEBBBB']], ['right', ['BBBBaD', 'BBBBCD', 'BBBBEF']]]) {
    const d = design({ arms: { ...ARM, only, artR: ['GH', 'GH', 'GH'] }, side: { art: ['BBBB', 'BBBB', 'BBBB'], eyes: [], armCol: 1 } }, { arm: ['a.', '..', '..'], armR: ['bb', 'bb', 'bb'] });
    is(d, both, front, only);
    const turned = picture(d, { ...both, view: 'side' }).join('');
    assert.ok(turned.includes('a') && !turned.includes('b') && !/[GH]/.test(turned), `${only}: ${turned}`);
  }
});
const SIDE = { art: ['BBBB', 'BBBB', 'BBBB'], eyes: [], armCol: 1 };
test('from the side it shows the painted side arm, else the near one, each with its own paint', () => {
  const paint = { arm: ['a.', '..', '..'], armR: ['b.', '..', '..'], armSide: ['..', '..', 'ab'] }, artR = ['GH', 'GH', 'GH'], sideArt = ['EE', 'EE', 'EE'], turned = (arms, face) => picture(design({ arms: { ...ARM, ...arms }, side: SIDE }, paint), { ...both, view: 'side', face });
  assert.deepEqual([turned({ sideArt }, 1), turned({ sideArt, artR }, -1)], [['BEEB', 'BEEB', 'BabB'], ['BEEB', 'BEEB', 'BbaB']]);
  assert.deepEqual([turned({ artR }, 1), turned({ artR }, -1)], [['BbHB', 'BGHB', 'BGHB'], ['BHbB', 'BHGB', 'BHGB']], 'the right one both ways');
  assert.deepEqual([turned({}, 1), turned({}, -1)], [['BaDB', 'BCDB', 'BEFB'], ['BDaB', 'BDCB', 'BFEB']]);
  // Described by themselves: the left one facing right, the right one facing left.
  assert.deepEqual([turned({ artR, right: {} }, 1), turned({ artR, right: {} }, -1)].map(rows => rows.join('').replace(/[^ab]/g, '')), ['a', 'b']);
  assert.deepEqual(turned({ sideArt: ['..', '..', '..'] }, 1), ['BBBB', 'BBBB', 'BBBB'], 'all dots: hidden');
});

// ---------- legs ----------
const LEGS = { style: 'block', cols: [0, 2], width: 2, length: 2, art: ['CD', 'EF'] }, WIDE = ['BBBB', 'BBBB'];
test('one drawing for all legs: painted once it shows on each, mirrored on the right', () => {
  is(design({ art: WIDE, legs: LEGS }, { leg: ['a.', '.b'] }), {}, ['BBBB', 'BBBB', 'aDDa', 'EbbE']);
  is(design({ art: WIDE, legs: LEGS }, { leg: ['a.', '.b'] }), { leg: 3 }, ['BBBB', 'BBBB', 'aDDa', 'EbbE', 'EbbE'], 'longer: its last row again');
  is(design({ art: WIDE, legs: { ...LEGS, length: 4, art: ['CC', 'DD', 'EE', 'FF'], give: 1 } }, { leg: ['aa', 'bb', '..', 'ab'] }), { leg: 3 }, ['BBBB', 'BBBB', 'aaaa', 'EEEE', 'abba'], 'what gives is left out with its paint');
});
test('a list has a drawing and a paint for each leg, none of them mirrored', () => {
  const art = [['CD', 'CD'], ['EF', 'EF']];
  is(design({ art: WIDE, legs: { ...LEGS, art } }, { 'leg.0': ['a.', '..'], 'leg.1': ['b.', '..'] }), {}, ['BBBB', 'BBBB', 'aDbF', 'CDEF']);
  is(design({ art: WIDE, legs: { ...LEGS, art } }, { 'leg.1': ['b.', '..'] }), {}, ['BBBB', 'BBBB', 'CDbF', 'CDEF']);
  is(design({ art: ['BBBBBB'], legs: { ...LEGS, cols: [0, 2, 4], art } }, { 'leg.0': ['a.', '..'] }), {}, ['BBBBBB', 'BBBBBB', 'aDEFaD', 'CDEFCD'], 'more legs than drawings: from the first again');
});
test('from the side the legs show their side drawings, one or a list', () => {
  const side = { art: WIDE, eyes: [], legs: [0, 2] }, paint = { leg: ['aa', 'aa'], legSide: ['b.', '..'], 'legSide.0': ['..', 'b.'], 'legSide.1': ['.a', '..'] };
  is(design({ art: WIDE, legs: { ...LEGS, sideArt: ['GH', 'GH'] }, side }, paint), { view: 'side' }, ['BBBB', 'BBBB', 'bHbH', 'GHGH']);
  is(design({ art: WIDE, legs: { ...LEGS, sideArt: ['GH', 'GH'] }, side }, paint), { view: 'side', face: -1 }, ['BBBB', 'BBBB', 'HbHb', 'HGHG']);
  is(design({ art: WIDE, legs: { ...LEGS, sideArt: [['GH', 'GH'], ['EF', 'EF']] }, side }, paint), { view: 'side' }, ['BBBB', 'BBBB', 'GHEa', 'bHEF']);
  is(design({ art: WIDE, legs: LEGS, side }, paint), { view: 'side' }, ['BBBB', 'BBBB', 'aaaa', 'aaaa'], 'without one: the front\'s');
});

// ---------- a left side drawn by itself ----------
test('a left side drawn by itself has its own arm and leg, and where it has none those it shows', () => {
  const left = { art: ['GGGG', 'GGGG', 'GGGG'], eyes: [], armCol: 1 }, paint = { arm: ['a.', '..', '..'], armSide: ['b.', '..', '..'], leg: ['a.', '..'], legSide: ['.b', '..'], leftArm: ['..', 'ab', '..'], leftLeg: ['..', 'ab'] };
  const d = (own, limbs = {}) => design({ arms: { ...ARM, sideArt: ['EE', 'EE', 'EE'], ...limbs }, legs: { ...LEGS, sideArt: ['HH', 'HH'] }, side: { ...SIDE, legs: [0, 2], left: { ...left, ...own } } }, paint);
  is(d({ arm: ['FF', 'FF', 'FF'], leg: ['DD', 'DD'] }), { ...both, view: 'side', face: -1 }, ['GFFG', 'GbaG', 'GFFG', 'DDDD', 'baba'], 'its own');
  is(d({ arm: ['FF', 'FF', 'FF'], leg: ['DD', 'DD'] }), { ...both, view: 'side' }, ['BbEB', 'BEEB', 'BEEB', 'HbHb', 'HHHH'], 'the right side');
  // (Without its own it shows the front's, not the right side's: "sideArt" is a drawing of that side.)
  is(d({}), { ...both, view: 'side', face: -1 }, ['GDaG', 'GDCG', 'GFEG', 'aDDa', 'EFFE'], 'none of its own');
});

// ---------- tail, behind, hanging ----------
const tailed = (side, drawings) => design({ side: { ...SIDE, art: ['BBB', 'BBB', 'BBB'], tail: { at: [-0.5, 1.5], angle: 90, art: ['C', 'D', 'E'], tip: { art: ['F', 'G'], angle: 0 } }, ...side } }, drawings);
test('the tail and its tip have their paint, and a look has its own where it draws them anew', () => {
  const drawings = { tail: ['.', 'a', '.'], tailTip: ['.', 'b'], 'tail.sit': ['b'], 'tailTip.up': ['a'] };
  const d = tailed({ variants: { sit: { tail: { art: ['H'] } }, up: { tail: { tip: { art: ['H'] } } }, low: { tail: { angle: 45 } }, off: { tail: false } } }, drawings);
  for (const face of [1, -1]) for (const tail of [0, 0.4]) {
    const seen = (variant, more) => inkOf(d, { view: 'side', face, tail, variant, ...more });
    assert.deepEqual([seen(null), seen('sit'), seen('up'), seen('low'), seen('off'), seen('unknown')], ['Da Gb', 'Gb Hb', 'Da Ha', 'Da Gb', '', 'Da Gb']);
    assert.equal(seen(null, { legs: 'walk', stride: 1 }), 'Da Gb');
  }
});
test('a left side drawn by itself has the tail\'s paint, and its own for its looks', () => {
  const look = art => ({ sit: { art: ['BBB', 'BBB', 'BBB'], tail: { art: [art] } } });
  const d = tailed({ variants: look('H'), left: { art: ['BBB', 'BBB', 'BBB'], eyes: [], variants: look('E') } }, { tail: ['.', 'a', '.'], 'tail.sit': ['a'], 'leftTail.sit': ['b'] });
  assert.deepEqual([1, -1].map(face => inkOf(d, { view: 'side', face, variant: 'sit' })), ['Ha', 'Eb']);
  assert.deepEqual([1, -1].map(face => inkOf(d, { view: 'side', face })), ['Da', 'Da']);
});
test('what lies behind the body has the paint of its view, and a look that has its own there has that one\'s', () => {
  const behind = [[-1, 0, ['C']], [4, 1, ['D', 'E']]], drawings = { 'behind.0': ['a'], 'behind.1': ['.', 'b'], 'sideBehind.0': ['b'], 'leftBehind.0': ['a'] };
  const d = design({ behind, variants: { cape: { behind: [[-1, 0, ['F']]] } }, side: { ...SIDE, behind: [[-1, 0, ['G']]], left: { ...SIDE, behind: [[-1, 1, ['H']]] } } }, drawings);
  is(d, {}, ['aBBBB.', '.BBBBD', '.BBBBb']);
  is(d, { variant: 'cape' }, ['FBBBB', '.BBBB', '.BBBB'], 'none of the other\'s');
  is(d, { view: 'side' }, ['bBBBB', '.BBBB', '.BBBB']);
  is(d, { view: 'side', face: -1 }, ['BBBB.', 'BBBBa', 'BBBB.']);
  // A left side with nothing behind it shows nothing there, and no paint.
  is(design({ side: { ...SIDE, behind: [[-1, 0, ['G']]], left: SIDE } }, drawings), { view: 'side', face: -1 }, ['BBBB', 'BBBB', 'BBBB']);
});
test('what a look draws behind the body by itself has paint of its own, on each side, and through an idle animation', () => {
  const wing = ch => [[-1, 0, [ch]]], look = (ch, more = {}) => ({ flap: { behind: wing(ch), ...more }, still: { hanging: false }, bare: { behind: [] }, shut: {} });
  const left = { ...SIDE, behind: wing('H'), variants: look('E') };
  const d = design({ behind: wing('C'), variants: look('F'), side: { ...SIDE, behind: wing('G'), variants: look('D'), left }, cycle: { variants: ['', 'flap'], every: 100, under: ['shut'] } },
    { 'behind.0': ['a'], 'behind.flap.0': ['b'], 'sideBehind.0': ['b'], 'sideBehind.flap.0': ['a'], 'leftBehind.0': ['a'], 'leftBehind.flap.0': ['b'] });
  const seen = (more, now = 0) => built(d, more, now).px.filter(([, , tag]) => tag !== '@B').map(([, , tag, ink]) => tag[1] + (ink ?? '-')).join(' '), views = [{}, { view: 'side' }, { view: 'side', face: -1 }];
  for (const [variant, rows] of [['flap', ['Fb', 'Da', 'Eb']], ['still', ['', '', '']], ['bare', ['', '', '']], ['shut', ['Ca', 'Gb', 'Ha']]]) assert.deepEqual(views.map(more => seen({ ...more, variant })), rows, variant);
  assert.deepEqual(views.map(more => [0, 100, 200].map(now => seen(more, now))), [['Ca', 'Fb', 'Ca'], ['Gb', 'Da', 'Gb'], ['Ha', 'Eb', 'Ha']]);
  assert.equal(seen({ variant: 'shut' }, 100), 'Ca', 'the idle animation goes on under a look: what lies behind it is the look\'s');
  // Turned to a side without drawings of its own it shows the front's; a left side that has only its own behind it, that.
  assert.equal(seen({ variant: 'flap', view: 'side' }), 'Da');
  const flat = design({ behind: wing('C'), variants: look('F') }, { 'behind.flap.0': ['b'], 'sideBehind.flap.0': ['a'] });
  assert.deepEqual(built(flat, { view: 'side', variant: 'flap' }).px.filter(q => q[2] === '@F').map(q => q[3]), ['b']);
  // Without a grid for it there is no paint on it, whatever the one of the plain drawing has.
  assert.deepEqual(built(design({ behind: wing('C'), variants: look('F') }, { 'behind.0': ['a'] }), { variant: 'flap' }).px.filter(q => q[2] === '@F').map(q => q.length), [3]);
});
test('what hangs from it has its paint, also cut off at the drawing\'s edge, and the side\'s own', () => {
  const parts = [{ at: [0, 0], art: ['CD', 'EF'] }, { at: [2, 0], art: ['GH'] }], drawings = { 'hanging.0': ['a.', '.b'], 'hanging.1': ['.a'], 'sideHanging.0': ['b'] };
  const d = (side = {}) => design({ hanging: { parts }, side: { ...SIDE, ...side } }, drawings);
  assert.equal(inkOf(d(), {}), 'Ca Fb Ha');
  assert.equal(inkOf(d(), { view: 'side' }), 'Ca Fb Ha', 'the front\'s, where the side has none');
  assert.equal(inkOf(d({ hanging: { parts: [{ at: [1, 0], art: ['E'] }] } }), { view: 'side' }), 'Eb');
  assert.equal(inkOf(d({ hanging: { parts: [] } }), { view: 'side' }), '');
  assert.equal(inkOf(d({ hanging: { parts: [{ at: [1, 0], art: ['E'] }] }, left: SIDE }), { view: 'side', face: -1 }), 'Ca Fb Ha', 'a left side by itself: the front\'s');
  assert.equal(inkOf(d({ left: { ...SIDE, hanging: { parts: [{ at: [1, 0], art: ['E'] }] } } }), { view: 'side', face: -1 }), '', 'none yet on its own');
  // Cut off left, above, right and below, the paint stays on its squares.
  const art = ['CDE', 'FGH', 'BCD'], ink = ['.a.', 'b.a', '.b.'], cut = at => partsOn({ art: ['BBB', 'BBB', 'BBB'], hanging: { parts: [{ at, art }] }, ink: { drawings: { 'hanging.0': ink } } }, null, 3, 3).map(q => [q.art, q.inks]);
  assert.deepEqual([cut([-1, 0]), cut([0, -1]), cut([1, 1])], [[[['DE', 'GH', 'CD'], ['a.', '.a', 'b.']]], [[['FGH', 'BCD'], ['b.a', '.b.']]], [[['CD', 'FG'], ['.a', 'b.']]]]);
});

// ---------- clothes, colors ----------
test('a coat covers the paint on its sleeves and trouser legs; hands and feet keep theirs', () => {
  const d = design({ arms: ARM, art: ['BBBB', 'BBBB', 'BBBB'], legs: { ...LEGS, length: 3, art: ['CD', 'CD', 'EF'] } }, { arm: ['aa', 'aa', 'aa'], leg: ['bb', 'bb', 'bb'] });
  const limbs = body => built(d, { armL: 0.5, armR: 0.5, legs: 'walkA', outfit: { body, head: 'none' } }).layers.flatMap(l => (l.limb ? [[l.limb.kind, l.limb.px.map(([, k, , ink]) => k + (ink ?? '-')).sort().join(' ')]] : []));
  assert.deepEqual(limbs('none'), [['arm', '0a 0a 1a 1a 2a 2a'], ['arm', '0a 0a 1a 1a 2a 2a'], ['leg', '0b 0b 1b 1b 2b 2b'], ['leg', '0b 0b 1b 1b 2b 2b']]);
  assert.deepEqual(limbs('suit'), [['arm', '0- 0- 1a 1a 2a 2a'], ['arm', '0- 0- 1a 1a 2a 2a'], ['leg', '0- 0- 1- 1- 2b 2b'], ['leg', '0- 0- 1- 1- 2b 2b']]);
});
test('a limb with a grid keeps our color where it isn\'t painted, one without has the plain one', () => {
  const d = design({ arms: { ...ARM, artR: ['CC', 'CC', 'CC'] }, legs: LEGS }, { arm: ['a.', '..', '..'] }, { plain: { C: PLAIN } }), look = lookFor(d, MINE), { layers } = built(d, { armL: 0.5, armR: 0.5 });
  const colors = which => layers.filter(l => l.limb?.which === which).flatMap(l => l.limb.px).filter(q => q[2] === '@C').map(([c, r, tag, ink]) => colorOf(tag, c, r, 0, look, ink));
  assert.deepEqual([colors('L'), colors('R')], [[A, d.body.palette.C], Array(6).fill(PLAIN)]);
});

// ---------- the check ----------
const checked = (body, drawings) => cleanInk({ colors: { a: A }, drawings }, body, () => true);
test('the check lets in a grid for each of these drawings, exactly as large and with paint on something drawn', () => {
  const each = { legs: { art: [['EF'], ['FE']], sideArt: [['EE'], ['F.']] } };
  for (const body of [FULL, each]) {
    const all = Object.fromEntries(limbDrawings(body).map(([key, rows]) => [key, rows.map(row => row.replace(/[^.]/g, 'a'))]));
    assert.deepEqual(checked(body, all).drawings, all);
    for (const [key, rows] of Object.entries(all)) {
      assert.deepEqual(checked(body, { [key]: rows }).drawings, { [key]: rows }, key);
      for (const wrong of [[...rows, rows[0]], [], rows.map(row => row + '.'), rows.map(row => row.slice(1)), rows.map(() => 'b'.repeat(rows[0].length)), rows[0], null]) assert.equal(checked(body, { [key]: wrong }), null, `${key}: ${JSON.stringify(wrong)}`);
    }
  }
  assert.equal(checked(each, { 'legSide.1': ['.a'] }), null, 'paint on nothing');
  const hidden = { arms: { art: ['CD'], sideArt: ['..', '..'] } };
  assert.ok(checked(hidden, { armSide: ['..', '..'] }), 'a limb that is hidden: only an empty grid');
  assert.equal(checked(hidden, { armSide: ['a.', '..'] }), null);
});
test('the check turns down a key without a drawing, and one that is written another way', () => {
  const each = { legs: { art: [['EF'], ['FE']] } };
  for (const [body, keys] of [[FULL, ['leg.0', 'legSide.0', 'leg.constructor', 'arm.0', 'tail.nap', 'tail.gone', 'leftTail', 'behind.2', 'behind', 'behind.00', 'behind.flap', 'behind.flap.2', 'behind.flap.01', 'behind.nap.0', 'sideBehind.flap.0', 'behind.0.flap', 'hanging.1', 'leftHanging.0', 'back']], [each, ['leg', 'leg.2', 'leg.01', 'leg.constructor', 'legSide', 'arm', 'tail', 'behind.0']], [{ art: ['BB'] }, ['arm', 'leg', 'tail', 'behind.0']]])
    for (const key of keys) for (const rows of [['aa'], ['a'], []]) assert.equal(checked(body, { [key]: rows }), null, key);
});
test('a skin is checked with the limbs it has itself', () => {
  const limbs = { arms: { style: 'block', row: 1, width: 2, length: 2, color: '#808080', art: ['BB', 'BB'] }, legs: { style: 'block', cols: [0, 4], width: 2, length: 1, color: '#808080', art: ['BB'] } };
  const inkOf = (drawings, body) => cleanDesign({ id: 'made-aaaaaaaaaaaa', name: 'Mine', body: { kind: 'art', art: ['BBBBBB', 'BBBBBB', 'BBBBBB'], main: 'B', palette: { B: '#808080' }, eyes: { style: 'none', at: [] }, ...limbs }, moves: {},
    skins: { [MINE]: { label: 'Mine', ink: { colors: { a: A }, drawings }, ...(body && { body }) } } }).design.skins?.[MINE]?.ink.drawings;
  const arm = ['a.', '..'], leg = ['.a'];
  assert.deepEqual(inkOf({ arm, leg }), { arm, leg });
  assert.equal(inkOf({ arm, armR: arm }), undefined, 'the design has none');
  assert.deepEqual(inkOf({ arm, armR: arm }, { arms: { artR: ['BB', 'BB'] } }), { arm, armR: arm }, 'the skin has one');
  assert.equal(inkOf({ leg }, { legs: { art: null } }), undefined, 'the skin takes it away');
  assert.deepEqual(inkOf({ arm }, { legs: { art: null } }), { arm });
  assert.equal(inkOf({ leg }, { legs: { art: [['BB'], ['BB']] } }), undefined, 'the skin has a list');
  assert.deepEqual(inkOf({ 'leg.1': leg }, { legs: { art: [['BB'], ['BB']] } }), { 'leg.1': leg });
});

// ---------- every companion ----------
const designs = JSON.parse(fs.readFileSync(new URL('../companions/index.json', import.meta.url))).map(id => JSON.parse(fs.readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)))).filter(d => limbDrawings(d.body).length);
const ARMS = ['side', 'down', 'hold', 'reach', 'up', 'head', 'forward', 'crossed', 'back', 'none', 0.6, -0.9], MODES = ['stand', 'walk', 'walkA', 'walkB', 'kick', 'spread', 'none'];
// Its body with a letter of its own on every square of its limbs, and that square as the paint on it: what is drawn
// then says itself which square it came from, however it is mirrored, turned, shortened or cut.
function marked(body) {
  const own = structuredClone(body), marks = new Map(), drawings = {}, name = (key, ch, c, r) => { const letter = String.fromCharCode(0xE000 + marks.size); marks.set('@' + letter, { key, ch, at: `${c},${r}` }); return letter; };
  for (const [key, rows] of limbDrawings(own)) {
    rows.forEach((row, r) => { rows[r] = [...row].map((ch, c) => (ch === '.' ? ch : name(key, ch, c, r))).join(''); });
    drawings[key] = rows.map(row => [...row].map(ch => marks.get('@' + ch) || '.'));
  }
  assert.ok(marks.size < 0x1900);
  return { own, drawings, marks };
}
test('in every companion each square of its limbs has the paint of the very square it shows, in every pose, and nothing else changes', () => {
  const missed = [];
  let squares = 0;
  for (const d of designs) {
    const { own, drawings, marks } = marked(d.body), there = new Set([...marks.values()].map(({ key }) => key)), plain = { ...d, body: own }, painted = { ...d, body: { ...own, ink: { drawings } } }, seen = new Set(), looks = new Set([...Object.keys(d.body.variants || {}), ...Object.keys(d.body.side?.variants || {})]);
    const see = (more, now = 0) => {
      const p = pose(plain, more), got = buildCompanion(painted, p, now), what = `${d.id} ${JSON.stringify(more)}`;
      assert.deepEqual(got.px.map(q => q.slice(0, 3)), buildCompanion(plain, p, now).px, what);
      // (px has every square of the layers, those of a turned limb too.)
      for (const q of got.layers.flatMap(l => l.px || l.limb.px)) {
        const mark = marks.get(q[2]);
        if (q[3] !== mark) assert.fail(`${what}: ${JSON.stringify(q)} isn't ${JSON.stringify(mark)}`);
        if (mark) { seen.add(mark.key); squares++; }
      }
    };
    for (const view of ['front', 'side']) for (const face of [1, -1]) {
      ARMS.forEach((armR, i) => see({ view, face, armR, armL: ARMS[(i + 5) % ARMS.length], sit: i % 3 === 0 }, i * 311));
      for (const legs of MODES) for (const sit of [false, true]) see({ view, face, legs, sit, stride: 1.1, tail: 0.3 }, 1234);
      for (const variant of looks) see({ view, face, variant, armL: 'side', armR: 'side' });
      see({ view, face, armL: 'side', armR: 0.6, legs: 'walkA', nod: 0.5, outfit: { body: 'suit', head: 'tophat' } });
    }
    for (const key of there) if (!seen.has(key)) missed.push(`${d.id} ${key}`);
  }
  assert.ok(squares > 100000, `${squares} squares`);
  assert.deepEqual(missed, [], 'a drawing that no pose shows');
});
