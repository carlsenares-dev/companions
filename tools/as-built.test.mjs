// A companion's file says what the build step gave (`built` in engine/made-file.js). Whatever version built it, a change is built in its
// place as long as nobody changed the design in the file by hand. Else a change of its drawing is a companion of its own, and the
// answer says why: nothing was "changed or deleted meanwhile".
//   node --test tools/as-built.test.mjs
import { settle } from './lib/skin-windows.mjs';              // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readKept, writeMade } from '../engine/made-file.js';
import { encodePng } from '../maker/skin/index.js';
import { addSkin, keepPlay, paint, removeSkin, replaceSkin } from '../maker/source.js';
import { STRINGS } from '../ui/strings.js';
import { B, designOf, ID, NAME, shade, small, tinted, withTinted } from './lib/drawn-skins.mjs';
import { once } from './lib/drawn-sources.mjs';
import { animated } from './lib/made-plays.mjs';
import { skinId } from './lib/made-skins.mjs';
import { quietly, world } from './lib/skin-hosts.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const [ONE, TWO, THREE] = [1, 2, 3].map(skinId), START = withTinted(small(), [ONE, 11], [TWO, 22]);
const drawn = once(n => paint(START, 'front', Array.from({ length: n }, (_, i) => [i, 0]), '#ff5fa2'));   // (a new color gets a name by chance)
const fileOf = (design, source, { built = true, name = NAME } = {}) => writeMade({ design: { ...design, id: ID, name }, source, built: built || undefined });
const inColor = (design, color, letter = B) => ({ ...design, body: { ...design.body, palette: { ...design.body.palette, [letter]: color } } });
const HOP = animated(small(), 'walk', 1, { name: 'Hop' });
// A build step that gives another design than today's of the same drawing, and a file from before it was said there.
const OLDER = fileOf(inColor(designOf(START), '#123456'), START), BEFORE = fileOf(inColor(designOf(START), '#123456'), START, { built: false });
// The same with one thing changed in the text.
const byHand = (text, does = design => { design.body.palette[B] = '#654321'; }, also = () => {}) => { const file = JSON.parse(text); does(file.design); also(file.source); return JSON.stringify(file); };
const LOOK = STRINGS['made.draft.only.look'].replaceAll('{name}', NAME);
const read = text => readKept(text, { source: true });

function each(name, run) {
  for (const kind of ['preview', 'app']) test(`${name} (${kind})`, t => quietly(async () => {
    const w = world(kind), window = await w.open();
    t.after(() => { for (const one of [...w.windows]) one.close(); });
    await run({
      w, window, text: (id = ID) => w.made().get(id), file: (id = ID) => read(w.made().get(id)),
      async put(text, id = ID) { await window.host.save(id, text, window.made.get(id)?.rev ?? 0); await settle(); },
      async use(source, { id = ID, name = NAME, at = window } = {}) {
        await at.drafts.open(id);
        const answer = await at.drafts.use(id, { source, design: designOf(source, name), name });
        await settle();
        return answer;
      },
    });
  }));
}

test('(what these start from: a file of another build says so, the changed one doesn’t any more, and all of them can be used)', () => {
  assert.notDeepEqual(read(OLDER).design, read(fileOf(designOf(START), START)).design);
  const mark = JSON.parse(OLDER).built;
  assert.deepEqual([OLDER, BEFORE, byHand(OLDER)].map(text => { const { built, locked, problem, source } = read(text); return [built, locked, problem, source.skins.length]; }),
    [[true, false, undefined, 2], [undefined, false, undefined, 2], [mark, false, undefined, 2]]);
});

each('another version built it, and nobody changed it: what is colored is built in its place, again and again', async ({ w, text, put, use }) => {
  await put(OLDER);
  for (const n of [2, 4]) {
    const { id, became } = await use(drawn(n));
    assert.deepEqual([id, became, w.made().size, text()], [ID, 'kept', 1, fileOf(designOf(drawn(n)), drawn(n))]);
  }
});

each('somebody changed its look by hand: that stays to the letter, what is colored is a companion of its own, and it says why', async ({ w, put, use, text, file }) => {
  for (const [n, was] of [OLDER, fileOf(designOf(START), START)].map(text => byHand(text)).entries()) {
    await put(was);
    const answer = await use(drawn(n + 2));
    assert.deepEqual([answer.became, answer.from, answer.text, text()], ['as-new', ID, LOOK, was]);
    assert.deepEqual([file(answer.id).source, file(answer.id).built, w.made().size], [drawn(n + 2), true, n + 2]);
  }
});

each('a file from before it was said: one that is what today’s build gives is changed in its place and says it from then on, any other stays', async ({ put, use, text }) => {
  await put(BEFORE);
  const { became, text: why } = await use(drawn(2));
  assert.deepEqual([became, why, text()], ['as-new', LOOK, BEFORE]);
  await put(fileOf(designOf(START), START, { built: false }));
  assert.equal((await use(drawn(3))).became, 'kept');
  assert.equal(text(), fileOf(designOf(drawn(3)), drawn(3)));
});

each('another name changes nothing about it', async ({ window, put, use, text, file }) => {
  await put(OLDER);
  assert.deepEqual(await window.made.change(ID, { name: 'Boulder' }), { id: ID });
  assert.equal(text(), OLDER.replace(`"name":"${NAME}"`, '"name":"Boulder"'));
  assert.equal((await use(drawn(2), { name: 'Boulder' })).became, 'kept');
  // Nor about one somebody changed, or one that says nothing.
  const changed = byHand(OLDER);
  await put(changed);
  await window.made.change(ID, { name: 'Boulder' });
  assert.equal(file().built, JSON.parse(OLDER).built);
  assert.equal((await use(drawn(2), { name: 'Boulder' })).became, 'as-new');
  await put(BEFORE);
  await window.made.change(ID, { name: 'Boulder' });
  assert.equal('built' in file(), false);
});

each('its skins are changed in the menu: the rest is built anew with them, and what somebody changed by hand stays and is still known as that', async ({ window, put, use, text, file }) => {
  const next = removeSkin(START, ONE);
  await put(OLDER);
  assert.deepEqual(await window.made.changeSkins(ID, () => next), { id: ID });
  assert.equal(text(), fileOf(designOf(next), next));
  await put(byHand(OLDER));
  await window.made.changeSkins(ID, () => next);
  assert.deepEqual([Object.keys(file().design.skins), file().design.body.palette[B], file().built], [[TWO], '#654321', JSON.parse(OLDER).built]);
  assert.equal((await use(paint(next, 'front', [[0, 0]], '#ff5fa2'))).became, 'as-new');
});

each('a skin that was only put into the design, and another name for one, don’t count: that skin stays, and the rest is built anew', async ({ window, put, use, text, file }) => {
  const more = byHand(OLDER, ({ skins }) => { skins[THREE] = { ...skins[TWO], label: 'Rust' }; skins[ONE].label = 'Dawn'; }), next = removeSkin(START, TWO);
  await put(more);
  assert.equal(file().built, true);
  await window.made.changeSkins(ID, () => next);
  const { design, built } = file(), today = read(fileOf(designOf(next), next)).design;
  assert.deepEqual([built, design], [true, { ...today, skins: { ...today.skins, [THREE]: JSON.parse(more).design.skins[THREE] } }]);
  // (Its drawing doesn't have that skin, so nothing is written over it either.)
  const was = text(), answer = await use(paint(next, 'front', [[0, 0]], '#ff5fa2'));
  assert.deepEqual([answer.became, answer.text.includes('(Rust)'), text()], ['as-new', true, was]);
});

each('its drawing has lost an animation in the file: a skin added, changed or deleted in the menu leaves that with the companion, and what is colored is a companion of its own', async ({ window, put, use, text, file }) => {
  const drawing = keepPlay(START, HOP).source, was = byHand(fileOf(designOf(drawing), drawing), () => {}, source => { delete source.plays; }), hop = read(was).design.plays;
  assert.deepEqual([read(was).built, hop.map(({ label }) => label), read(was).source.plays, read(was).locked], [true, ['Hop'], undefined, false]);
  await put(was);
  const steps = [source => addSkin(source, tinted(small(), 33, THREE)), source => replaceSkin(source, tinted(small(), 44, ONE)), source => removeSkin(source, TWO)];
  for (const step of steps) {
    assert.deepEqual(await window.made.changeSkins(ID, step), { id: ID });
    assert.deepEqual([file().design.plays, file().design.moves], [hop, read(was).design.moves]);
  }
  assert.deepEqual(Object.entries(file().design.skins).map(([id, skin]) => [id, shade(skin)]).sort(), [[ONE, 44], [THREE, 33]]);
  const now = text(), answer = await use(paint(file().source, 'front', [[0, 0]], '#ff5fa2'));
  assert.deepEqual([answer.became, answer.text.includes('(Hop)'), text()], ['as-new', true, now]);
});

each('out as a file and in again, under its own id and as a second one: it is built in its place there', async ({ w, window, put, use }) => {
  await put(OLDER);
  // (The app writes the file itself and says only that it did, the preview's page gets the text for a download.)
  const { text: given = w.app?.savedAs.at(-1), ...answer } = await window.made.saveFile(ID), there = world(w.kind), other = await there.open();
  assert.deepEqual([answer, given], [w.app ? { id: ID, saved: true } : { id: ID, file: `${NAME}.companion.json` }, OLDER]);
  try {
    const [first, second] = [await other.made.takeIn(given), await other.made.takeIn(given, { how: 'both' })];
    assert.deepEqual([first.id, second.id !== ID, read(there.made().get(second.id)).built], [ID, true, true]);
    for (const id of [ID, second.id]) assert.equal((await use(drawn(2), { id, at: other })).became, 'kept');
    assert.deepEqual([...there.made().values()].map(text => read(text).design.body.palette[B]), Array(2).fill(designOf(START).body.palette[B]));
  } finally { for (const one of [...there.windows]) one.close(); }
});

each('whatever is built here says so', async ({ window, use, file }) => {
  assert.equal((await window.made.addDrawn(ID, { design: designOf(START), source: START, name: NAME })).id, ID);
  assert.equal(file().built, true);
  await use(drawn(1));
  assert.equal(file().built, true);
  await window.made.changeSkins(ID, source => removeSkin(source, ONE));
  assert.equal(file().built, true);
  const { id } = await window.made.addSkin(await encodePng(TEST_SKINS.keeper.draw()), 'Kim.png');
  assert.equal(file(id).built, true);
  for (const what of [{ eyes: 'none' }, { arms: 'slim' }, { name: 'Ada' }]) {
    assert.deepEqual(await window.made.change(id, what), { id });
    assert.equal(file(id).built, true, JSON.stringify(what));
  }
  assert.deepEqual(await window.made.useFile(id, await encodePng(TEST_SKINS.courier.draw())), { id });
  assert.equal(file(id).built, true);
});

each('a player skin another version built: eyes, arms and another picture are changed in its place, but not when somebody changed it by hand', async ({ w, window, put, text, file }) => {
  const { id } = await window.made.addSkin(await encodePng(TEST_SKINS.keeper.draw()), 'Kim.png'), today = text(id), { design, source } = file(id), [letter] = Object.keys(design.body.palette);
  const older = writeMade({ design: inColor(design, '#123456', letter), source, built: true }), courier = await encodePng(TEST_SKINS.courier.draw());
  for (const change of [() => window.made.change(id, { eyes: 'none' }), () => window.made.change(id, { arms: 'slim' }), () => window.made.useFile(id, courier)]) {
    await put(older, id);
    assert.deepEqual([await change(), w.made().size, file(id).built], [{ id }, 1, true]);
    assert.notEqual(file(id).design.body.palette[letter], '#123456');
  }
  // Undo after another picture: it is as it was, to the letter.
  await put(older, id);
  const { was, now } = await window.made.useFile(id, courier, { history: true });
  assert.deepEqual(await window.made.putLook(id, was, now), { id });
  assert.equal(text(id), older);
  const changed = byHand(today, ({ body }) => { body.palette[letter] = '#654321'; });
  await put(changed, id);
  const answer = await window.made.change(id, { eyes: 'none' });
  assert.deepEqual([answer.id === id, text(id), w.made().size, file(answer.id).built], [false, changed, 2, true]);
});
