// Changes to saved modes, as seen by a page that has to keep settings it does not understand.
//   node --test --test-timeout=50000 tools/saved-modes-outside.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES_IN_FORCE, modesIn, withTick } from '../engine/saved-modes.js';

const FIGHTS = 'does:fight.duel';

test('putting a tick back to as given removes just that override', () => {
  const future = { 'own-morgen': { 'does:雪': { when: ['later', 3] } }, wild: { 'does:later': false } };
  const before = JSON.stringify(future, null, 2);
  assert.equal(withTick(before, 'wild', FIGHTS, null), before, 'already as given keeps the original text');
  const off = withTick(before, 'wild', FIGHTS, false);
  assert.deepEqual(JSON.parse(off), { ...future, wild: { ...future.wild, [FIGHTS]: false } });
  assert.deepEqual(JSON.parse(withTick(off, 'wild', FIGHTS, null)), future);

  const oneTick = withTick(null, 'own-morgen', 'does:雪', false);
  assert.deepEqual(JSON.parse(oneTick), { 'own-morgen': { 'does:雪': false } });
  assert.equal(withTick(oneTick, 'own-morgen', 'does:雪', null), null);
  assert.equal(withTick(null, 'own-morgen', 'does:雪', null), null);
});

test('an unreadable value or target mode refuses even a reset', () => {
  for (const before of ['{"wild":{"does:fight.duel":false}', '[]', 'null', '{"wild":{"old":1},"own-future":[true]}', '{"own-future":null}']) {
    for (const tick of [true, false, null]) {
      assert.throws(() => withTick(before, 'own-future', FIGHTS, tick), `${before}, tick ${tick}`);
    }
  }
  const ahead = { 'own-future': ['a format this version cannot edit'], wild: { [FIGHTS]: true } };
  assert.deepEqual(JSON.parse(withTick(JSON.stringify(ahead), 'wild', FIGHTS, null)), { 'own-future': ahead['own-future'] });
});

// (Numbers in it are whole and below 2^53, in later versions too: what JSON.parse and JSON.stringify leave as it was.)
test('editing a known tick leaves unknown fields as they were', () => {
  const ahead = { epoch: 9007199254740991, scale: -12.5, text: '雪', list: [1, { deep: null }] };
  const before = JSON.stringify({ wild: { [FIGHTS]: true, futureTick: ahead }, 'own-future': { later: ahead } }), after = JSON.parse(withTick(before, 'wild', FIGHTS, false));
  assert.equal(after.wild[FIGHTS], false);
  assert.deepEqual([after.wild.futureTick, after['own-future']], [ahead, { later: ahead }]);
});

test('the runtime view leaves the original saved texts available for editing', () => {
  assert.equal(MODES_IN_FORCE, false);
  const saved = Object.freeze({
    'modes.taken': '1',
    'modes.of.future-companion': '{ "own-morgen": { "does:雪": false }, "wild": { "does:fight.duel": true } }',
    'modes.own-morgen': '{ "on": { "future-event": true }, "later": [4] }',
    'modes.of.bit': '{"wild":',
    'modes.all': '{"ambient":{"does:jetpack":false}}',
    'weather.once': '{"started":1000,"mode":"ambient"}',
  });
  const before = { ...saved };
  assert.deepEqual(modesIn(saved), {
    all: { ambient: { 'does:jetpack': false } },
    of: { 'future-companion': { 'own-morgen': { 'does:雪': false }, wild: { [FIGHTS]: true } } },
    'own-morgen': { on: { 'future-event': true }, later: [4] },
    taken: true,
  });
  assert.deepEqual(saved, before);
});

test('each of many successive edits agrees with a model of explicit ticks', () => {
  const modes = ['ambient', 'wild', 'own-morgen', '__proto__'];
  const names = [FIGHTS, 'idle:juggle', 'does:雪', 'constructor', '__proto__'];
  const choices = [true, false, null, null];
  for (let seed = 1; seed <= 16; seed++) {
    let n = seed, text = null;
    const next = range => (n = (n * 48271) % 2147483647) % range;
    const ticks = new Map();
    for (let step = 0; step < 250; step++) {
      const mode = modes[next(modes.length)], name = names[next(names.length)], tick = choices[next(choices.length)];
      const key = JSON.stringify([mode, name]), was = ticks.get(key) ?? null;
      const before = text, where = `seed ${seed}, step ${step}, ${mode}, ${name}, ${tick}`;
      if (tick === null) ticks.delete(key);
      else ticks.set(key, tick);

      text = withTick(text, mode, name, tick);
      const expected = new Map();
      for (const [pair, value] of ticks) {
        const [row, column] = JSON.parse(pair);
        if (!expected.has(row)) expected.set(row, new Map());
        expected.get(row).set(column, value);
      }
      const wanted = expected.size ? Object.fromEntries([...expected].map(([row, values]) => [row, Object.fromEntries(values)])) : null;
      assert.deepEqual(text === null ? null : JSON.parse(text), wanted, where);
      if (was === tick) assert.equal(text, before, where);
    }
  }
});
