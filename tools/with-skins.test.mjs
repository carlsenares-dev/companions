// A companion somebody made gets other skins (reskinned in maker/plans/with-skins.js): what of its file is made anew then, and what stays
// as it is, when an older version built it or somebody changed the file.
//   node --test tools/with-skins.test.mjs
import './lib/skin-windows.mjs';                              // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { withoutPlays } from '../engine/lay-plays.js';
import { canRebuild, reskinned } from '../maker/plans/with-skins.js';
import { addSkin, keepPlay, removeSkin, renameSkin, replaceSkin } from '../maker/source.js';
import { designOf, small, tinted, withTinted } from './lib/drawn-skins.mjs';
import { flat } from './lib/made-plays.mjs';
import { skinId } from './lib/made-skins.mjs';

// A companion with a picture in which it stands as it does at rest, and two skins with a painted nose.
const [ONE, TWO, THREE, OTHER] = [1, 2, 3, 9].map(skinId), PLAIN = small(), nose = color => ({ name: 'Nose', does: it => it.paint('front', [[3, 1], [4, 1]], color) });
const START = [[ONE, 11, '#ff0000'], [TWO, 22, '#00ff00']].reduce((now, [id, n, color]) => addSkin(now, tinted(PLAIN, n, id, nose(color))), keepPlay(PLAIN, { play: flat('sleep', [PLAIN.front.art]), colors: PLAIN.colors, follows: {} }).source);
const NEXT = replaceSkin(START, tinted(PLAIN, 12, ONE, nose('#0000ff'))), pictures = skin => Object.keys(skin.ink?.drawings ?? {}).filter(key => /my-/.test(key));
const built = designOf(START), kept = design => ({ ...design, id: 'my-000000007777', group: 'made' });
// As it was before the paint of a skin went onto the pictures: its skins say nothing of those.
const older = { ...built, skins: withoutPlays(built).skins };

test('(what these start from: the paint is on the picture, and in the older file it is not)', () => {
  assert.deepEqual([ONE, TWO].map(id => [pictures(built.skins[id]).length, pictures(older.skins[id]).length]), [[1, 0], [1, 0]]);
  assert.deepEqual(withoutPlays(older), withoutPlays(built));
});
test('its file has what its source gives: it is built anew', () => {
  for (const next of [NEXT, removeSkin(START, ONE), addSkin(START, tinted(PLAIN, 33, THREE))]) assert.deepEqual(reskinned({ source: START, design: kept(built) }, next), designOf(next));
  assert.deepEqual(reskinned({ source: START, design: kept(built) }, [ONE, TWO].reduce(removeSkin, START)), designOf([ONE, TWO].reduce(removeSkin, START)));
});
test('an older version built its skins without their paint on the pictures: all of them have it now', () => {
  assert.ok(canRebuild({ source: START, design: kept(older) }));
  assert.deepEqual(reskinned({ source: START, design: kept(older) }, NEXT), designOf(NEXT));
  // One that only the companion has stays as it is, too.
  const only = { ...older.skins[TWO], label: 'Only here' }, now = reskinned({ source: START, design: kept({ ...older, skins: { ...older.skins, [OTHER]: only } }) }, NEXT);
  assert.deepEqual(now, { ...designOf(NEXT), skins: { ...designOf(NEXT).skins, [OTHER]: only } });
});
test('a change to another skin leaves different paint under the same id alone', () => {
  const other = designOf(replaceSkin(START, tinted(PLAIN, 33, TWO))), file = { source: START, design: kept(other) };
  assert.deepEqual(reskinned(file, NEXT).skins[TWO], other.skins[TWO]);
  assert.equal(canRebuild(file), false);
});
test('an older version built its body otherwise, or somebody changed that: all stays but the skin that is another one now', () => {
  const theirs = { ...built, body: { ...built.body, palette: { ...built.body.palette, [Object.keys(PLAIN.colors)[1]]: '#123456' } } }, only = { ...built.skins[TWO], label: 'Only here' };
  const design = kept({ ...theirs, skins: { ...built.skins, [OTHER]: only } }), { skins, ...rest } = reskinned({ source: START, design }, NEXT), { skins: before, ...same } = theirs;
  assert.deepEqual(rest, same);
  assert.deepEqual([Object.keys(skins).sort(), skins[TWO], skins[OTHER]], [[ONE, TWO, OTHER].sort(), before[TWO], only]);
  assert.deepEqual([skins[ONE].colors, skins[ONE].ink], [withoutPlays(designOf(NEXT)).skins[ONE].colors, withoutPlays(designOf(NEXT)).skins[ONE].ink]);
  assert.deepEqual(Object.keys(reskinned({ source: START, design }, removeSkin(START, ONE)).skins).sort(), [TWO, OTHER].sort());
  const more = reskinned({ source: START, design }, addSkin(START, tinted(PLAIN, 33, THREE)));
  assert.deepEqual([more.skins[ONE], more.skins[THREE].colors], [before[ONE], designOf(withTinted(PLAIN, [THREE, 33])).skins[THREE].colors]);
});
test('and a skin that only gets another name keeps its paint on the pictures there', () => {
  const theirs = { ...built, body: { ...built.body, palette: { ...built.body.palette, [Object.keys(PLAIN.colors)[1]]: '#123456' } } };
  const { skins } = reskinned({ source: START, design: kept(theirs) }, renameSkin(START, ONE, 'Dawn'));
  assert.deepEqual(skins, { ...theirs.skins, [ONE]: { ...theirs.skins[ONE], label: 'Dawn' } });
  assert.equal(pictures(skins[ONE]).length, 1);
  // Another name and another color in one: it is another one.
  assert.equal(pictures(reskinned({ source: START, design: kept(theirs) }, renameSkin(NEXT, ONE, 'Dawn')).skins[ONE]).length, 0);
});
test('the file says that its design is as it was built: any version’s is built anew, and one that was changed since isn’t', () => {
  const theirs = { ...older, body: { ...built.body, palette: { ...built.body.palette, [Object.keys(PLAIN.colors)[1]]: '#123456' } } }, file = { source: START, design: kept(theirs), built: true };
  assert.ok(canRebuild(file));
  assert.deepEqual(reskinned(file, NEXT), designOf(NEXT));
  const changed = { ...file, built: 'abc' };
  assert.equal(canRebuild(changed), false);
  assert.equal(reskinned(changed, NEXT).body, theirs.body);
  // What versions from before it was said built otherwise is no excuse then; what is just as it's built today is fine.
  assert.deepEqual([older, built].map(design => canRebuild({ source: START, design: kept(design), built: 'abc' })), [false, true]);
});
test('its last skin goes: the design has none then, whoever built it', () => {
  const none = [ONE, TWO].reduce(removeSkin, START);
  for (const design of [built, older, { ...built, moves: { ...built.moves, idle: [] } }]) assert.equal(Object.hasOwn(reskinned({ source: START, design: kept(design) }, none), 'skins'), false);
});
