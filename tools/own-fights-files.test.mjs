// An attack somebody drew for a companion's duels, as a file: what one has to have, how it comes into a design and out again, and what an app
// does with it that has no such moment. Run: node --test tools/own-fights-files.test.mjs
import { design } from './live-runtime.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { LONGEST } from '../engine/play-moments.js';
import { cleanAnimation, writeAnimation } from '../engine/own-file.js';
import { cleanDesign } from '../engine/design-check.js';
import { readKept, writeMade } from '../engine/made-file.js';
import { picksOf } from '../engine/made-source.js';
import { actionsFor, canByDefault, ownFight } from '../engine/catalog.js';
import { layOwn } from '../engine/own-play.js';
import { roundMs } from '../engine/play-pictures.js';
import { withPlays } from '../engine/plays.js';
import { ability } from '../engine/abilities.js';
import { retimed } from '../engine/beginnings.js';
import { build } from '../maker/plans/free.js';
import { keepPlay, pickPlay, pickedOf } from '../maker/source.js';
import { designOf, small } from './lib/drawn-skins.mjs';
import { fightOf, nameOf } from './lib/drawn-fights.mjs';
import { madeId } from './lib/our-plays.mjs';

const BIT = design('bit'), ID = 'my-000000000001', file = options => ({ for: 'bit', ...fightOf(BIT, options) });
// One that somebody made, with one of these among its animations.
const made = { ...designOf(small()), id: 'bit' }, laidIn = design => ({ ...layOwn(design, [{ for: 'bit', ...fightOf(design) }]).design, id: ID });
const withPlay = (one, more) => ({ ...one, play: { ...one.play, ...more } });

test('the picture that hits goes into the file and comes out again, whichever it is', () => {
  for (const hit of [0, 1, 2]) {
    const text = writeAnimation(file({ hit })), { play, version } = JSON.parse(text);
    assert.deepEqual([version, play.as, play.hit], [1, 'fight', hit]);
    assert.deepEqual(readKept(text).play, file({ hit }).play);
    assert.equal(writeAnimation({ for: 'bit', ...readKept(text) }), text, 'and the same again when it is saved once more');
  }
});

test('without a picture that hits, or with one that isn’t there, it is no attack', () => {
  const one = file(), { hit, ...none } = one.play;
  assert.ok(cleanAnimation(one));
  assert.equal(cleanAnimation({ ...one, play: none }), null);
  for (const wrong of [-1, 3, 1.5, '1', null, NaN]) assert.equal(cleanAnimation(withPlay(one, { hit: wrong })), null, String(wrong));
});

test('a round of it is 4 seconds at most, the way back with it', () => {
  assert.equal(LONGEST.fight, 4000);
  const lasts = (times, back) => cleanAnimation(withPlay(file({ times: [200, 200, 200] }), { back, pictures: file().play.pictures.map((one, i) => ({ ...one, ms: times[i] })) }));
  assert.ok(lasts([1000, 1000, 2000], false));
  assert.equal(lasts([1000, 1000, 2001], false), null);
  const both = lasts([1000, 1000, 1000], true);
  assert.equal(roundMs({ steps: both.play.pictures.map(({ ms }) => [null, ms]), back: true }), 4000);
  assert.equal(lasts([1000, 1001, 1000], true), null);
});

test('in a design it stands among its attacks, with a switch that is on, and nothing it could do by itself', () => {
  const one = file(), { design: laid, left } = layOwn(BIT, [one]), runs = withPlays(laid), name = nameOf(BIT, one);
  assert.deepEqual([left, ownFight(BIT), ownFight(runs)], [[], [], [name]]);
  assert.deepEqual(actionsFor(runs).filter(({ id }) => id === name), [{ id: name, group: 'attack', label: 'My blow 1', own: true }]);
  assert.equal(canByDefault(runs, name), true);
  assert.deepEqual([ability(name).idle, ability(name).travel], [undefined, undefined]);
  assert.deepEqual([runs.moves.idle, runs.moves.attack], [BIT.moves.idle, BIT.moves.attack]);
});

test('for one that never fights a duel there is none: neither laid in, nor in a design, nor made of another', () => {
  const calm = { ...BIT, moves: { ...BIT.moves, no: [...(BIT.moves.no ?? []), 'fight.duel'] } }, one = file();
  const { design: laid, left } = layOwn(calm, [one]);
  assert.deepEqual([laid.plays ?? [], left], [[], [{ id: ID, why: 'kind' }]]);
  assert.equal(retimed(one.play, { design: calm }).why, 'kind');
  assert.deepEqual([retimed(one.play, { design: BIT }).play.hit, retimed(one.play, { design: BIT, set: ['hit'] }).play.hit], [2, 1], 'the last one, until somebody says which');
  const plays = laidIn(made);
  assert.equal(cleanDesign(plays, { made: true }).design.plays[0].hit, 1);
  assert.equal(cleanDesign({ ...plays, moves: { ...plays.moves, no: ['fight.duel'] } }, { made: true }).design.plays, undefined);
});

test('a design is read only with a picture that hits, within the pictures there are, and no longer than it may be', () => {
  const laid = laidIn(made), [play] = laid.plays;
  const read = more => cleanDesign({ ...laid, plays: [{ ...play, ...more }] }, { made: true }).design.plays?.[0] ?? null;
  assert.equal(read({}).hit, 1);
  for (const hit of [undefined, -1, 3, 1.5, '1']) assert.equal(read({ hit }), null, String(hit));
  assert.ok(read({ steps: play.steps.map(([look], i) => [look, [1000, 1000, 2000][i]]) }));
  assert.equal(read({ steps: play.steps.map(([look], i) => [look, [1000, 1000, 2001][i]]) }), null);
  assert.equal(read({ as: 'attack' }).hit, 1);
  assert.equal(read({ as: 'dance' }).hit, undefined);
});

const IDS = Array.from({ length: 14 }, (_, i) => madeId(i + 1));
test('one that somebody made has a list of them, up to twelve in their order, and all it doesn’t pick stay in the source', () => {
  assert.deepEqual(picksOf({ fight: [...IDS, IDS[0], 'sword'] }).fight, IDS.slice(0, 12));
  let source = small();
  const example = n => fightOf({ ...build(source).design, id: 'bit' }, { n, hit: n % 3 });
  for (const n of [1, 2, 3]) ({ source } = keepPlay(source, example(n)));
  assert.deepEqual(source.picks.fight, IDS.slice(0, 3));
  source = pickPlay(source, IDS[1], false);
  assert.deepEqual([source.picks.fight, pickedOf(source).map(({ id }) => id), source.plays.map(({ id, hit }) => [id, hit])], [[IDS[0], IDS[2]], [IDS[0], IDS[2]], [[IDS[0], 1], [IDS[1], 2], [IDS[2], 0]]]);
  const text = writeMade({ design: { ...build(source).design, id: ID }, source }), read = readKept(text, { source: true });
  assert.deepEqual([read.locked, read.source.picks.fight, read.source.plays.map(({ id, hit }) => [id, hit])], [false, source.picks.fight, source.plays.map(({ id, hit }) => [id, hit])]);
  assert.deepEqual(read.design.plays.map(({ id, as, hit }) => [id, as, hit]), [[IDS[0], 'fight', 1], [IDS[2], 'fight', 0]]);
  assert.equal(writeMade({ design: read.design, source: read.source }), text, 'saved again it is the same file');
});

// What an app does that has no such moment: these modules, with the word out of the list.
const BEFORE = `
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
registerHooks({ load(url, context, next) {
  if (!url.endsWith('/engine/play-moments.js')) return next(url, context);
  const text = readFileSync(new URL(url), 'utf8'), source = text.replace(", 'fight']", ']').replace(', fight: 4000', '');
  if (source.length !== text.length - 22) throw new Error('the list looks different');
  return { format: 'module', source, shortCircuit: true };
} });
const { readKept } = await import(new URL('./engine/made-file.js', process.env.HERE)), { MOMENTS } = await import(new URL('./engine/play-moments.js', process.env.HERE));
const { alone, made } = JSON.parse(process.env.FILES), one = readKept(alone, { source: true }), companion = readKept(made, { source: true });
console.log(JSON.stringify({ knows: MOMENTS.includes('fight'), alone: one && { refused: !!one.refused, play: one.play ?? null }, locked: companion.locked, plays: companion.design?.plays?.length ?? 0, shown: !!companion.design }));
`;
test('an app without this moment refuses the file of one, and shows a companion that has one without it, locked, so that nothing is written over its file', () => {
  const source = keepPlay(small(), fightOf(made)).source, text = writeMade({ design: { ...build(source).design, id: ID }, source }), alone = writeAnimation(file());
  const said = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', BEFORE], { encoding: 'utf8', env: { ...process.env, HERE: new URL('../', import.meta.url).href, FILES: JSON.stringify({ alone, made: text }) } }));
  assert.equal(said.knows, false);
  assert.equal(said.alone?.play ?? null, null);
  assert.deepEqual([said.locked, said.plays, said.shown], [true, 0, true]);
});
