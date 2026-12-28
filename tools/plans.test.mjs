// The plans (engine/plans.js): what a design with one gets. Which bodies have a plan's measures is
// checked where saved designs are (tools/made-file.test.mjs).
//   node --test tools/plans.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applyPlan, PLANS } from '../engine/plans.js';
import { abilityNames, BUILT_IN } from '../engine/abilities.js';
import { ACTIONS, canByDefault, possible } from '../engine/catalog.js';
import { itemArt } from '../engine/rig.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { build } from '../maker/plans/player.js';
import { normalize, readSkin } from '../maker/skin/read.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

const player = id => build(readSkin(normalize(TEST_SKINS[id].draw()))).design;
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const { player: plan } = PLANS;

test('a plan gives a new design with its moves and things, and leaves the given one alone', () => {
  const design = frozen({ id: 'me', name: 'Me', ...player('knight') }), before = JSON.stringify(design), full = applyPlan(design);
  assert.equal(JSON.stringify(design), before);
  assert.notEqual(full, design);
  assert.deepEqual([full.id, full.name, full.plan], ['me', 'Me', 'player']);
  assert.deepEqual(full.moves, plan.adds.moves);
  assert.deepEqual([full.moves.walk, full.moves.attack, full.moves.sleep, full.moves.travel[0]], ['profile', 'playerfight', 'playerfort', 'playerbridge']);
  assert.deepEqual([full.outfits, Object.keys(full.clothes), full.fight.ultra], [['head', 'body'], ['moonarmor', 'lionarmor', 'thornarmor'], 'playergiantfight']);
  assert.deepEqual(full.blocks, plan.adds.blocks);
  assert.equal(Object.keys(full.blocks)[0], 'own');
  assert.deepEqual(full.body.art, design.body.art);
  // What it gives away is a copy: changing it changes no other companion.
  full.moves.idle.push('x'); full.items.sword.art.push('x'); full.body.side.legs.push(9);
  assert.deepEqual(applyPlan(design).moves.idle, plan.adds.moves.idle);
  assert.deepEqual([applyPlan(design).body.side.legs, design.body.side.legs], [[2, 2], [2, 2]]);
});

test('the plan decides, whatever the design says, and applying it twice changes nothing', () => {
  const design = player('courier'), full = applyPlan(design);
  const claims = { ...design, moves: { walk: 'hop', travel: ['burrow'] }, does: { jetpack: false }, fight: { hits: [99, 99] }, shapes: { normal: [1, 1, 1] }, bed: false, items: { a: {} }, outfits: [], clothes: { gown: 'Gown' }, blocks: { stone: 'Stone' } };
  assert.deepEqual(applyPlan(claims), full);
  assert.deepEqual(applyPlan(full), full);
});

test('without a plan, or with one that isn\'t here, a design comes back as a copy', () => {
  for (const design of [{ id: 'a', body: { kind: 'art' }, moves: { walk: 'hop' } }, { id: 'a', plan: 'giant', body: {} }, { id: 'a', plan: 'constructor', body: {} }]) {
    assert.deepEqual(applyPlan(design), design);
    assert.notEqual(applyPlan(design), design);
  }
});

test('every general way to travel stays on, also once the plan has ways of its own', () => {
  const full = applyPlan(player('gardener')), general = ACTIONS.filter(a => a.general).map(a => a.id);
  assert.ok(general.length >= 4);
  const later = { ...full, moves: { ...full.moves, travel: ['burrow'] } };
  for (const design of [full, later]) for (const id of general) assert.equal(canByDefault(design, id), true, id);
  assert.equal(canByDefault({ ...later, does: {} }, 'jetpack'), false);   // (without "does" they would go off)
  assert.ok(canByDefault(full, 'playerbridge') && possible(full, 'playerbows'));
});

test('every move the plan names is there', async () => {
  // (Read, not loaded: abilities need a page to load in.)
  const design = applyPlan(player('gardener')), code = name => readFile(new URL(`../engine/abilities/${name}.js`, import.meta.url), 'utf8');
  for (const name of abilityNames(design).filter(name => !BUILT_IN.has(name))) assert.match(await code(name), /export default \{/, name);
  for (const name of design.moves.idle) assert.match(await code(name), /^  (async )?idle\b/m, name);
  assert.match(await code(design.moves.attack), /^  (async )?attack\b/m);
});

test('its sword is steel in every skin, in letters no drawing has', () => {
  const steel = Object.entries(plan.palette);
  assert.ok(steel.every(([ch]) => ch >= '\u0240' && ch <= '\u024F'));
  for (const id of Object.keys(TEST_SKINS)) {
    const design = player(id), full = applyPlan(design), px = itemArt(full, full.moves.weapon).px;
    assert.ok(steel.every(([ch]) => !(ch in design.body.palette)));
    assert.ok(px.length && px.every(([, , tag]) => tag.slice(1) in plan.palette));
    for (const key of skinsFor(full)) for (const [ch, hex] of steel) assert.equal(lookFor(full, key).color('@' + ch, 0, 0, 0), hex, `${id} ${key}`);
    // The skins color the figure as they would without the sword.
    if (design.body.paint) assert.deepEqual(full.body.paint, design.body.paint);
  }
});
