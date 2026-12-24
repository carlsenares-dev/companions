// Which thing each color of a skin is for: a skin of a companion somebody made notes the names its letters had on the companion it was
// colored on ("of" in engine/own-file.js; the names: engine/made-source.js, tools/color-names.test.mjs).
//   node --test tools/skin-names.test.mjs
import { world } from './lib/skin-hosts.mjs';                  // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readDraft, readKept, readTaken, skinWork, writeDraft, writeTaken } from '../engine/made-file.js';
import { cleanOwnSkin, writeSkin } from '../engine/own-file.js';
import { openColoring } from '../maker/coloring.js';
import { addSkin, begun, cleanSource, paint, PAINT_LETTERS } from '../maker/source.js';
import { A, B, C, D, designOf, ID, small, sourceIn, tinted, twoColoredEyes } from './lib/drawn-skins.mjs';
import { skinId, withNames } from './lib/made-skins.mjs';
import { editing, keeps, ok, uses } from './lib/skins-outside.mjs';

const PINK = '#ff5fa2', GOLD = '#ffe08a', E = PAINT_LETTERS[4], TOP = [[0, 0], [1, 0], [2, 0]];
const colored = paint(small(), 'front', TOP, PINK);
const opened = (source, more = { id: skinId(1), name: 'Sunset' }) => openColoring(withNames(designOf(source), source), more);

test('a skin notes the names of the letters it knows, and none for letters without one', () => {
  const it = opened(colored);
  it.choose(E, GOLD);
  const skin = it.result();
  assert.deepEqual([skin.of, skin.colors], [colored.names, { [E]: GOLD }]);
  assert.deepEqual(cleanOwnSkin(skin, { inFile: false }), { skin, left: false });
  assert.equal(Object.hasOwn(tinted(small(), 1), 'of'), false);
  const all = begun(small()), { [D]: eyes, ...names } = all.names;
  assert.deepEqual(tinted(all, 1).of, names, '(its eyes are drawn by the engine, and no letter of the body)');
  assert.deepEqual([Object.hasOwn(it.worn(), 'of'), Object.hasOwn(it.worn(), 'names')], [false, false], 'nothing of it is worn');
});

test('it is noted of the drawing that was colored, letter by letter: not of a color nothing has, and not of the halves of eyes', () => {
  // (Only a file can have such a color.)
  const { front } = small(), listed = cleanSource({ ...colored, front });
  assert.deepEqual([listed.names, Object.hasOwn(tinted(listed, 1), 'of')], [colored.names, false]);
  const eyes = begun(twoColoredEyes()), skin = tinted(eyes, 1), more = Object.keys(skin.palette).filter(key => key.length === 1 && !PAINT_LETTERS.includes(key));
  assert.ok(more.length, 'the halves have letters of their own');
  assert.ok(Object.keys(skin.of).every(ch => skin.of[ch] === eyes.names[ch] && Object.hasOwn(skin.palette, ch)));
  assert.deepEqual(Object.keys(skin.of).sort(), Object.keys(skin.palette).filter(key => key.length === 1 && PAINT_LETTERS.includes(key)).sort());
});

test('opened again and not changed it is the very same skin, changed it has the names of today', () => {
  const skin = tinted(small(), 1), again = opened(colored, { skin });
  assert.equal(again.result(), skin);
  again.choose(B, GOLD);
  assert.deepEqual(again.result().of, colored.names);
});

const skin = tinted(colored, 1), id = 'my-000000000001';
test('it stays with a skin in a source, in a draft and among the deleted ones', () => {
  const source = addSkin(colored, skin);
  assert.deepEqual(source.skins, [skin]);
  assert.deepEqual(cleanSource(source), source);
  const draft = readDraft(writeDraft({ name: 'Sunset', was: null, source: skinWork({ for: id, skin }) }));
  assert.deepEqual([draft.source.skin, !!draft.locked], [skin, false]);
  assert.deepEqual(readTaken(writeTaken({ for: id, skin, after: [], colors: colored.colors })).skin, skin);
});

test('what is wrong in it is left out, and nothing writes over such a file; a skin of one of ours has none', () => {
  for (const [of, left] of [[{ ...skin.of, [A]: 'ABC' }, skin.of], [{ ...skin.of, [PAINT_LETTERS[20]]: 'abc123' }, skin.of], [{ ...skin.of, legs: 'abc123' }, skin.of], [{}, undefined], [null, undefined], [['abc123'], undefined]]) {
    const got = cleanOwnSkin({ ...skin, of }, { inFile: false });
    assert.deepEqual([got.skin.of, got.left], [left, true], JSON.stringify(of));
    assert.deepEqual(cleanSource({ ...colored, skins: [{ ...skin, of }] }).skins[0].of, left);
  }
  const file = readKept(writeSkin({ for: 'bit', skin }), { id: skin.id });
  assert.deepEqual([Object.hasOwn(file.skin, 'of'), file.locked], [false, true]);
});

test('in the menu: the names of the drawing as this window has it, whether it was used or never was', async () => {
  for (const kind of ['preview', 'app']) for (const isNew of [false, true]) {
    const w = world(kind), one = await w.open();
    ok(await keeps(one, colored));
    if (!isNew) ok(await uses(one, colored));
    const work = await editing(one, {});
    assert.deepEqual(work.editor.design.names, colored.names, `${kind} ${isNew}`);
    const { id: its } = ok(await one.skins.use(ID, work.id, { skin: work.skin(it => it.choose(E, GOLD)), name: 'Sunset' })), kept = sourceIn(w).skins.find(({ id: is }) => is === its);
    assert.deepEqual([kept.of, kept.colors], [colored.names, { [E]: GOLD }]);
    if (!isNew) assert.ok(!Object.hasOwn(readKept(w.made().get(ID)).design, 'names'), 'no design in a file has them');
    // The drawing goes on, and a skin that is colored then has the names of then.
    const next = paint(colored, 'front', [[7, 0]], GOLD);
    ok(await keeps(one, next));
    if (!isNew) ok(await uses(one, next));
    assert.deepEqual((await editing(one, {})).editor.design.names, next.names);
    for (const window of [...w.windows]) window.close();
  }
});
