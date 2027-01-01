// The question before a file is opened that this app made, or somebody else for it: which files it comes for, that nothing is read, shown or kept
// before "Open", and "Don't show again" (ui/made.js). With real drops and files that are chosen: tools/check-menu.mjs made.
//   node --test tools/made-trust.test.mjs
import { nodesIn } from './lib/remembered-page.mjs';           // (first: what follows needs a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { file, menuOn, words } from './lib/menu-on.mjs';
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { checked } from './lib/hard-skin.mjs';
import { tabs } from './lib/two-pages.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { setLessFlashing } from '../engine/less-flashing.js';
import { withId, writeMade } from '../engine/made-file.js';
import { OPENED } from '../engine/opened.js';
import { writeAnimation, writeBlock, writeColor, writeHat, writeSkin } from '../engine/own-file.js';
import { encodePng } from '../maker/skin/index.js';

const saved = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')), DRAWN = saved('./maker/saved-free-1.json'), BLOCK = saved('./blocks/stripe.json');
const PNG = await encodePng(TEST_SKINS.keeper.draw());
const idOf = n => `my-${String(n).padStart(12, '0')}`, ASK = 'files.ask', SECRET = 'Zanzibar';
const HAT = { colors: { a: '#ffdc3c', b: '#ff5f9e' }, rows: ['..bbb..', '..aaa..', '.aaaaa.', 'aaaaaaa'] };
const companion = (id, name = SECRET) => withId(writeMade({ design: { ...DRAWN.design, name }, source: DRAWN.source }), id);
const FILES = {
  companion: id => companion(id),
  skin: id => writeSkin({ ...SKIN, skin: { ...SKIN.skin, id, name: SECRET } }),
  animation: id => writeAnimation({ ...ANIMATION, play: { ...ANIMATION.play, id, name: SECRET } }),
  hat: id => writeHat({ for: 'everyone', hat: { id, name: SECRET, ...HAT } }),
  color: id => writeColor({ color: { id, name: SECRET, colors: ['#ff6fa8'] } }),
  block: id => writeBlock({ block: { ...BLOCK.block, id, name: SECRET } }),
};

async function open(t, { world = tabs(), kept = {}, ...more } = {}) {
  const page = await world.open();
  for (const [key, value] of Object.entries(kept)) page.runtime.setPreference(key, value);
  const menu = menuOn(t, { made: page.made, runtime: page.runtime, isAsked: true, ...more });
  return Object.assign(menu, { page, world, text: menu.page, questions: () => [menu.asked()].filter(Boolean) });
}
const box = row => [...nodesIn(row.node)].find(({ attributes }) => attributes?.role === 'checkbox'), isTicked = row => box(row).attributes['aria-checked'];
const all = m => [...m.world.values];

for (const [kind, text] of Object.entries(FILES)) {
  test(`${kind}: somebody is asked first, and nothing of the file is read, shown or kept until they say Open; Cancel leaves all as it was`, async t => {
    const m = await open(t), id = idOf(1), whole = text(id), given = file('something.json', whole), was = all(m), read = [];
    const { slice } = given;
    given.slice = (from, to) => { read.push(to); return slice.call(given, from, to); };
    await m.take(given);
    const row = m.asked();
    assert.deepEqual([m.rows(), m.shown, m.went], [[], [], []], 'it stands over whatever page is open, and nothing of it on “Make your own”');
    assert.equal(row.says, `${words('made.take.trust')} ${words('made.take.trustWhy')}`);
    assert.deepEqual([row.file, row.buttons.filter(Boolean)], ['something.json', ['Open', 'Cancel']]);
    assert.equal(isTicked(row), 'false', 'never ticked beforehand');
    assert.ok(!m.page.asked.length && read.every(most => most <= 64), 'no more is read than says what it is');
    for (const said of [m.text(), m.said()]) assert.ok(!said.includes(SECRET), said);
    const { attributes: its } = row.node, { cancel } = m.menu.asked();
    assert.deepEqual([its.role, its['aria-modal'], its['aria-label']], ['dialog', 'true', words('made.take.trust')]);
    assert.equal([...nodesIn(row.node)].find(({ attributes }) => attributes?.['data-focus'] === cancel).textContent, 'Cancel', 'where the keyboard begins, and what Escape presses');
    await m.press(row, 'Cancel');
    assert.deepEqual([m.asked(), m.rows(), all(m), m.page.runtime.getPreference(OPENED, null), m.page.runtime.getPreference(ASK, null)], [null, [], was, null, null]);
    await m.take(given);
    await m.press(m.asked(), 'Open');
    assert.equal(m.world.text(id) ?? m.world.text(m.world.ids()[0]), whole, 'opened, to the letter');
    assert.equal(m.questions().length, 0);
  });
}

test('ten files at once: one question for all of them, and a picture among them comes in at once', async t => {
  const m = await open(t), some = Array.from({ length: 9 }, (_, n) => file(`${n}.json`, FILES.skin(idOf(n + 1))));
  await m.take(...some.slice(0, 4), file('keeper.png', PNG), ...some.slice(4));
  assert.equal(m.world.ids().length, 1, 'the picture');
  assert.equal(m.questions().length, 1);
  assert.equal(m.questions()[0].file, some.map(({ name }) => name).join(', '), 'all the others');
  await m.press(m.questions()[0], 'Open');
  assert.equal(m.world.ids().length, 10);
  assert.deepEqual([m.questions().length, m.rows().length], [0, 10], 'what came of each stands in its place, below the picture');
});

test('one whose first bytes cannot be read is asked about like any other, and an app that is a folder comes as before', async t => {
  const m = await open(t, { named: async name => (name === 'Notes.app' ? { name: 'Notes' } : null) }), given = file('one.json', FILES.skin(idOf(1))), { slice } = given;
  let tries = 0;
  given.slice = (...range) => (++tries === 1 ? { arrayBuffer: async () => { throw new Error('It is in use.'); } } : slice.apply(given, range));
  await m.take(given);
  assert.deepEqual([m.questions().length, m.world.ids()], [1, []]);
  await m.press(m.questions()[0], 'Open');
  assert.deepEqual([m.questions().length, m.world.ids()], [0, [idOf(1)]]);
  const folder = file('Notes.app', '');
  folder.slice = () => ({ arrayBuffer: async () => { throw new Error('It is a folder.'); } });
  await m.take(folder);
  assert.deepEqual([m.questions().length, m.shown.at(-1)], [0, 'apps: Notes']);
});

test('files that come while it is asked belong to the same question', async t => {
  const m = await open(t);
  await m.take(file('one.json', FILES.skin(idOf(1))));
  await m.take(file('two.json', FILES.animation(idOf(2))));
  const row = m.asked();
  assert.equal(row.file, 'one.json, two.json');
  await Promise.all([m.press(row, 'Open'), m.press(row, 'Open')]);
  assert.deepEqual(m.world.ids().sort(), [idOf(1), idOf(2)], 'and pressed twice it opens them once');
});

test('files that still wait for an answer are named, so that a window that closes can say which', async t => {
  const m = await open(t), broken = file('late.png', PNG);
  broken.slice = () => ({ arrayBuffer: async () => { throw new Error('It is gone.'); } });
  assert.deepEqual(m.menu.unopened(), []);
  await m.take(file('one.json', FILES.skin(idOf(1))), file('keeper.png', PNG), broken);
  assert.deepEqual(m.menu.unopened(), ['one.json', 'late.png'], 'not the picture that is there already');
  await m.press(m.questions()[0], 'Cancel');
  assert.deepEqual(m.menu.unopened(), []);
  await m.take(file('two.json', FILES.skin(idOf(2))));
  assert.deepEqual(m.menu.unopened(), ['two.json']);
  const opens = m.press(m.questions()[0], 'Open');
  assert.deepEqual(m.menu.unopened(), [], 'from now on finish() waits for it');
  await opens;
  assert.deepEqual(m.menu.unopened(), []);
});

test('it comes with Less flashing on as well as off', async t => {
  t.after(() => setLessFlashing(false));
  setLessFlashing(true);
  const m = await open(t);
  await m.take(file('one.json', FILES.animation(idOf(1))));
  assert.equal(m.questions().length, 1);
});

test('“Don’t show again” counts with “Open”, for every window and after a restart, and not with “Cancel”', async t => {
  const m = await open(t), take = n => m.take(file(`${n}.json`, FILES.skin(idOf(n))));
  await take(1);
  box(m.questions()[0]).click();
  assert.equal(isTicked(m.questions()[0]), 'true');
  await m.press(m.questions()[0], 'Cancel');
  await take(1);
  assert.deepEqual([m.questions().length, isTicked(m.questions()[0])], [1, 'false'], 'the next time it is asked, and nothing is ticked');
  box(m.questions()[0]).click();
  box(m.questions()[0]).click();
  await m.press(m.questions()[0], 'Open');
  await take(2);
  assert.equal(m.questions().length, 1, 'ticked and unticked: it comes again');
  box(m.questions()[0]).click();
  await m.press(m.questions()[0], 'Open');
  await take(3);
  assert.deepEqual([m.questions().length, m.world.text(idOf(3))], [0, FILES.skin(idOf(3))], 'opened without a question');
  const other = await open(t, { world: m.world, kept: { [ASK]: m.page.runtime.getPreference(ASK) } });      // (another window, or this one after a restart: it has what was kept)
  await other.take(file('4.json', FILES.skin(idOf(4))));
  assert.deepEqual([other.questions().length, m.world.text(idOf(4))], [0, FILES.skin(idOf(4))]);
});

// (Its pictures are never drawn here.)
const FLASHES = (id, ms = 80) => writeAnimation({ ...ANIMATION, colors: { ...ANIMATION.colors, a: '#ffffff', k: '#000000', b: '#ffffff' }, play: { ...ANIMATION.play, id, name: 'Blitz', times: 8,
  pictures: ['a', 'k'].map(letter => ({ art: ANIMATION.play.pictures[0].art.map(row => row.replace(/[a-z]/g, letter)), ms })) } });

test('one that flashes a lot is named once it is open, with “Delete” beside it, also when nobody is asked any more', async t => {
  for (const kept of [{}, { [ASK]: 'false' }]) {
    const m = await open(t, { kept }), flashes = words('made.take.flashes');
    await m.take(file('blitz.json', FLASHES(idOf(1))), file('calm.json', FILES.animation(idOf(2))));
    assert.equal(m.questions().length, kept[ASK] ? 0 : 1);
    if (!kept[ASK]) {
      assert.ok(!m.text().includes(flashes), 'nothing is said about it before that');
      await m.press(m.questions()[0], 'Open');
    }
    const [blitz, calm] = m.rows();
    assert.ok(blitz.says.endsWith(` ${flashes}`) && !calm.says.includes(flashes), `${blitz.says} / ${calm.says}`);
    assert.ok(m.said().includes(flashes));
    assert.deepEqual([blitz.buttons.filter(Boolean), calm.buttons.filter(Boolean)], [['Delete'], []]);
    await m.press(blitz, 'Delete');
    assert.deepEqual([m.world.ids(), m.rows().map(row => row.file)], [[idOf(2)], ['calm.json']]);
  }
});

test('a player skin that is a check all over comes in without a question and is named, with “Delete” beside it', async t => {
  const m = await open(t), canFlash = words('made.take.canFlash');
  await m.take(file('check.png', await encodePng(checked('check'))), file('keeper.png', PNG));
  assert.equal(m.questions().length, 0);
  const [check, keeper] = m.rows();
  assert.ok(check.says.endsWith(` ${canFlash}`) && !keeper.says.includes(canFlash), `${check.says} / ${keeper.says}`);
  assert.ok(m.said().includes(canFlash) && !m.text().includes(words('made.take.flashes')));
  assert.ok(check.buttons.includes('Delete') && !keeper.buttons.includes('Delete'));
  await m.press(check, 'Delete');
  assert.deepEqual(m.world.ids().map(id => m.page.nameOf(id)), ['keeper'], 'only the other one is left');
});

test('more files than it takes at once: that is no reason either to leave the page that is open before they may be opened', async t => {
  const m = await open(t);
  await m.take(...Array.from({ length: 11 }, (_, i) => file(`${i}.json`, FILES.skin(idOf(i + 1)))));
  assert.deepEqual([m.menu.unopened().length, m.world.ids(), m.shown], [10, [], []]);
  await m.press(m.questions()[0], 'Cancel');
  assert.deepEqual([m.questions().length, m.shown], [0, []]);
});

test('no question before a player skin, an app, or a file that nobody made here', async t => {
  const m = await open(t, { named: async name => (name === 'Notes.lnk' ? { name: 'Notes' } : null) });
  await m.take(file('keeper.png', PNG));
  assert.equal(m.world.ids().length, 1);
  await m.take(file('Notes.lnk', new Uint8Array([0x4C, 0, 0, 0, 1])));
  assert.equal(m.shown.at(-1), 'apps: Notes');
  for (const text of ['', 'nothing', '[1]', '<svg/>']) {
    await m.take(file('other.txt', text));
    assert.deepEqual([m.questions().length, m.rows().length], [0, 1], `${text}: it is only refused, as always`);
  }
  // (However it begins, with the mark that some editors write first, or with room before it.)
  for (const before of ['\uFEFF', '\n  ', ' '.repeat(200)]) {
    await m.take(file('one.json', before + FILES.skin(idOf(1))));
    assert.equal(m.questions().length, 1);
    await m.press(m.questions()[0], 'Cancel');
  }
});
