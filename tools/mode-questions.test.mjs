// What a menu asks about the modes, and the verdict behind it (runtime/mode-questions.js, engine/mode-verdict.js): what a person changed,
// whole or broken; the questions where three different modes are about; every thing of everybody with its switches thrown at random; and
// that nothing behaves differently as long as none of it is in force.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, ids, live } from './lib/live.mjs';
import { PaintedCanvas } from './live-runtime.mjs';
import { layOwn } from '../engine/own-play.js';
import { momentsOf } from './lib/our-plays.mjs';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { attackMoves } from '../engine/catalog.js';
import { setLessFlashing } from '../engine/less-flashing.js';
import { MODE_EVENTS, MODE_SIZES, namesFor } from '../engine/mode-names.js';
import { row } from '../engine/mode-rules.js';
import { against, mayDo } from '../engine/mode-verdict.js';
import { order } from '../engine/modes.js';
import { withPlays } from '../engine/plays.js';
import { MODES_IN_FORCE, modesIn } from '../engine/saved-modes.js';
import { createRuntime } from '../runtime/index.js';
import { createModeQuestions } from '../runtime/mode-questions.js';

const skins = Object.fromEntries(Object.keys(TEST_SKINS).map(name => [`skin-${name}`, testDesign(name)]));
// (With one that somebody drew for each moment there is: one of them plays as its attack on bugs.)
const drawnFor = (id, more) => withPlays({ ...layOwn(designs[id], Object.values(momentsOf(designs[id], { more })).map(file => ({ for: id, ...file }))).design, id });
const drawn = { bit: drawnFor('bit', ['travel', 'fight']), ares: drawnFor('ares', ['travel', 'fight']), raccoon: drawnFor('raccoon', []) };
// (And one with its idle one, its dance and its blow for a duel switched off in their files: runtime/own.js puts that into "does".)
drawn.zeus = drawnFor('zeus', ['travel', 'fight']);
drawn.zeus.does = { ...drawn.zeus.does, ...Object.fromEntries(drawn.zeus.plays.filter(({ as }) => ['idle', 'dance', 'fight'].includes(as)).map(play => [`zeus.${play.id}`, false])) };
// (One that somebody made has the general ways to travel as well, and they start off where it has one of its own.)
const made = 'my-robot0000001', everybody = { ...designs, ...skins, [made]: { ...designs.robot, id: made } };

// A runtime that never starts, with everybody and nobody on its screen: the settings window's.
async function menu(t, { mode = 'lively', saved = {}, who = everybody, options = {} } = {}) {
  const store = new Map(Object.entries(saved));
  const runtime = await createRuntime({ canvas: new PaintedCanvas(), designs: who, weather: () => import('../engine/weather/index.js'),
    world: { snapshot: () => ({ viewport: { width: 320, height: 200 }, surfaces: [], occluders: [] }) },
    storage: { get: key => store.get(key) ?? null, set: (key, value) => store.set(key, value) },
    options: { mode, snowByMode: true, companions: [], ...options } });
  t.after(() => runtime.destroy());
  return { runtime, all: runtime.inspect.all, ...runtime.inspect, change: saved => runtime.setModes(saved && { taken: true, ...saved }, { inForce: true }) };
}
const off = (...names) => Object.fromEntries(names.map(name => [name, false])), on = (...names) => Object.fromEntries(names.map(name => [name, true]));
const inAll = value => Object.fromEntries(order.map(mode => [mode, value]));

// ---------- the rows ----------
test('a row has a word for every size and event, and a clock for everything that somebody can switch on', () => {
  for (const mode of order) {
    const { on, may, clocks, travel } = row(mode);
    assert.deepEqual(Object.keys(on).sort(), [...MODE_SIZES, ...MODE_EVENTS].sort());
    for (const [kind, event] of [['party', 'parties'], ['duel', 'fights'], ['evil', 'evil'], ['ball', 'playful']]) {
      assert.equal(may[kind], on[event], `${mode} ${kind}`);
      const { every, after } = clocks[kind], [from, to] = [every].flat();
      assert.ok(from > 0 && (to ?? from) >= from, `${mode} ${kind}`);
      // (Ten minutes at most until the first one, whether that is a time of its own or the usual one. A ball game has no switch of its own.)
      if (kind !== 'ball') assert.ok([after ?? every].flat().at(-1) <= 10, `${mode} ${kind}`);
    }
    assert.deepEqual([may.naps, may.pointer, may.snow, may.babies], [on.naps, on.pointer, on.snow, on.big], mode);
    assert.ok(clocks.naps.tired > 0 && clocks.bug.after[1] <= 10 && clocks.snow, mode);
    assert.equal(travel.steps, travel.far === 0, mode);
  }
  assert.equal(row(null), undefined);
});

// ---------- what a person changed ----------
test('all that is saved counts at once: a mode, one companion, everybody', async t => {
  const { change, modes, given, tickOf, whyNot } = await menu(t);
  const lively = { mode: 'lively', screen: 'lively' };
  for (const mode of order) assert.deepEqual(modes()[mode], { on: given(mode).on, its: {} });
  change({ lively: { on: { fights: false, calm: false }, its: { size: 3, sharp: false } }, of: { clawd: { lively: { 'does:think': true }, wild: { 'does:think': false } } }, all: { lively: { 'does:text': true } } });
  assert.deepEqual([modes().lively.on.fights, modes().lively.on.calm, modes().lively.on.parties, modes().wild.on.fights, modes().lively.its], [false, false, true, true, { size: 3, sharp: false }]);
  assert.deepEqual([tickOf('clawd', 'does:think', 'lively'), tickOf('clawd', 'does:think', 'wild'), tickOf('clawd', 'does:think', 'relaxed')],
    [{ on: true, by: 'hand' }, { on: false, by: 'hand' }, { on: true, by: 'size' }]);
  assert.deepEqual([tickOf('bit', 'does:text', 'lively'), tickOf('duck', 'does:think', 'lively')], [{ on: true, by: 'all' }, { on: false, by: 'size' }]);
  assert.deepEqual([whyNot('clawd', 'does:think', lively), whyNot('duck', 'does:think', lively), whyNot('clawd', 'does:fight.duel', lively)],
    [[], [{ why: 'size', size: 'calm', mode: 'lively' }], [{ why: 'event', event: 'fights', mode: 'lively' }]]);

  // The next one is all there is: what isn't in it is as the mode comes.
  change({ of: { bit: { lively: { 'idle:poppixel': false } } } });
  assert.deepEqual([modes().lively, modes().all, modes().of], [{ on: given('lively').on, its: {} }, {}, { bit: { lively: { 'idle:poppixel': false } } }]);
  assert.deepEqual([tickOf('clawd', 'does:think', 'lively'), tickOf('bit', 'idle:poppixel', 'lively')], [{ on: true, by: 'size' }, { on: false, by: 'hand' }]);
  change({});
  assert.deepEqual([modes().of, tickOf('bit', 'idle:poppixel', 'lively')], [{}, { on: true, by: 'size' }]);
});

test('what is broken counts as not there, each part by itself, and what nobody knows stays', async t => {
  const { change, modes, given, tickOf } = await menu(t);
  const later = { on: { fights: false }, its: {} };
  change({
    ambient: { on: { fights: 'yes', parties: true, confetti: true, rain: 7 }, its: [3], more: { of: 'a later one' } }, relaxed: 'nothing', lively: { on: null }, wild: { on: [true], its: { size: 2 } },
    'own-abc': later,
    of: { clawd: { lively: { 'does:think': 1, 'does:chair': false, 'idle:later': false }, wild: [], 'own-abc': { 'does:think': false } }, duck: 5, constructor: { lively: { 'does:think': false } } },
    all: { lively: null, wild: { 'does:text': false, 'does:chair': 'off' } },
  });
  assert.deepEqual(modes().ambient, { on: { ...given('ambient').on, parties: true, confetti: true }, its: {}, more: { of: 'a later one' } });
  assert.deepEqual([modes().relaxed, modes().lively, modes().wild], [{ on: given('relaxed').on, its: {} }, { on: given('lively').on, its: {} }, { on: given('wild').on, its: { size: 2 } }]);
  assert.deepEqual(modes()['own-abc'], later);
  assert.deepEqual(modes().of.clawd, { lively: { 'does:chair': false, 'idle:later': false }, 'own-abc': { 'does:think': false } });
  assert.deepEqual([Object.hasOwn(modes().of, 'duck'), modes().all], [false, { wild: { 'does:text': false } }]);
  assert.deepEqual([tickOf('clawd', 'does:think', 'lively'), tickOf('clawd', 'does:chair', 'lively'), tickOf('duck', 'does:think', 'lively'), tickOf('bit', 'does:text', 'wild'), tickOf('duck', 'does:chair', 'wild')],
    [{ on: true, by: 'size' }, { on: false, by: 'hand' }, { on: true, by: 'size' }, { on: false, by: 'all' }, { on: true, by: 'size' }]);
  for (const nothing of [null, undefined, 'text', 5, []]) { change(nothing && typeof nothing === 'object' && !Array.isArray(nothing) ? nothing : null); assert.deepEqual(modes().ambient, { on: given('ambient').on, its: {} }); }
});

test('what is given is a copy, and so is what is taken', async t => {
  const { change, modes, given, tickOf } = await menu(t), saved = { of: { duck: { lively: { 'does:think': false } } } };
  change(saved);
  saved.of.duck.lively['does:think'] = true;
  modes().of.duck.lively['does:think'] = true;
  modes().lively.on.fights = given('lively').on.fights = false;
  assert.deepEqual([tickOf('duck', 'does:think', 'lively'), modes().lively.on.fights, given('lively').on.fights, row('lively').on.fights], [{ on: false, by: 'hand' }, true, true, true]);
  assert.equal(given('own-abc'), null);
});

test('as it is saved, in texts', async t => {
  const { change, tickOf, modes } = await menu(t);
  change(modesIn({ 'modes.wild': '{"on":{"naps":true}}', 'modes.of.duck': '{"wild":{"does:think":false}}', 'modes.all': '{"wild":{"does:text":false}}', 'modes.lively': 'broken' }));
  assert.deepEqual([modes().wild.on.naps, tickOf('duck', 'does:think', 'wild'), tickOf('bit', 'does:text', 'wild'), modes().lively.its], [true, { on: false, by: 'hand' }, { on: false, by: 'all' }, {}]);
});

// ---------- the switches from before ----------
const BEFORE = { 'companion.ares': '{"does":{"fight.duel":false,"warcry":false,"attack.hoplite.thrust":false}}', [`companion.${made}`]: '{"does":{"jetpack":true}}', events: '{"bugs":false}', 'pointer.calm': 'on' };
test('until the switches from before have been taken over they count, and nothing else does', async t => {
  const { runtime, change, modes, tickOf, whyNot } = await menu(t, { saved: BEFORE }), changed = { lively: { on: { parties: false } }, of: { ares: { lively: { 'idle:warcry': true } } } };
  const look = () => [modes(), tickOf('ares', 'idle:warcry', 'lively'), tickOf(made, 'does:jetpack', 'relaxed'), whyNot('ares', 'does:fight.duel', { mode: 'wild', screen: 'wild' }),
    whyNot('bit', 'does:pests', { mode: 'lively', screen: 'lively' }), whyNot('bit', 'does:pointer', { mode: 'ambient', screen: 'ambient' })];
  const [now, ...rest] = look();
  assert.deepEqual(rest, [{ on: false, by: 'hand' }, { on: true, by: 'hand' }, [{ why: 'one' }], [{ why: 'event', event: 'bugs', mode: 'lively' }], []]);
  assert.deepEqual(now.of.ares, inAll({ 'does:fight.duel': false, 'idle:warcry': false, 'attack:hoplite.thrust': false }));
  assert.deepEqual([now.ambient.on.pointer, now.relaxed.on.snow, now.ambient.on.snow, now.wild.on.bugs, now.wild.on.evil, now.all], [true, true, false, false, true, {}]);
  runtime.setModes(changed, { inForce: true });
  assert.deepEqual(look(), [now, ...rest], 'not taken over');
  for (const taken of [1, '1', 'true', 'broken', {}, [true], null, false]) { runtime.setModes({ ...changed, taken }, { inForce: true }); assert.deepEqual(look(), [now, ...rest], `taken: ${JSON.stringify(taken)}`); }
  runtime.setModes({ ...changed, taken: true });
  assert.equal(MODES_IN_FORCE, false);
  assert.deepEqual(look(), [now, ...rest], 'not in force');
  change(changed);
  assert.deepEqual([modes().lively.on.parties, modes().wild.on.bugs, modes().ambient.on.pointer, tickOf('ares', 'idle:warcry', 'lively'), tickOf(made, 'does:jetpack', 'relaxed'), whyNot('ares', 'does:fight.duel', { mode: 'wild', screen: 'wild' })],
    [false, true, false, { on: true, by: 'hand' }, { on: false, by: 'given' }, []]);
});

test('by the switches from before it says what is said by the ids of before, for what an event brings', async t => {
  const { runtime, all, whyNot } = await menu(t), random = randomFrom(seedOf('before')), chance = p => random() < p;
  const ROWS = ['party.host', 'party.join', 'fight.duel', 'fight.evil', 'pests', 'weather', 'nap'];
  let asked = 0, no = 0;
  for (let round = 0; round < 24; round++) {
    runtime.setOptions({ events: Object.fromEntries(['parties', 'fights', 'bugs', 'evil'].filter(() => chance(0.5)).map(event => [event, chance(0.6)])), weather: { kind: chance(0.5) ? 'snow' : 'off', calm: chance(0.5) ? 'snow' : 'off' } });
    for (const id of [...ids].sort(() => random() - 0.5).slice(0, 20)) {
      // (Without one that is only for bugs: asked by its id, Fights alone would do for that.)
      const moves = attackMoves(all[id].design).filter(({ move }) => !move.later && move.duel !== 0).map(({ id }) => id);
      const does = Object.fromEntries([...ROWS.slice(0, 6), ...moves.slice(1)].filter(() => chance(0.4)).map(what => [what, chance(0.5)]));
      runtime.setCompanion(id, { does });
      for (const screen of order) for (const mode of order) for (const what of [...ROWS, ...moves]) {
        const name = what.startsWith('attack.') ? what.replace('.', ':') : `does:${what}`, now = whyNot(id, name, { mode, screen }), was = whyNot(id, what, { mode, screen });
        assert.equal(now?.length === 0, was?.length === 0, `${id} ${what} ${mode} on ${screen}: ${JSON.stringify([now, was, does, runtime.getOptions().events])}`);
        asked++; if (was?.length) no++;
      }
    }
  }
  assert.ok(asked > 50000 && no > asked / 5 && no < asked * 0.9, `${asked} ${no}`);
});

// ---------- the questions ----------
test('the mode a page shows, the one of the companion and the one of the screen are three', async t => {
  const { runtime, change, whyNot, tickOf } = await menu(t, { mode: 'relaxed', options: { looks: { ares: { mode: 'wild' }, bit: { mode: 'still' }, duck: { mode: 'still' } } } });
  change({ wild: { on: { bugs: false } }, lively: { on: { snow: false } }, relaxed: { on: { calm: false } }, of: { ares: { wild: { 'does:think': false }, lively: { 'does:think': true } } } });
  // The page shows Lively, the companion goes by Wild, the screen by Relaxed.
  assert.equal(runtime.inspect.modeOf('ares'), 'wild');
  assert.deepEqual(whyNot('ares', 'does:think', { mode: 'lively', screen: 'relaxed' }), []);
  assert.deepEqual(whyNot('ares', 'does:think'), [{ why: 'one' }], 'by itself it goes by its own');
  assert.deepEqual(whyNot('ares', 'does:think', { mode: null }), [{ why: 'size', size: 'calm', mode: 'relaxed' }], 'as everyone');
  assert.deepEqual(whyNot('ares', 'does:fight.duel', { mode: 'lively', screen: 'relaxed' }), [{ why: 'screenMode', mode: 'relaxed', event: 'fights' }]);
  assert.deepEqual(whyNot('ares', 'does:fight.duel', { mode: 'lively', screen: 'wild' }), []);
  assert.deepEqual(whyNot('ares', 'does:pests', { mode: 'lively', screen: 'relaxed' }), [], 'bugs go by its own mode alone');
  assert.deepEqual(whyNot('ares', 'does:pests'), [{ why: 'event', event: 'bugs', mode: 'wild' }]);
  assert.deepEqual(whyNot('ares', 'does:weather', { mode: 'lively', screen: 'relaxed' }), [{ why: 'event', event: 'snow', mode: 'lively' }]);
  assert.deepEqual(whyNot('duck', 'does:think', { mode: 'lively' }), []);
  assert.deepEqual([whyNot('duck', 'does:think'), whyNot('bit', 'idle:poppixel', { mode: 'still' })], [[{ why: 'still' }], [{ why: 'still' }]]);
  assert.deepEqual([whyNot('ares', 'does:think', { mode: 'own-abc' }), whyNot('ares', 'does:think', { mode: 'lively', screen: 'own-abc' }), tickOf('ares', 'does:think', 'own-abc'), tickOf('ares', 'does:think')], [null, null, null, null]);
  // (None of that changed the modes.)
  assert.deepEqual([runtime.inspect.mode, runtime.inspect.modeOf('ares'), runtime.inspect.modeOf('bit')], ['relaxed', 'wild', 'still']);
});

test('each question', async t => {
  const { change, tickOf, sizeOf, eventsOf, canAt, keepsOne, whyNot } = await menu(t), here = { mode: 'lively', screen: 'lively' };
  assert.deepEqual([tickOf(made, 'does:jetpack', 'wild'), tickOf('ghost', 'does:jetpack', 'wild'), tickOf('ares', 'attack:hoplite.thrust', 'ambient'), tickOf('zeus', 'does:fight.evil', 'ambient')], [{ on: false, by: 'given' }, undefined, { on: true, by: 'given' }, { on: true, by: 'given' }]);
  assert.deepEqual([sizeOf('bit', 'idle:poppixel'), sizeOf('ares', 'attack:hoplite.thrust'), sizeOf('clawd', 'does:basketball'), sizeOf('clawd', 'does:babies'), sizeOf('bit', 'does:babies')], ['calm', null, 'playful', 'big', undefined]);
  assert.deepEqual([eventsOf('ares', 'attack:hoplite.thrust'), eventsOf('zeus', `epic:${designs.zeus.fight.ultra}`), eventsOf('bit', 'idle:poppixel'), eventsOf('clawd', 'does:bed'), eventsOf('bit', 'travel:chariot')], [['fights', 'bugs'], ['fights'], [], ['naps'], undefined]);
  assert.deepEqual([canAt('zeus', 'epic'), canAt('bit', 'epic'), canAt('bit', 'fights'), canAt('nobody', 'big')], [true, false, true, undefined]);
  // One with a single attack has no tick for it.
  assert.deepEqual([attackMoves(designs.chrome), tickOf('chrome', 'attack:sword', 'lively'), keepsOne('chrome', 'lively', 'does:fight.duel')], [[], undefined, []]);
  // The last one for the one or the other.
  const all = attackMoves(designs.ares).map(({ id }) => id.replace('.', ':')), [first, second, ...rest] = all;
  change({ of: { ares: { lively: off(...rest) } } });
  assert.deepEqual([keepsOne('ares', 'lively', first), keepsOne('ares', 'lively', second)], [[], []]);
  change({ of: { ares: { lively: off(second, ...rest) } } });
  assert.deepEqual([keepsOne('ares', 'lively', first), keepsOne('ares', 'lively', second), keepsOne('ares', 'wild', first)], [['fights', 'bugs'], [], []]);
  // With none ticked one stays: one, and not all of them.
  change({ of: { ares: { lively: off(...all) } } });
  assert.deepEqual([keepsOne('ares', 'lively', first), whyNot('ares', first, here), whyNot('ares', second, here), tickOf('ares', first, 'lively')], [['fights', 'bugs'], [], [{ why: 'one' }], { on: false, by: 'hand' }]);
});

test('one attack for fights and one for bugs, each by itself: only for bugs, only for duels, and weapons that came later', async t => {
  const { change, keepsOne, whyNot, eventsOf } = await menu(t), here = { mode: 'lively', screen: 'lively' };
  const attacks = id => attackMoves(everybody[id]).map(({ id }) => id.replace('.', ':'));
  const munch = 'attack:banditfight.munch', hers = attacks('raccoon');
  assert.deepEqual(eventsOf('raccoon', munch), ['bugs']);
  change({ of: { raccoon: { lively: off(...hers.filter(name => name !== munch)) } } });
  const its = hers.find(name => name !== munch);
  assert.deepEqual([keepsOne('raccoon', 'lively', munch), keepsOne('raccoon', 'lively', its), whyNot('raccoon', its, here), whyNot('raccoon', munch, here)], [['bugs'], ['fights'], [], []]);
  // The box and the sword are for both, what came later for duels alone.
  const player = attacks('skin-keeper'), bow = 'attack:playerfight.bow', box = 'attack:playerfight.box';
  assert.deepEqual([eventsOf('skin-keeper', bow), eventsOf('skin-keeper', box)], [['fights'], ['fights', 'bugs']]);
  change({ of: { 'skin-keeper': { lively: off(...player.filter(name => name !== bow)) } } });
  assert.deepEqual([keepsOne('skin-keeper', 'lively', bow), keepsOne('skin-keeper', 'lively', box), whyNot('skin-keeper', box, here)], [['fights'], ['bugs'], []]);
  // (Kept for bugs alone: with those off it is out, whatever Fights says.)
  change({ lively: { on: { bugs: false } }, of: { 'skin-keeper': { lively: off(...player.filter(name => name !== bow)) } } });
  assert.deepEqual(whyNot('skin-keeper', box, here), [{ why: 'event', event: 'bugs', mode: 'lively' }]);
  change({ of: { 'skin-keeper': { lively: off(...player) } } });
  assert.deepEqual([keepsOne('skin-keeper', 'lively', box), keepsOne('skin-keeper', 'lively', bow), whyNot('skin-keeper', bow, here)], [['fights', 'bugs'], [], [{ why: 'one' }]]);
});

test('an attack for one of the two alone, and a snow game as that', async t => {
  const { all, change } = await menu(t), me = all['skin-keeper'], box = 'attack:playerfight.box', bow = 'attack:playerfight.bow';
  const may = (name, event) => mayDo(me, name, { mode: 'lively', event }), others = attackMoves(me.design).map(({ id }) => id.replace('.', ':')).filter(name => name !== bow);
  change({});
  assert.deepEqual([may(box, 'fights'), may(box, 'bugs'), may(bow, 'fights'), may(bow, 'bugs'), may(box, 'parties')], [true, true, true, undefined, undefined]);
  change({ of: { 'skin-keeper': { lively: off(...others) } } });
  assert.deepEqual([may(box, 'fights'), may(box, 'bugs'), may(bow, 'fights')], [false, true, true]);
  assert.deepEqual(against(me, box, { mode: 'lively', event: 'fights' }), [{ why: 'one' }]);
  change({ lively: { on: off('bugs') } });
  assert.deepEqual([may(box, 'fights'), may(box, 'bugs')], [true, false]);
  change({ lively: { on: off('playful', 'epic') } });
  assert.deepEqual([undefined, 'snow'].map(event => mayDo(all.capybara, 'idle:onsen', { mode: 'lively', event })), [false, true]);
  assert.equal(mayDo(all.zeus, `epic:${designs.zeus.fight.ultra}`, { mode: 'lively', event: 'fights' }), false);
});

test('drawn ones: one for its duels counts as an attack for them, and one as its blow comes for every bug', async t => {
  const { all, change, keepsOne, whyNot, tickOf, sizeOf, eventsOf } = await menu(t, { who: { ...designs, ...drawn } }), here = { mode: 'lively', screen: 'lively' };
  const { plays } = all.ares.design, one = as => `play:${plays.find(play => play.as === as).id}`, attacks = attackMoves(designs.ares).map(({ id }) => id.replace('.', ':'));
  assert.deepEqual([sizeOf('ares', one('idle')), sizeOf('ares', one('fight')), tickOf('ares', one('dance'), 'ambient')], ['calm', null, { on: true, by: 'given' }]);
  change({ of: { ares: { lively: off(...attacks) } } });
  assert.deepEqual([keepsOne('ares', 'lively', one('fight')), whyNot('ares', attacks[0], here)], [['fights'], [{ why: 'one' }]]);
  change({ of: { ares: { lively: off(...attacks, one('fight')) } } });
  assert.deepEqual([keepsOne('ares', 'lively', attacks[0]), whyNot('ares', attacks[0], here), whyNot('ares', one('fight'), here)], [['fights'], [], [{ why: 'one' }]]);
  change({ lively: { on: { fights: false } } });
  assert.deepEqual(whyNot('ares', attacks[0], here), [{ why: 'event', event: 'fights', mode: 'lively' }], 'for bugs its blow is another one');
  const munch = 'attack:banditfight.munch';
  assert.deepEqual([tickOf('raccoon', munch, 'lively'), whyNot('raccoon', munch, here), keepsOne('raccoon', 'lively', munch), eventsOf('raccoon', munch)], Array(4).fill(undefined), 'for bugs alone, and a drawn one comes for those');
  assert.deepEqual([eventsOf('ares', attacks[0]), eventsOf('raccoon', 'attack:banditfight.peel')], [['fights'], ['fights']]);
  // Dances come with parties, and go by no size.
  change({ lively: { on: off(...MODE_SIZES) } });
  assert.deepEqual([whyNot('ares', one('dance'), here), whyNot('ares', one('idle'), here)], [[], [{ why: 'size', size: 'calm', mode: 'lively' }]]);
});

test('one always stays of the attacks, and of nothing else: its only drawn dance, unticked, is out', async t => {
  const { all, change, whyNot, keepsOne } = await menu(t, { who: { ...designs, ...drawn } }), here = { mode: 'lively', screen: 'lively' }, dance = `play:${drawn.ares.plays.find(play => play.as === 'dance').id}`;
  change({ of: { ares: { lively: off(dance) } } });
  assert.deepEqual([whyNot('ares', dance, here), mayDo(all.ares, dance, here), keepsOne('ares', 'lively', dance)], [[{ why: 'one' }], false, []]);
});

test("a drawn one that doesn't go with the skin it wears: null, whatever is asked", async t => {
  const { all, whyNot, tickOf, eventsOf, sizeOf } = await menu(t, { who: { ...designs, ...drawn } }), here = { mode: 'lively', screen: 'lively' }, one = as => `play:${drawn.ares.plays.find(play => play.as === as).id}`;
  const { look } = all.ares, { body } = all.ares.design;
  all.ares.look = { ...look, design: { ...all.ares.design, body: { ...body, variants: {} } } };
  assert.deepEqual([whyNot('ares', one('idle'), here), whyNot('ares', one('idle'), { mode: 'still' }), tickOf('ares', one('fight'), 'lively'), eventsOf('ares', one('fight')), sizeOf('ares', one('idle')), mayDo(all.ares, one('fight'), here)], Array(6).fill(null));
  all.ares.look = look;
});

test('null while its moves are loading, undefined for what it can never do', () => {
  const me = { design: designs.ares, does: {}, chosen: { does: {} } }, loading = createModeQuestions({ all: { ares: me }, isReady: () => false, snowsIn: () => null, before: () => 'before' });
  assert.deepEqual([loading.tickOf('ares', 'attack:hoplite.thrust', 'lively'), loading.whyNot('ares', 'does:think', { mode: 'lively', screen: 'lively' }), loading.keepsOne('ares', 'lively', 'attack:hoplite.thrust'), loading.canAt('ares', 'big'), loading.sizeOf('ares', 'does:think'), loading.eventsOf('ares', 'does:think')], Array(6).fill(null));
  assert.deepEqual([loading.tickOf('nobody', 'does:think', 'lively'), loading.whyNot('constructor', 'does:think', { mode: 'lively' }), loading.canAt('nobody', 'big')], Array(3).fill(undefined));
  assert.equal(loading.whyNot('ares', 'think', { mode: 'lively' }), 'before', 'the ids of before are asked as before');
});

test('what a companion can never do is undefined everywhere, also at Still', async t => {
  const { all, whyNot, tickOf, sizeOf, eventsOf, keepsOne } = await menu(t);
  for (const name of ['idle:unknown', 'does:babies', 'attack:hoplite.thrust', 'epic:skybreak']) for (const mode of ['still', ...order])
    assert.deepEqual([whyNot('bit', name, { mode, screen: 'wild' }), mayDo(all.bit, name, { mode, screen: 'wild' })], [undefined, undefined], `${name} ${mode}`);
  for (const name of ['idle:unknown', 'does:babies']) assert.deepEqual([tickOf('bit', name, 'wild'), sizeOf('bit', name), eventsOf('bit', name), keepsOne('bit', 'wild', name)], Array(4).fill(undefined), name);
});

test('what starts off names its size as well, if that is off, and comes once it is ticked', async t => {
  const { change, whyNot } = await menu(t), name = 'does:jetpack', ask = mode => whyNot(made, name, { mode, screen: mode });
  assert.deepEqual([ask('ambient'), ask('lively')], [[{ why: 'size', size: 'playful', mode: 'ambient' }, { why: 'one' }], [{ why: 'one' }]]);
  change({ ambient: { on: on('playful') }, of: { [made]: { lively: on(name) } }, lively: { on: off('playful') } });
  assert.deepEqual([ask('ambient'), ask('lively')], [[{ why: 'one' }], []]);
});

test('a drawn one that is switched off in its own file starts off in every mode, until somebody ticks it', async t => {
  const { change, whyNot, tickOf, keepsOne } = await menu(t, { who: { ...designs, ...drawn } }), { plays } = drawn.zeus, ofIts = as => `play:${plays.find(play => play.as === as).id}`;
  const given = { idle: ['ambient', 'relaxed', 'lively', 'wild'], dance: ['lively', 'wild'], fight: ['lively', 'wild'] };
  for (const counts of [false, true]) { if (counts) change({}); for (const [as, modes] of Object.entries(given)) for (const mode of modes)
    assert.deepEqual([tickOf('zeus', ofIts(as), mode), whyNot('zeus', ofIts(as), { mode, screen: mode })], [{ on: false, by: 'given' }, [{ why: 'one' }]], `${as} ${mode}`); }
  change({ of: { zeus: { lively: on(...['idle', 'dance', 'fight'].map(ofIts)) } } });
  for (const as of Object.keys(given)) assert.deepEqual([whyNot('zeus', ofIts(as), { mode: 'lively', screen: 'lively' }), whyNot('zeus', ofIts(as), { mode: 'wild', screen: 'wild' })], [[], [{ why: 'one' }]], as);
  // With its attacks unticked as well, one of those stays; the drawn one does where it is the only one ticked.
  const attacks = attackMoves(designs.zeus).map(({ id }) => id.replace('.', ':'));
  change({ of: { zeus: { lively: off(...attacks), wild: { ...off(...attacks), ...on(ofIts('fight')) } } } });
  assert.deepEqual([keepsOne('zeus', 'lively', attacks[0]), keepsOne('zeus', 'lively', ofIts('fight')), keepsOne('zeus', 'wild', ofIts('fight'))], [['fights'], [], ['fights']]);
});

// ---------- the verdict ----------
test('what goes with an event without a name of its own', async t => {
  const { all, change } = await menu(t), { clawd, ares, bit, capybara } = all, lively = { mode: 'lively' }, wild = { mode: 'wild' };
  const may = (me, what, where = lively) => mayDo(me, what, where), flip = (mode, ...events) => change({ [mode]: { on: off(...events) } });
  change({ lively: { on: off(...MODE_SIZES) } });
  for (const what of ['help', 'watch', 'cheer', 'bug', 'glitch', 'party.join', 'dance.wave', 'snowman', { id: 'flake', snow: true }, 'fight.duel', 'attack.hoplite.thrust']) assert.equal(may(ares, what), true, JSON.stringify(what));
  for (const what of ['shareBed', 'giveBed', 'dream', 'nap', 'bed']) assert.equal(may(all['skin-gardener'], what), true, what);
  for (const what of ['hunt', 'flee', 'keepAway']) assert.deepEqual([may(ares, what), may(ares, what, wild)], [false, true], what);
  const withs = { fights: ['help', 'watch', 'cheer'], bugs: ['bug', 'glitch'], parties: ['party.join', 'party.host', 'dance.wave'], snow: ['snowman', 'up', 'weather'], naps: ['shareBed', 'giveBed', 'dream', 'bed'] };
  for (const [event, whats] of Object.entries(withs)) { flip('lively', event); for (const what of whats) assert.equal(may(all['skin-gardener'], what), false, `${event} ${what}`); }
  flip('wild', 'evil');
  for (const what of ['hunt', 'flee', 'keepAway']) assert.equal(may(ares, what, wild), false, what);
  // Whoever doesn't fight watches, and nobody else helps.
  change({ of: { bit: { lively: off('does:fight.duel', 'does:pests', 'does:party.join', 'does:party.host') } } });
  assert.deepEqual(['watch', 'help', 'bug', 'dance.wave'].map(what => may(bit, what)), [true, false, false, false]);
  // Babies are Clawd's own and big, the ball is one thing, whoever throws it, and nothing switches a walk.
  change({ lively: { on: off('big') } });
  assert.deepEqual([may(clawd, 'babies'), may(bit, 'babies'), may(clawd, 'basketball.throw'), may(all.explorer, 'basketball.catch'), may(clawd, 'walk'), may(clawd, 'look')], [false, undefined, true, true, true, true]);
  change({ all: { lively: off('does:basketball') } });
  assert.deepEqual([may(clawd, 'basketball.throw'), may(all.explorer, 'basketball.catch')], [false, false]);
  // An own thing that is a snow game as well: by its size when it comes by itself, by snow when it is that game.
  change({ lively: { on: off('snow') } });
  assert.deepEqual([may(capybara, 'onsen'), may(capybara, { id: 'onsen', snow: true })], [true, false]);
  change({ lively: { on: off(...MODE_SIZES) } });
  assert.deepEqual([may(capybara, 'onsen'), may(capybara, { id: 'onsen', snow: true })], [false, true]);
  change({ of: { capybara: { lively: off('idle:onsen') } } });
  assert.deepEqual([may(capybara, 'onsen'), may(capybara, { id: 'onsen', snow: true })], [false, false]);
});

test("with the companion's own row for an event off, what belongs to it is out, and its own tick isn't the reason", async t => {
  const { change, whyNot, tickOf } = await menu(t), here = { mode: 'lively', screen: 'lively' }, thrust = 'attack:hoplite.thrust', wrath = `epic:${designs.ares.fight.ultra}`;
  const fights = { why: 'row', event: 'fights', name: 'does:fight.duel' }, bugs = { why: 'row', event: 'bugs', name: 'does:pests' };
  change({ of: { ares: { lively: off('does:fight.duel') } } });
  assert.deepEqual([whyNot('ares', 'does:fight.duel', here), whyNot('ares', thrust, here), whyNot('ares', wrath, here)], [[{ why: 'one' }], [], [fights]], 'its attacks go on for bugs');
  change({ of: { ares: { lively: off('does:fight.duel', 'does:pests') } } });
  assert.deepEqual([whyNot('ares', thrust, here), tickOf('ares', thrust, 'lively')], [[fights, bugs], { on: true, by: 'given' }]);
  change({ lively: { on: off('bugs') }, of: { ares: { lively: off('does:fight.duel', thrust) } } });
  assert.deepEqual(whyNot('ares', thrust, here), [fights, { why: 'event', event: 'bugs', mode: 'lively' }, { why: 'one' }]);
  // With both events off it is both as well: none of them is missing.
  change({ lively: { on: off('fights', 'bugs') } });
  assert.deepEqual(whyNot('ares', thrust, here), [{ why: 'event', event: 'fights', mode: 'lively' }, { why: 'event', event: 'bugs', mode: 'lively' }]);
  // Parties have two rows, and either will do.
  change({ of: { ares: { lively: off('does:party.join') } } });
  assert.deepEqual([whyNot('ares', 'does:party.join', here), whyNot('ares', 'does:party.host', here)], [[{ why: 'one' }], []]);
});

test("snow goes by the screen's mode as well, bugs, naps and the pointer by the companion's alone, and snow that somebody asked for is there", async t => {
  const { runtime, all, change, whyNot } = await menu(t), lively = { mode: 'lively', screen: 'relaxed' }, me = all.capybara, game = { id: 'onsen', snow: true };
  change({ relaxed: { on: off('snow', 'naps', 'pointer', 'bugs') } });
  assert.deepEqual(['does:weather', 'does:nap', 'does:pointer', 'does:pests'].map(name => whyNot('ares', name, lively)), [[{ why: 'screenMode', mode: 'relaxed', event: 'snow' }], [], [], []]);
  assert.deepEqual([whyNot('capybara', 'idle:onsen', lively), mayDo(me, game, lively), mayDo(me, 'snowball', lively)], [[], false, false], 'its own thing comes by itself');
  // Somebody asks for snow in the mode without it: who goes by that one plays, and who has its own goes by its switch.
  const now = { ...lively, snowing: true }, relaxed = { mode: 'relaxed', screen: 'relaxed', snowing: true };
  assert.deepEqual([whyNot('ares', 'does:weather', now), mayDo(me, game, now), whyNot('ares', 'does:weather', relaxed), mayDo(me, 'snowball', relaxed)], [[], true, [], true]);
  assert.deepEqual(whyNot('ares', 'does:weather', { mode: 'ambient', screen: 'relaxed', snowing: true }), [{ why: 'event', event: 'snow', mode: 'ambient' }]);
  change({ relaxed: { on: off('snow') }, of: { ares: { relaxed: off('does:weather') } } });
  assert.deepEqual(whyNot('ares', 'does:weather', relaxed), [{ why: 'one' }]);
  // By the switches from before it only snows where that is chosen, and then everybody on the screen may play in it.
  runtime.setModes(null);
  const ambient = { mode: 'ambient', screen: 'ambient' };
  assert.deepEqual([whyNot('ares', 'does:weather', ambient), mayDo(me, game, ambient)], [[{ why: 'event', event: 'snow', mode: 'ambient' }], false]);
  runtime.setOptions({ weather: { calm: 'snow', started: Date.now() } });
  assert.deepEqual([whyNot('ares', 'does:weather', ambient), mayDo(me, game, ambient), mayDo(me, 'snowFight', ambient)], [[], true, true]);
  assert.deepEqual([whyNot('ares', 'does:weather', { mode: 'lively', screen: 'ambient' }), whyNot('ares', 'does:weather', { mode: 'ambient', screen: 'lively' })], [[], []]);
  runtime.setOptions({ weather: { calm: 'off' } });
  assert.deepEqual(whyNot('ares', 'does:weather', { mode: 'lively', screen: 'ambient' }), [{ why: 'screenMode', mode: 'ambient', event: 'snow' }]);
});

test('with a friend it takes the size it has then, too, unless it is ticked by hand', async t => {
  const { all, change } = await menu(t), me = all.clock, name = 'idle:alarm', where = { mode: 'lively', withFriend: true };
  change({ lively: { on: off('big') } });
  assert.deepEqual([against(me, name, { mode: 'lively' }), against(me, name, where)], [[], [{ why: 'size', size: 'big', mode: 'lively' }]]);
  change({ lively: { on: off('big') }, of: { clock: { lively: on(name) } } });
  assert.deepEqual(against(me, name, where), []);
});

test('a last resort needs Fights, its size and no "Less flashing"', async t => {
  const { all, change, whyNot } = await menu(t), name = `epic:${designs.zeus.fight.ultra}`, ask = (where = { mode: 'lively', screen: 'lively' }) => whyNot('zeus', name, where);
  t.after(() => setLessFlashing(false));
  assert.deepEqual(ask(), []);
  change({ lively: { on: off('fights', 'epic') } });
  setLessFlashing(true);
  assert.deepEqual(ask(), [{ why: 'event', event: 'fights', mode: 'lively' }, { why: 'size', size: 'epic', mode: 'lively' }, { why: 'lessFlashing' }]);
  setLessFlashing(false);
  // Ticked by hand it still needs its size.
  change({ lively: { on: off('epic') }, of: { zeus: { lively: on(name) } } });
  assert.deepEqual([ask(), mayDo(all.zeus, name, { mode: 'lively' })], [[{ why: 'size', size: 'epic', mode: 'lively' }], false]);
  change({ lively: { on: off('epic') }, of: { zeus: { lively: off(name) } } });
  assert.deepEqual(ask(), [{ why: 'one' }, { why: 'size', size: 'epic', mode: 'lively' }]);
  change({ of: { zeus: { lively: on(name) } } });
  assert.deepEqual([ask(), ask({ mode: 'lively', screen: 'ambient' })], [[], [{ why: 'screenMode', mode: 'ambient', event: 'fights' }]]);
});

test('a game of basketball needs the size on the screen as well, or its tick there', async t => {
  const { change, whyNot } = await menu(t), ask = screen => whyNot('clawd', 'does:basketball', { mode: 'lively', screen });
  assert.deepEqual([ask('lively'), ask('relaxed'), ask('ambient')], [[], [], [{ why: 'screenMode', mode: 'ambient', size: 'playful' }]]);
  change({ all: { ambient: on('does:basketball'), relaxed: off('does:basketball') } });
  assert.deepEqual([ask('ambient'), ask('relaxed')], [[], [{ why: 'screenMode', mode: 'relaxed', name: 'does:basketball' }]], 'its size is on there, the tick is what is off');
});

const dice = seed => {
  const random = randomFrom(seedOf(seed)), chance = p => random() < p;
  return { chance, any: list => list[Math.floor(random() * list.length)], toss: (list, p) => Object.fromEntries(list.filter(() => chance(p)).map(one => [one, chance(0.5)])) };
};

// The rules once more, written down for one thing at a time: what has to be so for it to come.
function comes({ id, design, all, its, mode, screen, saved, less }) {
  const { name, events, bySize, size } = its, is = (where, what) => saved[where]?.on?.[what] ?? row(where).on[what];
  const ticked = thing => saved.of[id]?.[mode]?.[thing.name] ?? saved.all[mode]?.[thing.name] ?? (thing.starts ? !thing.bySize || is(mode, thing.size) : false);
  const things = all.map(one => ({ ...one, starts: startsOn(design, one.name) })), thing = things.find(one => one.name === name), row_ = what => { const one = things.find(one => one.name === `does:${what}`); return !!one && ticked(one); };
  const comesWith = event => is(mode, event) && (!['parties', 'fights', 'evil', 'snow'].includes(event) || is(screen, event));
  const rows = { parties: ['party.join', 'party.host'], fights: ['fight.duel'], bugs: ['pests'], evil: ['fight.evil'], naps: ['nap'], pointer: ['pointer'], snow: ['weather'] };
  const isItsRow = event => rows[event].includes(name.slice(5)) && name.startsWith('does:'), brings = event => comesWith(event) && (isItsRow(event) || rows[event].some(row_));
  const as = one => one.name.startsWith('play:') && design.plays.find(play => one.name === `play:${play.id}`).as, isBlow = one => one.name.startsWith('attack:') || as(one) === 'fight';
  // (Companions with a single attack have no tick for it, and it always stays.)
  if (isBlow(its) && attackMoves(design).length) {
    const later = new Set(attackMoves(design).filter(({ move }) => move.later).map(({ id }) => id.replace('.', ':'))), takenOver = design.plays?.some(play => play.as === 'attack');
    return events.some(event => {
      if (event === 'bugs' && takenOver) return false;
      const able = things.filter(one => isBlow(one) && one.events.includes(event)), left = able.filter(ticked);
      return brings(event) && (left.length ? left.some(one => one.name === name) : (able.find(one => !later.has(one.name)) ?? able[0]).name === name);
    });
  }
  if (name.startsWith('epic:')) return brings('fights') && ticked(thing) && is(mode, 'epic') && !less;
  if (name === 'does:basketball') return ticked(thing) && (mode === screen || (saved.all[screen]?.[name] ?? is(screen, 'playful')));
  return (bySize || events.some(brings)) && ticked(thing);
}
const startsOn = (design, name) => {
  const id = name.slice(name.indexOf(':') + 1);
  if (name.startsWith('play:')) return design.does?.[`${design.id}.${id}`] ?? true;
  if (['does:pointer', 'does:party.host', 'does:fight.evil'].includes(name)) return design.does?.[id] ?? true;
  if (['does:jetpack', 'does:hook', 'does:wormhole', 'does:skywindows', 'does:parachute'].includes(name) && namesFor(design).some(one => one.name.startsWith('travel:'))) return design.does?.[id] ?? false;
  return design.does?.[name.startsWith('attack:') ? `attack.${id}` : id] ?? true;
};
test('everybody, each thing, each mode on each screen, switches thrown at random: it says nothing exactly where the verdict is yes', async t => {
  const who = { ...everybody, ...drawn }, { all, change, whyNot, keepsOne } = await menu(t, { who }), { chance, toss } = dice('switches');
  t.after(() => setLessFlashing(false));
  const names = Object.fromEntries(Object.keys(who).map(id => [id, namesFor(all[id].design)])), shared = [...new Set(Object.values(names).flat().map(({ name }) => name))];
  let asked = 0, yes = 0, kept = 0;
  for (let round = 0; round < 6; round++) {
    const most = [0, 0.15, 0.3, 0.5, 0.8, 1][round], less = chance(0.5), saved = {
      ...Object.fromEntries(order.map(mode => [mode, { on: toss([...MODE_EVENTS, ...MODE_SIZES], most) }])), all: inAll({}),
      of: Object.fromEntries(Object.entries(names).map(([id, its]) => [id, Object.fromEntries(order.map(mode => [mode, toss(its.map(({ name }) => name), most)]))])) };
    for (const mode of order) saved.all[mode] = toss(shared, most / 3);
    setLessFlashing(less);
    change(saved);
    for (const [id, its] of Object.entries(names)) for (const mode of order) for (const screen of order) for (const one of its) {
      const where = { mode, screen }, answer = whyNot(id, one.name, where), may = mayDo(all[id], one.name, where), what = `${id} ${one.name} ${mode} on ${screen}, round ${round}`;
      assert.equal(answer && answer.length === 0, may, what);
      assert.equal(may ?? false, comes({ id, design: all[id].design, all: its, its: one, mode, screen, saved, less }), `${what}: ${JSON.stringify(answer)}`);
      asked++; if (may) yes++;
      if (mode === screen && one.name.startsWith('attack:') && keepsOne(id, mode, one.name)?.length) kept++;
    }
  }
  assert.ok(asked > 100000 && yes > asked / 10 && yes < asked * 0.9 && kept > 10, `${asked} asked, ${yes} yes, ${kept} kept`);
});

test('everybody, each thing, switches thrown at random: each reason names a switch that is off, and with that one on it is gone', async t => {
  const who = { ...everybody, ...drawn }, { all, change, whyNot, tickOf } = await menu(t, { who }), { chance, any, toss } = dice('reasons'), seen = {};
  t.after(() => setLessFlashing(false));
  for (let round = 0; round < 10; round++) for (const id of Object.keys(who)) { const names = namesFor(all[id].design).map(({ name }) => name); for (const name of names) {
    const [mode, screen, most] = [any(order), any(order), any([0, 0.2, 0.5, 0.9])], where = { mode, screen };
    const saved = { ...Object.fromEntries(order.map(mode => [mode, { on: toss([...MODE_EVENTS, ...MODE_SIZES], most) }])), of: { [id]: Object.fromEntries(order.map(mode => [mode, toss(names, most)])) }, all: Object.fromEntries(order.map(mode => [mode, toss(names, most / 3)])) };
    let less = chance(0.3);
    const put = () => { setLessFlashing(less); change(saved); return whyNot(id, name, where); }, isOn = (mode, what) => saved[mode].on[what] ?? row(mode).on[what], ticks = saved.of[id][mode];
    // [whether what it names is off now, switching it on]
    const named = { event: ({ event, mode }) => [!isOn(mode, event), () => { saved[mode].on[event] = true; }], size: ({ size, mode }) => [!isOn(mode, size), () => { saved[mode].on[size] = true; }],
      screenMode: one => (one.name ? [saved.all[one.mode][one.name] === false, () => { saved.all[one.mode][one.name] = true; }] : named[one.event ? 'event' : 'size'](one)),
      row: one => [tickOf(id, one.name, mode)?.on === false, () => { ticks[one.name] = true; }], one: () => [tickOf(id, name, mode)?.on === false, () => { ticks[name] = true; }], lessFlashing: () => [less, () => { less = false; }] };
    let left = put(), turned = 0;
    while (left?.length) {
      const one = any(left), what = `${id} ${name} ${mode} on ${screen}: ${JSON.stringify(one)} of ${JSON.stringify(left)}`, [isOff, switchOn] = named[one.why](one), kind = [one.why, ...(one.why === 'screenMode' ? Object.keys(one).slice(2) : [])].join(' ');
      assert.ok(isOff, `${what} is on`);
      switchOn();
      // (The companion's own mode first: what the screen's has off as well, and its own row, can be there only then.)
      const now = (left = put()).map(one => JSON.stringify(one));
      assert.ok(!now.includes(JSON.stringify(one)) && ++turned < 8, `${what}, switched on: ${now}`);
      seen[kind] = (seen[kind] ?? 0) + 1;
    }
    if (left) assert.equal(mayDo(all[id], name, where), true);
  } }
  assert.deepEqual(Object.keys(seen).sort(), ['event', 'lessFlashing', 'one', 'row', 'screenMode event', 'screenMode name', 'screenMode size', 'size'], JSON.stringify(seen));
});

// ---------- nothing goes by it yet ----------
test('what a person changed is kept and not in force: they live just the same', async () => {
  const lived = [];
  for (const saved of [null, { taken: true, ...inAll({ on: off(...MODE_EVENTS, ...MODE_SIZES) }), all: inAll(off('does:think', 'does:basketball')), of: { bit: inAll(off('idle:poppixel')) } }]) {
    const w = await live(['bit', 'clawd', 'chrome', 'terminal'], { alive: true, seed: 'the same', options: { mode: 'wild' } });
    const real = Math.random, seen = []; let draws = 0;
    Math.random = () => { draws++; return real(); };
    try {
      if (saved) w.runtime.setModes(saved);
      for (let i = 0; i < 300; i++) { await w.play(300, 50); seen.push(w.runtime.inspect.cast.map(me => [me.x, me.y, me.jump, me.pose.variant, me.gen]).flat().join(' ') + ` ${w.runtime.inspect.props.size} ${draws}`); }
    } finally { Math.random = real; await w.close(); }
    assert.deepEqual(w.errors, []);
    lived.push(seen);
  }
  assert.ok(lived[0].at(-1).split(' ').at(-1) > 1000);
  assert.deepEqual(lived[1], lived[0]);
});
