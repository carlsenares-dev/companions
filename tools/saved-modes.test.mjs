// What a person changed about the modes, as it is saved (engine/saved-modes.js): one tick changed in a text, and all texts in one for
// the runtime.
//   node --test tools/saved-modes.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES_IN_FORCE, modesCount, modesIn, withTick } from '../engine/saved-modes.js';

const ticked = (...given) => JSON.parse(withTick(...given));

test('a tick is put there, changed and taken away, and everything else in the text stays', () => {
  assert.equal(withTick(null, 'wild', 'idle:juggle', true), '{"wild":{"idle:juggle":true}}');
  const text = JSON.stringify({ later: [1, { deep: null }], wild: { 'idle:juggle': true, 'dance:spin': 'sometimes' }, ambient: { 'does:fights': false }, dreamy: 7 });
  const has = JSON.parse(text);
  assert.deepEqual(ticked(text, 'wild', 'idle:juggle', false), { ...has, wild: { 'idle:juggle': false, 'dance:spin': 'sometimes' } });
  assert.deepEqual(ticked(text, 'wild', 'idle:wave', false), { ...has, wild: { ...has.wild, 'idle:wave': false } });
  assert.deepEqual(ticked(text, 'wild', 'idle:juggle', null), { ...has, wild: { 'dance:spin': 'sometimes' } });
  assert.deepEqual(ticked(text, 'relaxed', 'idle:juggle', true), { ...has, relaxed: { 'idle:juggle': true } });
  assert.deepEqual(ticked(text, 'wild', 'dance:spin', true), { ...has, wild: { 'idle:juggle': true, 'dance:spin': true } }, 'a word nobody knows gives way to a choice');
  assert.equal(JSON.parse(text).wild['idle:juggle'], true);
});

test('nothing is left where the last one goes: neither its mode, nor the text', () => {
  const both = '{"ambient":{"idle:nap":false},"wild":{"idle:juggle":true}}';
  const one = withTick(both, 'wild', 'idle:juggle', null);
  assert.equal(one, '{"ambient":{"idle:nap":false}}');
  assert.equal(withTick(one, 'ambient', 'idle:nap', null), null);
  assert.equal(withTick('{"wild":{"idle:juggle":true},"later":1}', 'wild', 'idle:juggle', null), '{"later":1}');
});

test('what is so already is the very same text', () => {
  const text = '{ "wild" : {"idle:juggle":true},\n "ambient": {} }';
  for (const [mode, name, on] of [['wild', 'idle:juggle', true], ['wild', 'idle:wave', null], ['ambient', 'idle:wave', null], ['lively', 'idle:wave', null]]) {
    assert.equal(withTick(text, mode, name, on), text);
  }
  assert.equal(withTick(null, 'wild', 'idle:juggle', null), null);
  assert.equal(withTick('{}', 'wild', 'idle:juggle', null), '{}');
});

test('a text that cannot be read is refused, never written over', () => {
  for (const text of ['', '{ half a fi', 'null', '[]', '"wild"', '1', '{"wild":[]}', '{"wild":null}', '{"wild":true}', undefined, 5]) {
    for (const on of [true, false, null]) assert.throws(() => withTick(text, 'wild', 'idle:juggle', on), /not to be read/, `${text}`);
  }
  // (Another mode in it can be.)
  assert.deepEqual(ticked('{"ambient":[1]}', 'wild', 'idle:juggle', true), { ambient: [1], wild: { 'idle:juggle': true } });
});

test('only a mode, a name and true, false or null make a tick', () => {
  for (const given of [['', 'idle:wave', true], ['wild', '', true], ['wild', undefined, true], [undefined, 'idle:wave', true], ['wild', 'idle:wave', 'true'], ['wild', 'idle:wave', undefined], ['wild', 'idle:wave', 1]]) {
    assert.throws(() => withTick(null, ...given), TypeError, String(given));
  }
});

test('a name that every object has is a name like the others', () => {
  for (const word of ['__proto__', 'constructor', 'toString']) {
    const text = withTick(null, 'wild', word, true);
    assert.equal(text, `{"wild":{"${word}":true}}`);
    assert.equal(withTick(text, 'wild', word, null), null);
    assert.equal(withTick(withTick(null, word, 'idle:wave', false), word, 'idle:wave', true), `{"${word}":{"idle:wave":true}}`);
  }
  assert.equal({}.wild, undefined);
});

test('many changes, each on the text of the one before, end as they would in one object', () => {
  const words = ['a', 'b', 'c'], modes = ['ambient', 'wild'];
  for (let seed = 1; seed <= 50; seed++) {
    let n = seed, text = null;
    const next = most => (n = (n * 48271) % 2147483647) % most, is = {};
    for (let i = 0; i < 40; i++) {
      const mode = modes[next(2)], name = words[next(3)], on = [true, false, null][next(3)];
      text = withTick(text, mode, name, on);
      (is[mode] ??= {})[name] = on;
    }
    const wanted = Object.fromEntries(modes.map(mode => [mode, Object.fromEntries(Object.entries(is[mode] ?? {}).filter(([, on]) => on !== null))]).filter(([, ticks]) => Object.keys(ticks).length));
    assert.deepEqual(text === null ? {} : JSON.parse(text), wanted, `seed ${seed}`);
  }
});

test('the runtime gets all of it in one, without what cannot be read', () => {
  assert.deepEqual(modesIn({}), { all: {}, of: {} });
  assert.deepEqual(modesIn({
    'modes.ambient': '{"on":{"snow":true},"its":{}}', 'modes.wild': '{ half a fi', 'modes.own-1': '{"on":{}}', 'modes.taken': '1',
    'modes.all': '{"wild":{"does:jetpack":false}}', 'modes.of.bit': '{"wild":{"idle:juggle":true}}', 'modes.of.my-aaaaaaaaaaaa': '{}', 'modes.of.fox': '[]', 'modes.of': '{"x":1}', 'activity': '{}',
  }), {
    ambient: { on: { snow: true }, its: {} }, 'own-1': { on: {} }, all: { wild: { 'does:jetpack': false } },
    of: { bit: { wild: { 'idle:juggle': true } }, 'my-aaaaaaaaaaaa': {} }, taken: true,
  });
  assert.equal('taken' in modesIn({ 'modes.ambient': '{"on":{"snow":true}}' }), false, 'the settings from before it count');
});

test('it counts where it is in force and the settings from before were taken over', () => {
  assert.equal(typeof MODES_IN_FORCE, 'boolean');
  const taken = { 'modes.taken': '1' };
  assert.deepEqual([modesCount(taken, true), modesCount({ 'modes.wild': '{}' }, true), modesCount({}, true), modesCount(taken, false)], [true, false, false, false]);
  assert.equal(modesCount(taken), MODES_IN_FORCE);
});
