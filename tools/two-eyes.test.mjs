// The eyes of a companion that was made from a player skin, when a person chooses them: each where it's clicked, alike or not
// (ui/eyes.js, maker/skin/read.js, maker/plans/player.js), and kept (engine/made-file.js).
//   node --test tools/two-eyes.test.mjs
import './lib/pretend-page.mjs';                               // (first: the menu needs a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readMade, writeMade } from '../engine/made-file.js';
import { applyPlan } from '../engine/plans.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { decodePng, encodePng, openSkin, reopenSkin } from '../maker/skin/index.js';
import { TEST_SKINS } from './skin/test-skins.mjs';
const { bothEyes, withEye } = await import('../ui/eyes.js');

const L = { c: 1, r: 4, w: 2, h: 1 }, R = { c: 5, r: 4, w: 2, h: 1 }, LOW = { c: 5, r: 5, w: 1, h: 2 }, HIGH = { c: 2, r: 2, w: 1, h: 1 };
const open = async (id, eyes) => openSkin(await encodePng(TEST_SKINS[id].draw()), { decode: decodePng, eyes });

test('the first eye that is chosen takes the other one along, the second one is for itself', () => {
  // As they were found: nobody chose them.
  assert.deepEqual(withEye(L, HIGH, null), HIGH);
  assert.deepEqual(bothEyes(HIGH), [HIGH, { c: 5, r: 2, w: 1, h: 1 }]);
  assert.deepEqual(withEye(null, LOW, null), { c: 2, r: 5, w: 1, h: 2 }, 'the right one, where there were none');
  // The left one was chosen: once more it's both, and a click on the right one changes only that.
  assert.deepEqual(withEye(HIGH, L, 0), L);
  assert.deepEqual(withEye(L, LOW, 0), { ...L, other: LOW });
  // The right one was chosen, then the left one.
  assert.deepEqual(withEye({ c: 2, r: 5, w: 1, h: 2 }, L, 1), { ...L, other: LOW });
  // Two that differ stay so, whichever is next, until they are alike.
  assert.deepEqual(withEye({ ...L, other: LOW }, HIGH, 1), { ...HIGH, other: LOW });
  assert.deepEqual(withEye({ ...L, other: LOW }, R, 1), L);
});

test('two different eyes shut and look aside where each of them is, in front and from its side', async () => {
  const eyes = { ...L, other: LOW }, { design: drawn } = await open('knight', eyes), design = applyPlan(drawn), { body } = design, shut = body.eyes.closed;
  const at = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (shut[ch] ? [`${c},${r}`] : [])));
  assert.deepEqual(at(body.art), ['1,4', '2,4', '5,5', '5,6']);
  // From the right its left one in the picture, from the left the other one. (A visor or bare skin: at least those rows.)
  assert.deepEqual([...new Set(at(body.side.art).map(one => one.split(',')[1]))], ['4']);
  assert.deepEqual([...new Set(at(body.side.left.art).map(one => one.split(',')[1]))], ['5', '6']);
  for (const [view, face] of [['front', 1], ['side', 1], ['side', -1]]) for (const look of ['closed', 'left', 'right']) {
    const { px } = buildCompanion(design, { ...shapesOf(design)[view === 'side' ? 'side' : 'normal'], sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', eyes: look, nod: 0, tail: 0, pace: 0, holdArm: 'R', wrist: 0, outfit: { head: 'none', body: 'none' }, eyeColors: {}, view, face }, 0);
    for (const [, , tag] of px ?? []) if (tag[0] === '@') assert.ok(body.palette[tag.replace(/^@[~^_+]?/, '')] ?? tag, tag);
  }
});

test('they are in its file and come out again, also after another change; two that are alike are one box, as ever', async () => {
  const eyes = { ...L, other: LOW }, { design, source } = await open('gardener', eyes), its = { ...design, id: 'my-0123456789ab', name: 'Nova' };
  assert.deepEqual(source.eyes, eyes);
  const read = readMade(writeMade({ design: its, source, built: true }), { source: true });
  assert.deepEqual([read.problem, read.locked, read.source.eyes, read.built], [undefined, undefined, eyes, true]);
  assert.deepEqual((await reopenSkin(read.source, { arms: 'slim' })).source.eyes, eyes);
  assert.deepEqual((await reopenSkin(read.source)).design, design, 'the same once more');
  const alike = await open('gardener', { ...L, other: R });
  assert.deepEqual([alike.source.eyes, alike.design], [L, (await open('gardener', L)).design]);
  // One that can't be right locks the file.
  for (const other of [L, {}, null, { c: 7, r: 4, w: 2, h: 1 }, { ...LOW, r: 7 }, { ...LOW, more: 1 }]) {
    const { locked, source: got } = readMade(writeMade({ design: its, source: { ...source, eyes: { ...L, other } }, built: true }), { source: true });
    assert.deepEqual([locked, got], [true, null], JSON.stringify(other));
    if (!other?.more) await assert.rejects(open('gardener', { ...L, other: other ?? {} }), RangeError, JSON.stringify(other));
  }
});
