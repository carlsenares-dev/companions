// Animations somebody makes for a companion of their own, from the first square to the file and back, as a person meets
// them: what the file says, what the companion plays, what every picture shows, and what never changes by itself. They are
// made with the steps of the editor (createPlayWork), and what is seen is asked of the engine's own drawing (buildCompanion).
//
//   node --test tools/made-plays-outside.test.mjs         EARLIER=<commit> also asks a version from before such animations
//   PLAYS_OUTSIDE=4000 plays so many random orders (400 without it)
import { pretendHost, windowOn } from './lib/kept-window.mjs';   // (first: it brings what the engine needs of a page while it loads)
import { pretendRuntime } from './lib/pretend-runtime.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import { atRest, drawing, marked, NONE } from './lib/drawn-sources.mjs';
import { flat } from './lib/made-plays.mjs';
import { coloredFor } from './lib/made-skins.mjs';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { cleanDesign } from '../engine/design-check.js';
import { withoutPlays } from '../engine/lay-plays.js';
import { isTooLong, LIMITS, readDraft, readKept, readMade, writeDraft, writeMade } from '../engine/made-file.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { withPlays } from '../engine/plays.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { build } from '../maker/plans/free.js';
import { hasRoom } from '../maker/room.js';
import * as draw from '../maker/source.js';

const { keepPlay, MOST, pickMove, playToOpen, removePlay, renamePlay } = draw;
const madeId = 'my-000000000001';
const idAt = number => `my-${String(number).padStart(12, '0')}`;
const [hopId, napId, biteId, strollId, otherId] = [11, 12, 13, 14, 15].map(idAt);
const [skinId, inkId] = [2, 3].map(idAt);
const name = 'Été 東京';
const longest = '👩‍🎨'.repeat(24);                             // (as many characters as a name can have, each of many bytes)
const rose = '#e83c70', grass = '#429951', yellow = '#efbe51', violet = '#7a3fd0';
const LIMBS = ['arms', 'hands', 'armsR', 'handsR', 'legs', 'feet'];
const bytes = text => Buffer.byteLength(text, 'utf8');

// ---------- companions ----------
// All of it painted, the eyes, arms and legs too.
const PEBBLE = ['............', '............', '...BBBBBB...', '..BBBBBBBB..', '..BKWBBKWB..', '..BKKBBKKB..', '..BBBBBBBB..', '.LBBPPPPBBL.', '.LBBBBBBBBL.', '..BBBBBBBB..', '...DD..DD...', '...DD..DD...'];
const EYES = marked([3, 4, 4, 5], [7, 4, 8, 5]), LEGS = marked([3, 10, 4, 11], [7, 10, 8, 11]), ARMS = marked([1, 7, 1, 8], [10, 7, 10, 8]);
const pebble = drawing(PEBBLE, { kind: 'legs', eyes: EYES, legs: LEGS, arms: ARMS });
// Only the body is painted, its eyes, arms and legs are ready ones.
const ready = drawing(PEBBLE.map(row => row.replace(/[KW]/g, 'B').replace(/[LD]/g, '.')), { kind: 'legs', eyes: { how: 'added', style: 'pupil', at: [[3, 4], [7, 4]], color: '#1b2a40' },
  legs: { how: 'added', cols: [3, 7], color: '#1f78c2', length: 2 }, arms: { how: 'added', row: 6, color: '#8b5a2b' } });
const five = await Promise.all(['bit', 'clawd', 'dachshund', 'jellyfish', 'lamp'].map(async who => [who, draw.cleanSource(JSON.parse(await readFile(new URL(`./maker/${who}.json`, import.meta.url), 'utf8')))]));

function built(source, title = name) {
  const answer = build(source, { name: title });
  assert.ok(answer.design, `the companion can be built (${answer.problem ?? 'no design'})`);
  assert.deepEqual(cleanDesign({ ...answer.design, id: madeId }, { made: true }).notes, [], 'the engine takes the whole design');
  return answer;
}
const waiting = source => built(source).plays ?? [];            // [{ id, why }]
const companion = (source, title = name, { design } = built(source, title)) => writeMade({ source, design: { ...design, id: madeId }, built: true });
const read = text => readMade(text, { id: madeId, source: true });
const opens = (source, title = name) => {
  const text = companion(source, title), got = read(text), draft = writeDraft({ name: title, was: null, source }), opened = readDraft(draft);
  assert.ok(!got.problem && !got.locked, `its file opens (${got.problem ?? 'locked'})`);
  assert.ok(!opened.problem && !opened.locked, 'its draft opens');
  assert.deepEqual(got.source, source, 'the file has the same drawing');
  assert.deepEqual(opened.source, source, 'the draft has the same drawing');
  assert.equal(writeMade(got), text, 'written again it is the same file');
  assert.equal(writeDraft(opened), draft, 'written again it is the same draft');
  return got;
};

// ---------- somebody at the editor of animations ----------
// A new one, begun with `way` where there is one like that, else with the first there is. Null where nothing can be begun.
function begin(source, { id = hopId, as = 'idle', title = 'Hop', way = 'hop', view } = {}) {
  const work = createPlayWork({ ...playToOpen(source, built(source).design), id, as, name: title });
  if (work.moments().find(one => one.as === as)?.why !== null) return null;
  if (view) work.look(view);
  const ways = work.ways().map(one => one.id);
  if (!ways.length) return null;
  work.begin(ways.includes(way) ? way : ways[0]);
  return work;
}
const goOn = (source, id) => createPlayWork(playToOpen(source, built(source).design, id));
function dab(work, i, at, color) { work.show(i); work.choose(color); work.press(at); }
function recolor(work, from, to) { work.chooser(from); work.mix(to); work.end(); }
function answer(work) {
  const { out, problem } = work.result();
  assert.equal(problem, null, 'the animation can be kept');
  return out;
}
function keep(source, work, options) {
  const got = keepPlay(source, answer(work), options);
  assert.equal(got.problem, null);
  return got.source;
}
// A new one with one square of its first picture colored, kept.
function add(source, { color = rose, at, pick, ...more } = {}) {
  const work = begin(source, more);
  assert.ok(work, `an animation for "${more.as ?? 'idle'}" can be begun`);
  if (color) dab(work, 0, at ?? squareOf(work, 0), color);
  return keep(source, work, pick === undefined ? {} : { pick });
}
// A square of a picture that has something on it, in the middle of its height; or the first one in a color.
function squareOf(work, i, color) {
  const [grid] = onPaper(work).slice(i), all = grid.flatMap((row, r) => row.flatMap((got, c) => (got && (!color || got === color) ? [[c, r]] : [])));
  return color ? all[0] : all[Math.floor(all.length / 2)];
}
// One for each moment that a companion with legs has.
const FOUR = [[hopId, 'idle', 'Hop'], [napId, 'sleep', 'Nap'], [biteId, 'attack', 'Bite'], [strollId, 'walk', 'Stroll']];
const busy = source => FOUR.reduce((now, [id, as, title]) => add(now, { id, as, title, view: 'front', way: title.toLowerCase() }), source);

// ---------- what is seen ----------
// A picture as rows of colors, null for an empty square.
const painted = (art, colors) => art.map(row => [...row].map(ch => (ch === '.' ? null : colors[ch].toLowerCase())));
const onPaper = work => { const { pictures, colors } = work.row(); return pictures.map(({ art }) => painted(art, colors)); };
// (The paper has more room around the picture than the file: as much on the left as on the right, the rest above.) What is in the
// file of it, and nothing may be on the paper besides.
function onGrid(work) {
  const { out, draft } = work.result(), { art: [row, ...more] } = (out ?? draft).play.pictures[0], w = row.length, h = more.length + 1;
  return onPaper(work).map(grid => {
    const left = Math.floor(grid[0].length / 2) - Math.floor(w / 2), top = grid.length - h, isIn = (r, c) => r >= top && c >= left && c < left + w;
    grid.forEach((all, r) => all.forEach((color, c) => assert.ok(isIn(r, c) || !color, `column ${c}, row ${r} of the paper is ${color}, and it isn't in the file`)));
    return grid.slice(top).map(all => all.slice(left, left + w));
  });
}
const playIn = (source, id) => source.plays?.find(play => play.id === id);
const inFile = (source, id) => playIn(source, id).pictures.map(({ art }) => painted(art, source.colors));
// What the engine draws of them, from the front or the side, with the eyes looking straight ahead.
function played(design, id, skin = 'original') {
  const play = design.plays?.find(one => one.id === id), { body } = design;
  assert.ok(play, `${id} is played`);
  const { variants } = play.view === 'side' ? body.side : body, look = lookFor(design, skin);
  return play.steps.map(([which]) => {
    const { art } = variants[which], grid = art.map(row => [...row].fill(null));
    const { px, L0, bottom } = buildCompanion(design, { view: play.view, face: 1, variant: which, bw: art[0].length, bh: art.length, leg: 0, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', pace: 0,
      outfit: { head: 'none', body: 'none' }, ink: design.skins?.[skin]?.ink }, 0);
    for (const [c, r, tag] of px) {
      const x = c - L0, y = r - bottom + art.length - 1;
      assert.ok(grid[y] && x >= 0 && x < art[0].length, 'nothing is drawn outside the picture');
      grid[y][x] = (tag[0] === '#' ? tag : look.color(tag, 0, 0, 0)).toLowerCase();
    }
    return grid;
  });
}
function sameColors(got, wanted, about = '') {
  assert.equal(got.length, wanted.length, `${about}: as many pictures`);
  wanted.forEach((grid, i) => {
    assert.deepEqual([got[i][0].length, got[i].length], [grid[0].length, grid.length], `${about}: picture ${i} is as large as it was`);
    grid.forEach((row, r) => row.forEach((color, c) => assert.equal(got[i][r][c], color, `${about}: picture ${i}, column ${c}, row ${r} is ${got[i][r][c]}, not ${color}`)));
  });
}
const swapped = (grids, colors) => grids.map(grid => grid.map(row => row.map(color => colors[color] ?? color)));
// What happens at each moment: the id of an animation, or the name of what it does by itself.
function moments({ moves, plays = [] }) {
  const own = as => plays.filter(play => play.as === as).map(play => play.id);
  return { walk: own('walk')[0] ?? moves.walk, fly: own('fly')[0] ?? null, sleep: own('sleep')[0] ?? moves.sleep, attack: own('attack')[0] ?? moves.attack, idle: [...moves.idle, ...own('idle')] };
}
const now = source => moments(built(source).design);
// All of a source but what goes with its animations, and the colors of its drawing with their names.
function besides({ plays, follows, picks, colors, names = {}, ...its }) {
  const used = new Set([its.front, its.side].flatMap(view => [...(view?.art ?? []).join('')]).filter(ch => ch !== '.'));
  return { ...its, colors: Object.fromEntries([...used].map(ch => [ch, [colors[ch], names[ch]]])) };
}
const onlyOwn = source => {
  const letters = Object.keys(source.colors);
  for (const [ch, goes] of Object.entries(source.follows ?? {})) assert.ok(letters.includes(ch) && (letters.includes(goes) || LIMBS.includes(goes)), `${ch} goes along with ${goes}, which is a color of the companion or a limb`);
};

// ---------- a day ----------
test('A hop made for a drawn companion is in its file just as it was colored, and plays now and then beside what the companion does by itself.', () => {
  const work = begin(pebble);
  dab(work, 0, [5, 3], rose);
  dab(work, 2, [4, 7], grass);
  const seen = onGrid(work), out = answer(work), { source, picked, problem } = keepPlay(pebble, out), { design, plays } = built(source);
  assert.equal(problem, null);
  assert.equal(picked, true);
  assert.deepEqual(source.plays.map(play => [play.id, play.name, play.as]), [[hopId, 'Hop', 'idle']]);
  sameColors(inFile(source, hopId), seen, 'in the file');
  sameColors(played(design, hopId), seen, 'played');
  assert.ok(seen.flat(2).includes(rose) && seen.flat(2).includes(grass));
  const [play] = design.plays;
  assert.deepEqual(play.steps.map(([, ms]) => ms), out.play.pictures.map(({ ms }) => ms), 'each picture shows as long as it was set');
  assert.deepEqual([play.label, play.view, play.times], ['Hop', out.play.view, out.play.times]);
  assert.deepEqual(moments(design), { ...now(pebble), idle: [...now(pebble).idle, hopId] });
  assert.deepEqual(plays ?? [], []);
  assert.deepEqual(besides(source), besides(pebble), 'the drawing is as it was');
  onlyOwn(source);
});

test('Saved and opened again, a companion with an animation for every moment is the same to the letter and plays the same.', () => {
  const source = busy(pebble), got = opens(source);
  assert.equal(got.source.plays.length, 4);
  for (const [id] of FOUR) sameColors(played(got.design, id), inFile(source, id), id);
  assert.deepEqual(moments(got.design), { walk: strollId, fly: null, sleep: napId, attack: biteId, idle: [...now(pebble).idle, hopId] });
  assert.equal(companion(got.source), companion(source));
});

test('A drawing that never had an animation is saved to the same text as before, without a word about animations.', () => {
  for (const source of [pebble, ready]) assert.ok(!/"plays"|"follows"/.test(companion(source)));
});

test('Coloring a square in one picture of a kept hop changes that square alone, and the hop keeps its place, its name and its moment.', () => {
  const source = busy(pebble), work = goOn(source, hopId), before = onGrid(work);
  sameColors(before, inFile(source, hopId), 'opened again');
  dab(work, 1, squareOf(work, 1), violet);
  const seen = onGrid(work), next = keep(source, work);
  assert.notDeepEqual(seen, before);
  seen.forEach((grid, i) => { if (i !== 1) assert.deepEqual(grid, before[i], `picture ${i} is as it was`); });
  assert.deepEqual(next.plays.map(play => [play.id, play.name]), source.plays.map(play => [play.id, play.name]));
  assert.deepEqual(next.picks, source.picks);
  const { design } = built(next);
  sameColors(played(design, hopId), seen, 'the hop');
  for (const [id] of FOUR.slice(1)) { assert.deepEqual(playIn(next, id), playIn(source, id)); sameColors(played(design, id), inFile(source, id), id); }
  assert.deepEqual(besides(next), besides(source));
});

test('Another name for an animation is all that changes, and a name of nothing but blanks is none.', () => {
  const source = busy(pebble), next = renamePlay(source, napId, 'Mittagsschlaf 😴');
  assert.deepEqual(next, { ...source, plays: source.plays.map(play => (play.id === napId ? { ...play, name: 'Mittagsschlaf 😴' } : play)) });
  const { design } = built(next), was = built(source).design;
  assert.equal(design.plays.find(play => play.id === napId).label, 'Mittagsschlaf 😴');
  assert.deepEqual({ ...design, plays: design.plays.map(({ label, ...play }) => play) }, { ...was, plays: was.plays.map(({ label, ...play }) => play) });
  opens(next);
  for (const none of ['', '   ', '\u200b']) assert.strictEqual(renamePlay(source, napId, none), source, JSON.stringify(none));
  assert.strictEqual(renamePlay(source, idAt(99), 'Nobody'), source);
});

for (const [id, as, title] of FOUR) {
  test(`Taken out again, the animation for "${as}" leaves the companion as if it had never been made.`, () => {
    for (const start of [pebble, ready]) {
      const source = add(start, { id, as, title, way: title.toLowerCase() }), next = removePlay(source, id);
      assert.notStrictEqual(next, source);
      assert.deepEqual(built(next).design, built(start).design);
      assert.deepEqual({ ...next, picks: { ...next.picks, idle: null } }, { ...start, picks: { ...start.picks, idle: null } }, 'nothing of it is left in the file, no color either');
      assert.strictEqual(removePlay(next, id), next, 'there is none to take out any more');
    }
  });
}

test('A second and a third animation come in after the first, and none of them changes another.', () => {
  let source = pebble;
  const seen = new Map();
  for (const [n, color] of [rose, grass, violet].entries()) {
    const work = begin(source, { id: idAt(20 + n), title: `Hop ${n}` });
    dab(work, n, squareOf(work, n), color);
    seen.set(idAt(20 + n), onGrid(work));
    source = keep(source, work);
    assert.deepEqual(source.plays.map(play => play.id), [...seen.keys()]);
    const { design } = built(source);
    for (const [id, grids] of seen) { sameColors(inFile(source, id), grids, `${id} in the file`); sameColors(played(design, id), grids, `${id} played`); }
    assert.deepEqual(moments(design).idle, [...now(pebble).idle, ...seen.keys()]);
  }
});

test('Undo and Redo go through a day of animations step by step, and at each one the file, the pictures and the moments are as they were then.', () => {
  const history = draw.createHistory(pebble), states = [pebble], step = next => { assert.notStrictEqual(next, history.now()); history.push(next); states.push(next); };
  step(add(history.now()));
  step(add(history.now(), { id: napId, as: 'sleep', title: 'Nap', color: grass }));
  const work = goOn(history.now(), hopId);
  recolor(work, rose, yellow);
  step(keep(history.now(), work));
  step(renamePlay(history.now(), hopId, 'Jump'));
  step(draw.paint(history.now(), 'front', [[5, 3]], violet));
  step(draw.changeColor(history.now(), 'B', '#aa7733'));
  step(pickMove(history.now(), 'sleep', null));
  step(pickMove(history.now(), 'sleep', napId));
  step(removePlay(history.now(), hopId));
  step(removePlay(history.now(), napId));
  const texts = states.map(source => JSON.stringify(source)), files = states.map(source => companion(source));
  const at = i => { assert.strictEqual(history.now(), states[i], `state ${i}`); assert.equal(JSON.stringify(history.now()), texts[i]); assert.equal(companion(history.now()), files[i]); for (const { id } of built(states[i]).design.plays ?? []) sameColors(played(built(states[i]).design, id), inFile(states[i], id), `${id} at ${i}`); };
  for (let i = states.length - 2; i >= 0; i--) { history.undo(); at(i); }
  for (let i = 1; i < states.length; i++) { history.redo(); at(i); }
});

test('Looking at a kept animation and closing it again changes nothing and is no step for Undo.', () => {
  for (const start of [pebble, ready]) {
    const source = busy(start);
    for (const [id] of FOUR) assert.strictEqual(keepPlay(source, answer(goOn(source, id))).source, source, id);
  }
});

test('An animation somebody makes for another moment leaves the old one, which goes on as by itself, and plays at the new one.', () => {
  const source = add(pebble), work = goOn(source, hopId);
  work.moment('sleep');
  const seen = onGrid(work), { source: next, picked } = keepPlay(source, answer(work));
  assert.equal(picked, true);
  assert.deepEqual(now(next), { ...now(pebble), sleep: hopId });
  sameColors(played(built(next).design, hopId), seen, 'asleep');
  assert.ok(!(next.picks.idle ?? []).includes(hopId));
  opens(next);
});

test('An animation kept without being picked is in the file and changes nothing of what the companion does, until somebody picks it.', () => {
  const work = begin(pebble, { id: napId, as: 'sleep', title: 'Nap' });
  dab(work, 0, squareOf(work, 0), rose);
  const seen = onGrid(work), { source, picked, problem } = keepPlay(pebble, answer(work), { pick: false });
  assert.deepEqual([picked, problem], [false, null]);
  assert.deepEqual(built(source).design, built(pebble).design);
  sameColors(inFile(source, napId), seen);
  const again = goOn(source, napId);
  dab(again, 0, squareOf(again, 0), grass);
  const changed = keepPlay(source, answer(again));
  assert.equal(changed.picked, false, 'changed, it still isn\'t picked');
  assert.deepEqual(now(changed.source), now(pebble));
  const chosen = pickMove(source, 'sleep', napId);
  assert.equal(now(chosen).sleep, napId);
  sameColors(played(built(chosen).design, napId), seen);
});

// ---------- what is seen ----------
for (const [who, source] of five) {
  test(`Every picture of the ${who} shows exactly the colors that were on the grid, at every moment, from each view and each beginning.`, () => {
    let count = 0;
    for (const { as, why } of createPlayWork(playToOpen(source, built(source).design)).moments()) {
      if (why) continue;
      const first = createPlayWork({ ...playToOpen(source, built(source).design), as });
      for (const view of first.views()) {
        first.look(view);
        for (const way of first.ways().map(one => one.id)) {
          const work = begin(source, { as, view, way, title: way });
          onGrid(work).forEach((_, i) => { dab(work, i, squareOf(work, i), [rose, grass, violet][i % 3]); });
          const seen = onGrid(work), next = keep(source, work), { design } = built(next), about = `${as}, ${view}, ${way}`;
          assert.deepEqual(waiting(next), [], about);
          sameColors(played(design, hopId), seen, about);
          count++;
        }
      }
    }
    assert.ok(count >= 4, `${count} beginnings`);
  });
}

test('A companion that only stands there looks as if it had no animations, from each side and in each of its skins.', () => {
  for (const [who, start] of [['pebble', pebble], ['ready', ready], ...five]) {
    const dressed = [1, 2].reduce((all, n) => draw.addSkin(all, coloredFor(all, n, { id: idAt(n + 1) })), start);
    assert.equal(dressed.skins.length, 2);
    const plain = built(dressed), full = built(FOUR.reduce((all, [id, as, title]) => (begin(all, { id, as, title }) ? add(all, { id, as, title }) : all), dressed));
    assert.ok(full.design.plays.length >= 2, who);
    // (Its moves aside: an animation has the place of the one somebody picked there.)
    assert.deepEqual({ ...withoutPlays(full.design), moves: null }, { ...plain.design, moves: null }, who);
    assert.deepEqual(withoutPlays(full.design).skins, plain.design.skins, `${who}: its skins`);
    assert.deepEqual(full.skins, plain.skins, `${who}: what is said about them`);
    for (const view of ['front', ...(plain.design.body.side ? ['side'] : [])]) assert.deepEqual(atRest(full.design, view), atRest(plain.design, view), `${who}, ${view}`);
  }
});

// A skin with another color for the body, the arms and the legs.
function skinFor(source, body, arms, legs) {
  const design = withoutPlays(built(source).design), { palette } = design.body, coloring = openColoring(design, { id: skinId, name: 'Sunset' });
  assert.ok(coloring.choose(['B'], body) && coloring.choose([palette.L ? 'L' : 'arms'], arms) && coloring.choose([palette.D ? 'D' : 'legs'], legs));
  return coloring.result();
}
const OWN = { body: '#3db4f5', arms: '#8b5a2b', legs: '#1f78c2' }, WORN = { [OWN.body]: '#cc2211', [OWN.arms]: '#22cc33', [OWN.legs]: '#ddcc11' };

for (const [what, start] of [['painted', pebble], ['ready', ready]]) {
  test(`In a skin the pictures of one with ${what} arms and legs go along with its body, its arms and its legs, and what was colored new stays.`, () => {
    for (const early of [true, false]) {                       // (the skin is there before the animations, or comes after them)
      const skin = skinFor(start, ...Object.values(WORN)), source = early ? busy(draw.addSkin(start, skin)) : draw.addSkin(busy(start), skin), { design, skins } = built(source);
      assert.deepEqual(skins ?? [], []);
      for (const [id] of FOUR) {
        const own = inFile(source, id);
        assert.ok(own.flat(2).includes(rose) && own.flat(2).includes(OWN.arms) && own.flat(2).includes(OWN.legs));
        sameColors(played(design, id), own, 'in its own colors');
        sameColors(played(design, id, skinId), swapped(own, WORN), 'in the skin');
      }
    }
  });
}

test('Single squares colored in a skin stay on the standing companion, and the skin that is kept says nothing of the pictures.', () => {
  const source = busy(pebble), bare = openColoring(withoutPlays(built(source).design), { id: inkId, name: 'Dots' }), whole = openColoring(built(source).design, { id: inkId, name: 'Dots' });
  for (const coloring of [bare, whole]) assert.ok(coloring.paint('front', [[3, 1], [4, 1]], yellow));
  const [one, other] = [bare, whole].map(coloring => draw.addSkin(source, coloring.result()));
  assert.notStrictEqual(one, source);
  assert.deepEqual(other.skins[0].drawings, one.skins[0].drawings, 'also when it was colored with the pictures there');
  assert.deepEqual(built(other).design.skins, built(one).design.skins);
  assert.ok(Object.keys(one.skins[0].drawings).every(which => !which.includes('my-')));
  const { design, skins } = built(one);
  assert.deepEqual(withoutPlays(design).skins[inkId], built(draw.addSkin(pebble, bare.result())).design.skins[inkId]);
  for (const { again = [] } of skins ?? []) assert.ok(again.every(which => !which.includes('my-')), 'no picture is named');
});

test('A square of an eye that somebody colors anew in a picture keeps its color, also when the companion\'s own eyes are changed afterwards.', () => {
  for (const start of [pebble, ready]) {
    const work = begin(start, { way: 'still' });
    dab(work, 0, squareOf(work, 0, '#1b2a40'), rose);
    const seen = onGrid(work), source = keep(start, work);
    assert.ok(seen.flat(2).includes(rose) && seen.flat(2).includes('#ffffff'), 'a part of an eye is colored, not all of it');
    onlyOwn(source);
    sameColors(played(built(source).design, hopId), seen, 'first');
    for (const eyes of [NONE, marked([3, 4, 3, 4], [8, 4, 8, 4]), { how: 'added', style: 'block', at: [[4, 3], [7, 3]], w: 1, h: 2, color: grass }]) {
      const next = draw.setPart(source, 'front', 'eyes', eyes);
      assert.notStrictEqual(next, source);
      assert.deepEqual(waiting(next), []);
      sameColors(played(built(next).design, hopId), seen, `eyes ${eyes.how}`);
      opens(next);
    }
    const repainted = draw.paint(source, 'front', [[3, 4], [3, 5]], violet);
    sameColors(played(built(repainted).design, hopId), seen, 'painted over');
  }
});

// ---------- the companion is changed afterwards ----------
const LATER = [
  ['a stroke', source => draw.paint(source, 'front', [[5, 3], [6, 3]], yellow)],
  ['an erased square', source => draw.paint(source, 'front', [[5, 6]], null)],
  ['a filled area', source => draw.fill(source, 'front', [5, 3], yellow)],
  ['a shift', source => draw.shift(source, 'front', 1, -1)],
  ['more empty room', source => draw.resize(source, 'front', { top: 1, right: 3 })],
  ['turning it over', source => draw.flip(source, 'front', [2, 2, 6, 9], 'across')],
  ['turning it upside down', source => draw.flip(source, 'front', [2, 2, 9, 9], 'down')],
  ['moving a piece', source => draw.move(source, 'front', [4, 7, 7, 7], 0, -4)],
  ['laying something on it', source => draw.lay(source, 'front', { cells: [[0, 0, grass], [1, 0, violet]] }, [4, 8])],
  ['no eyes', source => draw.setPart(source, 'front', 'eyes', NONE)],
  ['eyes somewhere else', source => draw.setPart(source, 'front', 'eyes', marked([4, 6, 4, 6], [7, 6, 7, 6]))],
  ['ready arms somewhere else', source => draw.setPart(source, 'front', 'arms', { how: 'added', row: 4, color: OWN.arms })],
  ['ready legs somewhere else', source => draw.setPart(source, 'front', 'legs', { how: 'added', cols: [2, 8], color: OWN.legs, length: 1 })],
  ['no arms', source => draw.setPart(source, 'front', 'arms', NONE)],
  ['no legs', source => draw.setPart(source, 'front', 'legs', NONE)],
  ['a mouth', source => draw.setPart(source, 'front', 'mouth', [4, 7, 7, 7])],
  ['a side without a face', source => draw.setSide(source, { from: 'plain' })],
  ['a firm body', source => draw.setFirm(source, true)],
];
for (const [what, start] of [['painted', pebble], ['ready', ready]]) {
  test(`Whatever is painted, moved, turned over or set anew on a companion with ${what} limbs, its pictures go on showing what they showed.`, () => {
    const source = busy(start), wrong = [];
    for (const [about, change] of LATER) {
      try {
        const next = change(source);
        assert.notStrictEqual(next, source, 'something changes');
        assert.deepEqual(next.plays, source.plays, 'the pictures in the file stay');
        const { design, plays = [] } = built(next);
        assert.deepEqual(plays, [], 'all of them can still be played');
        for (const [id] of FOUR) { sameColors(inFile(next, id), inFile(source, id), id); sameColors(played(design, id), inFile(source, id), id); }
        opens(next);
      } catch (error) { wrong.push(`${about}: ${error.message.split('\n')[0]}`); }
    }
    assert.deepEqual(wrong, []);
  });
}

for (const [what, start] of [['painted', pebble], ['ready', ready]]) {
  for (const [part, value] of [['arms', { how: 'added', row: 6, color: '#22cc33' }], ['legs', { how: 'added', cols: [3, 7], color: '#ddcc11', length: 2 }]]) {
    // (The color of ready ones is one of the companion's, so it's changed in the pictures as any other is. The file keeps what was painted.)
    test(`When ${what} ${part} give way to ready ones in another color, the ${part} in the pictures ${what === 'ready' ? 'have it, too' : 'stay as they were colored'}.`, () => {
      const source = busy(start), next = draw.setPart(source, 'front', part, value), { design } = built(next);
      assert.notStrictEqual(next, source);
      assert.deepEqual(waiting(next), []);
      for (const [id] of FOUR) { sameColors(inFile(next, id), inFile(source, id), `${id} in the file`); sameColors(played(design, id), what === 'ready' ? swapped(inFile(source, id), { [OWN[part]]: value.color }) : inFile(source, id), `${id} played`); }
      opens(next);
    });
  }
}

test('A color changed on the companion is changed in its pictures, too, and no other color is.', () => {
  for (const start of [pebble, ready]) {
    const source = busy(start);
    for (const letter of Object.keys(source.colors)) {          // (also one that only the pictures have)
      const was = source.colors[letter].toLowerCase(), next = draw.changeColor(source, letter, '#010203'), { design } = built(next);
      assert.deepEqual(waiting(next), []);
      for (const [id] of FOUR) {
        const wanted = playIn(source, id).pictures.map(({ art }) => art.map(row => [...row].map(ch => (ch === '.' ? null : ch === letter ? '#010203' : source.colors[ch].toLowerCase()))));
        sameColors(inFile(next, id), wanted, `${id} in the file, ${was} changed`);
        sameColors(played(design, id), wanted, `${id} played, ${was} changed`);
      }
      opens(next);
    }
  }
});

for (const [part, was] of [['arms', OWN.arms], ['legs', OWN.legs]]) {
  for (const [what, change] of [
    ['gets another color', (source, letter) => draw.changeColor(source, letter, '#010203')],
    ['is made one with a color of the body', (source, letter) => { const next = draw.paint(source, 'front', [[5, 3]], '#010203'); return draw.mergeColors(next, letter, Object.keys(next.colors).find(ch => next.colors[ch] === '#010203')); }],
  ]) {
    test(`When the color of ready ${part} ${what}, the pictures show that color, and go on showing it in a skin with other ${part}.`, () => {
      const source = draw.addSkin(busy(ready), skinFor(ready, ...Object.values(WORN))), letter = Object.keys(source.follows).find(ch => source.follows[ch] === part), next = change(source, letter), { design } = built(next);
      const { [was]: gone, ...others } = WORN;
      assert.ok(letter && gone);
      for (const [id] of FOUR) {
        const own = swapped(inFile(source, id), { [was]: '#010203' });
        sameColors(inFile(next, id), own, 'in the file');
        sameColors(played(design, id), own, 'played');
        sameColors(played(design, id, skinId), swapped(own, others), 'in the skin');
      }
      opens(next);
    });
  }
}

test('Two colors made one are one in the pictures, too: what had the first shows the second, and goes along with it in a skin.', () => {
  const source = busy(pebble), next = draw.mergeColors(source, 'P', 'B'), pink = '#ff8fb0';
  assert.notStrictEqual(next, source);
  const dressed = draw.addSkin(next, skinFor(next, ...Object.values(WORN)));
  opens(dressed);
  onlyOwn(dressed);
  for (const [id] of FOUR) {
    const own = swapped(inFile(source, id), { [pink]: OWN.body });
    assert.ok(inFile(source, id).flat(2).includes(pink));
    sameColors(inFile(next, id), own, 'in the file');
    sameColors(played(built(next).design, id), own, 'played');
    sameColors(played(built(dressed).design, id, skinId), swapped(own, WORN), 'in a skin');
  }
});

test('A color only the pictures have can be made one with a color of the companion, or the other way round, and only its squares change.', () => {
  const source = busy(pebble), letter = Object.keys(source.colors).find(ch => source.colors[ch].toLowerCase() === rose);
  assert.ok(letter && !pebble.colors[letter]);
  for (const [from, into] of [[letter, 'B'], [letter, 'L'], ['P', letter], ['L', letter]]) {
    const next = draw.mergeColors(source, from, into), was = source.colors[from].toLowerCase(), is = source.colors[into].toLowerCase(), { design } = built(next);
    assert.notStrictEqual(next, source);
    for (const [id] of FOUR) {
      const wanted = swapped(inFile(source, id), { [was]: is });
      sameColors(inFile(next, id), wanted, `${was} into ${is}, in the file`);
      sameColors(played(design, id), wanted, `${was} into ${is}, played`);
    }
    onlyOwn(next);
    opens(next);
  }
});

test('A color that only pictures still have is never given to something else that is painted later.', () => {
  const source = busy(pebble), pink = PEBBLE.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === 'P' ? [[c, r]] : [])));
  let next = draw.paint(source, 'front', pink, OWN.body);
  for (let n = 0; n < 40; n++) next = draw.paint(next, 'front', [[4 + n % 4, 6 + Math.floor(n / 4) % 3]], `#${(0x305010 + n * 4099).toString(16)}`);
  assert.deepEqual(next.plays, source.plays);
  for (const [id] of FOUR) { sameColors(inFile(next, id), inFile(source, id), id); sameColors(played(built(next).design, id), inFile(source, id), id); }
  opens(next);
});

test('A walk waits while the companion floats and flying waits while it doesn\'t, each says why, and each is back when it can be played again.', () => {
  const walks = add(pebble, { id: strollId, as: 'walk', title: 'Stroll', view: 'front' }), floats = draw.setKind(walks, 'floats', 3);
  assert.deepEqual(waiting(floats), [{ id: strollId, why: 'kind' }]);
  assert.deepEqual(now(floats), now(draw.setKind(pebble, 'floats', 3)), 'it moves as one that floats does by itself');
  assert.deepEqual(floats.plays, walks.plays);
  const both = add(floats, { id: otherId, as: 'fly', title: 'Glide', color: grass });
  assert.equal(now(both).fly, otherId);
  assert.deepEqual(waiting(both), [{ id: strollId, why: 'kind' }]);
  opens(both);
  const back = draw.setKind(both, 'legs');
  assert.deepEqual(waiting(back), [{ id: otherId, why: 'kind' }]);
  assert.equal(now(back).walk, strollId);
  sameColors(played(built(back).design, strollId), inFile(walks, strollId));
  opens(back);
});

test('A companion that gets one colored column more can\'t play its pictures any more, says so, and plays them again after Undo or when the column is gone.', () => {
  const source = busy(pebble), history = draw.createHistory(source), wide = draw.paint(source, 'front', [[10, 5], [10, 6]], OWN.body);
  // (The body reaches from column 2 to 9: one more on the right makes it nine wide.)
  assert.equal(built(wide).design.body.art[0].length % 2, 1);
  history.push(wide);
  assert.deepEqual(waiting(wide).map(({ id, why }) => [id, why]).sort(), FOUR.map(([id]) => [id, 'size']).sort());
  assert.deepEqual(now(wide), now(removePlay(removePlay(removePlay(removePlay(wide, hopId), napId), biteId), strollId)), 'it does everything as by itself');
  assert.deepEqual(wide.plays, source.plays);
  opens(wide);
  history.undo();
  const fits = draw.paint(wide, 'front', [[10, 5], [10, 6]], null);
  for (const again of [history.now(), fits]) {
    assert.deepEqual(waiting(again), []);
    for (const [id] of FOUR) sameColors(played(built(again).design, id), inFile(source, id), id);
  }
});

test('Flying waits when the drawing gets a row more, while a hop goes on: a flying picture has to be as large as the companion.', () => {
  const start = drawing(PEBBLE.slice(0, 10).map(row => row.replace(/L/g, '.')), { kind: 'floats', height: 3, eyes: EYES }), fly = add(add(start), { id: otherId, as: 'fly', title: 'Glide', view: 'front', color: grass }), next = draw.paint(fly, 'front', [[5, 1], [6, 1]], OWN.body);
  assert.deepEqual(waiting(fly), []);
  assert.equal(now(fly).fly, otherId);
  assert.deepEqual(waiting(next), [{ id: otherId, why: 'size' }]);
  assert.equal(now(next).fly, null);
  sameColors(played(built(next).design, hopId), inFile(fly, hopId));
  assert.deepEqual(waiting(draw.paint(next, 'front', [[5, 1], [6, 1]], null)), []);
});

test('An animation seen from the side waits as soon as the companion has no side, and plays again with the side.', () => {
  const work = begin(pebble, { id: strollId, as: 'walk', title: 'Stroll', view: 'side' });
  dab(work, 0, squareOf(work, 0), rose);
  const seen = onGrid(work), source = add(keep(pebble, work)), turned = draw.setFacing(source, true);
  assert.equal(playIn(source, strollId).view, 'side');
  assert.deepEqual(waiting(source), []);
  assert.deepEqual(waiting(turned), [{ id: strollId, why: 'size' }]);
  assert.equal(now(turned).walk, now(draw.setFacing(pebble, true)).walk);
  sameColors(played(built(turned).design, hopId), inFile(source, hopId));
  const back = draw.setFacing(turned, false);
  assert.deepEqual(waiting(back), []);
  sameColors(played(built(back).design, strollId), seen);
});

// Pictures of the standing pebble that all differ in one square, in letters of its own colors.
const manyOf = (count, from = 0) => Array.from({ length: count }, (_, i) => PEBBLE.slice(2).map((row, r) => (r === 1 + Math.floor((from + i) / 8) ? row.slice(0, 2 + (from + i) % 8) + 'P' + row.slice(3 + (from + i) % 8) : row)));
const fileWith = (source, plays, picks) => { const next = { ...source, plays, picks: { ...source.picks, ...picks } }; assert.deepEqual(draw.cleanSource(next), next, 'the test\'s own file is a good one'); return next; };

test('An animation with a picture that shows nothing waits and says so, and everything else plays.', () => {
  const empty = [PEBBLE.slice(2), PEBBLE.slice(2).map(row => '.'.repeat(row.length))], nap = { ...flat('sleep', empty), id: napId }, hop = { ...flat('idle', manyOf(2)), id: hopId };
  const source = fileWith(pebble, [nap, hop], { sleep: napId, idle: [hopId] });
  assert.deepEqual(waiting(source), [{ id: napId, why: 'empty' }]);
  assert.equal(now(source).sleep, now(pebble).sleep);
  sameColors(played(built(source).design, hopId), inFile(source, hopId));
  opens(source);
});

test('When there are more pictures than a companion can have, the last ones picked wait for room, and come in as soon as others go.', () => {
  const [one, two] = [idAt(31), idAt(32)], plays = [{ ...flat('idle', manyOf(20)), id: one }, { ...flat('idle', manyOf(20, 20)), id: two }, { ...flat('sleep', manyOf(20, 40)), id: napId }];
  const source = fileWith(pebble, plays, { idle: ['peekaboo', one, two], sleep: napId });
  // (Sleep goes in before what comes now and then, whatever was made first.)
  assert.deepEqual(waiting(source), [{ id: two, why: 'room' }]);
  assert.deepEqual(now(source), { ...now(pebble), sleep: napId, idle: ['peekaboo', one] });
  assert.deepEqual(waiting(pickMove(source, 'idle', ['peekaboo', two, one])), [{ id: one, why: 'room' }], 'in the order they were picked');
  opens(source);
  for (const next of [removePlay(source, one), pickMove(source, 'sleep', null), pickMove(source, 'idle', [two])]) {
    assert.deepEqual(waiting(next), []);
    sameColors(played(built(next).design, two), inFile(source, two), 'there is room now');
  }
});

// ---------- animations that share colors ----------
test('Of two animations with the same new color, the one that gets another color leaves the other one as it was, whichever was made first.', () => {
  const source = add(add(pebble), { id: napId, as: 'sleep', title: 'Nap' });
  for (const [changed, stays] of [[hopId, napId], [napId, hopId]]) {
    const work = goOn(source, changed);
    recolor(work, rose, grass);
    recolor(work, OWN.body, violet);
    const seen = onGrid(work), next = keep(source, work), { design } = built(next);
    assert.deepEqual(seen, swapped(inFile(source, changed), { [rose]: grass, [OWN.body]: violet }));
    sameColors(played(design, changed), seen, 'the changed one');
    sameColors(inFile(next, stays), inFile(source, stays), 'the other one in the file');
    sameColors(played(design, stays), inFile(source, stays), 'the other one');
    assert.deepEqual(besides(next), besides(source), 'the companion is as it was');
    opens(next);
  }
});

test('Taking out one of two animations with the same colors changes nothing of the other, and the color only they had goes with the second.', () => {
  const source = add(add(pebble), { id: napId, as: 'sleep', title: 'Nap' }), has = (one, color) => Object.values(one.colors).some(value => value.toLowerCase() === color);
  for (const [gone, stays] of [[hopId, napId], [napId, hopId]]) {
    const next = removePlay(source, gone);
    sameColors(played(built(next).design, stays), inFile(source, stays));
    assert.ok(has(next, rose));
    opens(next);
    const none = removePlay(next, stays);
    assert.ok(!has(none, rose));
    assert.deepEqual(none.colors, pebble.colors);
  }
});

test('Two animations that were both begun before either was kept show their own colors, whatever letters they came with.', () => {
  for (const start of [pebble, ready]) {
    const works = [[hopId, 'idle', rose], [napId, 'sleep', grass], [biteId, 'attack', violet]].map(([id, as, color]) => { const work = begin(start, { id, as, title: as }); dab(work, 0, squareOf(work, 0), color); return [id, work]; });
    const source = works.reduce((all, [, work]) => keep(all, work), start), { design } = built(source);
    for (const [id, work] of works) { sameColors(inFile(source, id), onGrid(work), `${id} in the file`); sameColors(played(design, id), onGrid(work), `${id} played`); }
    opens(source);
  }
});

test('An animation that says nothing of a color that goes along with the arms in another one gets that color for itself, and the other still goes along.', () => {
  const source = add(ready), letter = Object.keys(source.follows).find(ch => source.follows[ch] === 'arms'), work = begin(source, { id: napId, as: 'sleep', title: 'Nap', way: 'still' }), out = answer(work);
  assert.ok(letter && out.play.pictures.some(({ art }) => art.join('').includes(letter)), 'both have the arms\' color');
  const { [letter]: gone, ...follows } = out.follows, { source: next, problem } = keepPlay(source, { ...out, follows });
  assert.equal(gone, 'arms');
  assert.equal(problem, null);
  assert.deepEqual(playIn(next, hopId), playIn(source, hopId));
  assert.equal(next.follows[letter], 'arms');
  const dressed = draw.addSkin(next, skinFor(ready, ...Object.values(WORN))), { design } = built(dressed);
  sameColors(played(design, hopId, skinId), swapped(inFile(source, hopId), WORN), 'the first one in a skin');
  sameColors(played(built(next).design, napId), onGrid(work), 'the new one');
});

// ---------- which one is picked ----------
test('The first animation picked for now and then joins what the companion does by itself, and going back to that leaves the animation in the file.', () => {
  for (const [who, start] of [['pebble', pebble], ...five]) {
    const source = add(start, { pick: false }), next = pickMove(source, 'idle', hopId);
    assert.deepEqual(now(source), now(start), who);
    assert.deepEqual(now(next).idle, [...now(start).idle, hopId], who);
    assert.deepEqual(next.picks.idle, [...now(start).idle, hopId], who);
    const back = pickMove(next, 'idle', null);
    assert.deepEqual(now(back), now(start), who);
    assert.deepEqual(back.plays, source.plays, who);
  }
});

test('With twelve things picked for now and then, one more animation is kept but not picked, and it can be picked once another is gone.', () => {
  let source = pebble;
  const own = now(pebble).idle.length, ids = Array.from({ length: MOST.idle - own }, (_, n) => idAt(40 + n));
  for (const id of ids) source = add(source, { id, way: 'still', title: id.slice(-2) });
  assert.equal(source.picks.idle.length, MOST.idle);
  const work = begin(source, { id: otherId, way: 'still', title: 'One more' }), { source: full, picked, problem } = keepPlay(source, answer(work));
  assert.deepEqual([picked, problem], [false, null]);
  assert.deepEqual(playIn(full, otherId).name, 'One more');
  assert.deepEqual(now(full), now(source));
  assert.strictEqual(pickMove(full, 'idle', otherId), full, 'there is no room among the picks');
  opens(full);
  const next = pickMove(removePlay(full, ids[0]), 'idle', otherId);
  assert.deepEqual(now(next).idle, [...now(pebble).idle, ...ids.slice(1), otherId]);
  sameColors(played(built(next).design, otherId), onGrid(work));
});

test('When a picked animation is taken out, the companion sleeps, walks and bites as by itself, not as somebody had picked before.', () => {
  for (const [id, as, title] of FOUR.slice(1)) {
    const other = Object.keys(MADE_MOVES).find(move => MADE_MOVES[move].as.includes(as) && now(pickMove(pebble, as, move))[as] !== now(pebble)[as]);
    assert.ok(other, `there is something else to pick for ${as}`);
    const source = add(pickMove(pebble, as, other), { id, as, title });
    assert.equal(now(source)[as], id);
    assert.equal(now(removePlay(source, id))[as], now(pebble)[as], as);
    assert.deepEqual(removePlay(source, id).picks[as], undefined, `${as}: nothing is picked there any more`);
  }
});

test('A companion with only its animations left for now and then plays just those, and does what it does by itself when none of them can be played.', () => {
  const source = pickMove(add(add(pebble), { id: otherId, title: 'Other' }), 'idle', [otherId, hopId]), { design } = built(source);
  assert.deepEqual(design.moves.idle, []);
  assert.deepEqual(moments(design).idle, [otherId, hopId]);
  assert.deepEqual(withPlays({ ...design, id: madeId }).moves.idle.length, 2, 'the engine knows of both');
  opens(source);
  const wide = draw.paint(source, 'front', [[10, 5]], OWN.body);
  assert.deepEqual(waiting(wide).map(({ why }) => why), ['size', 'size']);
  assert.deepEqual(now(wide).idle, now(draw.paint(pebble, 'front', [[10, 5]], OWN.body)).idle);
  assert.ok(now(wide).idle.length > 0);
  assert.deepEqual(wide.picks.idle, [otherId, hopId], 'the picks wait');
  const last = removePlay(removePlay(source, hopId), otherId);
  assert.deepEqual(now(last), now(pebble));
});

test('Only an animation the companion has, and only for the moment it was made for, can be picked; anything else changes nothing.', () => {
  const source = busy(pebble);
  for (const [as, id] of [['walk', napId], ['fly', strollId], ['sleep', hopId], ['attack', idAt(99)], ['sleep', idAt(99)], ['idle', idAt(99)], ['idle', napId], ['hop', hopId]]) {
    const next = pickMove(source, as, id);
    assert.strictEqual(next, source, `${id} for ${as}`);
  }
  const move = pickMove(source, 'sleep', now(pebble).sleep);
  assert.equal(now(move).sleep, now(pebble).sleep);
  assert.deepEqual(move.plays, source.plays, 'a move in its place leaves the animation in the file');
  assert.equal(now(pickMove(move, 'sleep', napId)).sleep, napId);
});

// ---------- files ----------
// The pebble with animations that aren't picked, so many that `write` of it has exactly `wanted` bytes. (A letter of two bytes in the
// place of one of one byte makes it one longer.)
const TWO = [...draw.PAINT_LETTERS].find(ch => bytes(ch) === 2);
function filled(wanted, start = pebble, write = source => companion(source)) {
  const from = (start.plays ?? []).length, colors = { ...start.colors, [TWO]: start.colors[TWO] ?? violet };
  const make = (count, extra) => {
    const plays = [...start.plays ?? []];
    for (let n = 0; n < count; n++) plays.push({ ...flat('sleep', Array.from({ length: 24 }, () => Array.from({ length: 40 }, () => { const wide = Math.min(40, extra); extra -= wide; return TWO.repeat(wide) + 'B'.repeat(40 - wide); }))), id: idAt(100 + from + n), name: `Filler ${n}` });
    return draw.cleanSource({ ...start, colors, plays });
  };
  for (let count = 1; count + from <= MOST.plays; count++) {
    const extra = wanted - bytes(write(make(count, 0)));
    if (extra < 0 || extra > count * 24 * 40 * 40) continue;
    const source = make(count, extra);
    assert.equal(bytes(write(source)), wanted, 'the test\'s own file has as many bytes as it should');
    return source;
  }
  throw new Error('No such file can be made');
}

test('A companion whose file is full to the last byte opens with all its animations, and one byte more is refused before it is kept.', () => {
  for (const over of [-1, 0, 1]) {
    const source = filled(LIMITS.file + over, add(pebble)), text = companion(source);
    assert.equal(hasRoom(source, name, add(pebble)), over <= 0, `${over} bytes from the limit`);
    assert.equal(isTooLong(text), over > 0);
    if (over <= 0) { const got = opens(source); assert.equal(got.source.plays.length, source.plays.length); sameColors(played(got.design, hopId), inFile(add(pebble), hopId)); }
  }
});

test('On a full file a new animation, a changed picture and a new skin don\'t go in, nothing changes, and making something smaller still does.', () => {
  const source = filled(LIMITS.file, draw.addSkin(add(pebble), coloredFor(pebble, 1, { id: skinId }))), before = companion(source), history = draw.createHistory(source);
  const work = goOn(source, hopId);
  dab(work, 1, squareOf(work, 1), yellow);
  const changed = keepPlay(source, answer(work)), more = keepPlay(source, answer(begin(source, { id: napId, as: 'sleep', title: 'Nap' })));
  assert.deepEqual([changed.problem, more.problem], [null, null], 'as an animation nothing is wrong with them');
  for (const [about, next] of [['a changed picture', changed.source], ['one more', more.source], ['a longer name', renamePlay(source, hopId, 'Hop hop hop')], ['a skin', draw.addSkin(source, coloredFor(pebble, 2, { id: inkId }))]]) {
    assert.notStrictEqual(next, source, about);
    assert.equal(hasRoom(next, name, source), false, about);
    if (hasRoom(next, name, source)) history.push(next);
  }
  assert.strictEqual(history.now(), source);
  assert.equal(companion(source), before);
  for (const [about, next] of [['one taken out', removePlay(source, hopId)], ['a shorter name', renamePlay(source, hopId, 'H')], ['the skin taken out', draw.removeSkin(source, skinId)]]) {
    assert.equal(hasRoom(next, name, source), true, about);
    opens(next);
  }
});

test('Skins and animations that come in one after the other until the file is full can be saved and opened after each one, also with the longest name.', () => {
  // (It begins with animations that nearly fill it, and that nobody picked.)
  let source = filled(LIMITS.file - 16000, pebble, one => companion(one, longest)), kept = 0, refused = 0;
  for (let n = 0; n < 40 && refused < 6; n++) {
    let next;
    if (n % 3 === 2 && (source.skins?.length ?? 0) < MOST.skins) next = draw.addSkin(source, coloredFor(pebble, n, { id: idAt(200 + n) }));
    else {
      if ((source.plays?.length ?? 0) >= MOST.plays) break;
      // (Only the first ones are picked, or the companion would have too many pictures before the file is full.)
      const work = begin(source, { id: idAt(300 + n), as: n % 3 ? 'sleep' : 'idle', title: `Number ${n}` });
      onGrid(work).forEach((_, i) => dab(work, i, squareOf(work, i), [rose, grass, violet, yellow][(n + i) % 4]));
      const got = keepPlay(source, answer(work), { pick: n < 4 });
      assert.equal(got.problem, null);
      next = got.source;
    }
    assert.notStrictEqual(next, source);
    // (Nobody has named it yet.)
    if (!hasRoom(next, null, source)) { refused++; continue; }
    source = next;
    kept++;
    opens(source, longest);
    assert.ok(!readKept(companion(source, longest), { id: madeId, source: true }).problem);
  }
  assert.ok(kept > 3 && refused > 0, `${kept} went in and ${refused} didn't`);
  assert.ok((source.skins?.length ?? 0) > 0 && source.plays.length > 0);
});

test('A nameless companion is only let in as large as it can still be with the longest name.', () => {
  const start = add(pebble), over = filled(LIMITS.file + 1, start, source => companion(source, longest)), well = filled(LIMITS.file - 3000, start, source => companion(source, longest));
  assert.equal(hasRoom(over, null, start), false);
  assert.equal(hasRoom(well, null, start), true);
  opens(well, longest);
});

// A file with one thing wrong is locked, as nothing may write over it, or refused. The same goes for its draft.
function expectLock(source, changed, about, good = built(source)) {
  const text = companion(changed, name, good), draft = writeDraft({ name, was: null, source: changed });
  for (const [what, got] of [['its file', read(text)], ['the menu\'s reader', readKept(text, { id: madeId, source: true })], ['its draft', readDraft(draft)]]) assert.ok(got.locked || got.problem, `${about}: ${what} is locked`);
}
const full = busy(pebble);
const withPlay = (which, change) => { const next = structuredClone(full), play = next.plays.find(one => one.id === which); next.plays = next.plays.map(one => (one === play ? change(play) ?? play : one)); return next; };
const first = change => play => { change(play.pictures[0], play); };
const WRONG = [
  ...['my-00000000000', 'my-0000000000000', 'my-00000000000A', 'hop', '', 7, null].map(id => [`the id ${JSON.stringify(id)}`, hopId, play => ({ ...play, id })]),
  ...['', 24, null, 'x'.repeat(25), ['Hop']].map(title => [`the name ${JSON.stringify(title)}`, hopId, play => ({ ...play, name: title })]),
  ...['party', 'hop', 'pointer', '', null, ['idle'], '__proto__'].map(as => [`the moment ${JSON.stringify(as)}`, hopId, play => ({ ...play, as })]),
  ...['left', 'back', '', null, 1].map(view => [`the view ${JSON.stringify(view)}`, hopId, play => ({ ...play, view })]),
  ...[false, 1, 'true', null].map(back => [`"back": ${JSON.stringify(back)}`, hopId, play => ({ ...play, back })]),
  ...[[], null, {}, 'pictures', [null], [7]].map(pictures => [`the pictures ${JSON.stringify(pictures)}`, hopId, play => ({ ...play, pictures })]),
  ['twenty-five pictures', hopId, play => ({ ...play, pictures: Array(25).fill({ ...play.pictures[0], ms: 80 }), times: 1 })],
  ['a walk of one picture', strollId, play => ({ ...play, pictures: play.pictures.slice(0, 1) })],
  ...[79, 5001, 100.5, '100', null, -200].map(ms => [`${JSON.stringify(ms)} ms`, hopId, first(picture => { picture.ms = ms; })]),
  ...[[], null, 'BB', [5], [[]], ['']].map(art => [`the squares ${JSON.stringify(art)}`, hopId, first(picture => { picture.art = art; })]),
  ['rows of two lengths', hopId, first(picture => { picture.art[0] += 'B'; })],
  ['a picture larger than the others', hopId, first(picture => { picture.art.push(picture.art[0]); })],
  ['pictures 49 wide', napId, play => ({ ...play, pictures: play.pictures.map(picture => ({ ms: picture.ms, art: ['B'.repeat(49)] })) })],
  ['pictures 49 high', napId, play => ({ ...play, pictures: play.pictures.map(picture => ({ ms: picture.ms, art: Array(49).fill('BB') })) })],
  ...['z', '~', ' ', 'é', '😀'].map(ch => [`a letter ${JSON.stringify(ch)} nobody knows`, hopId, first(picture => { picture.art[5] = ch + picture.art[5].slice(1); })]),
  ...[{ cols: [5, 2], top: 1 }, { cols: [0, 99], top: 1 }, { cols: [1, 2], top: 99 }, { cols: [1], top: 1 }, { cols: [1, 2] }, null, 4].map(head => [`the hat at ${JSON.stringify(head)}`, hopId, first(picture => { picture.head = head; })]),
  ...[1, 97, 96.5, '8', null].map(stride => [`a stride of ${JSON.stringify(stride)}`, strollId, play => ({ ...play, stride })]),
  ...[0, 21, 1.5, '2', null].map(times => [`${JSON.stringify(times)} rounds`, hopId, play => ({ ...play, times })]),
  ['more than twenty seconds', hopId, play => ({ ...play, times: 5, pictures: play.pictures.map(picture => ({ ...picture, ms: 5000 })) })],
  ...[-1, 24, 0.5, '0', null].map(hit => [`the bug hit at ${JSON.stringify(hit)}`, biteId, play => ({ ...play, hit })]),
  ['rounds for a nap', napId, play => ({ ...play, times: 2 })],
  ['rounds for a dance', hopId, play => ({ ...play, as: 'dance' })],
  ['a stride for a dance', napId, play => ({ ...play, as: 'dance', stride: 4 })],
  ['a dance of more than eight seconds', hopId, ({ times, back, ...play }) => ({ ...play, as: 'dance', pictures: [4000, 4001].map(ms => ({ ...play.pictures[0], ms })) })],
  ['a word from a later version', hopId, play => ({ ...play, sound: 'boing' })],
  ['a word from a later version in a picture', hopId, first(picture => { picture.glow = true; })],
];

test('A stranger\'s animation with anything wrong in it locks the file or has it refused, and never lets anything be thrown.', () => {
  opens(full);
  const missed = [], good = built(full);
  for (const [about, which, change] of WRONG) {
    try { expectLock(full, withPlay(which, change), about, good); } catch (error) { missed.push(error.message.split('\n')[0]); }
  }
  for (const word of ['__proto__', 'constructor', 'toString']) {
    const next = withPlay(hopId, play => { Object.defineProperty(play, word, { value: { a: 1 }, enumerable: true }); });
    try { expectLock(full, next, word, good); } catch (error) { missed.push(error.message.split('\n')[0]); }
  }
  for (const plays of [null, {}, 'plays', 4, [...full.plays, null], [...full.plays, 7], [[]]]) {
    try { expectLock(full, { ...full, plays }, `the animations ${JSON.stringify(plays)?.slice(0, 20)}`, good); } catch (error) { missed.push(error.message.split('\n')[0]); }
  }
  assert.deepEqual(missed, []);
});

test('What an animation says its colors go along with has to be a color of the companion or a limb, or the file is locked.', () => {
  const good = built(full), extra = [...draw.PAINT_LETTERS].find(ch => !full.colors[ch]), missed = [];
  assert.ok(extra);
  // (The last letter is one that only a built design has, for a painted eye.)
  const own = Object.keys(good.design.body.palette).find(ch => !full.colors[ch]);
  assert.ok(own);
  for (const follows of [null, [], 'B', 7, { ...full.follows, [extra]: 'B' }, { ...full.follows, B: extra }, { ...full.follows, B: 'wings' }, { ...full.follows, B: 'eyes' }, { ...full.follows, B: null }, { ...full.follows, B: ['B'] }, { ...full.follows, arms: 'B' }, { ...full.follows, B: '' }, { ...full.follows, K: own }]) {
    try { expectLock(full, { ...full, follows }, JSON.stringify(follows), good); } catch (error) { missed.push(error.message.split('\n')[0]); }
  }
  assert.deepEqual(missed, []);
});

test('Sixteen animations can be kept, a seventeenth is refused with the reason and changes nothing, and a file with seventeen is locked.', () => {
  let source = pebble;
  for (let n = 0; n < MOST.plays; n++) source = add(source, { id: idAt(40 + n), way: 'still', title: `Number ${n}`, pick: false });
  assert.equal(MOST.plays, 16);
  assert.equal(source.plays.length, 16);
  opens(source);
  const got = keepPlay(source, answer(begin(source, { id: otherId, way: 'still' })));
  assert.equal(got.problem, 'most');
  assert.equal(got.picked, false);
  assert.strictEqual(got.source, source);
  expectLock(source, { ...source, plays: [...source.plays, { ...source.plays[0], id: otherId }] }, 'seventeen');
  const work = goOn(source, idAt(40));
  dab(work, 0, squareOf(work, 0), grass);
  assert.equal(keepPlay(source, answer(work)).problem, null, 'one of the sixteen can still be changed');
});

test('Two animations can\'t have the same id, nor can an animation and a skin: the file is locked, and neither comes in beside the other.', () => {
  const source = draw.addSkin(busy(pebble), coloredFor(pebble, 1, { id: skinId }));
  opens(source);
  expectLock(source, { ...source, plays: [...source.plays, { ...source.plays[1], id: hopId }] }, 'two with one id');
  expectLock(source, { ...source, plays: source.plays.map(play => (play.id === hopId ? { ...play, id: skinId } : play)) }, 'the id of a skin');
  const got = keepPlay(source, answer(begin(source, { id: skinId, title: 'Not a skin' })));
  assert.equal(got.problem, 'wrong');
  assert.strictEqual(got.source, source);
  assert.strictEqual(draw.addSkin(source, coloredFor(pebble, 2, { id: hopId })), source);
});

test('A pick for an animation that isn\'t there, or is for another moment, waits: the file opens, the companion does it as by itself, and the pick stays in the file.', () => {
  const source = busy(pebble);
  for (const picks of [{ ...source.picks, sleep: idAt(77) }, { ...source.picks, sleep: hopId }]) {
    const next = { ...source, picks };
    assert.deepEqual(draw.cleanSource(next), next);
    opens(next);
    assert.equal(now(next).sleep, now(pebble).sleep);
    assert.equal(now(next).walk, strollId);
  }
  const idle = { ...source, picks: { ...source.picks, idle: ['peekaboo', idAt(77), hopId] } };
  opens(idle);
  assert.deepEqual(now(idle).idle, ['peekaboo', hopId]);
});

test('Something that is no animation is never taken in and never throws, and what is repaired can be saved.', () => {
  const out = answer(begin(pebble)), odd = [null, undefined, 7, 'hop', [], {}, { play: null }, { play: out.play }, { play: out.play, colors: null, follows: null }, { play: out.play, colors: {}, follows: {} }, { ...out, follows: { B: 'wings', Q: 'B' } }, { ...out, colors: { ...out.colors, B: 'blue' } },
    ...WRONG.filter(([, which]) => which === hopId).map(([, , change]) => { const play = structuredClone(out.play); return { ...out, play: change(play) ?? play }; })];
  let refused = 0;
  for (const one of odd) {
    const got = keepPlay(pebble, one), about = JSON.stringify(one)?.slice(0, 80);
    if (got.problem) { refused++; assert.equal(got.problem, 'wrong', about); assert.strictEqual(got.source, pebble, about); assert.equal(got.picked, false, about); } else { opens(got.source); onlyOwn(got.source); }
  }
  assert.ok(refused > 20, `${refused} were refused`);
  for (const id of [idAt(99), 'hop']) assert.equal(playToOpen(pebble, built(pebble).design, id), null, 'there is none with that id');
  assert.equal(playToOpen(pebble, null), null, 'nothing can be made for one that can\'t be built');
});

test('With all sixty-four colors in use, an animation with a new one is refused with the reason, and one without comes in.', () => {
  const work = begin(pebble), plain = begin(pebble, { id: napId, as: 'sleep', title: 'Nap', way: 'still' });
  dab(work, 0, squareOf(work, 0), rose);
  let source = draw.resize(pebble, 'front', { bottom: 10 });
  for (let n = 0; Object.keys(source.colors).length < MOST.colors; n++) source = draw.paint(source, 'front', [[n % 12, 12 + Math.floor(n / 12)]], `#${(0x102030 + n * 4099).toString(16).padStart(6, '0')}`);
  assert.equal(draw.hasRoomFor(source, rose), false);
  const got = keepPlay(source, answer(work));
  assert.equal(got.problem, 'colors');
  assert.strictEqual(got.source, source);
  const other = keepPlay(source, answer(plain));
  assert.equal(other.problem, null);
  sameColors(inFile(other.source, napId), onGrid(plain));
});

// ---------- the menu, and another version ----------
const later = source => companion({ ...source, plays: source.plays.map((play, i) => (i ? play : { ...play, sound: 'boing' })) }, name, built(source));

test('A companion that is used with its animations, closed and opened again has all of them, and so has its draft.', async t => {
  const { host, texts } = await pretendHost({}), { made, drafts } = await windowOn(t, host), source = busy(pebble);
  const keeping = drafts.keep(madeId, source, name);
  await drafts.flush();
  assert.equal((await keeping).became, 'kept');
  assert.deepEqual(readDraft(texts.drafts.get(madeId)).source, source);
  const used = await drafts.use(madeId, { design: built(source).design, source, name });
  assert.ok(!used.refused && used.id === madeId, 'it is this companion now');
  const got = read(texts.made.get(madeId));
  assert.ok(!got.locked);
  assert.deepEqual(got.source, source);
  assert.deepEqual(moments(got.design), now(source));
  assert.ok(!made.get(madeId).locked);
  const again = await windowOn(t, host), opened = await again.drafts.open(madeId);
  assert.deepEqual(opened.source, source);
});

test('A file with an animation from a later version is shown, can\'t be changed or opened to be drawn on, and is handed out as it is to the byte.', async t => {
  const source = busy(pebble), text = later(source), { host, texts, writes } = await pretendHost({ made: { [madeId]: text } }), { made, drafts } = await windowOn(t, host);
  assert.equal(made.get(madeId)?.locked, true);
  assert.ok((await made.change(madeId, { name: 'Different' })).refused);
  assert.ok((await drafts.open(madeId)).refused);
  const answered = await drafts.use(madeId, { design: built(source).design, source, name });
  assert.ok(answered.refused || answered.id !== madeId);
  assert.equal((await made.saveFile(madeId)).text, text);
  assert.equal(texts.made.get(madeId), text);
  assert.deepEqual(writes.filter(one => one.startsWith(`made ${madeId}`)), []);
});

test('A draft with an animation from a later version can\'t be opened, thrown away or written over by a stroke.', async t => {
  const source = busy(pebble), draft = writeDraft({ name, was: null, source: { ...source, plays: source.plays.map(play => ({ ...play, sound: 'boing' })) } });
  // (A file that a later version put there: the host of this one wouldn't write it, nor anything over it.)
  const { host, writes } = await pretendHost({}), { list, save, remove } = host.drafts, there = { id: madeId, rev: 1, text: draft }, asked = [], ask = (what, run) => async (id, ...more) => {
    if (id !== madeId) return run(id, ...more);
    asked.push(what);
    throw Object.assign(new Error('It is newer'), { code: 'newer', now: there });
  };
  host.drafts = { ...host.drafts, save: ask('save', save), remove: ask('remove', remove), async list() { const all = await list(); return { ...all, rev: Math.max(all.rev, 1), files: [there, ...all.files] }; } };
  const { drafts } = await windowOn(t, host);
  assert.ok((await drafts.open(madeId)).refused);
  assert.ok((await drafts.discard(madeId)).refused);
  const keeping = drafts.keep(madeId, source, name);
  await drafts.flush();
  const answered = await keeping;
  assert.ok(answered.refused || answered.id !== madeId);
  assert.deepEqual(asked, [], 'nobody even asked to write over it or to take it away');
  assert.deepEqual(writes.filter(one => one.includes(madeId)), []);
});

for (const [what, about, change] of [
  ['gone', 'would be lost', () => pebble],
  ['other', 'has other colors in the drawing', source => { const work = goOn(source, hopId); recolor(work, rose, grass); return keep(source, work); }],
  ['other', 'wouldn\'t play any more', source => pickMove(source, 'idle', null)],
]) {
  test(`Opening a companion whose animation ${about} writes nothing, and using it leaves the original alone.`, async t => {
    // (A file that doesn't say what its build gave: one from before that, or somebody's own.)
    const source = add(pebble), text = writeMade({ source: change(source), design: { ...built(source).design, id: madeId } }), { host, texts, writes } = await pretendHost({ made: { [madeId]: text } }), { drafts } = await windowOn(t, host);
    const opened = await drafts.open(madeId);
    assert.ok(!opened.refused);
    assert.equal(texts.made.get(madeId), text);
    assert.deepEqual(writes, []);
    const next = draw.paint(opened.source, 'front', [[2, 2]], grass), answer = await drafts.use(madeId, { design: built(next).design, source: next, name });
    assert.deepEqual([answer.became, answer.text?.includes('Hop')], ['as-new', what === 'gone']);
    assert.equal(texts.made.get(madeId), text);
    assert.deepEqual(readMade(texts.made.get(answer.id), { source: true }).source, next);
  });
}

// EARLIER=<a commit from before animations like these>: which version that is. Without it this is left out.
test('An app from before such animations leaves the file alone to the byte, and here it opens again with all of them.', async t => {
  const app = process.env.EARLIER ? await earlierApp(process.env.EARLIER, ['engine/made-file.js', 'maker/companions.js']) : null;
  if (!app) return t.skip('name an earlier version with EARLIER');
  t.after(app.close);
  const before = { ...(await app.load('engine/made-file.js')), ...(await app.load('maker/companions.js')) }, source = busy(pebble);
  for (const one of [source, removePlay(source, hopId), { ...source, picks: {} }]) {
    const text = companion(one), old = before.readMade(text, { id: madeId, source: true });
    assert.ok(old.locked || old.problem, 'it knows that it doesn\'t understand all of it');
    const { host, texts, writes } = await pretendHost({ made: { [madeId]: text } }), runtime = pretendRuntime();
    const made = before.createMade({ runtime, host: { ...host, setOnScreen: async (id, on) => runtime.setOnScreen(id, on) } });
    await made.ready;
    assert.ok((await made.change(madeId, { name: 'Changed' })).refused);
    assert.equal(texts.made.get(madeId), text);
    assert.deepEqual(writes, []);
    const here = read(texts.made.get(madeId));
    assert.ok(!here.locked && !here.problem);
    assert.deepEqual(here.source, one);
  }
});

// ---------- two companions with the same animation ----------
test('A companion and its copy have the same animation, and changing or taking it out in one leaves the other as it was.', async t => {
  const source = busy(pebble), text = companion(source), { host, texts } = await pretendHost({ made: { [madeId]: text } }), { made } = await windowOn(t, host), work = goOn(source, hopId);
  recolor(work, rose, grass);
  const changed = keep(source, work), copy = await made.takeIn(companion(changed), { how: 'both' });
  assert.ok(copy.id && copy.id !== madeId && !copy.refused);
  const there = readMade(texts.made.get(copy.id), { id: copy.id, source: true });
  assert.ok(!there.locked);
  assert.deepEqual(there.source, changed, 'the copy has its animations under the same ids');
  assert.equal(texts.made.get(madeId), text, 'the first one is as it was');
  sameColors(played(there.design, hopId), onGrid(work), 'the copy');
  sameColors(played(read(texts.made.get(madeId)).design, hopId), inFile(source, hopId), 'the first one');
});

test('Two companions on screen with an animation of the same id each have it under a name of their own.', () => {
  const work = goOn(add(pebble), hopId);
  recolor(work, rose, grass);
  const [one, two] = [[madeId, add(pebble)], [otherId, keep(add(pebble), work)]].map(([id, source]) => withPlays({ ...built(source).design, id }));
  const own = design => design.moves.idle.filter(move => !now(pebble).idle.includes(move));
  assert.equal(own(one).length, 1);
  assert.equal(own(two).length, 1);
  assert.notEqual(own(one)[0], own(two)[0]);
  sameColors(played(one, hopId), inFile(add(pebble), hopId), 'the first');
  sameColors(played(two, hopId), onGrid(work), 'the second');
});

// ---------- any order ----------
function chance(seed) {
  let state = (Math.imul(seed + 1, 2654435761) ^ 0x51c1) >>> 0;
  const pick = length => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor(state / 0x100000000 * length); };
  for (let i = 0; i < 4; i++) pick(2);
  return { pick, one: list => list[pick(list.length)] };
}
const PALETTE = [rose, grass, yellow, violet, '#3db4f5', '#111111', '#ffffff', '#c06030'];

// Everything somebody can do, one after the other: each gives { next, seen, recolored }. seen: [id, its pictures on the grid] of an
// animation that was just colored; recolored: { letter: color }, a color of the companion that is another one now, and
// with it whatever in the pictures goes along with that.
function anything(source, { pick, one }, n) {
  const view = source.side?.from === 'drawn' && pick(3) === 0 ? 'side' : 'front', { art } = source[view], w = art[0].length, h = art.length, at = () => [pick(w), pick(h)], plays = source.plays ?? [], skins = source.skins ?? [], letters = Object.keys(source.colors), play = plays.length ? one(plays) : null;
  const box = () => { const [a, b] = at(), [c, d] = at(); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; };
  let seen = null, recolored = {};
  const inAnother = (letter, color) => { recolored = Object.fromEntries([letter, ...Object.keys(source.follows ?? {}).filter(ch => source.follows[ch] === letter)].map(ch => [ch, color.toLowerCase()])); };
  const steps = {
    paint: () => draw.paint(source, view, [at(), at(), at()], pick(4) ? one(PALETTE) : null), fill: () => draw.fill(source, view, at(), one(PALETTE)), move: () => draw.move(source, view, box(), pick(5) - 2, pick(5) - 2),
    lay: () => draw.lay(source, view, { cells: [[0, 0, one(PALETTE)], [1, 1, one(PALETTE)]] }, at()), flip: () => draw.flip(source, view, box(), one(['across', 'down'])), shift: () => draw.shift(source, view, pick(3) - 1, pick(3) - 1),
    resize: () => draw.resize(source, view, { left: pick(3) - 1, top: pick(3) - 1, right: pick(3) - 1, bottom: pick(3) - 1 }),
    color: () => { const letter = one(letters), color = one(PALETTE); inAnother(letter, color); return draw.changeColor(source, letter, color); },
    merge: () => { const from = one(letters), into = one(letters); inAnother(from, source.colors[into]); return draw.mergeColors(source, from, into); },
    kind: () => draw.setKind(source, one(['legs', 'noLegs', 'floats'])), facing: () => draw.setFacing(source, !source.faces), side: () => draw.setSide(source, one([{ from: 'front' }, { from: 'plain' }, { from: 'drawn' }])), firm: () => draw.setFirm(source, !source.firm),
    part: () => draw.setPart(source, view, one(['eyes', 'arms', 'legs', 'hanging']), one([NONE, marked(box()), { how: 'added', row: pick(h), color: one(PALETTE) }, { how: 'added', style: 'pupil', at: [at()], color: one(PALETTE) }, { how: 'added', cols: [pick(w)], length: 1, color: one(PALETTE) }])),
    pick: () => { const as = one(['walk', 'fly', 'sleep', 'attack', 'idle', 'dance']); return pickMove(source, as, pick(3) === 0 ? null : one([play?.id ?? hopId, idAt(99), 'peekaboo', 'liedown', 'stomp'])); },
    only: () => (play ? pickMove(source, 'idle', plays.filter(other => other.as === 'idle').map(other => other.id)) : source),
    dance: () => { if (play?.as !== 'idle') return source; const { times, ...its } = play, { colors, follows } = playToOpen(source, built(source).design, play.id); return keepPlay(source, { play: { ...its, as: 'dance' }, colors, follows }).source; },
    rename: () => (play ? renamePlay(source, play.id, `Name ${n}`) : source), remove: () => (play ? removePlay(source, play.id) : source),
    skin: () => (skins.length < 3 ? draw.addSkin(source, coloredFor(source, n, { id: idAt(300 + n) })) : draw.removeSkin(source, one(skins).id)),
    make() {
      if (plays.length > 4) return source;
      const work = begin(source, { id: idAt(100 + n), as: one(['walk', 'fly', 'sleep', 'attack', 'idle', 'idle']), title: `Made ${n}`, way: one(['still', 'hop', 'breathe']) });
      return work ? stroke(work, pick(5) ? {} : { pick: false }) : source;
    },
    change: () => { if (!play) return source; const work = goOn(source, play.id); if (pick(3) === 0) recolor(work, one(onGrid(work).flat(2).filter(Boolean)), one(PALETTE)); return stroke(work, {}); },
  };
  function stroke(work, options) {
    const count = onGrid(work).length;
    for (let k = 0; k < 3; k++) { const i = pick(count); if (squareOf(work, i)) dab(work, i, squareOf(work, i), one(PALETTE)); }
    const { out, problem } = work.result(), grids = onGrid(work);
    // (One that no longer fits the companion, or shows too little, can't be kept from the editor.)
    if (problem) return source;
    const got = keepPlay(source, out, options);
    if (!got.problem) seen = [out.play.id, grids];
    return got.source;
  }
  const which = one([...Object.keys(steps), 'make', 'make', 'change', 'change', 'color', 'merge']), next = steps[which]();
  return { which, next, seen, recolored };
}
// What every animation has to show after it, from what it showed before: only a color that was changed, or made one with another,
// is another color, and only an animation that was colored has other squares.
function expected(before, { next, seen, recolored }, was) {
  const wanted = new Map();
  for (const play of next.plays ?? []) {
    if (seen?.[0] === play.id) { wanted.set(play.id, seen[1]); continue; }
    const { pictures } = playIn(before, play.id);
    wanted.set(play.id, was.get(play.id).map((grid, i) => grid.map((row, r) => row.map((color, c) => recolored[pictures[i].art[r][c]] ?? color))));
  }
  return wanted;
}

const ORDERS = Number(process.env.PLAYS_OUTSIDE ?? 400), EACH = Math.max(1, Math.round(ORDERS / five.length)), LONG = 10;
for (const [index, [who, start]] of five.entries()) {
  test(`Whatever somebody does to the ${who}, its skins and its animations, and in whatever order, it can be built and saved, and no picture has a color that nobody gave it.`, () => {
    const dressed = draw.addSkin(start, coloredFor(start, 1, { id: skinId })), failures = [], done = new Set();
    let shown = 0, rested = 0;
    for (let order = 0; order < EACH && failures.length < 3; order++) {
      const by = chance(order * five.length + index), steps = [], history = draw.createHistory(dressed), before = [];
      let source = dressed, was = new Map();
      try {
        for (let n = 0; n < LONG; n++) {
          if (before.length && by.pick(8) === 0) {
            steps.push('undo');
            history.undo();
            [source, was] = before.pop();
            assert.ok(history.now() === source, 'Undo gives back what was there');
            const { design } = built(source);
            for (const { id } of design.plays ?? []) sameColors(played(design, id), was.get(id), `${id} after Undo`);
            continue;
          }
          const step = anything(source, by, n), { which, next } = step;
          steps.push(which);
          // (A drawing can also become one that is none any more, or too large to be one, whatever its animations are.)
          if (next === source || build({ ...next, plays: undefined, follows: undefined, skins: undefined, picks: {} }, { name }).problem) continue;
          done.add(which);
          const wanted = expected(source, step, was);
          assert.deepEqual(draw.cleanSource(next), next, 'the drawing is a good one');
          onlyOwn(next);
          const { design, plays = [] } = built(next);
          opens(next);
          for (const [id, grids] of wanted) {
            sameColors(inFile(next, id), grids, `${id} in the file`);
            const { as } = playIn(next, id), picked = ['idle', 'dance'].includes(as) ? !!next.picks[as]?.includes(id) : next.picks[as] === id, runs = design.plays?.some(play => play.id === id) ?? false;
            assert.equal(plays.some(one => one.id === id), picked && !runs, `${id}: what is picked plays, or it is said why not`);
            if (!runs) { rested++; continue; }
            assert.ok(picked, 'only what is picked plays');
            sameColors(played(design, id), grids, `${id} played`);
            for (const skin of Object.keys(design.skins ?? {})) assert.deepEqual(played(design, id, skin).map(grid => grid.map(row => row.map(Boolean))), grids.map(grid => grid.map(row => row.map(Boolean))), 'in a skin the same squares are colored');
            shown++;
          }
          before.push([source, was]);
          history.push(next);
          [source, was] = [next, wanted];
        }
      } catch (error) { failures.push(`order ${order}, ${steps.join(', ')}: ${error.message.split('\n')[0]}`); }
    }
    assert.deepEqual(failures, []);
    assert.ok(shown > EACH && rested > 0, `${shown} were played and ${rested} waited`);
    assert.ok(done.size >= 18 || EACH < 40, `only ${[...done].join(', ')}`);
  });
}
