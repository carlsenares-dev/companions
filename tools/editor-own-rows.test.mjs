// The animations somebody drew for their companion, as the tab "Animations" shows them (maker/editor/own-rows.js), by themselves on
// a page without a browser: what stands where, what a click asks for, why something can't be done, and where the keyboard is.
//   node --test tools/editor-own-rows.test.mjs
import { click, on, openPage, press } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { setLanguage } from '../engine/i18n.js';
import { look } from '../engine/lost.js';
import { textsWith } from '../maker/editor/kit.js';

Object.assign(globalThis, { devicePixelRatio: 2, matchMedia: () => ({ matches: false }), ResizeObserver: class { observe() {} disconnect() {} } });
const { createOwnRows } = await import('../maker/editor/own-rows.js'), { createMoments } = await import('../maker/editor/play-start.js');

const t = textsWith(), COLORS = { A: '#3db4f5', B: '#1b2a40' }, id = n => `my-${String(n).padStart(12, '0')}`, at = name => `[data-focus="${name}"]`;
const one = (n, { as = 'sleep', on: isOn = false, why = null, arts = [['AA', 'AA'], ['AB', 'AA'], ['AA', 'BA']] } = {}) => ({ id: id(n), play: { id: id(n), name: `Mine ${n}`, as, pictures: arts.map(art => ({ art, ms: 200 })) }, on: isOn, plays: isOn && !why, why });

function rows(list = [], more = {}) {
  const page = openPage(), asked = [], does = name => (...what) => asked.push([name, ...what]), owns = createOwnRows({ t, on: { pick: does('pick'), remove: does('remove'), change: does('change'), make: does('make') } });
  const show = (its = list, { as = 'sleep', gone = [], isFull = false, why = null, colors = COLORS } = {}) => owns.show({ own: { rows: { [as]: its }, gone, isFull }, colors, open: as, why });
  page.body.append(owns.top, owns.row(more.as ?? 'sleep'), owns.gone);
  show(list, more);
  return { ...page, owns, asked, show, names: () => page.all('.ed-own b').map(el => el.textContent), stops: () => page.all('.ed-own button').filter(el => el.tabIndex === 0).map(el => el.dataset.focus) };
}

test('without any there are the two ways to one: over all rows, and in the one that is open for its moment', () => {
  const { find, all, asked, owns } = rows();
  assert.deepEqual([all('button').map(el => el.textContent), owns.gone.hidden], [['Make your own animation', 'New'], true]);
  click(find(at('own:make'))); click(find(at('own:make:sleep')));
  assert.deepEqual(asked, [['make', null, 'own:make'], ['make', 'sleep', 'own:make:sleep']]);
});

test('the one for its moment speaks of one animation, not of companions that are new', t => {
  t.after(() => setLanguage('en'));
  setLanguage('es', { 'menu.moves.own.new': 'Nueva', 'menu.frame.newOnes': 'Nuevos' });
  assert.equal(rows().find(at('own:make:sleep')).textContent, 'Nueva');
});

for (const as of ['hop', 'travel', 'pointer', 'fight', 'win', 'lose']) test(`${as} has a named New button and keyboard choices`, () => {
  const page = rows([one(1, { as }), one(2, { as })], { as });
  const button = page.find(at('own:make:' + as));
  assert.equal(button.getAttribute('aria-label'), 'New animation: ' + t('when.' + as));
  const first = page.find(at('own:' + id(1)));
  first.focus();
  press(first, 'ArrowDown');
  assert.equal(page.find(at('own:' + id(2))).tabIndex, 0);
});

test('a flier can see and edit a saved trip but cannot start another', () => {
  const trip = one(1, { as: 'travel', why: 'kind', on: true });
  const { owns, find } = rows([trip], { as: 'travel' });
  assert.ok(find(at('own:make:travel')));
  owns.show({ own: { rows: { fly: [], travel: [trip] }, gone: [] }, colors: COLORS, open: 'travel' });
  assert.ok(!find(at('own:make:travel')));
  assert.equal(find(at('own:' + id(1))).querySelector('small').textContent, 'Can’t play');
  assert.ok(find(at('own:change:' + id(1))));
});

test('each has its picture, its name, and two buttons that are named after it', () => {
  const { find, names, asked, all } = rows([one(1, { on: true }), one(2)]), face = find(at(`own:${id(1)}`));
  assert.deepEqual([names(), all('.ed-tile').map(el => [el.className, el.getAttribute('aria-pressed')])], [['Mine 1', 'Mine 2'], [['ed-tile on', 'true'], ['ed-tile', 'false']]]);
  assert.deepEqual(['change', 'delete'].map(what => find(at(`own:${what}:${id(2)}`))).map(el => [el.textContent, el.getAttribute('aria-label')]), [['Change', 'Change “Mine 2”'], ['Delete', 'Delete “Mine 2”']]);
  assert.equal(face.querySelector('small').hidden, true);
  // The middle one of its pictures: there the second square is another color.
  assert.ok(face.querySelector('canvas').width > 0);
  for (const key of [`own:${id(1)}`, `own:change:${id(2)}`, `own:delete:${id(1)}`]) click(find(at(key)));
  assert.deepEqual(asked, [['pick', id(1)], ['change', id(2), `own:change:${id(2)}`], ['remove', id(1)]]);
});

test('where several can be on each has a mark for it: for now and then, and of the dances', () => {
  const marks = as => rows([one(1, { as, on: true }), one(2, { as })], { as }).all('.ed-own .ed-tile i').length;
  assert.deepEqual(['idle', 'dance', 'sleep', 'walk'].map(marks), [2, 2, 0, 0]);
});

test('its picture is drawn again only when it is another, or in other colors', () => {
  const list = [one(1)], { find, show } = rows(list), canvas = find('.ed-own canvas'), wide = canvas.width;
  canvas.width = 1; show(); assert.equal(canvas.width, 1);
  show(list, { colors: { ...COLORS } }); assert.equal(canvas.width, wide);
});

test('the pictures the browser has lost are there again, each in a size that is set anew, and none after the editor is gone', () => {
  const { all, owns, show } = rows([one(1), one(2)], { gone: [one(3, { as: 'walk', why: 'walk' })] }), done = [], canvases = all('.ed-own canvas');
  assert.equal(canvases.length, 3);
  canvases.forEach((canvas, i) => {
    const pen = canvas.getContext('2d'), fill = pen.fillRect.bind(pen), { width } = canvas;
    Object.defineProperty(canvas, 'width', { get: () => canvas.painted.width, set(v) { canvas.painted.width = v; if (v === width) done.push(`${i} size`); } });
    pen.fillRect = (...box) => { fill(...box); done.push(`${i} ${pen.fillStyle}`); };
  });
  // (The middle picture of each: two rows of two pixels, one of them in the other color.)
  const again = i => [`${i} size`, ...[COLORS.A, COLORS.B, COLORS.A, COLORS.A].map(color => `${i} ${color}`)];
  look(true); assert.deepEqual(done.splice(0), [0, 1, 2].flatMap(again));
  show(); assert.deepEqual(done, [], 'nothing is different about them');
  owns.destroy(); look(true); assert.deepEqual(done, []);
});

test('one that is on and isn’t played says why', () => {
  const { find } = rows([one(1, { on: true, why: 'size' })]), face = find(at(`own:${id(1)}`));
  assert.deepEqual([face.className, face.getAttribute('aria-pressed'), face.querySelector('small').textContent], ['ed-tile ed-waits', 'true', t('own.no.size')]);
  for (const why of ['size', 'empty', 'room', 'walk', 'fly']) assert.ok(t(`own.no.${why}`)?.length > 10, why);
});

test('one whose moment is gone stands under the rows, with only Change and Delete, and says why', () => {
  const { owns, find, asked, stops } = rows([], { gone: [one(1, { as: 'walk', why: 'walk' })] }), { gone } = owns;
  assert.deepEqual([gone.hidden, gone.querySelectorAll('button').map(el => el.textContent), gone.querySelector('small').textContent], [false, ['Change', 'Delete'], t('own.no.walk')]);
  assert.deepEqual(stops(), [`own:change:${id(1)}`, `own:delete:${id(1)}`]);
  click(find('.ed-own .ed-tile')); assert.deepEqual(asked, []);
  assert.equal(owns.focus(id(1)), true);
});

test('when there can’t be one more, both ways say so, and the ones there are can still be changed', () => {
  const list = [one(1)], { find, asked, show } = rows(list, { isFull: true }), says = t('own.most', { n: 16 });
  for (const key of ['own:make', 'own:make:sleep']) {
    const el = find(at(key)), line = el.parentNode.querySelector('.ed-words');
    click(el);
    assert.deepEqual([el.getAttribute('aria-disabled'), el.title, line.hidden, line.textContent], ['true', says, false, says], key);
  }
  assert.deepEqual(asked, []);
  click(find(at(`own:change:${id(1)}`))); assert.equal(asked.length, 1);
  show(list); assert.deepEqual([find(at('own:make')).getAttribute('aria-disabled'), find(at('own:make')).parentNode.querySelector('.ed-words').hidden], [null, true]);
});

test('while nothing can be drawn at all, Change is closed too; only for a moment, there is no line for it', () => {
  const list = [one(1)], { find, asked, show, all } = rows(list, { why: { text: 'Color a few squares first.', isBrief: false } });
  for (const key of ['own:make', 'own:make:sleep', `own:change:${id(1)}`]) { click(find(at(key))); assert.deepEqual([find(at(key)).getAttribute('aria-disabled'), find(at(key)).title], ['true', 'Color a few squares first.'], key); }
  assert.deepEqual([asked, find('.ed-words').hidden], [[], false]);
  click(find(at(`own:delete:${id(1)}`))); assert.deepEqual(asked, [['remove', id(1)]], 'it can still go');
  show(list, { why: { text: 'Keeping…', isBrief: true } });
  assert.deepEqual([all('.ed-words').every(el => el.hidden), find(at('own:make')).title], [true, 'Keeping…']);
});

test('for the keyboard they are one stop, with the Change and the Delete of the one it is on', () => {
  const { find, focus, stops } = rows([1, 2, 3].map(n => one(n)));
  assert.deepEqual(stops(), ['', 'change:', 'delete:'].map(what => `own:${what}${id(1)}`));
  find(at(`own:${id(1)}`)).focus(); press(on(), 'ArrowDown');
  assert.deepEqual([focus(), stops()], [`own:${id(2)}`, ['', 'change:', 'delete:'].map(what => `own:${what}${id(2)}`)]);
  find(at(`own:change:${id(2)}`)).focus(); press(on(), 'ArrowRight');
  assert.equal(focus(), `own:change:${id(3)}`, 'from a Change to the next one');
  press(on(), 'ArrowDown'); assert.equal(focus(), `own:change:${id(3)}`, 'it ends there');
  press(on(), 'Home'); assert.equal(focus(), `own:change:${id(1)}`);
  const event = press(on(), 'ArrowDown', { metaKey: true }); assert.deepEqual([event.defaultPrevented, focus()], [false, `own:change:${id(1)}`]);
});

test('with one deleted the keyboard goes to the one that has its place, never to its Delete, and at last to the way to a new one', () => {
  const list = [1, 2, 3].map(n => one(n)), { find, focus, show } = rows(list);
  find(at(`own:delete:${id(2)}`)).focus();
  show([list[0], list[2]]); assert.equal(focus(), `own:${id(3)}`);
  find(at(`own:delete:${id(3)}`)).focus(); show([list[0]]); assert.equal(focus(), `own:${id(1)}`);
  show([]); assert.equal(focus(), 'own:make:sleep');
  // Under the rows.
  const gone = [one(4, { as: 'walk', why: 'walk' })]; show([], { gone });
  find(at(`own:delete:${id(4)}`)).focus(); show([]); assert.equal(focus(), 'own:make');
});

test('where none of the moments is the one it was made for, the first is where the keyboard comes in', () => {
  const page = openPage(), moments = ['sleep', 'attack', 'idle'].map(as => ({ as, why: null })), stops = as => { page.body.replaceChildren(); createMoments(page.body, t, { pick() {} }).show({ moments, as }); return page.all('.ed-choice').map(el => [el.tabIndex, el.getAttribute('aria-checked')].join()); };
  assert.deepEqual(stops('walk'), ['0,false', '-1,false', '-1,false']);
});
