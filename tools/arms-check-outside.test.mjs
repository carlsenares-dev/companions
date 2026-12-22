import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wearAll, LARGEST } from './lib/wear-design.mjs';
import { cleanDesign, LIMITS } from '../engine/design-check.js';
import { cleanSource } from '../engine/made-source.js';

const art = Array(4).fill('BBBB');
const palette = { B: '#808080', a: '#225536', b: '#9e4325' };
const arm = { style: 'block', row: 1, width: 1, length: 2, sleeve: 1, color: '#225536', hand: '#9e4325' };
const none = { how: 'none' };

function design(arms = arm, body = {}, skins) {
  return {
    id: 'my-armexamples1', name: 'Arms',
    body: { kind: 'art', art, palette, eyes: { style: 'none', at: [] },
      legs: { style: 'none', length: 0 }, arms, ...body },
    ...(skins && { skins }),
  };
}

function source(arms) {
  return { plan: 'free', by: 1, kind: 'noLegs', colors: palette, side: { from: 'front' }, picks: {},
    front: { art, eyes: none, legs: none, hanging: none, arms: { how: 'added', ...arms } } };
}

function check(raw) {
  const snapshot = structuredClone(raw);
  const got = cleanDesign(raw, { made: true });
  assert.deepEqual(raw, snapshot);
  assert.deepEqual(cleanDesign(got.design, { made: true }), { design: got.design, notes: [] });
  assert.equal(JSON.stringify(got.design).includes('"__proto__"'), false);
  const drawn = wearAll(got.design);
  assert.ok(drawn.side <= LARGEST, JSON.stringify(drawn));
  assert.ok(drawn.squares > 0 && drawn.squares <= LIMITS.squares, JSON.stringify(drawn));
  return got;
}

const malformed = [
  ['list', ['right']], ['number', 9], ['text', 'constructor'], ['NaN', NaN],
  ['huge', 1e100], ['negative', -1e100], ['prototype field', JSON.parse('{"__proto__":{"width":6}}')],
];
const awfulDrawings = [
  ['wrong width', ['aa', 'aa']], ['empty', []], ['10,000 rows', Array(10_000).fill('a')],
  ['unknown color', ['z', 'z']], ['a text', 'a'], ['a number', 1],
];
const expectNote = (notes, path, code = 'wrong') => assert.ok(
  notes.some(note => note.code === code && note.path === path), JSON.stringify(notes),
);

test('Malformed right, only and side in designs and skin bodies', async t => {
  for (const field of ['right', 'only', 'side']) for (const [label, value] of malformed) {
    await t.test(field + ' as ' + label, () => {
      for (const location of ['design', 'skin']) {
        const input = location === 'design' ? design({ ...arm, [field]: value })
          : design(arm, {}, { own: { label: 'Own', body: { arms: { [field]: value } } } });
        const got = check(input);
        const prefix = location === 'design' ? 'body.arms.' : 'skins.*.body.arms.';
        if (label === 'prototype field' && field !== 'only') {
          expectNote(got.notes, prefix + field + '.*', 'unknown');
        } else {
          expectNote(got.notes, prefix + field);
        }
      }
    });
  }
});

test('Bad fields in one arm preserve its valid neighbors', async t => {
  for (const [key, value] of Object.entries({
    width: NaN, length: 1e100, row: -1e100, at: '2', sleeve: -1, rest: 'sideways',
  })) for (const field of ['right', 'side']) await t.test(field + '.' + key, () => {
    const got = check(design({ ...arm, [field]: { color: '#a12551', [key]: value } }));
    expectNote(got.notes, 'body.arms.' + field + '.' + key);
    assert.deepEqual(got.design.body.arms[field], { color: '#a12551' });
  });
});

test('Arm drawings with the wrong dimensions or colors are refused in each view', async t => {
  const side = { art, armCol: 1 };
  for (const [label, value] of awfulDrawings) for (const field of ['artR', 'sideArt', 'left.arm']) {
    await t.test(field + ' ' + label, () => {
      const wrongLeft = field === 'left.arm';
      const fields = { right: {}, ...(wrongLeft ? {} : { [field]: value }) };
      const sideWithLeft = wrongLeft ? { ...side, left: { art, arm: value } } : side;
      const got = check(design({ ...arm, ...fields }, { side: sideWithLeft }));
      const path = wrongLeft ? 'body.side.left.arm' : 'body.arms.' + field;
      expectNote(got.notes, path);
      assert.equal(wrongLeft ? got.design.body.side.left.arm : got.design.body.arms[field], undefined);

      const body = wrongLeft ? { side: { left: { art, arm: value } } } : { arms: fields };
      const worn = check(design(arm, { side }, { own: { label: 'Own', body } }));
      expectNote(worn.notes, 'skins.*.' + path);
    });
  }
});

test('A wider right arm cannot borrow narrower paint without a fallback color', () => {
  const got = check(design({ style: 'block', row: 1, width: 1, length: 2, art: ['a', 'b'], right: { width: 2 } }));
  expectNote(got.notes, 'body.arms.right');
  assert.equal(got.design.body.arms.right, undefined);
});

test('A new length requires enough rows, while a legacy short texture repeats', () => {
  const got = check(design({ ...arm, right: { length: 3 }, art: ['a'], artR: ['b', 'b'] }));
  expectNote(got.notes, 'body.arms.artR');
  assert.deepEqual(got.design.body.arms.art, ['a']);
  assert.equal(got.design.body.arms.artR, undefined);
  assert.equal(got.design.body.arms.right.length, 3);
});

test('Look arm switches and many combinations of arm-changing looks and skins', () => {
  const looks = values => Object.fromEntries(values.map((value, i) => ['look' + i, { art, arms: value }]));
  const variants = looks([false, ...malformed.map(([, value]) => value)]);
  const skins = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['coat' + i, {
    label: 'Coat ' + i,
    colors: { arms: '#75a9a0', hands: '#b07051', armsR: '#3e95be', handsR: '#e08758' },
    body: { variants: looks([false, 0, []]), arms: [
      { right: { row: -2, width: 3 }, artR: ['aba', 'bbb'] },
      { only: 'right', right: null },
      { side: { row: 3, width: 2 }, sideArt: ['ab', 'ba'], right: null },
      { side: null, only: null, artR: ['z'] },
    ][i % 4] },
  }]));
  const got = check(design({ ...arm, right: {}, side: {}, only: 'left' }, {
    variants, side: { art, variants, left: { art, variants } },
  }, skins));
  assert.ok(Object.keys(got.design.skins || {}).length >= 4);
  for (const view of [got.design.body, got.design.body.side, got.design.body.side.left]) {
    assert.equal(view.variants.look0.arms, false);
    for (const look of Object.values(view.variants).slice(1)) assert.equal(look.arms, undefined);
  }
  for (const path of ['body.variants.*.arms', 'body.side.variants.*.arms', 'body.side.left.variants.*.arms']) {
    expectNote(got.notes, path);
  }
});

test('Added source arms survive cleaning, with hostile fields removed before they can be drawn', async t => {
  const valid = { ...arm, right: { row: 2 }, only: 'left', side: { width: 2 }, sideArt: ['ab', 'ba'] };
  const clean = cleanSource(source(valid));
  assert.deepEqual(clean?.front.arms, { how: 'added', ...valid });

  const cases = [
    ...['right', 'only', 'side'].flatMap(field => malformed.map(([label, value]) => [field, label, value])),
    ...['artR', 'sideArt'].flatMap(field => awfulDrawings.map(([label, value]) =>
      [field, label, field === 'sideArt' && label === 'wrong width' ? ['a', 'a'] : value])),
  ];
  for (const [key, label, value] of cases) await t.test(key + ' ' + label, () => {
    const raw = source({ ...valid, [key]: value });
    const got = cleanSource(raw);
    assert.ok(got?.front.art);
    assert.deepEqual(cleanSource(got), got);
    assert.equal(JSON.stringify(got).includes('"__proto__"'), false);
    // Render the cleaned added fields via the design interface.
    const { how, ...arms } = got.front.arms;
    if (got.front.arms.how === 'added') {
      assert.notDeepEqual(arms[key], value);
      const rendered = check(design(arms));
      assert.deepEqual(rendered.notes, []);
    } else {
      assert.equal(how, 'none');
      check(design());
    }
  });
});

test('The square budget includes each arm at its end-on width', () => {
  const block = height => Array(height).fill('B'.repeat(48));
  // 5928 painted body and background squares, plus 24 reserved for items.
  // The arms add 36 + 1 in the first case, and 36 + 36 in the second.
  const halfRow = 'B'.repeat(24) + '.'.repeat(24);
  const body = { art: block(48), behind: [[0, 0, block(48)], [0, 0, [...block(27), halfRow]]] };
  // Explicit shapes keep a stretched body out of this boundary calculation.
  const shapes = Object.fromEntries(['normal', 'squash', 'stretch', 'tall', 'lean', 'lie', 'side', 'sideSquash', 'sideLie']
    .map(name => [name, [48, 48, 0]]));
  const wide = width => ({ ...design({ ...arm, width: 6, length: 1, right: { width } }, body), shapes });
  assert.deepEqual(cleanDesign(wide(1), { made: true }).notes, []);
  assert.throws(() => cleanDesign(wide(6), { made: true }), { code: 'big' });
});
