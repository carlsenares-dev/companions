// What was deleted lately and can be brought back: the lists the hosts give (preview/kept.js, and a pretend app that keeps
// its files over a restart: tools/lib/kept-app.mjs), what maker/companions.js and maker/drafts.js make of them, and the
// part of the menu that shows it. node --test tools/made-deleted.test.mjs
import { control, nodesIn, tick } from './lib/remembered-page.mjs';   // (first: what follows needs a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { file, menuOn, words } from './lib/menu-on.mjs';
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { keptApp } from './lib/kept-app.mjs';
import { pretendRuntime } from './lib/pretend-runtime.mjs';
import { bytesIn, MAX_FILE, readDraft, writeDraft, writeMade } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { createDrafts } from '../maker/drafts.js';
import { createMade } from '../maker/companions.js';
import { build } from '../maker/plans/free.js';
import { createKept } from '../preview/kept.js';

const DRAWN = JSON.parse(readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8')), { source } = DRAWN, LETTER = Object.keys(source.colors)[0];
const A = 'my-000000000001', B = 'my-000000000002', C = 'my-000000000003', DAY = 864e5;
const colored = n => ({ ...source, colors: { ...source.colors, [LETTER]: `#${n.toString(16).padStart(6, '0')}` } });
const companion = (id, name = 'Nova', from = source) => writeMade({ design: { ...build(from).design, id, name, group: 'Yours' }, source: from });
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };

// A page of the preview, over its own store.
async function preview(t) {
  const runtime = pretendRuntime(), host = createKept({ setOnScreen: (id, on) => runtime.setOnScreen(id, on) });
  const making = createMade({ runtime, host }), drafts = createDrafts({ host, made: making });
  await drafts.ready;
  t.after(drafts.stop);
  const { remove, restore, deleted, restoreDeleted } = drafts;
  return { runtime, host, drafts, made: { ...making, remove, restore, deleted, restoreDeleted } };
}
// An unfinished drawing, kept at the host.
async function begin(drafts, id, from, name = null) {
  drafts.keep(id, from, name);
  await drafts.flush();
}
const listed = async page => (await page.made.deleted()).rows.map(({ id, rev, name, design, draft }) => [id, rev !== null, name, !!design, !!draft]);

// ---------- the host ----------
test('the preview gives what was deleted, newest first; not what is there again', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { host } = await preview(t);
  for (const id of [A, B, C]) await host.save(id, companion(id), 0);
  await host.drafts.save(A, writeDraft({ source: colored(1) }), 0);
  assert.deepEqual([await host.deleted(), await host.drafts.deleted(), host.keepsDeleted], [{ all: [], more: false }, { all: [], more: false }, undefined]);
  await host.remove(A, 1);
  t.mock.timers.setTime(5000);
  await host.remove(B, 2);
  await host.drafts.remove(A);
  assert.deepEqual(await host.deleted(), { all: [{ id: B, rev: 5, text: companion(B), at: 5000 }, { id: A, rev: 4, text: companion(A), at: 1000 }], more: false });
  assert.deepEqual((await host.drafts.deleted()).all.map(({ id, rev, at }) => [id, rev, at]), [[A, 2, 5000]]);
  await host.restore(B, 5);
  assert.deepEqual((await host.deleted()).all.map(({ id }) => id), [A]);
  await host.save(A, companion(A, 'Another'), 4);
  assert.deepEqual((await host.deleted()).all, []);
});

test('at most 50 and 4 MB in one answer, and it says that there are more; damaged ones and those of a newer version are left out', async t => {
  const { host } = await preview(t), idOf = n => `my-${String(n).padStart(12, '0')}`;
  for (let n = 0; n < 52; n++) { const { rev } = await host.save(idOf(n), companion(idOf(n)), 0); await host.remove(idOf(n), rev); }
  const many = await host.deleted();
  assert.deepEqual([many.all.length, many.more, many.all[0].id], [50, true, idOf(51)]);
  const other = (await preview(t)).host, big = id => { const text = companion(id); return text.slice(0, -1) + ' '.repeat(MAX_FILE - bytesIn(text)) + '}'; };
  for (let n = 0; n < 20; n++) { const { rev } = await other.save(idOf(n), big(idOf(n)), 0); await other.remove(idOf(n), rev); }
  const long = await other.deleted();
  assert.deepEqual([long.all.length, long.more], [16, true]);
  const third = (await preview(t)).host;
  for (const [id, text] of [[A, '{ half'], [B, '{"format":"companion","version":9}'], [C, '{"format":"companion","version":1,"design":{"name":"Ada"}}']]) { const { rev } = await third.save(id, text, 0); await third.remove(id, rev); }
  assert.deepEqual((await third.deleted()).all.map(({ id }) => id), [C]);
});

test('the desktop host asks the app, and says how long that keeps them; the number of a draft goes along when there is one', async () => {
  const app = keptApp(), { host, asked } = await app.open();
  assert.deepEqual([await host.deleted(), await host.drafts.deleted(), host.keepsDeleted], [{ all: [], more: false }, { all: [], more: false }, 30]);
  await quietly(() => host.drafts.restore(A, 0).catch(() => {}));
  await quietly(() => host.drafts.restore(A).catch(() => {}));
  await quietly(() => host.saveFile(A).catch(() => {}));
  assert.deepEqual(asked, [['made_deleted', undefined], ['draft_deleted', undefined], ['draft_restore', { id: A, on: 0 }], ['draft_restore', { id: A }], ['save_as_file', { id: A }]]);
});

// ---------- what is made of the lists ----------
test('a companion and its unfinished drawing are one row; one without a companion has its own; other kinds are left out', async t => {
  const page = await preview(t), { made, drafts, host } = page;
  for (const id of [A, C]) await made.takeIn(companion(id));
  await made.takeIn(writeSkin({ ...SKIN, skin: { ...SKIN.skin, id: 'my-0000000000sk' } }));
  await made.takeIn(writeAnimation({ ...ANIMATION, play: { ...ANIMATION.play, id: 'my-0000000000an' } }));
  await begin(drafts, B, colored(2), 'Kim');
  for (const id of [A, C]) { await drafts.open(id); await begin(drafts, id, colored(3)); }
  assert.deepEqual(await listed(page), []);
  await made.remove(A);
  await drafts.discard(B);
  await drafts.discard(C);
  for (const id of ['my-0000000000sk', 'my-0000000000an']) await host.remove(id, (await host.list()).files.find(one => one.id === id).rev);
  assert.deepEqual((await listed(page)).sort(), [[A, true, 'Nova', true, true], [B, false, 'Kim', false, true], [C, false, 'Nova', false, true]]);
});

test('a drawing that was used is no row: its companion looks like that', async t => {
  const page = await preview(t), { made, drafts } = page, about = { design: build(colored(4)).design, source: colored(4), name: 'Kim' };
  await begin(drafts, A, colored(4), 'Kim');
  assert.equal((await drafts.use(A, about)).became, 'kept');
  assert.equal((await page.host.drafts.deleted()).all.length, 1);
  assert.deepEqual(await listed(page), []);
  await made.remove(A);
  assert.deepEqual(await listed(page), [[A, true, 'Kim', true, false]]);
});

test('one bad file never takes the list away, and one that can not be shown has its name and no picture', async t => {
  const app = keptApp(), page = await app.open(), row = (id, text, n) => ({ id, rev: 0, text, at: 1000 + n });
  t.after(page.drafts.stop);
  const bad = [null, 7, '', '{ half', '[]', '{"format":"companion","version":1}', '{"format":"companion","version":1,"design":7}', '{"format":"something-else","version":1,"design":{"name":"No"}}'];
  app.answers.made_deleted = () => ({ all: [...bad.map((text, n) => row(A, text, n)), row(B, '{"format":"companion","version":1,"design":{"name":"<b>Ada\\u202e</b>","plan":"player"}}', 50),
    row(C, companion(C), 60), row('../../etc', companion(C), 70), { ...row(C, companion(C), 80), at: 'yesterday' }, null], more: false });
  app.answers.draft_deleted = () => ({ all: [row(A, '{ half', 1), row(B, null, 2)], more: true });
  const { rows, more } = await quietly(() => page.made.deleted());
  assert.equal(more, true);
  assert.deepEqual(rows.find(({ id }) => id === B), { id: B, rev: 0, at: 1050, name: '<b>Ada</b>', design: null, source: null, draft: null });
  assert.deepEqual(rows.filter(({ id }) => id === C).map(({ at, name, design }) => [at, name, !!design]), [[1060, 'Nova', true], [null, 'Nova', true]]);
  assert.ok(rows.filter(({ id }) => id === A).every(({ name, design }) => name === null && design === null));
  assert.ok(!rows.some(({ id, name }) => id.includes('etc') || name === 'No'));
  // Only one of the two lists can be read: the other one is there.
  app.answers.draft_deleted = () => { throw { code: 'failed' }; };
  assert.ok((await quietly(() => page.made.deleted())).rows.length > 0);
});

// ---------- over a restart ----------
test('after a restart both come back from the list alone, with what they looked like, on screen only if it was', async t => {
  for (const wasOn of [true, false]) {
    const app = keptApp();
    let page = await app.open();
    await page.made.takeIn(companion(A));
    if (!wasOn) await page.made.setOnScreen(A, false);
    await page.drafts.open(A);
    await begin(page.drafts, A, colored(5));
    await begin(page.drafts, B, colored(6), 'Kim');
    const { text } = page.host.drafts && (await page.host.list()).files[0] || { text: app.made.files.get(A) };
    assert.equal(app.made.files.get(A), companion(A), text ?? '');
    await page.made.remove(A);
    await page.drafts.discard(B);
    assert.deepEqual([app.made.files.size, app.drafts.files.size, app.cast.size], [0, 0, 0]);
    app.restart();
    page = await app.open();
    t.after(page.drafts.stop);
    const { rows, days } = await page.made.deleted();
    assert.deepEqual([rows.map(({ id, rev, name }) => [id, rev, name]).sort(), days], [[[A, 0, 'Nova'], [B, null, 'Kim']], 30]);
    const back = await page.made.restoreDeleted(rows.find(({ id }) => id === A));
    assert.equal(back.id, A);
    await tick();
    assert.deepEqual([app.made.files.get(A), page.isOn(A)], [companion(A), wasOn]);
    assert.deepEqual(readDraft(app.drafts.files.get(A)).source.colors[LETTER], colored(5).colors[LETTER]);
    const [one] = page.drafts.all();
    assert.deepEqual([one.id, one.new], [A, false], 'as unfinished changes of its companion');
    assert.deepEqual(await page.made.restoreDeleted(rows.find(({ id }) => id === B)), { id: B });
    assert.deepEqual([page.drafts.all().find(({ id }) => id === B).new, (await page.made.deleted()).rows], [true, []]);
    // And the work goes on from there.
    assert.equal((await page.drafts.open(A)).source.colors[LETTER], colored(5).colors[LETTER]);
  }
});

test('a drawing that was discarded before its companion was deleted has a row of its own, and each comes back alone', async t => {
  for (const order of ['the companion first', 'the drawing first']) for (const restarts of [false, true]) {
    const app = keptApp(), says = `${order}, ${restarts}`;
    let page = await app.open();
    await page.made.takeIn(companion(A));
    await page.drafts.open(A);
    await begin(page.drafts, A, colored(5), 'Draft');
    await page.drafts.discard(A);
    app.now += 60001;
    await page.made.remove(A);
    if (restarts) { page.drafts.stop(); app.restart(); page = await app.open(); }
    t.after(page.drafts.stop);
    assert.deepEqual(await listed(page), [[A, true, 'Nova', true, false], [A, false, 'Draft', false, true]], says);
    const [whole, alone] = (await page.made.deleted()).rows, steps = [[whole, 'made', 'drafts'], [alone, 'drafts', 'made']];
    if (order === 'the drawing first') steps.reverse();
    const [[first, is, not], [second, then]] = steps;
    assert.equal((await page.made.restoreDeleted(first)).id, A);
    assert.deepEqual([app[is].files.size, app[not].files.size, (await listed(page)).length], [1, 0, 1], says);
    assert.equal((await page.made.restoreDeleted(second)).id, A);
    assert.deepEqual([app[then].files.size, app.made.files.get(A), readDraft(app.drafts.files.get(A)).source.colors[LETTER]], [1, companion(A), colored(5).colors[LETTER]], says);
    assert.deepEqual(await listed(page), []);
  }
  // Within a minute it went along: the app's two folders have times of their own.
  const app = keptApp(), page = await app.open();
  t.after(page.drafts.stop);
  app.made.deleted.set(A, { text: companion(A), at: app.now, wasOn: false });
  app.drafts.deleted.set(A, { text: writeDraft({ source: colored(5) }), at: app.now - 60000 });
  assert.deepEqual(await listed(page), [[A, true, 'Nova', true, true]]);
  app.drafts.deleted.set(A, { text: writeDraft({ source: colored(5) }), at: app.now - 60001 });
  assert.deepEqual(await listed(page), [[A, true, 'Nova', true, false], [A, false, 'Nova', false, true]], 'without a name of its own it has that of its companion');
});

test('one that is gone, or was deleted another time since, is not touched, and that is said', async t => {
  const app = keptApp();
  let page = await app.open();
  await page.made.takeIn(companion(A));
  await page.made.remove(A);
  app.restart();
  page = await app.open();
  const other = await app.open(), [row] = (await page.made.deleted()).rows;
  t.after(() => { page.drafts.stop(); other.drafts.stop(); });
  await other.made.restoreDeleted(row);
  await other.made.change(A, { name: 'Ada' });
  const { rev } = await other.made.remove(A);
  assert.equal((await quietly(() => page.made.restoreDeleted(row))).refused.code, 'gone');
  assert.equal(app.made.files.size, 0);
  const [now] = (await page.made.deleted()).rows;
  assert.deepEqual([now.rev, now.name], [rev, 'Ada']);
  assert.equal((await page.made.restoreDeleted(now)).id, A);
  app.made.deleted.clear();
  assert.deepEqual((await page.made.deleted()).rows, []);
});

test('a drawing that could not come back leaves its companion here and is said; it can be asked for again', async t => {
  const app = keptApp();
  let page = await app.open();
  await page.made.takeIn(companion(A));
  await page.drafts.open(A);
  await begin(page.drafts, A, colored(5));
  await page.made.remove(A);
  app.restart();
  page = await app.open();
  t.after(page.drafts.stop);
  const [row] = (await page.made.deleted()).rows;
  app.refuses = command => (command === 'draft_restore' ? 'write-failed' : null);
  const back = await quietly(() => page.made.restoreDeleted(row));
  assert.deepEqual([back.id, back.draft.code, app.drafts.files.size], [A, 'write-failed', 0]);
  app.refuses = null;
  assert.equal((await page.made.restore(A)).draft, undefined);
  assert.equal(app.drafts.files.size, 1);
});

test('what was deleted since the start comes back with what was not kept yet, as with Undo', async t => {
  const app = keptApp(), page = await app.open();
  t.after(page.drafts.stop);
  await page.made.takeIn(companion(A));
  await page.drafts.open(A);
  await begin(page.drafts, A, colored(5));
  page.drafts.keep(A, colored(7));                              // (not sent yet)
  await page.made.remove(A);
  const [row] = (await page.made.deleted()).rows;
  assert.equal(row.draft.source.colors[LETTER], colored(5).colors[LETTER]);
  await page.made.restoreDeleted(row);
  await page.drafts.flush();
  assert.equal(readDraft(app.drafts.files.get(A)).source.colors[LETTER], colored(7).colors[LETTER]);
});

// ---------- in the menu ----------
const coloring = { list: () => ({ fresh: [], changed: new Set() }), problems: () => [], card: () => null, pictureOf: ({ source: from }) => (from ? document.createElement('canvas') : null) };
const hasPicture = row => row.node.children[0].children.length > 0;

test('the menu shows them closed, with their number, their picture and when it was; without a list there is nothing', async t => {
  const now = new Date(2026, 11, 22, 9, 30).getTime();
  t.mock.timers.enable({ apis: ['Date'], now });
  const app = keptApp(), page = await app.open(), m = menuOn(t, page, coloring);
  t.after(page.drafts.stop);
  await m.load();
  assert.equal(m.bin(), null);
  const add = (id, name, at, what = 'made', text = companion(id, name)) => app[what].deleted.set(id, { text, at: at.getTime(), wasOn: false });
  add(A, 'Nova', new Date(2026, 11, 22, 0, 1));
  add(B, 'Ada', new Date(2026, 11, 21, 23, 59));
  add(C, null, new Date(2026, 11, 2, 12), 'drafts', writeDraft({ source: colored(1) }));
  app.made.deleted.set('my-000000000004', { text: '{"format":"companion","version":1,"design":{"name":"Kim"}}', at: now - 400 * DAY, wasOn: false });
  await m.load();
  assert.deepEqual([m.title(), m.bin().attributes.open, m.lines()], [words('made.bin', { n: 4 }), undefined, [words('made.bin.days', { n: 30 })]]);
  assert.deepEqual(m.deleted().map(row => [row.name, row.about, row.buttons, hasPicture(row)]), [
    ['Nova', 'today', ['Bring back'], true], ['Ada', 'yesterday', ['Bring back'], true],
    [words('made.myDrawing'), `${words('made.unfinished')} · 20 days ago`, ['Bring back'], true], ['Kim', '400 days ago', ['Bring back'], false]]);
  app.answers.made_deleted = () => ({ all: [], more: true });
  await m.load();
  assert.deepEqual(m.lines().at(-1), words('made.bin.older'));
  const without = await preview(t), n = menuOn(t, { runtime: without.runtime, made: { ...without.made, deleted: undefined } });
  await n.load();
  assert.equal(n.bin(), null);
});

test('it is asked for after a delete, an Undo and Bring back; that leads to the page, and the Undo in the list goes', async t => {
  const page = await preview(t), m = menuOn(t, page, coloring);
  await m.take(file('nova.json', companion(A)));
  await m.press(m.card(A), words('made.delete'));
  await tick();
  assert.deepEqual([m.title(), m.menu.deletedRows().length], [words('made.bin', { n: 1 }), 1]);
  await m.press(m.deleted()[0], words('made.bin.back'));
  await tick();
  assert.deepEqual([m.shown.at(-1), m.went.at(-1), m.said(), m.bin(), m.menu.deletedRows()], [A, 'hero:onScreen', words('made.isBack', { name: 'Nova' }), null, []]);
  assert.equal(page.runtime.getOptions().companions.includes(A), true);
  await m.press(m.card(A), words('made.delete'));
  await tick();
  m.menu.deletedRows()[0].button.click();
  await m.menu.finish();
  await tick();
  assert.equal(m.bin(), null);
});

test('an unfinished one comes back on the same page, or to the page of its companion', async t => {
  const page = await preview(t), { drafts } = page, m = menuOn(t, page, coloring);
  await m.take(file('nova.json', companion(A)));
  await begin(drafts, B, colored(2), 'Kim');
  await drafts.open(A);
  await begin(drafts, A, colored(3));
  for (const id of [A, B]) await drafts.discard(id);
  await m.load();
  const shown = m.shown.length;
  await m.press(m.deleted().find(({ name }) => name === 'Kim'), words('made.bin.back'));
  assert.deepEqual([m.shown.length, m.went.at(-1), m.said()], [shown, `continue:${B}`, words('made.isBack', { name: 'Kim' })]);
  await m.press(m.deleted()[0], words('made.bin.back'));
  assert.deepEqual([m.shown.at(-1), m.went.at(-1), drafts.all().map(({ id }) => id).sort()], [A, `continue:${A}`, [A, B]]);
});

test('two rows of one companion: each has its own key and its own answer, and the drawing leaves the Undo of its companion alone', async t => {
  const app = keptApp(), page = await app.open(), m = menuOn(t, page, coloring);
  t.after(page.drafts.stop);
  await m.take(file('nova.json', companion(A)));
  await page.drafts.open(A);
  await begin(page.drafts, A, colored(5), 'Draft');
  await page.drafts.discard(A);
  app.now += 120000;
  await m.press(m.card(A), words('made.delete'));
  await tick();
  const keys = m.deleted().map(({ node }) => [...nodesIn(node)].find(one => one.tag === 'button').attributes['data-focus']);
  assert.deepEqual([m.deleted().map(({ name }) => name), new Set(keys).size], [['Nova', 'Draft'], 2]);
  app.refuses = command => (command === 'draft_restore' ? 'write-failed' : null);
  await quietly(() => m.press(m.deleted()[1], words('made.bin.back')));
  assert.deepEqual([m.went.at(-1), m.deleted().map(({ about }) => about.includes(words('made.draft.no.write-failed')))], [keys[1], [false, true]]);
  app.refuses = null;
  await m.press(m.deleted()[1], words('made.bin.back'));
  await tick();
  assert.deepEqual([app.made.files.size, app.drafts.files.size, m.deleted().map(({ name }) => name)], [0, 1, ['Nova']]);
  const [gone] = m.menu.deletedRows();
  assert.equal(gone?.id, A, 'its Undo in the list is still there');
  gone.button.click();
  await m.menu.finish();
  assert.deepEqual([app.made.files.get(A), app.drafts.files.size], [companion(A), 1]);
});

test('Bring back can not put it on screen: its page says so, as after an Undo; not for one that was off, or that another window deleted later', async t => {
  const isSaid = (m, page) => (m.menu.underSwitch(page.runtime.inspect.all[A])?.textContent ?? '').includes(words('made.no.not-on-screen'));
  for (const [was, says] of [['on', true], ['off', false]]) {
    const page = await preview(t), m = menuOn(t, page, coloring), { host } = page, { setOnScreen } = host;
    await m.take(file('nova.json', companion(A)));
    if (was === 'off') await page.made.setOnScreen(A, false);
    await m.press(m.card(A), words('made.delete'));
    await tick();
    host.setOnScreen = async () => { throw { code: 'write-failed' }; };
    await quietly(() => m.press(m.deleted()[0], words('made.bin.back')));
    assert.equal(m.shown.at(-1), A);
    assert.equal(isSaid(m, page), says, was);
    host.setOnScreen = setOnScreen;
  }
  const app = keptApp(), page = await app.open(), other = await app.open(), m = menuOn(t, page, coloring);
  t.after(() => { page.drafts.stop(); other.drafts.stop(); });
  await m.take(file('nova.json', companion(A)));
  await m.press(m.card(A), words('made.delete'));
  await other.made.restoreDeleted((await other.made.deleted()).rows[0]);
  await other.made.setOnScreen(A, false);
  await other.made.remove(A);
  await m.load();
  await m.press(m.deleted()[0], words('made.bin.back'));
  assert.deepEqual([page.isOn(A), m.shown.at(-1), isSaid(m, page)], [false, A, false]);
});

test('one that is gone says so in its place, one that changed says so and is there as it is now, any other can be tried again', async t => {
  const app = keptApp(), page = await app.open(), m = menuOn(t, page, coloring);
  t.after(page.drafts.stop);
  for (const [n, id] of [A, B, C].entries()) app.made.deleted.set(id, { text: companion(id, `Kim ${n}`), at: app.now - n, wasOn: false });
  await m.load();
  app.refuses = command => (command === 'made_restore' ? 'write-failed' : null);
  await quietly(() => m.press(m.deleted()[1], words('made.bin.back')));
  assert.deepEqual([m.deleted()[1].about, m.deleted()[1].buttons], [`today | ${words('made.no.not-restored')}`, ['Bring back']]);
  app.refuses = null;
  app.made.deleted.delete(B);
  await quietly(() => m.press(m.deleted()[1], words('made.bin.back')));
  assert.deepEqual([m.title(), m.deleted().map(({ name, about, buttons }) => [name, about, buttons.length])], [words('made.bin', { n: 2 }), [['Kim 0', 'today', 1], ['Kim 1', words('made.no.gone'), 0], ['Kim 2', 'today', 1]]]);
  assert.equal(m.said(), `Kim 1: ${words('made.no.gone')}`);
  await m.load();
  assert.deepEqual(m.deleted().map(({ name }) => name), ['Kim 0', 'Kim 2'], 'once the page is opened again, that is over');
  const other = await app.open(), row = (await other.made.deleted()).rows.find(({ id }) => id === A);
  t.after(other.drafts.stop);
  await other.made.restoreDeleted(row);
  await other.made.change(A, { name: 'Ada' });
  await other.made.remove(A);
  await quietly(() => m.press(m.deleted()[0], words('made.bin.back')));
  const [now] = m.deleted();
  assert.deepEqual([now.name, now.buttons, now.about.endsWith(words('made.no.gone'))], ['Ada', ['Bring back'], true]);
  await m.press(now, words('made.bin.back'));
  assert.equal(page.runtime.inspect.all[A].design.name, 'Ada');
});

test('only the newest answer counts, a list that can not be read leaves the old one, and a second press asks for nothing', async t => {
  const app = keptApp(), page = await app.open(), m = menuOn(t, page, coloring), waits = [];
  t.after(page.drafts.stop);
  app.made.deleted.set(A, { text: companion(A), at: app.now, wasOn: false });
  const [, all] = [app.answers.made_deleted = () => { const wait = Promise.withResolvers(); waits.push(wait); return wait.promise; }, { all: [{ id: A, rev: 0, text: companion(A), at: app.now }], more: false }];
  const first = m.load(), second = m.load();
  await tick();
  waits[1].resolve(all);
  await second;
  waits[0].resolve({ all: [], more: false });
  await first;
  assert.equal(m.deleted().length, 1);
  app.answers.made_deleted = () => { throw { code: 'failed' }; };
  app.answers.draft_deleted = app.answers.made_deleted;
  await quietly(() => m.load());
  assert.equal(m.deleted().length, 1);
  app.answers = {};
  const button = control(m.bin(), `back:${A}`);
  button.click();
  button.click();
  await m.menu.finish();
  assert.equal(page.asked.filter(([what]) => what === 'made_restore').length, 1);
});
