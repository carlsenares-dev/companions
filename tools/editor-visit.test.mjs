// Drawing an animation from the companion's editor, there and back (maker/editor/play-visit.js), with the whole editor of animations
// on a page without a browser: what the bar says of a draft, and what somebody is told who goes back. What the host is told and
// what stays is asked by itself in tools/editor-own-moves.test.mjs. And with the companion's whole editor on that page: a source that begins.
//   node --test tools/editor-visit.test.mjs
import { click, openPage, press, until } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { forAll } from '../engine/activity.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { textsWith } from '../maker/editor/kit.js';
import { createPlayDraft } from '../maker/editor/play-draft.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { cleanSource, keepPlay } from '../maker/source.js';
import { same } from '../engine/made-source.js';
import { animated, flat, heaviest, playId } from './lib/made-plays.mjs';

class Watcher { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { devicePixelRatio: 2, IntersectionObserver: Watcher, ResizeObserver: Watcher, location: { origin: 'https://app.test' }, getComputedStyle: () => ({ colorScheme: 'light' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });
const { createEditor } = await import('../maker/editor/editor.js'), { createVisits } = await import('../maker/editor/play-visit.js');

const words = textsWith(), id = playId(1), bit = { ...cleanSource(JSON.parse(readFileSync(new URL('./maker/bit.json', import.meta.url), 'utf8'))), picks: {} };
const TWELVE = Object.keys(MADE_MOVES).filter(one => MADE_MOVES[one].as.includes('idle')).slice(0, 12), sleeps = source => keepPlay(source, animated(source, 'sleep', 1), { pick: true }).source;

// Somebody is there, with the one that has that id or to make a new one. answer: what the host says of a draft.
function visit(t, source, which, answer = async () => {}) {
  const page = openPage(), element = document.createElement('div'), told = [], back = [];
  page.body.append(element);
  const visits = createVisits({ t: words, check: async design => ({ design, notes: [] }), others: () => [], clipboard: { piece: null }, element, leave: () => ({ source, name: 'Bo' }), built: about => build(about.source, { name: about.name }),
    tell(about) { told.push(about.source); return answer(told.length); }, hide() {}, back: got => back.push(got) });
  visits.open(which, 'sleep', 'own:make');
  t.after(() => visits.destroy());
  const at = name => page.find(`[data-focus="${name}"]`), paper = () => page.find('.ed-paper');
  return { visits, told, back, at, isFor: () => page.find('.ed-for b').textContent, moment(as) { click(at('when:change')); click(at(`when:${as}`)); }, says: () => page.find('.ed-state').textContent,
    add: () => click(at('row:add')), ways: [() => click(at('back')), () => press(paper(), 'Escape')],
    // All that is on the grid is selected and goes, with the keys: a picture there is nothing to see in can't be shown.
    empty() { click(at('tool:select')); for (const key of ['Enter', 'Enter', ...Array(48).fill('ArrowRight'), ...Array(48).fill('ArrowDown'), 'Enter', 'Delete']) press(paper(), key); } };
}

test('“Draft kept” is only said of what the host has', async t => {
  const full = 'There is no more space.', { visits, told, says, add, empty } = visit(t, sleeps(bit), id, async n => { if (n !== 2) throw new Error(full); });
  add(); await until(() => says());
  assert.deepEqual([says(), told.length], [`${words('notKept')}: ${full}`, 1]);
  // It has kept that one after all, but there is a newer one it wasn't told of yet.
  add(); visits.kept(true);
  assert.deepEqual([says(), told.length], ['', 1]);
  await until(() => says()); assert.deepEqual([says(), told.length], [words('kept'), 2]);
  visits.kept(false); assert.equal(says(), words('notKept')); visits.kept(true); assert.equal(says(), words('kept'), 'of the newest it is');
  // The host can keep an erased picture, even while it can't play.
  add(); await until(() => told.length === 3 && says());
  empty(); await until(() => told.length === 4 && says());
  assert.equal(says(), `${words('notKept')}: ${full}`);
  assert.ok(told.at(-1).plays[0].pictures.some(({ art }) => /^\.+$/.test(art.join(''))));
  visits.kept(true);
  assert.deepEqual([says(), told.length], [words('kept'), 4]);
});

test('one that was on and is for now and then now, where twelve are on: whoever goes back is told that it’s off', async t => {
  const source = sleeps({ ...bit, picks: { idle: TWELVE } });
  assert.equal(source.picks.sleep, id);
  for (const i of [0, 1]) {
    const { visits, back, moment, ways } = visit(t, source, id), work = createWork({ source, name: 'Bo' }, { kept() {} });
    moment('idle'); ways[i]();
    assert.deepEqual([visits.isOpen(), back.map(({ says, source: { picks, plays } }) => [says, picks, plays.map(({ as }) => as)])], [false, [['twelve', { idle: TWELVE }, ['idle']]]]);
    work.tab('moves'); work.visited(back[0]);
    assert.deepEqual([work.state().message, work.state().moment, work.plays()], [{ at: 'moves', key: 'twelve' }, 'idle', null], 'in the row it’s in now');
  }
  // Nothing is said of one that wasn't on, or still is.
  const off = visit(t, { ...source, picks: { idle: TWELVE } }, id); off.moment('idle'); off.ways[0]();
  const on = visit(t, source, id); on.add(); on.ways[0]();
  assert.deepEqual([off, on].map(({ back: [{ says, source: { picks } }] }) => [says, picks.sleep]), [[null, undefined], [null, id]]);
});

test('a dance that is opened and changed comes back as one, and on; what becomes a dance where twelve are on is told to be off', async t => {
  const dances = keepPlay(bit, animated(bit, 'dance', 1), { pick: true }).source;
  assert.deepEqual([dances.picks, dances.plays[0].as], [{ dance: [id] }, 'dance']);
  for (const i of [0, 1]) {
    const { back, add, isFor, ways } = visit(t, dances, id);
    assert.equal(isFor(), words('when.dance'));
    add(); ways[i]();
    const [{ says, source: { picks, plays: [play] } }] = back;
    assert.deepEqual([says, picks, play.as, Object.hasOwn(play, 'times'), play.pictures.length], [null, { dance: [id] }, 'dance', false, dances.plays[0].pictures.length + 1]);
  }
  const many = Array.from({ length: 12 }, (_, i) => flat('dance', [bit.front.art], { n: i + 2 })), start = sleeps(bit), source = { ...start, plays: [...start.plays, ...many], picks: { ...start.picks, dance: many.map(one => one.id) } };
  const { back, moment, ways } = visit(t, source, id), work = createWork({ source, name: 'Bo' }, { kept() {} });
  moment('dance'); ways[0]();
  assert.deepEqual([back[0].says, back[0].source.picks], ['twelve', { dance: many.map(one => one.id) }]);
  work.tab('moves'); work.visited(back[0]);
  assert.deepEqual([work.state().message, work.state().moment], [{ at: 'moves', key: 'twelve' }, 'dance'], 'in the row it’s in now');
});

test('too large for the file, and then one that can’t be shown: whoever wants to go back can read what keeps them there', async t => {
  const { visits, back, at, says, empty, ways } = visit(t, heaviest().source, null, async () => { throw new Error('too large'); }), why = `${words('notKept')}: ${words('own.file')}`;
  click(at('begin:still')); await until(() => says() === why);
  empty();
  // (The first Escape only gives up what is selected.)
  for (const leave of [...ways, ways[1]]) { leave(); await until(() => says()); assert.deepEqual([says(), visits.isOpen(), back.length], [why, true, 0]); }
});

test('whoever is back says whether all of its pictures were made in there, and the companion\'s step knows it', async t => {
  // A new one. (That one is told as soon as it's begun.)
  const fresh = visit(t, bit, null); click(fresh.at('begin:still')); await until(() => fresh.told.length);
  fresh.ways[0](); assert.deepEqual([fresh.back.length, !!fresh.at('begin:still')], [0, true], 'one screen back is where they were chosen'); fresh.ways[0]();
  // One that only got another picture, and one nobody touched.
  const more = visit(t, sleeps(bit), id); more.add(); more.ways[0]();
  const same = visit(t, sleeps(bit), id); same.ways[0]();
  assert.deepEqual([fresh, more, same].map(({ back: [{ begun }] }) => begun), [true, false, false]);
  for (const [{ back: [got] }, from] of [[fresh, bit], [more, sleeps(bit)]]) {
    const kept = [], work = createWork({ source: from, name: 'Bo' }, { kept: about => kept.push(about) });
    work.visited(got); work.removeOwn(got.id);
    assert.deepEqual(kept.map(({ begun }) => begun), [got.begun ? got.id : undefined, undefined], 'of that step only');
  }
});

test('its pictures made anew: known as long as that step is, and of the draft that stays', async () => {
  const design = build(bit, { name: 'Bo' }).design, { play, colors, follows } = animated(bit, 'sleep', 1), inIt = { design, colors, follows, reserved: Object.keys(colors), as: 'sleep', name: 'Nap', id };
  const work = createPlayWork({ ...inIt, play }), says = () => work.result().begun;
  assert.equal(says(), false);
  work.add(); assert.equal(says(), false);
  work.anew(); work.begin(work.ways()[0].id); assert.equal(says(), true);
  work.add(); assert.equal(says(), true, 'and whatever is done after that');
  work.undo(); work.undo(); assert.equal(says(), false);
  work.redo(); assert.equal(says(), true);
  // What can't be shown isn't what stays.
  const start = sleeps(bit), draft = createPlayDraft({ source: start, name: 'Bo', id, tell() {} }), [edited, anew] = [3, 4].map(squares => animated(bit, 'sleep', 1, { squares })), its = () => [draft.back().begun, draft.used().begun];
  assert.deepEqual(its(), [false, false]);
  draft.take(edited, null, false); assert.deepEqual(its(), [false, false]);
  draft.take(anew, null, true); assert.deepEqual(its(), [true, true]);
  draft.take(edited, null, false);
  await assert.rejects(draft.take(null, 'empty', true), { problem: 'empty' });
  assert.deepEqual(its(), [false, false]);
});

test('a host may close all of it while it’s told the last step, once the companion is back', async () => {
  for (const way of ['use', 'back']) {
    const page = openPage(), told = [], at = name => page.find(`[data-focus="${name}"]`), can = name => at(name) && at(name).getAttribute('aria-disabled') !== 'true';
    const editor = createEditor(page.body, { source: bit, name: 'Bo', check: async design => ({ design, notes: [] }), onChange(source) { told.push(source); if (page.find('.ed-play')) return; editor.destroy(); return Promise.reject(new Error('not kept')); } });
    click(at('tab:moves')); await until(() => can('own:make'), 'the way there');
    click(at('own:make')); click(at('begin:still')); await until(() => told.length, 'its pictures');
    await until(() => can(way), way);
    // (Its last answer says no. Nobody is there to read that, so it isn't an error either that the page would report. The first Back leads to
    // where the pictures were chosen.)
    if (way === 'back') click(at(way));
    click(at(way)); await editor.using();                      // (null for Back: there is nothing to wait for)
    await new Promise(done => setTimeout(done));
    assert.deepEqual([told.at(-1).plays.length, told.at(-1).picks.idle?.length ?? 0, page.body.children.length], [1, way === 'use' ? 4 : 0, 0], way);
  }
});

test('back at the first question, and on with what is there, by its button or with Undo: the next time the question is as it was left', async t => {
  const page = openPage(), editor = createEditor(page.body, { name: 'Bo', check: async design => ({ design, notes: [] }) }), at = name => page.find(`[data-focus="${name}"]`);
  t.after(() => editor.destroy());
  click(at('start:templates')); await until(() => page.find('[data-shape="blob"]'), 'the templates');
  click(at('start:shape:blob'));
  assert.equal(editor.back(), true);
  click(at('start:size:24'));
  for (const on of ['start:goOn', 'undo']) {
    click(at(on));
    assert.equal(at('start:goOn'), null, on);
    assert.equal(editor.back(), true);
    assert.deepEqual([at('start:templates').getAttribute('aria-expanded'), page.find('.ed-sizes .on').textContent], ['true', '24'], on);
  }
});

test('with its pointer play off a companion does nothing with the pointer, and the row’s head says so, whatever is picked', async t => {
  const own = keepPlay(bit, animated(bit, 'pointer', 1), { pick: true }).source, ready = { ...bit, picks: { pointer: 'nekochase' } };
  for (const [source, on, says] of [[own, true, own.plays[0].name], [own, false, 'Nothing'], [ready, true, 'Chases pointer'], [ready, false, 'Nothing']]) {
    const page = openPage(), editor = createEditor(page.body, { source, name: 'Bo', check: async design => ({ design, notes: [] }), isOn: () => on }), head = () => page.find('[data-focus="moment:pointer"] small')?.textContent;
    t.after(() => editor.destroy());
    click(page.find('[data-focus="tab:moves"]')); await until(() => head() === says, `“${says}” in the head, not “${head()}”`);
  }
  forAll.events = { pointer: false };
  t.after(() => { forAll.events = {}; });
  const page = openPage(), editor = createEditor(page.body, { source: own, name: 'Bo', check: async design => ({ design, notes: [] }), isOn: () => true });
  t.after(() => editor.destroy());
  click(page.find('[data-focus="tab:moves"]')); await until(() => page.find('[data-focus="moment:pointer"] small')?.textContent === 'Nothing', 'off for everyone is off, too');
});

test('that pointer play goes on again with “Use it” is told with the step, and holds when it’s opened again with that', async t => {
  const own = keepPlay(bit, animated(bit, 'pointer', 1), { pick: true }).source, wish = { enablePointer: true }, steps = [], used = [];
  const open = more => {
    const page = openPage(), editor = createEditor(page.body, { source: own, name: 'Bo', check: async design => ({ design, notes: [] }), isOn: () => false, ...more,
      onChange(...step) { steps.push(step); }, onDone({ source, enablePointer }) { used.push([source, enablePointer]); } });
    t.after(() => editor.destroy());
    const at = key => page.find(`[data-focus="${key}"]`);
    click(at('tab:moves'));
    return { at, editor, head: () => at('moment:pointer').querySelector('small').textContent, async uses() { const n = used.length; await until(() => at('use').getAttribute('aria-disabled') !== 'true', 'the preview'); click(at('use')); await until(() => used.length > n, 'it’s used'); return used.at(-1); } };
  };
  const first = open(), { name } = own.plays[0];
  await until(() => first.head() === 'Nothing', 'it’s off');
  click(first.at('moment:pointer')); click(first.at(`own:${id}`));
  assert.deepEqual(steps.map(([source, , more]) => [source === own || same(source, own), more]), [[true, wish]]);
  await until(() => first.head() === name, 'and will be on');
  first.editor.destroy();
  const again = open(wish);
  await until(() => again.head() === name, 'opened again it still will');
  assert.deepEqual(await again.uses(), [own, true]);
  assert.deepEqual(await open().uses(), [own, undefined], 'without that it stays off');
});

// (A copy of one of ours opens like that, and the copy can be the very same one twice.)
test('a source that begins gets a name for each of its colors, others each time, and one that goes on is the very same', t => {
  const page = openPage(), opened = own => { const editor = createEditor(page.body, { source: bit, name: 'Bo', check: async design => ({ design, notes: [] }), ...own }); t.after(() => editor.destroy()); return editor.now().source; };
  const [one, other] = [opened({ begins: true }), opened({ begins: true })], letters = Object.keys(bit.colors).sort();
  assert.deepEqual([one, other].map(({ names }) => Object.keys(names ?? {}).sort()), [letters, letters]);
  assert.ok(letters.every(ch => one.names[ch] !== other.names[ch]));
  assert.deepEqual([one, other].map(({ names, ...rest }) => rest), [bit, bit]);
  const again = opened({ source: one, begins: true });
  assert.ok(letters.every(ch => again.names[ch] !== one.names[ch]), 'also from one that has names');
  assert.deepEqual([opened(), opened({ source: one })].map((source, i) => source === [bit, one][i]), [true, true]);
});
