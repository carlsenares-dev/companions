// Animations a person made for companions of ours, asked from outside: only what the head comments of engine/own-play.js,
// engine/lay-plays.js ("each") and runtime/own.js promise. What comes out is always drawn, and compared square by square with
// what the person's file shows, or with the companion as it stands there. How often it plays and rests is counted here once more,
// on the drawn squares.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { design as ours } from './live-runtime.mjs';
import { ability } from '../engine/abilities.js';
import { limbColors } from '../engine/arms.js';
import { mainOf, standsAtRest, underLimb } from '../engine/at-rest.js';
import { asDrawing } from '../engine/block.js';
import { likeness } from '../engine/carry.js';
import { airborne } from '../engine/catalog.js';
import { LIMITS, PAINT_LETTERS } from '../engine/design-check.js';
import { layPlays } from '../engine/lay-plays.js';
import { cleanAnimation } from '../engine/own-file.js';
import { fitPlay, layOwn, restsIn } from '../engine/own-play.js';
import { fitSkin } from '../engine/own-skin.js';
import { colorOf } from '../engine/pixels.js';
import { playName, plays, shapeIn } from '../engine/play-pictures.js';
import { withPlays } from '../engine/plays.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor, skinsFor } from '../engine/skins.js';
import { standingFigure } from '../engine/standing.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { effective, pushedOut } from '../runtime/own.js';
import { leaningOf, madeId, madeOf, momentsOf, paintedOf, sixOf } from './lib/our-plays.mjs';

const catalogue = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url)));
const VIEWS = ['front', 'side'], MOMENTS = ['walk', 'fly', 'sleep', 'attack'], REASONS = ['redrawn', 'kind', 'size', 'empty', 'room'];
const idsOf = list => list.map(({ id }) => id), byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const copy = value => structuredClone(value);
function frozen(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(frozen); }
  return value;
}
// A list of what went wrong, so that one run says all of it.
const none = (list, says) => assert.equal(list.length, 0, `${says} (${list.length}): ${list.slice(0, 12).join(' | ')}`);

// ---------- what is seen ----------
// Squares as in engine/rig.js: "column,row" -> color, a see-through one as if it were solid.
const at = (c, r) => `${c},${r}`, solid = color => color.slice(0, 7).toLowerCase(), isSeen = color => color.length === 7 || !color.endsWith('00');
// (Clock hands and what flickers move over a picture too: they are no part of it.)
const calm = ({ body, ...design }) => { const { hands, flicker, cycle, blink, ...rest } = body; return { ...design, body: rest }; };
function squares(rig, look) {
  const out = new Map(), put = (c, r, tag, ink) => { const color = colorOf(tag, c, r, 0, look, ink); if (isSeen(color)) out.set(at(c, r), solid(color)); };
  for (const { px, limb } of rig.layers) if (px) for (const [c, r, tag, ink] of px) put(c, r, tag, ink); else for (const [c, r, i] of underLimb(limb)) put(c, r, limb.px[i][2], limb.px[i][3]);
  return out;
}
// Picture i of an animation, on the companion in that skin. (extra: with what the skin only adds, which goes along.)
function picture(design, play, i, key = 'original', extra = true) {
  const look = lookFor(design, key), worn = calm(look.design || design);
  return squares(buildCompanion(worn, { view: play.view, face: 1, eyes: 'center', eyeColors: look.eyes, armL: 'side', armR: 'side', legs: 'stand', pace: 0, extra: extra ? look.extra : undefined,
    outfit: { head: 'none', body: 'none' }, ...shapeIn(worn, play, i), variant: play.steps[i][0] }, 0), look);
}
// (A block, Clawd's body, stands there as the block it is, not as the drawing there is of one.)
function rigAtRest(design, view, key = 'original', extra = true) {
  const look = lookFor(design, key), worn = look.design || design, { design: still, pose } = standsAtRest(worn, view);
  return [buildCompanion(worn.body.kind === 'block' ? worn : still, { ...pose, eyeColors: look.eyes, extra: extra ? look.extra : undefined }, 0), look];
}
const standing = (design, view, key) => squares(...rigAtRest(design, view, key));
// Its lowest row at rest, where every picture ends. (Kept with the design, since each picture asks.)
const lowest = new WeakMap();
function lowestRow(design, view, key) {
  if (!lowest.has(design)) lowest.set(design, new Map());
  const known = lowest.get(design), which = `${view} ${key}`;
  if (!known.has(which)) known.set(which, Math.max(...[...squares(...rigAtRest(design, view, key, false)).keys()].map(place => Number(place.split(',')[1]))));
  return known.get(which);
}
// What the file shows in that picture: each square in today's color of the letter or limb it follows, else in the file's own.
function told({ colors, follows, play }, i, design, key = 'original') {
  const look = lookFor(design, key), { body } = asDrawing(look.design || design), has = { ...body.palette, ...limbColors(body) }, { art } = play.pictures[i];
  const left = -Math.floor(art[0].length / 2), top = lowestRow(design, play.view, key) - art.length + 1, out = new Map();
  art.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    const color = Object.hasOwn(has, follows[ch] ?? '') ? colorOf('@' + follows[ch], left + c, top + r, 0, look) : colors[ch];
    if (isSeen(color)) out.set(at(left + c, top + r), solid(color));
  }));
  return out;
}
function differences(seen, expected) {
  const out = [];
  for (const place of new Set([...seen.keys(), ...expected.keys()])) if (seen.get(place) !== expected.get(place)) out.push(`${place}: ${seen.get(place) ?? 'nothing'}, not ${expected.get(place) ?? 'nothing'}`);
  return out;
}
// All pictures of these files that aren't, square by square, what the file shows. (Those that rest or were left out are asked for elsewhere.)
function wrong(design, files, key) {
  return (design.plays || []).flatMap(play => {
    const file = files.find(one => one.play.id === play.id);
    return play.steps.flatMap((_, i) => { const off = differences(picture(design, play, i, key), told(file, i, design, key)); return off.length ? [`${design.id} ${play.as} ${play.view} ${key ?? ''} picture ${i}: ${off.length} squares, ${off[0]}`] : []; });
  });
}

// ---------- companions and files of the tests' own ----------
const PAPER = { A: '#637484', B: '#c25521', C: '#215fc2', D: '#3e9b65', E: '#d8c14a' };
const sheet = (w, h, ch = 'A') => Array(h).fill(ch.repeat(w));
const withSquares = (art, places, ch) => art.map((row, r) => [...row].map((was, c) => (places.some(([x, y]) => x === c && y === r) ? ch : was)).join(''));
const paper = (art = sheet(10, 6), body = {}, more = {}) => ({ id: 'paper', name: 'Paper', ...more,
  body: { kind: 'art', art, palette: { ...PAPER }, eyes: { style: 'none', at: [] }, arms: { style: 'none' }, legs: { cols: [], length: 0 }, ...body } });

// A file of pictures made on `design` as it is drawn now. arts: rows of letters of `colors`.
function fileOf(design, arts, { n = 1, as = 'idle', view = 'front', name = `Mine ${n}`, colors = { ...design.body.palette }, follows = {}, ...numbers } = {}) {
  const { body } = asDrawing(design), on = { view, palette: { ...body.palette, ...limbColors(body) }, art: mainOf(design, view).map(row => row.replaceAll(' ', '.')) };
  const least = { walk: { stride: 8 }, idle: { times: 1 }, attack: { hit: 0 } }[as];
  const got = cleanAnimation({ for: design.id, colors, follows, on, play: { id: madeId(n), name, as, view, ...least, ...numbers, pictures: arts.map((art, i) => ({ art, ms: 100 + i })) } });
  assert.ok(got && !got.left, `a clean file for ${design.id}, ${as}`);
  return frozen({ colors: got.colors, follows: got.follows, on: got.on, play: got.play });
}
const nowAndThen = (id, ...ns) => Object.fromEntries(ns.map(n => [`${id}.${madeId(n)}`, false]));
const picked = files => Object.fromEntries(files.filter(({ play }) => !['idle', 'dance'].includes(play.as)).map(({ play }) => [play.as, play.id]));

// By chance, but the same every time: a file from the companion as it stands, with colors of its own, squares painted anew, letters
// that follow nothing, more room around it, one to six pictures.
const COLORS = ['#12ab34', '#ff8800', '#0b2b3f', '#e05a5a', '#77ddcc', '#2a2140', '#ffffff', '#000000', '#c7b6f2', '#808080', '#fefe33', '#5b1f6e'];
function byChance(random, design, n, { as, view } = {}) {
  const pick = list => list[Math.floor(random() * list.length)], yes = chance => random() < chance;
  as ??= pick(['idle', 'idle', 'dance', 'sleep', 'attack', airborne(design) ? 'fly' : 'walk']);
  view ??= mainOf(design, 'side') && yes(0.4) ? 'side' : 'front';
  const figure = standingFigure(design, view), colors = { ...figure.colors }, follows = { ...figure.follows };
  let { art } = figure;
  if (as === 'fly') {                                          // (as large as the main drawing: what reaches out of it goes)
    const main = mainOf(design, view), side = (art[0].length - main[0].length) / 2;
    art = side >= 0 ? art.map(row => row.slice(side, side + main[0].length)) : art.map(row => '.'.repeat(-side) + row + '.'.repeat(-side));
    art = art.length >= main.length ? art.slice(0, main.length) : [...Array(main.length - art.length).fill('.'.repeat(main[0].length)), ...art];
  } else {
    const wide = Math.min(pick([0, 0, 1, 3]), Math.floor((48 - art[0].length) / 2)), high = Math.min(pick([0, 0, 1, 4]), 48 - art.length);
    art = [...Array(high).fill('.'.repeat(art[0].length)), ...art].map(row => '.'.repeat(wide) + row + '.'.repeat(wide));
  }
  for (const ch of Object.keys(follows)) if (yes(0.2)) { delete follows[ch]; if (yes(0.7)) colors[ch] = pick(COLORS); }
  const fresh = [...PAINT_LETTERS].filter(ch => !Object.hasOwn(colors, ch)).slice(0, pick([0, 1, 1, 4]));
  for (const ch of fresh) if (Object.keys(colors).length < 32) colors[ch] = pick(COLORS);
  const letters = Object.keys(colors), count = pick(as === 'walk' || as === 'fly' ? [2, 2, 4] : [1, 1, 2, 3, 6]);
  const arts = Array.from({ length: count }, () => {
    let one = art;
    for (let i = pick([0, 2, 5, 12]); i > 0; i--) one = withSquares(one, [[Math.floor(random() * art[0].length), Math.floor(random() * art.length)]], pick([...letters, '.']));
    return one;
  });
  return fileOf(design, arts, { n, as, view, colors, follows, ...(as === 'attack' && { hit: count - 1 }), ...(yes(0.3) && count > 1 && { back: true }) });
}

// ---------- it plays, and shows what the file shows ----------

test('each companion of ours plays an animation for every moment it can have, square by square as its file has it', () => {
  const bad = [];
  let seen = 0;
  for (const id of catalogue) {
    const design = frozen(ours(id));
    for (const file of Object.values(momentsOf(design))) {
      const fit = fitPlay(frozen(file), design), { design: laid, left } = layOwn(design, [file]);
      if (fit.why !== null || left.length) { bad.push(`${id} ${file.play.as}: ${fit.why} ${left[0]?.why}`); continue; }
      const [play] = laid.plays;
      if (!isDeepStrictEqual([fit.play, fit.colors, fit.follows], [file.play, file.colors, file.follows])) bad.push(`${id} ${file.play.as}: another file`);
      if (laid.plays.length !== 1 || play.id !== file.play.id || play.as !== file.play.as || play.view !== file.play.view || play.steps.length !== file.play.pictures.length) bad.push(`${id} ${file.play.as}: another animation`);
      if (play.steps.some(([, ms], i) => ms !== file.play.pictures[i].ms)) bad.push(`${id} ${file.play.as}: another time`);
      bad.push(...wrong(laid, [file]));
      seen++;
    }
  }
  none(bad, 'not as in the file');
  assert.ok(seen > 500, `${seen} animations`);
});

test('with its main drawing changed bit by bit it plays as long as 0.8 of it is still there, and else not at all', () => {
  const bad = [], counts = { plays: 0, rests: 0, near: 0 };
  for (const id of ['bit', 'duck', 'medusa', 'jellyfish', 'cat', 'clippy', 'santa', 'rgb', 'obsidian', 'spider']) for (const view of VIEWS) {
    const random = randomFrom(seedOf(`${id} ${view}`)), before = ours(id), file = madeOf(before, 'still', 'idle', { view });
    if (!file) continue;
    for (let step = 0; step < 24; step++) {
      const design = ours(id), drawing = view === 'side' ? design.body.side : design.body, letters = Object.keys(design.body.palette).filter(ch => ch.length === 1);
      for (let i = 0; i < step * step / 4 * drawing.art.length / 16; i++) drawing.art = withSquares(drawing.art, [[Math.floor(random() * drawing.art[0].length), Math.floor(random() * drawing.art.length)]], letters[Math.floor(random() * letters.length)]);
      const share = likeness(file.on.art, mainOf(design, view)), fit = fitPlay(file, design), { design: laid, left } = layOwn(design, [file]), says = `${id} ${view}, ${share.toFixed(3)} of it`;
      if (Math.abs(share - 0.8) < 0.02) counts.near++;
      if (share >= 0.8) { counts.plays++; if (fit.why !== null || left.some(({ why }) => why === 'redrawn')) bad.push(`${says}: rests`); }
      else { counts.rests++; if (fit.why !== 'redrawn' || laid !== design || !isDeepStrictEqual(left, [{ id: file.play.id, why: 'redrawn' }])) bad.push(`${says}: ${fit.why}, ${JSON.stringify(left)}`); }
    }
  }
  none(bad, 'at the border');
  assert.ok(counts.plays > 100 && counts.rests > 50 && counts.near > 5, JSON.stringify(counts));
});

// Ten rows, each with letters of its own, so that every square is found where it is and nowhere else.
const STRIPES = ['ABCDEABCDE', 'BBAACCDDEE', 'CDECDEABAB', 'DDDEEEAAAB', 'EAEAEBCBCD', 'AACCEEBBDD', 'BDACEBDACE', 'CCCCADDDDB', 'DBDBECECAA', 'EDCBAABCDE'];
test('exactly 0.8 of the main drawing is enough, one square less is not', () => {
  const file = fileOf(paper(STRIPES), [STRIPES]), eight = STRIPES.slice(0, 8), less = withSquares(eight, [[0, 0]], '.');
  assert.equal(likeness(STRIPES, eight), 0.8);
  assert.ok(likeness(STRIPES, less) < 0.8);
  assert.equal(fitPlay(file, paper(eight)).why, null);
  assert.deepEqual(layOwn(paper(eight), [file]).left, []);
  assert.equal(fitPlay(file, paper(less)).why, 'redrawn');
  assert.deepEqual(layOwn(paper(less), [file]).left, [{ id: madeId(1), why: 'redrawn' }]);
});

test('of one that was drawn anew nothing is in the design, whatever else plays, and only the view it is drawn in counts', () => {
  const design = ours('bit'), letters = Object.keys(design.body.palette).filter(ch => ch.length === 1);
  const all = Object.values(momentsOf(design)), front = madeOf(design, 'still', 'idle', { n: 8 }), side = madeOf(design, 'still', 'idle', { view: 'side', n: 9 });
  design.body.art = design.body.art.map((row, r) => row.replace(/[^. ]/g, (_, c) => letters[(c * 7 + r * 3) % letters.length]));
  assert.ok(likeness(front.on.art, design.body.art) < 0.8);
  const files = [...all, front, side], stay = files.filter(({ on }) => on.view === 'side'), { design: laid, left } = layOwn(design, files);
  assert.deepEqual(left, files.filter(file => !stay.includes(file)).map(({ play }) => ({ id: play.id, why: 'redrawn' })));
  assert.deepEqual(laid, layOwn(design, stay).design);
  assert.deepEqual(idsOf(laid.plays), stay.map(({ play }) => play.id));
  assert.equal(JSON.stringify(laid).includes(front.play.id), false);
  const { design: running, rests } = effective(design, { animations: files, plays: picked(files) });
  assert.deepEqual(rests, left);
  for (const { id } of left) assert.equal(JSON.stringify(running).includes(id), false, 'nor in the one that runs');
});

// ---------- colors ----------

test('the same letter in two files is two colors, and each file keeps its own', () => {
  const design = paper(), arts = [withSquares(sheet(10, 6, 'X'), [[0, 0]], 'Y')], palette = { ...PAPER };
  const one = fileOf(design, arts, { n: 1, colors: { X: '#112233', Y: '#445566' } }), two = fileOf(design, arts, { n: 2, colors: { X: '#aa3300', Y: '#112233' } });
  const three = fileOf(design, arts, { n: 3, colors: { X: '#112233', Y: '#c25521' }, follows: { X: 'C', Y: 'B' } }), four = fileOf(design, arts, { n: 4, colors: palette, follows: { X: 'B' } , ...{ colors: { ...palette, X: '#777777', Y: '#888888' } } });
  for (const files of [[one, two, three, four], [four, three, two, one]]) {
    const { design: laid, left } = layOwn(design, files);
    assert.deepEqual(left, []);
    none(wrong(laid, files), 'colors');
    const seen = Object.fromEntries(laid.plays.map(play => [play.id, [...new Set(picture(laid, play, 0).values())].sort()]));
    assert.deepEqual(seen, { [madeId(1)]: ['#112233', '#445566'], [madeId(2)]: ['#112233', '#aa3300'], [madeId(3)]: ['#215fc2', '#c25521'], [madeId(4)]: ['#888888', '#c25521'] });
  }
});

test('a letter of ours that has another color today shows that one, a letter that is gone the color it had', () => {
  const bad = [];
  for (const id of ['bit', 'cat', 'medusa', 'duck', 'spark', 'santa', 'zeus', 'octopus']) {
    const before = ours(id), files = Object.values(momentsOf(before)), today = ours(id), { palette } = today.body;
    const counts = {};
    for (const ch of today.body.art.join('')) if (ch !== '.' && ch !== ' ') counts[ch] = (counts[ch] || 0) + 1;
    const [most, next, ...rest] = Object.keys(counts).sort((a, b) => counts[b] - counts[a]), few = rest.at(-1);
    palette[most] = '#13579b'; palette[next] = '#c0ffee';
    if (few && !(today.body.eyes.closed && Object.hasOwn(today.body.eyes.closed, few))) {        // (gone: its squares are drawn in another one today)
      const swap = value => (Array.isArray(value) ? value.map(swap) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, key === 'art' ? one.map?.(row => row.replaceAll(few, most)) ?? one : swap(one)])) : value);
      today.body = swap(today.body);
      delete today.body.palette[few];
    }
    const { design: laid, left } = layOwn(today, files);
    if (left.some(({ why }) => why !== 'redrawn')) bad.push(`${id}: ${JSON.stringify(left)}`);
    bad.push(...wrong(laid, files));
    for (const play of laid.plays ?? []) if (![...picture(laid, play, 0).values()].includes('#13579b')) bad.push(`${id} ${play.as}: nothing in the new color`);
  }
  none(bad, 'colors');
});

test('limbs go along with the color those have today, and without such limbs with the one from the file', () => {
  const limbs = { arms: { style: 'block', row: 2, width: 2, length: 2, color: '#b02020', hand: '#ffd0a0' }, legs: { cols: [1, 8], length: 2, color: '#143257' } };
  const design = paper(sheet(10, 6), limbs), figure = standingFigure(design, 'front'), names = Object.values(figure.follows);
  assert.ok(names.includes('arms') && names.includes('legs'), names.join());
  const file = fileOf(design, [figure.art], { colors: figure.colors, follows: figure.follows }), show = today => { const { design: laid, left } = layOwn(today, [file]); assert.deepEqual(left, []); none(wrong(laid, [file]), 'colors'); return new Set(picture(laid, laid.plays[0], 0).values()); };
  assert.deepEqual([...show(design)].sort(), [...new Set(Object.values(figure.colors))].sort());
  const other = paper(sheet(10, 6), { arms: { ...limbs.arms, color: '#00aa55' }, legs: { ...limbs.legs, color: '#5500aa' } }), colors = show(other);
  assert.ok(colors.has('#00aa55') && colors.has('#5500aa') && !colors.has('#b02020') && !colors.has('#143257'), [...colors].join());
  const bare = show(paper());
  assert.ok(bare.has('#b02020') && bare.has('#143257'), [...bare].join());
});

// Of a picture in a skin: the squares that follow a letter or limb of ours and haven't the color that has there. (Not those of an eye
// or in its color, since the engine draws its eyes itself, and without what the skin adds on top.) Clawd is a block, whose first and
// last row are lighter and darker in some skins. In a picture those are the first and the last row that is half as wide as its widest.
function edgeIn({ follows }, art, { edged, ...body }) {
  const limbs = Object.keys(limbColors(body)), wide = art.map(row => [...row].filter(ch => ch !== '.' && !limbs.includes(follows[ch])).length), rows = wide.flatMap((n, r) => (n && n >= Math.max(...wide) / 2 ? [r] : []));
  return r => (!edged ? '' : r === rows[0] ? '^' : r === rows.at(-1) ? '_' : '');
}
function strayed(design, file, play, i, key) {
  const look = lookFor(design, key), { body } = asDrawing(look.design || design), has = { ...body.palette, ...limbColors(body) }, eye = new Set(Object.keys(body.eyes?.closed || {})), inEye = Object.values(design.body.eyes || {}).filter(one => typeof one === 'string').map(solid);
  const seen = picture(design, play, i, key, false), all = told(file, i, design, key), { colors } = file, { art } = file.play.pictures[i], left = -Math.floor(art[0].length / 2), off = [];
  const top = lowestRow(design, play.view, key) - art.length + 1, edge = edgeIn(file, art, body);
  art.forEach((row, r) => [...row].forEach((ch, c) => {
    const its = file.follows[ch], place = at(left + c, top + r), color = edge(r) && its === 'B' ? solid(colorOf(`@${edge(r)}B`, left + c, top + r, 0, look)) : all.get(place);
    if (its && Object.hasOwn(has, its) && !eye.has(its) && !inEye.includes(colors[ch]) && all.has(place) && seen.get(place) !== color) off.push(`${its} at ${place}: ${seen.get(place)}, not ${color}`);
  }));
  return off.length ? [`${design.id} ${play.as} in ${key}, picture ${i}: ${off.length} squares, ${off[0]}`] : [];
}

test('a letter that a skin colors has that color in the pictures too, and so has a limb, whichever file it comes from', () => {
  const bad = [];
  let shown = 0;
  for (const id of catalogue) {
    const design = ours(id), files = Object.values(momentsOf(design));
    if (!files.length) continue;
    const { design: laid } = layOwn(design, files);
    for (const key of skinsFor(design)) for (const play of laid.plays) if (!play.notIn?.includes(key)) { bad.push(...strayed(laid, files.find(file => file.play.id === play.id), play, 0, key)); shown++; }
  }
  none(bad, 'not in the color of the skin');
  assert.ok(shown > 5000, `${shown} looked at`);
});

test('sixteen files at once, with any colors of their own: each that plays shows its own, in our colors and in skins', () => {
  const bad = [], random = randomFrom(seedOf('sixteen')), why = {};
  let shown = 0, most = 0;
  for (const id of ['bit', 'paper', 'terminal', 'spark', 'notion', 'gopher', 'tux', 'word', 'cat', 'zeus', 'jellyfish', 'santa', 'medusa', 'cursor', 'android', 'robot', 'clawd']) for (let round = 0; round < 3; round++) {
    const design = frozen(id === 'paper' ? paper(sheet(16, 10), { arms: { row: 3, width: 2, length: 3, color: '#b02020' }, legs: { cols: [3, 12], length: 2, color: '#143257' } }) : ours(id));
    const files = Array.from({ length: 16 }, (_, n) => byChance(random, design, n + 1)), { design: laid, left } = layOwn(design, files);
    bad.push(...wrong(laid, files));
    for (const play of laid.plays ?? []) for (const key of ['red', 'white', 'black', ...Object.keys(design.skins || {})]) if (skinsFor(design).includes(key) && !play.notIn?.includes(key)) bad.push(...strayed(laid, files.find(file => file.play.id === play.id), play, play.steps.length - 1, key));
    if ((laid.plays?.length ?? 0) + left.length !== 16) bad.push(`${id}: ${laid.plays?.length} play and ${left.length} rest`);
    for (const { why: is } of left) why[is] = (why[is] || 0) + 1;
    shown += laid.plays?.length ?? 0; most = Math.max(most, laid.plays?.length ?? 0);
  }
  none(bad, 'colors');
  assert.deepEqual(Object.keys(why), ['room'], JSON.stringify(why));
  assert.ok(shown > 300 && most > 11, `${shown} play, up to ${most} at once`);
});

// Skins with paint on every third square for which on(letter, design) is true, from the original look and from two of ours that
// lie still: where a picture of the companion as it stands isn't what stands there. One square more than without paint is let go.
function paintLost(on) {
  const bad = [];
  let shown = 0;
  for (const id of catalogue) {
    const design = ours(id), animations = VIEWS.map((view, i) => madeOf(design, 'still', 'idle', { view, n: i + 1 })).filter(Boolean), rests = new Set(VIEWS.flatMap(view => restsIn(design, view)));
    if (!animations.length) continue;
    const from = Object.keys(design.skins || {}).filter(key => design.skins[key].label && !rests.has(key) && !lookFor(design, key).fx).slice(0, 2);
    const skins = [undefined, ...from].map((key, i) => paintedOf(design, 20 + i, { from: key, color: '#fe12dc', every: (c, r, ch) => (c + r) % 3 === 0 && on(ch, design) }));
    const { design: laid, gone } = effective(design, { skins, animations });
    if (gone.length) bad.push(`${id}: ${gone} gone`);
    for (const play of laid.plays) for (const { id: key, from } of skins) {
      const rest = standing(laid, play.view, key), off = differences(picture(laid, play, 0, key), rest), before = differences(picture(laid, play, 0, from), standing(laid, play.view, from)).length;
      if (![...rest.values()].includes('#fe12dc')) continue;
      shown++;
      if (off.length > before + 1) bad.push(`${id} ${play.view} from ${from}: ${off.length} squares (${before} without paint), ${off[0]}`);
    }
  }
  return { bad, shown };
}
// The letters of an eye that is in the drawing, on a companion that has eyes of the engine's in it.
const roundAnEye = (ch, { body: { eyes = {} } }) => eyes.style !== 'none' && Object.hasOwn(eyes.closed || {}, ch);
test('what a person painted in a skin of their own is on the pictures too', () => {
  const { bad, shown } = paintLost((ch, design) => !roundAnEye(ch, design));
  none(bad, 'paint');
  assert.ok(shown > 300, `${shown} with paint`);
});
test('and also on the white of its eyes', () => {
  const { bad, shown } = paintLost(roundAnEye);
  none(bad, 'paint');
  assert.ok(shown > 20, `${shown} with paint`);
});

// ---------- where it rests in our skins ----------

// Counted here once more, on the drawn squares: what each is ("@A" the letter A, "@arms" a limb, in any shade; an eye of the
// engine's whatever its color). all: also with what the skin only adds.
function whats(design, view, key, all = true) {
  const [{ layers }, look] = rigAtRest(design, view, key, all), out = new Map(), put = (c, r, tag) => { if (isSeen(colorOf(tag, c, r, 0, look))) out.set(at(c, r), tag[0] === '@' ? tag.replace(/^@[\^_~+]/, '@') : 'eye'); };
  for (const { px, limb } of layers) if (px) for (const [c, r, tag] of px) put(c, r, tag); else for (const [c, r, i] of underLimb(limb)) put(c, r, limb.px[i][2]);
  return out;
}
function shouldRest(design, view) {
  const own = whats(design, view, 'original');
  return Object.keys(design.skins || {}).filter(key => {
    const full = whats(design, view, key), bare = whats(design, view, key, false), come = [...bare.keys()].filter(place => !own.has(place)).length, go = [...own.keys()].filter(place => !full.has(place)).length;
    const others = [...new Set([...own.keys(), ...full.keys()])].filter(place => own.get(place) !== full.get(place)).length;
    return others * 10 > own.size || come + go >= 6;
  });
}
test('it rests in the skins of ours in which more than a tenth of its squares are something else, or a thing of six squares comes or goes, and in no other', () => {
  const bad = [];
  let rest = 0, play = 0;
  for (const id of catalogue) for (const view of VIEWS) {
    const design = frozen(ours(id)), file = mainOf(design, view) && madeOf(design, 'still', 'idle', { view });
    if (!file) continue;
    const expected = shouldRest(design, view), found = restsIn(design, view), { notIn } = fitPlay(file, design), [laid] = layOwn(design, [file]).design.plays;
    if (!isDeepStrictEqual(found, expected)) bad.push(`${id} ${view}: ${found}, not ${expected}`);
    if (!isDeepStrictEqual(notIn, expected) || !isDeepStrictEqual(laid.notIn ?? [], expected)) bad.push(`${id} ${view}: ${notIn} and ${laid.notIn}, not ${expected}`);
    rest += expected.length; play += Object.keys(design.skins || {}).length - expected.length;
  }
  none(bad, 'rests');
  assert.ok(rest > 200 && play > 200, `${rest} and ${play}`);
});

test('exactly a tenth in other letters plays and one square more rests; five squares that come or go play, six rest', () => {
  const hundred = sheet(10, 10), firstOf = n => Array.from({ length: n }, (_, i) => [i % 10, Math.floor(i / 10)]), skin = (body, more = {}) => ({ label: 'Mine', body, ...more });
  // A row above its drawing that is empty in its own look, so a skin has room for more on its head.
  const art = [...sheet(20, 1, '.'), ...sheet(20, 10)], add = n => withSquares(art, firstOf(n).map(([c]) => [c, 0]), 'A'), away = n => withSquares(art, Array.from({ length: n }, (_, i) => [i, 1]), '.');
  const cases = [
    ['ten of a hundred in another letter', paper(hundred), { art: withSquares(hundred, firstOf(10), 'B') }, true],
    ['eleven of a hundred in another letter', paper(hundred), { art: withSquares(hundred, firstOf(11), 'B') }, false],
    ['nine of ninety-nine', paper(withSquares(hundred, [[9, 9]], '.')), { art: withSquares(withSquares(hundred, [[9, 9]], '.'), firstOf(9), 'B') }, true],
    ['ten of ninety-nine', paper(withSquares(hundred, [[9, 9]], '.')), { art: withSquares(withSquares(hundred, [[9, 9]], '.'), firstOf(10), 'B') }, false],
    ['five more on its head', paper(art), { art: add(5) }, true], ['six more on its head', paper(art), { art: add(6) }, false],
    ['five fewer', paper(art), { art: away(5) }, true], ['six fewer', paper(art), { art: away(6) }, false],
    ['three more and two fewer', paper(art), { art: withSquares(add(3), [[0, 5], [1, 5]], '.') }, true], ['three more and three fewer', paper(art), { art: withSquares(add(3), [[0, 5], [1, 5], [2, 5]], '.') }, false],
    ['only other colors', paper(hundred), {}, true, { colors: { A: '#ff0000' } }],
    ['ten that it only adds beside it', paper(hundred), undefined, true, { extra: { front: [[10, 0, sheet(1, 10, 'B')]] } }],
    ['eleven that it only adds beside it', paper(hundred), undefined, false, { extra: { front: [[10, 0, sheet(1, 10, 'B')], [-1, 0, ['B']]] } }],
    ['what it adds in the other view only', paper(hundred, { side: { art: hundred } }), undefined, true, { extra: { side: [[2, 2, sheet(5, 5, 'B')]] } }],
    ['three of thirty', paper(sheet(6, 5)), { art: withSquares(sheet(6, 5), firstOf(3), 'B') }, true], ['four of thirty', paper(sheet(6, 5)), { art: withSquares(sheet(6, 5), firstOf(4), 'B') }, false],
  ];
  for (const [says, base, body, plays, more] of cases) {
    const design = frozen({ ...base, skins: { mine: skin(body, more) } }), file = fileOf(design, [mainOf(design, 'front')]);
    assert.deepEqual(restsIn(design, 'front'), plays ? [] : ['mine'], says);
    assert.deepEqual(fitPlay(file, design).notIn, plays ? [] : ['mine'], says);
    assert.deepEqual(layOwn(design, [file]).design.plays[0].notIn ?? [], plays ? [] : ['mine'], says);
  }
});

test('limbs count as squares too, by which limb they are and not by their color', () => {
  const arms = { row: 1, width: 2, length: 3, color: '#b02020' }, base = paper(sheet(10, 6), { arms, legs: { cols: [1, 8], length: 2, color: '#143257' } });
  const rests = body => restsIn({ ...base, skins: { mine: { label: 'Mine', body } } }, 'front');
  assert.deepEqual(rests({ arms: { color: '#00aa55' } }), [], 'arms in another color');
  assert.deepEqual(rests({ legs: { color: '#00aa55' } }), [], 'legs in another color');
  assert.deepEqual(rests({ arms: { style: 'none' } }), [], 'without its arms, four squares');
  assert.deepEqual(rests({ legs: { cols: [1, 3, 6, 8] } }), [], 'with two legs more, four squares');
  assert.deepEqual(rests({ legs: { cols: [1, 3, 5, 6, 8] } }), ['mine'], 'with three legs more, six squares');
  assert.deepEqual(rests({ legs: { cols: [3, 6] } }), ['mine'], 'its legs somewhere else');
});

test('a skin somebody made from one it rests in is as that one: it rests there, and in one made from another it plays', () => {
  for (const [id, off, on] of [['capybara', 'yuzu', undefined], ['bit', 'jelly', undefined], ['spark', 'ember', 'moon'], ['snail', 'cottage', 'golden'], ['medusa', 'mosaic', 'statue']]) {
    const design = ours(id), file = madeOf(design, 'still', 'idle'), skins = [paintedOf(design, 21, { from: off }), paintedOf(design, 22, { from: on }), paintedOf(design, 23)];
    const { design: laid } = effective(design, { skins, animations: [file] }), [play] = laid.plays, now = key => plays({ design: laid, look: lookFor(laid, key) }, play);
    assert.deepEqual([off, ...idsOf(skins), 'original', 'red', 'gold'].map(now), [false, false, true, true, true, true, true], id);
    if (on) assert.equal(now(on), true, `${id} in ${on}`);
  }
});

// How far a picture of the companion as it stands may be from how it stands in a skin with drawings of its own: what the rule of a
// tenth lets through, no more. In all others the two are the same but for a square beside a turned limb.
test('in all other skins it plays, and shows the companion as it stands there', () => {
  const bad = [];
  let same = 0, all = 0;
  for (const id of catalogue) {
    const design = ours(id), files = VIEWS.map((view, i) => madeOf(design, 'still', 'idle', { view, n: i + 1 })).filter(Boolean);
    if (!files.length) continue;
    const { design: laid } = layOwn(design, files);
    for (const play of laid.plays) for (const key of skinsFor(design)) {
      const does = plays({ design: laid, look: lookFor(laid, key) }, play), rests = play.notIn?.includes(key) ?? false;
      if (does === rests) bad.push(`${id} ${play.view} in ${key}: ${does ? 'plays' : 'rests'}`);
      if (!does) continue;
      const rest = standing(laid, play.view, key), off = differences(picture(laid, play, 0, key), rest), { body, items, extra } = design.skins?.[key] ?? {};
      all++;
      if (!off.length) same++;
      if (off.length > (body || items || extra ? rest.size / 10 : Object.keys(asDrawing(design).body.palette).length > 32 ? rest.size / 4 : 1)) bad.push(`${id} ${play.view} in ${key}: ${off.length} of ${rest.size} squares, ${off[0]}`);
    }
  }
  none(bad, 'as it stands');
  assert.ok(all > 4000 && same / all > 0.95, `${same} of ${all}`);
});

// ---------- how many there is room for, and who goes first ----------

const orderOf = (id, files, { plays: picks = {}, does = {} } = {}) => {
  const its = as => files.filter(({ play }) => play.as === as).sort((a, b) => byId(a.play.id, b.play.id)), now = its('idle'), dances = its('dance'), on = ({ play }) => does[`${id}.${play.id}`] !== false, off = file => !on(file);
  return [...MOMENTS.flatMap(as => files.filter(({ play }) => play.as === as && play.id === picks[as])), ...now.filter(on), ...dances.filter(on), ...now.filter(off), ...dances.filter(off)];
};
// Paper with so many looks of its own that `room` more fit.
const roomFor = room => paper(sheet(10, 6), { variants: Object.fromEntries(Array.from({ length: LIMITS.looks - room }, (_, i) => [`look${i}`, { art: withSquares(sheet(10, 6), [[i % 10, Math.floor(i / 10)]], 'B') }])) });
const dots = (n, count) => Array.from({ length: count }, (_, i) => withSquares(sheet(10, 6), [[n % 10, Math.floor(n / 10)], [i, 5]], 'C'));

test('the last picture that has room plays, one more rests, and a smaller one after it still fits', () => {
  const design = frozen(roomFor(5)), make = (n, count) => fileOf(design, dots(n, count), { n }), file = [make(1, 3), make(2, 3), make(3, 2), make(4, 1)];
  const play = files => { const { design: laid, left } = layOwn(design, files); none(wrong(laid, files), 'pictures'); return [idsOf(laid.plays), left]; }, id = madeId, room = n => ({ id: id(n), why: 'room' });
  assert.deepEqual(play([make(1, 5)]), [[id(1)], []]);
  assert.deepEqual(layOwn(design, [make(1, 6)]), { design, left: [room(1)] });
  assert.equal(layOwn(design, [make(1, 6)]).design, design);
  assert.deepEqual(play(file), [[id(1), id(3)], [room(2), room(4)]]);
  assert.deepEqual(play([file[1], file[0], file[3], file[2]]), [[id(2), id(4)], [room(1), room(3)]]);
  assert.deepEqual(play([make(5, 6), file[0], file[2]]), [[id(1), id(3)], [room(5)]]);
});

test('twelve for now and then have room and one for each moment, however many hundred there are, and the first ones play', () => {
  const design = frozen(paper()), one = (i, as) => fileOf(design, [withSquares(sheet(10, 6), [[i % 10, 0], [Math.floor(i / 10) % 10, 1], [Math.floor(i / 100), 2]], 'B')].flatMap(art => (as === 'walk' ? [art, sheet(10, 6)] : [art])), { n: i + 1, as });
  const files = Array.from({ length: 300 }, (_, i) => one(i, 'idle')), others = [...['walk', 'sleep', 'attack'].map((as, i) => one(300 + i, as)), one(303, 'dance')];
  const { design: laid, left } = layOwn(design, files);
  assert.deepEqual(idsOf(laid.plays), files.slice(0, 12).map(({ play }) => play.id));
  assert.deepEqual(left, files.slice(12).map(({ play }) => ({ id: play.id, why: 'room' })));
  none(wrong(laid, files), 'pictures');
  const all = layOwn(design, [...files.slice(0, 20), ...others, one(400, 'sleep')]);
  assert.deepEqual(idsOf(all.design.plays), [...files.slice(0, 12), ...others].map(({ play }) => play.id));
  assert.deepEqual(all.left.at(-1), { id: madeId(401), why: 'room' });
  const { design: running, rests } = effective(design, { animations: files.toReversed() });
  assert.deepEqual(idsOf(running.plays).sort(byId), idsOf(laid.plays));
  assert.deepEqual(rests, left.toReversed());
});

test('walk, fly, sleep and attack go first, then those for now and then by their ids, switched on before switched off', () => {
  const walk = design => fileOf(design, dots(1, 2), { n: 91, as: 'walk' }), sleep = design => fileOf(design, dots(2, 1), { n: 92, as: 'sleep' }), attack = design => fileOf(design, dots(3, 1), { n: 93, as: 'attack' });
  const now = design => [3, 1, 2].map(n => fileOf(design, dots(n + 3, 1), { n }));
  for (const [room, off, expected] of [[2, [], [91]], [3, [], [91, 92]], [4, [], [91, 92, 93]], [5, [], [1, 91, 92, 93]], [6, [], [1, 2, 91, 92, 93]], [7, [], [1, 2, 3, 91, 92, 93]],
    [5, [1], [2, 91, 92, 93]], [6, [1], [2, 3, 91, 92, 93]], [6, [1, 2], [1, 3, 91, 92, 93]], [5, [1, 2, 3], [1, 91, 92, 93]], [7, [1, 2, 3], [1, 2, 3, 91, 92, 93]]]) {
    const design = roomFor(room), files = [...now(design), attack(design), sleep(design), walk(design)], says = `room for ${room}, ${off} off`;
    for (const animations of [files, files.toReversed()]) {
      const { design: running, rests } = effective(copy(design), { animations, plays: picked(files), does: nowAndThen('paper', ...off) });
      assert.deepEqual(idsOf(running.plays).sort(byId), expected.map(madeId), says);
      assert.deepEqual(rests, animations.filter(({ play }) => !expected.map(madeId).includes(play.id)).map(({ play }) => ({ id: play.id, why: 'room' })), says);
      const names = (running.moves?.idle ?? []).filter(name => name.startsWith('paper.'));
      assert.deepEqual(names.sort(byId), expected.filter(n => n < 90).map(n => `paper.${madeId(n)}`), 'also one that is switched off is there');
    }
  }
});

test('dances come after all those for now and then that are on, and before one that is switched off', () => {
  const now = design => [4, 1, 3, 2].map(n => fileOf(design, dots(n, 1), { n, as: n < 3 ? 'dance' : 'idle' }));   // (1 and 2 are dances)
  for (const [room, off, expected] of [[1, [], [3]], [2, [], [3, 4]], [3, [], [1, 3, 4]], [4, [], [1, 2, 3, 4]], [2, [3], [1, 4]], [3, [3], [1, 2, 4]], [3, [1], [2, 3, 4]], [2, [1, 3], [2, 4]], [3, [1, 3], [2, 3, 4]], [1, [1, 2, 3, 4], [3]], [3, [1, 2, 3, 4], [1, 3, 4]]]) {
    const design = roomFor(room), files = now(design), says = `room for ${room}, ${off} off`;
    for (const animations of [files, files.toReversed()]) {
      const { design: running, rests } = effective(copy(design), { animations, does: nowAndThen('paper', ...off) }), names = ns => ns.map(n => `paper.${madeId(n)}`), list = names(expected.filter(n => n < 3));
      assert.deepEqual([idsOf(running.plays).sort(byId), idsOf(rests).sort(byId)], [expected.map(madeId), [1, 2, 3, 4].filter(n => !expected.includes(n)).map(madeId)], says);
      assert.deepEqual([running.moves.idle?.toSorted(byId) ?? [], running.moves.dance?.toSorted(byId)], [names(expected.filter(n => n > 2)), list.length ? list : undefined], says);
    }
  }
});

test('where not all have room, a switch changes at once who plays', () => {
  const design = roomFor(2), animations = [1, 2, 3].map(n => fileOf(design, dots(n, 1), { n })), now = (...off) => { const { design: running, rests } = effective(design, { animations, does: nowAndThen('paper', ...off) }); return [idsOf(running.plays).sort(byId), idsOf(rests)]; };
  for (const [off, play, rest] of [[[], [1, 2], [3]], [[1], [2, 3], [1]], [[1, 2], [1, 3], [2]], [[2], [1, 3], [2]], [[1, 2, 3], [1, 2], [3]], [[], [1, 2], [3]]]) assert.deepEqual(now(...off), [play.map(madeId), rest.map(madeId)], `${off} off`);
});

test('only the picked one is laid in, and only for the moment it was made for', () => {
  const design = paper(), one = fileOf(design, dots(1, 2), { n: 1, as: 'walk' }), two = fileOf(design, dots(2, 2), { n: 2, as: 'walk' }), nap = fileOf(design, dots(3, 1), { n: 3, as: 'sleep' }), animations = [one, two, nap];
  const now = picks => { const { design: running, rests } = effective(copy(design), { animations, plays: picks }); assert.deepEqual(rests, []); return idsOf(running.plays ?? []); };
  assert.deepEqual(now({ walk: madeId(2), sleep: madeId(3) }), [madeId(2), madeId(3)]);
  assert.deepEqual(now({ walk: madeId(1) }), [madeId(1)]);
  for (const picks of [undefined, {}, { walk: madeId(3) }, { sleep: madeId(1), attack: madeId(2) }, { walk: madeId(77) }, { fly: madeId(1) }, { idle: madeId(1) }]) assert.deepEqual(now(picks), [], JSON.stringify(picks));
});

test('of one that is not picked it is only said when it was drawn anew, not that it could not play', () => {
  const old = paper(STRIPES), design = paper(sheet(10, 6)), odd = paper(sheet(9, 6)), wide = fileOf(odd, [sheet(9, 6)], { n: 4, as: 'attack' });
  const anew = fileOf(old, [STRIPES], { n: 1, as: 'sleep' }), flying = fileOf(design, [sheet(10, 6), sheet(10, 6, 'B')], { n: 2, as: 'fly' }), nothing = fileOf(design, [sheet(10, 6, '.')], { n: 3, as: 'sleep' }), animations = [wide, flying, anew, nothing];
  const said = plays => effective(copy(design), { animations, plays }).rests;
  assert.deepEqual(said({}), [{ id: madeId(1), why: 'redrawn' }]);
  assert.deepEqual(said({ sleep: madeId(3), fly: madeId(2), attack: madeId(4) }), [{ id: madeId(4), why: 'size' }, { id: madeId(2), why: 'kind' }, { id: madeId(1), why: 'redrawn' }, { id: madeId(3), why: 'empty' }]);
  assert.deepEqual(said({ sleep: madeId(1) }), [{ id: madeId(1), why: 'redrawn' }]);
});

// Any set of files, skins, picks and switches for a companion.
const CAST = ['bit', 'medusa', 'zeus', 'spark', 'cat', 'paper', 'jellyfish', 'clawd'], loaded = id => (id === 'paper' ? roomFor(9) : ours(id));
function anySet(random, design, pool) {
  const some = list => list.filter(() => random() < 0.6).sort(() => random() - 0.5), animations = some(pool), plays = {}, does = {};
  for (const as of MOMENTS) { const fit = pool.filter(({ play }) => play.as === as); if (fit.length && random() < 0.7) plays[as] = fit[Math.floor(random() * fit.length)].play.id; }
  for (const { play } of pool) if (random() < 0.3) does[`${design.id}.${play.id}`] = random() < 0.2;
  return { animations, plays, does };
}
const pools = new Map();
function poolOf(id) {
  if (!pools.has(id)) {
    const random = randomFrom(seedOf(`pool ${id}`)), design = loaded(id), files = Array.from({ length: 14 }, (_, n) => byChance(random, design, n + 1));
    const older = copy(asDrawing(loaded(id)));
    older.body.art = older.body.art.map((row, r) => row.replace(/[^. ]/g, (ch, c) => ((c + r) % 2 ? ch : Object.keys(older.body.palette)[(c * 5 + r) % 7 % Object.keys(older.body.palette).length])));
    files.push(...[15, 17, 18, 19].map(n => sixOf(madeOf(design, 'still', 'idle'), n)), fileOf(older, [older.body.art.map(row => row.replaceAll(' ', '.'))], { n: 16 }));
    pools.set(id, frozen(files));
  }
  return pools.get(id);
}

// One with so many looks more from the front that hardly ten pictures have room there.
function crowded(id) {
  const design = loaded(id);
  if (!design.body.art) return design;                       // (Clawd, who has no looks at all)
  const { art, variants = {} } = design.body;
  design.body.variants = { ...variants, ...Object.fromEntries(Array.from({ length: Math.max(0, LIMITS.looks - 10 - Object.keys(variants).length) }, (_, i) => [`more${i}`, { art }])) };
  return design;
}

test('whatever there is, picked and switched: those play that have room in that order, and the others are named with why, in the order of the list', () => {
  const random = randomFrom(seedOf('sets')), bad = [], whys = {};
  for (const id of CAST) for (let round = 0; round < 25; round++) {
    const design = frozen(loaded(id)), set = frozen(anySet(random, design, poolOf(id))), { design: running, rests } = effective(design, set);
    const expected = layOwn(design, orderOf(id, set.animations, set)), why = Object.fromEntries(expected.left.map(({ id, why }) => [id, why]));
    for (const file of set.animations) if (fitPlay(file, design).why) why[file.play.id] = 'redrawn';
    if (!isDeepStrictEqual(idsOf(running.plays ?? []).sort(byId), idsOf(expected.design.plays ?? []).sort(byId))) bad.push(`${id} ${round}: ${idsOf(running.plays ?? [])} play, not ${idsOf(expected.design.plays ?? [])}`);
    const told = set.animations.filter(({ play }) => why[play.id]).map(({ play }) => ({ id: play.id, why: why[play.id] }));
    if (!isDeepStrictEqual(rests, told)) bad.push(`${id} ${round}: ${JSON.stringify(rests)}, not ${JSON.stringify(told)}`);
    bad.push(...wrong(running, set.animations));
    for (const { why } of rests) whys[why] = (whys[why] || 0) + 1;
  }
  none(bad, 'plays or rests');
  assert.ok(whys.room > 50 && whys.redrawn > 20, JSON.stringify(whys));
});

// ---------- what stays the very same, and what an answer before leaves behind ----------

const label = (id, { play }) => ability(playName({ id }, play)).label;
const partsOf = ({ plays, body, moves }) => ({ plays, body, moves });
const sameParts = (a, b) => ['plays', 'body', 'moves'].filter(part => a[part] !== b[part]);

test('a skin, a name, the order of the list, one that does not play and a switch that changes nothing leave all of its animations the very same', () => {
  const design = ours('duck'), [walk, sleep, attack, idle] = ['walk', 'sleep', 'attack', 'idle'].map(as => momentsOf(design)[as]), more = madeOf(design, 'wave', 'idle', { n: 5 }) ?? leaningOf(design, 'idle', { n: 5 });
  const other = { ...sleep, play: { ...sleep.play, id: madeId(6), name: 'Another nap' } }, animations = [walk, sleep, attack, idle, more, other], set = { animations, plays: picked([walk, sleep, attack]) };
  const first = effective(design, copy(set)).design, same = (says, changed) => { const now = effective(design, copy({ ...set, ...changed })); assert.deepEqual(sameParts(first, now.design), [], says); return now; };
  assert.equal(first.plays.length, 5);
  same('the same once more', {});
  const [red, blue] = [paintedOf(design, 21, { color: '#ff0000' }), paintedOf(design, 21, { color: '#0000ff' })];
  same('a skin', { skins: [red] }); same('its paint', { skins: [blue] }); same('two skins', { skins: [blue, paintedOf(design, 22)] });
  same('no skin', { skins: [] });
  same('the order', { animations: animations.toReversed() });
  same('one less that does not play', { animations: animations.slice(0, 5) });
  same('its pictures', { animations: [...animations.slice(0, 5), { ...other, play: { ...other.play, pictures: other.play.pictures.toReversed() } }] });
  same('a switch', { does: nowAndThen('duck', 4) }); same('both switches', { does: nowAndThen('duck', 4, 5) }); same('other switches', { does: { dance: false, sleep: false, [`bit.${madeId(4)}`]: false } });
  same('a pick that is not here', { plays: { ...set.plays, fly: madeId(88) } });
  const named = same('names', { animations: animations.map(file => ({ ...file, play: { ...file.play, name: `New ${file.play.id.at(-1)}` } })) });
  assert.deepEqual([idle, more].map(file => label('duck', file)), ['New 4', 'New 5']);
  assert.deepEqual(named.rests, []);
  same('the old names', {});
  assert.deepEqual([idle, more].map(file => label('duck', file)), [idle.play.name, more.play.name]);
  // And what does change something is there.
  const changed = effective(design, copy({ ...set, animations: animations.with(3, { ...idle, play: { ...idle.play, pictures: idle.play.pictures.map(one => ({ ...one, ms: 555 })) } }) })).design;
  assert.equal(changed.plays.find(({ id }) => id === idle.play.id).steps[0][1], 555);
});

// All that somebody can see of an answer: what plays, its times and its pictures, also in the skins they painted, and what is said.
// (Not the name in a play, since the menu reads the one of the move, nor who comes first in a list that nobody sees.)
function seenOf({ design, again, gone, rests }) {
  const mine = Object.keys(design.skins || {}).filter(key => key.startsWith('my-')).sort(byId), all = [...(design.plays ?? [])].sort((a, b) => byId(a.id, b.id));
  const inSkin = (play, key) => (plays({ design, look: lookFor(design, key) }, play) ? [...picture(design, play, play.steps.length - 1, key)].sort(([a], [b]) => byId(a, b)).join(' ') : 'rests');
  return { again, gone, rests, mine, idle: [...(design.moves?.idle ?? [])].sort(byId), dance: [...(design.moves?.dance ?? [])].sort(byId), plays: all.map(play => { const { label, steps, notIn = [], ...more } = play; return { ...more, notIn, ms: steps.map(([, ms]) => ms), pictures: ['original', ...mine].map(key => inSkin(play, key)) }; }) };
}
// A long order by chance: after each step the answer is what a companion loaded anew gives for that set, and as long as the same ones
// play with the same pictures and picks, their objects are the ones from before.
function longOrder(id, seed, steps) {
  const random = randomFrom(seedOf(`order ${seed} ${id}`)), pick = list => list[Math.floor(random() * list.length)], base = frozen(seed % 2 ? crowded(id) : loaded(id)), pool = poolOf(id), colors = COLORS.slice(0, 3), bad = [], did = {};
  const skins = [31, 32, 33].map((n, i) => [paintedOf(base, n, { color: colors[i] }), paintedOf(base, n, { color: colors[i], from: pick(Object.keys(base.skins || {}).filter(key => base.skins[key].label)), every: (c, r) => c % 4 === i })]);
  let set = { skins: [], animations: pool.slice(0, 6), plays: {}, does: {} }, before = null;
  const without = (list, id) => list.filter(one => (one.play ?? one).id !== id);
  const ways = {
    switch: () => { const key = `${id}.${pick(pool).play.id}`; return { does: { ...set.does, [key]: set.does[key] === false } }; },
    name: () => { const one = pick(set.animations); return one && { animations: set.animations.map(file => (file === one ? { ...file, play: { ...file.play, name: `Name ${Math.floor(random() * 1000)}` } } : file)) }; },
    skin: () => { const one = pick(pick(skins)); return { skins: random() < 0.3 ? without(set.skins, one.id) : [...without(set.skins, one.id), one] }; },
    order: () => ({ animations: set.animations.toSorted(() => random() - 0.5) }),
    comes: () => { const one = pick(pool); return { animations: [...without(set.animations, one.play.id), one] }; },
    goes: () => ({ animations: without(set.animations, pick(pool).play.id) }),
    throws: () => ({ animations: random() < 0.5 ? without(set.animations, madeId(40)) : [...without(set.animations, madeId(40)), { ...pool[0], on: null, play: { ...pool[0].play, id: madeId(40), as: 'idle', times: 1 } }] }),
    picks: () => { const one = pick(pool.filter(({ play }) => !['idle', 'dance'].includes(play.as))); return one && { plays: set.plays[one.play.as] === one.play.id ? Object.fromEntries(Object.entries(set.plays).filter(([as]) => as !== one.play.as)) : { ...set.plays, [one.play.as]: one.play.id } }; },
    another: () => { const one = pick(set.animations); return one && one.play.pictures.length > 1 && { animations: set.animations.map(file => (file === one ? { ...file, play: { ...file.play, pictures: file.play.pictures.toReversed() } } : file)) }; },
  };
  const shows = ({ animations }, playing) => JSON.stringify(idsOf(playing).sort(byId).map(id => { const { play: { name, ...play }, ...file } = animations.find(one => one.play.id === id); return [file, play]; }));
  for (let step = 0; step < steps; step++) {
    const way = pick(Object.keys(ways));
    set = { ...set, ...ways[way]() };
    const failed = [], hear = error => failed.push(error), now = effective(base, frozen(copy(set)), hear), heard = failed.length, anew = effective(copy(base), copy(set)), playing = now.design.plays ?? [], says = `${id} ${seed}, step ${step}, ${way}`;
    const broken = set.animations.some(({ on }) => !on), once = effective(base, copy(set), hear);
    if (heard > Number(broken) || failed.length > heard) bad.push(`${says}: heard of ${heard} errors and then of ${failed.length - heard}: ${failed[0]}`);
    if (now.rests.some(({ why }) => why === 'wrong') !== broken) bad.push(`${says}: ${JSON.stringify(now.rests)}`);
    if (sameParts(now.design, once.design).length) bad.push(`${says}: asked once more it gives others`);
    if (!isDeepStrictEqual(seenOf(now), seenOf(anew))) bad.push(`${says}: not what one loaded anew has`);
    if (before && shows(set, playing) === before.shows) { did[way] = (did[way] || 0) + 1; const other = sameParts(before.design, now.design); if (other.length) bad.push(`${says}: other ${other}`); }
    for (const file of set.animations) if (['idle', 'dance'].includes(file.play.as) && playing.some(({ id }) => id === file.play.id) && label(id, file) !== file.play.name) bad.push(`${says}: is called ${label(id, file)}, not ${file.play.name}`);
    before = { design: now.design, shows: shows(set, playing) };
  }
  return { bad, did };
}
test('in long orders by chance each answer is what a companion loaded anew has, and what plays on is the same objects', () => {
  const bad = [], all = {};
  for (const id of CAST) for (let seed = 0; seed < 2; seed++) { const got = longOrder(id, seed, 36); bad.push(...got.bad); for (const [way, n] of Object.entries(got.did)) all[way] = (all[way] || 0) + n; }
  none(bad, 'orders');
  assert.ok(['switch', 'name', 'skin', 'order', 'comes', 'goes', 'picks'].every(way => all[way] > 3) && all.throws > 3, JSON.stringify(all));
});

// ---------- skins, and nothing to lay in ----------

test('every companion of ours without animations and skins is the very design it was loaded as, and with animations its own things stay as they are', () => {
  for (const id of catalogue) {
    const base = frozen(ours(id)), before = JSON.stringify(base);
    for (const set of [{}, undefined, { skins: [], animations: [], plays: {}, does: {} }, { plays: { walk: madeId(1) }, does: nowAndThen(id, 1) }]) {
      const { design, again, gone, rests } = effective(base, set);
      assert.equal(design, base, id);
      assert.deepEqual([again, gone, rests], [{}, [], []], id);
    }
    assert.deepEqual(layOwn(base, []), { design: base, left: [] });
    assert.equal(layOwn(base, []).design, base, id);
    const animations = Object.values(momentsOf(base));
    if (!animations.length) continue;
    assert.equal(effective(base, { animations: animations.filter(({ play }) => !['idle', 'dance'].includes(play.as)) }).design, base, `${id}, and none of them picked`);
    const { design } = effective(base, { animations, plays: picked(animations) }), { body, moves, skins, plays, ...others } = design;
    for (const [part, value] of Object.entries(others)) assert.equal(value, base[part], `${id}: ${part}`);
    assert.deepEqual([moves.idle.filter(name => !name.startsWith(`${id}.my-`)), moves.dance?.map(name => name.startsWith(`${id}.my-`)), { ...moves, idle: 0, dance: 0 }], [base.moves?.idle ?? [], [true], { ...base.moves, idle: 0, dance: 0 }], id);
    for (const [letter, color] of Object.entries(base.body.palette ?? {})) assert.equal(body.palette[letter], color, `${id}: ${letter}`);
    for (const [part, value] of Object.entries(base.body)) if (!['palette', 'variants', 'side'].includes(part)) assert.deepEqual(body[part], value, `${id}: ${part}`);
    for (const [name, look] of Object.entries(base.body.variants ?? {})) assert.deepEqual(body.variants[name], look, `${id}: ${name}`);
    assert.equal(JSON.stringify(base), before, `${id} is as it was`);
    for (const key of ['original', 'red', ...Object.keys(base.skins || {})]) for (const view of VIEWS) if (mainOf(base, view) && skinsFor(base).includes(key)) none(differences(standing(design, view, key), standing(base, view, key)), `${id} ${view} in ${key} stands as ever`);
  }
});

// (A picture's looks and grids have the animation's id for a name.)
const isOfPicture = key => /(^|\.)my-/.test(key);
const withoutPictures = value => (Array.isArray(value) ? value.map(withoutPictures) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => !isOfPicture(key)).map(([key, one]) => [key, withoutPictures(one)])) : value);
test('skins somebody made are laid in as without animations: the same things to look at, the same ones gone, the same paint on everything but the pictures', () => {
  const bad = [];
  let skins = 0;
  for (const id of catalogue) {
    const base = frozen(ours(id)), animations = Object.values(momentsOf(base)), own = Object.keys(base.skins || {}).filter(key => base.skins[key].label), first = own[0], last = own.at(-1);
    const list = frozen([paintedOf(base, 21), paintedOf(base, 22, { from: first }), paintedOf(base, 23, { from: last, color: '#aa00aa', every: (c, r) => r % 4 === 0 }), { ...paintedOf(base, 24), from: 'long-gone' }, paintedOf(ours(id === 'santa' ? 'bit' : 'santa'), 25)]);
    const now = effective(base, { skins: list, animations, plays: picked(animations) }), alone = effective(base, { skins: list }), fits = list.map(skin => [skin, fitSkin(skin, base)]);
    const again = Object.fromEntries(fits.map(([skin, fit]) => [skin.id, fit.again])), gone = fits.filter(([, fit]) => !fit.skin).map(([skin]) => skin.id), says = (what, a, b) => { if (!isDeepStrictEqual(a, b)) bad.push(`${id}: ${what}`); };
    for (const [set, answer] of Object.entries({ now, alone })) {
      says(`${set}: to look at`, [answer.again, answer.gone], [again, gone]);
      says(`${set}: in their order after ours`, Object.keys(answer.design.skins), [...Object.keys(base.skins || {}), ...list.filter(skin => !gone.includes(skin.id)).map(skin => skin.id)]);
    }
    for (const [{ id: key, from }, { skin }] of fits) if (skin) {
      const { ink = {}, ...laid } = withoutPictures(now.design.skins[key]), { ink: was = {}, ...fitted } = skin, { colors = {}, ...grids } = ink, { colors: wasColors = {}, ...wasGrids } = was;
      says(`${key} is as without`, { ...laid, ink: grids }, { ...fitted, ...(from && { from }), ink: wasGrids });
      says(`${key} has its colors`, { ...colors, ...wasColors }, colors);
      says(`${key} alone`, alone.design.skins[key], { ...skin, ...(from && { from }) });
      skins++;
    }
    says('nothing else', { ...alone.design, skins: 0 }, { ...base, skins: 0 });
  }
  none(bad, 'skins');
  assert.ok(skins > 400, `${skins} skins`);
});

test('a skin somebody made is there also where none of their animations can play', () => {
  const old = paper(STRIPES), odd = paper(sheet(9, 6)), blank = sheet(10, 6, '.'), files = { redrawn: fileOf(old, [STRIPES]), kind: fileOf(paper(), [sheet(10, 6), sheet(10, 6, 'B')], { as: 'fly' }), size: fileOf(odd, [sheet(9, 6)]), empty: fileOf(paper(), [blank]), room: fileOf(paper(), dots(1, 6)), wrong: { ...fileOf(paper(), dots(1, 1)), on: null } }, bad = [];
  for (const [why, file] of Object.entries(files)) for (const isNew of [true, false]) {
    const design = roomFor(5), skin = paintedOf(design, 21), says = `${why}, ${isNew ? 'at the start' : 'after one that played'}`;
    if (!isNew) effective(design, { skins: [skin], animations: [fileOf(design, dots(2, 1), { n: 2 })] });
    try {
      const { design: now, gone, rests } = effective(design, { skins: [skin], animations: [file], plays: { fly: madeId(1) } });
      if (!isDeepStrictEqual([rests, gone, Object.keys(now.skins)], [[{ id: madeId(1), why }], [], [skin.id]])) bad.push(`${says}: ${JSON.stringify([rests, gone, Object.keys(now.skins ?? {})])}`);
    } catch (error) { bad.push(`${says}: ${error.message}`); }
  }
  none(bad, 'a skin beside animations that rest');
});

test('a companion with animations of its own keeps them as they are: none goes in, and a skin is laid in without paint on its pictures', () => {
  const own = fileOf(paper(), dots(1, 3), { n: 1 }), { design: made } = layPlays({ ...paper(), id: 'my-00000000000z' }, [own.play], { colors: own.colors, follows: own.follows }), base = frozen(withPlays(made));
  const other = fileOf(paper(), dots(2, 2), { n: 2 }), nap = fileOf(paper(), dots(3, 1), { n: 3, as: 'sleep' }), skin = paintedOf(base, 21);
  const set = { animations: [other, nap], plays: { sleep: madeId(3) } }, plain = effective(base, set);
  assert.equal(plain.design, base);
  const { design, again, gone } = effective(base, { ...set, skins: [skin] }), fit = fitSkin(skin, base);
  assert.deepEqual([again, gone], [{ [skin.id]: fit.again }, []]);
  for (const part of ['plays', 'body', 'moves']) assert.equal(design[part], base[part], part);
  assert.deepEqual({ ...design.skins[skin.id], from: 0 }, { ...fit.skin, from: 0 });
  assert.equal(Object.keys(design.skins[skin.id].ink.drawings).some(isOfPicture), Object.keys(fit.skin.ink.drawings).some(isOfPicture));
});

// ---------- one that throws ----------

test('an animation or a skin that makes it throw is left out alone, and said once', () => {
  const design = ours('bit'), [walk, sleep, attack, idle] = ['walk', 'sleep', 'attack', 'idle'].map(as => momentsOf(design)[as]), skins = [paintedOf(design, 21)], good = [walk, sleep, attack, idle], plays = picked(good);
  const large = Array(60).fill('A'.repeat(60)), n = madeId(9), base = { ...idle, play: { ...idle.play, id: n } };
  const broken = { 'without what it was made on': { ...base, on: null }, 'made on a drawing larger than there are': { ...base, on: { ...base.on, art: large } }, 'without pictures': { ...base, play: { ...base.play, pictures: null } }, 'without colors': { ...base, colors: null } };
  const fine = effective(design, { skins, animations: good, plays });
  for (const [says, bad] of Object.entries(broken)) for (const animations of [[bad, ...good], [...good, bad]]) {
    const errors = [], hear = error => errors.push(error), set = { skins, animations, plays }, now = effective(design, copy(set), hear);
    assert.deepEqual(now.rests, [{ id: n, why: 'wrong' }], says);
    assert.equal(errors.length, 1, `${says}: ${errors}`);
    assert.ok(errors[0] instanceof Error, says);
    assert.deepEqual(sameParts(fine.design, now.design), [], `${says}: the others are the same as without it`);
    assert.deepEqual([now.again, now.gone], [fine.again, fine.gone], says);
    for (let i = 0; i < 3; i++) assert.deepEqual(effective(design, copy(set), hear).rests, now.rests, says);
    assert.equal(errors.length, 1, `${says}: said ${errors.length} times`);
    effective(design, { skins, animations: good, plays }, hear);
    assert.equal(errors.length, 1, `${says}: and not when it is gone`);
    assert.deepEqual(pushedOut(design, { animations: good, plays }, bad), { why: 'wrong', out: [] }, `${says}: asked beforehand`);
  }
  const errors = [], picks = { ...plays, sleep: n }, nap = { ...sleep, play: { ...sleep.play, id: n }, on: null }, now = effective(design, { animations: [...good, nap], plays: picks }, error => errors.push(error));
  assert.deepEqual([now.rests, errors.length], [[{ id: n, why: 'wrong' }], 1], 'a picked one');
  assert.deepEqual(idsOf(now.design.plays).sort(byId), idsOf([walk, attack, idle].map(({ play }) => play)).sort(byId));
  const before = effective(design, { skins, animations: good, plays }), thrown = [], skinned = effective(design, { skins: [{ ...skins[0], id: madeId(30), drawings: null }, ...skins], animations: good, plays }, error => thrown.push(error));
  assert.deepEqual([skinned.gone, thrown.length], [[madeId(30)], 1]);
  assert.deepEqual(sameParts(before.design, skinned.design), []);
  assert.ok(skinned.design.skins[skins[0].id] && !skinned.design.skins[madeId(30)]);
});

test('one that throws and is not picked is said once, too', () => {
  const design = ours('bit'), { walk, idle } = momentsOf(design), errors = [], set = { animations: [{ ...walk, on: null }, idle] };
  for (let i = 0; i < 3; i++) effective(design, copy(set), error => errors.push(error));
  assert.equal(errors.length, 1);
});

// ---------- asked beforehand ----------

test('what is said beforehand about a new animation is what comes of it, and asking changes nothing', () => {
  const random = randomFrom(seedOf('beforehand')), pick = list => list[Math.floor(random() * list.length)], bad = [], seen = { out: 0, none: 0, why: {} };
  for (const id of CAST) for (let round = 0; round < 20; round++) {
    const design = crowded(id), pool = poolOf(id), set = anySet(random, design, pool), now = effective(design, set), animation = pick(pool), { id: n, as } = animation.play;
    const { why, out } = pushedOut(design, frozen(copy(set)), frozen(copy(animation))), again = effective(design, copy(set)), says = `${id} ${round}, ${as} ${n.slice(-2)}`;
    if (sameParts(now.design, again.design).length || !isDeepStrictEqual(now, again)) bad.push(`${says}: asking changed something`);
    const there = set.animations.some(({ play }) => play.id === n), animations = there ? set.animations.map(file => (file.play.id === n ? animation : file)) : [...set.animations, animation];
    const after = effective(crowded(id), { animations, plays: ['idle', 'dance'].includes(as) ? set.plays : { ...set.plays, [as]: n }, does: set.does }), before = idsOf(now.design.plays ?? []), rests = Object.fromEntries(after.rests.map(({ id, why }) => [id, why]));
    if (why !== (rests[n] ?? null)) bad.push(`${says}: ${why}, not ${rests[n]}`);
    const expected = before.filter(id => id !== n && rests[id] === 'room').sort(byId);
    if (!isDeepStrictEqual([...out].sort(byId), expected)) bad.push(`${says}: ${out} out, not ${expected}`);
    seen[out.length ? 'out' : 'none']++; seen.why[why] = (seen.why[why] || 0) + 1;
  }
  none(bad, 'beforehand');
  assert.ok(seen.out > 10 && seen.none > 50 && seen.why.room > 10 && seen.why.redrawn > 2, JSON.stringify(seen));
});

test('one in the place of another with its id counts in that place, and the one picked until now is not pushed out', () => {
  const design = roomFor(6), old = fileOf(design, dots(1, 3), { n: 1, as: 'walk' }), nap = fileOf(design, dots(2, 2), { n: 2, as: 'sleep' }), now = fileOf(design, dots(3, 1), { n: 3 }), set = { animations: [old, nap, now], plays: picked([old, nap]) };
  const ask = animation => pushedOut(design, set, animation);
  assert.deepEqual(ask(old), { why: null, out: [] });
  assert.deepEqual(ask(fileOf(design, dots(4, 3), { n: 4, as: 'walk' })), { why: null, out: [] }, 'as many as before');
  assert.deepEqual(ask(fileOf(design, dots(4, 4), { n: 4, as: 'walk' })), { why: null, out: [madeId(3)] });
  assert.deepEqual(ask(fileOf(design, dots(1, 4), { n: 1, as: 'walk' })), { why: null, out: [madeId(3)] }, 'in its own place');
  assert.deepEqual(ask(fileOf(design, dots(4, 5), { n: 4, as: 'walk' })), { why: null, out: [madeId(2)] });
  assert.deepEqual(ask(fileOf(design, dots(4, 7), { n: 4, as: 'walk' })), { why: 'room', out: [] });
  assert.deepEqual(ask(fileOf(design, dots(4, 1), { n: 4 })), { why: 'room', out: [] }, 'after the others');
});

// ---------- strange, but allowed ----------

test('the largest, the smallest, one picture and twenty-four: what fits is shown as it is, and nothing throws', () => {
  const random = randomFrom(seedOf('strange')), many = Object.fromEntries([...PAINT_LETTERS].slice(0, 32).map((ch, i) => [ch, `#${(i * 397 + 0x101010).toString(16).padStart(6, '0')}`])), letters = Object.keys(many), bad = [], whys = {};
  const noise = (w, h) => Array.from({ length: h }, () => Array.from({ length: w }, () => letters[Math.floor(random() * 32)]).join(''));
  for (const id of ['bit', 'clippy', 'spark', 'medusa', 'santa', 'lisp-alien', 'goldfish', 'paper']) {
    const design = frozen(id === 'paper' ? paper() : ours(id)), odd = mainOf(design, 'front')[0].length % 2, wide = 48 - odd, files = [];
    for (const [w, h, count] of [[wide, 48, 1], [wide, 48, 24], [wide, 2, 3], [4 + odd, 48, 3], [4 + odd, 2, 1], [4 + odd, 2, 24]]) for (const as of ['idle', 'sleep', 'attack', 'walk']) if (as !== 'walk' || count > 1)
      files.push(fileOf(design, Array.from({ length: count }, () => noise(w, h)), { n: files.length + 1, as, colors: many, ...(count > 2 && { back: true }), ...(as === 'walk' && { stride: 96 }), ...(as === 'idle' && { times: 3 }), ...(as === 'attack' && { hit: count - 1 }) }));
    for (const file of files) {
      const { design: laid, left } = layOwn(design, [file]);
      bad.push(...wrong(laid, [file]));
      if (left.length) { whys[left[0].why] = (whys[left[0].why] || 0) + 1; if (laid !== design) bad.push(`${id}: something of it is in the design`); }
    }
    const { design: laid, rests } = effective(design, { animations: files, plays: picked(files) });
    bad.push(...wrong(laid, files));
    if (rests.some(({ why }) => !REASONS.includes(why))) bad.push(`${id}: ${JSON.stringify(rests)}`);
  }
  none(bad, 'strange ones');
  assert.ok(Object.keys(whys).every(why => REASONS.includes(why)), JSON.stringify(whys));
});

test('a picture of fewer than four columns or two rows keeps its size', { todo: 'it is stretched to 4 by 2: a line of one row shows twice as high (files can have such pictures; the beginnings never do)' }, () => {
  const bad = [];
  for (const [design, w, h] of [[paper(), 8, 1], [paper(), 2, 5], [paper(sheet(9, 6)), 3, 4], [ours('bit'), 6, 1]]) { const file = fileOf(design, [sheet(w, h, 'X')], { colors: { X: '#123456' } }), { design: laid, left } = layOwn(design, [file]); assert.deepEqual(left, []); bad.push(...wrong(laid, [file])); }
  none(bad, 'small ones');
});

test('a companion without a drawing of that view has none from there, and nothing throws', () => {
  const flat = paper(), side = paper(undefined, { side: { art: sheet(10, 6) } }), left = [{ id: madeId(2), why: 'size' }];
  const [front, turned] = [fileOf(side, [sheet(10, 6, 'B')], { n: 1 }), fileOf(side, [sheet(10, 6, 'B')], { n: 2, view: 'side' })], files = [front, turned];
  assert.deepEqual([fitPlay(turned, flat).why, restsIn(flat, 'side')], [null, []]);
  assert.deepEqual(layOwn(flat, files).left, left);
  assert.deepEqual(effective(flat, { animations: files }).rests, left);
  assert.deepEqual(pushedOut(flat, { animations: [front] }, turned), { why: 'size', out: [] });
});

test('an animation of another companion plays on one that looks like it, and else counts as drawn anew', () => {
  const files = catalogue.flatMap((id, i) => { const file = madeOf(ours(id), 'still', 'idle', { n: i + 1 }); return file ? [frozen(file)] : []; }), bad = [];
  for (const id of ['bit', 'android', 'excel', 'gopher', 'clawd']) {
    const design = frozen(ours(id)), main = mainOf(design, 'front');
    for (const file of files) {
      const { why } = fitPlay(file, design), { design: laid, left } = layOwn(design, [file]), expected = main && likeness(file.on.art, main) < 0.8 ? 'redrawn' : null;
      if (why !== expected || (expected && left[0]?.why !== 'redrawn')) bad.push(`${file.on.art[0].length} wide on ${id}: ${why} and ${left[0]?.why}, not ${expected}`);
      if (!main && left[0]?.why !== 'size') bad.push(`on ${id}, which has no drawing: ${left[0]?.why}`);
      if (laid.plays) bad.push(...wrong(laid, [file])); else if (laid !== design) bad.push(`${id}: something of it is in the design`);
    }
  }
  none(bad, 'of another one');
});

test('with letters of its own an animation goes by those, and one without goes by those for all', () => {
  const own = (x, y) => { const art = withSquares(sheet(10, 6), [[x, y]], 'B'); return { art, variants: { shy: { art } } }; }, design = paper(undefined, { variants: { shy: { art: sheet(10, 6) } } }, { skins: { dots: { label: 'Dots', body: own(1, 1) }, stripes: { label: 'Stripes', body: own(2, 2) } } });
  const [one, two, three] = [1, 2, 3].map(n => fileOf(design, [withSquares(sheet(10, 6), [[n, 0]], 'C')], { n })), all = { colors: { A: '#101010', C: '#202020' }, follows: {} };
  const each = { [madeId(1)]: { colors: { A: '#303030', C: '#404040' }, follows: { C: 'B' }, notIn: ['dots'] }, [madeId(2)]: { colors: { A: '#505050', C: '#606060' }, follows: {}, notIn: [] } };
  const { design: laid, left } = layPlays(frozen(design), [one.play, two.play, three.play], frozen({ ...all, each }));
  assert.deepEqual(left, []);
  assert.deepEqual(laid.plays.map(play => [...new Set(picture(laid, play, 0).values())].sort()), [['#303030', '#c25521'], ['#505050', '#606060'], ['#101010', '#202020']]);
  const inSkin = key => laid.plays.map(play => plays({ design: laid, look: lookFor(laid, key) }, play));
  assert.deepEqual([inSkin('original'), inSkin('dots'), inSkin('stripes')], [[true, true, true], [false, true, false], [true, true, false]]);
});
