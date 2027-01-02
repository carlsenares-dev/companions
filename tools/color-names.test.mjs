// The names of a drawing's colors ("names" in engine/made-source.js): a letter that goes to something else gets one that nothing had
// before, and whatever stays the same thing keeps the one it has. Who gives them is maker/source.js. (That a color goes with the last
// thing that has it, and its name too, is colors-in-use.test.mjs.)
//   node --test tools/color-names.test.mjs        RUNS=2000 for more drawings by chance, SEED=100 for others
import './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readDraft, readKept, writeDraft, writeMade } from '../engine/made-file.js';
import { isColorName, newColorName } from '../engine/made-name.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { begun, changeColor, cleanSource, createHistory, emptySource, fill, hasRoomFor, keepPlay, lay, mergeColors, paint, PAINT_LETTERS, playToOpen, removePlay, setSide, withPartColors } from '../maker/source.js';
import { build } from '../maker/plans/free.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { A, B, C, D, COLORS, hex, small } from './lib/drawn-skins.mjs';
import { drawnIn, unnamed } from './lib/drawn-sources.mjs';
import { animated, everyMoment, flat, lettersOf } from './lib/made-plays.mjs';

const RUNS = Number(process.env.RUNS) || 60, SEED = Number(process.env.SEED) || 0;
const PINK = '#ff5fa2', GOLD = '#ffe08a', TEAL = '#1fa3a0', E = PAINT_LETTERS[4], F = PAINT_LETTERS[5], TOP = [[0, 0], [1, 0], [2, 0]];
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const whole = source => { assert.deepEqual(cleanSource(source), source); return frozen(source); };
const colored = whole(paint(small(), 'front', TOP, PINK)), name = colored.names[E];

test('a name is six signs by chance, and no two are the same', () => {
  const all = Array.from({ length: 2000 }, newColorName);
  assert.ok(all.every(one => /^[a-z0-9]{6}$/.test(one) && isColorName(one)));
  assert.equal(new Set(all).size, all.length);
  for (const one of ['', 'abcde', 'abcdefg', 'ABCDEF', 'abc-ef', 123456, null, undefined, ['abcdef']]) assert.equal(isColorName(one), false, String(one));
});

test('a new color has a name, and those that were there before names have none', () => {
  assert.equal(Object.hasOwn(small(), 'names'), false);
  assert.deepEqual(Object.keys(colored.names), [E]);
  const two = whole(paint(colored, 'front', [[4, 0]], GOLD));
  assert.deepEqual([two.names[E], Object.keys(two.names)], [name, [E, F]]);
  assert.notEqual(two.names[F], name);
  assert.notEqual(paint(small(), 'front', TOP, PINK).names[E], name, 'done once more it is another one');
});

test('a color that is there keeps its letter and its name, whatever is done to its squares, and painted again after the last of them it is something new', () => {
  assert.equal(whole(paint(colored, 'front', [[5, 5]], PINK)).names, colored.names);
  assert.equal(whole(paint(colored, 'front', TOP.slice(1), null)).names, colored.names);
  for (const color of [COLORS[A], null]) {
    const gone = whole(paint(colored, 'front', TOP, color)), back = whole(paint(gone, 'front', TOP, PINK));
    assert.deepEqual([gone.names, gone.colors[E]], [undefined, undefined]);
    assert.deepEqual([back.front.art, back.colors], [colored.front.art, colored.colors]);
    assert.ok(isColorName(back.names[E]) && back.names[E] !== name);
    assert.equal(hasRoomFor(gone, GOLD), true);
  }
  const filled = whole(fill(colored, 'front', [0, 0], TEAL));
  assert.deepEqual([Object.values(filled.colors).includes(PINK), Object.values(filled.names).includes(name)], [false, false]);
  assert.equal(whole(paint(small(), 'front', [[3, 0]], COLORS[B])).names, undefined);
});

test('another color for all of it is the same thing, and of two that become one the second stays', () => {
  const recolored = whole(changeColor(colored, E, GOLD));
  assert.deepEqual([recolored.colors[E], recolored.names], [GOLD, colored.names]);
  assert.equal(changeColor(small(), C, GOLD).names, undefined);
  const gone = whole(mergeColors(colored, E, A));
  assert.equal(Object.hasOwn(gone, 'names'), false, 'its name goes with it, and none at all is no field');
  const into = whole(mergeColors(colored, C, E));
  assert.deepEqual([into.names, Object.hasOwn(into.colors, C)], [colored.names, false]);
  const next = whole(paint(into, 'front', [[7, 7]], TEAL));
  assert.equal(next.front.art[7][7], C, 'the letter that became free');
  assert.ok(isColorName(next.names[C]) && next.names[C] !== name, 'has a name now: it is not what it was');
  assert.deepEqual(whole(changeColor(colored, E, COLORS[A])), gone, 'a color that is there already: the two become one');
});

test('what gets the very color of something that is gone stays what it is', () => {
  for (const source of [colored, whole({ ...colored, names: { ...begun(colored).names, [E]: name } })]) {
    const bare = whole(paint(source, 'front', TOP, null)), next = whole(changeColor(bare, C, PINK)), { [E]: its, ...names } = source.names;
    assert.deepEqual([its, next.front, next.colors, next.names ?? {}], [name, bare.front, { ...small().colors, [C]: PINK }, names]);
    // Painted with it now, squares are more of that.
    assert.equal(paint(next, 'front', [[0, 0]], PINK).front.art[0][0], C);
  }
});

test('the last square of a color that pictures of an animation have, or that one of them goes along with: it stays for them, and has another name', () => {
  const play = flat('sleep', [Array(8).fill(E.repeat(8))]), played = whole(keepPlay(colored, { play, colors: colored.colors, follows: { [E]: E } }).source);
  const along = whole({ ...colored, colors: { ...colored.colors, [F]: PINK }, names: { ...colored.names, [F]: 'abc123' }, plays: [flat('sleep', [Array(8).fill(F.repeat(8))])], picks: { sleep: play.id }, follows: { [F]: E } });
  for (const source of [played, along]) for (const goes of [now => paint(now, 'front', TOP, null), now => paint(now, 'front', TOP, GOLD), now => mergeColors(now, E, A)]) {
    const next = whole(goes(source));
    assert.deepEqual([next.plays, next.names[F] === 'abc123'], [source.plays, source === along]);
    assert.ok(!Object.hasOwn(next.colors, E) || (isColorName(next.names[E]) && next.names[E] !== name), 'whatever is painted in that color now is not what is gone');
  }
  // It has the first name again with Undo, and as long as one square is left.
  assert.equal(whole(paint(played, 'front', TOP.slice(1), null)).names, played.names);
});

test('a pasted piece covers the last pixels of a color and brings that very color itself: it is the same thing', () => {
  for (const cells of [[[0, 0, GOLD], [1, 0, GOLD], [2, 0, PINK]], [[0, 0, GOLD], [1, 0, GOLD], [2, 0, TEAL], [3, 0, PINK]]]) {
    const next = whole(lay(colored, 'front', { cells }, [0, 0]));
    assert.deepEqual([next.front.art[0][cells.length - 1], next.names[E]], [E, name]);
  }
});

test('with all 64 in use, the letter of what goes is another thing the next time, as often as somebody likes', () => {
  let source = whole(cleanSource({ ...small(), colors: { ...COLORS, ...Object.fromEntries([...PAINT_LETTERS].slice(4).map((ch, i) => [ch, hex(0x700000 + i)])) }, front: { ...small().front, art: [...small().front.art, ...Array.from({ length: 8 }, (_, r) => PAINT_LETTERS.slice(8 * r, 8 * r + 8))] } }));
  const seen = new Set(), at = [[7, 15]];
  assert.equal(hasRoomFor(source, GOLD), false);
  for (let n = 0; n < 150; n++) {
    source = whole(paint(paint(source, 'front', at, null), 'front', at, hex(0x200000 + n)));
    const letter = source.front.art[15][7], its = `${letter} ${source.names[letter]}`;
    assert.ok(source.names[letter] && !seen.has(its), its);
    seen.add(its);
  }
  assert.equal(Object.keys(source.colors).length, 64);
  // A piece whose first pixel covers the last one of a color has room for one that is new.
  const letter = source.front.art[14][7], next = lay(source, 'front', { cells: [[0, 0, COLORS[A]], [0, 1, GOLD]] }, [7, 14]);
  assert.deepEqual([next?.front.art[15][7], next?.colors[letter]], [letter, GOLD]);
  assert.ok(isColorName(whole(next).names[letter]));
});

test('each step of Undo has its own names', () => {
  const steps = createHistory(small());
  const one = steps.push(paint(steps.now(), 'front', TOP, PINK));
  steps.undo();
  assert.equal(steps.now().names, undefined);
  assert.equal(steps.redo().names, one.names);
  steps.undo();
  const other = steps.push(paint(steps.now(), 'front', TOP, PINK));
  assert.equal(other.front.art[0][0], E);
  assert.notEqual(other.names[E], one.names[E], 'painted anew it is something else');
});

test('the colors an added part brings, and a side of its own', () => {
  const { source, part } = withPartColors(colored, { how: 'added', style: 'round', color: '@X', art: ['XYX'] }, { X: GOLD, Y: PINK, Z: TEAL });
  assert.deepEqual([part.color, part.art, Object.keys(source.names)], [`@${F}`, [`${F}${E}${F}`], [E, F]]);
  assert.equal(source.names[E], name);
  assert.equal(whole(setSide(colored, { from: 'plain' })).names, colored.names);
});

test('an animation: a color that comes in has a new name, one that was there keeps its own, and those that go take theirs along', () => {
  const answer = animated(colored, 'sleep', 1, { squares: 3 }), { source, problem } = keepPlay(colored, answer), came = Object.keys(source.colors).filter(ch => !Object.hasOwn(colored.colors, ch));
  assert.equal(problem, null);
  assert.ok(came.length);
  assert.deepEqual(Object.keys(whole(source).names).sort(), [E, ...came].sort());
  assert.equal(source.names[E], name);
  // A letter that is given another color there, and one that is the drawing's by now.
  const [ch] = came, play = source.plays[0], now = whole(keepPlay(source, { play, colors: { ...source.colors, [ch]: TEAL }, follows: source.follows }).source);
  assert.deepEqual([now.colors[ch], now.names[ch] === source.names[ch], isColorName(now.names[ch])], [TEAL, false, true]);
  const taken = whole(paint(small(), 'front', TOP, GOLD)), other = whole(keepPlay(taken, { play: flat('sleep', [Array(8).fill(E.repeat(8))]), colors: { [E]: PINK } }).source), [its] = lettersOf(other.plays[0]);
  assert.deepEqual([its === E, other.names[E], other.colors[its]], [false, taken.names[E], PINK]);
  assert.ok(isColorName(other.names[its]) && other.names[its] !== taken.names[E]);
  const without = whole(removePlay(source, play.id));
  assert.deepEqual(without.names, colored.names);
  assert.equal(whole(removePlay(keepPlay(small(), animated(small(), 'sleep', 1)).source, animated(small(), 'sleep', 1).play.id)).names, undefined);
});

// A belly that is gone, and an animation in which something else has its very color.
const BELLY = [[3, 3], [4, 3], [3, 4], [4, 4]], shades = ({ colors, plays }, color) => [...lettersOf(plays.at(-1))].filter(ch => colors[ch].toLowerCase() === color);
const openIn = source => { const work = createPlayWork(playToOpen(source, build(source).design)); work.begin('still'); return work; }, recolor = (work, from, to) => { work.choose(from); work.chooser(from); work.mix(to); work.end(); };
const keptIn = (source, work) => { const { out, problem } = work.result(); assert.equal(problem, null); const kept = keepPlay(source, out); assert.equal(kept.problem, null); return whole(kept.source); };
test('an animation: what is recolored to the very color of something that is gone, or painted in it, is something else, also when another animation still shows what is gone', () => {
  const start = whole(begun(small())), shown = whole(keepPlay(start, { play: flat('sleep', [start.front.art]), colors: start.colors }).source);
  for (const bare of [start, shown].map(source => whole(paint(source, 'front', BELLY, COLORS[A])))) {
    const legs = openIn(bare), belly = openIn(bare);
    recolor(legs, COLORS[B], COLORS[C]);
    belly.choose(COLORS[C]); belly.down([3.5, 3.5]); belly.up();
    for (const work of [legs, belly]) {
      const kept = keptIn(bare, work), its = shades(kept, COLORS[C]);
      assert.ok(its.length === 1 && isColorName(kept.names[its[0]]));
      assert.ok(!Object.values(kept.names).includes(start.names[C]));
    }
  }
});

test('an animation: ready eyes in the color of something that is gone are something else in the pictures it begins with', () => {
  const plain = small(), dark = '#1a1a1a', eyes = { how: 'added', style: 'pupil', at: [[1, 1], [5, 1]], color: dark }, start = whole(begun(cleanSource({ ...plain, front: { ...plain.front, art: plain.front.art.map(row => row.replaceAll(D, A)), eyes } })));
  const hat = whole(paint(start, 'front', TOP, dark)), bare = whole(paint(hat, 'front', TOP, null)), kept = keptIn(bare, openIn(bare));
  assert.equal(shades(kept, dark).length, 1);
  assert.ok(!Object.values(kept.names).includes(hat.names[hat.front.art[0][0]]));
});

test('a drawing that begins has a name for each color, so the next one that begins in its place has nothing in common with it', () => {
  const one = whole(begun(small())), other = whole(begun(small()));
  assert.deepEqual(Object.keys(one.names).sort(), Object.keys(one.colors).sort());
  assert.ok(Object.keys(one.names).every(ch => one.names[ch] !== other.names[ch]));
  assert.deepEqual(unnamed(one), small());
  // Also from the very same one again, which has names by then: they belong to what began, not to what it began from.
  const again = whole(begun(one)), mixed = whole(begun(colored));
  assert.deepEqual([unnamed(again), Object.keys(again.names)], [unnamed(one), Object.keys(one.names)]);
  assert.ok(Object.keys(one.names).every(ch => one.names[ch] !== again.names[ch]));
  assert.deepEqual([Object.keys(mixed.names).sort(), mixed.names[E] === name], [Object.keys(colored.colors).sort(), false]);
  // Its colors are as they were, also in how they are written.
  assert.deepEqual(begun({ ...small(), colors: { ...COLORS, [A]: COLORS[A].toUpperCase() } }).colors, { ...COLORS, [A]: COLORS[A].toUpperCase() });
  assert.deepEqual(begun(emptySource()), emptySource());
});

test('a file with names comes back the same, and what is wrong among them is left out, so nothing writes over it', () => {
  const source = whole(paint(paint(small(), 'front', TOP, PINK), 'front', [[4, 0]], GOLD)), id = 'my-000000000001', { design } = build(source, { name: 'Pebble' });
  const draft = json => readDraft(writeDraft({ name: 'Pebble', was: null, source: json })), made = json => readKept(writeMade({ design: { ...design, id }, source: json }), { id, source: true });
  for (const read of [draft, made]) {
    const got = read(source);
    assert.deepEqual([got.source, !!got.locked], [source, false]);
    assert.deepEqual([read(small()).source, !!read(small()).locked], [small(), false], 'without any it is as it was, too');
    for (const [names, left] of [[{ ...source.names, [PAINT_LETTERS[9]]: 'abc123' }, source.names], [{ ...source.names, [F]: 'ABC123' }, { [E]: source.names[E] }], [{ ...source.names, [F]: 7 }, { [E]: source.names[E] }], [{}, undefined], [{ [PAINT_LETTERS[9]]: 'abc123' }, undefined], [['abc123'], undefined], ['abc123', undefined], [null, undefined]]) {
      const its = read({ ...source, names });
      assert.deepEqual([its.source.names, its.locked], [left, true], JSON.stringify(names));
      assert.deepEqual(unnamed(its.source), unnamed(source));
    }
  }
});

// What somebody does to a drawing, by chance. Beside it stands a book of what each letter is: the same thing as long as it doesn't leave the
// drawing, and its color is the same or was changed for all of it. Else it's something new.
test(`${RUNS} drawings by chance: the same thing has the same name, and something new has one that nothing had`, () => {
  let kept = 0, fresh = 0, again = 0;
  for (let seed = SEED; seed < SEED + RUNS; seed++) {
    const random = randomFrom(seedOf(`names ${seed}`)), chance = p => random() < p, below = n => Math.floor(random() * n), one = list => list[below(list.length)];
    const start = chance(0.3) ? everyMoment(small()) : small(), full = chance(0.4) ? cleanSource({ ...start, colors: { ...Object.fromEntries([...PAINT_LETTERS].map((ch, i) => [ch, hex(0x700000 + i)])), ...start.colors } }) : start;
    const steps = createHistory(chance(0.5) ? begun(full) : full), were = new Map(Object.keys(full.colors).map(ch => [ch, new Set([steps.now().names?.[ch]])]));
    let n = 100;
    for (let step = 0; step < 40; step++) {
      const now = steps.now(), all = Object.keys(now.colors), color = chance(0.2) ? now.colors[one(all)] : hex(0x100000 + below(0x500000)), squares = Array.from({ length: 1 + below(6) }, () => [below(8), below(8)]);
      const [does, recolors] = one([[() => paint(now, 'front', squares, chance(0.1) ? null : color)], [() => paint(now, 'front', squares, color)], [() => fill(now, 'front', squares[0], color)], [() => changeColor(now, one(all), color), true], [() => mergeColors(now, one(all), one(all)), true],
        [() => { const it = build(now).design && animated(now, one(['sleep', 'attack', 'walk', 'idle', 'dance']), n++); return it ? keepPlay(now, it).source : now; }], [() => (now.plays ? removePlay(now, one(now.plays).id) : now)],
        [() => { steps.undo(); if (chance(0.5)) steps.undo(); return null; }], [() => { steps.redo(); return null; }]]), next = does();
      if (!next) continue;
      steps.push(next);
      whole(next);
      const [was, is] = [now, next].map(drawnIn);
      for (const ch of Object.keys(next.colors)) {
        const had = Object.hasOwn(now.colors, ch), its = next.names?.[ch], where = `${seed}, step ${step}: ${ch}`;
        if (!were.has(ch)) were.set(ch, new Set());
        if (had && (is.has(ch) || !was.has(ch)) && (recolors || now.colors[ch].toLowerCase() === next.colors[ch].toLowerCase())) { assert.equal(its, now.names?.[ch], where); kept++; continue; }
        assert.ok(isColorName(its) && !were.get(ch).has(its), `${where} is something new and is called ${its}`);
        fresh++; if (were.get(ch).size) again++;
        were.get(ch).add(its);
      }
    }
  }
  assert.ok(kept > 100 * RUNS && fresh > 5 * RUNS && again > RUNS, JSON.stringify({ kept, fresh, again }));
});
