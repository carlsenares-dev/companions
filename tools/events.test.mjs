// What is switched for everyone at once: parties, fights, bugs and turning evil (EVENTS in engine/catalog.js, the runtime's
// option `events`): what it comes to for one companion, how it is saved, and that nothing of it starts while it's off.
//   node --test tools/events.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { designs } from './lib/live.mjs';
import { ACTIONS, can, canByDefault, cleanEvents, eventOf, EVENTS, possible } from '../engine/catalog.js';
import { turn } from '../ui/turn.js';
import { forAll } from '../engine/activity.js';
import { duelOn } from '../engine/duel.js';
import { props } from '../engine/stage.js';

const OF = [['parties', 'party.host'], ['parties', 'party.join'], ['fights', 'fight.duel'], ['bugs', 'pests'], ['evil', 'fight.evil'], ['pointer', 'pointer']];
async function page(run, { ids = ['bit', 'frog'], saved = {}, options, ...more } = {}) {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), saved, ...more, options: { companions: ids, alive: false, gatherings: 'never', ...options } });
  try { await live.step(3); return await run(live); } finally { await live.stop(); }
}
// With these events switched, and nobody's afterwards.
function switched(events, run) { forAll.events = events; try { return run(); } finally { forAll.events = {}; } }

test('each event is made of these habits, and of no others', () => {
  assert.deepEqual(Object.entries(EVENTS).flatMap(([event, ids]) => ids.map(id => [event, id])), OF);
  const events = new Map(OF.map(([event, id]) => [id, event]));
  for (const { id } of ACTIONS) assert.equal(eventOf(id), events.get(id) ?? null, id);
  for (const id of ['basketball.throw', 'attack.hoplite.thrust', 'constructor', '']) assert.equal(eventOf(id), null, id);
});

// For everyone (undefined: nobody switched it), its own switch (undefined: nobody touched it), what it does by itself: does it?
const [none, on, off] = [undefined, true, false];
const TABLE = [
  [off, off, off, false], [off, off, on, false], [off, none, off, false], [off, none, on, false], [off, on, off, false], [off, on, on, false],
  [none, off, off, false], [none, off, on, false], [none, none, off, false], [none, none, on, true], [none, on, off, true], [none, on, on, true],
  [on, off, off, false], [on, off, on, false], [on, none, off, true], [on, none, on, true], [on, on, off, true], [on, on, on, true],
];
test('off for everyone wins over everything, on counts for whom nobody switched', () => {
  const seen = new Set();
  for (const design of Object.values(designs)) for (const [event, id] of OF) for (const [everyone, own, itself, does] of TABLE) {
    if (canByDefault(design, id) !== itself) continue;
    seen.add(`${id} ${itself}`);
    const me = { design, does: own === undefined ? {} : { [id]: own } };
    switched(everyone === undefined ? {} : { [event]: everyone }, () => assert.equal(can(me, id), possible(design, id) && does, `${design.id}, ${id}: for everyone ${everyone}, its own ${own}`));
  }
  assert.ok(seen.has('party.host true') && seen.has('party.host false') && seen.has('party.join true'), [...seen].join(', '));
  // One that never does it: not for everyone either.
  const never = { ...designs.bit, moves: { ...designs.bit.moves, no: ['fight.duel'] } };
  switched({ fights: true }, () => assert.deepEqual([can({ design: never, does: { 'fight.duel': true } }, 'fight.duel'), can({ design: designs.bit, does: {} }, 'fight.duel')], [false, true]));
});

test('an event changes its own habits and nothing else', () => {
  const ids = ACTIONS.map(({ id }) => id), all = me => ids.filter(id => can(me, id));
  for (const design of Object.values(designs)) {
    const me = { design, does: {} }, before = all(me), possibleOnes = ids.filter(id => possible(design, id));
    for (const event of Object.keys(EVENTS)) {
      switched({ [event]: false }, () => assert.deepEqual(all(me), before.filter(id => eventOf(id) !== event), `${design.id} without ${event}`));
      switched({ [event]: true }, () => assert.deepEqual(all(me), possibleOnes.filter(id => before.includes(id) || eventOf(id) === event), `${design.id} with ${event}`));
    }
  }
});

test('only events there are, each on or off', () => {
  assert.deepEqual(cleanEvents({ parties: false, fights: 'false', bugs: 0, evil: true, weather: false, constructor: true }), { parties: false, evil: true });
  for (const nothing of [null, undefined, 'parties', 3, [], { parties: null }]) assert.deepEqual(cleanEvents(nothing), {});
});

test('switched for everyone it counts at once, is saved, and the next page has it', () => page(async ({ runtime, saved, all, changes }) => {
  const [bit, frog] = [all.bit, all.frog];
  assert.deepEqual([runtime.getOptions().events, saved.has('events')], [{}, false], 'nobody switched any');
  runtime.setOptions({ size: 4, activity: 'calm' });
  assert.equal(saved.has('events'), false, 'other options leave it alone');
  const wanted = { parties: true, fights: false, storms: true, evil: 'off' };
  changes.length = 0;
  runtime.setOptions({ events: wanted });
  assert.deepEqual(changes.map(({ type }) => type), ['options']);
  assert.deepEqual([can(bit, 'party.host'), can(frog, 'party.host'), can(bit, 'fight.duel'), can(bit, 'pests')], [true, true, false, true]);
  assert.deepEqual([runtime.getOptions().events, JSON.parse(saved.get('events'))], [{ parties: true, fights: false }, { parties: true, fights: false }]);
  // Nobody changes it through what they gave or got.
  wanted.parties = false;
  runtime.getOptions().events.fights = true;
  assert.deepEqual([can(bit, 'party.host'), can(bit, 'fight.duel')], [true, false]);
  for (const nothing of [null, undefined, false, 'parties']) runtime.setOptions({ events: nothing });
  assert.deepEqual(runtime.getOptions().events, { parties: true, fights: false }, 'and nothing at all is no change');
  // The next one takes its place, whole.
  runtime.setOptions({ events: { bugs: false } });
  assert.deepEqual([can(bit, 'party.host'), can(bit, 'fight.duel'), can(bit, 'pests'), JSON.parse(saved.get('events'))], [false, true, false, { bugs: false }]);
  runtime.setOptions({ events: {} });
  assert.deepEqual([can(bit, 'pests'), JSON.parse(saved.get('events'))], [true, {}]);
}));

test('a page starts with what was saved, one of its own choice wins, and a damaged one is nobody\'s', async () => {
  const start = (saved, events) => page(({ runtime, saved: after, all }) => [runtime.getOptions().events, can(all.bit, 'pests'), after.get('events')], { saved: saved === null ? {} : { events: saved }, options: events && { events } });
  const kept = '{"bugs":false,"evil":true,"storms":false}';
  assert.deepEqual(await start(kept), [{ bugs: false, evil: true }, false, kept]);
  assert.deepEqual(await start(kept, { bugs: true }), [{ bugs: true }, true, kept], 'nothing is saved by starting');
  for (const damaged of ['{"bugs":fal', 'null', '"bugs"', '[false]', '3', '{"bugs":"false"}']) assert.deepEqual(await start(damaged), [{}, true, damaged]);
  assert.deepEqual(await start(null), [{}, true, undefined], 'and nothing is left over from the page before');
});

test('its own "off" is kept where it is off anyway: on for everyone, that one stays out', () => page(async ({ runtime, saved, all }) => {
  assert.equal(canByDefault(all.bit.design, 'party.host'), false);
  runtime.setCompanion('bit', { does: { 'party.host': false } });
  assert.deepEqual([runtime.getCompanion('bit').does, JSON.parse(saved.get('companion.bit')).does], [{ 'party.host': false }, { 'party.host': false }]);
  runtime.setOptions({ events: { parties: true } });
  assert.deepEqual([can(all.bit, 'party.host'), can(all.frog, 'party.host')], [false, true]);
  runtime.setCompanion('bit', { skin: 'gold' });
  assert.deepEqual([can(all.bit, 'party.host'), runtime.getCompanion('bit').does], [false, { 'party.host': false }], 'also when something else is changed');
  // What says no more than the companion does by itself isn't kept, there or anywhere else.
  runtime.setCompanion('bit', { does: { 'party.join': true, think: true, jetpack: canByDefault(all.bit.design, 'jetpack') } });
  assert.deepEqual(runtime.getCompanion('bit').does, {});
}));

test('a press on a switch: what one does without a choice of its own needs none', () => {
  const after = (events, was, id, value) => switched(events, () => { const does = { ...was }; turn(designs.clawd, does, id, value); return does; });
  assert.deepEqual(after({}, {}, 'party.host', true), { 'party.host': true });
  assert.deepEqual(after({}, { 'party.host': true }, 'party.host', false), {});
  assert.deepEqual(after({}, {}, 'think', false), { think: false });
  assert.deepEqual(after({}, { think: false, chair: false }, 'think', true), { chair: false });
  assert.deepEqual(after({ parties: true }, {}, 'party.host', false), { 'party.host': false });
  assert.deepEqual(after({ parties: true }, { 'party.host': false }, 'party.host', true), {}, 'it follows everyone again');
  assert.deepEqual(after({ parties: false }, { 'party.host': true }, 'party.host', false), {});
  assert.deepEqual(after({ fights: true }, {}, 'fight.duel', true), {});
  assert.deepEqual(Object.keys(after({}, { think: false, chair: false }, 'think', false)), ['chair', 'think'], 'the newest is the last');
});

// Their life on one floor, a frame a second, while somebody is at the computer (else they'd all be asleep after a while), until
// `most` seconds have gone by or all that is `wanted` has happened.
const HOURS = 3600;
const happens = (events, most, { ids = ['clawd', 'bit', 'frog', 'duck'], wanted } = {}) => page(async ({ cast, step, input }) => {
  const seen = new Set();
  for (let i = 0; i < most && !wanted?.every(what => seen.has(what)); i++) {
    if (i % 10 === 0) input({ type: 'activity' });
    await step(1, 1000);
    if (cast.some(me => me.dancing || me.hosting)) seen.add('parties');
    if (duelOn()) seen.add('fights');
    if (cast.some(me => me.evil)) seen.add('evil');
    if ([...props].some(({ type }) => type === 'bug' || type === 'glitch')) seen.add('bugs');
  }
  return [...seen].sort();
}, { ids, options: { alive: true, activity: 'lively', gatherings: 'often', events } });
test('none of the four starts by itself while it is off for everyone, and each does while it is on', async () => {
  const all = Object.keys(EVENTS).filter(event => event !== 'pointer').sort();   // the pointer needs a person to invite play
  assert.deepEqual(await happens(Object.fromEntries(all.map(event => [event, true])), 8 * HOURS, { wanted: all }), all);
  assert.deepEqual(await happens(Object.fromEntries(all.map(event => [event, false])), 3 * HOURS), []);
});
test('with nobody who throws parties by itself, there is one only while they are on for everyone', async () => {
  const others = { fights: false, evil: false, bugs: false }, two = { ids: ['bit', 'frog'], wanted: ['parties'] };
  assert.deepEqual([await happens(others, HOURS, two), await happens({ ...others, parties: true }, HOURS, two)], [[], ['parties']]);
});
