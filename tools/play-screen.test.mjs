// The parts of the editor of an animation (maker/editor/play-start.js, picture-row.js, play-card.js), each by itself on a page
// without a browser: what they show, what a click or a key asks for, and where the keyboard is afterwards. The whole screen is
// in tools/webkit/play-editor.js.
//   node --test tools/play-screen.test.mjs
import { click, on, openPage, press, send } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { textsWith } from '../maker/editor/kit.js';
import { roundMs } from '../engine/play-pictures.js';

Object.assign(globalThis, { devicePixelRatio: 2, matchMedia: () => Object.assign(new EventTarget(), { matches: false }), ResizeObserver: class { observe() {} disconnect() {} } });
const { createPlayStart } = await import('../maker/editor/play-start.js'), { createRow } = await import('../maker/editor/picture-row.js'), { createPlayCard } = await import('../maker/editor/play-card.js');

const t = textsWith(), at = name => `[data-focus="${name}"]`, COLORS = { A: '#3db4f5' };
const picture = (key, ms = 200) => ({ key, ms, pace: ms === 200 ? 'normal' : ms < 200 ? 'quick' : 'slow', art: ['.AA.', 'AAAA'] });
// Writes down what a part asks for.
const asks = (...names) => { const asked = []; return { asked, on: Object.fromEntries(names.map(name => [name, (...with_) => asked.push([name, ...with_])])) }; };
const way = (id, n, view = 'front') => ({ id, colors: COLORS, play: { as: 'idle', view, back: false, times: 1, pictures: Array.from({ length: n }, (_, i) => picture(i)) } });

function start(t_, more = {}) {
  const page = openPage(), { asked, on: does } = asks('moment', 'look', 'begin', 'stay'), it = createPlayStart(page.body, { t, name: 'Bit', on: does });
  t_.after(() => it.destroy());
  const every = { ways: [way('hop', 6), way('wave', 4)], free: ['front', 'side'].map(view => ({ ...way('still', 1, view), view })), moments: [{ as: 'idle', why: null }, { as: 'walk', why: null }, { as: 'fly', why: 'kind' }], as: 'idle', views: ['front', 'side'], view: 'front', says: null, goes: 0, ...more };
  it.show(every); it.focus();
  return { ...page, it, asked };
}

test('it asks what the companion should do, the keyboard on the first, and one click begins', t_ => {
  const { find, all, focus, asked } = start(t_);
  assert.deepEqual([find('h1').textContent, focus()], [t('play.begin', { name: 'Bit' }), 'begin:still']);
  assert.deepEqual(all('.ed-begin').map(el => [el.querySelector('b').textContent, el.querySelector('small')?.textContent]), [['Front', undefined], ['Side', undefined], ['Hop', '6 pictures'], ['Wave', '4 pictures']]);
  assert.deepEqual(all('h2').map(el => el.textContent), ['Color it yourself', 'Templates']);
  press(on(), 'ArrowRight');
  assert.equal(focus(), 'begin:still:side', 'the arrows go along them');
  click(find(at('begin:still:side')));
  click(find(at('begin:hop')));
  assert.deepEqual(asked, [['begin', 'still', 'side'], ['begin', 'hop', 'front']]);
  assert.equal(find(at('begin:stay')), null, 'nothing is there to stay with');
});

test('once somebody has said what it’s for, that stands there in one line, and the others behind its button', t_ => {
  const { it, find, all, focus, asked } = start(t_), radios = () => all('[role="radio"]').filter(el => el.dataset.focus.startsWith('when:')).length, opens = () => find(at('when:change'));
  const show = as => it.show({ ways: [way('hop', 6), way('still', 1)], moments: [{ as: 'idle', why: null }, { as: 'walk', why: null }, { as: 'fly', why: 'kind' }], as, views: ['front'], view: 'front', says: null, goes: 0 });
  assert.deepEqual([find('.ed-for b').textContent, radios(), opens().getAttribute('aria-expanded')], [t('when.idle'), 0, 'false']);
  click(opens());
  assert.deepEqual([radios(), opens().getAttribute('aria-expanded'), focus()], [3, 'true', 'when:change']);
  click(find(at('when:fly')));
  assert.deepEqual([asked.at(-1), radios()], [['moment', 'fly'], 3], 'one that can’t be leaves them open');
  click(find(at('when:walk'))); show('walk');
  assert.deepEqual([asked.at(-1), find('.ed-for b').textContent, radios(), focus()], [['moment', 'walk'], t('when.walk'), 0, 'when:change']);
  click(opens()); click(opens()); assert.equal(radios(), 0, 'pressed again they go');
});

test('while nobody has said what it’s for, nothing is asked about that', t_ => {
  const { it, find, all } = start(t_, { as: null });
  assert.deepEqual([find('.ed-begin-head').hidden, all('[data-focus]').filter(el => el.dataset.focus.startsWith('when:')).length], [true, 0]);
  assert.deepEqual(all('.ed-begin').map(el => el.dataset.focus), ['begin:still', 'begin:still:side', 'begin:hop', 'begin:wave']);
  it.show({ ways: [way('hop', 6)], free: [], moments: [{ as: 'idle', why: null }, { as: 'walk', why: null }], as: 'walk', views: ['front'], view: 'front', says: null, goes: 0 });
  assert.deepEqual([find('.ed-begin-head').hidden, find('.ed-for b').textContent], [false, t('when.walk')], 'once somebody has, it stands there');
});

test('the others come with one press on “More movements”, after the first, and stay', t_ => {
  const more = (id, n) => ({ ...way(id, n), more: true }), first = [way('hop', 6), way('wave', 4)], others = [more('crouch', 5), more('shiver', 8)], ids = () => all('.ed-begin').map(el => el.dataset.focus.slice(6)).join();
  const every = { free: [{ ...way('still', 1), view: 'front' }], moments: [{ as: 'idle', why: null }], as: null, views: ['front', 'side'], view: 'front', says: null, goes: 0 };
  const { it, find, all, focus, asked } = start(t_, { ...every, ways: [...first, ...others] }), press_ = () => find(at('begin:more'));
  assert.deepEqual([ids(), press_().textContent], ['still,hop,wave', 'More movements']);
  press_().focus(); press(press_(), 'Enter');
  assert.deepEqual([ids(), press_(), focus()], ['still,hop,wave,crouch,shiver', null, 'begin:crouch'], 'the keyboard is on the first of them');
  press(on(), 'ArrowRight'); assert.equal(focus(), 'begin:shiver');
  press(on(), 'Home'); assert.equal(focus(), 'begin:hop', 'all of them are one row for the keys');
  click(find(at('begin:shiver'))); assert.deepEqual(asked, [['begin', 'shiver', 'front']]);
  // Another side, and another moment with other tiles.
  it.show({ ...every, ways: [way('step', 4, 'side'), more('nod', 5)], view: 'side' }); assert.deepEqual([ids(), press_()], ['still,step,nod', null]);
  // Where there are none of the first few, or no others, there is nothing to press.
  const only = start(t_, { ...every, ways: others }); assert.deepEqual([only.all('.ed-begin').length, only.find(at('begin:more'))], [3, null]);
  const none = start(t_, { ...every, ways: first }); assert.deepEqual([none.all('.ed-begin').length, none.find(at('begin:more'))], [3, null]);
});

test('its pictures stand still, and one plays once when the pointer comes onto it', t_ => {
  const { requestAnimationFrame: was } = globalThis, waits = [];
  globalThis.requestAnimationFrame = does => waits.push(does);
  t_.after(() => { globalThis.requestAnimationFrame = was; });
  // (The third of them is the one that differs from how it stands.)
  const hop = way('hop', 6); hop.play.pictures[2].art = ['AAAA', '.AA.'];
  const drawn = [], { find } = start(t_, { ways: [hop, way('still', 1)] }), canvas = find(`${at('begin:hop')} canvas`), pen = canvas.getContext('2d'), { fillRect } = pen;
  assert.equal(waits.length, 0, 'nothing moves by itself');
  pen.fillRect = (...all) => { drawn.push(all.slice(0, 2).join()); return fillRect?.apply(pen, all); };
  const on = () => send(find(at('begin:hop')), 'pointerenter'), round = roundMs({ ...hop.play, steps: hop.play.pictures.map(({ ms }, i) => [i, ms]) });
  on(); on();
  assert.equal(waits.length, 1);
  let frames = 0;
  for (let time = 1000; waits.length; time += 50) { waits.shift()(time); frames++; assert.ok(frames < 200, 'it ends'); }
  assert.ok(drawn.length > 0 && frames * 50 >= round && frames * 50 <= round + 100, `one round: ${frames} frames`);
  on(); assert.equal(waits.length, 1, 'and again the next time');
});

test('the moment and the side are chosen over them, and the keyboard goes along', t_ => {
  const { it, all, find, focus, asked } = start(t_);
  click(find(at('when:change')));
  assert.equal(all(`${at('when:fly')}.ed-cant`).length, 1, 'what it can’t be for says so');
  find(at('when:idle')).focus(); press(on(), 'ArrowRight');
  assert.deepEqual([asked.at(-1), focus()], [['moment', 'walk'], 'when:walk']);
  click(find(at('view:side')));
  assert.deepEqual(asked.at(-1), ['look', 'side']);
  it.show({ ways: [way('step', 4)], free: [{ ...way('still', 1), view: 'side' }], moments: [{ as: 'idle', why: null }, { as: 'walk', why: null }], as: 'walk', views: ['side'], view: 'side', says: null, goes: 0 });
  assert.equal(find(at('view:side')), null, 'one side alone isn’t asked for');
  assert.deepEqual(all('.ed-begin').map(el => el.dataset.focus), ['begin:still', 'begin:step']);
  it.focus(); assert.equal(focus(), 'begin:still');
});

test('the line under them says what comes next', t_ => {
  const { it, find } = start(t_), moments = ['idle', 'walk', 'sleep', 'attack'].map(as => ({ as, why: null })), says = as => { it.show({ ways: [], free: [{ ...way('still', 1), view: 'front' }], moments, as, views: ['front'], view: 'front', says: null, goes: 0 }); return find('.ed-begin-foot').textContent; };
  assert.deepEqual(moments.map(({ as }) => says(as)), Array(4).fill('Click one, then change it picture by picture.'));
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
  show(list.slice(0, 10)); assert.equal(add().textContent, 'Duplicate'); click(add());
  show(list.slice(0, 22)); assert.equal(add().textContent, 'Duplicate (2 more fit)');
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

test('the card has what is one for all pictures', t_ => {
  const page = openPage(), { asked, on: does } = asks('moment', 'time', 'back', 'often', 'anew'), it = createPlayCard(page.body, { t, on: does });
  const show = more => it.show({ moments: [{ as: 'idle', why: null }, { as: 'sleep', why: null }], as: 'idle', alone: false, pace: null, ms: null, back: false, clock: { times: 1, most: 3 }, says: null, hidden: false, ...more });
  show();
  assert.deepEqual([page.all('.ed-fast .on').length, page.find('.ed-times').textContent], [0, 'Plays once'], 'none is chosen when the pictures differ');
  assert.equal(page.find('.ed-fast small').textContent, t('play.mixed'), 'and it says so');
  // When it plays, as where it begins: one line, and the others behind its button.
  const moments = () => page.all('.ed-when [role="radio"]').length;
  assert.deepEqual([page.find('.ed-for b').textContent, moments()], [t('when.idle'), 0]);
  click(page.find(at('when:change'))); assert.equal(moments(), 2);
  click(page.find(at('when:sleep'))); assert.deepEqual([asked.splice(0), moments(), page.focus()], [[['moment', 'sleep']], 0, 'when:change']);
  click(page.find(at('fast:slow'))); click(page.find(at('times:minus'))); click(page.find(at('times:plus'))); click(page.find(at('play:anew')));
  assert.deepEqual(asked, [['time', 400], ['often', 2], ['anew']]);
  show({ as: 'sleep', pace: 'slow', clock: { times: null, most: null } });
  assert.deepEqual([page.find('.ed-times'), page.find('.ed-fast .on').textContent, page.find('.ed-fast small')], [null, 'Slow', null]);
  // The one it was made for isn't there any more: all there are stay to choose from while the keyboard goes along them.
  show({ as: 'walk' }); assert.deepEqual([page.find('.ed-for'), moments()], [null, 2]);
  page.find(at('when:idle')).focus(); press(on(), 'ArrowRight'); show({ as: 'sleep' }); assert.deepEqual([page.find('.ed-for b').textContent, moments(), page.focus()], [t('when.sleep'), 2, 'when:sleep']);
  show({ alone: true, pace: 'slow' });
  assert.deepEqual([page.find('.ed-fast'), page.find('.ed-switch'), page.find('.ed-times')], [null, null, null], 'one picture has its speed in the row, and nothing to go back or round');
  assert.ok(page.find(at('play:anew')));
  show({ hidden: true }); assert.equal(page.find('.ed-play-card').hidden, true);
});
