// The editor's moving picture with one animation over and over (maker/editor/preview.js): its buttons, and what it asks of
// the live preview, whose frame is only pretended here.
//   node --test tools/editor-preview.test.mjs
import { click, openPage, until } from './lib/pretend-page.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const MY = 'my-000000000001', OTHER = 'my-000000000002';
let hear = null;
const calm = { matches: false };
class Watcher { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { IntersectionObserver: Watcher, location: { origin: 'https://app.test' }, matchMedia: () => calm, addEventListener: (_, listener) => { hear = listener; }, removeEventListener() {} });
const { createPreview } = await import('../maker/editor/preview.js');

// A preview whose frame is ready. frame: what it got of a kind; say: it says something; button(name): one of its buttons,
// { on, off: whether it can't be pressed, press }.
async function open(t, { less = false } = {}) {
  calm.matches = less;
  const page = openPage(), faults = [], got = [];
  const preview = createPreview(page.body, { t: name => name, check: async design => ({ design, notes: [] }), on: { fault: about => faults.push(about), hat() {} } });
  t.after(() => preview.destroy());
  const el = page.find('iframe'), contentWindow = el.contentWindow = { postMessage: data => got.push(data) };
  const say = (type, data) => hear({ source: contentWindow, origin: location.origin, data: { stage: Number(el.src.split('#')[1]), type, ...data } });
  say('ready');
  const button = name => { const one = page.find(`[data-focus="play:${name}"]`); return { on: one.getAttribute('aria-pressed') === 'true', off: one.getAttribute('aria-disabled') === 'true', press: () => click(one) }; };
  const loops = () => got.filter(m => m.type === 'loop').map(m => m.id), last = type => got.findLast(m => m.type === type);
  const words = () => { const el = page.find('.ed-words'); return el.hidden ? null : el.textContent; };   // what stands under it
  const names = () => page.all('[data-focus]').map(one => one.dataset.focus).filter(one => one.startsWith('play:'));
  // A drawing that is shown in the frame too; its animation goes on, as it does there.
  async function shows(about, ...ids) {
    const before = last('design')?.design ?? 0;
    preview.show({ body: about, plays: ids.map(id => ({ id })) }, about);
    await until(() => (last('design')?.design ?? 0) > before);
    say('shown', { design: last('design').design, notes: [], still: false, size: 5, keys: ['far', 'nap'], noRoom: [] });
    await settle();
  }
  const settle = () => new Promise(done => setTimeout(done, 5));
  const goes = async (reason = null) => { const { call, id } = last('loop'); if (call) say('played', { call, played: !reason, reason }); if (!reason) say('looping', { design: 1, key: id, reason }); await settle(); };
  return { ...page, preview, got, faults, say, button, loops, last, names, shows, settle, goes, words };
}

test('it does the animation of its drawing over and over, and the next drawings\'; Play and Stop have the place of Walk and Sleep', async t => {
  const { preview, shows, names, button, loops, goes, last } = await open(t);
  await shows('a', MY);
  assert.deepEqual(names(), ['play:walk', 'play:sleep']);
  const answer = preview.loop(MY, 'a');
  await until(() => loops().length === 1);
  assert.deepEqual([names(), button('play').on, button('stop').on, last('tour').on], [['play:play', 'play:stop'], true, false, false]);
  await goes();
  assert.deepEqual(await answer, { played: true, reason: null });
  await shows('b', MY);
  await until(() => loops().length === 2);
  assert.deepEqual([loops(), last('loop').design], [[MY, MY], last('design').design]);
  assert.deepEqual(await preview.loop(MY, 'a'), { played: false, reason: 'dropped' }, 'that drawing isn\'t the newest');
  assert.equal((await preview.loop(null)).reason, 'stopped');
  assert.deepEqual([names(), loops().at(-1), last('tour').on], [['play:walk', 'play:sleep'], null, true]);
});

test('the picture somebody just changed goes along with the drawing; without one there is none', async t => {
  const { preview, button, say, last, goes, settle } = await open(t), drawing = text => ({ body: text, plays: [{ id: MY, steps: [['a', 1], ['b', 1], ['c', 1]] }] });
  const draws = async (text, more) => {
    const before = last('design')?.design ?? 0;
    preview.show(drawing(text), text);
    const answer = preview.loop(MY, text, ...more);
    await until(() => (last('design')?.design ?? 0) > before);
    say('shown', { design: last('design').design, notes: [], still: false, size: 5, keys: ['far', 'nap'], noRoom: [] });
    await settle(); await goes();
    assert.equal((await answer).played, true);
    return [last('design').begins?.picture, last('loop').picture, last('loop').design === last('design').design];
  };
  assert.deepEqual(await draws('a', []), [undefined, undefined, true]);
  assert.deepEqual(await draws('b', [{ picture: 2 }]), [2, 2, true]);
  assert.deepEqual(await draws('c', [{ picture: 0 }]), [0, 0, true]);
  assert.deepEqual(await draws('d', [{ picture: 3 }]), [undefined, undefined, true], 'it has three');
  assert.deepEqual(await draws('e', [{}]), [undefined, undefined, true]);
  // Its own buttons begin it at the first.
  await draws('f', [{ picture: 1 }]);
  button('stop').press(); button('play').press();
  await until(() => last('loop').id === MY);
  assert.equal(last('loop').picture, undefined);
});

test('Stop ends it until somebody presses Play, whatever is drawn meanwhile', async t => {
  const { preview, shows, button, loops, goes, say, settle } = await open(t);
  await shows('a', MY);
  preview.loop(MY, 'a');
  await until(() => loops().length === 1);
  await goes();
  button('stop').press();
  say('looping', { design: 1, key: null, reason: 'stopped' });
  assert.deepEqual([loops(), button('play').on, button('stop').on], [[MY, null], false, true]);
  await shows('b', MY);
  assert.equal((await preview.loop(MY, 'b')).reason, 'stopped');
  await settle();
  assert.deepEqual(loops(), [MY, null]);
  button('play').press();
  await until(() => loops().length === 3);
  assert.deepEqual([loops().at(-1), button('play').on], [MY, true]);
});

test('a drawing without it only pauses it: it goes on in the next that has it', async t => {
  const { preview, shows, button, loops, goes, say } = await open(t);
  await shows('a', MY);
  preview.loop(MY, 'a');
  await until(() => loops().length === 1);
  await goes();
  await shows('b');
  say('looping', { design: 2, key: null, reason: 'gone' });
  assert.equal(button('play').on, true);
  await shows('c', MY);
  await until(() => loops().length === 2);
});

test('one that fails isn\'t asked for again before somebody presses Play', async t => {
  const { preview, shows, button, loops, goes, say, faults, last } = await open(t);
  await shows('a', MY);
  preview.loop(MY, 'a');
  await until(() => loops().length === 1);
  await goes();
  say('looping', { design: last('design').design, key: null, reason: 'failed' });
  say('failed', { design: last('design').design, key: MY, text: '', empty: false });
  assert.deepEqual([faults, button('play').on, button('stop').on], [['a'], false, true]);
  await shows('b', MY);
  assert.deepEqual(loops(), [MY]);
  button('play').press();
  await until(() => loops().length === 2);
});

test('one there is no room for says why, and is tried again with the next drawing', async t => {
  const { preview, shows, button, loops, goes } = await open(t);
  await shows('a', MY);
  const answer = preview.loop(MY, 'a');
  await until(() => loops().length === 1);
  await goes('room');
  assert.equal((await answer).reason, 'room');
  assert.equal(button('play').off, true);
  button('play').press();
  assert.deepEqual(loops(), [MY]);
  await shows('b', MY);
  await until(() => loops().length === 2);
  assert.equal(button('play').off, false);
});

test('one there was no room for is tried again when there may be some, in the same drawing: the hat is off, or the page is larger', async t => {
  const { preview, shows, button, loops, goes, say, last, settle, words } = await open(t), room = noRoom => { say('shown', { design: last('design').design, notes: [], still: noRoom.length > 0, size: 5, keys: ['far', 'nap'], noRoom }); return settle(); };
  await shows('a', MY);
  preview.loop(MY, 'a');
  await until(() => loops().length === 1);
  await goes('room');
  assert.deepEqual([button('play').off, words()], [true, 'noRoom']);
  await room([]);
  assert.deepEqual(loops(), [MY, MY], 'once more');
  await goes();
  assert.deepEqual([button('play').off, button('play').on, words()], [false, true, null]);
  await room([]);
  assert.equal(loops().length, 2, 'one that plays isn\'t asked for again');
  // One that somebody stopped, or that something else is in the way of, waits.
  await goes('unseen');
  await room([]);
  assert.equal(loops().length, 2);
});

test('what stands in front of the preview isn\'t said under it once more', async t => {
  const { preview, shows, words } = await open(t);
  await shows('a', MY);
  preview.say('It\'s another one now', 'Begin again');
  assert.equal(words(), 'It\'s another one nowBegin again');
  preview.hold('It\'s another one now');
  assert.equal(words(), 'It\'s another one nowBegin again', 'one that was fine goes on, with nothing in front of it');
  preview.empty('It\'s another one now');
  assert.equal(words(), 'Begin again');
  preview.empty('Nothing yet');
  assert.equal(words(), 'It\'s another one nowBegin again');
  preview.say('Nothing yet');
  assert.equal(words(), null);
  await shows('b', MY);
  assert.equal(words(), 'Nothing yet');
});

test('why it can\'t be played stands under it in words, until it plays again', async t => {
  const { preview, shows, button, loops, goes, say, words } = await open(t);
  await shows('a', MY);
  preview.say('Its eyes aren\'t found', 'Do something');
  preview.loop(MY, 'a');
  await until(() => loops().length === 1);
  assert.equal(words(), 'Its eyes aren\'t foundDo something');
  await goes('unseen');
  assert.equal(words(), 'play.not.viewIts eyes aren\'t foundDo something');
  // With the next drawing it's tried again: what stands there neither goes nor comes meanwhile.
  await shows('b', MY);
  await until(() => loops().length === 2);
  assert.equal(words(), 'play.not.viewIts eyes aren\'t foundDo something');
  preview.say(null);
  assert.equal(words(), 'play.not.view');
  await goes('room');
  assert.equal(words(), 'noRoom');
  await shows('c', MY);
  await until(() => loops().length === 3);
  await goes();
  assert.equal(words(), null, 'it plays');
  say('looping', { design: 3, key: null, reason: 'skin' });
  assert.equal(words(), 'notNow');
  button('stop').press();
  assert.deepEqual([words(), button('play').off], ['notNow', true], 'for as long as Play can\'t be pressed');
  await shows('d', MY);
  assert.deepEqual([words(), button('play').off], [null, false], 'nobody asked for this one yet');
  button('play').press();
  await until(() => loops().length === 5);
  await goes('room');
  assert.equal(words(), 'noRoom');
  preview.empty('Nothing yet');
  assert.equal(words(), null, 'there is nothing it could be about');
});

test('with less motion asked for in the system it waits for Play', async t => {
  const { preview, shows, button, loops, last } = await open(t, { less: true });
  await shows('a', MY);
  assert.equal((await preview.loop(MY, 'a')).reason, 'stopped');
  assert.deepEqual([loops(), button('stop').on], [[], true]);
  button('play').press();
  await until(() => loops().length === 1);
  await preview.loop(null);
  assert.equal(last('tour').on, false, 'and no tour after it');
});

test('another animation takes the place of the first, also when that was stopped', async t => {
  const { preview, shows, button, loops, goes } = await open(t);
  await shows('a', MY, OTHER);
  preview.loop(MY, 'a');
  await until(() => loops().length === 1);
  await goes();
  button('stop').press();
  preview.loop(OTHER, 'a');
  await until(() => loops().at(-1) === OTHER);
  assert.equal(button('play').on, true);
});

test('covered by something else it rests, none of it can be reached and what it says waits; then the newest is there, from the picture that was given', async t => {
  const { preview, shows, last, goes, settle, words, find, got } = await open(t), { under, into, covers } = preview.room;
  await shows('a', MY); preview.loop(MY, 'a'); await until(() => last('loop')); await goes(); preview.say('A tip');
  const its = [...into.children], over = document.createElement('div'), sent = () => got.filter(({ type }) => type === 'design').length;
  assert.deepEqual([into === find('.ed-preview'), into.contains(under), its.some(one => one.inert)], [true, true, false]);
  into.append(over); covers(true);
  assert.deepEqual([last('rest').on, its.every(one => one.inert), !!over.inert], [true, true, false]);
  const before = sent();
  preview.say('Another tip');
  for (const [text, picture] of [['b', 1], ['c', 2]]) { preview.show({ body: text, plays: [{ id: MY, steps: [['a', 1], ['b', 1], ['c', 1]] }] }, text); preview.loop(MY, text, { picture }); await settle(); }
  assert.deepEqual([words(), sent()], ['A tip', before], 'the card keeps its height, and nothing is drawn');
  covers(false);
  assert.deepEqual([last('rest').on, its.some(one => one.inert), words()], [false, false, 'Another tip']);
  await until(() => sent() > before);
  assert.deepEqual([sent() - before, last('design').design ? last('design').begins?.picture : null], [1, 2]);
});
