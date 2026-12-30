// "This one flashes a lot." (maker/flashes.js): said of an animation, a body and a skin that swap black and white, and of none that is in
// this repo or that somebody begins with one of the editor's beginnings. And "This one can flash a lot when it moves.": of player skins that
// are a check or narrow stripes all over, and of no ordinary one. Nothing is drawn here: the pictures are only counted.
//   node --test tools/flashes.test.mjs
import { design as designOf } from './live-runtime.mjs';       // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { begin, beginnings } from '../engine/beginnings.js';
import { airborne } from '../engine/catalog.js';
import { readKept } from '../engine/made-file.js';
import { writeColor, writeHat } from '../engine/own-file.js';
import { standingFigure } from '../engine/standing.js';
import { SKINS, skinsFor } from '../engine/skins.js';
import { changesALot, flashesALot, hardShare, isHardPattern } from '../maker/flashes.js';
import { build } from '../maker/plans/player.js';
import { normalize, readSkin } from '../maker/skin/read.js';
import { checked } from './lib/hard-skin.mjs';
import { randomSkin } from './skin/random-skins.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const root = new URL('../', import.meta.url), readJson = file => JSON.parse(fs.readFileSync(new URL(file, root), 'utf8'));
const full = letter => Array(12).fill(letter.repeat(14)), WHITE = '#ffffff', BLACK = '#000000';
// One whose pictures are all of one letter each, `ms` long.
const swapping = (ms, colors = { A: WHITE, B: BLACK }, arts = Object.keys(colors).map(full)) => ({ colors, play: { view: 'front', pictures: arts.map(art => ({ art, ms })) } });
// A companion that is one block of light squares.
const body = more => ({ kind: 'art', art: full('A'), palette: { A: WHITE, B: BLACK, C: '#c0c0c0' }, main: 'A', eyes: { style: 'none', at: [] }, arms: { style: 'none' }, legs: { style: 'none' }, ...more });
const standing = (its, more = {}) => ({ design: { id: 'my-000000000001', name: 'Nova', body: body(its), moves: {}, ...more } });

test('one that swaps light and dark more than three times a second is named', () => {
  assert.equal(flashesALot(swapping(60)), true);
  assert.equal(flashesALot(swapping(140)), true);
  assert.equal(flashesALot(swapping(200)), false, 'five changes a second are two and a half times there and back');
  assert.equal(flashesALot(swapping(100, { A: '#ff2020', B: '#200000' })), true, 'red and dark');
  assert.equal(flashesALot(swapping(100, { A: '#ff6fa8', B: '#ff74ad' })), false, 'two colors that are as light as each other');
  const board = odd => Array.from({ length: 12 }, (_, r) => Array.from({ length: 14 }, (_, c) => 'AB'[(r + c + odd) % 2]).join(''));
  assert.equal(flashesALot(swapping(80, undefined, [board(0), board(1)])), false, 'a pattern whose squares change places: known, and as stripes in a hop');
  const eyes = full('A').map((row, r) => (r === 4 ? 'AAABBAAAABBAAA' : row));
  assert.equal(flashesALot(swapping(60, undefined, [full('A'), eyes])), false, 'only its eyes');
  // Slowly for a while, and fast for a second in between.
  const mixed = swapping(100);
  mixed.play.pictures = [...Array(9)].flatMap(() => mixed.play.pictures).concat({ art: full('A'), ms: 5000 });
  assert.equal(flashesALot(mixed), true);
});

test('one that plays a number of rounds is looked at for as long, and no round more', () => {
  const rounds = (times, ms = 80) => { const one = swapping(ms); return { ...one, play: { ...one.play, times } }; };
  assert.deepEqual([1, 2, 3].map(times => flashesALot(rounds(times))), [false, false, false], 'two pictures shown once are one change, three times five');
  assert.deepEqual([4, 20].map(times => flashesALot(rounds(times))), [true, true], 'seven changes in half a second');
  assert.equal(flashesALot(rounds(20, 200)), false, 'for long, and slowly');
  const looks = { a: { art: full('A') }, b: { art: full('B') } }, its = times => standing({ variants: looks }, { plays: [{ id: '1', view: 'front', steps: [['a', 80], ['b', 80]], times }] });
  assert.deepEqual([1, 8].map(times => flashesALot(its(times))), [false, true], "a companion's own");
});

test("a companion's own: the pictures in its design, from the front, from the side and there and back", () => {
  const steps = [['a', 90], ['b', 90]], looks = { a: { art: full('A') }, b: { art: full('B') }, c: { art: full('C') } };
  const front = standing({ variants: looks }, { plays: [{ id: '1', view: 'front', steps }] }), side = standing({ side: { art: full('A'), variants: looks } }, { plays: [{ id: '1', view: 'side', steps, back: true }] });
  assert.deepEqual([flashesALot(front), flashesALot(side), flashesALot(standing())], [true, true, false]);
  assert.equal(flashesALot(standing({ variants: looks }, { plays: [{ id: '1', view: 'front', steps: [['a', 90], ['c', 2000]] }] })), false);
});

test('of a file in which nothing can move nothing is said', () => {
  const id = 'my-000000000001', files = [writeColor({ color: { id, name: 'Pink', colors: ['#ff6fa8'] } }), writeHat({ for: 'everyone', hat: { id, name: 'Cap', colors: { a: '#ffdc3c', b: '#ff5f9e' }, rows: ['..bbb..', '..aaa..', '.aaaaa.', 'aaaaaaa'] } })].map(text => readKept(text));
  assert.deepEqual(files.map(({ kind, problem }) => [kind, problem]), [['companion-color', undefined], ['companion-hat', undefined]]);
  assert.deepEqual(files.map(file => flashesALot(file)), [false, false]);
});

// ---------- what changes by itself ----------
const steps = (every, dark = 'B') => ({ variants: { dark: { art: full(dark) } }, cycle: { variants: ['', 'dark'], every } }), candle = (every, frames = [{}, { A: 'B' }]) => ({ flicker: { every, frames } });

test('a body whose pictures follow each other, or that flickers, is named when it does so light and dark, as fast as its file says', () => {
  const said = its => flashesALot(standing(its));
  assert.deepEqual([40, 100, 140].map(every => said(steps(every))), [true, true, true]);
  assert.deepEqual([200, 1000].map(every => said(steps(every))), [false, false]);
  assert.equal(said(steps(60, 'A')), false, 'two pictures that look the same');
  assert.deepEqual([60, 100].map(every => said(candle(every))), [true, true]);
  assert.deepEqual([400, 2000].map(every => said(candle(every))), [false, false]);
  assert.equal(said(candle(60, [{}, { B: 'A' }])), false, 'a color that is nowhere on it');
  const eyes = full('A').map((row, r) => (r === 4 ? 'AAACCAAAACCAAA' : row));
  assert.equal(said({ art: eyes, ...candle(60, [{}, { C: 'B' }]) }), false, 'only a small light, as a candle in a pumpkin');
  assert.equal(said({ side: { art: full('A'), variants: { dark: { art: full('B') } } }, variants: { dark: { art: full('A') } }, cycle: { variants: ['', 'dark'], every: 60 } }), true, 'only from the side');
});

test('a skin is named that does so, in the file of its companion or in one of its own', () => {
  const flickers = { label: 'Blitz', body: body(candle(60)) };
  assert.equal(flashesALot(standing({}, { skins: { calm: { label: 'Calm', colors: { A: '#ff6fa8' } } } })), false);
  assert.equal(flashesALot(standing({}, { skins: { blitz: flickers } })), true);
  assert.equal(flashesALot(standing({}, { skins: { blitz: { ...flickers, off: true } } })), false, 'nobody can put it on');
  // In colors that are as light as each other nothing is to be seen of the steps, until a skin paints each of them another way.
  const { design } = standing(steps(60, 'A')), on = full('A'), ink = letter => ({ on, ink: full(letter) });
  const skin = (front, dark) => ({ skin: { id: 'my-000000000002', name: 'Blitz', palette: { A: WHITE }, colors: {}, inks: { a: WHITE, b: BLACK }, drawings: { front: ink(front), 'front.dark': ink(dark) } } });
  assert.deepEqual([flashesALot(skin('a', 'a'), design), flashesALot(skin('a', 'b'), design), flashesALot(skin('a', 'b'))], [false, true, false], 'alike; one light and one dark; and without its companion nothing can be known');
});

test('none of the companions here is named, in none of its own skins and none of ours that move', () => {
  const named = [], isMoving = ({ body } = {}) => !!(body?.cycle || body?.flicker);
  let looked = 0;
  readJson('companions/index.json').forEach((id, n) => {
    const design = designOf(id);
    if (flashesALot({ design })) named.push(id);
    // (Our moving skins on whoever moves by itself, and on some of the others.)
    if (isMoving(design) || n % 8 === 0) for (const key of skinsFor(design)) if (SKINS[key]?.fx) { looked++; if (changesALot(design, key)) named.push(`${id}: ${key}`); }
  });
  assert.ok(looked > 150, `${looked} looks`);
  assert.deepEqual(named, []);
});

// ---------- a hard pattern ----------
const player = (drawn, choices) => build(readSkin(normalize(drawn), choices)).design, share = drawn => hardShare(player(drawn));

test('a player skin that is a check or stripes one square wide is named, and no ordinary one', () => {
  const [BLACK_WHITE, RED_GREEN, RED_BLACK, RED_DARK] = [[BLACK, WHITE], ['#ff0000', '#00ff00'], ['#ff0000', BLACK], ['#ff0000', '#009400']];
  const hard = [BLACK_WHITE, RED_GREEN, RED_BLACK, RED_DARK].flatMap(two => ['check', 'rows', 'columns'].map(how => share(checked(how, two))));
  const calm = { ...Object.fromEntries(Object.entries(TEST_SKINS).map(([key, { draw }]) => [key, share(draw())])), 'grays': share(checked('check', ['#707070', '#8a8a8a'])),
    'striped sweater': share(checked('rows', [BLACK, WHITE], { only: 'top' })), 'white shirt, black trousers': share(checked('top', [BLACK, WHITE])) };
  for (let n = 470; n < 480; n++) { const { picture, eyes, arms } = randomSkin(n); calm[`by chance ${n}`] = hardShare(player(picture, { eyes, arms })); }
  assert.ok(Math.min(...hard) > 0.8 && Math.max(...Object.values(calm)) < 0.6, JSON.stringify({ hard, calm }));
  assert.deepEqual([isHardPattern(player(checked('check'))), isHardPattern(player(TEST_SKINS.keeper.draw()))], [true, false]);
});

test('no animation in this repo is named, and none that somebody begins here', () => {
  const named = [];
  let counted = 0;
  const count = (file, where) => { counted++; if (flashesALot(file)) named.push(where); };
  function look(of, where) {
    if (!of || typeof of !== 'object') return;
    if (of.play?.pictures && of.colors) count(of, where);
    if (of.body && of.plays?.[0]?.steps) count({ design: of }, where);
    if (of.colors && Array.isArray(of.plays)) for (const play of of.plays) if (play.pictures) count({ play, colors: of.colors }, where);
    for (const [name, one] of Object.entries(of)) look(one, `${where}.${name}`);
  }
  for (const folder of ['companions', 'tools', 'maker', 'desktop/tests', 'web/test']) for (const file of fs.readdirSync(new URL(folder, root), { recursive: true })) {
    if (!file.endsWith('.json') || file.includes('node_modules')) continue;
    let json; try { json = readJson(`${folder}/${file}`); } catch { continue; }              // (some are damaged on purpose)
    look(json, `${folder}/${file}`);
  }
  assert.ok(counted > 20, `${counted} in files`);
  const before = counted;
  for (const id of readJson('companions/index.json')) for (const view of ['front', 'side']) {
    const design = designOf(id), figure = standingFigure(design, view), how = { design, view, floats: airborne(design) };
    if (figure) for (const { id: way, as } of beginnings(figure, how)) for (const moment of as) {
      const play = begin(way, figure, { ...how, as: moment });
      if (play) count({ play, colors: figure.colors }, `${id}: ${way}, ${moment}, ${view}`);
    }
  }
  assert.ok(counted - before > 200, `${counted - before} begun`);
  assert.deepEqual(named, []);
});
