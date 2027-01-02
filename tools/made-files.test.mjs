// Files that somebody gives the menu, and the one it gives back: what a file is, the question what to do when something
// has its place, what Replace does, and "Save as a file". The menu on a page that is only remembered, with the
// real maker/companions.js and browser tabs (tools/lib/two-pages.mjs). What is seen: tools/check-menu.mjs made.
// node --test tools/made-files.test.mjs
import { control, Node, nodesIn, tick } from './lib/remembered-page.mjs';   // (first: what follows needs a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { file, menuOn, words } from './lib/menu-on.mjs';
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { keptApp } from './lib/kept-app.mjs';
import { tabs } from './lib/two-pages.mjs';
import { design } from './live-runtime.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { MAX_FILE, readDraft, withId, writeDraft, writeMade } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { createDrafts } from '../maker/drafts.js';
import { createAnimations } from '../maker/own-animations.js';
import { createSkins } from '../maker/own-skins.js';
import { encodePng } from '../maker/skin/index.js';
import { yours } from '../ui/menu/pages/make-yours.js';
import { createPlace } from '../ui/menu/place.js';
import { draw } from '../ui/menu/tree.js';
import { createHistory } from '../ui/menu/history.js';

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
// named, did: as in lib/menu-on.mjs.
async function open(t, world = tabs(), other = {}, named = null, did = null) {
  const page = await world.open(), drafts = createDrafts({ host: page.host, made: page.made }), { remove, restore, deleted, restoreDeleted } = drafts;
  await drafts.ready;
  t.after(drafts.stop);
  return Object.assign(menuOn(t, { made: { ...page.made, remove, restore, deleted, restoreDeleted, ...other }, runtime: page.runtime, named, did }), { world, page, drafts, text: world.text, isOn: page.isOn });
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

test('a PNG too big for a player skin can go straight to the editor as the whole picture', async t => {
  const m = await open(t), input = file('large.png', PNG, new Uint8Array(m.page.made.maxBytes)), opened = [];
  await m.take(input);
  assert.deepEqual(m.rows()[0].buttons, [], 'no editor');
  const [answer] = m.menu.files({ openPicture: (...args) => opened.push(args), problems: () => [] }).answers;
  assert.equal(answer.text, words('made.no.too-big'));
  assert.deepEqual(answer.buttons.map(one => one.text), [words('editor.picture.asPicture')]);
  answer.buttons[0].does();
  assert.equal(opened[0][0], input);
  assert.equal(opened[0][1], answer.buttons[0].focus);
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

test('a block opened as a file says what it is and keeps its bare id', async t => {
  const m = await open(t), text = saved('./blocks/stripe.json');
  await m.take(file('picture.png', text));
  assert.deepEqual(m.rows().map(({ says, buttons }) => [says, buttons]), [[words('made.take.keptBlock', { name: 'Stripe' }), []]]);
  assert.equal(m.text(A), text);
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

test('a file that never finishes loading is refused after a while, and the next ones get their turn, also those that came later', async t => {
  const m = await open(t), late = Promise.withResolvers(), stuck = { name: 'cloud.json', slice: () => ({ arrayBuffer: () => late.promise }) }, encode = text => new TextEncoder().encode(text).buffer;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const first = m.take(stuck, file('nova.json', companion(A))), second = m.take(file('ada.json', companion(B, 'Ada')));
  await tick();
  t.mock.timers.tick(19999);
  await tick();
  assert.deepEqual([m.world.ids(), m.menu.unsaved()], [[], true], 'it has its time');
  t.mock.timers.tick(1);
  await first; await second; await tick();
  assert.deepEqual([m.world.ids(), m.menu.unsaved()], [[A, B], false]);
  late.resolve(encode(companion(C, 'Kim')));
  await tick();
  await m.menu.finish();
  assert.deepEqual(m.world.ids(), [A, B], 'too late');
  // The same for the second look at a picture, and a file that comes alone says why.
  let reads = 0;
  const half = { name: 'skin.png', slice: () => ({ arrayBuffer: () => (reads++ ? new Promise(() => {}) : Promise.resolve(PNG.slice().buffer)) }) }, done = m.take(half);
  await tick();
  t.mock.timers.tick(20000);
  await done;
  assert.deepEqual([reads, m.rows().map(({ file: name, says }) => [name, says])], [2, [['skin.png', words('made.no.unreadable')]]]);
});

// ---------- another file for a player skin ----------
const COURIER = await encodePng(TEST_SKINS.courier.draw()), GARDENER = await encodePng(TEST_SKINS.gardener.draw());
// A menu whose Undo has a list, with one from the keeper's skin. choose: the button "Use another skin file", and that file.
async function skinned(t, world = tabs()) {
  const history = createHistory(), m = await open(t, world, {}, null, history.add);
  await m.take(file('nova.png', PNG));
  const [id] = m.page.files.all();
  async function choose(bytes) {
    control(m.card(id), 'made:other').click();
    const input = m.container.children.find(node => node.attributes['data-files'] === 'other');
    input.files = [file('other.png', bytes)];
    input.dispatchEvent(new Event('change'));
    await m.menu.finish();
  }
  const kept = () => { const { design: { name, ...design }, source } = JSON.parse(m.text(id)); return { design, source }; };
  return Object.assign(m, { id, history, choose, kept, arms: async how => { control(m.card(id), `made:arms:${how}`).click(); await m.menu.finish(); }, name: () => m.page.runtime.inspect.all[id].design.name });
}
test('another skin file is one step of Undo: the picture before it is back with its eyes and arms, and Redo has the new one', async t => {
  const m = await skinned(t), OTHER = words('made.otherFile'), ARMS = words('made.arms');
  assert.ok(m.page.made.get(m.id).source.skin);
  await m.page.made.change(m.id, { eyes: 'none' });
  await m.arms('slim');
  const before = m.kept();
  await m.choose(COURIER);
  const after = m.kept();
  assert.deepEqual([before.source.eyes, before.source.arms, after.source.eyes, after.source.arms, before.source.skin === after.source.skin], ['none', 'slim', 'auto', 'auto', false]);
  await m.page.made.change(m.id, { name: 'Ada' });
  assert.equal(await m.history.undo(), OTHER);
  assert.deepEqual([m.kept(), m.name()], [before, 'Ada'], 'another name isn\'t another picture');
  assert.equal(await m.history.redo(), OTHER);
  assert.deepEqual(m.kept(), after);
  // Its arms after that are a step of their own, and so are those before it.
  await m.arms('wide');
  assert.deepEqual([await m.history.undo(), m.kept()], [ARMS, after]);
  assert.deepEqual([await m.history.undo(), m.kept()], [OTHER, before]);
  assert.deepEqual([await m.history.undo(), m.kept().source.arms, await m.history.undo()], [ARMS, 'auto', null]);
  for (const what of [ARMS, OTHER, ARMS]) assert.equal(await m.history.redo(), what);
  assert.deepEqual([m.kept().source.skin, m.kept().source.arms], [after.source.skin, 'wide']);
});

test('the way back from another skin file is gone once something else has changed that companion, and in a menu that opens later', async t => {
  const m = await skinned(t), other = await m.world.open();
  await m.choose(COURIER);
  const later = createHistory();
  await open(t, m.world, {}, null, later.add);
  assert.equal(await later.undo(), null);
  assert.deepEqual(await other.made.useFile(m.id, GARDENER), { id: m.id });
  await m.world.heard();
  const theirs = m.text(m.id);
  assert.deepEqual([await m.history.undo(), m.text(m.id) === theirs], [null, true], 'their picture stays');
  await m.choose(COURIER);
  assert.equal(await m.history.undo(), words('made.otherFile'));
  await other.made.change(m.id, { arms: 'slim' });
  await m.world.heard();
  assert.deepEqual([await m.history.redo(), m.kept().source.arms], [null, 'slim'], 'and so do their arms');
});

// (The menu is drawn while it's away, and looks at its steps each time.)
test('what was changed on one that is deleted waits for it: after the Undo that brings it back, the next ones take back its picture, its arms and its name', async t => {
  Node.prototype.getContext = () => ({ fillRect() {} });
  t.after(() => { delete Node.prototype.getContext; });
  const m = await skinned(t), first = m.kept(), named = m.name(), states = [], look = () => { m.history.observe(); return [m.kept(), m.name()]; };
  const steps = [
    [words('moves.own.rename'), async () => { const field = control(m.card(m.id), 'made:name'); field.value = 'Ada'; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new Event('change', { bubbles: true })); await m.menu.finish(); }],
    [words('made.arms'), () => m.arms('slim')], [words('made.otherFile'), () => m.choose(COURIER)]];
  for (const [, does] of steps) { states.push(look()); await does(); }
  const last = look();
  assert.deepEqual([states[0], last[1]], [[first, named], 'Ada']);
  control(m.card(m.id), 'made:delete').click();
  await m.menu.finish();
  assert.equal(m.page.runtime.inspect.all[m.id], undefined);
  m.history.observe();
  assert.equal(await m.history.undo(), words('frame.delete', { name: 'Ada' }));
  assert.deepEqual(look(), last);
  for (const [name] of steps.toReversed()) assert.deepEqual([await m.history.undo(), look()], [name, states.pop()]);
  for (const [name] of steps) assert.equal(await m.history.redo(), name);
  assert.deepEqual(look(), last);
});

test('Undo while a companion is away goes by what was changed on it, and has it again once somebody else has brought it back', async t => {
  const m = await skinned(t), other = await m.world.open(), before = m.kept();
  await m.choose(COURIER);
  const { rev } = await other.made.remove(m.id);
  await m.world.heard();
  m.history.observe();
  assert.deepEqual([m.page.runtime.inspect.all[m.id], await m.history.undo()], [undefined, null]);
  await other.made.restoreDeleted({ id: m.id, rev });
  await m.world.heard();
  m.history.observe();
  assert.deepEqual([await m.history.undo(), m.kept()], [words('made.otherFile'), before]);
});

// (Where its eyes are is picked on its face, which is drawn. Nobody looks at that here.)
function withCanvas(run) {
  Node.prototype.getContext = () => ({ fillRect() {} });
  try { return run(); } finally { delete Node.prototype.getContext; }
}
// Each thing that has an Undo here: how somebody changes it in this window, and how in another one, to something else.
const PLACE = { c: 2, r: 4, w: 1, h: 1 }, EDITS = {
  'another skin file': [m => m.choose(COURIER), (made, id) => made.useFile(id, GARDENER)],
  'its arms': [m => m.arms('slim'), (made, id) => made.change(id, { arms: 'wide' })],
  'its eyes': [async m => { const none = () => control(withCanvas(() => m.eyes(m.id)), 'made:eyes:none'); if (!none()) control(m.eyes(m.id), 'made:eyes').click(); none().click(); await m.menu.finish(); }, (made, id) => made.change(id, { eyes: PLACE })],
  'its name': [async m => { m.menu.theirs(null).rows.find(({ id }) => id === m.id).does.rename('Ada'); await m.menu.finish(); }, (made, id) => made.change(id, { name: 'Kim' })],
};
test('an eye that is chosen is kept at once, each for itself once both are, and Undo takes one step back', async t => {
  const m = await skinned(t), eyes = () => m.page.made.get(m.id).source.eyes, face = () => control(withCanvas(() => m.eyes(m.id)), 'made:face');
  const press = async (...keys) => { const node = face(); for (const key of keys) node.dispatchEvent(Object.assign(new Event('keydown'), { key })); await m.menu.finish(); };
  if (!face()) control(m.eyes(m.id), 'made:eyes').click();
  assert.equal(eyes(), 'auto');
  await press('ArrowUp');
  const both = eyes();
  assert.deepEqual(Object.keys(both).sort(), ['c', 'h', 'r', 'w'], 'the other one goes along');
  await press(' ', 'ArrowDown');
  assert.deepEqual(eyes(), { ...both, other: { ...both, c: 8 - both.c - both.w, r: both.r + 1 } });
  assert.equal(m.said(), words('made.eyeRight', { c: 8 - both.c - both.w + 1, r: both.r + 2, w: both.w, h: both.h }));
  assert.deepEqual((await m.world.open()).made.get(m.id).source.eyes, eyes(), 'also in another window');
  await m.history.undo();
  assert.deepEqual(eyes(), both);
  await m.history.undo();
  assert.equal(eyes(), 'auto');
});
// Browser tabs in which something happens once, at the next save of the first one. when: "asked", before that is done, or "done", before it
// is answered. That tab has heard of it by then.
function meanwhile(when) {
  let next = null;
  const world = tabs({ async wait(page, name, now) {
    if (!next || name !== 'save' || now !== when || page !== world.pages[0]) return;
    const go = next;
    next = null;
    await go();
    await world.heard();
  } });
  return Object.assign(world, { once(go) { next = go; } });
}
for (const [what, [here, there]] of Object.entries(EDITS)) {
  test(`${what}: another window changes that once more before this one hears that its own is kept, and Undo leaves theirs`, async t => {
    const world = meanwhile('done'), m = await skinned(t, world), other = await world.open(), before = m.text(m.id);
    let own = null;
    world.once(async () => { own = m.text(m.id); assert.deepEqual(await there(other.made, m.id), { id: m.id }); });
    await here(m);
    const theirs = m.text(m.id);
    assert.equal(new Set([before, own, theirs]).size, 3);
    assert.deepEqual([await m.history.undo(), m.text(m.id) === theirs], [null, true]);
    // What is changed after that has its way back to theirs.
    await here(m);
    assert.notEqual(m.text(m.id), theirs);
    assert.ok(await m.history.undo());
    assert.equal(m.text(m.id), theirs);
  });
  test(`${what}: another window changes that while Undo is on its way to the host, and theirs stays`, async t => {
    const world = meanwhile('asked'), m = await skinned(t, world), other = await world.open();
    let theirs = null;
    await here(m);
    world.once(async () => { await there(other.made, m.id); theirs = m.text(m.id); });
    assert.deepEqual([await m.history.undo(), m.text(m.id) === theirs], [false, true]);
    assert.deepEqual([await m.history.undo(), m.text(m.id) === theirs], [null, true], 'and that step is gone');
  });
}
test('its arms are changed twice, faster than the host answers: each has its own way back', async t => {
  const m = await skinned(t), ARMS = words('made.arms'), now = () => m.kept().source.arms;
  for (const how of ['slim', 'wide']) control(m.card(m.id), `made:arms:${how}`).click();
  await m.menu.finish();
  assert.equal(now(), 'wide');
  for (const [how, arms] of [['undo', 'slim'], ['undo', 'auto'], ['redo', 'slim'], ['redo', 'wide']]) assert.deepEqual([await m.history[how](), now()], [ARMS, arms]);
});

test('the same picture again, one that is refused and one that is asked about leave no step', async t => {
  const m = await skinned(t), text = m.text(m.id);
  for (const bytes of [PNG, PNG.slice(0, 200)]) {
    await m.choose(bytes);
    assert.deepEqual([await m.history.undo(), m.text(m.id) === text], [null, true]);
  }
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
    [words('made.take.askOther', { was: 'Nova', name: 'Sunset' }), [keep, cancel]],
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
  // What was chosen can't be read, so it can't be copied.
  const m = await open(t), errors = [];
  m.page.runtime.getCompanion = () => { throw new Error('no settings'); };
  const { error } = console;
  console.error = one => errors.push(one.message);
  try { await replace(m); } finally { console.error = error; }
  assert.deepEqual([m.text(A), m.rows()[0].says, errors], [companion(A), copyFailed, ['no settings']]);
});

const copyFailed = `${words('made.take.notReplaced', { name: 'Nova' })} ${words('made.no.write-failed')}`;
test('Replace waits for the copied settings and leaves both files when only that write fails', async t => {
  const m = await open(t), { runtime } = m.page, write = Promise.withResolvers();
  await m.take(file('nova.json', companion(A)));
  await m.take(file('two.json', companion(A, 'Nova', 'Two.')));
  runtime.setCompanion(A, { size: 2, skin: 'gold' });
  let asked;
  // (Before its file is there it's asked whether the list of what was opened is kept: that goes through.)
  runtime.isSaved = async id => { if (!m.text(id)) return true; asked = id; return write.promise; };
  const done = m.press(m.rows()[0], 'Replace Nova');
  await tick();
  const [now] = besides(m);
  assert.ok(now);
  assert.equal(asked, now);
  assert.equal(runtime.getCompanion(now).skin, 'gold');
  assert.equal(m.text(A), companion(A));
  write.resolve(false);
  await done;
  assert.deepEqual([m.text(A), m.text(now), m.menu.deletedRows()], [companion(A), companion(now, 'Nova', 'Two.'), []]);
  assert.deepEqual([m.rows()[0].says, m.said()], [copyFailed, copyFailed]);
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

test('Replace asks again about a newer companion or draft, keeping the incoming file just once', async t => {
  for (const what of ['change', 'draft', 'remove']) {
    const world = tabs(), m = await open(t, world), other = await world.open();
    await m.take(file('nova.json', companion(A)));
    await m.take(file('two.json', companion(A, 'Nova', 'Two.')));
    await world.heard();
    const draft = writeDraft({ source: DRAWN.source, name: 'Star' });
    if (what === 'change') await other.made.change(A, { name: 'Ada' });
    if (what === 'draft') await other.host.drafts.save(A, draft, 0);
    if (what === 'remove') await other.made.remove(A);
    await world.heard();
    await m.press(m.rows()[0], 'Replace Nova');
    await tick();
    const [now] = besides(m);
    assert.deepEqual([m.text(now), m.isOn(now)], [companion(now, 'Nova', 'Two.'), true], what);
    if (what !== 'remove') {
      const name = what === 'change' ? 'Ada' : 'Nova';
      assert.deepEqual([m.page.nameOf(A), m.menu.deletedRows()], [name, []]);
      if (what === 'draft') assert.equal((await m.page.host.drafts.list()).files[0].text, draft);
      await m.press(m.rows()[0], 'Replace ' + name);
      assert.deepEqual(world.ids(), [now]);
      m.menu.deletedRows()[0].button.click();
      await m.menu.finish();
      assert.equal(m.page.nameOf(A), name, 'Undo brings back the version that was confirmed');
      if (what === 'draft') assert.equal((await m.page.host.drafts.list()).files[0].text, draft);
    } else assert.deepEqual([m.rows(), m.shown.at(-1), m.said()], [[], now, words('made.added', { name: 'Nova' })], 'just a new one');
  }
});

test('a second Replace copies the latest settings and waits for them before deleting', async t => {
  for (const saved of [true, false]) {
    const m = await open(t), { runtime, host } = m.page, write = Promise.withResolvers();
    await m.take(file('nova.json', companion(A)));
    await m.take(file('two.json', companion(A, 'Nova', 'Two.')));
    runtime.setCompanion(A, { size: 2, skin: 'gold' });
    await host.drafts.save(A, writeDraft({ source: DRAWN.source, name: 'Star' }), 0);
    await m.press(m.rows()[0], 'Replace Nova');
    const [copy] = besides(m);
    assert.equal(runtime.getCompanion(copy).skin, 'gold');
    runtime.setCompanion(A, { size: 4, skin: B, does: { wave: false } });
    let asked;
    runtime.isSaved = id => { asked = id; return write.promise; };
    const done = m.press(m.rows()[0], 'Replace Nova');
    await tick();
    assert.deepEqual([asked, m.text(A)], [copy, companion(A)]);
    const { size, skin, does } = runtime.getCompanion(copy);
    assert.deepEqual([size, skin, does], [4, 'original', { wave: false }]);
    write.resolve(saved);
    await done;
    assert.deepEqual([besides(m), m.text(A)], [[copy], saved ? null : companion(A)]);
    if (!saved) assert.equal(m.rows()[0].says, copyFailed);
  }
});

test('a later draft arriving at deletion is never taken on a second try', async t => {
  const m = await open(t), other = await m.world.open(), host = m.page.host.drafts, remove = host.remove;
  await m.take(file('nova.json', companion(A)));
  await host.save(A, writeDraft({ source: DRAWN.source, name: 'Star' }), 0);
  const newer = writeDraft({ source: DRAWN.source, name: 'Sun' });
  host.remove = async (...args) => {
    host.remove = remove;
    await other.host.drafts.save(A, newer, args[1]);
    return remove(...args);
  };
  await replace(m);
  assert.equal((await host.list()).files[0]?.text, newer);
  assert.equal(m.text(A), companion(A));
  const [copy] = besides(m);
  await m.press(m.rows()[0], words('made.take.keepBoth'));
  assert.deepEqual(besides(m), [copy]);
});

test('Replace works for an incoming companion with something this version does not know', async t => {
  const m = await open(t), text = more(companion(A, 'Kim'));
  await replace(m, text);
  const [now] = m.world.ids();
  assert.deepEqual([m.world.ids().length, m.text(now), m.rows()[0].says], [1, withId(text, now), replaced('Nova', inBin)]);
  assert.deepEqual(m.rows()[0].buttons, [words('made.openPage')]);
});

test('a skin or animation can only come beside the companion and its unfinished changes', async t => {
  for (const text of [skin(A), animation(A)]) {
    const m = await open(t);
    await m.take(file('nova.json', companion(A)));
    const draft = writeDraft({ source: DRAWN.source, name: 'Star' });
    await m.page.host.drafts.save(A, draft, 0);
    await m.take(file('other.json', text));
    const [row] = m.rows();
    assert.deepEqual(row.buttons, [words('made.take.keepBoth'), words('made.take.cancel')]);
    await m.press(row, words('made.take.keepBoth'));
    const now = m.world.ids().find(id => id !== A);
    assert.deepEqual([m.text(A), m.isOn(A), m.text(now)], [companion(A), true, withId(text, now)]);
    assert.equal((await m.page.host.drafts.list()).files[0].text, draft);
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

test('a file for an unknown companion stays in Yours once, to save or delete, even after opening anew', async t => {
  const world = tabs(), first = await open(t, world), { made } = downloads(t);
  const texts = [skin(B), animation(C)].map(text => more(text.replace(/"for":"[^"]+"/, '"for":"newcomer"')));
  const both = texts.map(text => file('from.json', text));
  await first.take(...both);
  await first.take(...both);
  const page = await world.open(), part = { canShow: row => !!page.runtime.inspect.all[row.for] };
  const m = menuOn(t, page, null, part, part), rows = () => m.menu.theirs(null).rows;
  assert.deepEqual(rows().map(row => [row.kind, row.name, row.says, row.noPage, Object.keys(row.does)]), [
    ['skin', 'Sunset', words('made.no.companion'), true, ['save', 'remove']],
    ['animation', 'Wave', words('made.no.companion'), true, ['save', 'remove']]]);
  for (const [i, row] of rows().entries()) {
    await row.does.save(() => {});
    await row.does.remove(false);
    assert.equal(world.text(row.id), null);
    rows().find(one => one.id === row.id).gone.undo.does();
    await m.menu.finish();
    assert.equal(world.text(row.id), texts[i]);
  }
  assert.deepEqual(await Promise.all(made.map(blob => blob.text())), texts, 'even the fields this version does not know');
  await page.runtime.addDesign({ ...design('bit'), id: 'newcomer' });
  assert.deepEqual(rows(), [], 'the usual pages take over');
});

test('the app can save and bring back files for a missing companion through its own stores', async t => {
  const app = keptApp(), page = await app.open(), saved = [];
  t.after(page.drafts.stop);
  const skins = createSkins(page), moves = createAnimations(page);
  await Promise.all([skins.ready, moves.ready]);
  const part = things => ({ canShow: row => things.canHave(row.for) });
  const m = menuOn(t, page, null, part(skins), part(moves));
  app.answers.save_as_file = ({ id }) => { saved.push(app.made.files.get(id)); return 'saved'; };
  await m.take(file('sun.json', skin(B)), file('wave.json', animation(C)));
  const rows = () => m.menu.theirs(null).rows;
  for (const row of rows()) {
    await row.does.save(() => {});
    await row.does.remove(false);
    assert.equal(app.made.files.has(row.id), false);
    rows().find(one => one.id === row.id).gone.undo.does();
    await m.menu.finish();
    assert.equal(app.made.files.get(row.id), saved.at(-1));
  }
  assert.deepEqual(saved, [skin(B), animation(C)]);
});

test('without either editor, as on Try it, Make your own lists both files even for a known companion', async t => {
  const world = tabs(), page = await world.open(), m = menuOn(t, page), { made } = downloads(t);
  await page.runtime.addDesign(design('bit'));
  const texts = [skin(B), animation(C)].map(text => text.replace(/"for":"[^"]+"/, '"for":"bit"'));
  await m.take(...texts.map(text => file('from.json', text)));
  m.menu.startOver();
  const place = createPlace(), render = tree => { const root = new Node('div'); draw(root, tree); return root; };
  place.go('make', { step: { name: 'yours' } });
  let choices;
  const show = () => render(yours(place, { place, runtime: page.runtime, around: { mine: m.menu }, isNarrow: () => false, notices: () => [], say() {},
    pop: key => { place.pop = key; }, lay: tree => { choices = render(tree); } }));
  for (const [i, id] of [B, C].entries()) {
    const tile = () => control(show(), `yours:${id}`);
    assert.equal(tile().attributes.title, words('made.no.editor'));
    const more = () => {
      const label = words('moves.own.more', { name: ['Sunset', 'Wave'][i] });
      [...nodesIn(show())].find(node => node.attributes?.['aria-label'] === label).click();
      show();
      return choices;
    };
    const list = more(), save = [...nodesIn(list)].find(node => node.attributes?.['aria-label'] === words('made.saveFile'));
    assert.equal(list.textContent.split(words('made.saveHolds')).length, 2, 'one hint in the menu');
    assert.equal(description(list, save), words('made.saveHolds'));
    save.click();
    await m.menu.finish();
    await tick();
    assert.equal(await made[i].text(), texts[i]);
    await m.press(more(), words('made.delete'));
    assert.equal(world.text(id), null);
    assert.ok(control(show(), `undo:${id}`));
    await m.load();
    await m.press(m.deleted()[0], words('made.bin.back'));
    assert.equal(world.text(id), texts[i]);
    assert.ok(tile());
  }
  assert.deepEqual(m.shown, ['make']);
});

test('an old row without a page cannot save or delete a later version', async t => {
  const m = await open(t), { made } = downloads(t);
  await m.take(file('sun.json', skin(B)));
  const [row] = m.menu.theirs(null).rows;
  await m.page.host.save(B, skin(B, 'Sea'), m.page.files.rev(B));
  await row.does.save(() => {});
  await row.does.remove(false);
  assert.deepEqual([made.length, m.text(B), m.told], [0, skin(B, 'Sea'), Array(2).fill(`Sunset: ${words('made.no.changed')}`)]);
});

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

function description(root, button) {
  const id = (typeof button === 'string' ? control(root, button) : button).attributes['aria-describedby'];
  assert.ok(id);
  return [...nodesIn(root)].find(node => node.attributes?.id === id)?.textContent;
}

test('a name that is typed is in it; what is unfinished is not, and the card says so', async t => {
  const m = await open(t), { made } = downloads(t), changed = new Set();
  const coloring = { list: () => ({ fresh: [], changed }), problems: () => [], card: () => null }, on = menuOn(t, { made: m.page.made, runtime: m.page.runtime }, coloring);
  await m.take(file('nova.json', companion(A)), file('skin.png', PNG));
  const mine = m.page.files.all().find(id => id !== A), before = on.card(A);
  const holds = words('made.saveHolds'), without = holds + ' ' + words('made.saveWithout');
  assert.equal(description(before, 'made:save'), holds);
  await m.page.made.change(mine, { arms: 'slim' });
  assert.equal(description(on.card(mine), 'made:save'), holds);
  changed.add(mine);
  assert.equal(description(on.card(mine), 'made:save'), without, 'the same for a player skin');
  changed.add(A);
  const card = on.card(A), field = control(card, 'made:name');
  assert.equal(description(card, 'made:save'), without);
  field.value = 'Ada';
  field.dispatchEvent(new Event('input'));
  await on.press(card, words('made.saveFile'));
  await tick();
  assert.deepEqual([JSON.parse(await made[0].text()).design.name, m.page.files.kept(A).design.name], ['Ada', 'Ada']);
});

test('a player skin that nobody changed has no file to save: with other eyes, other arms, something painted or an animation it has', async t => {
  const m = await open(t), offers = () => { const [row] = m.menu.theirs(null).rows; return [canSave(m.card(row.id)), !!row.does.save]; };
  await m.take(file('skin.png', PNG));
  const [id] = m.page.files.all(), { made } = m.page;
  assert.deepEqual([made.canSave(id), offers()], [true, [false, false]], 'on its page and in the list');
  assert.ok(!m.card(id).textContent.includes(words('made.saveHolds')), 'and nothing is said about a file');
  await made.change(id, { name: 'Ada' });
  assert.deepEqual(offers(), [false, false], 'a name alone is none of it');
  for (const [other, back] of [[{ arms: 'slim' }, { arms: 'auto' }], [{ eyes: 'none' }, { eyes: 'auto' }]]) {
    await made.change(id, other);
    assert.deepEqual(offers(), [true, true], JSON.stringify(other));
    await made.change(id, back);
    assert.deepEqual(offers(), [false, false], JSON.stringify(back));
  }
  const { source } = made.get(id), { openSkin } = await import('../maker/skin/index.js'), figure = await openSkin(Buffer.from(source.skin, 'base64'), { painted: { front: { head: ['a.......', ...Array(7).fill('........')] } }, colors: { a: '#e5484d' } });
  await made.remove(id);
  await m.take(file('kim.json', writeMade({ design: { ...figure.design, id: A, name: 'Kim', group: 'Yours' }, source: figure.source })));
  assert.deepEqual([made.get(A).source.colors, canSave(m.card(A))], [{ a: '#e5484d' }, true], 'painted on');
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
  m.at.page = A;   // its card is open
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
