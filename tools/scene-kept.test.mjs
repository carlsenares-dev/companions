// Files of objects and of animations with things in them, coming in, kept and going out: with the switch on (engine/scene-gate.js), and as long as
// it is off. (What may be in them: tools/scene-file.test.mjs. That they go through everything like the other kinds: tools/made-kinds-whole.test.mjs.)
//   node --test tools/scene-kept.test.mjs
import { browser, entryOf, good, idOf, rowOf, settled, windowOf } from './lib/broken-files.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import { keptApp } from './lib/kept-app.mjs';
import { file, words } from './lib/menu-on.mjs';
import { EVERYONE, KINDS, readKept, withId } from '../engine/made-file.js';
import { openScenes, scenesOpen } from '../engine/scene-gate.js';
import { bindMade } from '../runtime/made.js';

const text = name => readFileSync(new URL(`./scenes/${name}`, import.meta.url), 'utf8');
const SCENE = text('up-on-a-block.scene.json'), OBJECT = text('candle.object.json'), A = idOf(1), B = idOf(2);
// The same file under this id, and with something else in it when `change` says so. (As a text of ours, without the spaces.)
function made(from, id, change = its => its) {
  const all = JSON.parse(from), thing = KINDS[all.format].thing;
  return JSON.stringify(change({ ...all, [thing]: { ...all[thing], id } }));
}
const BOTH = { 'companion-object': made(OBJECT, A), 'companion-scene': made(SCENE, A) };
const said = ({ refused }) => refused && [refused.code, refused.text];
const newer = ['newer', words('made.problemNewer')];
// What lies there under this id, or null, also when that was deleted.
function kept(b, id) {
  const { text = null, isDeleted = false } = b.values.has(`made.${id}`) ? entryOf(b.values.get(`made.${id}`)) : {};
  return isDeleted ? null : text;
}

// Runs with the switch on, and leaves it off.
const open = (name, run) => test(name, async t => { openScenes(true); try { await run(t); } finally { openScenes(false); } });
const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };

test('it is off', () => assert.equal(scenesOpen(), false));

// ---------- off ----------
for (const [kind, its] of Object.entries(BOTH)) test(`${kind}, off: no file of it comes in, and one that lies there doesn't go out`, async t => {
  const b = browser(), before = [...b.values], page = await windowOf(t, b.tab());
  for (const how of [undefined, 'both']) assert.deepEqual(said(await page.made.takeIn(its, { how })), newer);
  await page.menu.take(file('from.json', its));
  assert.deepEqual(page.menu.rows().map(({ says, buttons }) => [says, buttons]), [[newer[1], []]]);
  assert.deepEqual([[...b.values], page.made.otherFiles()], [before, []], 'nothing is left of it');
  // What isn't such a file is said as before.
  assert.equal((await page.made.takeIn(its.slice(0, -9))).refused.code, 'damaged');
  // A broken one is no newer version's, as little as when it lies there at the start.
  assert.deepEqual(said(await page.made.takeIn(made(its, A, one => ({ ...one, later: 1 })))), ['refused', words('made.take.no.refused')]);

  // One that somebody put there: it can be deleted and brought back, and that is all.
  await page.kept.save(A, its, 0);
  await settled();
  const row = rowOf(page, A);
  assert.equal(row.kind, kind);
  assert.deepEqual(said(await page.made.saveFile(A, row)), ['newer', words('made.save.no.newer')]);
  const rows = () => page.menu.menu.theirs(null).rows, [shown] = rows();
  assert.deepEqual([shown.id, shown.noPage, Object.keys(shown.does)], [A, true, ['remove']]);
  await shown.does.remove(false);
  assert.equal(kept(b, A), null);
  rows()[0].gone.undo.does();
  await page.menu.menu.finish();
  assert.equal(kept(b, A), its);

  // The app's own way out isn't even asked.
  const app = keptApp();
  app.made.files.set(A, its);
  const window = await app.open();
  t.after(window.drafts.stop);
  assert.equal((await window.made.saveFile(A, rowOf(window, A))).refused.code, 'newer');
  assert.deepEqual([said(await window.made.takeIn(withId(its, B))), [...app.made.files], app.savedAs], [newer, [[A, its]], []]);
});

test('off: the other kinds come in and go out as before', async t => {
  const b = browser(), page = await windowOf(t, b.tab()), hat = good('hat', A, 'Mark 7');
  assert.equal((await page.made.takeIn(hat)).id, A);
  const { refused, ...out } = await page.made.saveFile(A, rowOf(page, A));
  assert.deepEqual([refused, out.text], [undefined, hat]);
  assert.deepEqual(Object.keys(page.menu.menu.theirs(null).rows[0].does), ['save', 'remove']);
});

// ---------- on ----------
for (const [kind, from] of Object.entries({ 'companion-object': OBJECT, 'companion-scene': SCENE })) {
  const { thing, most, list } = KINDS[kind], { id: ID, name } = JSON.parse(from)[thing], ending = kind.replace('companion-', ''), keptText = kind === 'companion-scene' ? 'made.take.keptAnimation' : 'made.take.keptObject';

  open(`${kind}, on: it comes in and goes out to the letter`, async t => {
    const b = browser(), page = await windowOf(t, b.tab());
    await page.menu.take(file('from.json', from));
    assert.deepEqual(page.menu.rows().map(({ says }) => says), [words(keptText, { name })]);
    assert.equal(kept(b, ID), from);
    const out = await page.made.saveFile(ID, rowOf(page, ID));
    assert.deepEqual([out.text, out.file], [from, `${name}.${ending}.json`]);
    // In again: there already. Under its id, but another one: it's asked, and both can be kept.
    assert.deepEqual((({ id, same }) => [id, same])(await page.made.takeIn(out.text)), [ID, true]);
    const other = made(from, ID, its => ({ ...its, [thing]: { ...its[thing], name: 'Other' } }));
    const { ask, was } = await page.made.takeIn(other);
    assert.deepEqual([ask, was], ['both', { kind, name }]);
    const beside = await page.made.takeIn(other, { how: 'both' });
    assert.notEqual(beside.id, ID);
    assert.deepEqual([kept(b, ID), kept(b, beside.id)], [from, withId(other, beside.id)]);
    // And something of another kind has its id.
    const next = browser(), window = await windowOf(t, next.tab()), hat = good('hat', ID, 'Mark 7');
    await window.made.takeIn(hat);
    assert.deepEqual((({ ask, was }) => [ask, was])(await window.made.takeIn(from)), ['both', { kind: 'companion-hat', name: 'Mark 7' }]);
    assert.equal(kept(next, ID), hat);
  });

  open(`${kind}, on: there can be ${most}, a newer version's stays out, and so does one that isn't right`, async t => {
    const b = browser();
    for (let n = 1; n < most; n++) b.write(`made.${idOf(n)}`, `${n} ${made(from, idOf(n))}`);
    const page = await windowOf(t, b.tab()), [last, oneMore] = [idOf(most), idOf(most + 1)];
    assert.equal((await page.made.takeIn(made(from, last))).id, last);
    assert.deepEqual(said(await page.made.takeIn(made(from, oneMore))), ['too-many', words(kind === 'companion-scene' ? 'made.take.no.too-many-animations' : 'made.take.no.too-many-objects')]);
    await page.made.removeFile(rowOf(page, last));
    assert.equal((await page.made.takeIn(made(from, oneMore))).id, oneMore);
    await page.made.removeFile(rowOf(page, oneMore));
    assert.deepEqual(said(await page.made.takeIn(made(from, idOf(900), its => ({ ...its, version: 2 })))), newer);
    assert.deepEqual(said(await page.made.takeIn(made(from, idOf(900), its => ({ ...its, later: 1 })))), ['refused', words('made.take.no.refused')]);
    assert.equal(page.made.otherFiles().length, most - 1);
  });

  open(`${kind}, on: one that isn't right and lies there stays as it is, is named, and can be deleted for good`, async t => {
    const b = browser(), wrong = made(from, A, its => ({ ...its, later: 1 }));
    b.write(`made.${A}`, `1 ${wrong}`);
    const page = await quietly(() => windowOf(t, b.tab()));
    assert.deepEqual(page.made.problems().map(({ id, problem, kind }) => [id, problem, kind]), [[A, 'refused', kind]]);
    const [line] = page.lines();
    assert.ok(line.text.includes(words('made.problemRead')), line.text);
    await page.press(line, words('made.delete'));
    assert.equal(kept(b, A), wrong, 'it asks first');
    await page.press(page.lines()[0], words('made.skin.forGood.yes'));
    assert.deepEqual([kept(b, A), page.lines()], [null, []]);
  });

  open(`${kind}, on: it is in its list and in no other, and the runtime hears of ${kind === 'companion-scene' ? 'it' : 'nothing'}`, async t => {
    const b = browser(), whose = kind === 'companion-scene' ? JSON.parse(from).for : EVERYONE, page = await windowOf(t, b.tab()), files = bindMade(page.runtime, page.kept), told = [], given = [], { setOwn } = page.runtime;
    page.runtime.setOwn = (id, own) => { given.push(Object.values(own).flat()); return setOwn?.call(page.runtime, id, own); };
    files.on(id => told.push(id));
    assert.deepEqual([files.of(whose)[list], Object.keys(files.of(EVERYONE)), Object.keys(files.of('bit'))], [[], ['hats', 'colors', 'blocks', 'objects'], ['skins', 'animations', 'scenes']]);
    await page.made.takeIn(from);
    assert.deepEqual([files.of(whose)[list].map(one => one[thing].id), files.of(whose)[list][0].text, [...new Set(told)]], [[ID], from, [whose]]);
    assert.equal(Object.values(files.of(whose)).flat().length, 1);
    await page.made.removeFile(rowOf(page, ID));
    assert.deepEqual([files.of(whose)[list], [...new Set(told)], given], [[], [whose], kind === 'companion-scene' ? [[JSON.parse(from).scene], []] : []]);
  });
}

open('one that is switched off stays off', async t => {
  const b = browser(), off = made(SCENE, A, its => ({ ...its, scene: { ...its.scene, off: true } }));
  await (await windowOf(t, b.tab())).made.takeIn(off);
  const page = await windowOf(t, b.tab()), [{ scene, text: now }] = bindMade(page.runtime, page.kept).of(JSON.parse(SCENE).for).scenes;
  assert.deepEqual([scene.off, now, (await page.made.saveFile(A, rowOf(page, A))).text], [true, off, off]);
});

open('one for a companion that isn\'t here, or that somebody made, is a file like the others', async t => {
  const b = browser(), page = await windowOf(t, b.tab()), files = bindMade(page.runtime, page.kept);
  for (const [id, whose] of [[A, 'newcomer'], [B, idOf(77)]]) {
    const its = made(SCENE, id, all => ({ ...all, for: whose }));
    assert.equal((await page.made.takeIn(its)).id, id, whose);
    assert.deepEqual([files.of(whose).scenes.map(one => one.text), rowOf(page, id).for], [[its], whose]);
    assert.equal((await page.made.saveFile(id, rowOf(page, id))).text, its);
  }
});

// ---------- an app from before ----------
for (const [when, commit] of [['0.1.14', 'd6fb4885a'], ['the version before them', '627a60c1a']]) test(`${when} takes both for a newer version's, plays neither and changes no letter`, async t => {
  const app = await earlierApp(commit, ['engine/made-file.js', 'runtime/made.js', 'preview/kept.js', 'maker/companions.js']);
  if (!app) return t.skip('that version isn’t here');
  t.after(app.close);
  // (Their engine makes canvases while it loads, and the page that is only remembered here has none.)
  const page = globalThis.document, modules = [];
  globalThis.document = { createElement: () => new BoundsCanvas() };
  try { for (const path of ['engine/made-file.js', 'preview/kept.js', 'maker/companions.js']) modules.push(await app.load(path)); } finally { globalThis.document = page; }
  const [theirs, { createKept }, { createMade }] = modules, now = await windowOf(t, browser().tab());
  const b = browser(), files = [[A, made(OBJECT, A)], [B, made(SCENE, B)]];
  for (const [i, [id, its]] of files.entries()) {
    assert.deepEqual([theirs.readKept(its, { id }), readKept(its, { id }).problem], [{ problem: 'newer' }, undefined]);
    b.write(`made.${id}`, `${i + 1} ${its}`);
  }
  const before = [...b.values], { storage } = b.tab(), host = createKept({ storage, setOnScreen() {} }), old = createMade({ runtime: now.runtime, host });
  await old.ready;
  assert.deepEqual([old.problems().map(({ id, problem }) => [id, problem]).sort(), old.otherFiles?.() ?? []], [[[A, 'newer'], [B, 'newer']], []]);
  for (const [id, its] of files) {
    assert.equal((await old.takeIn(its)).refused.code, 'newer');
    // Nor is anything saved over it.
    await assert.rejects(async () => host.save(id, good('skin', id, 'Mark 7'), 0));
  }
  // Something else that comes in lies beside them.
  assert.equal((await old.takeIn(good('skin', idOf(3), 'Mark 7'))).id, idOf(3));
  assert.deepEqual([...b.values].filter(([at]) => at !== `made.${idOf(3)}`), before);
  // And this version finds them as they were.
  const { made: today } = await windowOf(t, b.tab());
  assert.deepEqual(today.otherFiles().map(({ id, kind }) => [id, kind]).sort(), [[A, 'companion-object'], [B, 'companion-scene'], [idOf(3), 'companion-skin']]);
});
