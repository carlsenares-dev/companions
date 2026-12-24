// A skin and a drawing that come together after they were apart for a while (withSkins and skinFor in maker/source.js): the skin was
// deleted and comes back, or it was made in the finished companion while its drawing was open. One of the letters it says something
// about can have gone to another color or to an animation meanwhile.
//   node --test tools/skins-letters.test.mjs        RUNS=2000 for more drawings by chance, SEED=100 for others
import './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { squareColor } from '../engine/drawings.js';
import { lookFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';
import { build } from '../maker/plans/free.js';
import { addSkin, changeColor, cleanSource, mergeColors, paint, PAINT_LETTERS, removeSkin, skinFor, withSkins } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { coloredFor, skinId } from './lib/made-skins.mjs';
import { animated, everyMoment, flat, given, lettersOf } from './lib/made-plays.mjs';

const RUNS = Number(process.env.RUNS) || 150, SEED = Number(process.env.SEED) || 0;
const [A, B, C, D] = PAINT_LETTERS, BLUE = '#3db4f5', DARK = '#1f78c2', WHITE = '#ffffff', INK = '#1b2a40', PINK = '#ff5fa2', TEAL = '#1fa3a0', GOLD = '#ffe08a', DARK_TEAL = '#0c5a58';
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
// A body, a belly (C), two legs, two eyes: the first four letters, so the next color gets the first one that is free.
const ROWS = ['AAAAAAAA', 'AAAAAAAA', 'ADAAAADA', 'AAACCAAA', 'AAACCAAA', 'AAAAAAAA', '.BB..BB.', '.BB..BB.'].map(row => [...row].map(ch => ({ A, B, C, D })[ch] ?? ch).join(''));
const small = (rows = ROWS, more = {}) => frozen(drawing(rows, { kind: 'legs', colors: { [A]: BLUE, [B]: DARK, [C]: WHITE, [D]: INK }, legs: marked([1, 6, 2, 7], [5, 6, 6, 7]), eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]), ...more }));
const designOf = source => build(source, { name: 'Pebble' }).design, bodyOf = source => designOf(source).body;
const colored = (source, does, id = skinId(1)) => { const { skins, plays, ...bare } = designOf(source), it = openColoring(bare, { id, name: 'Sunset' }); does(it); const skin = it.result(); assert.ok(!skin.problem, skin.problem); return frozen(skin); };
// The colors of every square, in one of its skins or as it was drawn.
function seen(source, id) {
  const design = designOf(source), me = { design, look: lookFor(design, id) };
  return design.body.art.map((row, r) => [...row].map((ch, c) => squareColor(me, 'front', c, r, 0)?.toLowerCase() ?? null));
}
const picturesOf = ({ colors, plays = [] }) => plays.map(({ pictures }) => pictures.map(({ art }) => art.map(row => [...row].map(ch => colors[ch]?.toLowerCase() ?? null))));
const TOP = [[0, 0], [1, 0], [2, 0]];

// The belly gets the color of the body, and three squares on top a new one: that has the belly's letter now.
const source = small(), goldBelly = colored(source, it => { it.choose(C, GOLD); it.paint('front', [[0, 5], [1, 5]], TEAL); });
const without = frozen(paint(mergeColors(source, C, A), 'front', TOP, PINK));

test('a drawing whose new color has a letter of a skin that was made meanwhile: the new color gets another one, and the skin says nothing about it', () => {
  assert.equal(without.front.art[0][0], C, 'the letter went to the new color');
  const file = frozen(addSkin(source, goldBelly)), now = withSkins(without, file.skins, { from: file, body: bodyOf(without) });
  assert.deepEqual(now.skins, [goldBelly], 'the skin is as it was kept');
  assert.deepEqual(seen(now), seen(without), 'nothing is seen of it in the drawing');
  assert.deepEqual(seen(now, goldBelly.id)[0].slice(0, 3), [PINK, PINK, PINK]);
  assert.deepEqual(seen(now, goldBelly.id)[5].slice(0, 3), [TEAL, TEAL, BLUE], 'what was painted is where it was');
  assert.deepEqual(seen(frozen({ ...without, skins: file.skins }), goldBelly.id)[0].slice(0, 3), [GOLD, GOLD, GOLD], '(it would have had the belly\'s color)');
  assert.deepEqual(cleanSource(now), now);
  assert.equal(withSkins(now, file.skins, { from: file, body: bodyOf(now) }), now, 'and that is all');
});

test('with all 64 colors listed and few of them painted: a skin that comes back gets the letter of one that nothing has', () => {
  const many = Object.fromEntries([...PAINT_LETTERS].map((ch, i) => [ch, `#2000${(i + 16).toString(16)}`])), full = frozen({ ...without, colors: { ...many, ...without.colors } }), other = colored(source, it => it.choose(A, TEAL), skinId(2));
  assert.equal(Object.keys(full.colors).length, 64);
  // (One that waits in another skin isn't free, and one that isn't listed goes first.)
  const waits = frozen(addSkin(full, { ...other, palette: { ...other.palette, [PAINT_LETTERS[4]]: GOLD } }));
  for (const [now, letter] of [[full, 4], [waits, 5], [{ ...full, colors: Object.fromEntries(Object.entries(full.colors).filter(([ch]) => ch !== PAINT_LETTERS[9])) }, 9]]) {
    const back = skinFor(now, goldBelly, { body: bodyOf(without) }), { skins, ...drawn } = addSkin(now, back);
    assert.deepEqual([back.colors, back.palette[C]], [{ [PAINT_LETTERS[letter]]: GOLD }, undefined]);
    assert.deepEqual(seen({ ...drawn, skins }, back.id)[0].slice(0, 3), [PINK, PINK, PINK]);
    assert.deepEqual(drawn.colors, now.colors, 'the drawing is as it was');
  }
});

test('and the other way around: a skin that comes back to such a drawing gets another letter, and the drawing stays as it is', () => {
  const back = skinFor(without, goldBelly, { body: bodyOf(without) }), now = addSkin(without, back);
  const { skins, ...drawn } = now;
  assert.deepEqual(drawn, without);
  assert.deepEqual(seen(now, goldBelly.id)[0].slice(0, 3), [PINK, PINK, PINK]);
  assert.deepEqual(seen(now, goldBelly.id)[5].slice(0, 3), [TEAL, TEAL, BLUE]);
  assert.deepEqual([Object.values(back.colors), Object.keys(back.palette).length], [[GOLD], Object.keys(goldBelly.palette).length], 'what was chosen for the belly waits in it');
  assert.deepEqual(cleanSource(now), now);
});

test('two skins say something about two things that had the same letter, and neither is there now: the one that comes back gets another letter', () => {
  // (The one with the belly was away while something pink had its letter and another skin was colored on that. Then the pink went, too.)
  const onPink = colored(without, it => it.choose(C, TEAL), skinId(2)), drawn = frozen(addSkin(paint(without, 'front', TOP, BLUE), onPink)), { [C]: pink, ...colors } = drawn.colors, now = frozen({ ...drawn, colors });
  const back = skinFor(now, goldBelly, { body: bodyOf(now) }), both = frozen(addSkin(now, back));
  assert.deepEqual([Object.values(back.colors), Object.hasOwn(back.colors, C)], [[GOLD], false]);
  const again = withSkins(without, both.skins, { from: both, body: bodyOf(without) });
  assert.deepEqual([onPink.id, goldBelly.id].map(id => seen(again, id)[0].slice(0, 3)), [[TEAL, TEAL, TEAL], [PINK, PINK, PINK]], 'the pink is back, and only the one that was colored on it has a color for it');
  // The same thing in both keeps its letter.
  const same = colored(source, it => it.choose(C, TEAL), skinId(2)), { [C]: white, ...rest } = without.colors, bare = frozen({ ...paint(without, 'front', TOP, BLUE), colors: rest });
  assert.equal(skinFor(frozen(addSkin(bare, same)), goldBelly, { body: bodyOf(bare) }), goldBelly);
});

test('a letter that an animation has now, in both ways', () => {
  const picture = ROWS.map((row, r) => (r ? row.replaceAll(C, A) : C.repeat(3) + row.slice(3))), merged = mergeColors(source, C, A), play = flat('sleep', [picture]);
  const played = frozen(cleanSource({ ...merged, colors: { ...merged.colors, [C]: PINK }, plays: [play], follows: { [C]: C, [A]: A }, picks: { sleep: play.id } })), file = addSkin(source, goldBelly);
  assert.ok(lettersOf(played.plays[0]).has(C));
  const now = withSkins(played, file.skins, { from: file, body: bodyOf(played) });
  assert.deepEqual(now.skins, [goldBelly]);
  assert.ok(!lettersOf(now.plays[0]).has(C) && !Object.hasOwn(now.colors, C) && !Object.hasOwn(now.follows, C), 'the animation has another letter for it');
  assert.deepEqual(picturesOf(now), picturesOf(played), 'and looks as it did');
  assert.deepEqual([now.picks, Object.keys(now.follows).length], [played.picks, 2]);
  assert.deepEqual(cleanSource(now), now);
  const back = skinFor(played, goldBelly, { body: bodyOf(played) }), again = addSkin(played, back);
  assert.deepEqual([again.plays, again.colors, again.follows, again.picks], [played.plays, played.colors, played.follows, played.picks]);
  assert.ok(!Object.hasOwn(back.colors, C) && Object.values(back.colors).includes(GOLD));
});

test('an editor that is open all the time: what got another letter in the file keeps that one at the next save, with the skins colored on it', () => {
  const file = addSkin(source, goldBelly), first = frozen(withSkins(without, file.skins, { from: file, body: bodyOf(without) })), letter = first.front.art[0][0];
  assert.notEqual(letter, C);
  const onIt = colored(first, it => it.choose(letter, TEAL), skinId(2)), then = frozen(addSkin(first, onIt)), more = frozen(paint(without, 'front', [[3, 0]], PINK));
  const next = withSkins(more, then.skins, { from: then, body: bodyOf(more) });
  assert.deepEqual([next.front.art[0].slice(0, 5), next.skins, seen(next)], [letter.repeat(4) + A, then.skins, seen(more)]);
  assert.deepEqual([onIt, goldBelly].map(({ id }) => seen(next, id)[0].slice(0, 5)), [[TEAL, TEAL, TEAL, TEAL, BLUE], [PINK, PINK, PINK, PINK, BLUE]]);
  // Also when it gets another color at the same time: sent has the letters it had in the editor then.
  const blue = frozen(changeColor(more, C, DARK_TEAL)), after = withSkins(blue, then.skins, { from: then, sent: without, body: bodyOf(blue) });
  assert.deepEqual([after.front.art[0].slice(0, 5), seen(after, onIt.id)[0].slice(0, 4), seen(after)], [letter.repeat(4) + A, Array(4).fill(TEAL), seen(blue)]);
});

test('after an Undo a letter is something else in the editor than when it was sent: the skin keeps its color for what it is now', () => {
  // (The pink that had the belly's letter went into the file under another one. Then it's undone, and the belly gets another color.)
  const file = addSkin(source, goldBelly), then = frozen(withSkins(without, file.skins, { from: file, body: bodyOf(without) })), back = frozen(changeColor(source, C, DARK_TEAL));
  const now = withSkins(back, then.skins, { from: then, sent: without, body: bodyOf(back) });
  assert.deepEqual([now.skins, seen(now)], [then.skins, seen(back)]);
  assert.deepEqual(seen(now, goldBelly.id)[3].slice(3, 5), [GOLD, GOLD], 'it’s the belly again');
});

test('what is where a skin knows it has the skin’s color, also when the file has it under a letter that no skin says anything about', () => {
  // (The belly was somewhere else in another color, so it was something new at that save. Now it's back in its place, too.)
  const file = addSkin(source, goldBelly), then = frozen(withSkins(without, file.skins, { from: file, body: bodyOf(without) })), back = frozen(paint(without, 'front', [[3, 3], [4, 3], [3, 4], [4, 4]], PINK));
  const now = withSkins(back, then.skins, { from: then, sent: without, body: bodyOf(back) });
  assert.deepEqual([now.skins, seen(now), seen(now, goldBelly.id)[3].slice(3, 5)], [then.skins, seen(back), [GOLD, GOLD]]);
});

test('a skin that comes back finds what it was colored for under the letter that has now, by its color', () => {
  // (The belly went while a new color had its letter, and came back as the last one: another skin is colored on that new color.)
  const E = PAINT_LETTERS[4], swap = { [C]: E }, moved = { ...source, front: { ...source.front, art: source.front.art.map(row => [...row].map(ch => swap[ch] ?? ch).join('')) }, colors: Object.fromEntries(Object.entries(source.colors).map(([ch, color]) => [swap[ch] ?? ch, color])) };
  const now = frozen(addSkin(moved, colored(without, it => it.choose(C, TEAL), skinId(2)))), back = skinFor(now, goldBelly, { body: bodyOf(now) }), both = addSkin(now, back);
  assert.deepEqual([back.colors, seen(both, back.id)[3].slice(3, 5), seen(both)], [{ [E]: GOLD }, [GOLD, GOLD], seen(source)]);
});

test('a skin the editor still has, but the file doesn’t any more, says nothing about a letter', () => {
  const old = colored(source, it => it.choose(A, TEAL), skinId(3)), editor = frozen({ ...without, skins: [old] }), file = addSkin(source, goldBelly), now = withSkins(editor, file.skins, { from: file, body: bodyOf(without) });
  assert.deepEqual(now.skins, [goldBelly]);
  assert.deepEqual(seen(now, goldBelly.id)[0].slice(0, 3), [PINK, PINK, PINK], 'the new color isn’t the belly');
});

test('another color for what only an added part or the picture of an animation has: the skin’s color for it stays on it', () => {
  const TAIL = PAINT_LETTERS[4], tail = frozen(cleanSource({ ...source, colors: { ...source.colors, [TAIL]: PINK }, front: { ...source.front, hanging: { how: 'added', parts: [{ at: [3, 6], art: [TAIL + TAIL, TAIL + TAIL] }] } } })), onTail = colored(tail, it => it.choose(TAIL, GOLD));
  const file = frozen(addSkin(tail, onTail)), next = frozen(changeColor(tail, TAIL, TEAL)), now = withSkins(next, file.skins, { from: file, body: bodyOf(next) });
  assert.equal(now.colors, next.colors, 'it’s still the same thing');
  const play = flat('sleep', [ROWS.map((row, r) => (r ? row : TAIL.repeat(3) + row.slice(3)))]), played = frozen(cleanSource({ ...source, colors: { ...source.colors, [TAIL]: PINK }, plays: [play], follows: { [TAIL]: TAIL }, picks: { sleep: play.id } }));
  const its = frozen(addSkin(played, onTail)), other = frozen(changeColor(played, TAIL, TEAL));
  assert.equal(withSkins(other, its.skins, { from: its, body: bodyOf(other) }).colors, other.colors);
});

test('the same thing in another color keeps its letter, and so does what was painted on or moved', () => {
  const file = addSkin(source, goldBelly), kept = drawn => { assert.equal(withSkins({ ...drawn, skins: file.skins }, file.skins, { from: file, body: bodyOf(drawn) }).colors, drawn.colors); assert.equal(skinFor(drawn, goldBelly, { body: bodyOf(drawn) }), goldBelly); };
  kept(source);
  kept(changeColor(source, C, PINK));
  kept(paint(changeColor(source, C, PINK), 'front', [...TOP, [3, 3]], TEAL));
  kept(changeColor(changeColor(source, C, PINK), A, GOLD));
  kept(small(['........', ...ROWS], { legs: marked([1, 7, 2, 8], [5, 7, 6, 8]), eyes: marked([1, 3, 1, 3], [6, 3, 6, 3]) }));
  // (Its color as it was says it, too, wherever it is now.)
  kept(paint(mergeColors(source, C, A), 'front', TOP, WHITE));
});

test('a letter that a skin in the drawing says something about stays what it is, wherever its squares went', () => {
  const file = addSkin(source, goldBelly), other = colored(source, it => it.choose(C, PINK), skinId(2)), moved = paint(changeColor(file, C, PINK), 'front', [[3, 3], [4, 3], [3, 4], [4, 4]], BLUE);
  const drawn = frozen({ ...moved, front: { ...moved.front, art: [C.repeat(3) + moved.front.art[0].slice(3), ...moved.front.art.slice(1)] } }), now = withSkins(drawn, [...file.skins, other], { from: file, body: bodyOf(drawn) });
  assert.deepEqual([now.front, now.colors, now.skins.length], [drawn.front, drawn.colors, 2]);
  const { skins, ...apart } = drawn;
  assert.notDeepEqual(withSkins(apart, file.skins, { from: file, body: bodyOf(apart) }).front, drawn.front, '(without one it is something new)');
});

test('a dark edge that gets another color on one side: the skin has its color for it whichever of the two came last', () => {
  const rows = ['.DDDDDD.', 'DAAAAAAD', 'DAAAAAAD', 'DAAAAAAD', 'DAAAAAAD', '.DDDDDD.'].map(row => [...row].map(ch => ({ A, D })[ch] ?? ch).join(''));
  const plain = frozen(drawing(rows, { kind: 'noLegs', colors: { [A]: BLUE, [D]: INK } })), skin = colored(plain, it => { it.choose(D, GOLD); it.paint('front', [[7, 1], [7, 2]], TEAL); });
  const side = paint(changeColor(plain, A, PINK), 'front', [[7, 1], [7, 2], [7, 3], [7, 4]], TEAL), file = addSkin(plain, skin);
  const first = withSkins(side, file.skins, { from: file, body: bodyOf(side) }), last = addSkin(side, skinFor(side, skin, { body: bodyOf(side) }));
  assert.deepEqual(first, last);
  assert.equal(last.skins[0], skin, 'every letter is what it was');
  assert.equal(seen(last, skin.id)[1][0], GOLD);
});

test('a skin that takes the place of the one with its id brings no letter with it that this one had already', () => {
  // (The belly is gone for good, and its letter free for nobody as long as a skin says something about it.)
  const file = addSkin(changeColor(source, C, PINK), goldBelly), newer = frozen({ ...goldBelly, name: 'Sunrise' });
  assert.equal(skinFor(file, newer), newer);
});

test('the place it had: behind the nearest that is still there, else the first', () => {
  const [one, two, three, four] = [1, 2, 3, 4].map(n => coloredFor(source, n)), all = [one, two, three, four].reduce((now, skin) => addSkin(now, skin), source), ids = now => now.skins.map(({ id }) => id);
  const back = (now, skin, after) => ids(addSkin(now, skin, after.map(({ id }) => id)));
  assert.deepEqual(back(removeSkin(all, three.id), three, [one, two]), ids(all));
  assert.deepEqual(back(removeSkin(removeSkin(all, three.id), two.id), three, [one, two]), [one, three, four].map(({ id }) => id));
  assert.deepEqual(back(removeSkin(all, one.id), one, []), ids(all));
  assert.deepEqual(back([one, two, three].reduce((now, { id }) => removeSkin(now, id), all), three, [one, two]), [three.id, four.id]);
  assert.deepEqual(back(source, three, [one, two]), [three.id]);
});

test('drawings and skins by chance: nothing that was painted looks different, nothing in a skin gets lost, and no letter means two things', () => {
  let renamed = 0;
  for (let n = SEED; n < SEED + RUNS; n++) {
    const random = randomFrom(seedOf(`letters ${n}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)], color = () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}`;
    let drawn = random() < 0.3 ? everyMoment(source) : source;
    const file = frozen([1, 2].reduce((now, i) => addSkin(now, coloredFor(now, 10 * n + i)), drawn));
    for (let i = whole(1, 8); i > 0; i--) {
      const letters = Object.keys(drawn.colors);
      const does = one([() => mergeColors(drawn, one(letters), one(letters)), () => changeColor(drawn, one(letters), color()), () => paint(drawn, 'front', Array.from({ length: whole(1, 9) }, () => [whole(0, 7), whole(0, 5)]), color()),
        () => { const play = !drawn.plays && build(drawn, { name: 'Pebble' }).design && animated(drawn, 'sleep', n, { squares: 3 }); return play ? given(drawn, play) : drawn; }]);
      drawn = does();
    }
    const { design } = build(drawn, { name: 'Pebble' });
    if (!design) continue;
    const now = frozen(withSkins(frozen(drawn), file.skins, { from: file, body: design.body })), looks = `${n}`;
    assert.deepEqual(cleanSource(now), now, looks);
    assert.deepEqual(now.skins, file.skins, looks);
    assert.deepEqual([seen(now), picturesOf(now), now.picks, now.front.eyes], [seen(drawn), picturesOf(drawn), drawn.picks, drawn.front.eyes], looks);
    assert.equal(withSkins(now, file.skins, { from: file, body: bodyOf(now) }), now, `${looks}: once is enough`);
    if (now.colors !== drawn.colors) renamed++;
    for (const skin of file.skins) {
      const back = skinFor(drawn, skin, { body: design.body }), count = value => Object.values(value).sort().join();
      assert.deepEqual([count(back.palette), count(back.colors), back.inks, Object.keys(back.drawings)], [count(skin.palette), count(skin.colors), skin.inks, Object.keys(skin.drawings)], looks);
      assert.equal(skinFor(drawn, back, { body: design.body }), back, `${looks}: once is enough`);
      const { skins: [its] } = addSkin(drawn, back);
      assert.deepEqual(its, back, looks);
    }
  }
  assert.ok(renamed > RUNS / 20, `${renamed} got another letter`);
});
