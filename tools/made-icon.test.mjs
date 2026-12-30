// A companion that was made from an app's icon: the mark "icon" in its source (engine/made-source.js) goes along with whatever is
// done to it, and with it there is no "Save as a file" (maker/companions.js). And the names such ones get: an app's name can be
// longer than a companion's, and somebody can make several of one app.
//   node --test tools/made-icon.test.mjs
import { control, nodesIn } from './lib/remembered-page.mjs';   // (first: what follows needs a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { drawing } from './lib/drawn-sources.mjs';
import { keptApp } from './lib/kept-app.mjs';
import { animated, playId } from './lib/made-plays.mjs';
import { coloredFor, skinId } from './lib/made-skins.mjs';
import { menuOn, words } from './lib/menu-on.mjs';
import { tabs } from './lib/two-pages.mjs';
import { cleanName, LONGEST_NAME, numbered } from '../engine/made-name.js';
import { cleanSource } from '../engine/made-source.js';
import { newMadeId, readDraft, readMade, writeDraft, writeMade } from '../engine/made-file.js';
import { createDrafts } from '../maker/drafts.js';
import { foundAgain } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import * as SOURCE from '../maker/source.js';
import { STRINGS } from '../ui/strings.js';

// Its squares are made up. Its limbs and eyes are ready ones, as a companion of an icon has them.
const PLAIN = drawing(['.BBBBBB.', 'BBBBBBBB', 'BBWWWWBB', 'BBWDDWBB', 'BBWWWWBB', 'BBBBBBBB', '.BBBBBB.'], { kind: 'legs', firm: true,
  eyes: { how: 'added', style: 'pupil', at: [[2, 1], [5, 1]] }, legs: { how: 'added', style: 'block', cols: [1, 5], width: 2, length: 2, color: '#1f78c2' }, arms: { how: 'added', style: 'stick', row: 4, color: '#1f78c2' } });
const ICON = { ...PLAIN, icon: true }, LETTER = Object.keys(ICON.colors)[0], A = 'my-000000000001', B = 'my-000000000002';
const colored = (n, from = ICON) => ({ ...from, colors: { ...from.colors, [LETTER]: `#${n.toString(16).padStart(6, '0')}` } });
const made = (source, name = 'Pebble') => ({ design: build(source, { name }).design, source, name });
const textOf = (id, source, more = {}) => { const { design, name } = made({ ...PLAIN }); return writeMade({ design: { ...design, id, name, group: 'Yours' }, source: { ...source, ...more } }); };
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };

// ---------- the mark ----------
test('the mark is kept when it is exactly true, and with it a file and a draft open as any other', () => {
  assert.deepEqual(cleanSource(ICON), ICON);
  assert.equal(Object.hasOwn(cleanSource(PLAIN), 'icon'), false);
  assert.deepEqual(readMade(textOf(A, ICON), { id: A, source: true }).source, ICON);
  assert.equal(readMade(textOf(A, ICON), { id: A }).locked, undefined);
  assert.deepEqual(readDraft(writeDraft({ name: 'Pebble', source: ICON })), { name: 'Pebble', was: null, source: ICON });
  for (const icon of [1, 'true', false, null, {}, [true]]) {
    const { locked, source } = readMade(textOf(A, PLAIN, { icon }), { id: A, source: true });
    assert.deepEqual([locked, source], [true, PLAIN], `${JSON.stringify(icon)} isn't known, so nothing is written over it`);
    assert.equal(readDraft(writeDraft({ source: { ...PLAIN, icon } })).locked, true);
  }
});

// Every function that gives a source, each with something that changes it. A new one belongs in here.
const SKIN = coloredFor(ICON, 1), PLAY = animated(ICON, 'idle', 1), { source: PLAYED } = SOURCE.keepPlay(ICON, PLAY), SKINNED = SOURCE.addSkin(ICON, SKIN), SIDED = SOURCE.setSide(ICON, { from: 'drawn' });
const DOES = {
  begun: () => SOURCE.begun(ICON),
  paint: () => SOURCE.paint(ICON, 'front', [[0, 0]], '#123456'), fill: () => SOURCE.fill(ICON, 'front', [3, 3], '#123456'),
  shift: () => SOURCE.shift(ICON, 'front', 1, 0), resize: () => SOURCE.resize(ICON, 'front', { left: 2, top: 1, right: 3 }),
  flip: () => SOURCE.flip(SOURCE.paint(ICON, 'front', [[0, 0]], '#123456'), 'front', [0, 0, 7, 6]), move: () => SOURCE.move(ICON, 'front', [0, 0, 3, 3], 1, 1),
  lay: () => SOURCE.lay(ICON, 'front', { cells: [[0, 0, '#123456']] }, [0, 0]),
  setPart: () => SOURCE.setPart(ICON, 'front', 'arms', { how: 'none' }), setSide: () => SOURCE.setSide(ICON, { from: 'plain' }), setKind: () => SOURCE.setKind(ICON, 'floats', 3),
  setFirm: () => SOURCE.setFirm(ICON, false), setFacing: () => SOURCE.setFacing(ICON, true), pickMove: () => SOURCE.pickMove(ICON, 'walk', 'hop'),
  changeColor: () => SOURCE.changeColor(ICON, LETTER, '#123456'), mergeColors: () => SOURCE.mergeColors(ICON, ...Object.keys(ICON.colors)),
  withPartColors: () => SOURCE.withPartColors(ICON, { how: 'added', style: 'block', color: '@Z' }, { Z: '#123456' }).source,
  addSkin: () => SKINNED, replaceSkin: () => SOURCE.replaceSkin(SKINNED, { ...SKIN, name: 'Another' }), renameSkin: () => SOURCE.renameSkin(SKINNED, skinId(1), 'Another'), removeSkin: () => SOURCE.removeSkin(SKINNED, skinId(1)), withSkins: () => SOURCE.withSkins(ICON, [SKIN]),
  keepPlay: () => PLAYED, pickPlay: () => SOURCE.pickPlay(PLAYED, playId(1), false), renamePlay: () => SOURCE.renamePlay(PLAYED, playId(1), 'Another'), removePlay: () => SOURCE.removePlay(PLAYED, playId(1)),
};
const OTHERS = ['cleanSource', 'partIn', 'emptySource', 'viewOf', 'hasRoomFor', 'partColors', 'withLegs', 'withMoreLegs', 'pickedOf', 'followsNow', 'playToOpen', 'createHistory', 'missingIn', 'counted', 'uncounted', 'waitingIn', 'lettersUsed', 'thingsIn', 'lettersByName', 'lettersPlayed', 'shownColors', 'inPlayLetters', 'freeLetter'];   // (they give something else, a new one, or what they got)

test('whatever is done to the drawing, the mark stays, and nothing puts it on another one', () => {
  assert.deepEqual(Object.keys(SOURCE).filter(name => typeof SOURCE[name] === 'function').sort(), [...Object.keys(DOES), ...OTHERS].sort(), 'a function that gives a source is in DOES');
  const before = { setFacing: ICON, removeSkin: SKINNED, removePlay: PLAYED, pickPlay: PLAYED, renamePlay: PLAYED, renameSkin: SKINNED, replaceSkin: SKINNED };
  for (const [name, does] of Object.entries(DOES)) {
    const next = does();
    assert.notDeepEqual(next, before[name] ?? ICON, `${name} does something`);
    assert.equal(next.icon, true, name);
    assert.deepEqual(cleanSource(next), next, `${name}: it's a source`);
  }
  for (const next of [SIDED, SOURCE.paint(SIDED, 'side', [[0, 0]], '#123456'), SOURCE.setSide(SIDED, { from: 'front' }), SOURCE.setFacing(SOURCE.setFacing(ICON, true), false)]) assert.equal(next.icon, true);
  const stroke = SOURCE.paint(ICON, 'front', [[0, 0], [1, 0]], '#123456');
  assert.equal(foundAgain(stroke, 'front', ICON).icon, true);
  const history = SOURCE.createHistory(ICON);
  history.push(stroke);
  assert.deepEqual([history.undo().icon, history.redo().icon], [true, true]);
  assert.equal(Object.hasOwn(SOURCE.paint(PLAIN, 'front', [[0, 0]], '#123456'), 'icon'), false);
  assert.equal(Object.hasOwn(SOURCE.emptySource(), 'icon'), false);
  // The design doesn't have it: only the source says it.
  assert.deepEqual(build(ICON, { name: 'Pebble' }), build(PLAIN, { name: 'Pebble' }));
});

// ---------- on its way, in the preview and in the app ----------
async function withDrafts(t, page) {
  if (page.drafts) return page;
  const drafts = createDrafts({ host: page.host, made: page.made }), { remove, restore, deleted, restoreDeleted } = drafts;
  await drafts.ready;
  t.after(drafts.stop);
  return { ...page, drafts, made: { ...page.made, remove, restore, deleted, restoreDeleted } };
}
const HOSTS = {
  preview: t => { const world = tabs(); return { open: async () => withDrafts(t, await world.open()), text: id => world.text(id), heard: world.heard }; },
  app: t => { const app = keptApp(); t.after(() => app.restart()); return { app, open: async () => { app.restart(); return withDrafts(t, await app.open()); }, text: id => app.made.files.get(id), heard: async () => {} }; },
};
// Whether nothing of it can be saved as a file, and why; and that it isn't locked by the mark.
async function stays(page, world, id, when, { locked = false } = {}) {
  assert.deepEqual([page.made.isFromIcon(id), page.made.canSave(id), page.made.get(id).locked], [true, false, locked], when);
  assert.deepEqual(await page.made.saveFile(id), { refused: { code: 'icon', text: STRINGS['made.save.no.icon'] } }, when);
  assert.ok(Object.hasOwn(JSON.parse(world.text(id)).source, 'icon'), when);
}
async function used(page, id, source, name) {
  const answer = await page.drafts.use(id, made(source, name));
  assert.ok(!answer.refused, JSON.stringify(answer));
  return answer;
}

for (const [kind, start] of Object.entries(HOSTS)) {
  test(`it can't be saved as a file, whatever way it takes (${kind})`, async t => {
    const world = start(t);
    let page = await world.open();
    const { id } = await page.made.addDrawn(A, made(ICON));
    await stays(page, world, id, 'just made');
    await page.made.change(id, { name: 'Ada' });
    await stays(page, world, id, 'with another name');
    // Colored: a draft, and used.
    const { source } = await page.drafts.open(id);
    assert.equal(source.icon, true);
    page.drafts.keep(id, colored(1, source), 'Bea');
    await page.drafts.flush();
    await stays(page, world, id, 'while it is colored');
    await used(page, id, colored(2, source), 'Bea');
    await stays(page, world, id, 'colored');
    assert.equal(page.made.drawing(id).source.colors[LETTER], '#000002');
    // Deleted while it's colored: that goes on as a new one.
    await page.drafts.open(id);
    page.drafts.keep(id, colored(3), 'Bea');
    await page.drafts.flush();
    const { rev } = await page.made.remove(id), other = await used(page, newMadeId(), colored(3), 'Cleo');
    assert.equal(page.made.isFromIcon(id), false, 'it is gone');
    await stays(page, world, other.id, 'another one');
    assert.ok(!(await page.made.restore(id, rev)).refused);
    await stays(page, world, id, 'brought back');
    await page.made.remove(id);
    // Loaded anew.
    page = await world.open();
    await stays(page, world, other.id, 'loaded anew');
    const [row] = (await page.made.deleted()).rows.filter(one => one.id === id);
    assert.ok(!(await page.made.restoreDeleted(row)).refused);
    await stays(page, world, id, 'brought back from the list');
  });

  test(`what goes on as one of its own has it, too (${kind})`, async t => {
    const world = start(t), page = await world.open();
    await page.made.addDrawn(A, made(ICON));
    await page.drafts.open(A);
    // (Somebody else has changed it meanwhile.)
    await page.host.save(A, textOf(A, colored(5)), page.files?.rev(A) ?? 1);
    await world.heard();
    const answer = await used(page, A, colored(6), 'Bea');
    assert.deepEqual([answer.became, answer.id === A], ['as-new', false]);
    await stays(page, world, answer.id, 'as a new one');
    await stays(page, world, A, 'the one it was');
  });

  test(`a file that somebody has keeps it, also one that a newer version wrote (${kind})`, async t => {
    const world = start(t), page = await world.open(), text = textOf(A, ICON);
    assert.equal((await page.made.takeIn(text)).id, A);
    assert.equal(world.text(A), text);
    await stays(page, world, A, 'taken in');
    const both = await page.made.takeIn(textOf(A, colored(1)), { how: 'both' });
    await stays(page, world, both.id, 'taken in beside it');
    // There is no source of these that this version can use, or none with the mark: the text says it.
    let n = 10;
    for (const more of [{ by: 2, icon: true }, { by: 2, icon: 'terminal' }, { icon: 1 }, { icon: false }, { plan: 'layers', icon: { of: 'an app' } }]) {
      const id = `my-0000000000${n++}`;
      await page.host.save(id, textOf(id, PLAIN, more), 0);
      await stays(page, world, id, JSON.stringify(more), { locked: true });
    }
  });

  test(`any other can be saved as ever (${kind})`, async t => {
    const world = start(t), page = await world.open();
    await page.made.addDrawn(A, made(PLAIN));
    if (world.app) world.app.answers.save_as_file = () => 'saved';
    assert.deepEqual([page.made.isFromIcon(A), page.made.canSave(A)], [false, true]);
    const { refused, saved, text } = await page.made.saveFile(A);
    assert.deepEqual([refused, saved, text], world.app ? [undefined, true, undefined] : [undefined, undefined, world.text(A)]);
    // (Nor does another version's field say that it is one.)
    await page.host.save(B, textOf(B, PLAIN, { by: 2, look: 'icon' }), 0);
    assert.deepEqual([page.made.isFromIcon(B), page.made.canSave(B), page.made.get(B).locked], [false, true, true]);
    assert.deepEqual([page.made.isFromIcon('bit'), page.made.isFromIcon('my-00000000zzzz')], [false, false]);
    assert.equal((await page.made.saveFile('my-00000000zzzz')).refused.code, 'gone');
  });
}

// ---------- the card ----------
test('its card says so in the place of the button; where the page can save no files, there is neither', async t => {
  const world = HOSTS.preview(t), page = await world.open(), m = menuOn(t, page), without = menuOn(t, { ...page, made: { ...page.made, canSave: undefined } });
  await page.made.addDrawn(A, made(ICON));
  await page.made.addDrawn(B, made(PLAIN));
  const says = card => [...nodesIn(card)].filter(({ tag, textContent }) => tag === 'p' && textContent === words('made.saveIcon')).length;
  const seen = card => [says(card), !!control(card, 'made:save'), !!control(card, 'made:delete')];
  assert.deepEqual([m.card(A), m.card(B), without.card(A), without.card(B)].map(card => card.textContent.includes(words('made.saveHolds'))), [false, true, false, false]);
  assert.deepEqual([m.card(A), m.card(B), without.card(A), without.card(B)].map(seen), [[1, false, true], [0, true, true], [0, false, true], [0, false, true]]);
});

// ---------- names ----------
const LONG = 'Visual Studio Code - Insiders', FAMILY = '\u{1F468}‍\u{1F469}‍\u{1F467}‍\u{1F466}', FLAG = '\u{1F1E9}\u{1F1EA}';
const HUGE = `x${'\u0301'.repeat(383)}`, OWN = words('made.myDrawing');   // HUGE: one character that takes all the room a name has

test('a number comes after as much of a name as leaves room for it, cut between characters', () => {
  assert.deepEqual([numbered('Safari', 2), numbered('Safari', 1234)], ['Safari 2', 'Safari 1234']);
  assert.equal(numbered(LONG, 2), 'Visual Studio Code - I 2');
  assert.equal(numbered(LONG, 10), 'Visual Studio Code - 10');
  assert.equal(numbered(FAMILY.repeat(30), 2), `${FAMILY.repeat(22)} 2`);
  assert.equal(numbered(`${'a'.repeat(21)}${FLAG.repeat(3)}`, 2), `${'a'.repeat(21)}${FLAG} 2`);
  assert.deepEqual([numbered('', 2), numbered('\u200b', 2)], ['', '']);
  for (const text of [LONG, FAMILY.repeat(30), FLAG.repeat(30), LONGEST_NAME, 'é'.repeat(40), 'ก็'.repeat(40), 'नमस्ते '.repeat(9), '東京'.repeat(20), 'مرحبا '.repeat(9), `x${'\u0301'.repeat(300)}y`]) for (const n of [2, 10, 100]) {
    const name = numbered(text, n);
    assert.ok(name.endsWith(` ${n}`), text);
    assert.equal(cleanName(name), name, text);
  }
  assert.equal(numbered(HUGE, 2), '');
});

test('three of one app have three names, and none of the files is locked', async t => {
  const page = await HOSTS.preview(t).open(), { freeName } = page.made;
  for (const [text, all] of [[LONG, ['Visual Studio Code - Ins', 'Visual Studio Code - I 2', 'Visual Studio Code - I 3']], ['Safari', ['Safari', 'Safari 2', 'Safari 3']], ['a'.repeat(24), ['a'.repeat(24), `${'a'.repeat(22)} 2`, `${'a'.repeat(22)} 3`]],
    [HUGE, [HUGE, `${OWN} 2`, `${OWN} 3`]], ['\u200b\n', [OWN, `${OWN} 4`, `${OWN} 5`]]]) {
    const names = [];
    for (const _ of all) {
      const id = newMadeId(), name = freeName(text), answer = await page.made.addDrawn(id, made(ICON, name));
      assert.ok(answer.id && !page.made.get(id).locked, name);
      assert.equal(cleanName(name), name);
      assert.equal(page.made.nameOf(id), name, 'it is kept as it was asked for');
      names.push(name);
    }
    assert.deepEqual(names, all);
  }
});

test('ten of a long name, and one that is still on its way', async t => {
  const page = await HOSTS.preview(t).open(), names = new Set();
  for (let n = 1; n <= 11; n++) { const name = page.made.freeName(LONG); names.add(name); await page.made.addDrawn(newMadeId(), made(ICON, name)); }
  assert.equal(names.size, 11);
  assert.ok(names.has('Visual Studio Code - 10') && names.has('Visual Studio Code - 11'));
  const adds = page.made.addDrawn(newMadeId(), made(ICON, 'Safari'));
  await Promise.resolve().then(() => {});
  while (page.made.freeName('Safari') === 'Safari') await new Promise(done => setImmediate(done));
  assert.equal(page.made.freeName('Safari'), 'Safari 2');
  await quietly(() => adds);
});
