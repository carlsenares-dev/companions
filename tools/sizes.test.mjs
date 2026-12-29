// Every ability says how large it is (`size`, `snowSize` in engine/abilities.js): what a companion does of its own accord, its ways to
// travel, its play with the pointer and in the snow. One without counts as the largest, so in a quiet moment it would never be seen.
//   node --test tools/sizes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { allAbilities, partsOf, sized, wrongSize, both, ownThings, quiet } from './lib/sizes.mjs';

const abilities = await allAbilities();

test('everything a companion does of its own accord says how large it is', () => {
  const wrong = [];
  for (const [name, ability] of abilities) for (const { kind, size } of sized(name) ? partsOf(ability) : []) {
    const why = wrongSize(kind, size);
    if (why) wrong.push(`${name} (${kind}): ${why}`);
  }
  assert.deepEqual(wrong, [], 'how to choose one: the head of engine/abilities.js');
});

test('no size stands where nothing is there to have it', () => {
  const wrong = [];
  for (const [name, ability] of abilities) {
    if (ability.size != null && !ability.idle && !ability.travel) wrong.push(`${name}: size without idle or travel`);
    if (ability.snowSize != null && !ability.snow) wrong.push(`${name}: snowSize without snow`);
  }
  assert.deepEqual(wrong, []);
});

test('nobody has a thing of its own that is missing here', async () => {
  const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8')), missing = [];
  for (const id of await read('../companions/index.json')) {
    const design = await read(`../companions/${id}/design.json`), things = ownThings(design, abilities);
    for (const kind of ['idle', 'travel', 'pointer', 'weather']) for (const name of [design.moves?.[kind] ?? []].flat())
      if (!things.some(t => t.kind === kind && t.name === name)) missing.push(`${id}: ${kind} ${name}`);
  }
  assert.deepEqual(missing, []);
});

test('what counts as a size', () => {
  for (const size of ['small', 'medium', 'big', ['small', 'medium'], ['medium', null], [null, 'small']]) assert.equal(wrongSize('idle', size), null, JSON.stringify(size));
  for (const size of [undefined, null, '', 'large', [], ['small'], ['small', 'small'], [null, null], ['small', undefined], ['small', 'medium', 'big']]) assert.ok(wrongSize('idle', size), JSON.stringify(size));
  assert.equal(wrongSize('travel', 'medium'), null);
  for (const size of ['small', ['medium', 'big']]) assert.ok(wrongSize('travel', size), JSON.stringify(size));
  assert.deepEqual([both('big'), both(['small', null])], [['big', 'big'], ['small', null]]);
});

test('only what is small when it is alone counts as something quiet of its own', () => {
  const made = (size, more) => ({ label: 'x', idle() {}, size, ...more });
  const some = new Map([['a', made('small')], ['b', made(['small', 'big'])], ['c', made([null, 'small'])], ['d', made('medium')], ['e', { label: 'x', pointer: { size: 'small' } }]]);
  assert.deepEqual(quiet(ownThings({ moves: { idle: ['a', 'b', 'c', 'd'], pointer: 'e' } }, some)), ['a', 'b']);
});
