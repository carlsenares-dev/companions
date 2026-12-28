// The parts of the editor of an animation (maker/editor/play-start.js, picture-row.js, play-card.js), each by itself on a page
// without a browser: what they show, what a click or a key asks for, and where the keyboard is afterwards. The whole screen is
// in tools/webkit/play-editor.js.
//   node --test tools/play-screen.test.mjs
import { click, on, openPage, press } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { textsWith } from '../maker/editor/kit.js';

Object.assign(globalThis, { devicePixelRatio: 2, matchMedia: () => Object.assign(new EventTarget(), { matches: false }), ResizeObserver: class { observe() {} disconnect() {} } });
const { createPlayStart } = await import('../maker/editor/play-start.js'), { createRow } = await import('../maker/editor/picture-row.js'), { createPlayCard } = await import('../maker/editor/play-card.js');

const t = textsWith(), at = name => `[data-focus="${name}"]`, COLORS = { A: '#3db4f5' };
const picture = (key, ms = 200) => ({ key, ms, pace: ms === 200 ? 'normal' : ms < 200 ? 'quick' : 'slow', art: ['.AA.', 'AAAA'] });
// Writes down what a part asks for.
const asks = (...names) => { const asked = []; return { asked, on: Object.fromEntries(names.map(name => [name, (...with_) => asked.push([name, ...with_])])) }; };
const way = (id, n) => ({ id, colors: COLORS, play: { as: 'idle', back: false, times: 1, pictures: Array.from({ length: n }, (_, i) => picture(i)) } });

function start(t_, more = {}) {
  const page = openPage(), { asked, on: does } = asks('moment', 'look', 'begin', 'stay'), it = createPlayStart(page.body, { t, name: 'Bit', on: does });
  t_.after(() => it.destroy());
  const every = { ways: [way('hop', 6), way('still', 1)], moments: [{ as: 'idle', why: null }, { as: 'walk', why: null }, { as: 'fly', why: 'kind' }], as: 'idle', views: ['front', 'side'], view: 'front', says: null, goes: 0, ...more };
  it.show(every); it.focus();
  return { ...page, it, asked };
}

test('it asks what the companion should do, the keyboard on the first, and one click begins', t_ => {
  const { find, all, focus, asked } = start(t_);
  assert.deepEqual([find('h1').textContent, focus()], [t('play.begin', { name: 'Bit' }), 'begin:hop']);
  assert.deepEqual(all('.ed-begin').map(el => [el.querySelector('b').textContent, el.querySelector('small').textContent]), [['Hop', '6 pictures'], ['As it stands', 'Move it yourself']]);
  press(on(), 'ArrowRight');
  assert.equal(focus(), 'begin:still', 'the arrows go along them');
  click(find(at('begin:hop')));
  assert.deepEqual(asked, [['begin', 'hop']]);
  assert.equal(find(at('begin:stay')), null, 'nothing is there to stay with');
});

test('under them stands when that is, for now and then and for a dance, whose names don’t say it', t_ => {
  const { it, find } = start(t_), says = as => { it.show({ ways: [way('still', 1)], moments: ['idle', 'dance', 'walk'].map(as => ({ as, why: null })), as, views: ['front'], view: 'front', says: null, goes: 0 }); return find('.ed-hint').textContent; };
  assert.deepEqual(['idle', 'dance', 'walk'].map(says), ['beginIdle', 'beginDance', 'beginHow'].map(one => t(`play.${one}`)));
  assert.equal(find(at('when:dance')).textContent, t('when.dance'));
});

test('the moment and the side are chosen over them, and the keyboard goes along', t_ => {
  const { it, all, find, focus, asked } = start(t_);
  assert.equal(all(`${at('when:fly')}.ed-cant`).length, 1, 'what it can’t be for says so');
  find(at('when:idle')).focus(); press(on(), 'ArrowRight');
  assert.deepEqual([asked.at(-1), focus()], [['moment', 'walk'], 'when:walk']);
  click(find(at('view:side')));
  assert.deepEqual(asked.at(-1), ['look', 'side']);
  it.show({ ways: [way('step', 4), way('still', 1)], moments: [{ as: 'idle', why: null }, { as: 'walk', why: null }], as: 'walk', views: ['side'], view: 'side', says: null, goes: 0 });
  assert.equal(find(at('view:side')), null, 'one side alone isn’t asked for');
  it.focus(); assert.equal(focus(), 'begin:step');
});

test('the line under them says what "Now and then" is, and for the others what comes next', t_ => {
  const { it, find } = start(t_), moments = ['idle', 'walk', 'sleep', 'attack'].map(as => ({ as, why: null })), says = as => { it.show({ ways: [way('still', 1)], moments, as, views: ['front'], view: 'front', says: null, goes: 0 }); return find('.ed-begin-foot').textContent; };
  assert.deepEqual(moments.map(({ as }) => says(as)), ['It does this by itself now and then. Click one, then change it picture by picture.', ...Array(3).fill('Click one. Then change what you like, picture by picture.')]);
});

test('with pictures already it says that they go, and there is a way back to them', t_ => {
  const { find, asked } = start(t_, { goes: 6 });
  assert.ok(find('.ed-begin-foot').textContent.includes('Your 6 pictures go then. Undo brings them back.'));
  click(find(at('begin:stay')));
  assert.deepEqual(asked, [['stay']]);
});

function row(t_, keys = [1, 2, 3], more = {}) {
  const page = openPage(), { asked, on: does } = asks('open', 'add', 'shift', 'remove', 'time'), it = createRow(page.body, { t, on: does });
  t_.after(() => it.destroy());
  const show = (list, open = 0, { says = null, back = false } = {}) => it.show({ pictures: list.map(one => (typeof one === 'object' ? one : picture(one))), colors: COLORS, open, back }, { says });
  show(keys, 0, more);
  return { ...page, it, asked, show, cards: () => page.all('.ed-picture').map(el => el.dataset.focus.split(':')[1]).join('') };
}

test('a click opens a picture, and the line does what it says with the one that is open', t_ => {
  const { show, find, all, asked, cards } = row(t_);
  assert.deepEqual([cards(), all('.ed-picture').map(el => el.getAttribute('aria-label')).join(' | ')], ['123', 'Picture 1 of 3, Normal | Picture 2 of 3, Normal | Picture 3 of 3, Normal']);
  click(find(at('picture:3'))); show([1, 2, 3], 2);
  assert.deepEqual([asked.at(-1), find('.ed-label').textContent, find(at('picture:3')).getAttribute('aria-pressed')], [['open', 2], 'Picture 3 of 3', 'true']);
  for (const [name, does] of [['row:add', ['add']], ['row:left', ['shift', 2, 1]], ['row:trash', ['remove', 2]], ['pace:slow', ['time', 400, 2]]]) { click(find(at(name))); assert.deepEqual(asked.at(-1), does, name); }
  show([picture(1, 100), picture(2, 400)], 1);
  assert.deepEqual([all('.ed-picture small').map(el => el.textContent).join(), find('.ed-row-line .on').textContent], ['Short,Long', 'Long'], 'for one picture it’s how long that stays');
  show([1, 2, 3], 2);
  const n = asked.length; click(find(at('row:right')));
  assert.deepEqual([asked.length, find(at('row:right')).getAttribute('title')], [n, t('play.isLast')], 'what can’t be done says why, and does nothing');
});

test('how many more pictures fit is said when it’s few, and why there is no more', t_ => {
  const { show, find, asked } = row(t_), add = () => find(at('row:add'));
  const list = Array.from({ length: 24 }, (_, i) => i + 1);
  show(list.slice(0, 10)); assert.equal(add().textContent, 'Add a picture'); click(add());
  show(list.slice(0, 22)); assert.equal(add().textContent, 'Add a picture (2 more fit)');
  show(list); click(add());
  assert.deepEqual([asked, add().getAttribute('aria-disabled'), add().getAttribute('title')], [[['add']], 'true', t('play.most', { n: 24 })]);
});

test('the keyboard stays in the row, also when the picture it was on is gone', t_ => {
  const { show, find, focus, cards } = row(t_);
  find(at('picture:2')).focus(); show([1, 3], 1);
  assert.deepEqual([cards(), focus()], ['13', 'picture:3']);
  show([3, 1], 0); assert.deepEqual([cards(), focus()], ['31', 'picture:3'], 'moved, it’s the same one');
});

test('behind the last picture it says that it goes back, and beside the only one how it comes to move', t_ => {
  const { show, find } = row(t_), end = () => (find('.ed-row-end').hidden ? null : find('.ed-row-end').textContent);
  assert.equal(end(), null);
  show([1, 2, 3], 0, { back: true }); assert.equal(end(), t('play.andBack'));
  show([1], 0, { back: true }); assert.equal(end(), t('play.alone'));
  show([1, 2], 1); assert.equal(end(), null);
});

test('the one that is on in the preview is marked, and only that one', t_ => {
  const { it, all, show } = row(t_), marked = () => all('.ed-on').map(el => el.dataset.focus).join();
  it.mark(1); assert.equal(marked(), 'picture:2');
  it.mark(2); assert.equal(marked(), 'picture:3');
  show([1, 2], 0); assert.equal(marked(), '', 'it went with its picture');
  it.mark(0); it.mark(null); assert.equal(marked(), '');
});

test('the card has what is one for all pictures', t_ => {
  const page = openPage(), { asked, on: does } = asks('moment', 'time', 'back', 'often', 'anew'), it = createPlayCard(page.body, { t, on: does });
  const show = more => it.show({ moments: [{ as: 'idle', why: null }, { as: 'sleep', why: null }], as: 'idle', alone: false, pace: null, back: false, clock: { times: 1, most: 3 }, says: null, hidden: false, ...more });
  show();
  assert.deepEqual([page.all('.ed-fast .on').length, page.find('.ed-times').textContent], [0, 'Plays once'], 'none is chosen when the pictures differ');
  assert.equal(page.find('.ed-fast small').textContent, t('play.mixed'), 'and it says so');
  click(page.find(at('fast:slow'))); click(page.find(at('times:minus'))); click(page.find(at('times:plus'))); click(page.find(at('play:anew')));
  assert.deepEqual(asked, [['time', 400], ['often', 2], ['anew']]);
  show({ as: 'sleep', pace: 'slow', clock: { times: null, most: null } });
  assert.deepEqual([page.find('.ed-times'), page.find('.ed-fast .on').textContent, page.find('.ed-fast small')], [null, 'Slow', null]);
  show({ alone: true, pace: 'slow' });
  assert.deepEqual([page.find('.ed-fast'), page.find('.ed-switch'), page.find('.ed-times')], [null, null, null], 'one picture has its speed in the row, and nothing to go back or round');
  assert.ok(page.find(at('play:anew')));
  show({ hidden: true }); assert.equal(page.find('.ed-play-card').hidden, true);
});
