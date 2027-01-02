import assert from 'node:assert/strict';
import { test } from 'node:test';
import { env, makeStage } from './lib/pretend-stage.mjs';
import { attackWith } from '../engine/acts.js';
import { drawCompanion } from '../engine/companion.js';
import { makePest } from '../engine/pestkinds.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';

const palette = {
  B: '#808080', a: '#ba1524', b: '#e37440', c: '#335aad', d: '#52b1bc',
  e: '#a742a0', f: '#dc8cbe', m: '#f6d446', n: '#1e7737',
};
const picture = Array(4).fill('BBBB');
const bar = { style: 'block', row: 1, width: 1, length: 2, sleeve: 1, color: '#b02020', hand: '#ec8080' };
function design(arms, body = {}, extra = {}) {
  return {
    id: 'my-armexamples1', name: 'Arms', ...extra,
    body: { kind: 'art', art: picture, palette, eyes: { style: 'none', at: [] },
      legs: { style: 'none', length: 0 }, arms, ...body },
  };
}

function draw(d, pose = {}) {
  return buildCompanion(d, { bw: 4, bh: 4, leg: 0, legs: 'stand', armL: 'side', armR: 'side',
    view: 'front', face: 1, outfit: { head: 'none', body: 'none' }, ...pose }, 0);
}

const armsAndItems = rig => rig.px.filter(([, , tag]) => tag !== '@B');
const byPosition = ([x, y, tag], [u, v, other]) => y - v || x - u || tag.localeCompare(other);
const squares = (rig, expected) => assert.deepEqual(armsAndItems(rig).sort(byPosition), expected.sort(byPosition));

test('Legacy sleeves and artR in front and in both profiles', () => {
  const d = design({ ...bar, art: ['a', 'b'], artR: ['c', 'd'] }, { side: { art: picture, armCol: 1 } });
  // Body x = -2..1, top y = -4. The shoulder starts on its second row.
  squares(draw(d), [[-3, -3, '@a'], [-3, -2, '@b'], [2, -3, '@c'], [2, -2, '@d']]);
  squares(draw(d, { view: 'side' }), [[-1, -3, '@c'], [-1, -2, '@d']]);
  squares(draw(d, { view: 'side', face: -1 }), [[0, -3, '@c'], [0, -2, '@d']]);

});

test('Unequal front arms keep their size, inset, height, paint and colors', () => {
  const d = design({ ...bar, width: 2, art: ['ab', '.a'],
    right: { row: 2, at: -1, width: 1, length: 3, sleeve: 2, color: '#126629', hand: '#a0f4b4' } });
  // Left is mirrored: a goes next to the body, b to the outside.
  const left = [[-4, -3, '@b'], [-3, -3, '@a'], [-4, -2, '@a']];
  const right = [[3, -2, '@armsR'], [3, -1, '@armsR'], [3, 0, '@handsR']];
  squares(draw(d), [...left, ...right]);
  squares(draw(d, { armL: 'none' }), right);
  squares(draw(d, { armR: 'none' }), left);
  squares(draw(d, { bw: 6 }), [[-5, -3, '@b'], [-4, -3, '@a'], [-5, -2, '@a'],
    [4, -2, '@armsR'], [4, -1, '@armsR'], [4, 0, '@handsR']]);
  const look = lookFor(d, 'original');
  assert.equal(look.color('@b', -4, -3, 0).toLowerCase(), palette.b);
  assert.equal(look.color('@armsR', 3, -2, 0).toLowerCase(), '#126629');
  assert.equal(look.color('@handsR', 3, 0, 0).toLowerCase(), '#a0f4b4');
  const turned = draw(d, { armL: 0.3, armR: -0.7 });
  const letters = turned.layers.flatMap(layer => layer.limb?.px?.map(([, , tag]) => tag) ?? []);
  assert.deepEqual(letters.sort(), ['@a', '@a', '@armsR', '@armsR', '@b', '@handsR'].sort());
});

test('Thin arms keep separate shoulders and can appear singly', () => {
  const arms = { row: 1, at: -1, color: '#b02020', right: { row: 2, at: 0, color: '#126629' } };
  squares(draw(design(arms)), [[-5, -3, '@arms'], [-4, -3, '@arms'], [2, -2, '@armsR'], [3, -2, '@armsR']]);
  squares(draw(design({ ...arms, only: 'right' })), [[3, -3, '@arms'], [4, -3, '@arms']]);
});

test('A painted block arm can rest pointing outward at its own joint', () => {
  const d = design({ ...bar, length: 3, rest: 'hold', art: ['a', '.', 'b'],
    right: { length: 2, rest: 'up' }, artR: ['c', 'd'] });
  // Each top square is the center of rotation. The empty middle square
  // becomes the horizontal gap, and the other arm goes straight up.
  squares(draw(d), [[-3, -3, '@a'], [-5, -3, '@b'], [2, -3, '@c'], [2, -4, '@d']]);
});

test('Profile picks the near arm, shares its center, and respects a painted side', () => {
  const arms = { ...bar, width: 3, art: ['abc', '...'], right: { row: 2, width: 1 }, artR: ['d', 'e'] };
  const side = { art: picture, armCol: 1, armRow: 0 };
  const rig = (face, arm, left, pose) => draw(design(arm, { side: { ...side, ...(left && { left }) } }),
    { view: 'side', face, armL: 'none', ...pose });
  squares(rig(1, arms), [[-1, -4, '@a'], [0, -4, '@b'], [1, -4, '@c']]);
  // The narrow arm stays centered on x=0 before the flip, and is one row lower.
  squares(rig(-1, arms), [[-1, -3, '@d'], [-1, -2, '@e']]);
  squares(rig(-1, arms, { art: picture }), [[-1, -3, '@d'], [-1, -2, '@e']]);
  for (const face of [1, -1]) squares(rig(face, arms, null, { armR: 'none' }), []);

  const painted = { ...arms, side: { row: 2, width: 2, length: 1 }, sideArt: ['ef'] };
  squares(rig(1, painted), [[-1, -2, '@e'], [0, -2, '@f']]);
  squares(rig(-1, painted), [[-1, -2, '@f'], [0, -2, '@e']]);
  squares(rig(-1, painted, { art: picture, arm: ['mn'] }), [[-1, -2, '@n'], [0, -2, '@m']]);
});

test('A profile shoulder keeps its offset above or below the body', () => {
  const profile = (row, rightRow, armRow) => draw(design({ ...bar, row, right: { row: rightRow } },
    { side: { art: picture, armCol: 1, armRow } }), { view: 'side', face: -1 });
  // The profile joint is first on the top row, then the bottom row. Shifting it
  // one row outward lands at -5 and 0, with the hand one row below each.
  const actual = [profile(1, 0, 0), profile(0, 1, 3)].map(rig => armsAndItems(rig).sort(byPosition));
  assert.deepEqual(actual, [
    [[0, -5, '@armsR'], [0, -4, '@handsR']], [[0, 0, '@armsR'], [0, 1, '@handsR']],
  ]);
});

test('One arm moves and carries for either hand, with an outline fallback', () => {
  const items = { token: { art: ['m'], grip: [0, 0] } };
  for (const [only, sole, missing, at, edge] of [
    ['left', 'L', 'R', -3, 2], ['right', 'R', 'L', 2, -3],
  ]) {
    const d = design({ ...bar, only, art: ['a', 'b'], right: { width: 2 }, artR: ['cd', 'ef'] }, {}, { items });
    const still = draw(d);
    squares(still, [[at, -3, '@a'], [at, -2, '@b']]);
    assert.equal(still.holder, sole);
    assert.deepEqual(still.hand[missing], [edge, -3]);
    assert.deepEqual(draw(d, { ['arm' + missing]: 'none' }).hand, still.hand);
    const moved = draw(d, { ['arm' + sole]: 'up' });
    assert.notDeepEqual(moved.hand[sole], still.hand[sole]);
    for (const rest of ['side', 'down']) {
      const standsIn = draw(d, { ['arm' + sole]: rest, ['arm' + missing]: 'up' });
      assert.deepEqual(standsIn.hand[sole], moved.hand[sole]);
      assert.deepEqual(standsIn.hand[missing], moved.hand[sole]);
    }
    const bothUp = draw(d, { armL: 'up', armR: 'up' });
    assert.deepEqual(bothUp.hand[missing], moved.hand[sole]);
    const grip = draw(d, { grip: 'token', holdArm: missing });
    assert.equal(grip.holder, sole);
    assert.deepEqual(grip.px.filter(([, , tag]) => tag === '@m'), [[...grip.hand[sole], '@m']]);
    const stage = makeStage({});
    try {
      const me = stage.add(d, 'floor', 150);
      const bounds = (hold, holdArm) => {
        Object.assign(me.pose, { hold, holdArm });
        env.ctx.reset();
        drawCompanion(me, stage.now());
        return env.ctx.bounds.slice();
      };
      const bare = bounds(null, sole);
      const inOwnHand = bounds('swordForward', sole);
      assert.notDeepEqual(inOwnHand, bare, only);
      assert.deepEqual(bounds('swordForward', missing), inOwnHand, only);
    } finally { stage.done(); }
    const turned = design(d.body.arms, { side: { art: picture, armCol: 1 } });
    squares(draw(turned, { view: 'side' }), [[-1, -3, '@a'], [-1, -2, '@b']]);
    squares(draw(turned, { view: 'side', face: -1 }), [[0, -3, '@a'], [0, -2, '@b']]);
  }
});

test('An armless look gives each hand its own row beside the painted outline', () => {
  const d = design({ ...bar, row: 0, right: { row: 2 } }, {
    variants: { tucked: { arms: false, art: ['.BBB', 'BBBB', 'BBB.', 'BBBB'] } },
  });
  const rig = draw(d, { variant: 'tucked', armL: 'up', armR: 'hold' });
  squares(rig, []);
  // Both outlines are inset one cell at the respective shoulder rows, but not right above and below: what it holds is beside those, too.
  assert.deepEqual({ ...rig.hand }, { L: [-3, -4], R: [2, -2] });
});

test('The near grip follows arm identity, and a move can replace it', () => {
  const items = Object.fromEntries([['leftFlag', 'm'], ['rightFlag', 'n'], ['moveFlag', 'f']]
    .map(([key, letter]) => [key, { art: [letter], grip: [0, 0] }]));
  const arms = { ...bar, right: {}, gripL: 'leftFlag', grip: 'rightFlag', upright: true };
  const d = more => design({ ...arms, ...more }, { side: { art: picture, armCol: 1 } }, { items });
  const flag = (rig, hand, letter) => {
    const flags = armsAndItems(rig).filter(([, , tag]) => /^@[mnf]$/.test(tag));
    assert.deepEqual(flags, [[...rig.hand[hand], '@' + letter]]);
  };
  for (const [face, near] of [[1, 'm'], [-1, 'n']]) {
    flag(draw(d(), { view: 'side', face }), 'R', near);
    flag(draw(d(), { view: 'side', face, grip: 'moveFlag' }), 'R', 'f');
  }
  const both = draw(d());
  assert.deepEqual(armsAndItems(both).filter(([, , tag]) => /^@[mn]$/.test(tag)).sort(byPosition),
    [[...both.hand.L, '@m'], [...both.hand.R, '@n']]);
  flag(draw(d({ only: 'left' })), 'L', 'm');
  flag(draw(d({ only: 'left', gripL: undefined })), 'L', 'n');
  flag(draw(d({ only: 'right' })), 'R', 'n');
});

test('Skin sleeve and hand colors apply to both arms, with right overrides and no Matrix rain', () => {
  const d = design({ ...bar, right: { color: '#166126', hand: '#48ab59' } }, {}, {
    skins: {
      coat: { label: 'Coat', colors: { arms: '#903080', hands: '#efc080' } },
      cuffs: { label: 'Cuffs', colors: { arms: '#903080', hands: '#efc080', armsR: '#3577b0', handsR: '#86c6ed' } },
      code: { label: 'Code', fx: 'matrix', colors: { arms: '#903080', hands: '#efc080', armsR: '#3577b0', handsR: '#86c6ed' } },
    },
  });
  const tags = ['@arms', '@hands', '@armsR', '@handsR'];
  const both = ['#903080', '#efc080', '#903080', '#efc080'];
  const distinct = ['#903080', '#efc080', '#3577b0', '#86c6ed'];
  for (const [skin, expected] of [['coat', both], ['cuffs', distinct]]) {
    const color = lookFor(d, skin).color;
    for (let time = 0; time < 800; time += 53) for (let row = -5; row < 2; row++) {
      assert.deepEqual(tags.map((tag, i) => color(tag, i - 2, row, time).toLowerCase()), expected, skin);
    }
  }
  const matrix = lookFor(d, 'code').color;
  for (let time = 0; time < 800; time += 53) for (let row = -5; row < 2; row++) {
    for (const [i, tag] of [[0, '@arms'], [2, '@armsR']]) {
      assert.equal(matrix(tag, i - 2, row, time).toLowerCase(), distinct[i], tag);
    }
  }
  assert.ok(Array.from({ length: 60 }, (_, i) => matrix('@B', i % 4 - 2, -3, i * 53).toLowerCase())
    .some(hex => hex !== palette.B));
});

test('A right-only keep overrides shared coloring, and opacity can address both or just the right', () => {
  const arms = { ...bar, right: {} };
  const keep = lookFor(design(arms, { keep: ['armsR'] }), 'red').color;
  assert.notEqual(keep('@arms', -3, -3, 0).toLowerCase(), bar.color);
  assert.equal(keep('@armsR', 2, -3, 0).toLowerCase(), bar.color);

  const paint = lookFor(design(arms, { paint: ['arms'] }), 'red').color;
  assert.notEqual(paint('@arms', -3, -3, 0).toLowerCase(), bar.color);
  assert.equal(paint('@arms', -3, -3, 0), paint('@armsR', 2, -3, 0));
  assert.equal(paint('@B', 0, -3, 0).toLowerCase(), palette.B);

  const seeThrough = lookFor(design(arms, { opacity: { arms: 0.5, armsR: 0.25 } }), 'original').color;
  const alpha = tag => {
    const color = seeThrough(tag, 0, -3, 0);
    if (/^#[0-9a-f]{8}$/i.test(color)) return parseInt(color.slice(-2), 16) / 255;
    return Number(/^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)$/.exec(color)?.[1]);
  };
  assert.ok(Math.abs(alpha('@arms') - 0.5) <= 1 / 255);
  assert.ok(Math.abs(alpha('@armsR') - 0.25) <= 1 / 255);
});

test('Matrix leaves both sleeves out of the rain and runs on both hands, as on any hands', () => {
  const hands = '#9e4325';
  const d = design({ ...bar, right: {} }, {}, { skins: {
    code: { label: 'Code', fx: 'matrix', colors: { hands } },
  } });
  const matrix = lookFor(d, 'code').color;
  const gloves = draw(d).px.filter(([, , tag]) => tag === '@hands' || tag === '@handsR');
  assert.deepEqual(gloves.sort(byPosition), [[-3, -2, '@hands'], [2, -2, '@handsR']]);
  const seen = new Set();
  for (let time = 0; time < 8000; time += 53) for (const [x, row] of gloves) {
    for (const sleeve of ['@arms', '@armsR']) assert.equal(matrix(sleeve, x, row - 1, time).toLowerCase(), bar.color, JSON.stringify({ sleeve, x, row, time }));
    const left = matrix('@hands', x, row, time).toLowerCase();
    assert.equal(matrix('@handsR', x, row, time).toLowerCase(), left, JSON.stringify({ x, row, time }));
    seen.add(left);
  }
  assert.ok(seen.has(hands) && seen.size > 1);
});

test('A sword attack with one arm turns toward the pest and then faces front, also when only its skin has just one', async () => {
  const cases = [['left', 1], ['right', -1]].flatMap(([only, direction]) => [
    [direction, { only }, null], [direction, {}, { only }], [direction, { only: only === 'left' ? 'right' : 'left' }, { only }],
  ]);
  for (const [direction, arms, worn] of cases) {
    const stage = makeStage({});
    try {
      const d = design({ ...bar, art: ['a', 'b'], ...arms }, { side: { art: picture, armCol: 1 } }, worn && { skins: { worn: { label: 'Worn', body: { arms: worn } } } });
      const me = stage.add(d, 'floor', 150, { skin: worn ? 'worn' : 'original' });
      const ledge = stage.ledge('floor'), x = me.x + direction * 24 * stage.s;
      const pest = makePest('bug', { ledge, x, y: me.y, dx: x - ledge.geom().x1, face: -direction, seed: 1 });
      const attack = stage.run(me, g => attackWith('sword')(g, pest));
      let struck = false;
      assert.equal(await stage.play(4500, () => {
        if (me.pose.hold === 'swordForward') {
          struck = true;
          assert.equal(me.view, 'side');
          assert.equal(me.face, direction);
          assert.ok(me.rig.px.some(([, , tag]) => tag === '@a'));
        }
        return !me.busy && me.view === 'front';
      }), true);
      await attack;
      assert.deepEqual(stage.errors, []);
      assert.ok(struck);
      assert.equal(pest.alive, false);
      assert.equal(me.view, 'front');
    } finally { stage.done(); }
  }
});
