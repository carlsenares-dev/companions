import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { collect } from './strings.mjs';
import { ability, abilityNames } from '../engine/abilities.js';
import { ACTIONS, attackStyle, hasSwitch, sleepStyle, walkStyle } from '../engine/catalog.js';

const companions = new URL('../companions/', import.meta.url);
// Lists of names, palette letters or colors. Every other list of strings is a drawing.
const WORDS = new Set(['moves', 'outfits', 'cycle', 'paint', 'keep', 'dress', 'overHat', 'letters', 'colors', 'trail', 'gold', 'ultra']);

function* drawings(value, path) {
  if (Array.isArray(value) && value.length && value.every(row => typeof row === 'string')) yield [path, value];
  else if (value && typeof value === 'object') for (const [key, v] of Object.entries(value)) if (!WORDS.has(key)) yield* drawings(v, `${path}/${key}`);
}

test('every row of a drawing is equally long', () => {
  const found = [], uneven = [];
  for (const id of JSON.parse(fs.readFileSync(new URL('index.json', companions), 'utf8'))) {
    const design = JSON.parse(fs.readFileSync(new URL(`${id}/design.json`, companions), 'utf8'));
    for (const [path, rows] of drawings(design, id)) {
      found.push(path);
      if (rows.some(row => row.length !== rows[0].length)) uneven.push(`${path}: ${JSON.stringify(rows)}`);
    }
  }
  assert.ok(found.length > 1000, `only ${found.length} drawings found`);
  assert.deepEqual(uneven, []);
});

// The menu shows them in small tiles, side by side. (What a move is called: ability.<name>, style.<list>.<name> and action.<id> in
// i18n/source/en.json. The moves an attack is made of have their names there, in the attack's module.)
test('every move has a short name, and a companion no two of the same', async () => {
  const { entries, ids, designs } = await collect(), wrong = [], twice = [];
  const movesOf = attack => (ability(attack)?.moves ?? []).map(({ id, label, move }) => [`attack.${attack}.${id}`, label ?? move.label]);
  const named = new Map([...[...entries].filter(([key]) => /^(ability|action|style)\./.test(key)).map(([key, { text }]) => [key, text]), ...[...entries.keys()].filter(key => key.startsWith('ability.')).flatMap(key => movesOf(key.slice(8)))]);
  assert.ok(named.size > 1000, `only ${named.size} moves found`);
  for (const [key, name] of named) if (!name || name.length > 17 || /[.…]$/.test(name)) wrong.push(`${key}: ${name}`);
  for (const id of ids) {
    const design = designs[id], attack = attackStyle(design), moves = movesOf(attack), its = new Map();
    const keys = new Set([...abilityNames(design).map(name => `ability.${name}`), `style.walk.${walkStyle(design)}`, `style.attack.${attack}`, `style.sleep.${sleepStyle(design)}`, ...(moves.length > 1 ? moves.map(([key]) => key) : [])]);
    for (const key of keys) if (named.has(key)) { const name = named.get(key).toLowerCase(); if (its.has(name)) twice.push(`${id}: ${named.get(key)} (${its.get(name)}, ${key})`); its.set(name, key); }
  }
  assert.deepEqual([wrong, twice], [[], []], 'at most 17 characters, no full stop, and none twice');
});

test('nobody has to translate the name of an action without a switch: no menu shows it', async () => {
  const { entries } = await collect(), named = [...entries.keys()].filter(key => key.startsWith('action.'));
  assert.deepEqual(named, ACTIONS.filter(({ id }) => hasSwitch(id)).map(({ id }) => `action.${id}`));
  assert.ok(ACTIONS.some(({ id }) => !hasSwitch(id)));
});
