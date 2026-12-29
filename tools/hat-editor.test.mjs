// The editor of a hat (maker/editor/hat-editor.js), all of it, on a page without a browser: who is shown with the hat on, and what the host is told,
// when it goes over to another head or is for one companion alone. What is colored in it: tools/editor-hat.test.mjs. In a browser: the parts hat,
// hatSizes and hatClose of tools/check-editor.mjs.
//   node --test tools/hat-editor.test.mjs
import { click, on, openPage, press, type, until } from './lib/pretend-page.mjs';          // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

class Watcher { observe() {} unobserve() {} disconnect() {} }
const hears = new Set();                                       // who listens to what the preview's frame says
Object.assign(globalThis, { devicePixelRatio: 2, IntersectionObserver: Watcher, ResizeObserver: Watcher, location: { origin: 'https://app.test' }, getComputedStyle: () => ({ colorScheme: 'light' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener: (type, listener) => { if (type === 'message') hears.add(listener); }, removeEventListener: (_, listener) => { hears.delete(listener); } });
globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(readFileSync(fileURLToPath(url), 'utf8')) });
const { createHatEditor } = await import('../maker/editor/hat-editor.js'), { checkDesign } = await import('../maker/stage-check.js'), { withPlays } = await import('../engine/plays.js');
const { animated, MY, MY_OTHER } = await import('./lib/animated.mjs');

const [bit, clawd, cat] = ['bit', 'clawd', 'cat'].map(id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8')));

function open(t, options = {}) {
  const page = openPage(), told = [], editor = createHatEditor(page.body, { design: bit, id: 'my-000000000001', people: () => [bit, clawd, cat], check: async design => ({ design, notes: [] }), onChange(hat, name) { told.push({ hat, name }); }, ...options });
  t.after(() => editor.destroy());
  // hat: the one on the grid. heard: the one the host was told of last, which is what it keeps.
  return { page, editor, told, hat: () => editor.now().hat, heard: () => told.at(-1)?.hat ?? null, at: key => page.find(`[data-focus="${key}"]`),
    others: () => (page.find('.ed-on-others').hidden ? '' : page.all('.ed-other').map(el => el.dataset.focus).join()) };
}

// What there is to show is shown a moment later (screen.js: plan). After this nothing is under way any more.
const quiet = () => new Promise(done => setTimeout(done, 80));

test('over another head and for one alone, whoever is shown with it follows at once, without another stroke', async t => {
  const { at, others, hat } = open(t);
  click(at('start:cap'));
  await until(() => others() === 'on:clawd,on:cat', 'everybody but the one it’s drawn on'); await quiet();
  const { rows } = hat();
  click(at('on:clawd'));
  assert.deepEqual([hat().over, hat().for, hat().rows], ['clawd', 'everyone', rows]);
  assert.match(at('use').textContent, /Clawd/);
  await until(() => others() === 'on:bit,on:cat', 'the first one is among the others now');
  click(at('all'));
  assert.deepEqual([hat().over, hat().for, hat().rows], ['clawd', 'clawd', rows]);
  await until(() => others() === '', 'nobody else can wear it');
  click(at('all'));
  assert.equal(hat().for, 'everyone');
  await until(() => others() === 'on:bit,on:cat', 'and all of them again');
});

test('a companion with animations somebody made for it can have a hat, too', async t => {
  const runs = withPlays(animated(bit, ['idle', { id: MY }], ['dance', { id: MY_OTHER }]));
  await assert.rejects(checkDesign(runs), 'as the runtime has it, it isn’t what a file has');
  const seen = [], { page, at } = open(t, { design: runs, check: async design => { const checked = await checkDesign(design); seen.push(checked.design); return checked; } });
  // (The preview's frame, which is only pretended here: it's ready, and what is checked and good comes to it.)
  const el = page.find('iframe'), got = [], source = el.contentWindow = { postMessage: data => got.push(data) };
  for (const hear of hears) hear({ source, origin: location.origin, data: { stage: Number(el.src.split('#')[1]), type: 'ready' } });
  click(at('start:cap'));
  await until(() => got.some(({ type }) => type === 'design'), 'it’s checked and shown');
  assert.deepEqual([seen[0].id, seen[0].plays.length], ['bit', 2]);
});

test('of a hat to begin with the host hears once something is different, and then it is the very one there is now', async t => {
  const { at, hat, heard, told } = open(t);
  assert.equal(hat(), null);
  click(at('start:crown'));
  assert.deepEqual([hat().start, hat() === hat(), told.length], ['crown', true, 0]);
  await until(() => at('on:cat'), 'the others');
  click(at('on:cat')); click(at('all'));
  assert.equal(told.length, 2);
  assert.equal(hat(), heard());
  assert.equal(new Set(told.map(one => one.hat)).size, 2);
});

const STRAW = { id: 'my-000000000001', name: 'Straw hat', colors: { a: '#e9c46a' }, rows: ['aaaaaaaa', '..aaaa..'] };
const words = page => page.find('.ed-only')?.textContent ?? '';

test('Undo and Redo of a kept hat include whom it is for, whose head it is on, and symmetry', async t => {
  const { at, hat, told } = open(t, { hat: STRAW, isKept: true, mirror: false });
  const opening = hat();
  await until(() => at('on:cat'), 'the others');
  click(at('on:cat'));
  click(at('all'));
  click(at('tool:mirror'));
  const changed = hat();
  assert.deepEqual([changed.for, changed.over, changed.mirror], ['cat', 'cat', true]);
  for (let i = 0; i < 3; i++) click(at('undo'));
  assert.deepEqual(hat(), opening);
  for (let i = 0; i < 3; i++) click(at('redo'));
  assert.deepEqual(hat(), changed);
  const steps = told.length;
  click(at('start:cap'));
  click(at('tool:mirror')); click(at('tool:mirror'));
  assert.equal(told.length, steps, 'looking at the template with symmetry switched keeps the earlier work');
});

test('for everyone and back it is for the one it was for, whoever it was shown on, and that one is named', async t => {
  const { page, at, hat } = open(t, { design: cat, hat: STRAW, for: 'cat', isKept: true });
  assert.equal(words(page), `Only for ${cat.name}`);
  click(at('all'));
  assert.equal(words(page), '');
  await until(() => at('on:clawd'), 'the others');
  click(at('on:clawd'));
  assert.deepEqual([hat().for, hat().over], ['everyone', 'clawd']);
  click(at('all'));
  assert.deepEqual([hat().for, hat().over, words(page)], ['cat', 'cat', `Only for ${cat.name}`]);
});

test('a draft for everybody of one that was for one alone goes back to that one, and of one for everybody to the one under it', async t => {
  for (const [keptFor, one] of [['cat', cat], ['everyone', bit]]) {
    const { page, at, hat, editor } = open(t, { hat: { ...STRAW, over: 'bit' }, for: 'everyone', keptFor, isKept: true });
    assert.equal(words(page), '');
    click(at('all'));
    assert.deepEqual([hat().for, hat().over, words(page)], [one.id, one.id, `Only for ${one.name}`]);
    assert.equal(page.find('.ed-only').getAttribute('title'), words(page), 'all of it, also where there is no room for a long name');
    editor.destroy();
  }
});

test('a new one is for whoever it is drawn over, by name, and one whose companion isn’t here stays that one’s', async t => {
  const { page, at, hat, editor } = open(t);
  click(at('start:cap'));
  await until(() => at('on:clawd'), 'the others');
  click(at('all'));
  assert.deepEqual([hat().for, words(page)], ['bit', `Only for ${bit.name}`]);
  click(at('all')); await until(() => at('on:clawd'), 'and again');
  click(at('on:clawd')); click(at('all'));
  assert.deepEqual([hat().for, hat().over, words(page)], ['clawd', 'clawd', `Only for ${clawd.name}`]);
  editor.destroy();

  const other = open(t, { hat: STRAW, for: 'fox', isKept: true }), gone = words(other.page);
  assert.ok(gone && !gone.startsWith('Only for'), gone);
  click(other.at('all')); click(other.at('all'));
  assert.deepEqual([other.hat().for, other.hat().over, words(other.page)], ['fox', 'bit', gone]);
});

// ---------- Back: one screen at a time ----------
const asks = page => page.find('.companion-editor').classList.contains('ed-first');
const isGoOn = at => !at('start:goOn').hidden;

test('Back from a hat nobody has touched leads to the hats to begin with, and from there out of the editor', async t => {
  const { page, at, editor, told, hat } = open(t);
  assert.deepEqual([asks(page), editor.back()], [true, false]);
  click(at('start:cap')); await quiet();
  const cap = hat();
  assert.equal(asks(page), false);
  assert.equal(editor.back(), true); await quiet();
  assert.deepEqual([asks(page), isGoOn(at), hat()], [true, false, null]);
  assert.ok(on().dataset.focus.startsWith('start:'), 'the keyboard is with the hats');
  assert.equal(editor.back(), false);
  assert.equal(told.length, 0);                                // (nothing was ever there to keep)
  press(page.find('.companion-editor'), 'z', { metaKey: true, code: 'KeyZ' }); await quiet();
  assert.deepEqual([asks(page), hat().rows], [false, cap.rows]);                                 // (Undo has it)
});

test('a hat somebody has done something with stays under that choice, and "Continue" goes on with it', async t => {
  const { page, at, editor, told, hat, heard } = open(t);
  click(at('start:cap')); await quiet();
  type(page.find('.ed-name'), 'Sunday');
  assert.equal(editor.back(), true); await quiet();            // (the name that was being typed is in it)
  const named = hat(), steps = told.length;
  assert.equal(heard(), named);
  assert.equal(named.name, 'Sunday');
  assert.deepEqual([asks(page), isGoOn(at), editor.now().hat, told.length], [true, true, named, steps]);
  assert.equal(on(), at('start:cap'));
  assert.equal(editor.back(), false);                          // (the host leaves, and the draft is there)
  click(at('start:goOn')); await quiet();
  assert.deepEqual([asks(page), isGoOn(at), editor.now().hat], [false, false, named]);

  editor.back(); await quiet();
  press(page.find('.companion-editor'), 'z', { metaKey: true, code: 'KeyZ' }); await quiet();
  assert.deepEqual([asks(page), editor.now().hat], [false, named], 'Undo goes on with it, too, and takes nothing back');

  editor.back(); await quiet();
  click(at('start:bow')); await quiet();
  assert.deepEqual([asks(page), hat().start, hat().name, heard()], [false, 'bow', 'Sunday', named], 'as long as nobody has touched that one, the one before is kept');
  press(page.find('.companion-editor'), 'z', { metaKey: true, code: 'KeyZ' }); await quiet();
  assert.deepEqual([hat().start, hat().rows], ['cap', named.rows], 'another one is a step like any other');
});

test('so does one that is only for somebody else now, or over another head; as it was at first it goes', async t => {
  for (const [back, ...keys] of [[true, 'all'], [true, 'on:clawd'], [false, 'all', 'all'], [false, 'on:clawd', 'on:bit']]) {
    const { at, editor, hat, heard } = open(t), called = keys.join();
    click(at('start:cap')); await quiet();
    for (const key of keys) { await until(() => at(key), key); click(at(key)); await quiet(); }
    const its = hat();
    assert.equal(editor.back(), true); await quiet();
    assert.deepEqual([isGoOn(at), hat(), heard()], back ? [true, its, its] : [false, null, null], called);
    editor.destroy();
  }
});

test('one that was opened to go on with never saw that choice: Back leaves', async t => {
  const { at, hat, editor } = open(t);
  click(at('start:wizard')); await quiet();
  const wizard = hat();
  editor.destroy();
  for (const isKept of [true, false]) {
    const { page, editor: again } = open(t, { hat: wizard, isKept });
    assert.deepEqual([asks(page), again.back()], [false, false]);
    again.destroy();
  }
});

test('while there is no hat yet no letter takes a tool', async t => {
  const { page, at, editor } = open(t);
  const el = page.find('.companion-editor');
  press(el, 'e'); await quiet();
  click(at('start:cap')); await quiet();
  assert.equal(at('tool:eraser').getAttribute('aria-pressed'), 'false');
  editor.back(); await quiet();
  press(el, 'e'); press(el, 'z', { metaKey: true, code: 'KeyZ' }); await quiet();
  assert.equal(at('tool:eraser').getAttribute('aria-pressed'), 'false');
  press(el, 'e'); await quiet();
  assert.equal(at('tool:eraser').getAttribute('aria-pressed'), 'true');
});
