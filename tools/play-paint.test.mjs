// What somebody painted in a skin is there in the pictures of their animations too (engine/play-paint.js).
//   node --test tools/play-paint.test.mjs        RUNS=500 for more companions by chance, SEED=1000 for others
import './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { standsAtRest, underLimb } from '../engine/at-rest.js';
import { cleanDesign } from '../engine/design-check.js';
import { howLaid, layPlays, withoutPlays } from '../engine/lay-plays.js';
import { LIMITS, bytesIn, readMade, writeMade } from '../engine/made-file.js';
import { same } from '../engine/made-source.js';
import { LIMBS } from '../engine/own-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { colorOf } from '../engine/pixels.js';
import { paintPictures, whichSquares } from '../engine/play-paint.js';
import { shapeIn } from '../engine/play-pictures.js';
import { isPicture } from '../engine/plays-here.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { figureOf, standingFigure } from '../engine/standing.js';
import { openColoring } from '../maker/coloring.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { build } from '../maker/plans/free.js';
import { PAINT_LETTERS, addSkin, cleanSource, keepPlay, playToOpen, removePlay, replaceSkin } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { anySource, anyWalker, drawing, marked } from './lib/drawn-sources.mjs';
import { flat, playId } from './lib/made-plays.mjs';
import { coloredFor, skinId } from './lib/made-skins.mjs';

const RUNS = Number(process.env.RUNS) || 120, SEED = Number(process.env.SEED) || 0;
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const ID = skinId(1), [SLEEVE, SOCK, NOSE, ANEW] = ['#e6007e', '#00b7c3', '#ff0000', '#0badf0'];
const made = source => build(source, { name: 'Pebble' }), bare = source => made({ ...source, plays: undefined, follows: undefined, skins: undefined, picks: {} }).design;

// What the engine draws of it in a skin: "column,row" -> color, with its squares counted as when it stands. play, i: that picture.
function shown(design, key, view, play, i, pose = {}) {
  const look = lookFor(design, key), worn = look.design || design, { design: still, pose: stands } = standsAtRest(worn, view), out = new Map();
  const { layers } = buildCompanion(still, { ...stands, eyeColors: look.eyes, ...(play && { variant: play.steps[i][0], ...shapeIn(design, play, i) }), ...pose }, 0);
  const put = (c, r, [, , tag, ink]) => out.set(`${c},${r}`, colorOf(tag, c, r, 0, look, ink).slice(0, 7).toLowerCase());
  for (const { px, limb } of layers) if (px) for (const q of px) put(q[0], q[1], q); else for (const [c, r, at] of underLimb(limb)) put(c, r, limb.px[at]);
  return out;
}
const moved = (squares, [dc, dr]) => new Map([...squares].map(([at, color]) => { const [c, r] = at.split(',').map(Number); return [`${c + dc},${r + dr}`, color]; }));
const differing = (one, other) => [...new Set([...one.keys(), ...other.keys()])].filter(at => one.get(at) !== other.get(at)).map(at => `${at}: ${one.get(at)}, not ${other.get(at)}`);
const count = (squares, color) => [...squares.values()].filter(one => one === color).length;
const column = (squares, color) => [...squares].filter(([, one]) => one === color).map(([at]) => at).sort();

// A person: a shirt with sleeves, trousers, shoes.
const PERSON = ['...HHHHHH...', '..HHHHHHHH..', '..HSSSSSSH..', '..SSKSSKSS..', '..SSKSSKSS..', '...SSSSSS...', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.SSRRRRRRSS.', '...TTTTTT...', '...TT..TT...', '...TT..TT...', '...OO..OO...'];
const inShirt = rows => frozen(drawing(rows, { kind: 'legs', colors: { H: '#5a3a22', S: '#f0c49a', K: '#1b2a40', R: '#e0a030', T: '#3d5a80', O: '#33272a' },
  eyes: marked([4, 3, 4, 4], [7, 3, 7, 4]), legs: marked([3, 11, 4, 13], [7, 11, 8, 13]), arms: marked([1, 6, 2, 9], [9, 6, 10, 9]) }));
const person = inShirt(PERSON), summer = inShirt(PERSON.with(8, PERSON[9]));   // (summer: its sleeves are short)
const bit = frozen(cleanSource(read('./maker/bit.json')));

// The source with a skin that `paint` colors: paint(key, squares or a question about each, color) and choose(letter, color).
function dressed(source, colors, id = ID) {
  const it = openColoring(bare(source), { id, name: 'Mine' });
  for (const { key, on } of it.drawings()) colors({ key, on, paint: (is, color) => it.paint(key, on.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && is(c, r, ch) ? [[c, r]] : []))), color), choose: it.choose });
  return addSkin(source, it.result());
}
const inSocks = ({ key, on, paint }) => {
  if (/^arm/.test(key)) paint((_, r) => r < 3, SLEEVE);
  if (/^leg/.test(key)) paint((_, r) => r > on.length - 3, SOCK);
  if (key === 'front') paint((c, r) => r === 5 && (c === 5 || c === 6), NOSE);
};
// The source with an animation as the editor begins it. does: what somebody does in it then.
function begun(source, way, as, view, does, n = 1) {
  const work = createPlayWork({ ...playToOpen(source, made(source).design), id: playId(n), as, name: way });
  work.look(view);
  assert.ok(work.ways().some(({ id }) => id === way), way);
  work.begin(way);
  does?.(work);
  return keepPlay(source, work.result().out).source;
}
const playOf = design => design.plays[0];
// Every picture of its only animation in a skin.
const pictures = (design, key = ID) => playOf(design).steps.map((_, i) => shown(design, key, playOf(design).view, playOf(design), i));

test('in a hop its sleeves, its socks and its nose go along', () => {
  const { design } = made(begun(dressed(person, inSocks), 'hop', 'idle', 'front')), rest = shown(design, ID, 'front'), all = pictures(design);
  assert.deepEqual([SLEEVE, SOCK, NOSE].map(color => count(rest, color)), [12, 8, 2]);
  assert.equal(all.length, 6);
  // It stands, comes down over its legs, is one, two and one rows up in the air, and comes down again.
  for (const [i, up] of [[0, 0], [2, 1], [3, 2], [4, 1]]) assert.deepEqual(differing(all[i], moved(rest, [0, -up])), [], `picture ${i}`);
  for (const i of [1, 5]) {
    assert.deepEqual(column(all[i], SOCK), column(rest, SOCK), 'its feet stay on the ground');
    for (const color of [SLEEVE, NOSE]) assert.deepEqual(column(all[i], color), column(moved(rest, [0, 1]), color), 'and the rest comes down');
  }
});

test('in a walk each foot has its sock, wherever it goes', () => {
  const { design } = made(begun(dressed(person, inSocks), 'step', 'walk', 'side')), rest = shown(design, ID, 'side'), all = pictures(design), was = pictures(design, 'original');
  assert.ok(count(rest, SOCK) >= 8);
  // (Its shoes are the last row of its socks, and the one above is in trousers: what isn't sock in the last two rows is none of its legs.)
  const low = Math.max(...[...rest.keys()].map(at => Number(at.split(',')[1])));
  all.forEach((now, i) => {
    const feet = [...was[i].keys()].filter(at => Number(at.split(',')[1]) === low);
    assert.ok(feet.length >= 2, `picture ${i}`);
    assert.deepEqual(feet.map(at => now.get(at)), feet.map(() => SOCK), `picture ${i}`);
  });
  assert.ok(new Set(all.map(now => String(column(now, SOCK)))).size >= 3, 'they swing');
});

test('an arm that is held out or up keeps its sleeve', () => {
  const { design } = made(begun(dressed(person, inSocks), 'wave', 'idle', 'front')), rest = shown(design, ID, 'front'), all = pictures(design), was = pictures(design, 'original');
  assert.ok(new Set(was.map(one => [...one.keys()].sort().join())).size >= 3, 'it goes to two places');
  all.forEach((now, i) => {
    assert.ok(count(now, SLEEVE) >= count(rest, SLEEVE) - 2, `picture ${i}: ${count(now, SLEEVE)} squares of sleeves`);
    assert.deepEqual([...now].filter(([at, color]) => color === SLEEVE && was[i].get(at) !== '#e0a030').map(([at]) => at), [], 'and it is on nothing but the shirt');
  });
});

test('an arm with one pixel of its hand colored anew keeps its sleeve', () => {
  // (With a short sleeve: turned by a quarter it would lie behind the shirt but for its upper end, and nothing speaks against that. Yet it hangs where it was.)
  const figure = figureOf(bare(summer), 'front'), arm = figure.parts.arms.flat(), { c, r } = arm.find(q => q.r === Math.max(...arm.map(one => one.r)));
  const touch = work => {
    const { art } = work.row().pictures[0];
    work.show(0);
    if (!work.state().mirror) work.mirror();
    work.choose(ANEW);
    work.press([c + Math.floor(art[0].length / 2), r - figure.lowest + art.length - 1]);
  };
  const { design } = made(begun(dressed(summer, inSocks), 'still', 'idle', 'front', touch)), rest = shown(design, ID, 'front'), [now] = pictures(design);
  // (The editor colors both of its hands at once.)
  assert.ok(column(now, ANEW).length === 2 && column(now, ANEW).includes(`${c},${r}`), String(column(now, ANEW)));
  assert.deepEqual(differing(now, rest).sort(), column(now, ANEW).map(at => `${at}: ${ANEW}, not #f0c49a`));
});

test('once a pixel of an eye is colored, the others look as that eye does while it stands', () => {
  // (Bit's mouth has the color of its eyes: painted red, it was in the eyes too.)
  const mouth = ({ key, paint, choose }) => { if (key === 'front') { paint((c, r, ch) => ch === 'K', NOSE); choose('B', '#8fd3a8'); } }, source = dressed(bit, mouth), figure = figureOf(bare(bit), 'front'), eyes = figure.parts.eyes.flat();
  const touch = work => {
    const { art } = work.row().pictures[0], q = eyes.at(-1);
    work.show(0);
    if (!work.state().mirror) work.mirror();
    work.choose(ANEW);
    work.press([q.c + Math.floor(art[0].length / 2), q.r - figure.lowest + art.length - 1]);
  };
  const { design } = made(begun(source, 'still', 'idle', 'front', touch)), rest = shown(design, ID, 'front'), [now] = pictures(design), { c, r } = eyes.at(-1), anew = column(now, ANEW);
  assert.ok(count(rest, NOSE) > 0);
  // (The editor colors both of its halves at once.)
  assert.ok(anew.length === 2 && anew.includes(`${c},${r}`), String(anew));
  assert.deepEqual(differing(now, rest).map(text => text.split(':')[0]).sort(), anew);
});

test('under eyes that shut in a picture is the paint of the face', () => {
  const { design } = made(begun(dressed(person, ({ key, paint }) => { if (key === 'front') paint((_, r) => r >= 2 && r <= 5, NOSE); }), 'hop', 'idle', 'front'));
  const looks = playOf(design).steps.map((_, i) => ['open', 'shut'].map(eyes => shown(design, ID, 'front', playOf(design), i, { blink: eyes === 'shut' }))), stands = [false, true].map(blink => shown(design, ID, 'front', null, 0, { blink }));
  assert.notDeepEqual(stands[0], stands[1]);
  assert.deepEqual(differing(looks[0][1], stands[1]), []);
  assert.deepEqual(differing(looks[3][1], moved(stands[1], [0, -2])), []);
});

test('what is new in a picture has the plain color of the skin, and what was painted anew its own', () => {
  // Most of its shirt is painted, so that is the plain color of a shirt here, and all but two squares of the trousers are plain.
  const source = dressed(person, ({ key, paint, choose }) => { if (key === 'front') { paint((c, _, ch) => ch === 'R' && c > 1, SLEEVE); paint((c, r) => r === 10 && c < 5, SOCK); choose('T', '#7b2ff7'); } });
  // It stands, with a longer shirt, a pocket, and one more row of trousers beside it.
  const { art, colors } = standingFigure(bare(person), 'front', { colors: person.colors }), wide = art.map(row => `..${row}..`), low = wide.length - 1, change = (r, c, text) => { wide[r] = wide[r].slice(0, c) + text + wide[r].slice(c + text.length); };
  change(low, 0, 'RT'); change(7, 7, 'X');
  const play = flat('idle', [wide]), next = cleanSource({ ...source, colors: { ...source.colors, ...colors, X: ANEW }, follows: { R: 'R', T: 'T' }, plays: [play], picks: { idle: [play.id] } });
  const { design, plays } = made(next), rest = shown(design, ID, 'front'), [now] = pictures(design), left = -Math.floor(wide[0].length / 2), { lowest } = figureOf(design, 'front');
  assert.deepEqual(plays, []);
  const at = (r, c) => `${left + c},${lowest - low + r}`;
  assert.deepEqual([now.get(at(low, 0)), now.get(at(low, 1)), now.get(at(7, 7))], [SLEEVE, '#7b2ff7', ANEW]);
  assert.deepEqual(differing(now, rest).map(text => text.split(':')[0]).sort(), [at(low, 0), at(low, 1), at(7, 7)].sort());
});

test('where a row was left out so that it comes down, all above it goes along and all under it stays', () => {
  // One that floats, in one color but for its edge, with a stripe low on its body and a mark on its head: nobody can say which of the rows it was.
  const rows = ['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBBBBBB.', '.BBBBBBBB.', '.BBBBBBBB.', '.BBBBBBBB.', '.BBBBBBBB.', '..BBBBBB..'], ghost = drawing(rows, { kind: 'floats', colors: { B: '#3db4f5', K: '#1b2a40' }, eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]) });
  const source = dressed(ghost, ({ key, paint }) => { if (key === 'front') { paint((_, r) => r === 6, SLEEVE); paint((c, r) => r === 1 && c < 3, SOCK); } }), { design } = made(begun(source, 'breathe', 'idle', 'front')), rest = shown(design, ID, 'front'), [, down] = pictures(design);
  assert.deepEqual(column(down, SOCK), column(moved(rest, [0, 1]), SOCK));
  assert.equal(count(down, SLEEVE), count(rest, SLEEVE), 'the stripe is whole');
});

test('where the row over its ready eyes was left out, what is painted between them stays there', () => {
  // (Under an eye that the engine draws a picture has what is beside that. Here it's another color than at rest, as the row over it is another one.)
  const cube = drawing(['..TTTTTTTT', '.TTTTTTTTS', 'LHHBBBBBSS', 'LHBBBBBBSS', 'LBBBBBBBSS', 'LBBBBBBBSS', 'LBBBBBBBSS', 'LPBMMBPBSK', 'LBBBBBBBK.', 'DDDDDDDD..'], { colors: { T: '#eae2ff', L: '#b7a2ff', H: '#f8f5ff', B: '#a088fa', S: '#7c64db', K: '#6650c2', P: '#ff9fc8', M: '#2b1c55', D: '#836be0' }, eyes: { how: 'added', style: 'bead', at: [[1, 4], [5, 4]], color: '#251848' } });
  const nose = [[3, 3], [3, 4], [4, 4], [3, 5]], source = dressed(cube, ({ key, paint }) => { if (key === 'front') paint((c, r) => nose.some(q => q[0] === c && q[1] === r), NOSE); });
  const { design } = made(begun(source, 'hop', 'idle', 'front')), [stands, low] = pictures(design), eyes = squares => column(squares, '#251848'), rows = squares => new Set([...squares.keys()].map(at => at.split(',')[1])).size;
  assert.deepEqual([eyes(low), rows(low), column(stands, NOSE).length], [eyes(stands), rows(stands) - 1, 4], 'its eyes stay, and a row is missing');
  // (The topmost of the four is in that row.)
  const top = Math.min(...column(stands, NOSE).map(at => Number(at.split(',')[1])));
  assert.deepEqual(column(low, NOSE), column(stands, NOSE).filter(at => Number(at.split(',')[1]) > top));
});

test('which square at rest each one of a picture is, for one who changes pictures', () => {
  const { design } = made(begun(person, 'hop', 'idle', 'front')), rest = shown(design, 'original', 'front'), all = whichSquares(design), was = new Map(pictures(design, 'original').map((one, i) => [playOf(design).steps[i][0], one]));
  assert.deepEqual(all.map(({ name }) => name).sort(), [...was.keys()].sort());
  // (corner: where the first square of a picture lies, counted as those at rest.)
  const inPicture = ({ corner: [c, r], w }, i) => `${c + i % w},${r + Math.floor(i / w)}`;
  for (const one of all) {
    const { name } = one, its = was.get(name);
    assert.deepEqual([one.view, one.ways.length], ['front', 1], name);
    const known = one.ways[0].flatMap((those, i) => (those ? [[inPicture(one, i), those]] : []));
    assert.equal(known.length, its.size, `${name}: each square of it, and nothing else`);
    for (const [at, those] of known) assert.deepEqual(those.map(({ c, r }) => rest.get(`${c},${r}`)), [its.get(at)], `${name}, ${at}`);
  }
  // At its highest each is the one two rows lower, and a companion with no animation of its own has none.
  const highest = all.find(({ name }) => name === playOf(design).steps[3][0]);
  assert.ok(highest.ways[0].every((those, i) => !those || inPicture(highest, i) === `${those[0].c},${those[0].r - 2}`));
  assert.deepEqual(whichSquares(bare(person)), []);
  // Of four rows that are alike one was left out: as many ways, and each has another one that isn't there.
  const rows = ['.BBBB.', 'BBBBBB', 'BKBBKB', 'BBBBBB', 'BBBBBB', 'BBBBBB', 'BBBBBB'], plain = drawing(rows, { eyes: marked([1, 2, 1, 2], [4, 2, 4, 2]) });
  const [{ ways }] = whichSquares(made({ ...plain, plays: [flat('idle', [['......', ...rows.toSpliced(4, 1)]])], picks: { idle: [playId(1)] } }).design);
  assert.equal(new Set(ways.map(its => [...new Set(its.flatMap(those => (those ? those.map(({ r }) => r) : [])))].sort((a, b) => a - b).join())).size, 4);
});

test('nothing is said twice: a skin with nothing painted is as without animations, and one that is painted is worked out once', () => {
  const plain = dressed(person, ({ key, choose }) => { if (key === 'front') choose('R', '#aa0000'); }), hop = begun(plain, 'hop', 'idle', 'front');
  assert.equal(made(hop).design.skins[ID], made(plain).design.skins[ID]);
  const source = begun(dressed(person, inSocks), 'hop', 'idle', 'front'), { design } = made(source), keys = Object.keys(design.skins[ID].ink.drawings).filter(key => isPicture(key.split('.')[1] ?? ''));
  assert.equal(keys.length, new Set(playOf(design).steps.map(([look]) => look)).size);
  assert.equal(made({ ...source }).design.skins[ID], design.skins[ID]);
  // Somebody goes on painting another skin: neither this one nor the pictures are worked out again.
  const two = dressed(source, inSocks, skinId(2)), [, other] = two.skins, both = made(two).design, next = made(replaceSkin(two, { ...other, inks: Object.fromEntries(Object.keys(other.inks).map(ch => [ch, '#123456'])) })).design;
  assert.notDeepEqual(next.skins[skinId(2)], both.skins[skinId(2)]);
  assert.equal(next.skins[ID], both.skins[ID]);
  assert.equal(next.body, both.body);
});

test('its file is read again as it was written, and without its animations nothing of them is left in a skin', () => {
  const source = begun(dressed(person, inSocks), 'hop', 'idle', 'front'), { design } = made(source), checked = cleanDesign(design);
  assert.deepEqual(checked.notes, []);
  assert.deepEqual(checked.design, design);
  const { design: again } = readMade(writeMade({ design: { id: 'my-000000007777', ...design }, source }), { source: true });
  assert.deepEqual(again.skins, design.skins);
  assert.deepEqual(withoutPlays(design), made(dressed(person, inSocks)).design);
  assert.deepEqual(made(removePlay(source, playId(1))).design, made(dressed(person, inSocks)).design);
});

test('one of ours in a skin somebody colored, the same way', () => {
  const ours = read('../companions/ghost/design.json'), it = openColoring(ours, { id: ID, name: 'Mine' }), { key, on } = it.drawings()[0];
  it.paint(key, on.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && ch !== ' ' && (c + r) % 3 === 0 ? [[c, r]] : []))), NOSE);
  const figure = standingFigure(ours, 'front'), { art, colors, follows } = figure, w = art[0].length, frame = [Array(3).fill('.'.repeat(w)), art].flat(), up = by => [...frame.slice(by), ...Array(by).fill('.'.repeat(w))];
  const { design: laid, left } = layPlays(frozen(ours), [flat('idle', [up(0), up(2)])], { colors, follows }), { skin } = fitSkin(it.result(), ours), design = { ...laid, skins: { ...laid.skins, [ID]: frozen(skin) } }, whole = { ...design, skins: { ...design.skins, [ID]: paintPictures(design, ID) } };
  assert.deepEqual(left, []);
  const rest = shown(whole, ID, 'front'), pictureOf = i => shown(whole, ID, 'front', playOf(whole), i);
  assert.ok(count(rest, NOSE) > 20);
  assert.deepEqual([0, 1].map(i => count(pictureOf(i), NOSE)), [count(rest, NOSE), count(rest, NOSE)]);
  assert.deepEqual(differing(pictureOf(1), moved(rest, [0, -2])), []);
  assert.equal(paintPictures({ ...ours, skins: { [ID]: skin } }, ID), skin, 'without animations it stays as it is');
});

// ---------- by chance ----------

// A companion with two skins, and an animation of whole figures up to two columns and three rows from where it stands, up to three squares of
// each in a color of their own.
function example(seed) {
  const random = randomFrom(seedOf(`paint ${seed}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), source = (seed % 2 ? anySource : anyWalker)(seed), { design } = made(source);
  const view = random() < 0.5 ? 'front' : 'side', stands = design && standingFigure(design, view, { colors: source.colors });
  if (!stands || Object.keys(stands.colors).length > 60) return null;
  const w = stands.art[0].length + 4, h = stands.art.length + 3, colors = { ...source.colors, ...stands.colors }, fresh = [...PAINT_LETTERS].find(ch => !Object.hasOwn(colors, ch));
  if (w > 48 || h > 48) return null;
  colors[fresh] = ANEW;
  const moves = Array.from({ length: whole(1, 4) }, () => ({ by: [whole(-2, 2), whole(-3, 0)], over: Array.from({ length: whole(0, 3) }, () => random()) }));
  const arts = moves.map(one => {
    const cells = Array.from({ length: h }, () => Array(w).fill('.')), all = [];
    stands.art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') { const at = [c + 2 + one.by[0], r + 3 + one.by[1]]; cells[at[1]][at[0]] = ch; all.push(at); } }));
    one.anew = one.over.map(n => all[Math.floor(n * all.length)]);
    for (const [c, r] of one.anew) cells[r][c] = fresh;
    return cells.map(row => row.join(''));
  });
  const play = flat('idle', arts, { view }), follows = Object.fromEntries(Object.entries(stands.follows).filter(([, to]) => Object.hasOwn(source.colors, to) || LIMBS.includes(to)));
  const next = { ...source, colors, ...(Object.keys(follows).length && { follows }), plays: [play], picks: { ...source.picks, idle: [play.id] }, skins: [1, 2].map(n => coloredFor(source, seed * 2 + n, { id: skinId(n) })) };
  return same(cleanSource(next), next) ? { source: next, view, moves, frame: [w, h] } : null;
}

// Whether its body and its eyes were found where they are in a picture, and nothing was painted anew on one of its limbs.
function isClear(design, view, { moves, frame: [w, h] }, i) {
  const { by, anew } = moves[i], { pictures } = howLaid(design), { steps } = design.plays[0], { lies, eyes } = pictures.find(({ name }) => name === steps[i][0]), figure = figureOf(design, view), { eyes: _, ...limbs } = figure.parts;
  const isThere = way => !!way && String(way) === String(by), onLimb = ([c, r]) => Object.values(limbs).flat(2).some(q => q.c + by[0] === c - Math.floor(w / 2) && q.r + by[1] === r - h + 1 + figure.lowest);
  return isThere(lies?.head) && isThere(lies?.body) && (!eyes || isThere(eyes)) && !anew.some(onLimb);
}

test('companions, skins and animations by chance: every square has the paint of the one it is at rest, and no other changes', t => {
  // Nobody can say everything about a drawing of a few squares by chance: the body can be taken for having gone somewhere else, or its eyes
  // (that is lay-plays.js), and of an arm, a leg or something that hangs a new square can make another one. Those are counted. Everywhere else nothing is wrong.
  let seen = 0, painted = 0, pictures = 0, unclear = 0;
  for (let seed = SEED; seed < SEED + RUNS; seed++) {
    const one = example(seed), { design, notes } = one ? made(one.source) : {};
    if (!design?.plays) continue;
    seen++;
    const { view, moves, frame: [w, h] } = one, { lowest } = figureOf(design, view);
    assert.deepEqual(cleanDesign(design), { design, notes: [] }, `SEED=${seed}`);
    for (const key of ['original', skinId(1), skinId(2)]) {
      const rest = shown(design, key, view);
      moves.forEach(({ by, anew }, i) => {
        const should = moved(rest, by);
        for (const [c, r] of anew) should.set(`${c - Math.floor(w / 2)},${r - h + 1 + lowest}`, ANEW);
        const wrong = differing(shown(design, key, view, design.plays[0], i), should);
        pictures++;
        if (wrong.length && !isClear(design, view, one, i)) unclear++; else assert.deepEqual(wrong, [], `SEED=${seed} RUNS=1, ${key}, picture ${i}, ${notes}`);
      });
      if (Object.keys(design.skins[key]?.ink.drawings ?? {}).some(name => isPicture(name.split('.')[1] ?? ''))) painted++;
    }
  }
  t.diagnostic(`${seen} companions, ${pictures} pictures in a skin or none, ${unclear} of them with something else than where it came from`);
  assert.ok(seen > RUNS / 2 && painted > RUNS / 2, `${seen} companions, ${painted} skins with paint on pictures`);
  assert.ok(unclear < pictures * 0.02, `${unclear} of ${pictures} pictures`);
});

test('a usual companion with four skins and three animations of six pictures stays far from a full file', t => {
  const round = Array.from({ length: 20 }, (_, r) => Array.from({ length: 20 }, (_, c) => { const [x, y] = [(c + 0.5) / 10 - 1, (r + 0.5) / 10 - 1]; return x * x + y * y > 1 ? '.' : y > 0.35 ? 'W' : 'B'; }).join(''));
  const plain = drawing(round, { colors: { B: '#3db4f5', W: '#ffffff' } }), stands = standingFigure(bare(plain), 'front', { colors: plain.colors }).art, up = by => [...stands.slice(by), ...Array(by).fill('.'.repeat(20))];
  const plays = [1, 2, 3].map(n => flat('idle', Array.from({ length: 6 }, (_, i) => up((i + n) % 5).map((row, r) => (r === i ? row.replace(/[BW]/, 'X') : row))), { n })), colored = [1, 2, 3, 4].reduce((source, n) => dressed(source, inSocks, skinId(n)) && addSkin(source, coloredFor(plain, n)), plain);
  const source = cleanSource({ ...colored, colors: { ...colored.colors, X: ANEW }, follows: { B: 'B', W: 'W' }, plays, picks: { idle: plays.map(({ id }) => id) } }), { design, plays: notes } = made(source), size = bytesIn(writeMade({ design: { id: 'my-000000007777', ...design }, source }));
  assert.deepEqual(notes, []);
  t.diagnostic(`${size} bytes`);
  assert.ok(size < LIMITS.file / 3, `${size} bytes`);
});
