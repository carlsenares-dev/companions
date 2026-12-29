// The shapes somebody can start from in the pixel editor (maker/shapes.json): each is a drawing as the editor keeps
// it, looks as it was drawn, and is a whole companion before anybody has colored a square.
//   node --test tools/shapes.test.mjs
import { play } from './lib/play-companion.mjs';               // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asPainted, atRest } from './lib/drawn-sources.mjs';
import { buildCompanion } from '../engine/rig.js';
import { STARTER } from '../maker/editor/colors.js';
import { foundAgain } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import { cleanSource, emptySource, KINDS, paint, setKind, setPart } from '../maker/source.js';
import { STRINGS } from '../ui/strings.js';

const { loadShapes } = await import('../maker/editor/start.js');
const text = readFileSync(new URL('../maker/shapes.json', import.meta.url), 'utf8'), SHAPES = Object.entries(JSON.parse(text));
const eachShape = (what, check) => { for (const [id, source] of SHAPES) test(`${id}: ${what}`, () => check(source, build(source, { name: id }), id)); };
const squares = art => art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]])));
// Everything the engine draws of it in a pose, from the front.
function posed(design, pose, now = 0) {
  const { body, shapes } = design, [bw, bh, leg] = shapes?.normal ?? [body.art[0].length, body.art.length, body.legs.length ?? 1];
  return buildCompanion(design, { view: 'front', face: 1, bw, bh, leg, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', pace: 0, outfit: { head: 'none', body: 'none' }, ...pose }, now);
}
// Its limbs that are turned just then, as how far.
const turned = (...how) => posed(...how).layers.map(({ limb }) => limb?.angle ?? 0).filter(Boolean);

test('every kind of body has shapes, and each has a name', () => {
  for (const kind of KINDS) assert.ok(SHAPES.filter(([, source]) => source.kind === kind).length >= 2, kind);
  for (const [id] of SHAPES) assert.ok(STRINGS[`editor.shape.${id}`], id);
  assert.deepEqual(Object.keys(STRINGS).filter(key => key.startsWith('editor.shape.')).map(key => key.slice(13)).sort(), ['empty', ...SHAPES.map(([id]) => id)].sort());
});

eachShape('the editor takes it as it is', source => assert.deepEqual(cleanSource(source), source));

eachShape('its colors are from the starter palette, two and those of its eyes at most', ({ colors, front: { art } }) => {
  assert.deepEqual(Object.values(colors).filter(color => !STARTER.includes(color)), []);
  assert.deepEqual(new Set(art.join('').replaceAll('.', '')), new Set(Object.keys(colors)), 'only colors that are drawn');
  assert.ok(Object.keys(colors).length <= 4);
});

eachShape('its grid has 10 to 20 squares a side, with room to add something', ({ faces, front: { art } }) => {
  const all = squares(art), [cs, rs] = [0, 1].map(i => all.map(q => q[i])), w = art[0].length, h = art.length;
  for (const side of [w, h]) assert.ok(side >= 10 && side <= 20, `${w} x ${h}`);
  assert.ok(Math.min(...rs) >= 2, 'over its head');
  // The mirror colors both halves of the grid at once, so its own halves have to be the grid's.
  if (faces) return;
  assert.ok(Math.min(...cs) >= 1);
  for (const row of art) assert.equal(row.replace(/[^.]/g, '#'), [...row].reverse().join('').replace(/[^.]/g, '#'), 'in the middle of the grid');
});

eachShape('it can be built, with nothing to say about it, and looks as it was drawn', ({ front, colors }, { design, notes, problem }) => {
  assert.equal(problem, undefined);
  assert.deepEqual(notes, []);
  assert.deepEqual(atRest(design), asPainted(front.art, colors));
});

eachShape('it blinks and looks around', ({ front, faces }, { design, parts }) => {
  const look = eyes => JSON.stringify(posed(design, { eyes }).px), open = look('center');
  assert.equal(parts.front.eyes.length, faces ? 1 : 2);
  assert.notEqual(look('closed'), open);
  for (const way of ['left', 'right', 'up']) assert.notEqual(look(way), open, way);
});

eachShape('its legs step, and what hangs from it swings', ({ kind }, { design }) => {
  const { legs, hanging } = design.body, steps = turned(design, { legs: 'walk', stride: 1.5 });
  assert.equal(legs.style !== 'none', kind === 'legs');
  if (kind === 'legs') assert.ok(steps.some(angle => angle > 0) && steps.some(angle => angle < 0), 'some forward, some back');
  if (hanging) assert.ok([300, 900, 1500].some(now => turned(design, { pace: 1 }, now).length === hanging.parts.length));
  assert.deepEqual(turned(design, {}), []);
});

// Two short ears, or a long one: what was found in the shape stays what it is, and nothing else is taken for an arm.
eachShape('its parts are still the same when somebody goes on with it', source => {
  assert.equal(foundAgain(source, 'front'), source);
  const { art } = source.front, main = source.colors.A, all = squares(art), top = Math.min(...all.map(q => q[1])), at = all.filter(q => q[1] === top).map(q => q[0]);
  const parts = ({ front: { eyes, legs, arms, hanging } }) => ({ eyes, legs, arms, hanging });
  for (const more of [[[Math.min(...at), top - 1], [Math.max(...at), top - 1]], [[Math.min(...at), top - 1], [Math.min(...at), top - 2]]]) assert.deepEqual(parts(foundAgain(paint(source, 'front', more, main), 'front', source)), parts(source));
});

// (An empty grid begins as one with legs. Another body is chosen beside it, and there nobody says that it has none.)
eachShape('colored on an empty grid it gets the same legs, and what hangs from it, as here', ({ kind, colors, front }) => {
  const step = (was, next) => foundAgain(next, 'front', was), empty = emptySource('legs', front.art[0].length, front.art.length), found = ({ legs, hanging }) => [legs, hanging].map(({ boxes = [] }) => boxes);
  const drawn = Object.keys(colors).reduce((of, letter) => front.art.reduce((of, row, r) => step(of, paint(of, 'front', [...row].flatMap((ch, c) => (ch === letter ? [[c, r]] : [])), colors[letter])), of), step(empty, setKind(empty, kind)));
  assert.deepEqual(found(drawn.front), found(front));
  if (kind !== 'legs') assert.deepEqual(build(drawn, { name: 'One' }), build(setPart(drawn, 'front', 'legs', { how: 'none' }), { name: 'One' }), 'the same companion as with "none"');
  else assert.ok(found(drawn.front)[0].length >= 2);
});

test('the start screen shows and hands over just these', async () => {
  const { fetch } = globalThis;
  globalThis.fetch = async url => { assert.equal(String(url), String(new URL('../maker/shapes.json', import.meta.url))); return new Response(text); };
  try {
    const shapes = await loadShapes();
    // (In the plain color of a template, whatever colors they have here.)
    assert.deepEqual(shapes.map(({ id, source }) => [id, { ...source, colors: null }]), SHAPES.map(([id, source]) => [id, { ...source, colors: null }]));
    for (const [i, { source: { colors } }] of shapes.entries()) assert.deepEqual([Object.keys(colors), colors.A, colors.B, colors.C], [Object.keys(SHAPES[i][1].colors), shapes[0].source.colors.A, SHAPES[i][1].colors.B, SHAPES[i][1].colors.C]);
    for (const { id, source, design } of shapes) assert.deepEqual(design, build(source, { name: id }).design);
  } finally { globalThis.fetch = fetch; }
});

for (const [id, source] of SHAPES) test(`${id}: it lives a day`, async () => {
  const { seen } = await play({ ...build(source, { name: id }).design, id: 'my-0123456789ab' });
  for (const what of ['stands front 1', 'stands side 1', 'stands side -1', 'asleep']) assert.ok(seen.has(what), what);
});
