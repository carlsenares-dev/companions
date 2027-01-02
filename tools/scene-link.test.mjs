// The menu's end of its big picture (maker/scene-link.js) on a page that is only pretended: what it sends to the frame and when,
// with the frame's answers given by the test. The real frame is checked in the browsers: check-scene.mjs.
//   node --test tools/scene-link.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { checkInScene } from '../maker/scene-check.js';
import { createScene } from '../maker/scene-link.js';

// A page with one picture, in a pretended time. frames: each with what it `got`, without the signs of rest.
function open(t, check = async design => { if (design.refuse) throw new Error('no'); return design; }) {
  let now = 0, hear = null, look = null;
  const frames = [], states = [], overs = [], checked = [], warned = [], were = {};
  const put = (name, value) => { were[name] = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); };
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  t.mock.method(console, 'warn', (...words) => warned.push(words.join(' ')));
  put('performance', { now: () => now });
  put('location', { origin: 'https://app.test' });
  put('document', { hidden: false, addEventListener() {}, removeEventListener() {}, createElement() {
    const got = [], frame = { got, style: {}, remove() { frame.gone = true; }, contentWindow: { postMessage(data) { got.push(data); } } };
    return frame;
  } });
  put('IntersectionObserver', class { constructor(listener) { look = listener; } observe() {} unobserve() {} disconnect() {} });
  put('addEventListener', (_, listener) => { hear = listener; });
  put('removeEventListener', () => {});
  const scene = createScene({ append: frame => frames.push(frame) }, { check(design) { checked.push(design.name); return check(design); },
    onState: ({ state, missing }) => states.push(missing?.length ? `${state} without ${missing}` : state), onOver: over => overs.push(over.id) });
  t.after(() => {
    scene.destroy();
    for (const [name, was] of Object.entries(were)) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name];
  });
  const frame = () => frames.at(-1);
  const box = { scene, frames, states, overs, checked, warned, frame,
    got: type => frame().got.filter(one => one.type === type), last: type => frame().got.findLast(one => one.type === type),
    types: () => frame().got.map(({ type }) => type),
    async say(type, data = {}, { source = frame().contentWindow, origin = location.origin, stage = Number(new URL(frame().src).hash.slice(1)) } = {}) { hear({ source, origin, data: { stage, type, ...data } }); await box.settle(); },
    async settle() { for (let i = 0; i < 6; i++) await setImmediate(); },
    async pass(ms) { for (let i = 0; i < ms; i += 20) { now += 20; t.mock.timers.tick(20); await setImmediate(); } },
    seen(on) { look([{ isIntersecting: on }]); },
    // The frame puts up what it was told to.
    async shown(more = {}) { await box.pass(120); await box.say('shown', { call: box.last('show').call, missing: [], ...more }); },
    async begin(wants) { scene.show(wants); await box.settle(); await box.say('ready'); await box.shown(); },
    async lost() { const before = frame(); for (let i = 0; i < 900 && frame() === before; i++) await box.pass(100); assert.notEqual(frame(), before, 'loaded again'); } };
  return box;
}
const BIT = { id: 'bit', name: 'Bit' }, FOX = { id: 'fox', name: 'Fox' }, OWL = { id: 'owl', name: 'Owl' };
const one = (design, settings = {}) => ({ id: design.id, design, settings });
const close = (design, settings) => ({ scene: 'close', cast: [one(design, settings)] });
const line = (...cast) => ({ scene: 'line', cast: cast.map(design => one(design)), size: 5 });

test('blocks go to the picture before the choice and again on edit, reload and deletion', async t => {
  const { scene, types, got, settle, begin, lost, say, shown } = open(t);
  const { block } = JSON.parse(await readFile(new URL('./blocks/stripe.json', import.meta.url)));
  const wants = blocks => ({ ...close(BIT, { block: 'block:' + block.id }), blocks });
  await begin(close(BIT));
  scene.show(wants([block])); await settle();
  scene.show(wants([{ ...block, colors: { ...block.colors, b: '#FF0000' } }])); await settle();
  assert.deepEqual(types().filter(type => ['blocks', 'wear'].includes(type)), ['blocks', 'wear', 'blocks']);
  assert.equal(got('blocks').at(-1).blocks[0].colors.b, '#FF0000');
  await lost(); await say('ready'); await shown();
  assert.deepEqual(types().filter(type => type !== 'rest'), ['design', 'blocks', 'show']);
  scene.show(wants([])); await settle();
  assert.deepEqual(got('blocks').at(-1).blocks, []);
});

test('a fight gets the new pixels even while the move keeps going', async t => {
  const { scene, begin, got, pass, last, say } = open(t);
  const { block } = JSON.parse(await readFile(new URL('./blocks/pip.json', import.meta.url)));
  const wants = blocks => ({ ...line(BIT, FOX), blocks });
  await begin(wants([block]));
  const fight = scene.play(null, 'fights');
  await pass(40);
  scene.show(wants([])); await pass(40);
  assert.deepEqual(got('blocks').map(m => m.blocks), [[block], []]);
  assert.equal(got('show').length, 1);
  await say('played', { call: last('play').call, played: true, reason: null, moved: false });
  assert.equal((await fight).played, true);
});

test('colors cross before wear, are replaced, cleared and sent again after a reload', async t => {
  const { scene, types, got, settle, begin, lost, say, shown } = open(t);
  const id = 'my-000000000001', skin = 'color:' + id;
  const wants = hex => ({ ...close(BIT, hex ? { skin } : {}), colors: hex ? [{ id, colors: [hex] }] : [] });
  await begin(wants(null));
  scene.show(wants('#111111')); await settle();
  scene.show(wants('#222222')); await settle();
  assert.deepEqual(types().filter(type => ['colors', 'wear'].includes(type)), ['colors', 'wear', 'colors']);
  assert.deepEqual(got('colors').at(-1).colors, wants('#222222').colors);
  await lost(); await say('ready'); await shown();
  assert.deepEqual(types().filter(type => type !== 'rest'), ['design', 'colors', 'show']);
  scene.show(wants(null)); await settle();
  assert.deepEqual(got('colors').at(-1).colors, []);
});

test('the hats somebody made go out before whoever has them on, only when they are others, and again to another frame', async t => {
  const { scene, types, got, settle, begin, lost, say, shown } = open(t), hat = { id: 'my-1', for: 'everyone', name: 'One', colors: { a: '#112233' }, rows: ['a'] }, on = { outfit: { head: 'my-1' } };
  const wants = (settings, hats) => ({ ...close(BIT, settings), hats });
  await begin(wants({}, []));
  assert.deepEqual([types(), 'hats' in got('show')[0] && got('show')[0].hats], [['design', 'show'], undefined]);
  scene.show(wants(on, [hat])); await settle();
  const news = () => types().filter(type => ['hats', 'wear'].includes(type));
  assert.deepEqual([news(), got('hats')[0].hats], [['hats', 'wear'], [hat]]);
  scene.show(wants(on, [hat])); await settle();
  scene.show(wants(on, [{ ...hat, rows: ['aa'] }])); await settle();
  assert.deepEqual(news(), ['hats', 'wear', 'hats'], 'one that was changed goes out alone');
  scene.show(wants({}, [])); await settle();
  assert.deepEqual([news().slice(3), got('hats').at(-1).hats, got('wear').at(-1).settings], [['hats', 'wear'], [], {}]);
  scene.show(wants(on, [hat])); await settle();
  await lost(); await say('ready'); await shown();
  assert.deepEqual(types().filter(type => type !== 'rest'), ['design', 'hats', 'show']);
});

test('nothing is loaded before something is to be seen; then the designs go out before the scene', async t => {
  const { scene, frames, states, types, got, say, shown, settle } = open(t);
  scene.dress({ stage: '#112233' });
  assert.equal(frames.length, 0);
  scene.show(line(BIT, FOX)); await settle();
  assert.deepEqual([frames.length, types(), states], [1, [], ['loading']]);
  await say('ready');
  assert.deepEqual([types(), got('design').map(({ id }) => id)], [['dress', 'design', 'design', 'show'], ['bit', 'fox']]);
  await shown();
  assert.deepEqual(states, ['loading', 'changing', 'shown']);
});

test('only what differs is sent: clothes are worn at once, another size is another line, another companion another scene', async t => {
  const { scene, begin, frame, types, last, states, shown, pass } = open(t);
  await begin(close(BIT));
  const fresh = () => { frame().got.length = states.length = 0; };
  fresh(); scene.show(close(BIT)); await pass(200);
  assert.deepEqual([types(), states], [['rest'], []], 'the same again');
  fresh(); scene.show(close(BIT, { outfit: { head: 'crown' } })); await pass(200);
  assert.deepEqual([types(), last('wear').settings, states], [['rest', 'wear'], { outfit: { head: 'crown' } }, []]);
  fresh(); scene.show(close(FOX)); await pass(20);
  assert.deepEqual([types(), states], [['rest'], ['changing']], 'out of sight first, at once');
  await shown();
  assert.deepEqual([types(), states], [['rest', 'design', 'show'], ['changing', 'shown']]);
  scene.show(line(BIT, FOX)); await shown();
  fresh(); scene.show({ ...line(BIT, FOX), size: 6 }); await shown();
  assert.deepEqual([last('show').size, states], [6, []], 'nobody goes out of sight for another size');
});

test('with more skins than the preview takes, it gets the ones worn or tried on, also for the parachute', async t => {
  const bit = JSON.parse(await readFile(new URL('../companions/bit/design.json', import.meta.url), 'utf8'));
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => bit }));
  const ids = Array.from({ length: 25 }, (_, i) => `my-${String(i + 1).padStart(12, '0')}`), skins = { ...bit.skins };
  for (const id of ids) skins[id] = { label: id, colors: { B: '#ff0000' } };
  const design = { ...bit, skins }, { scene, begin, last, checked, settle, lost, say, shown } = open(t, checkInScene);
  const sent = () => JSON.parse(last('design').text).skins, first = ids[0], end = ids.at(-1);
  await begin(close(design, { skin: end }));
  assert.deepEqual(sent(), { ...bit.skins, [end]: skins[end] });
  scene.show(close(design, { skin: first })); await settle();
  assert.deepEqual(sent(), { ...bit.skins, [first]: skins[first] });
  const settings = { skin: first, parachute: { color: end } };
  scene.show(close(design, settings)); await settle();
  const both = { ...bit.skins, [first]: skins[first], [end]: skins[end] };
  assert.deepEqual(sent(), both);
  scene.show(close(design, { ...settings, size: 2 })); await settle();
  assert.equal(checked.length, 3, 'another size keeps the same check');
  await lost(); await say('ready'); await shown();
  assert.deepEqual(sent(), both);
  assert.equal(last('show').cast[0].settings.parachute.color, end);
});

test('of many changes at once the newest is what comes', async t => {
  const { scene, begin, got, shown, pass, states } = open(t);
  await begin(line(BIT, FOX));
  for (const size of [2, 3, 4, 6, 7]) scene.show({ ...line(BIT, FOX), size });
  await shown(); await pass(200);
  assert.deepEqual(got('show').map(({ size }) => size), [5, 7]);
  scene.show(close(OWL)); scene.show({ ...line(BIT, FOX), size: 7 }); await pass(300);
  assert.equal(states.at(-1), 'shown', 'there and back again: it is seen again');
});

test('each design is checked by itself: a bad one is missing and named, and a good one under its id brings it back', async t => {
  const { scene, begin, last, got, states, shown, warned, checked } = open(t), bad = { ...FOX, refuse: true };
  await begin(line(BIT, bad, OWL));
  assert.deepEqual([last('show').cast.map(({ id }) => id), got('design').map(({ id }) => id), states.at(-1)], [['bit', 'owl'], ['bit', 'owl'], 'shown without fox']);
  assert.match(warned.join(), /fox/);
  scene.show(line(BIT, bad, OWL)); await shown();
  assert.deepEqual(checked, ['Bit', 'Fox', 'Owl'], 'none is checked twice');
  scene.show(line(BIT, FOX, OWL)); await shown();
  assert.deepEqual([last('show').cast.map(({ id }) => id), states.at(-1)], [['bit', 'fox', 'owl'], 'shown']);
});

test('one without a design is missing and named, the others are there, and what comes next is shown', async t => {
  const { scene, states, begin, last, settle, shown } = open(t);
  await begin({ scene: 'line', cast: [one(BIT), { id: 'fox', design: undefined, settings: {} }] });
  assert.deepEqual([states.at(-1), last('show').cast.map(({ id }) => id)], ['shown without fox', ['bit']]);
  scene.show(close(OWL)); await settle(); await shown();
  assert.deepEqual([states.at(-1), last('show').cast.map(({ id }) => id)], ['shown', ['owl']]);
});

test('one that the frame refuses, or that fails there, is named too', async t => {
  const { scene, begin, say, states, shown } = open(t);
  scene.show(line(BIT, FOX)); await begin(line(BIT, FOX));
  await say('failed', { id: 'fox', text: 'no' });
  assert.equal(states.at(-1), 'shown without fox');
  await say('refused', { id: 'bit', n: 7, text: 'no' });
  assert.equal(states.at(-1), 'shown without fox', 'about an older design');
  scene.show(line(BIT, { ...FOX, name: 'Better' })); await shown();
  assert.equal(states.at(-1), 'shown');
});

test('one that the check here refused is back as soon as its design is the one again that the frame has', async t => {
  const { scene, begin, last, got, states, shown, pass } = open(t), bad = { ...FOX, refuse: true };
  await begin(line(BIT, FOX));
  scene.show(line(BIT, bad)); await shown();
  assert.deepEqual([last('show').cast.map(({ id }) => id), states.at(-1)], [['bit'], 'shown without fox']);
  const sent = got('design').length;
  scene.show(line(BIT, FOX)); await shown();
  assert.deepEqual([last('show').cast.map(({ id }) => id), states.at(-1), got('design').length - sent], [['bit', 'fox'], 'shown', 0]);
});

test('one that the frame refused stays missing, and what the others put on goes on without a new scene', async t => {
  const { scene, begin, last, got, pass, say } = open(t);
  await begin(line(BIT, FOX));
  await say('refused', { id: 'fox', n: 1, text: 'no' });
  const scenes = got('show').length;
  scene.show({ ...line(BIT, FOX), cast: [one(BIT, { skin: 'gold' }), one(FOX)] }); await pass(200);
  assert.deepEqual([got('show').length - scenes, last('wear').settings], [0, { skin: 'gold' }]);
});

test('a changed design goes out once more, the same one never', async t => {
  const { scene, begin, got, pass } = open(t);
  await begin(close(BIT));
  scene.show(close({ ...BIT })); await pass(200);
  assert.equal(got('design').length, 1, 'another object, the same design');
  scene.show(close({ ...BIT, colors: 2 })); await pass(200);
  assert.deepEqual(got('design').map(({ n }) => n), [1, 2]);
  assert.equal(got('show').length, 1);
});

test('a move: its answer when it is over; what changes meanwhile waits, but for another scene', async t => {
  const { scene, begin, last, got, say, pass, shown } = open(t), wide = design => ({ scene: 'wide', cast: [one(design)] });
  await begin(wide(BIT));
  let answer = null;
  scene.play('bit', 'jetpack').then(value => { answer = value; }); await pass(40);
  assert.deepEqual([last('play').id, last('play').key], ['bit', 'jetpack']);
  scene.show({ ...wide(BIT), cast: [one(BIT, { skin: 'gold' })] }); await pass(200);
  assert.deepEqual([got('wear').length, answer], [0, null]);
  await say('played', { call: last('play').call, played: true, reason: null, moved: false }); await pass(40);
  assert.deepEqual([answer, last('wear').settings], [{ played: true, reason: null }, { skin: 'gold' }]);
  scene.play('bit', 'hook'); await pass(40);
  scene.show(close(FOX)); await shown();
  assert.equal(last('show').scene, 'close', 'another page ends it');
});

test('a move that left another scene behind: what was wanted is put up again', async t => {
  const { scene, begin, last, got, say, states, shown, pass } = open(t);
  await begin(line(BIT, FOX));
  states.length = 0;
  scene.play(null, 'parties'); await pass(40);
  await say('played', { call: last('play').call, played: true, reason: null, moved: true }); await shown();
  assert.deepEqual([got('show').length, states], [2, ['changing', 'shown']]);
  // ... and so it is after it was ended from here.
  scene.play(null, 'fights'); await pass(40);
  scene.halt();
  await say('played', { call: last('play').call, played: false, reason: 'replaced', moved: false });
  assert.equal(got('show').length, 2);
  await say('halted', { moved: true }); await shown();
  assert.equal(got('show').length, 3);
});

test('a second move takes the place of the first; the first hears that', async t => {
  const { scene, begin, got, say, pass } = open(t), answers = [];
  await begin(close(BIT));
  scene.play('bit', 'nap').then(({ reason }) => answers.push(['nap', reason])); await pass(40);
  scene.play('bit', 'hook').then(({ reason }) => answers.push(['hook', reason])); await pass(40);
  const [first, second] = got('play');
  await say('played', { call: first.call, played: false, reason: 'replaced', moved: false });
  await say('played', { call: second.call, played: true, reason: null, moved: false });
  assert.deepEqual(answers, [['nap', 'replaced'], ['hook', null]]);
});

test('a move that is ended while it waits for its scene is never asked for', async t => {
  const { scene, begin, got, shown, pass } = open(t);
  await begin(close(BIT));
  scene.show(close(FOX));
  const answer = scene.play('fox', 'nap'); await pass(40);
  scene.halt(); await shown(); await pass(100);
  assert.equal(got('play').length, 0);
  assert.deepEqual(await answer, { played: false, reason: 'replaced' });
  const next = scene.play('fox', 'nap'); await pass(40);
  assert.equal(got('play').length, 1, 'the one after that is');
  scene.destroy(); await next;
});

test('... and the one that still plays in the frame, whose place it was to take, ends with it', async t => {
  const { scene, begin, got, last, say, shown, pass } = open(t), wide = settings => ({ scene: 'wide', cast: [one(BIT, settings)], size: 5 });
  await begin(wide());
  const first = scene.play('bit', 'nap'); await pass(40);
  scene.show({ ...wide(), size: 6 });                          // (it waits until the nap is over, or another move takes its place)
  const second = scene.play('bit', 'hook'); await pass(20);
  scene.halt(); await shown(); await pass(100);
  assert.deepEqual([got('halt').length, got('play').length, (await second).reason], [1, 1, 'replaced']);
  await say('played', { call: last('play').call, played: false, reason: 'replaced', moved: false });
  assert.equal((await first).reason, 'replaced');
});

test('a move that can\'t be seen here says so and never goes out; without a frame that answers there is none', async t => {
  const { scene, begin, got, lost } = open(t);
  assert.equal((await scene.play('bit', 'nap')).reason, 'paused', 'nothing is there yet');
  await begin(close({ id: 'phoenix' }));
  assert.deepEqual([scene.shows('phoenix', 'phoenixtears'), scene.shows('phoenix', 'nap')], [false, true]);
  assert.equal((await scene.play('phoenix', 'phoenixtears')).reason, 'elsewhere');
  assert.equal(got('play').length, 0);
  const answer = scene.play('phoenix', 'nap');
  await lost();
  assert.deepEqual(await answer, { played: false, reason: 'paused' });
});

test('a frame that says nothing any more: another one is told all of it, and only then it counts as shown', async t => {
  const { scene, begin, frames, states, types, last, lost, say, shown } = open(t);
  scene.snow(true);
  await begin(line(BIT, FOX));
  scene.show({ ...line(BIT, FOX), hidden: true }); await shown();
  states.length = 0;
  await lost();
  assert.deepEqual([frames.at(-2).gone, states], [true, ['loading']]);
  await say('ready');
  assert.deepEqual([types(), last('show').hidden], [['snow', 'design', 'design', 'show'], true]);
  await shown();
  assert.equal(states.at(-1), 'shown');
});

test('a frame that never comes: it is tried again, with more time, and nobody waits for it', async t => {
  const { scene, frames, states, pass, settle } = open(t);
  scene.show(close(BIT)); await settle();
  await pass(100_000);
  assert.ok(frames.length > 2 && frames.length < 6, `${frames.length} frames`);
  assert.deepEqual([...new Set(states)], ['loading']);
  assert.equal((await scene.play('bit', 'nap')).reason, 'paused');
});

test('nobody sees it: it rests, and of all that was wanted meanwhile the newest comes afterwards', async t => {
  const { scene, begin, got, last, shown, seen, pass } = open(t);
  await begin(close(BIT));
  scene.show(null); await pass(40);
  assert.equal(last('rest').on, true);
  scene.show(close(FOX)); await shown();
  assert.deepEqual([last('rest').on, last('show').cast[0].id], [false, 'fox']);
  scene.rest(true);
  scene.show(close(OWL)); scene.show(line(BIT, OWL)); await pass(200);
  assert.deepEqual([last('rest').on, got('show').length], [true, 2], 'behind something it rests although something is wanted');
  scene.rest(false); await shown();
  assert.deepEqual([got('show').length, last('show').scene], [3, 'line']);
  seen(false); await pass(40);
  assert.equal(last('rest').on, true, 'scrolled out of sight');
});

test('covered during a fade, no scene goes out until it is seen again', async t => {
  const { scene, begin, got, pass, settle, last } = open(t);
  await begin(close(BIT));
  scene.show(close(FOX)); await settle();
  scene.rest(true); await pass(200);
  assert.deepEqual([got('design').length, got('show').length], [1, 1]);
  scene.rest(false); await settle();
  assert.equal(last('show').cast[0].id, 'fox', 'without a second fade');
});

test('a retry after a refusal gives the same scene one fresh frame', async t => {
  const { scene, begin, frames, say, shown, got, states } = open(t);
  await begin(line(BIT, FOX));
  scene.retry();
  assert.equal(frames.length, 1);
  await say('refused', { id: 'fox', n: 1, text: 'its moves did not come' });
  scene.retry();
  await say('ready');
  assert.deepEqual(got('design').map(({ id }) => id), ['bit', 'fox']);
  await say('refused', { id: 'fox', n: 2, text: 'still missing' });
  await shown({ missing: ['fox'] });
  assert.deepEqual([frames.length, states.at(-1)], [2, 'shown without fox']);
  scene.retry();
  await say('ready'); await shown();
  scene.retry();
  assert.deepEqual([frames.length, states.at(-1)], [3, 'shown']);
});

test('a retry gives another frame also for one that broke in the middle of a move', async t => {
  const { scene, begin, frames, say, shown, last, states, pass } = open(t);
  await begin(close(BIT));
  const answer = scene.play('bit', 'nap'); await pass(40);
  await say('failed', { id: 'bit', text: 'it broke' });
  await say('played', { call: last('play').call, played: false, reason: 'failed', moved: false });
  assert.deepEqual([(await answer).reason, states.at(-1)], ['failed', 'shown without bit']);
  scene.retry();
  await say('ready'); await shown();
  assert.deepEqual([frames.length, states.at(-1)], [2, 'shown']);
});

test('opening again leaves a move playing when the refusal was for somebody on another page', async t => {
  const { scene, begin, frames, say, shown, last, pass } = open(t);
  await begin(line(BIT, FOX));
  await say('refused', { id: 'fox', n: 1, text: 'its moves did not come' });
  scene.show(close(BIT)); await shown();
  const answer = scene.play('bit', 'nap'); await pass(40);
  scene.retry();
  assert.equal(frames.length, 1);
  await say('played', { call: last('play').call, played: true, reason: null, moved: false });
  assert.equal((await answer).played, true);
});

test('one that the frame refused is asked for once more with another scene, and not before', async t => {
  const { scene, begin, got, last, say, shown, pass, states } = open(t), them = () => got('design').map(({ id }) => id), refuse = () => say('refused', { id: 'fox', n: last('design').n, text: 'its moves did not come' });
  await begin(line(BIT)); scene.show(line(BIT, FOX)); await pass(120);
  await refuse(); await shown({ missing: ['fox'] });
  assert.deepEqual([them(), states.at(-1)], [['bit', 'fox'], 'shown without fox']);
  scene.show({ ...line(BIT, FOX), size: 6 }); await shown({ missing: ['fox'] });
  assert.deepEqual(them(), ['bit', 'fox'], 'another size is no reason to ask again');
  scene.show(close(BIT)); await shown(); scene.show(close(FOX)); await shown();
  assert.deepEqual([them(), states.at(-1)], [['bit', 'fox', 'fox'], 'shown']);
  scene.show(close(BIT)); await shown(); scene.show(close(FOX)); await shown();
  assert.equal(them().length, 3, 'it has it now');
});

test('another scene doesn\'t wait for one whose companions take long to come', async t => {
  const { scene, begin, got, last, say, shown, pass, states } = open(t), scenes = () => got('show').map(({ cast }) => cast.map(({ id }) => id).join());
  await begin(close(BIT));
  scene.show(close(OWL)); await pass(200);
  const late = last('show').call;
  scene.show(close(OWL, { skin: 'gold' })); await pass(400);
  assert.deepEqual(scenes(), ['bit', 'owl'], 'a skin does: it is the same scene');
  scene.show(close(FOX)); await pass(200);
  assert.deepEqual([scenes(), states.at(-1)], [['bit', 'owl', 'fox'], 'changing']);
  await say('shown', { call: late, missing: [] });
  assert.equal(states.at(-1), 'changing', 'the one nobody waits for any more');
  await shown();
  assert.equal(states.at(-1), 'shown');
  scene.show(close(OWL)); await pass(40); scene.show(close(BIT)); await pass(300);
  assert.deepEqual(scenes().slice(3), ['bit'], 'one that is gone before it went out isn\'t asked for');
  for (const design of [OWL, FOX, OWL, FOX]) { scene.show(close(design)); await pass(20); }
  await pass(300); await shown();
  assert.deepEqual([scenes().at(-1), states.at(-1)], ['fox', 'shown'], 'one after the other quickly: the last one');
});

test('who is there is asked of the frame, and where the pointer is goes there', async t => {
  const { scene, begin, got, last, say, overs, pass, settle } = open(t), box = { x: 1, y: 2, width: 3, height: 4 };
  await begin(line(BIT, FOX));
  scene.points(null); await settle();
  assert.equal(got('pointer').length, 0, 'it was never in there');
  scene.points([30, 40]); scene.points(null); await settle();
  assert.deepEqual(got('pointer').map(({ at }) => at), [[30, 40], null]);
  const answer = scene.at([30, 40]); await settle();
  await say('who', { call: last('who').call, id: 'fox', box });
  assert.equal((await answer).id, 'fox');
  const nobody = scene.at([1, 1]); await settle();
  await say('who', { call: last('who').call, id: null, box: null });
  assert.equal(await nobody, null);
  const never = scene.at([1, 1]); await pass(1200);
  assert.equal(await never, null, 'no answer is nobody');
  await say('over', { id: 'fox', box });
  assert.equal(overs.at(-1), 'fox');
});

test('only its own frame is heard: no other window, address, number or word', async t => {
  const { scene, begin, last, say, settle, states } = open(t);
  await begin(close(BIT));
  let answer = null;
  scene.play('bit', 'nap').then(value => { answer = value; }); await settle();
  const played = { call: last('play').call, played: true };
  states.length = 0;
  await say('played', played, { source: {} });
  await say('played', played, { origin: 'https://other.test' });
  await say('played', played, { stage: -1 });
  await say('constructor', played); await say('toString', played);
  assert.deepEqual([answer, states], [null, []]);
  await say('played', played);
  assert.equal(answer.played, true);
});

test('gone for good, it does nothing any more, and whoever waited hears it', async t => {
  const { scene, begin, frame, frames, pass } = open(t);
  await begin(close(BIT));
  const answer = scene.play('bit', 'nap'); await pass(40);
  scene.destroy();
  assert.deepEqual([(await answer).reason, frame().gone], ['paused', true]);
  scene.show(close(FOX)); scene.snow(true); scene.halt(); await pass(200);
  assert.deepEqual([frames.length, (await scene.play('bit', 'nap')).reason, await scene.at([1, 1])], [1, 'paused', null]);
});
