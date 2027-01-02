// What a person has chosen of what somebody made for a companion (maker/choices.js): skins, animations and switches in one line.
//   node --test tools/choices.test.mjs
import { pretendRuntime } from './lib/pretend-runtime.mjs';   // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { design } from './live-runtime.mjs';
import { choicesOf, switchOf } from '../maker/choices.js';

const A = 'my-00000000000a', B = 'my-00000000000b', C = 'my-00000000000c', settle = async (turns = 6) => { while (turns--) await new Promise(resolve => setImmediate(resolve)); };

// A runtime whose settings are saved when the test says so: saves is [{ settings, done(isSaved) }], in the order they were asked for.
// change(next): somebody else chooses. No answer is given before `answer` or, with quick, at once.
function chosenIn({ quick = true, before = {} } = {}) {
  const runtime = pretendRuntime(), listeners = new Set(), saves = [], { setCompanion } = runtime;
  runtime.inspect.all.bit = { design: design('bit') };
  setCompanion('bit', before);
  const change = next => { setCompanion('bit', next); for (const fn of [...listeners]) fn({ type: 'companion', id: 'bit' }); };
  let last = Promise.resolve(true);
  Object.assign(runtime, {
    on: (type, fn) => { if (type === 'change') listeners.add(fn); return () => listeners.delete(fn); },
    setCompanion(id, next) {
      let done;
      last = quick ? Promise.resolve(true) : new Promise(resolve => { done = resolve; });
      change(next);
      saves.push({ next, settings: structuredClone(runtime.getCompanion('bit')), done });
    },
    isSaved: () => last,
  });
  return { runtime, saves, change, now: () => { const { skin, plays, does, parachute } = runtime.getCompanion('bit'); return { skin, plays, does, chute: parachute.color }; }, choices: choicesOf(runtime) };
}

test('there is one for a runtime, for whoever asks', () => {
  const { runtime, choices } = chosenIn();
  assert.equal(choicesOf(runtime), choices);
  assert.notEqual(choicesOf(pretendRuntime()), choices);
});

test('a choice for one moment leaves the others, the skin and every switch as they are', async () => {
  const { choices, now, saves } = chosenIn({ before: { skin: 'gold', plays: { sleep: A }, does: { jetpack: false } } });
  assert.deepEqual(await choices.choose('bit', choices.press('bit'), [['walk', B]]), { walk: 'saved' });
  assert.deepEqual(now(), { skin: 'gold', plays: { sleep: A, walk: B }, does: { jetpack: false }, chute: 'match' });
  assert.deepEqual(saves.map(({ next }) => next), [{ plays: { sleep: A, walk: B } }]);
  assert.deepEqual(await choices.choose('bit', choices.press('bit'), [['sleep', null]]), { sleep: 'saved' });
  assert.deepEqual(now().plays, { walk: B });
});

// Everything somebody can have chosen for one, also a hat that isn't here.
const ALL = { skin: 'gold', paint: { arms: 'red' }, outfit: { body: 'cape', head: 'halo' }, size: 1, activity: 'calm', parachute: { color: 'red', pattern: 'dots' }, plays: { sleep: A }, does: { jetpack: false } };
const DANCE = C, EACH = [
  ['skin', A, { skin: A }],
  ['chute', A, { parachute: { color: A } }],
  ['walk', B, { plays: { sleep: A, walk: B } }],
  [switchOf('bit', DANCE), false, { does: { jetpack: false, [`bit.${DANCE}`]: false } }],
  ['does:pointer', true, { does: { jetpack: false, pointer: true } }],
];
for (const [slot, value, wrote] of EACH) test(`${slot}: exactly that is written, and exactly that goes back when it is refused`, async () => {
  for (const isTaken of [true, false]) {
    const { choices, runtime, saves } = chosenIn({ quick: false, before: ALL }), was = choices.valueOf('bit', slot);
    const chosen = choices.choose('bit', slot === 'chute' ? null : choices.press('bit'), [[slot, value]]);
    await settle();
    assert.deepEqual(saves.map(({ next }) => next), [wrote]);
    assert.equal(choices.valueOf('bit', slot), value);
    saves[0].done(isTaken);
    assert.deepEqual(await chosen, { [slot]: isTaken ? 'saved' : 'refused' });
    if (!isTaken) { assert.equal(saves.length, 2); saves[1].done(true); }
    const now = runtime.getCompanion('bit'), whole = { ...ALL, ...(isTaken && wrote) };
    // (The chute's color alone is written: the real runtime keeps the pattern beside it.)
    assert.deepEqual({ ...now, parachute: { ...ALL.parachute, ...now.parachute } }, { ...whole, parachute: { ...ALL.parachute, ...whole.parachute } });
    assert.equal(choices.valueOf('bit', slot), isTaken ? value : was);
  }
});

test('a refused walk takes back only the walk, not the skin that was saved while it waited', async () => {
  const { choices, now, saves } = chosenIn({ quick: false });
  const skin = choices.choose('bit', choices.press('bit'), [['skin', A]]), walk = choices.choose('bit', choices.press('bit'), [['walk', B]]);
  await settle();
  assert.equal(saves.length, 1, 'one after the other: the answer about the first text says nothing of the second');
  saves[0].done(true);
  await settle();
  saves[1].done(false);
  assert.deepEqual([await skin, await walk], [{ skin: 'saved' }, { walk: 'refused' }]);
  assert.deepEqual([now().skin, now().plays], [A, {}]);
});

test('what others chose since a choice was pressed stays, for its own slot only', async () => {
  const { choices, now, saves, change } = chosenIn({ before: { plays: { walk: A } } });
  const number = choices.press('bit');
  change({ plays: { walk: C } });
  assert.deepEqual(await choices.choose('bit', number, [['sleep', A], ['walk', null]]), { sleep: 'saved', walk: 'later' });
  assert.deepEqual([now().plays, saves.length], [{ walk: C, sleep: A }, 1]);
  assert.deepEqual(await choices.choose('bit', number, [['walk', B]]), { walk: 'later' });
  assert.equal(saves.length, 1, 'nothing to save');
});

test('chosen by somebody else while it is saved: that stays, whether this could be saved or not, and the other slot goes its own way', async () => {
  for (const isSaved of [true, false]) {
    const { choices, now, saves, change } = chosenIn({ quick: false, before: { plays: { walk: A, sleep: B } } });
    const chosen = choices.choose('bit', choices.press('bit'), [['sleep', A], ['walk', null]]);
    await settle();
    change({ plays: { walk: C, sleep: A } });
    saves[0].done(isSaved);
    assert.deepEqual(await chosen, { sleep: isSaved ? 'saved' : 'refused', walk: 'later' });
    assert.deepEqual(now().plays, { walk: C, sleep: isSaved ? A : B });
  }
});

test('it says for whom a choice is being saved, and only then', async () => {
  for (const isSaved of [true, false]) {
    const { choices, saves } = chosenIn({ quick: false });
    assert.deepEqual(choices.saving(), []);
    const chosen = choices.choose('bit', choices.press('bit'), [['walk', A]]);
    await settle();
    assert.deepEqual(choices.saving(), ['bit']);
    saves[0].done(isSaved);
    await chosen;
    assert.deepEqual(choices.saving(), []);
  }
});

test('what else is in the settings is read when it is its turn, not when it was pressed', async () => {
  const { choices, now, change } = chosenIn(), number = choices.press('bit');
  change({ plays: { fly: C }, does: { jetpack: false } });
  await choices.choose('bit', number, [['walk', A], [switchOf('bit', B), false]]);
  assert.deepEqual([now().plays, now().does], [{ fly: C, walk: A }, { jetpack: false, [`bit.${B}`]: false }]);
});

test('a slot that is only left: one that was pressed for it before, and comes only now, still counts; one that is chosen after it stays', async () => {
  const { choices, now } = chosenIn({ before: { plays: { walk: A } } }), older = choices.press('bit');
  assert.deepEqual(await choices.choose('bit', choices.press('bit'), [['sleep', A], ['walk', null, true]]), { sleep: 'saved', walk: 'saved' });
  assert.deepEqual(now().plays, { sleep: A });
  assert.deepEqual(await choices.choose('bit', older, [['walk', B], ['sleep', B]]), { walk: 'saved', sleep: 'later' });
  assert.deepEqual(now().plays, { sleep: A, walk: B });
  // (Pressed before what is chosen now it leaves that as it is, like any choice.)
  const early = choices.press('bit');
  await choices.choose('bit', choices.press('bit'), [['walk', C]]);
  assert.deepEqual(await choices.choose('bit', early, [['walk', null, true]]), { walk: 'later' });
  assert.deepEqual(now().plays, { sleep: A, walk: C });
});

test('a switch: off is written last, since only the last ones are kept; on is nothing at all', async () => {
  const { choices, now, saves } = chosenIn({ before: { does: { [`bit.${A}`]: false, [`bit.${B}`]: false } } });
  assert.deepEqual(await choices.choose('bit', choices.press('bit'), [[switchOf('bit', C), false]]), { [switchOf('bit', C)]: 'saved' });
  assert.deepEqual(Object.keys(now().does), [A, B, C].map(id => `bit.${id}`));
  await choices.choose('bit', choices.press('bit'), [[switchOf('bit', B), true]]);
  assert.deepEqual(now().does, { [`bit.${A}`]: false, [`bit.${C}`]: false });
  assert.equal(saves.length, 2);
  assert.deepEqual(await choices.choose('bit', choices.press('bit'), [[switchOf('bit', B), true]]), { [switchOf('bit', B)]: 'saved' }, 'it is on already');
  assert.equal(saves.length, 2, 'and nothing is saved for that');
});

test('one that was so already counts all the same: an older choice comes too late', async () => {
  const { choices, now } = chosenIn({ before: { plays: { walk: A } } }), older = choices.press('bit'), newer = choices.press('bit');
  await choices.choose('bit', newer, [['walk', A]]);
  assert.deepEqual(await choices.choose('bit', older, [['walk', B]]), { walk: 'later' });
  assert.deepEqual(now().plays, { walk: A });
});

test('a switch somebody else has used since it was pressed stays, also the first time anybody hears of it', async () => {
  const { choices, now, change } = chosenIn(), number = choices.press('bit');
  change({ does: { [`bit.${A}`]: false } });
  assert.deepEqual(await choices.choose('bit', number, [[switchOf('bit', A), true]]), { [switchOf('bit', A)]: 'later' });
  assert.deepEqual(now().does, { [`bit.${A}`]: false });
});

test('a refused choice counts for nothing: one that was pressed before it and comes only now is taken', async () => {
  const { choices, now, saves } = chosenIn({ quick: false }), older = choices.press('bit'), refused = choices.choose('bit', choices.press('bit'), [['walk', A]]);
  await settle();
  saves[0].done(false);
  await refused;
  const taken = choices.choose('bit', older, [['walk', B]]);
  await settle();
  saves.at(-1).done(true);
  assert.deepEqual([await taken, now().plays], [{ walk: 'saved' }, { walk: B }]);
});

test('one whose design is not loaded is chosen for all the same: it is loaded first, and what was pressed last counts', async () => {
  const { runtime, choices } = chosenIn(), asked = [], { ready } = runtime;
  runtime.later.set('ghost', design('ghost'));
  runtime.ready = (ids, options) => { asked.push([ids, options]); return ready(ids, options); };
  const saved = runtime.setCompanion;
  runtime.setCompanion = (id, next) => (id === 'bit' ? saved(id, next) : Object.assign(plays, next.plays));
  const plays = {}, { getCompanion } = runtime;
  runtime.getCompanion = id => (id === 'ghost' ? { ...getCompanion(id), plays: { ...plays } } : getCompanion(id));
  const older = choices.press('ghost'), newer = choices.press('ghost');
  await choices.choose('ghost', newer, [['fly', A]]);
  assert.deepEqual(await choices.choose('ghost', older, [['fly', B]]), { fly: 'later' });
  assert.deepEqual([plays, asked], [{ fly: A }, [[['ghost'], { moves: false }]]]);
  assert.equal(await choices.choose('nobody', 1, [['fly', B]]), null, 'and nothing for one nobody knows');
});
