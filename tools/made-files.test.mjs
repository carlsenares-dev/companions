// Files that somebody gives the menu, and the one it gives back: what a file is, the question what to do when something
// has its place, what Replace does, and "Save as a file". The menu on a page that is only remembered, with the
// real maker/companions.js and browser tabs (tools/lib/two-pages.mjs). What is seen: tools/check-menu.mjs made.
// node --test tools/made-files.test.mjs
import { control, nodesIn, tick } from './lib/remembered-page.mjs';   // (first: what follows needs a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { file, menuOn, words } from './lib/menu-on.mjs';
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { keptApp } from './lib/kept-app.mjs';
import { tabs } from './lib/two-pages.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { MAX_FILE, readDraft, withId, writeDraft, writeMade } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { createDrafts } from '../maker/drafts.js';
import { encodePng } from '../maker/skin/index.js';

const saved = path => readFileSync(new URL(path, import.meta.url), 'utf8').trim();
const DRAWN = JSON.parse(saved('./maker/saved-free-1.json')), PNG = await encodePng(TEST_SKINS.keeper.draw());
const A = 'my-000000000001', B = 'my-000000000002', C = 'my-000000000003';
const LETTER = Object.keys(DRAWN.design.body.palette)[0], COLORS = { 'One.': '#101010', 'Two.': '#202020' };
// which: what tells two versions of it apart, a color.
const companion = (id, name = 'Nova', which = 'One.') => writeMade({ design: { ...DRAWN.design, id, name, body: { ...DRAWN.design.body, palette: { ...DRAWN.design.body.palette, [LETTER]: COLORS[which] } } }, source: DRAWN.source });
const skin = (id, name = 'Sunset') => writeSkin({ ...SKIN, skin: { ...SKIN.skin, id, name } });
const animation = (id, name = 'Wave') => writeAnimation({ ...ANIMATION, play: { ...ANIMATION.play, id, name } });
const more = text => text.replace(/\}$/, ',"later":1}');      // (something this version doesn't know)
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };

const gone = () => { throw new DOMException('no', 'NotFoundError'); }, folder = name => ({ name, slice: () => ({ arrayBuffer: async () => gone() }) });

// The menu on a page of this world, with the drawings somebody still works on. other: what differs in the menu's `made`.
// named: with it the menu knows the apps (lib/menu-on.mjs).
async function open(t, world = tabs(), other = {}, named = null) {
  const page = await world.open(), drafts = createDrafts({ host: page.host, made: page.made }), { remove, restore, deleted, restoreDeleted } = drafts;
  await drafts.ready;
  t.after(drafts.stop);
  return Object.assign(menuOn(t, { made: { ...page.made, remove, restore, deleted, restoreDeleted, ...other }, runtime: page.runtime, named }), { world, page, drafts, text: world.text, isOn: page.isOn });
}

// ---------- what a file is ----------
test('its first bytes say what a file is, whatever it is called', async t => {
  const m = await open(t);
  await m.take(file('nova.json', PNG));
  const [mine] = m.page.files.all();
  assert.equal(m.page.runtime.inspect.all[mine].design.plan, 'player', 'a picture');
  await m.take(file('skin.png', companion(A)));
  assert.deepEqual([m.text(A), m.isOn(A), m.shown], [companion(A), true, [mine, A]], 'to the letter, and on to its page');
  assert.equal(m.said(), words('made.added', { name: 'Nova' }));
  assert.deepEqual(m.rows(), []);
});

test('files that are cut off, empty, too long, a folder or something else: each says so, and nothing is kept', async t => {
  const m = await open(t), latin = Uint8Array.from('{"format":"companion","n":"\xe9"}', ch => ch.charCodeAt(0));
  const no = [
    ['half.png', PNG.slice(0, 200), 'made.no.damaged'], ['name-only.png', PNG.slice(0, 8), 'made.no.damaged'],
    ['half.json', companion(A).slice(0, -20), 'made.take.no.damaged'], ['empty.json', '', 'made.take.no.damaged'], ['notes.txt', 'Hello', 'made.take.no.damaged'],
    ['latin.json', latin, 'made.take.no.damaged'], ['draft.json', writeDraft({ source: DRAWN.source }), 'made.problemNewer'],
    ['long.json', companion(A) + ' '.repeat(MAX_FILE), 'made.take.no.too-big'], ['long-é.json', '"' + 'é'.repeat(MAX_FILE), 'made.take.no.too-big'],
    ['photo.jpg', Uint8Array.of(0xff, 0xd8, 0xff, 0xe0), 'made.take.no.damaged'],
  ];
  await m.take(...no.map(([name, part]) => file(name, part)));
  assert.deepEqual(m.rows().map(({ file: name, says }) => [name, says]), no.map(([name, , why]) => [name, words(why)]));
  await m.take(folder('folder'));
  assert.deepEqual(m.rows().map(({ file: name, says }) => [name, says]), [['folder', words('made.no.unreadable')]]);
  assert.deepEqual([m.world.ids(), m.shown.at(-1)], [[], 'make']);
});

test('no more of a file is read than can be of use', async t => {
  const m = await open(t);
  const film = first => { let read = 0; return { name: 'film', size: 3e9, get read() { return read; }, slice: (from, to) => ({ arrayBuffer: async () => { read = Math.max(read, to - from); const bytes = new Uint8Array(to - from); bytes.set(first); return bytes.buffer; } }) }; };
  const picture = film(PNG.slice(0, 8)), other = film([]);
  await quietly(() => m.take(picture, other));
  assert.deepEqual([picture.read, other.read], [m.page.made.maxBytes + 1, MAX_FILE + 1]);
  assert.deepEqual(m.rows().map(({ says }) => says), [words('made.no.too-big'), words('made.take.no.too-big')]);
});

test('a skin and an animation say that they are kept, also after a companion that came with them was shown', async t => {
  const m = await open(t);
  await m.take(file('sunset.json', skin(B)), file('wave.json', animation(C)));
  assert.deepEqual(m.rows().map(({ says, buttons }) => [says, buttons]), [[words('made.take.keptSkin', { name: 'Sunset' }), []], [words('made.take.keptAnimation', { name: 'Wave' }), []]]);
  assert.deepEqual([m.shown, m.said()], [['make'], 'The skin Sunset is kept. The animation Wave is kept.']);
  m.menu.startOver();
  assert.deepEqual(m.rows(), [], 'this page was opened anew');
  await m.take(file('sunset.json', skin(B)), file('nova.json', companion(A)));
  assert.deepEqual([m.shown.at(-1), m.rows().map(({ says }) => says)], [A, [words('made.take.here', { name: 'Sunset' })]]);
  m.menu.startOver();
  assert.equal(m.rows().length, 1, 'it was not seen yet');
  m.menu.startOver();
  assert.equal(m.rows().length, 0);
});

test('one that is here already: on to its page, which says so', async t => {
  const m = await open(t);
  await m.take(file('nova.json', companion(A)));
  await m.take(file('nova.json', companion(A)));
  assert.deepEqual([m.shown, m.said()], [[A, A], words('made.take.here', { name: 'Nova' })]);
  assert.ok(m.card(A).textContent.includes(words('made.take.here', { name: 'Nova' })));
  m.menu.left();
  assert.ok(!m.card(A).textContent.includes(words('made.take.here', { name: 'Nova' })));
});

// ---------- apps ----------
// (On a Mac an app is a folder, elsewhere a file that leads to it.)
const BARROW = { id: 'a1', name: 'Barrow', category: null }, LANTERN = { id: 'a2', name: 'Lantern', category: null };
function apps() {
  const asked = [];
  return { asked, named: async name => { asked.push(name); return { 'Barrow.app': BARROW, 'Barrow.lnk': BARROW, 'Lantern.app': LANTERN }[name] ?? null; } };
}

test('an app that is dropped alone: on to the page with that app, and nothing else is said', async t => {
  const { named, asked } = apps(), m = await open(t, tabs(), {}, named);
  await m.take(folder('Barrow.app'));
  await m.take(file('Barrow.lnk', Uint8Array.of(0x4C, 0, 0, 0, 1, 0x14, 2, 0, 0xff)));
  assert.deepEqual([m.shown, asked, m.rows(), m.said(), m.world.ids()], [['apps: Barrow', 'apps: Barrow'], ['Barrow.app', 'Barrow.lnk'], [], '', []]);
  await m.take(folder('Other'));
  assert.deepEqual([m.shown.at(-1), m.rows().map(({ says }) => says)], ['make', [words('made.no.unreadable')]], 'any other folder is refused as always');
});

test('apps among other files are rows with a button of their own, which stay until they are picked or closed', async t => {
  const { named } = apps(), m = await open(t, tabs(), {}, named), pick = words('apps.pickThis'), cancel = words('made.take.cancel');
  const is = name => words('apps.dropped', { name });
  await m.take(file('nova.json', companion(A)), folder('Barrow.app'), folder('Other'));
  assert.deepEqual(m.rows().map(({ file: name, says, buttons }) => [name, says, buttons]), [
    ['nova.json', words('made.added', { name: 'Nova' }), [words('made.openPage')]], ['Barrow.app', is('Barrow'), [pick, cancel]], ['Other', words('made.no.unreadable'), []]]);
  const key = m.rows()[1].node.attributes['data-focus'];
  assert.deepEqual([m.shown, m.went.at(-1)], [['make'], `${key}:first`], 'no other page opens over the question');
  assert.equal(m.said(), `${words('made.added', { name: 'Nova' })}. Other: ${words('made.no.unreadable')} ${is('Barrow')}`);
  await m.take(folder('Lantern.app'), file('ada.json', companion(B, 'Ada')));
  assert.deepEqual([m.rows().map(one => one.file), m.shown.at(-1)], [['Barrow.app', 'Lantern.app', 'ada.json'], 'make'], 'it is still open when more files come');
  await m.press(m.rows()[1], cancel);
  assert.deepEqual(m.rows().map(one => one.file), ['Barrow.app', 'ada.json']);
  await m.press(m.rows()[0], pick);
  assert.deepEqual([m.shown.at(-1), m.rows().map(one => one.file)], ['apps: Barrow', ['ada.json']]);
});

test('a picture is never asked about, whatever it is called, nor a file that came in', async t => {
  const { named, asked } = apps(), m = await open(t, tabs(), {}, named);
  await m.take(file('Barrow.app', PNG));
  await m.take(file('Barrow.app', PNG.slice(0, 200)));
  await m.take(file('Barrow.app', companion(A)));
  assert.deepEqual([asked, m.world.ids().length], [[], 2]);
});

test('a host that can not say whose file it is, or never does: refused as always, and the next file gets its turn', async t => {
  const m = await open(t, tabs(), {}, async () => gone()), n = await open(t, tabs(), {}, () => new Promise(() => {}));
  await m.take(folder('Barrow.app'));
  assert.deepEqual(m.rows().map(({ says }) => says), [words('made.no.unreadable')]);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const done = n.take(folder('Barrow.app'), file('nova.json', companion(A)));
  await tick();
  assert.deepEqual([n.world.ids(), n.menu.unsaved()], [[], true]);
  t.mock.timers.tick(5000);
  await done;
  assert.deepEqual([n.rows().map(({ file: name }) => name), n.world.ids()], [['Barrow.app', 'nova.json'], [A]]);
});

// ---------- the question ----------
test('the question says what is there and what the file has, with the buttons that fit', async t => {
  const world = tabs(), m = await open(t, world), keep = words('made.take.keepBoth'), cancel = words('made.take.cancel'), D = 'my-000000000004', E = 'my-000000000005';
  world.write(A, companion(A, 'Nova'));
  world.write(B, more(companion(B, 'Ada')));
  world.write(C, '{"format":"companion","version":9}');
  world.write(D, skin(D));
  world.write(E, animation(E));
  await world.heard();
  await quietly(() => m.take(file('a.json', companion(A, 'Nova', 'Two.')), file('b.json', companion(A, 'Kim')), file('c.json', skin(A)), file('d.json', companion(B)), file('e.json', companion(C)),
    file('f.json', skin(D, 'Dusk')), file('g.json', companion(E))));
  const nova = words('made.take.ask', { was: 'Nova' }), replace = words('made.take.replace', { was: 'Nova' });
  assert.deepEqual(m.rows().map(({ says, buttons }) => [says, buttons]), [
    [nova, [keep, replace, cancel]],
    [`${nova} ${words('made.take.askName', { name: 'Kim' })}`, [keep, replace, cancel]],
    [words('made.take.askOther', { was: 'Nova', name: 'Sunset' }), [keep, replace, cancel]],
    [words('made.take.askBoth', { was: 'Ada' }), [keep, cancel]],
    [words('made.take.askNewer'), [keep, cancel]],
    // A skin or an animation can't be deleted from here yet: no word about that.
    [`${words('made.take.ask', { was: 'Sunset' })} ${words('made.take.askName', { name: 'Dusk' })}`, [keep, cancel]],
    [words('made.take.askOther', { was: 'Wave', name: 'Nova' }), [keep, cancel]],
  ]);
  assert.deepEqual([world.text(A), world.text(B)], [companion(A), more(companion(B, 'Ada'))], 'nothing was done');
  assert.ok(m.said().startsWith(`a.json: ${nova}`));
});

test('the focus goes to the first button of the only question, to the first row when there are more, and on from there', async t => {
  const m = await open(t);
  await m.take(file('nova.json', companion(A)), file('ada.json', companion(B, 'Ada')));
  await m.take(file('nova.json', companion(A, 'Nova', 'Two.')));
  const [row] = m.rows(), first = [...nodesIn(row.node)].find(node => node.tag === 'button').attributes['data-focus'];
  assert.equal(m.went.at(-1), first);
  await m.take(file('ada.json', companion(B, 'Ada', 'Two.')));
  assert.deepEqual([m.rows().map(one => one.file), m.went.at(-1)], [['nova.json', 'ada.json'], row.node.attributes['data-focus']], 'the older question is still there, and comes first');
  assert.equal(new Set(m.rows().flatMap(({ node }) => [...nodesIn(node)].map(one => one.attributes?.['data-focus']).filter(Boolean))).size, 8, 'each has keys of its own, so the focus never moves to another question\'s button');
  await m.press(m.rows()[0], words('made.take.cancel'));
  assert.deepEqual([m.rows().map(one => one.file), m.went.at(-1)], [['ada.json'], `${m.rows()[0].node.attributes['data-focus']}:first`]);
  await m.press(m.rows()[0], words('made.take.cancel'));
  assert.deepEqual([m.rows(), m.went.at(-1), m.text(A), m.text(B)], [[], 'made:choose', companion(A), companion(B, 'Ada')]);
});

test('a question holds up nothing: the others are there, and what is answered leads on when nothing is open', async t => {
  const m = await open(t);
  await m.take(file('nova.json', companion(A)));
  await m.take(file('two.json', companion(A, 'Nova', 'Two.')), file('ada.json', companion(B, 'Ada')), file('no.json', '{'));
  assert.deepEqual([m.rows().map(one => one.file), m.isOn(B)], [['two.json', 'ada.json', 'no.json'], true], 'in their order');
  await m.press(m.rows()[0], words('made.take.keepBoth'));
  const copy = m.page.files.all().find(id => ![A, B].includes(id));
  assert.deepEqual([m.text(A), m.text(copy)], [companion(A), companion(copy, 'Nova', 'Two.')]);
  assert.equal(m.rows()[0].says, words('made.added', { name: 'Nova' }));
  assert.equal(m.shown.at(-1), 'make', 'one that can\'t be used is still to be read');
});

test('pressed twice counts once, and the buttons are off while it works', async t => {
  const wait = Promise.withResolvers(), asked = [];
  let isSlow = false;
  const m = await open(t, tabs({ wait: async (page, name, when) => { if (isSlow && when === 'asked') { asked.push(name); await wait.promise; } } }));
  await m.take(file('nova.json', companion(A)));
  await m.take(file('two.json', companion(A, 'Nova', 'Two.')));
  isSlow = true;
  const [{ node }] = m.rows(), button = [...nodesIn(node)].find(one => one.textContent === 'Replace Nova' && one.tag === 'button');
  button.click();
  button.click();
  await tick();
  const buttons = [...nodesIn(m.rows()[0].node)].filter(one => one.tag === 'button');
  assert.deepEqual(buttons.map(one => one.attributes['aria-disabled']), ['true', 'true', 'true']);
  for (const one of buttons) one.click();
  wait.resolve();
  await m.menu.finish();
  assert.deepEqual([asked, m.world.ids().length, m.text(A), m.rows().length], [['save', 'setOnScreen', 'remove'], 1, null, 1]);
});

test('one with a name full of markup and one that turns the writing stay plain words', async t => {
  const m = await open(t);
  await m.take(file('nova.json', companion(A, '<b>No & va</b>')));
  await m.take(file('<img src=x>.json', companion(A, '<b>No & va</b>', 'Two.')));
  assert.ok(m.rows()[0].text.includes('<img src=x>.json') && m.rows()[0].text.includes('You have <b>No & va</b> already.'));
});

// ---------- Replace ----------
const replaced = (name, ...more) => [words('made.take.replaced', { name }), ...more].join(' '), inBin = words('made.take.inBin');
const besides = m => m.page.files.all().filter(id => id !== A);
// There is a Nova, a file has another version of it, and Replace is pressed.
async function replace(m, text = companion(A, 'Nova', 'Two.')) {
  if (m.text(A) === null) await m.take(file('nova.json', companion(A)));
  await m.take(file('two.json', text));
  await m.press(m.rows().at(-1), 'Replace Nova');
  await tick();
}

test('Replace: the new one is here, the old one went as with Delete, with its unfinished drawing, and comes back with either button', async t => {
  for (const way of ['Undo in the list', 'Recently deleted']) {
    const m = await open(t), before = companion(A), source = { ...DRAWN.source, colors: { ...DRAWN.source.colors, [Object.keys(DRAWN.source.colors)[0]]: '#123456' } };
    await m.take(file('nova.json', before));
    await m.drafts.open(A);
    m.drafts.keep(A, source, null);
    await m.drafts.flush();
    await replace(m);
    const [now] = besides(m), [row] = m.rows();
    assert.deepEqual([m.world.ids(), m.text(now), m.isOn(now)], [[now], companion(now, 'Nova', 'Two.'), true]);
    assert.deepEqual([row.says, row.buttons], [replaced('Nova', inBin), [words('made.openPage')]]);
    assert.deepEqual([m.shown.at(-1), m.went.at(-1), m.said()], ['make', row.node.attributes['data-focus'], replaced('Nova')], 'the page stays, and it is said');
    assert.equal(m.drafts.all().length, 0);
    await m.press(row, words('made.openPage'));
    assert.equal(m.shown.at(-1), now);
    const [gone] = m.menu.deletedRows(), [listed] = m.deleted();
    assert.deepEqual([gone.id, listed.name], [A, 'Nova']);
    if (way === 'Undo in the list') { gone.button.click(); await m.menu.finish(); } else await m.press(listed, words('made.bin.back'));
    assert.deepEqual([m.text(A), m.text(now), m.isOn(A), m.isOn(now)], [before, companion(now, 'Nova', 'Two.'), true, true], way);
    const [draft] = (await m.page.host.drafts.list()).files;
    assert.deepEqual([draft.id, readDraft(draft.text).source.colors], [A, source.colors]);
    await tick();
    assert.equal(m.rows()[0].says, replaced('Nova'), 'it is not in that list any more');
  }
});

test('the new one is set like the old one, as far as it has that, and on screen only if that was', async t => {
  const own = 'my-aaaaaaaaaaaa', chosen = { size: 2, activity: 'calm', does: { wave: false }, outfit: { head: 'crown', body: 'none' }, paint: {} };
  for (const [skinOf, wears, wasOn] of [[own, 'original', false], ['gold', 'gold', true]]) {
    const m = await open(t), { runtime } = m.page;
    await m.take(file('nova.json', companion(A)));
    runtime.setCompanion(A, { ...chosen, skin: skinOf, parachute: { color: skinOf, pattern: 'stripes' }, plays: { walk: own } });
    if (!wasOn) await m.page.made.setOnScreen(A, false);
    await replace(m);
    const [now] = besides(m);
    assert.deepEqual(runtime.getCompanion(now), { ...chosen, skin: wears, parachute: { color: skinOf === own ? 'match' : skinOf, pattern: 'stripes' }, plays: {} }, 'which animation it walks with is for the old one only');
    assert.deepEqual([m.isOn(now), m.rows()[0].says, m.card(now).textContent.includes(words('made.no.not-on-screen'))], [wasOn, replaced('Nova', inBin), false]);
    m.menu.deletedRows()[0].button.click();
    await m.menu.finish();
    assert.deepEqual([runtime.getCompanion(A).skin, m.isOn(A)], [skinOf, wasOn], 'and the old one is as it was');
  }
  // What was chosen can't be read: that keeps nobody from replacing it.
  const m = await open(t), errors = [];
  m.page.runtime.getCompanion = () => { throw new Error('no settings'); };
  const { error } = console;
  console.error = one => errors.push(one.message);
  try { await replace(m); } finally { console.error = error; }
  assert.deepEqual([m.text(A), m.rows()[0].says, errors], [null, replaced('Nova', inBin), ['no settings']]);
});

test('the file could not come in: nothing is deleted, and the row says why', async t => {
  const world = tabs(), m = await open(t, world);
  await m.take(file('nova.json', companion(A)));
  await m.take(file('two.json', companion(A, 'Nova', 'Two.')));
  world.fill(true);
  await quietly(() => m.press(m.rows()[0], 'Replace Nova'));
  assert.deepEqual([m.rows()[0].says, m.rows()[0].buttons, world.ids(), m.text(A), m.isOn(A), m.menu.deletedRows()], [words('made.no.write-failed'), [], [A], companion(A), true, []]);
  world.fill(false);
  m.page.runtime.refuses.add('Broken');
  await quietly(() => replace(m, companion(A, 'Broken')));
  assert.deepEqual([m.rows().at(-1).says, world.ids()], [words('made.take.no.not-shown'), [A]]);
  // With the most there may be, one has to go first.
  for (let n = 100; n < 149; n++) await m.page.made.takeIn(companion(`my-000000000${n}`));
  await replace(m);
  assert.deepEqual([m.rows().at(-1).says, world.ids().length, m.text(A)], [words('made.no.too-many'), 50, companion(A)]);
});

test('the old one could not be deleted: both are here, and the row says that and why', async t => {
  const world = tabs(), m = await open(t, world), { host } = m.page, { remove } = host;
  await m.take(file('nova.json', companion(A)));
  host.remove = async () => { throw { code: 'write-failed' }; };
  await quietly(() => replace(m));
  const [now] = besides(m);
  assert.deepEqual([m.text(A), m.text(now), m.isOn(A), m.menu.deletedRows()], [companion(A), companion(now, 'Nova', 'Two.'), true, []]);
  const says = `${words('made.take.notReplaced', { name: 'Nova' })} ${words('made.no.not-deleted')}`;
  assert.deepEqual([m.rows()[0].says, m.rows()[0].buttons, m.said(), m.shown.at(-1)], [says, [words('made.openPage')], says, 'make']);
  host.remove = remove;
});

test('somebody else changed or deleted the old one since the question: what is there now goes, and nothing is lost', async t => {
  for (const what of ['change', 'remove']) {
    const world = tabs(), m = await open(t, world), other = await world.open();
    await m.take(file('nova.json', companion(A)));
    await m.take(file('two.json', companion(A, 'Nova', 'Two.')));
    if (what === 'change') await other.made.change(A, { name: 'Ada' }); else await other.made.remove(A);
    await m.press(m.rows()[0], 'Replace Nova');
    await tick();
    const [now] = besides(m);
    assert.deepEqual([m.text(A), m.text(now), m.isOn(now)], [null, companion(now, 'Nova', 'Two.'), true], what);
    if (what === 'change') {
      m.menu.deletedRows()[0].button.click();
      await m.menu.finish();
      assert.equal(m.page.nameOf(A), 'Ada', 'as it was by then');
    } else assert.deepEqual([m.rows(), m.shown.at(-1), m.said()], [[], now, words('made.added', { name: 'Nova' })], 'just a new one');
  }
});

test('Replace works for a file with something this version does not know, and for one of another kind', async t => {
  for (const text of [more(companion(A, 'Kim')), skin(A), animation(A)]) {
    const m = await open(t);
    await replace(m, text);
    const [now] = m.world.ids();
    assert.deepEqual([m.world.ids().length, m.text(now), m.rows()[0].says], [1, withId(text, now), replaced('Nova', inBin)]);
    assert.deepEqual(m.rows()[0].buttons, m.page.made.isMade(now) ? [words('made.openPage')] : [], 'a skin has no page');
  }
});

test('a host without a list of the deleted ones: only the Undo, and no word of that list', async t => {
  const m = await open(t, tabs(), { deleted: undefined });
  await replace(m);
  assert.deepEqual([m.rows()[0].says, m.menu.deletedRows().map(({ id }) => id)], [replaced('Nova'), [A]]);
});

test('the page is opened anew while Replace works: what came of it is still said', async t => {
  const wait = Promise.withResolvers();
  let isSlow = false;
  const m = await open(t, tabs({ wait: async (page, name, when) => { if (isSlow && when === 'asked') await wait.promise; } }));
  await m.take(file('nova.json', companion(A)));
  await m.take(file('two.json', companion(A, 'Nova', 'Two.')));
  isSlow = true;
  const done = m.press(m.rows()[0], 'Replace Nova');
  m.menu.startOver();
  wait.resolve();
  await done;
  await tick();
  assert.equal(m.rows()[0]?.says, replaced('Nova', inBin));
  m.menu.startOver();
  assert.deepEqual(m.rows(), []);
});

test('a file whose companion was deleted here comes in as a new one, without a question, and the deleted one stays in the list', async t => {
  const m = await open(t);
  await m.take(file('nova.json', companion(A)));
  await m.press(m.card(A), words('made.delete'));
  await m.take(file('nova.json', companion(A)));
  const [now] = m.page.files.all();
  assert.deepEqual([now === A, m.text(now), m.shown.at(-1), m.rows()], [false, companion(now), now, []]);
  await m.load();
  await m.press(m.deleted()[0], words('made.bin.back'));
  assert.deepEqual(m.world.ids().sort(), [A, now].sort());
});

test('the host\'s list of the deleted ones isn\'t all of them: a file comes in as a new one, so none of those is lost', async t => {
  const world = tabs(), before = await world.open();
  await before.made.takeIn(companion(A));
  await before.made.remove(A);
  // Another page, which hasn't heard of that deletion.
  const m = await open(t, world), { deleted } = m.page.host;
  m.page.host.deleted = async () => ({ ...await deleted(), all: [], more: true });
  await m.take(file('nova.json', companion(A, 'Other', 'Two.')));
  const [now] = m.page.files.all();
  assert.deepEqual([now === A, m.text(now)], [false, companion(now, 'Other', 'Two.')]);
});

// ---------- "Save as a file" ----------
const canSave = card => control(card, 'made:save') !== null;
// What the page gives the browser to download, instead of a download.
function downloads(t) {
  const made = [], gone = [], { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = blob => { made.push(blob); return `blob:${made.length}`; };
  URL.revokeObjectURL = address => gone.push(address);
  t.after(() => Object.assign(URL, { createObjectURL, revokeObjectURL }));
  return { made, gone };
}

test('in a browser it is a download of exactly what is kept, under its name, and its address is let go', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const m = await open(t), { made, gone } = downloads(t), links = [], { append } = m.container;
  m.container.append = (...nodes) => { links.push(...nodes); append.apply(m.container, nodes); };
  await m.take(file('nova.json', more(companion(A, 'Nova / 2'))));
  await m.press(m.card(A), words('made.saveFile'));
  await tick();
  assert.deepEqual([await made[0].text(), made[0].type, links.map(({ tag, attributes }) => [tag, attributes.download, attributes.href])], [m.text(A), 'application/json', [['a', 'Nova 2.companion.json', 'blob:1']]]);
  assert.deepEqual([m.said(), m.container.children.includes(links[0]), gone], [words('made.fileSent'), false, []]);
  t.mock.timers.tick(60000);
  assert.deepEqual(gone, ['blob:1']);
  await m.press(m.card(A), words('made.saveFile'));
  await tick();
  m.menu.destroy();
  assert.deepEqual(gone, ['blob:1', 'blob:2']);
});

test('a name that is typed is in it; what is unfinished is not, and the card says so', async t => {
  const m = await open(t), { made } = downloads(t), changed = new Set();
  const coloring = { list: () => ({ fresh: [], changed }), problems: () => [], card: () => null }, on = menuOn(t, { made: m.page.made, runtime: m.page.runtime }, coloring);
  await m.take(file('nova.json', companion(A)), file('skin.png', PNG));
  const mine = m.page.files.all().find(id => id !== A), before = on.card(A);
  assert.ok(!before.textContent.includes(words('made.saveWithout')) && !before.textContent.includes(words('made.saveSkin')));
  assert.ok(on.card(mine).textContent.includes(words('made.saveSkin')));
  changed.add(A);
  const card = on.card(A), field = control(card, 'made:name');
  assert.ok(card.textContent.includes(words('made.saveWithout')));
  field.value = 'Ada';
  field.dispatchEvent(new Event('input'));
  await on.press(card, words('made.saveFile'));
  await tick();
  assert.deepEqual([JSON.parse(await made[0].text()).design.name, m.page.files.kept(A).design.name], ['Ada', 'Ada']);
});

test('one of its skins isn’t finished: its card says the same words as for its own changes, once, and only its card', async t => {
  const m = await open(t), changed = new Set(), unfinished = new Set(), coloring = { list: () => ({ fresh: [], changed }), problems: () => [], card: () => null };
  const on = menuOn(t, { made: m.page.made, runtime: m.page.runtime }, coloring, { hasUnfinished: id => unfinished.has(id) });
  await m.take(file('nova.json', companion(A)), file('skin.png', PNG));
  const mine = m.page.files.all().find(id => id !== A), often = id => on.card(id).textContent.split(words('made.saveWithout')).length - 1, says = () => [often(A), often(mine)];
  assert.deepEqual(says(), [0, 0]);
  unfinished.add(A);
  assert.deepEqual(says(), [1, 0]);
  changed.add(A);
  assert.deepEqual(says(), [1, 0], 'both at once');
  unfinished.clear();
  assert.deepEqual(says(), [1, 0]);
});

test('a host that saves by itself: saved, closed, and why not; nothing waits for its window', async t => {
  const app = keptApp(), window = await app.open(), { made: files } = downloads(t), wait = Promise.withResolvers();
  const m = menuOn(t, window);
  await m.take(file('nova.json', companion(A)));
  const before = m.said(), save = async () => { await m.press(m.card(A), words('made.saveFile')); await tick(); };
  app.answers.save_as_file = async ({ id }) => { assert.equal(id, A); await wait.promise; return 'closed'; };
  await save();
  assert.deepEqual([m.menu.unsaved(), m.said()], [false, before], 'its window is open');
  await window.made.change(A, { name: 'Ada' });
  await save();
  assert.equal(window.asked.filter(([what]) => what === 'save_as_file').length, 1, 'pressed again meanwhile');
  wait.resolve();
  await tick();
  assert.deepEqual([m.said(), m.card(A).textContent.includes(words('made.save.no.not-saved'))], [before, false], 'closed: nothing is said');
  app.answers.save_as_file = async () => 'saved';
  await save();
  assert.equal(m.said(), words('made.fileSaved'));
  for (const [code, why] of [['write-failed', 'made.save.no.not-saved'], ['newer', 'made.save.no.newer'], ['not-found', 'made.no.gone'], [undefined, 'made.save.no.not-saved'],
    ...['no-space', 'no-rights', 'place-gone', 'bad-place'].map(code => [code, `made.save.no.${code}`])]) {
    app.answers.save_as_file = async () => { throw { code }; };
    await quietly(save);
    assert.ok(m.said() === words(why) && m.card(A).textContent.includes(words(why)), String(code));
  }
  assert.deepEqual(files, [], 'the page makes no download of its own');
});

test('one that a newer version wrote, or that was damaged since, can not be saved', async t => {
  const world = tabs(), m = await open(t, world);
  await m.take(file('nova.json', companion(A)), file('ada.json', companion(B, 'Ada')), file('kim.json', more(companion(C, 'Kim'))));
  world.write(A, '{"format":"companion","version":9}');
  world.write(B, '{');
  await world.heard();
  assert.deepEqual([A, B, C].map(id => canSave(m.card(id))), [false, false, true]);
  assert.equal((await m.page.made.saveFile(A)).refused.code, 'newer');
  assert.equal((await m.page.made.saveFile('my-00000000zzzz')).refused.code, 'gone');
  assert.equal((await m.page.made.saveFile(C)).text, more(companion(C, 'Kim')));
});
