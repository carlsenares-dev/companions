// Two arms that differ, and one arm (engine/arms.js): where the rig draws each and moves it, what holds what a
// companion carries, how skins color them, and what the check of designs lets through.
//   node --test tools/arms.test.mjs
import { makeStage, props } from './lib/pretend-stage.mjs';     // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { art, change, plain } from './lib/hostile-designs.mjs';

const { buildCompanion, shapesOf } = await import('../engine/rig.js');
const { inTurn } = await import('../engine/arms.js');
const { lookFor, evilLook } = await import('../engine/skins.js');
const { mainColors } = await import('../engine/maincolors.js');
const { cleanDesign } = await import('../engine/design-check.js');
const { cleanSource } = await import('../engine/made-source.js');
const { armsOf } = await import('../engine/abilities/anybody.js');

// A body of six by four squares, from column -3 to 2 and row -5 to -2. Every square of its arms has a letter of its
// own, the inner side of an arm first. The left arm: one square wide, two long, from the body's second row. The right one: two
// wide, three long, from its third row.
const BODY = Array(4).fill('BBBBBB'), QUARTER = Math.PI / 2;
const design = (arms, body = {}, more = {}) => ({ id: 'two', name: 'Two', ...more, body: { kind: 'art', art: BODY, palette: { B: '#3E8E5A' }, eyes: { style: 'none', at: [] }, ...body,
  arms: { style: 'block', row: 1, width: 1, length: 2, sleeve: 1, color: '#AA0000', hand: '#00AA00', ...arms } } });
const RIGHT = { row: 2, width: 2, length: 3 }, TWO = { art: ['a', 'b'], artR: ['cd', 'ef', 'gh'], right: RIGHT }, side = { art: BODY, armRow: 1, armCol: 2 };
const draw = (d, pose = {}, shape = pose.view === 'side' ? 'side' : 'normal') => buildCompanion(d, { armL: 'side', armR: 'side', legs: 'stand', outfit: { body: 'none', head: 'none' }, view: 'front', face: 1, ...(d.shapes || shapesOf(d))[shape], ...pose }, 0);
// Where what isn't its body is: { letter: 'column,row' }, or all cells of a color of its plain limbs.
const cells = drawn => {
  const out = {};
  for (const [c, r, tag] of drawn.px) if (tag !== '@B') (out[tag.slice(1)] ??= []).push(`${c},${r}`);
  return Object.fromEntries(Object.entries(out).map(([key, all]) => [key, all.sort().join(' ')]));
};
const LEFT_REST = { a: '-4,-4', b: '-4,-3' }, RIGHT_REST = { c: '3,-3', d: '4,-3', e: '3,-2', f: '4,-2', g: '3,-1', h: '4,-1' };

test('from the front each arm has its own size, row and drawing', () => {
  const drawn = draw(design(TWO));
  assert.deepEqual(cells(drawn), { ...LEFT_REST, ...RIGHT_REST });
  assert.deepEqual(drawn.hand, { L: [-4, -3], R: [4, -1] });
  // Further in, only the right one.
  assert.deepEqual(cells(draw(design({ ...TWO, right: { ...RIGHT, at: 1 } }))), { ...LEFT_REST, c: '2,-3', d: '3,-3', e: '2,-2', f: '3,-2', g: '2,-1', h: '3,-1' });
  // What the right one doesn't say is the left one's: the same drawing, mirrored, further down.
  assert.deepEqual(cells(draw(design({ art: ['ij', 'kl'], width: 2, right: { row: 2 } }))), { i: '-4,-4 3,-3', j: '-5,-4 4,-3', k: '-4,-3 3,-2', l: '-5,-3 4,-2' });
});

test('raised, held out and reaching toward you each arm turns at its own shoulder', () => {
  const posed = pose => cells(draw(design(TWO), { armL: pose, armR: pose }));
  assert.deepEqual(posed('up'), { a: '-4,-4', b: '-4,-5', d: '3,-2', c: '4,-2', f: '3,-3', e: '4,-3', h: '3,-4', g: '4,-4' });
  assert.deepEqual(posed('hold'), { a: '-4,-4', b: '-5,-4', d: '3,-3', c: '3,-2', f: '4,-3', e: '4,-2', h: '5,-3', g: '5,-2' });
  assert.deepEqual(posed('forward'), { a: '-4,-4', c: '3,-3', d: '4,-3', e: '3,-2', f: '4,-2' });
  assert.deepEqual(posed('none'), {});
  // A resting pose of its own.
  const rests = cells(draw(design({ ...TWO, right: { ...RIGHT, rest: 'forward' } })));
  assert.deepEqual(rests, { ...LEFT_REST, c: '3,-3', d: '4,-3', e: '3,-2', f: '4,-2' });
});

// "lift": its left arm, one square wide and two long, held out at rest and never turned.
const RISEN = { a: '-4,-4', b: '-5,-4' }, higher = (at, by) => Object.fromEntries(Object.entries(at).map(([key, cell]) => { const [c, r] = cell.split(',').map(Number); return [key, `${c},${r - by}`]; }));
test('an arm that was drawn going up is lifted by whole rows in every pose, and keeps how it is at rest', () => {
  const drawn = (pose, more) => draw(design({ art: ['a', 'b'], only: 'left', lift: true, rest: 'hold' }), { armL: pose, armR: 'none', ...more });
  for (const [pose, by] of Object.entries({ side: 0, down: 0, crossed: 0, hold: 0, forward: 0, reach: 1, up: 2 })) assert.deepEqual(cells(drawn(pose)), higher(RISEN, by), pose);
  for (const pose of ['none', 'back']) assert.deepEqual(cells(drawn(pose)), {}, pose);
  // One that hangs at rest: three rows for a half turn, fewer in proportion below that, never more, whichever way it turns.
  const hangs = pose => draw(design({ art: ['a', 'b'], only: 'left', lift: true }), { armL: pose, armR: 'none' });
  for (const [pose, by] of [[0, 0], [QUARTER / 4, 0], [QUARTER, 2], [-QUARTER, 2], [Math.PI, 3], [3 * QUARTER, 2], [2 * QUARTER + 0.1, 3], [4 * QUARTER, 0], ['up', 3], ['head', 3]]) assert.deepEqual(cells(hangs(pose)), higher(LEFT_REST, by), String(pose));
  // Its hand, and so what it holds, goes with it.
  assert.deepEqual([drawn('side').hand.L, drawn('up').hand.L], [[-5, -4], [-5, -6]]);
  // It doesn't swing while it walks.
  for (const stride of [1, 2, 4]) assert.deepEqual(cells(drawn('side', { legs: 'walk', stride })), RISEN);
});
test('each arm is lifted or turns by itself: the right one, and the one painted for the side', () => {
  const up = arms => cells(draw(design({ ...TWO, ...arms }), { armL: 'up', armR: 'up' })), turned = up({});
  const mine = (all, keys) => Object.fromEntries([...keys].map(key => [key, all[key]]));
  assert.deepEqual(up({ right: { ...RIGHT, lift: true } }), { ...mine(turned, 'ab'), ...higher(RIGHT_REST, 3) });
  assert.deepEqual(up({ lift: true, right: { ...RIGHT, lift: false } }), { ...higher(LEFT_REST, 3), ...mine(turned, 'cdefgh') });
  assert.deepEqual(up({ lift: true }), { ...higher(LEFT_REST, 3), ...higher(RIGHT_REST, 3) }, 'what the right one doesn\'t say is the left one\'s');
  const aside = more => pose => cells(draw(design({ art: ['a', 'b'], sideArt: ['s', 't'], ...more }, { side }), { view: 'side', armR: pose })), lifts = aside({ side: { lift: true } }), turns = aside({ lift: true, side: { lift: false } });
  assert.deepEqual([lifts('up'), turns('up')], [higher(lifts('side'), 3), aside({})('up')]);
});

test('squashed and stretched each arm keeps its size and stays at its own height', () => {
  const d = { ...design(TWO), shapes: { normal: { bw: 6, bh: 4, leg: 1 }, squash: { bw: 7, bh: 3, leg: 1 }, tall: { bw: 6, bh: 8, leg: 1 } } };
  assert.deepEqual(cells(draw(d, {}, 'squash')), { a: '-4,-3', b: '-4,-2', c: '4,-2', d: '5,-2', e: '4,-1', f: '5,-1', g: '4,0', h: '5,0' });
  const tall = cells(draw(d, {}, 'tall'));
  assert.deepEqual([tall.a, tall.c], ['-4,-7', '3,-5']);
});

test('an arm that begins above the body or below it stays there, from the front and from the side', () => {
  const at = (arms, pose, shape, body = { side }) => cells(draw({ ...design(arms, body), shapes: { normal: { bw: 6, bh: 4, leg: 1 }, side: { bw: 6, bh: 4, leg: 1 }, squash: { bw: 7, bh: 3, leg: 1 } } }, pose, shape));
  const high = { ...TWO, right: { ...RIGHT, row: -1 } }, low = { ...TWO, right: { ...RIGHT, row: 5 } };
  // The body's rows are -5 to -2: one above it, and two below it.
  assert.deepEqual([at(high).c, at(low).c, at(high, {}, 'squash').c], ['3,-6', '3,0', '4,-5']);
  // Two rows above the left one's, or four below, from the side too (that one's is the second row there).
  assert.deepEqual([at(high, { view: 'side', face: -1 }).c, at(low, { view: 'side', face: -1 }).c], ['1,-6', '1,0']);
  assert.equal(at({ ...TWO, sideArt: ['s'], side: { row: -2, width: 1, length: 1 } }, { view: 'side' }).s, '-1,-7');
  assert.equal(at({ art: ['a', 'b'], row: -1, only: 'left' }).a, '-4,-6');
  // A look with fewer rows than the body: an arm that is within the body is held at the look's edge, as ever.
  assert.equal(at({ ...TWO, right: { ...RIGHT, row: 3 } }, { variant: 'flat' }, 'normal', { variants: { flat: { art: ['BBBBBB', 'BBBBBB'] } } }).c, '3,-2');
  // Arms that are alike are held at the body's edge.
  assert.equal(at({ art: ['a', 'b'], row: -1 }).a, '-4,-5 3,-5');
});

test('from the side the near arm shows: the left one facing right, the right one facing left', () => {
  const d = design(TWO, { side }), faces = (face, pose) => cells(draw(d, { view: 'side', face, ...pose }));
  assert.deepEqual(faces(1), { a: '-1,-4', b: '-1,-3' });
  // A row further down, as from the front, with its middle where the left one's is. Mirrored, as all of it.
  assert.deepEqual(faces(-1), { c: '1,-3', d: '0,-3', e: '1,-2', f: '0,-2', g: '1,-1', h: '0,-1' });
  // Whichever it is, armR moves it, and it has the hand called R.
  assert.deepEqual(faces(1, { armL: 'up', armR: 'hold' }), { a: '-1,-4', b: '0,-4' });
  assert.deepEqual(draw(d, { view: 'side', armR: 'hold' }).hand.R, [0, -4]);
  assert.deepEqual(Object.keys(faces(-1, { armL: 'up', armR: 'none' })), []);
  assert.deepEqual(faces(-1, { armR: 'up' }), { d: '1,-2', c: '0,-2', f: '1,-3', e: '0,-3', h: '1,-4', g: '0,-4' });
  // Alike in size, but each with a drawing of its own; without "right" it's the right one's both ways, as before.
  const alike = { art: ['a', 'b'], artR: ['c', 'd'] };
  const seen = (arms, face) => Object.keys(cells(draw(design(arms, { side }), { view: 'side', face }))).join('');
  assert.deepEqual([seen({ ...alike, right: {} }, 1), seen({ ...alike, right: {} }, -1)], ['ab', 'cd']);
  assert.deepEqual([seen(alike, 1), seen(alike, -1)], ['cd', 'cd']);
  // Without a side view of its own too.
  assert.deepEqual([1, -1].map(face => Object.keys(cells(draw(design(TWO), { view: 'side', face }))).join('')), ['ab', 'cdefgh']);
});

test('from the side the right arm can hang in a column of its own', () => {
  const at = (more, face, arms = TWO) => cells(draw(design(arms, { side: { ...side, ...more } }), { view: 'side', face }));
  const usual = { L: at({}, 1), R: at({}, -1) }, across = (from, by) => Object.fromEntries(Object.entries(from).map(([key, cell]) => { const [c, r] = cell.split(',').map(Number); return [key, `${c + by},${r}`]; }));
  assert.deepEqual([at({ armColR: 4 }, 1), at({ armColR: 4 }, -1)], [usual.L, across(usual.R, -2)]);   // (two further to the front: it looks left)
  // Not where the arms are alike, nor on a left side with drawings of its own, nor for an arm painted for the side.
  for (const [arms, more] of [[{ art: ['a', 'b'] }, {}], [TWO, { left: { art: BODY } }], [{ ...TWO, sideArt: ['s', 't'] }, {}], [{ ...TWO, only: 'left' }, {}]]) assert.deepEqual(at({ ...more, armColR: 4 }, -1, arms), at(more, -1, arms), JSON.stringify(arms));
  // Resized it goes along with its own column.
  const wide = (more, face) => cells(draw({ ...design(TWO, { side: { ...side, ...more } }), shapes: { side: { bw: 12, bh: 4, leg: 1 } } }, { view: 'side', face }));
  assert.deepEqual([wide({ armColR: 4 }, 1), wide({ armColR: 2 }, -1)], [wide({}, 1), wide({}, -1)]);
  assert.deepEqual(wide({ armColR: 4 }, -1), across(wide({ armCol: 4 }, -1), 0));
});

test('an arm painted for the side has a size, a row and a column of its own, both ways', () => {
  const painted = { ...TWO, sideArt: ['st', 'uv'], side: { row: 0, width: 2, length: 2 } };
  assert.deepEqual(cells(draw(design(painted, { side }), { view: 'side' })), { s: '-1,-5', t: '0,-5', u: '-1,-4', v: '0,-4' });
  assert.deepEqual(cells(draw(design(painted, { side }), { view: 'side', face: -1 })), { s: '0,-5', t: '-1,-5', u: '0,-4', v: '-1,-4' });
  assert.deepEqual(cells(draw(design(painted, { side }))), { ...LEFT_REST, ...RIGHT_REST });
  // A left side has its own, or the arm that is on that side from the front.
  const left = arm => cells(draw(design(painted, { side: { ...side, left: { art: BODY, ...(arm && { arm }) } } }), { view: 'side', face: -1 }));
  assert.deepEqual(left(['wx', 'yz']), { w: '0,-5', x: '-1,-5', y: '0,-4', z: '-1,-4' });
  assert.deepEqual(Object.keys(left(null)).join(''), 'cdefgh');
});

test('one arm: from the front on its own side, from the side the same one both ways', () => {
  const one = only => design({ width: 2, length: 2, art: ['cd', 'ef'], only }, { side });
  assert.deepEqual(cells(draw(one('left'))), { c: '-4,-4', d: '-5,-4', e: '-4,-3', f: '-5,-3' });
  assert.deepEqual(cells(draw(one('right'))), { c: '3,-4', d: '4,-4', e: '3,-3', f: '4,-3' });
  for (const only of ['left', 'right']) {
    assert.deepEqual(cells(draw(one(only), { view: 'side' })), { c: '-1,-4', d: '0,-4', e: '-1,-3', f: '0,-3' }, only);
    assert.deepEqual(cells(draw(one(only), { view: 'side', face: -1 })), { c: '0,-4', d: '-1,-4', e: '0,-3', f: '-1,-3' }, only);
  }
});

test('one arm does what one hand does, whichever a move asks for', () => {
  const d = { left: design({ art: ['a', 'b'], only: 'left' }), right: design({ art: ['a', 'b'], only: 'right' }) };
  const up = { left: { a: '-4,-4', b: '-4,-5' }, right: { a: '3,-4', b: '3,-5' } }, out = { left: { a: '-4,-4', b: '-5,-4' }, right: { a: '3,-4', b: '4,-4' } };
  for (const only of ['left', 'right']) {
    const [mine, other] = only === 'left' ? ['L', 'R'] : ['R', 'L'];
    for (const which of ['armL', 'armR']) {
      const drawn = draw(d[only], { [which]: 'up' });
      assert.deepEqual(cells(drawn), up[only], `${only}, ${which}`);
      if (which === `arm${other}`) assert.deepEqual(drawn.hand.L, drawn.hand.R, `${only}: a paw held out is its paw`);
      assert.deepEqual(cells(draw(d[only], { [which]: QUARTER })), out[only], `${only}, ${which} turned to an angle`);
    }
    // Told to do two things it does its own, and the hand that isn't there is beside its body.
    const both = draw(d[only], { [`arm${mine}`]: 'hold', [`arm${other}`]: 'up' });
    assert.deepEqual(cells(both), out[only]);
    assert.deepEqual(both.hand[other], only === 'left' ? [3, -4] : [-4, -4]);
    // With both raised everything hangs from the one: a parachute, a rope.
    const raised = draw(d[only], { armL: 'up', armR: 'up' });
    assert.deepEqual([cells(raised), raised.hand.L], [up[only], raised.hand.R]);
    // Hidden it stays hidden.
    assert.deepEqual(cells(draw(d[only], { armL: 'none', armR: 'none' })), {});
    // What it holds is in its hand.
    for (const holdArm of ['L', 'R']) {
      const held = draw(d[only], { hold: 'swordUp', holdArm, [`arm${holdArm}`]: 'hold' });
      assert.equal(held.holder, mine);
      assert.deepEqual(held.hand[holdArm], held.hand[mine], `${only}, ${holdArm}`);
      assert.deepEqual(cells(held), out[only]);
    }
  }
  // Up and down in turn, not up all the time.
  const turns = (arms, left) => { const { armL, armR } = inTurn({ arms }, left); return [armL, armR]; };
  assert.deepEqual([turns({}, true), turns({}, false), turns(undefined, true)], [['up', 'side'], ['side', 'up'], ['up', 'side']]);
  for (const only of ['left', 'right']) assert.deepEqual([true, false].map(left => cells(draw(d[only], inTurn(d[only].body, left)))), [up[only], cells(draw(d[only]))]);
});

test('a sword is in the one hand, turns with it, and what each hand always carries stays its own', () => {
  const items = { sword: { art: ['K', 'K', 'K'], grip: [0, 2] }, shield: { art: ['S'], grip: [0, 0] } };
  const carried = (arms, pose) => { const got = cells(draw(design(arms, { side }, { items }), pose)); return ['K', 'S'].filter(k => got[k]).join(''); };
  // A swing: held out by the arm it has, the sword points away from its body.
  for (const [only, x] of [['left', -1], ['right', 1]]) {
    const got = cells(draw(design({ only }, {}, { items }), { grip: 'sword', armR: QUARTER, holdArm: 'R' }));
    assert.equal(got.K.split(' ').length, 3);
    assert.ok(got.K.split(' ').every(q => Number(q.split(',')[0]) * x > 3), `${only}: ${got.K}`);
  }
  const both = { ...TWO, grip: 'sword', gripL: 'shield' };
  assert.equal(carried(both), 'KS');
  assert.deepEqual([carried(both, { view: 'side' }), carried(both, { view: 'side', face: -1 })], ['S', 'K']);
  assert.deepEqual([carried({ grip: 'sword', gripL: 'shield' }, { view: 'side' }), carried({ grip: 'sword', gripL: 'shield' }, { view: 'side', face: -1 })], ['K', 'K'], 'two alike: as before');
  assert.deepEqual([carried({ grip: 'sword', gripL: 'shield', only: 'left' }), carried({ grip: 'sword', gripL: 'shield', only: 'right' })], ['S', 'K']);
  for (const only of ['left', 'right']) for (const pose of [{}, { view: 'side' }, { view: 'side', face: -1 }]) assert.equal(carried({ grip: 'sword', only }, pose), 'K', `${only} ${JSON.stringify(pose)}`);
  // One painted for the side view is the near hand's too: it shows both ways, and what is in it is that hand's.
  const painted = arms => [1, -1].map(face => carried({ side: { width: 1 }, sideArt: ['s', 't'], ...arms }, { view: 'side', face }));
  assert.deepEqual(painted(both), ['S', 'K']);
  assert.deepEqual(painted({ ...TWO, grip: 'sword' }), ['', 'K'], 'the left hand has nothing');
  assert.deepEqual([painted({ grip: 'sword', gripL: 'shield', only: 'left' }), painted({ grip: 'sword', gripL: 'shield', only: 'right' })], [['S', 'S'], ['K', 'K']]);
  assert.deepEqual([painted({ grip: 'sword', only: 'left' }), painted({ grip: 'sword', gripL: 'shield' })], [['K', 'K'], ['K', 'K']]);
  // A move's own sword is in the near hand, whichever that is.
  for (const face of [1, -1]) assert.equal(carried(TWO, { view: 'side', face, grip: 'sword', armR: 1 }), 'K');
});

test('in a look without arms nothing of them shows, and things are held right beside its body at each arm\'s height', () => {
  const bare = { bare: { art: ['BBBBBB', '.BBBB.', 'BBBBB.', 'BBBBBB'], arms: false } };
  for (const arms of [TWO, { ...TWO, side: { width: 1 }, sideArt: ['s', 't'] }]) {
    const drawn = draw(design(arms, { variants: bare }), { variant: 'bare', armL: 'up', armR: 'up' });
    assert.deepEqual(cells(drawn), {});
    assert.deepEqual(drawn.hand, { L: [-4, -4], R: [3, -3] });   // (beside the wider rows above and below, too: a thing is about three squares high)
  }
  for (const face of [1, -1]) assert.deepEqual(cells(draw(design(TWO, { variants: bare, side }), { view: 'side', face, variant: 'bare' })), {});
  // Both alike: the same.
  assert.deepEqual(draw(design({}, { variants: bare }), { variant: 'bare' }).hand, { L: [-4, -4], R: [3, -4] });
});

test('stick arms: a row, a distance and a color each, or one alone', () => {
  const stick = (more, body = {}) => design({ style: undefined, width: undefined, length: undefined, sleeve: undefined, hand: undefined, ...more }, body);
  const two = stick({ right: { row: 2, at: 1, color: '#0000AA' } });
  assert.deepEqual(cells(draw(two)), { arms: '-4,-4 -5,-4', armsR: '2,-3 3,-3' });
  assert.deepEqual(cells(draw(two, { armL: 'up', armR: 'hold' })), { arms: '-4,-5 -5,-6', armsR: '2,-3 3,-3 4,-3' });
  // From the side the near one whole, and a dark square of the other one behind it.
  const sided = design({ ...two.body.arms }, { side: { art: BODY } });
  assert.deepEqual(cells(draw(sided, { view: 'side' })), { arms: '3,-4 4,-4', '~armsR': '-3,-3' });
  assert.deepEqual(cells(draw(sided, { view: 'side', face: -1 })), { armsR: '-3,-3 -4,-3', '~arms': '3,-4' });
  assert.deepEqual(cells(draw(stick({ only: 'left' }))), { arms: '-4,-4 -5,-4' });
  assert.deepEqual(cells(draw(stick({ only: 'left' }), { armR: 'up' })), { arms: '-4,-5 -5,-6' });
  assert.deepEqual(cells(draw(stick({ only: 'left' }), { armR: 'crossed' })), { '~arms': '-1,-4 -2,-4 0,-4' });
  assert.deepEqual(cells(draw(stick({ only: 'right' }, { side: { art: BODY } }), { view: 'side' })), { arms: '3,-4 4,-4' });
});

test('one arm is an arm to the moves, and none is none', () => {
  assert.deepEqual([{ only: 'left' }, { style: undefined, only: 'right' }, { style: 'none' }].map(arms => armsOf({ design: design(arms) })), ['block', 'stick', 'none']);
});

test('the right arm in one color has its own, and a skin that names the arms colors both', () => {
  const PLAIN = { right: { ...RIGHT, sleeve: 2, color: '#0000AA', hand: '#00CCCC' } }, skins = {
    both: { label: 'Both', colors: { arms: '#111111', hands: '#222222' } }, each: { label: 'Each', colors: { arms: '#111111', armsR: '#333333', handsR: '#444444' } },
    rain: { label: 'Rain', colors: {}, fx: 'matrix' }, thin: { label: 'Thin', opacity: { arms: 0.5, handsR: 0.25 } },
  };
  const colors = (d, skin, look = lookFor(d, skin)) => ['arms', 'hands', 'armsR', 'handsR'].map(key => look.color(`@${key}`, 3, -3, 0));
  const d = design(PLAIN, {}, { skins, evil: { colors: { arms: '#FF0000' } } });
  assert.deepEqual(cells(draw(d)), { arms: '-4,-4', hands: '-4,-3', armsR: '3,-2 3,-3 4,-2 4,-3', handsR: '3,-1 4,-1' });
  assert.deepEqual(colors(d, 'original'), ['#AA0000', '#00AA00', '#0000AA', '#00CCCC']);
  assert.deepEqual(colors(d, 'both'), ['#111111', '#222222', '#111111', '#222222']);
  assert.deepEqual(colors(d, 'each'), ['#111111', '#00AA00', '#333333', '#444444']);
  assert.equal(evilLook(d, lookFor(d, 'original')).color('@armsR', 0, 0, 0), '#FF0000');
  assert.deepEqual(colors(d, 'thin').map(hex => hex.length), [9, 7, 9, 9]);
  // Also a right arm that only the skin has: in the left one's color, and as see-through as the skin says.
  const own = design({}, {}, { skins: { own: { label: 'Own', body: { arms: { right: RIGHT } }, opacity: { armsR: 0.5, hands: 0.25 } } } });
  assert.deepEqual(colors(own, 'own'), ['#AA0000', '#00AA0040', '#AA000080', '#00AA0040']);
  assert.deepEqual(colors(own, 'original').map(hex => hex.length), [7, 7, 7, 7]);
  // The falling code of "matrix" leaves both arms out.
  const rain = lookFor(d, 'rain');
  for (let i = 0; i < 400; i++) assert.equal(rain.color('@armsR', i % 9, -(i % 7), i * 97), '#0000AA');
  // Without a color of its own it's the left one's, and has the skins' with it.
  const same = design({ right: RIGHT }, {}, { skins });
  for (const skin of ['original', 'both', 'blue', 'rainbow']) { const [arm, hand, armR, handR] = colors(same, skin); assert.deepEqual([armR, handR], [arm, hand], skin); }
  // What the shared skins leave alone, or are the only ones to paint.
  const kept = (body, key) => lookFor(design(PLAIN, body), 'blue').color(`@${key}`, 0, 0, 0);
  assert.equal(kept({ keep: ['arms'] }, 'armsR'), '#0000AA');
  assert.notEqual(kept({}, 'armsR'), '#0000AA');
  assert.equal(kept({ paint: ['B'] }, 'armsR'), '#0000AA');
  assert.notEqual(kept({ paint: ['B', 'arms'] }, 'armsR'), '#0000AA');
  assert.deepEqual([kept({ paint: ['armsR'] }, 'arms'), kept({ paint: ['armsR'] }, 'armsR') === '#0000AA'], ['#AA0000', false]);
  // A right arm only a skin has.
  const worn = design({}, {}, { skins: { big: { label: 'Big', body: { arms: { right: RIGHT } } } } }), look = lookFor(worn, 'big');
  assert.deepEqual(Object.keys(cells(draw(look.design))), ['arms', 'hands', 'armsR', 'handsR']);
  assert.deepEqual(colors(worn, 'big', look), ['#AA0000', '#00AA00', '#AA0000', '#00AA00']);
  assert.ok(look.has('@armsR'));
});

test('its main colors count each arm by itself, and one arm once', () => {
  const body = arms => mainColors({ body: { kind: 'art', main: 'A', art: ['AAAA', 'BBBB', 'AAAA'], palette: { A: '#2F7D3A', B: '#F2E6C8' }, eyes: {}, arms: { row: 1, width: 1, length: 3, color: '#5A3418', ...arms } } }).second;
  assert.deepEqual([body({}), body({ only: 'left' }), body({ right: { length: 8, color: '#FFC21E' } }), body({ right: { length: 2 } })], ['arms', 'B', 'armsR', 'arms']);
});

// ---------- the check ----------
const clean = d => { const { design: out, notes } = cleanDesign(d, { made: true }); return { arms: out.body.arms, notes: notes.map(n => `${n.code} ${n.path}`), out }; };
const made = (arms, more = {}, rest = {}) => plain({ more: { arms: { style: 'block', row: 4, width: 2, length: 4, ...arms }, ...more }, ...rest }), COLOR = { color: '#8C5063', hand: '#FFFFFF' };
const stays = (d, what = '') => { const { out, notes } = clean(d); assert.deepEqual([notes, out.body.arms], [[], d.body.arms], what); assert.deepEqual(clean(out).out, out, what); };
const loses = (d, paths, what = '') => {
  const { out, notes } = clean(d);
  assert.deepEqual([out.body, notes.sort()], [paths.reduce((d, path) => change(d, path, undefined), d).body, paths.map(path => `wrong ${path}`).sort()], what);
  assert.deepEqual(clean(out).notes, [], what);
};

test('the check keeps two arms that differ, and one arm', () => {
  stays(made({ ...COLOR, right: {} }));
  stays(made({ ...COLOR, right: { row: 2, at: 1, width: 3, length: 6, sleeve: 2, color: '#123456', hand: '#654321', rest: 'forward' } }));
  stays(made({ art: art(2, 4), artR: art(3, 5), right: { width: 3, length: 5 } }), 'no color needed: both have a drawing');
  stays(made({ art: art(2, 4), right: { width: 3, ...COLOR } }), 'a drawing on the left, one color on the right');
  stays(made({ ...COLOR, artR: art(3, 5), right: { width: 3, length: 5 } }));
  for (const only of ['left', 'right']) { stays(made({ art: art(2, 4), only })); stays(made({ ...COLOR, only })); stays(plain({ more: { arms: { row: 4, color: '#123456', only } } })); }
  const painted = { art: art(2, 4), sideArt: art(5, 6), side: { row: 2, width: 5, length: 6 } }, side = { art: art(10, 10), armCol: 3 };
  stays(made(painted, { side }));
  assert.deepEqual(clean(made(painted, { side: { ...side, left: { art: art(10, 10), arm: art(5, 6) } } })).notes, []);
  loses(made(painted, { side: { ...side, left: { art: art(10, 10), arm: art(2, 4) } } }), ['body.side.left.arm']);
});

test('the check keeps an arm that is lifted and the right one\'s column, and leaves out what isn\'t right for them', () => {
  const view = { art: art(10, 10), armCol: 3 }, lifted = { ...COLOR, lift: true, right: { row: 2, lift: false }, sideArt: art(2, 4), side: { lift: false } };
  stays(made(lifted, { side: { ...view, armColR: 9 } })); stays(made({ ...COLOR, right: {} }, { side: { ...view, armColR: 0 } }));
  for (const value of [null, 1, 'yes', [], {}, 'x'.repeat(1000)]) for (const at of ['', 'right.', 'side.']) loses(change(made(lifted), `body.arms.${at}lift`, value), [`body.arms.${at}lift`], `${at}${String(value).slice(0, 9)}`);
  for (const value of [null, 1.5, -99, 99, 1e9, '2', [], {}, true]) loses(change(made({ ...COLOR, right: {} }, { side: { ...view, armColR: 4 } }), 'body.side.armColR', value), ['body.side.armColR'], String(value));
  // Only a right arm that is described by itself has one, and thin arms have no way of their own.
  loses(made(COLOR, { side: { ...view, armColR: 4 } }), ['body.side.armColR']);
  loses(plain({ more: { arms: { row: 4, color: '#123456', lift: true } } }), ['body.arms.lift']);
  loses(plain({ more: { arms: { row: 4, color: '#123456', right: { row: 5, lift: true } } } }), ['body.arms.right.lift']);
  // A skin that takes the right arm away leaves the column to the design.
  const skins = { alike: { label: 'Alike', body: { arms: { right: null } } }, hangs: { label: 'Hangs', body: { arms: { lift: false } } } }, { out, notes } = clean(made({ ...COLOR, lift: true, right: { row: 2 } }, { side: { ...view, armColR: 4 } }, { skins }));
  assert.deepEqual([notes, out.skins, out.body.side.armColR], [[], skins, 4]);
});

test('a drawing that isn\'t one of its own arm goes, it is never repeated or cut off', () => {
  const right = { width: 3, length: 5 };
  for (const artR of [art(2, 5), art(3, 4), art(4, 5)]) loses(made({ ...COLOR, artR, right }), ['body.arms.artR'], `${artR[0].length} x ${artR.length}`);
  for (const sideArt of [art(2, 5), art(3, 4)]) loses(made({ ...COLOR, sideArt, side: right }, { side: { art: art(10, 10) } }), ['body.arms.sideArt'], `${sideArt[0].length} x ${sideArt.length}`);
  // The rig doesn't draw one either: the left one's drawing isn't stretched over a right arm of another size.
  assert.deepEqual(Object.keys(cells(draw(design({ art: ['a', 'b'], right: { width: 2 } })))), ['a', 'b', 'armsR', 'handsR']);
  assert.deepEqual(Object.keys(cells(draw(design({ art: ['a', 'b'], right: { length: 5 } })))), ['a', 'b', 'armsR', 'handsR']);
  // With neither a drawing nor a color it's like the left one.
  loses(made({ art: art(2, 4), right }), ['body.arms.right']);
  loses(made({ art: art(2, 4), right: { ...right, color: '#123456' } }), ['body.arms.right']);
  // As long as the left arm, its drawing may be as short as that one's.
  stays(made({ art: art(2, 2), artR: art(2, 3), right: { row: 1 } }));
});

test('how much there is to draw counts each arm at its own size', () => {
  // How many squares there's room for behind it, next to a body and a patch of 48 by 48 and these arms.
  const fits = (arms, n) => {
    const rest = [[48, Math.floor(n / 48)], [n % 48, 1]].filter(([w, h]) => w && h).map(([w, h]) => [0, 0, art(w, h)]);
    try { clean(made({ ...COLOR, ...arms }, { art: art(48, 48), behind: [[0, 0, art(48, 48)], ...rest] })); return true; } catch (error) { assert.equal(error.code, 'big'); return false; }
  };
  const room = arms => { let lo = 0, hi = 2304; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(arms, mid)) lo = mid; else hi = mid; } return lo; };
  const both = room({}), less = arms => both - room(arms);
  assert.deepEqual([less({ right: {} }), less({ right: { width: 6, length: 16 } }), less({ only: 'left' })], [0, 6 * 16 - 2 * 4, -2 * 4]);
  // Held out toward you one is as long as it's wide.
  assert.equal(less({ right: { width: 6, length: 1 } }), 6 * 6 - 2 * 4);
  assert.equal(less({ sideArt: art(6, 16), side: { width: 6, length: 16 } }), 6 * 16 - 2 * 2 * 4);
});

test('beside "only" the right arm keeps its drawing, by its own size, and a skin can show it', () => {
  const arms = { ...COLOR, art: art(2, 4), only: 'left', right: { width: 3, length: 5 }, artR: art(3, 5) };
  stays(made(arms)); stays(made({ ...arms, only: 'right' }));
  loses(made({ ...arms, artR: art(2, 5) }), ['body.arms.artR']);
  const { out, notes } = clean(made(arms, {}, { skins: { both: { label: 'Both', body: { arms: { only: null } } } } }));
  assert.deepEqual([notes, lookFor({ ...out, id: 'x' }, 'both').design.body.arms.artR], [[], art(3, 5)]);
});

test('wrong values for them are left out, whatever they are', () => {
  const all = made({ ...COLOR, right: { row: 2, at: 1, width: 3, length: 6, sleeve: 2, ...COLOR, rest: 0.3 } });
  const HOSTILE = [null, 1.5, -99, 99, 1e9, JSON.parse('1e999'), '2', '', [], {}, true, 'constructor', '@K', 'x'.repeat(100000), Array(100000).fill(1)];
  for (const key of ['row', 'at', 'width', 'length', 'sleeve', 'color', 'hand', 'rest']) for (const value of HOSTILE) {
    if (key === 'rest' && value === 1.5) continue;             // (an angle)
    loses(change(all, `body.arms.right.${key}`, value), [`body.arms.right.${key}`], `${key} ${String(value).slice(0, 20)}`);
  }
  for (const value of [null, 5, 'x'.repeat(100000), [], true]) for (const key of ['right', 'side']) loses(made({ ...COLOR, [key]: value }), [`body.arms.${key}`]);
  for (const value of [null, 5, '', 'both', 'L', 'constructor', [], ['left'], {}, true]) loses(made({ ...COLOR, only: value }), ['body.arms.only']);
  for (const fields of [{ right: {} }, { style: 'none' }, { art: art(2, 4) }, { grip: 'sword' }, { constructor: 5 }, { ['x'.repeat(50)]: 1 }]) {
    const { arms, notes } = clean(made({ ...COLOR, right: { row: 3, ...fields } }));
    assert.deepEqual([arms.right, notes], [{ row: 3 }, ['unknown body.arms.right.*']]);
  }
  // A list or a text where a color of the right arm belongs has no color, and a drawing that isn't one is none.
  for (const artR of ['KK', [null], [['KK']], 5, {}]) assert.deepEqual(clean(made({ ...COLOR, artR, right: {} })).notes, ['wrong body.arms.artR']);
});

test('a skin can give it another right arm, one arm, or take what differs away', () => {
  const skins = {
    big: { label: 'Big', body: { arms: { right: { width: 3, length: 6 } } } }, one: { label: 'One', body: { arms: { only: 'left' } } }, alike: { label: 'Alike', body: { arms: { right: null } } },
    each: { label: 'Each', colors: { arms: '#111111', armsR: '#222222', handsR: '#333333' } },
  };
  const { out, notes } = clean(made({ ...COLOR, right: { row: 2, color: '#123456' } }, {}, { skins }));
  assert.deepEqual([notes, out.skins], [[], skins]);
  const drawn = key => Object.keys(cells(draw(lookFor({ ...out, id: 'x' }, key).design))).filter(tag => /^(arms|hands)/.test(tag));
  assert.deepEqual([drawn('big'), drawn('one'), drawn('alike')], [['arms', 'hands', 'armsR', 'handsR'], ['arms', 'hands'], ['arms', 'hands']]);
  // One whose arm has no color anywhere is no skin.
  assert.deepEqual(Object.keys(clean(made({ art: art(2, 4) }, {}, { skins: { bad: { label: 'Bad', body: { arms: { right: { width: 3, ...COLOR } } } }, good: { label: 'Good' } } })).out.skins.bad?.body?.arms?.right || {}), []);
});

test('a source keeps what differs in its added arms', () => {
  const arms = { how: 'added', style: 'block', row: 4, width: 2, length: 4, ...COLOR, right: { row: 2, width: 3 } }, front = { art: art(10, 10), arms };
  const got = extra => cleanSource({ plan: 'free', by: 1, kind: 'legs', colors: { K: '#3E8E5A' }, front: { ...front, arms: { ...arms, ...extra } } }).front.arms;
  assert.deepEqual(got({}), arms);
  assert.deepEqual(got({ only: 'right' }), { ...arms, only: 'right' });
  assert.deepEqual(got({ right: { row: 2, width: 99 } }).right, { row: 2 });
});

// ---------- moves ----------
test('upside down each hand is where its arm shows, and what it holds is in it', async () => {
  const { drawCompanion, handPoint } = await import('../engine/companion.js');
  for (const [what, arms, hands] of [['two', { right: { row: 2, width: 3, length: 6 } }, 'LR'], ['the left one', { only: 'left' }, 'LL'], ['the right one', { only: 'right' }, 'RR']]) for (const rotAround of ['feet', 'center', 'top']) {
    const stage = makeStage({ seed: 3 });
    try {
      const me = stage.add({ ...cleanDesign(made({ ...COLOR, ...arms })).design, id: 'turned' }, 'floor', 150);
      Object.assign(me.pose, { armL: 'up', armR: 'up', hold: 'file' });
      const drawn = rot => { Object.assign(me, { rot, rotAround }); drawCompanion(me, stage.now()); return { L: handPoint(me, 'L'), R: handPoint(me, 'R'), box: me.bbox, rig: me.rig }; };
      const up = drawn(0), down = drawn(Math.PI), { rig } = up, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${what} around its ${rotAround}: ${a} and ${b}`);
      const y = up.L.y - (rig.hand.L[1] + 0.5) * me.s, joint = y + (rotAround === 'feet' ? 0 : rotAround === 'top' ? rig.top : (rig.top + rig.bottom + 1) / 2) * me.s;
      for (const hand of 'LR') { near(down[hand].x, 2 * Math.round(me.x) - up[hand].x); near(down[hand].y, 2 * joint - up[hand].y); }
      // Each hand is a square of an arm it has (the one arm's own, also for the hand it stands in for), and inside what takes clicks.
      for (const [i, hand] of [...'LR'].entries()) {
        const [c, r] = rig.hand[hand], at = down[hand], { box } = down;
        assert.equal(Math.sign(c + 0.5), hands[i] === 'L' ? -1 : 1, `${what}: hand ${hand}`);
        assert.ok(rig.px.some(([col, row, tag]) => col === c && row === r && /^@hands/.test(tag)), `${what}: hand ${hand} is one`);
        assert.ok(at.x > box.l && at.x < box.r && at.y > box.t && at.y < box.b, `${what} around its ${rotAround}: hand ${hand} in its box`);
      }
    } finally { stage.done(); }
  }
});

test('with one arm it turns to a pest on its other side, and holds the sword toward it', async () => {
  const { pestFight } = await import('../engine/acts.js'), sides = new Set();
  for (const only of ['left', 'right']) for (const x of [40, 280]) {        // (near each end of the floor: the pest comes from the other way)
    const stage = makeStage({ seed: 1 });
    try {
      const me = stage.add({ ...cleanDesign(made({ ...COLOR, only }, {}, { moves: { attack: 'sword' } })).design, id: 'one' }, 'floor', x), job = stage.run(me, g => pestFight(g, me.anchor, 'bug'));
      let swings = 0;
      await stage.play(20000, () => {
        const mite = [...props].find(prop => prop.alive);
        if (mite && me.pose.hold === 'swordForward' && me.rig) {
          const way = Math.sign(mite.x - me.x);
          assert.equal(Math.sign(me.rig.hand[me.rig.holder][0] + 0.5), way, `${only} at ${x}`);
          sides.add(`${only} ${way}`); swings++;
        }
        return !me.busy;
      });
      await job;
      assert.deepEqual(stage.errors, []);
      assert.ok(swings > 0 && !me.pose.hold && me.target.view === 'front', `${only} at ${x}: it swung and faces you again`);
    } finally { stage.done(); }
  }
  assert.equal(sides.size, 4, 'a pest on both sides of each');
});

test('digging itself in it keeps each hand on the ground, however long that arm is', async () => {
  const { default: dig } = await import('../engine/abilities/dig.js');
  const angles = async arms => {
    const stage = makeStage({ seed: 2 }), seen = [];
    try {
      const me = stage.add({ ...cleanDesign(made({ ...COLOR, ...arms })).design, id: 'digs' }, 'floor', 150);
      stage.run(me, g => dig.sleep.fallAsleep(g));
      await stage.play(4000, () => { if (me.sink > 0.2) seen.push([me.pose.armL, me.pose.armR]); return !me.busy; });
      assert.deepEqual(stage.errors, []);
      assert.ok(seen.length > 5);
    } finally { stage.done(); }
    return seen;
  };
  assert.ok((await angles({})).every(([L, R]) => L === R));
  assert.ok((await angles({ right: { row: 7, length: 8 } })).some(([L, R]) => Math.abs(L - R) > 0.1));
});
