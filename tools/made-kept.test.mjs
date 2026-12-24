// What a host keeps of everything a person made, sorted by kind (runtime/made.js): companions into the runtime, skins
// and animations by the companion they are for, all of these to the runtime, and what is there now apart from what is shown. With a host that only
// says what it's told to, and a runtime that writes down what it's asked for.
//   node --test tools/made-kept.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pretendRuntime } from './lib/pretend-runtime.mjs';
import { ANIMATION, SKIN } from './lib/own-files.mjs';
import { LIMITS, MOST_MADE, readKept, withId } from '../engine/made-file.js';
import { writeAnimation, writeSkin } from '../engine/own-file.js';
import { bindMade, MOST_OF } from '../runtime/made.js';

const saved = readFileSync(new URL('./maker/saved-free-1.json', import.meta.url), 'utf8').trim();
const idOf = n => `my-${String(n).padStart(12, '0')}`;
const companion = (n, name = 'Nova') => withId(JSON.stringify({ ...JSON.parse(saved), design: { ...JSON.parse(saved).design, name } }), idOf(n));
const skin = (n, of = 'bit', name = 'Sunset') => writeSkin({ for: of, skin: { ...SKIN.skin, id: idOf(n), name } });
const animation = (n, of = 'bit', name = 'Wave') => writeAnimation({ ...ANIMATION, for: of, play: { ...ANIMATION.play, id: idOf(n), name } });
const more = text => text.replace(/\}$/, ',"later":1}');
const NEWER = kind => `{"format":"${kind}","version":2}`, UNKNOWN = '{"format":"companion-song","version":1}', DAMAGED = '{"format":', HUGE = 'x'.repeat(LIMITS.file + 1);

// more: other functions of the runtime.
async function start(texts = {}, more = {}) {
  const runtime = Object.assign(pretendRuntime(), more), asked = [], listeners = new Set();
  for (const name of ['addDesign', 'replaceDesign', 'removeDesign']) { const own = runtime[name]; runtime[name] = (...args) => { asked.push(`${name} ${args.find(arg => typeof arg === 'string') ?? args[0].id}`); return own(...args); }; }
  let rev = 0;
  const files = Object.entries(texts).map(([n, text]) => ({ id: idOf(n), rev: ++rev, text }));
  const made = bindMade(runtime, { list: async () => ({ rev, files }), subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); } });
  const told = [], end = made.on(id => told.push(id));
  await made.ready;
  // The host tells of a change: what is of it then.
  const hear = async (n, text) => { for (const fn of listeners) fn({ id: idOf(n), rev: ++rev, text }); await made.settled(idOf(n)); return rev; };
  const names = id => { const { skins, animations } = made.of(id); return [skins.map(file => file.skin.name), animations.map(file => file.play.name)]; };
  return { made, runtime, all: runtime.inspect.all, asked, told, end, hear, names, nameOf: n => runtime.inspect.all[idOf(n)]?.design.name };
}
// Whether a problem of this id is named, and which.
const problemOf = (made, n) => { const found = made.problems().find(({ id }) => id === idOf(n)); return found && [found.problem, found.kind]; };

test('a list with every kind: companions are shown, the others lie at hand, in the order of their ids', async () => {
  const { made, asked, all, names, told } = await start({ 5: skin(5, 'bit', 'E'), 1: companion(1), 3: animation(3, 'bit', 'C'), 2: skin(2, 'bit', 'B'), 4: skin(4, 'ghost', 'D'), 6: animation(6, idOf(1), 'no') });
  assert.deepEqual([Object.keys(all), asked], [[idOf(1)], [`addDesign ${idOf(1)}`]]);
  assert.deepEqual([names('bit'), names('ghost'), names('nessie')], [[['B', 'E'], ['C']], [['D'], []], [[], []]]);
  assert.deepEqual([made.all(), made.all('companion-skin').sort(), made.all('companion-animation')], [[idOf(1)], [2, 4, 5].map(idOf), [idOf(3)]]);
  // (One for a companion somebody drew themselves can't be used yet.)
  assert.deepEqual([made.problems(), told.sort()], [[{ id: idOf(6), rev: made.rev(idOf(6)), problem: 'refused', kind: 'companion-animation' }], ['bit', 'bit', 'bit', 'ghost']]);
  assert.deepEqual([MOST_MADE, MOST_OF], [50, { companion: 50, 'companion-skin': 100, 'companion-animation': 50 }]);
});

test('each file with its parts, its text and its number', async () => {
  const { made } = await start({ 1: skin(1), 2: more(animation(2, 'ghost')), 3: companion(3) });
  const [one] = made.of('bit').skins, [two] = made.of('ghost').animations;
  assert.deepEqual(one, { rev: made.rev(idOf(1)), text: skin(1), ...readKept(skin(1)) });
  assert.deepEqual(two, { rev: made.rev(idOf(2)), text: more(animation(2, 'ghost')), ...readKept(more(animation(2, 'ghost'))) });
  assert.deepEqual([one.locked, two.locked, one.kind, two.for], [false, true, 'companion-skin', 'ghost']);
  assert.ok(made.file(idOf(1)) === one && made.file(idOf(2)) === two && made.file(idOf(3)) === made.kept(idOf(3)));
  assert.deepEqual([made.kept(idOf(1)), made.kept(idOf(2)), made.file(idOf(9)), made.now(idOf(9))], [null, null, null, null]);
  assert.deepEqual(made.now(idOf(1)), { rev: one.rev, text: one.text, kind: 'companion-skin', problem: null });
});

test('of: the same objects until something about them changes, and nothing in them can be changed by whoever gets them', async () => {
  const { made, hear } = await start({ 1: skin(1), 2: animation(2), 3: skin(3, 'ghost'), 4: companion(4) });
  const bit = made.of('bit'), ghost = made.of('ghost'), nobody = made.of('nessie');
  assert.ok(made.of('bit') === bit && made.of('nessie') === nobody && made.of('foldi') === nobody);
  await hear(4, companion(4, 'Other'));
  await hear(5, animation(5, 'foldi'));
  assert.ok(made.of('bit') === bit && made.of('ghost') === ghost);
  await hear(1, skin(1, 'bit', 'Night'));
  const next = made.of('bit');
  assert.ok(next !== bit && next.skins !== bit.skins && next.skins[0] !== bit.skins[0] && next.animations === bit.animations && made.of('ghost') === ghost);
  assert.deepEqual([bit.skins[0].skin.name, next.skins[0].skin.name], ['Sunset', 'Night']);
  await hear(2, null); await hear(1, null);
  assert.ok(made.of('bit') === nobody);
  for (const set of [nobody, ghost]) assert.ok([set, set.skins, set.animations].every(Object.isFrozen));
});

test('who hears of it: whose skins or animations changed, once, when all of it is in place; never for a companion', async () => {
  const { made, hear, told, end } = await start();
  const seen = [];
  made.on(() => { throw new Error('one that fails'); });
  made.on(id => seen.push([id, made.of(id).skins.length + made.of(id).animations.length, made.of('bit').skins.length]));
  const { error } = console, errors = [];
  console.error = e => errors.push(e.message);
  try {
    await hear(1, skin(1)); await hear(2, animation(2)); await hear(3, companion(3));
    // It says it's for another now: both hear of it, and both lists are right by then.
    await hear(1, skin(1, 'ghost'));
    await hear(1, null); await hear(1, null); await hear(4, DAMAGED);
  } finally { console.error = error; }
  assert.deepEqual(told, ['bit', 'bit', 'bit', 'ghost', 'ghost']);
  assert.deepEqual(seen, [['bit', 1, 1], ['bit', 2, 1], ['bit', 1, 0], ['ghost', 1, 0], ['ghost', 0, 0]]);
  assert.equal(errors.length, 5);
  end();
  await hear(5, skin(5));
  assert.deepEqual([told.length, seen.length], [5, 6]);
});

test('an id changes its kind: what was there goes, wherever it was', async () => {
  const { made, hear, names, nameOf, asked, told } = await start({ 1: companion(1) });
  await hear(1, skin(1));
  assert.deepEqual([nameOf(1), made.kept(idOf(1)), made.all(), names('bit')], [undefined, null, [], [['Sunset'], []]]);
  await hear(1, animation(1));
  assert.deepEqual([names('bit'), told], [[[], ['Wave']], ['bit', 'bit']]);
  await hear(1, animation(1, 'ghost'));
  assert.deepEqual([names('bit'), names('ghost')], [[[], []], [[], ['Wave']]]);
  await hear(1, companion(1, 'Back'));
  assert.deepEqual([nameOf(1), made.all(), names('ghost')], ['Back', [idOf(1)], [[], []]]);
  assert.deepEqual(asked, ['addDesign', 'removeDesign', 'addDesign'].map(what => `${what} ${idOf(1)}`));
});

test('skins and animations go to the runtime by the companion they are for: all of them at the start, and after each change', async () => {
  const { runtime, asked, hear, made } = await start({ 5: skin(5, 'bit', 'E'), 2: skin(2, 'bit', 'B'), 4: skin(4, 'ghost', 'D'), 3: animation(3), 1: companion(1) }), given = [], { setOwn } = runtime;
  const worn = id => (runtime.own.get(id) ?? []).map(({ name }) => name), moves = id => (runtime.moves.get(id) ?? []).map(({ play }) => play.name);
  assert.deepEqual([worn('bit'), worn('ghost'), runtime.own.size, moves('bit'), runtime.moves.size], [['B', 'E'], ['D'], 2, ['Wave'], 1]);
  const { colors, follows, on, play } = readKept(animation(3));
  assert.deepEqual(runtime.moves.get('bit'), [{ colors, follows, on, play }], 'what effective (runtime/own.js) takes');
  assert.deepEqual(runtime.own.get('bit')[0], readKept(skin(2, 'bit', 'B')).skin);
  runtime.setOwn = (id, set) => { given.push(id); setOwn(id, set); };
  await hear(6, skin(6, 'bit', 'F'));
  assert.deepEqual(worn('bit'), ['B', 'E', 'F'], 'whoever waits for the file waits for this');
  await hear(2, skin(2, 'bit', 'Night'));
  await hear(5, null);
  assert.deepEqual([worn('bit'), given], [['Night', 'F'], ['bit', 'bit', 'bit']]);
  // For another companion now: both hear of it.
  await hear(6, skin(6, 'ghost', 'F'));
  assert.deepEqual([worn('bit'), worn('ghost'), given.slice(3).sort()], [['Night'], ['D', 'F'], ['bit', 'ghost']]);
  // What can't be read changes nothing, and neither does anything that is no skin and no animation.
  given.length = 0;
  for (const text of [DAMAGED, HUGE]) await hear(2, text);
  assert.deepEqual(worn('bit'), ['Night']);
  given.length = 0;
  await hear(3, DAMAGED); await hear(1, companion(1, 'Other')); await hear(7, UNKNOWN);
  assert.deepEqual([given, moves('bit'), asked], [[], ['Wave'], ['addDesign', 'replaceDesign'].map(what => `${what} ${idOf(1)}`)]);
  await hear(3, animation(3, 'bit', 'Other'));
  assert.deepEqual([given, moves('bit')], [['bit'], ['Other']], 'whoever waits for the file waits for this');
  await hear(3, animation(3, 'ghost', 'Other'));
  assert.deepEqual([given.slice(1).sort(), moves('bit'), moves('ghost')], [['bit', 'ghost'], [], ['Other']]);
  await hear(2, null);
  assert.equal(runtime.own.has('bit'), false, 'without a skin it has none');
  await hear(3, null);
  assert.deepEqual([runtime.moves.size, worn('ghost')], [0, ['D', 'F']], 'and without an animation it still has its skins');
  made.stop();
  await hear(8, skin(8, 'bit'));
  assert.equal(runtime.own.has('bit'), false);
});

test('a list with many skins is given once for each companion, before it\'s ready', async () => {
  const given = [], texts = Object.fromEntries(Array.from({ length: 30 }, (_, n) => [n + 1, skin(n + 1, n % 2 ? 'bit' : 'ghost')]));
  const { hear } = await start(texts, { setOwn: (id, { skins }) => { given.push([id, skins.length]); } });
  assert.deepEqual(given.sort(), [['bit', 15], ['ghost', 15]]);
  await Promise.all([hear(1, null), hear(3, null)]);
  assert.deepEqual(given.at(-1), ['ghost', 13]);
});

test('a runtime is never asked about own skins and animations as long as there is none, and one that can\'t take them costs nothing else', async t => {
  const said = t.mock.method(console, 'error', () => {}), without = { setOwn: undefined };
  const { asked, hear } = await start({ 1: companion(1) }, without);
  await hear(3, UNKNOWN); await hear(1, null);
  assert.deepEqual([asked, said.mock.callCount()], [['addDesign', 'removeDesign'].map(what => `${what} ${idOf(1)}`), 0]);
  const other = await start({ 1: skin(1), 2: companion(2) }, without);
  assert.deepEqual([other.names('bit')[0], other.nameOf(2), said.mock.callCount()], [['Sunset'], 'Nova', 1]);
  await other.hear(3, animation(3));
  assert.deepEqual([other.names('bit'), said.mock.callCount()], [[['Sunset'], ['Wave']], 2]);
});

test('of skins and animations nothing is ever one of the runtime\'s designs', async () => {
  const { hear, asked, made } = await start({ 1: skin(1), 2: animation(2) });
  for (const text of [skin(1, 'ghost'), NEWER('companion-skin'), DAMAGED, UNKNOWN, animation(1), null, skin(1)]) await hear(1, text);
  await hear(2, null);
  assert.deepEqual([asked, made.shown(idOf(1))], [[], true]);
});

test('a change that can\'t be read: what is shown stays, but it isn\'t what is kept', async () => {
  for (const [was, get, name] of [[companion, made => made.kept(idOf(1)), file => file.design.name], [skin, made => made.of('bit').skins[0], file => file.skin.name], [animation, made => made.of('bit').animations[0], file => file.play.name]]) {
    const { kind } = readKept(was(1)), other = kind === 'companion' ? 'companion-skin' : 'companion';
    for (const [text, problem, says, locked] of [[DAMAGED, 'damaged', null, false], [HUGE, 'too-big', null, true], [NEWER(kind), 'newer', kind, true], [`{"format":"${kind}","version":1}`, 'refused', kind, true], [withId(was(1), idOf(2)), 'refused', kind, true]]) {
      const { made, hear, told, runtime } = await start({ 1: was(1) }), before = get(made), shown = runtime.inspect.all[idOf(1)];
      const rev = await hear(1, text), now = get(made);
      assert.deepEqual(made.now(idOf(1)), { rev, text, kind: says, problem });
      // Its own number, text and parts, never the new number with the old text.
      assert.deepEqual(now, { ...before, locked }, problem);
      assert.ok(now.rev < rev && now.text === was(1) && made.rev(idOf(1)) === rev);
      assert.deepEqual([now === before, told.length, runtime.inspect.all[idOf(1)] === shown], [!locked, kind !== 'companion' ? 1 + locked : 0, true]);
      assert.deepEqual(problemOf(made, 1), [problem, says ?? undefined]);
      // The next one that can be read is what counts again.
      await hear(1, was(1));
      assert.deepEqual([get(made).locked, get(made).rev, problemOf(made, 1)], [false, made.rev(idOf(1)), undefined]);
      // Known to be something else: then this one isn't there any more.
      await hear(1, NEWER(other));
      assert.deepEqual([get(made) ?? null, made.file(idOf(1)), runtime.inspect.all[idOf(1)], problemOf(made, 1)], [null, null, undefined, ['newer', other]]);
      assert.equal(name(now), name(before));
    }
  }
});

test('locked: for as long as what is kept can\'t be read here, unless it\'s damaged, and as its own text says', async () => {
  const { made, hear } = await start({ 1: skin(1) }), locked = () => made.of('bit').skins[0].locked;
  const steps = [[NEWER('companion-skin'), true], [DAMAGED, false], [HUGE, true], [HUGE, true], [DAMAGED, false], [more(skin(1)), true], [DAMAGED, true], [NEWER('companion-skin'), true], [DAMAGED, true], [skin(1), false]];
  for (const [text, is] of steps) { await hear(1, text); assert.equal(locked(), is, `${text.slice(0, 40)} ${is}`); }
});

test('what was never readable is named, with its kind where the text says one, and is nowhere else', async () => {
  const { made, names, all } = await start({ 1: DAMAGED, 2: HUGE, 3: UNKNOWN, 4: NEWER('companion-animation'), 5: '{"format":"companion-skin","version":1}' });
  assert.deepEqual([1, 2, 3, 4, 5].map(n => problemOf(made, n)), [['damaged', undefined], ['too-big', undefined], ['newer', 'companion-song'], ['newer', 'companion-animation'], ['refused', 'companion-skin']]);
  assert.deepEqual([Object.keys(all), made.all(), names('bit'), made.file(idOf(5))], [[], [], [[], []], null]);
  assert.deepEqual(made.now(idOf(3)).kind, 'companion-song');
});

test('one that was deleted: nothing of it is left but its number', async () => {
  const { made, hear, names } = await start({ 1: skin(1), 2: animation(2) });
  const rev = await hear(1, null);
  assert.deepEqual([made.now(idOf(1)), made.file(idOf(1)), names('bit')], [{ rev, text: null, kind: null, problem: null }, null, [[], ['Wave']]]);
  // Unreadable after that: there is nothing before it to show.
  await hear(1, DAMAGED);
  assert.deepEqual([made.file(idOf(1)), names('bit')], [null, [[], ['Wave']]]);
});

test('an id that isn\'t one of theirs has no file here', async () => {
  const { made, all } = await start();
  const files = [{ id: 'bit', rev: 1, text: skin(1) }], runtime = pretendRuntime();
  const other = bindMade(runtime, { list: async () => ({ rev: 1, files }), subscribe: () => () => {} });
  await other.ready;
  assert.deepEqual([other.of('bit').skins, other.problems()], [[], [{ id: 'bit', rev: 1, problem: 'refused', kind: 'companion-skin' }]]);
  assert.deepEqual([made.problems(), Object.keys(all)], [[], []]);
});
