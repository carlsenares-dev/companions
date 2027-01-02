// The field for how long a picture shows (maker/editor/seconds.js): what can be typed, when it counts, and what it shows, by itself and
// beside the three speeds of the row and of the card. With a real mouse and keyboard: tools/webkit/play-editor.js, part playTime.
//   node --test tools/editor-seconds.test.mjs
import { click, on, openPage, press, send, type } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANGUAGES, setLanguage } from '../engine/i18n.js';
import { textsWith } from '../maker/editor/kit.js';
import { LEAST_MS, MOST_MS, createPlayWork } from '../maker/editor/play-work.js';

Object.assign(globalThis, { devicePixelRatio: 2, matchMedia: () => Object.assign(new EventTarget(), { matches: false }), ResizeObserver: class { observe() {} disconnect() {} } });
const { createSeconds, inSeconds, readSeconds } = await import('../maker/editor/seconds.js'), { createRow } = await import('../maker/editor/picture-row.js'), { createPlayCard } = await import('../maker/editor/play-card.js');

const t = textsWith(), at = name => `[data-focus="${name}"]`, read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

// The field on a page, for a picture of 0.2 s. leave(): the keyboard goes elsewhere.
function field(t_, ms = 200) {
  const page = openPage(), asked = [], outside = [], it = createSeconds({ t, label: 'Seconds', focus: 'time', on: { time: one => asked.push(one), done: () => asked.push('done') } });
  page.body.append(it.el); page.body.addEventListener('keydown', e => outside.push(e.key));
  t_.after(() => setLanguage('en'));
  it.show(ms, 'one');
  const input = page.find(at('time'));
  input.focus();
  return { it, input, asked, outside, leave: () => send(input, 'blur', { bubbles: false }) };
}

test('a number with a point or a comma, and nothing else', () => {
  for (const [text, ms] of Object.entries({ '0.13': 130, '0,13': 130, ' .5 ': 500, ',5': 500, '2': 2000, '2.': 2000, '0.4 s': 400, '0,4s': 400, '０．１３': 130, '-1': -1000, '99': 99000 })) assert.equal(Math.round(readSeconds(text)), ms, text);
  for (const text of ['', ' ', '.', ',', 's', '1.2.3', '1,2,3', '1 2', 'half', '1e3', '0x10', 'NaN', 'Infinity', '--1']) assert.equal(readSeconds(text), null, text);
});

test('it shows the sign of the menu’s language, all thousandths, and reads its own number back', t_ => {
  t_.after(() => setLanguage('en'));
  const signs = Object.fromEntries(Object.keys(LANGUAGES).map(code => { setLanguage(code); for (const ms of [80, 133, 200, 1250, 5000]) assert.equal(Math.round(readSeconds(String(inSeconds(ms)))), ms, `${code} ${ms}`); return [code, String(inSeconds(130))]; }));
  assert.deepEqual([signs.en, signs.de, signs.fr, signs.ja], ['0.13', '0,13', '0,13', '0.13']);
  setLanguage('de', read('i18n/de.json'));
  assert.deepEqual([t('play.for', { n: inSeconds(200) }), t('play.for', { n: inSeconds(1000) })], ['Für 0,2 Sekunden sichtbar', 'Für 1 Sekunde sichtbar']);
});

test('while somebody types nothing counts; Enter counts it once, and leaving after that adds nothing', t_ => {
  const { it, input, asked, leave, outside } = field(t_);
  assert.equal(input.value, '0.2');
  for (const text of ['', '9', '9.', '0', '0,1', '0,13']) { type(input, text); it.show(200, 'one'); assert.deepEqual([asked, input.value], [[], text], 'also when it’s drawn again'); }
  const event = press(input, 'Enter');
  assert.deepEqual([asked.splice(0), event.defaultPrevented, outside], [[130, 'done'], true, []]);
  it.show(130, 'one'); leave();
  assert.deepEqual([asked, input.value], [[], '0.13']);
});

test('leaving counts it too, and a number that is typed the same again is no change', t_ => {
  const { it, input, asked, leave } = field(t_);
  type(input, '0.45'); leave(); assert.deepEqual(asked.splice(0), [450]);
  it.show(450, 'one');
  type(input, ''); type(input, '0.45'); leave(); assert.deepEqual(asked, []);
  it.settle(); assert.deepEqual(asked, []);
  type(input, '1'); it.settle(); assert.deepEqual(asked, [1000], 'and so does whoever needs it now');
});

test('nothing or nonsense: the old number; Escape takes back the typing, then leaves the field, and nobody outside hears it', t_ => {
  const { input, asked, leave, outside } = field(t_);
  for (const text of ['', 'soon', '1.2.3']) { type(input, text); leave(); assert.deepEqual([asked, input.value], [[], '0.2'], text); }
  type(input, '3'); press(input, 'Escape');
  assert.deepEqual([input.value, asked], ['0.2', []]); leave(); assert.deepEqual(asked, []);
  press(input, 'Escape'); assert.deepEqual([asked, outside], [['done'], []]);
});

test('Enter while letters are being put together is the keyboard’s own', t_ => {
  const { input, asked } = field(t_);
  type(input, '１'); assert.equal(press(input, 'Enter', { isComposing: true }).defaultPrevented, false);
  assert.deepEqual(asked, []);
});

test('what is typed belongs to its picture: on another one it’s gone', t_ => {
  const { it, input, asked, leave } = field(t_);
  type(input, '3'); it.show(400, 'another'); leave();
  assert.deepEqual([input.value, asked], ['0.4', []]);
});

test('with several times the field is empty, and stays that way when nothing is typed', t_ => {
  const { it, input, asked, leave } = field(t_, null);
  assert.equal(input.value, ''); leave(); type(input, 'x'); leave(); assert.deepEqual([input.value, asked], ['', []]);
  type(input, '0.3'); leave(); assert.deepEqual(asked, [300]); it.show(300, 'one'); assert.equal(input.value, '0.3');
});

// The row and the card with the real work behind them, as the screen puts them together.
const ID = 'my-000000000001';
function together(t_, { as = 'idle', way = 'hop', view = 'front' } = {}) {
  const page = openPage(), work = createPlayWork({ design: read('companions/bit/design.json'), id: ID, as });
  work.begin(way, view);
  let steps = 0; const time = (ms, i) => { const was = work.now(); work.time(ms, i); if (work.now() !== was) steps++; show(); };
  const row = createRow(page.body, { t, on: { time, done() {}, open(i) { work.show(i); show(); } } }), card = createPlayCard(page.body, { t, on: { time: ms => time(ms), done() {} } });
  function show() { const all = work.row(), [{ ms, pace }] = all.pictures, isOne = all.pictures.every(one => one.ms === ms); row.show(all, { says: null }); card.show({ moments: work.moments(), as, open: 0, alone: false, pace: isOne ? pace : null, ms: isOne ? ms : null, back: false, clock: work.clock(), says: null, hidden: false }); }
  show(); t_.after(() => row.destroy());
  const one = page.find(at('row:seconds')), all = page.find(at('play:seconds')), put = (input, text) => { type(input, text); press(input, 'Enter'); };
  return { page, work, one, all, put, steps: () => steps, ms: () => work.row().pictures.map(({ ms }) => ms) };
}

test('one picture and all of them: outside of what is allowed it goes to the nearest, and each is one step of Undo', t_ => {
  const { work, one, all, put, steps, ms } = together(t_), was = ms();
  assert.ok(new Set(was).size > 1 && all.value === '' && readSeconds(one.value) === was[0], 'a hop has several times');
  put(one, '0,13'); assert.deepEqual([ms()[0], one.value, all.value, steps()], [130, '0.13', '', 1]);
  put(one, '0.01'); assert.deepEqual([ms()[0], one.value], [LEAST_MS, '0.08']);
  put(one, '77'); assert.deepEqual([ms()[0], one.value], [MOST_MS, '5']);
  put(all, '0.26'); assert.deepEqual([new Set(ms()), one.value, all.value, steps()], [new Set([260]), '0.26', '0.26', 4]);
  for (let i = 0; i < 4; i++) work.undo();
  assert.deepEqual(ms(), was);
});

test('pictures with the same speed and other times have no time of their own together', t_ => {
  const { page, one, all, put, ms } = together(t_);
  put(all, '0.2'); put(one, '0.21');
  assert.deepEqual([all.value, page.all('.ed-fast .on').length, page.find('.ed-fast small')?.textContent], ['', 0, t('play.mixed')], `${ms()}`);
  put(one, '0.2'); assert.deepEqual([all.value, page.find('.ed-fast .on').textContent, page.find('.ed-fast small')], ['0.2', 'Normal', null]);
});

test('where the moment has less time the field shows what counts', t_ => {
  const { one, all, put, ms, work } = together(t_, { as: 'dance' });
  put(all, '5');
  const counts = ms()[0];
  assert.ok(counts < 5000 && work.now().pictures[0].ms === 5000, `${counts}`);
  assert.deepEqual([one.value, all.value], Array(2).fill(String(inSeconds(counts))));
});

test('re-entering the shortened time with a comma leaves the dance unchanged', t_ => {
  const { one, all, put, ms, work, steps } = together(t_, { as: 'dance' });
  put(all, '5');
  const was = ms(), shown = one.value;
  assert.ok(shown.includes('.') && was[0] < 5000);
  put(one, shown.replace('.', ','));
  assert.deepEqual([ms(), steps(), work.can().undo], [was, 1, true]);
  work.undo();
  assert.notDeepEqual(ms(), was, 'the previous Undo step is the change to all pictures');
});

test('a time that shows already is no other one: typed another way, pressed as a speed, or beyond what is allowed', t_ => {
  const { page, one, all, put, ms, steps } = together(t_, { as: 'dance' });
  put(all, '5');
  const was = ms(), counts = String(was[0] / 1000);
  for (const text of [counts, counts.replace('.', ','), `${counts}0`, ` ${counts} s`]) { put(one, text); put(all, text); assert.deepEqual([ms(), steps(), one.value], [was, 1, counts], text); }
  put(all, '9'); assert.deepEqual([ms(), steps()], [was, 1], 'it’s 5 seconds for all of them already');
  // Twenty pictures of five seconds show for 0.4 each, and Long is that.
  const long = together(t_, { as: 'dance', way: 'still' });
  for (let i = 1; i < 20; i++) long.work.add();
  long.put(long.all, '5');
  assert.deepEqual([new Set(long.ms()), long.page.find(at('pace:slow')).getAttribute('aria-checked')], [new Set([400]), 'true']);
  click(long.page.find(at('pace:slow'))); click(long.page.find(at('fast:slow')));
  assert.deepEqual([new Set(long.ms()), long.steps()], [new Set([400]), 1]);
  click(long.page.find(at('pace:quick'))); assert.equal(long.steps(), 2);
  assert.ok(page);
});

test('a press that takes the keyboard away comes to its end first: the time counts right before its click', t_ => {
  const { it, input, asked } = field(t_), page = document.body, button = document.createElement('button'), blur = () => { button.focus(); send(input, 'blur', { bubbles: false }); }, wait = () => new Promise(done => setTimeout(done, 1));
  page.append(button); button.addEventListener('click', () => asked.push('click'));
  type(input, '1'); send(button, 'mousedown'); blur();
  assert.deepEqual([asked, input.value, it.isTyped()], [[], '1', true]);
  send(button, 'mouseup'); send(button, 'click');
  assert.deepEqual([asked.splice(0), it.isTyped()], [[1000, 'click'], false]);
  it.show(1000, 'one'); send(button, 'mousedown'); send(button, 'mouseup'); send(button, 'click'); assert.deepEqual(asked.splice(0), ['click'], 'once');
  return (async () => {
    // Let go somewhere else there is no click, and with a menu of the system not even that is heard.
    for (const ends of [() => send(page, 'mouseup'), () => send(page, 'mousemove', { buttons: 0 })]) {
      input.focus(); type(input, '2'); send(button, 'mousedown'); blur(); send(page, 'mousemove', { buttons: 1 }); assert.deepEqual(asked, []);
      ends(); await wait();
      assert.deepEqual(asked.splice(0), [2000]);
    }
    // Whoever needs it before that has it, and it counts once.
    input.focus(); type(input, '3'); send(button, 'mousedown'); blur(); it.settle(); send(button, 'mouseup'); send(button, 'click');
    assert.deepEqual(asked.splice(0), [3000, 'click']);
    // Without a press it's at once, also after one that is over.
    input.focus(); send(input, 'mousedown'); send(input, 'mouseup'); send(input, 'click'); type(input, '4'); blur(); assert.deepEqual(asked.splice(0), [4000]);
  })();
});

test('what is typed can be taken back from outside, and whoever asks hears that there is something', t_ => {
  const page = openPage(), asked = [], heard = [], it = createSeconds({ t, label: 'Seconds', focus: 'time', on: { time: ms => asked.push(ms), done() {}, typed: () => heard.push(it.isTyped()) } });
  page.body.append(it.el); it.show(200, 'one');
  const input = page.find(at('time')); input.focus();
  type(input, '3'); type(input, '34'); assert.deepEqual(heard.splice(0), [true]);
  it.forget(); assert.deepEqual([input.value, asked, heard.splice(0)], ['0.2', [], [false]]);
  it.forget(); it.settle(); assert.deepEqual([asked, heard], [[], []]);
  type(input, 'soon'); press(input, 'Enter'); assert.deepEqual([asked, heard.splice(0)], [[], [true, false]]);
  type(input, '3'); press(input, 'Escape'); type(input, '3'); it.show(400, 'another'); assert.deepEqual([asked, heard, input.value], [[], [true, false, true, false], '0.4']);
});

test('a speed can be pressed while a time is typed: its button is still the same one', t_ => {
  const { page, one, put, ms } = together(t_), slow = page.find(at('pace:slow')), all = page.find(at('fast:quick'));
  put(one, '1.5');
  assert.ok(slow === page.find(at('pace:slow')) && all === page.find(at('fast:quick')));
  assert.equal(slow.getAttribute('aria-checked'), 'true');
  click(slow); assert.equal(ms()[0], 400); assert.equal(one.value, '0.4');
  slow.focus(); press(on(), 'ArrowLeft'); assert.equal(ms()[0], 200); assert.equal(on().dataset.focus, 'pace:normal');
  click(all); assert.deepEqual(new Set(ms()), new Set([100]));
});
