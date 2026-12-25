// Which thing a letter of a skin is for (counted and waitingIn in maker/source.js): the drawing changes while the skin is deleted or was
// colored in another window, and one of the letters it says something about goes to another color or to an animation. What it says of that
// letter waits then, and counts again when the thing it was chosen for is back. Neither the drawing nor the skin ever changes for the other.
//   node --test tools/skins-letters.test.mjs        RUNS=2000 for more drawings by chance, SEED=100 for others
import './lib/pretend-runtime.mjs';                            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { squareColor } from '../engine/drawings.js';
import { lookFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { emptied, laid, pieceAt, pieceOf } from '../maker/editor/selection.js';
import { build, sideToPaint } from '../maker/plans/free.js';
import { addSkin, begun, changeColor, cleanSource, counted, fill, keepPlay, lay, mergeColors, paint, PAINT_LETTERS, playToOpen, removeSkin, setSide, uncounted, waitingIn, withSkins } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { coloredFor, skinId, withNames } from './lib/made-skins.mjs';
import { animated, everyMoment, flat, given, lettersOf, playId } from './lib/made-plays.mjs';

const RUNS = Number(process.env.RUNS) || 150, SEED = Number(process.env.SEED) || 0;
const [A, B, C, D, E] = PAINT_LETTERS, BLUE = '#3db4f5', DARK = '#1f78c2', WHITE = '#ffffff', INK = '#1b2a40', PINK = '#ff5fa2', TEAL = '#1fa3a0', GOLD = '#ffe08a', DARK_TEAL = '#0c5a58';
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
// A body, a belly (C), two legs, two eyes: the first four letters, so the next color gets the first one that is free.
const ROWS = ['AAAAAAAA', 'AAAAAAAA', 'ADAAAADA', 'AAACCAAA', 'AAACCAAA', 'AAAAAAAA', '.BB..BB.', '.BB..BB.'].map(row => [...row].map(ch => ({ A, B, C, D })[ch] ?? ch).join(''));
const small = (rows = ROWS, more = {}) => frozen(drawing(rows, { kind: 'legs', colors: { [A]: BLUE, [B]: DARK, [C]: WHITE, [D]: INK }, legs: marked([1, 6, 2, 7], [5, 6, 6, 7]), eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]), ...more }));
const built = source => build(source, { name: 'Pebble' }), designOf = source => built(source).design;
const open = (source, more) => { const { skins, plays, ...bare } = designOf(source); return openColoring(withNames(bare, source), more); };
const colored = (source, does, id = skinId(1)) => { const it = open(source, { id, name: 'Sunset' }); does(it); const skin = it.result(); assert.ok(!skin.problem, skin.problem); return frozen(skin); };
// The colors of every square, in one of its skins or as it was drawn, and all colors its pictures have in that skin.
function seen(source, id, view = 'front') {
  const design = designOf(source), me = { design, look: lookFor(design, id) }, art = view === 'front' ? design.body.art : design.body.variants[view.slice(6)].art;
  return art.map((row, r) => [...row].map((ch, c) => squareColor(me, view, c, r, 0)?.toLowerCase() ?? null));
}
const top = (source, id) => seen(source, id)[0].slice(0, 3), belly = (source, id) => seen(source, id)[3].slice(3, 5), noteOf = (source, id) => built(source).skins.find(one => one.id === id);
const picturesOf = ({ colors, plays = [] }) => plays.map(({ pictures }) => pictures.map(({ art }) => art.map(row => [...row].map(ch => colors[ch]?.toLowerCase() ?? null))));
const TOP = [[0, 0], [1, 0], [2, 0]];

// The belly gets the color of the body, and three squares on top a new one: that has the belly's letter now. Once with a drawing whose
// colors have no names yet (one of today, and every picture that was taken in before there were any), and once with one that has them.
const goldBelly = source => colored(source, it => { it.choose(C, GOLD); it.paint('front', [[0, 5], [1, 5]], TEAL); }), patched = source => frozen(paint(mergeColors(source, C, A), 'front', TOP, PINK));
const old = small(), named = frozen(begun(old)), onTop = patched(old);

for (const [what, source] of [['a file of today', old], ['one with names', named]]) {
  const skin = goldBelly(source), without = patched(source);
  test(`a new color has a letter of a skin (${what}): the drawing and the skin stay as they are, and the skin's color waits`, () => {
    assert.equal(without.front.art[0][0], C, 'the letter went to the new color');
    const now = withSkins(without, [skin]);
    assert.deepEqual(now, { ...without, skins: [skin] });
    assert.deepEqual(cleanSource(now), now);
    assert.deepEqual(addSkin(without, skin), now, 'whichever of the two came last');
    assert.equal(withSkins(now, [skin]), now);
    assert.deepEqual([top(now, skin.id), seen(now, skin.id)[5].slice(0, 3)], [[PINK, PINK, PINK], [TEAL, TEAL, BLUE]], 'what was painted is where it was');
    assert.deepEqual(seen(now), seen(without), 'nothing is seen of it in the drawing');
    const { colors, again } = noteOf(now, skin.id);
    assert.deepEqual([colors, again.includes('front')], [[C], true], 'and it is said');
  });
  test(`the editor has the skin, too (${what}): something new gets a letter that no skin says anything about, as long as there is one`, () => {
    const now = patched(addSkin(source, skin));
    assert.deepEqual([now.front.art[0].slice(0, 3), Object.keys(now.colors), now.skins], [E.repeat(3), [A, B, D, E], [skin]]);
    assert.deepEqual([top(now, skin.id), waitingIn(skin, now)], [[PINK, PINK, PINK], []]);
    // All others are in use: then it gets that one, and the skin's color waits.
    const rest = [...PAINT_LETTERS].slice(4), more = Array.from({ length: 8 }, (_, r) => rest.slice(r * 8, r * 8 + 8).join('').padEnd(8, A)), names = source.names && { names: { ...source.names, ...Object.fromEntries(rest.map((ch, i) => [ch, `all${String(i).padStart(3, '0')}`])) } };
    const full = frozen(cleanSource({ ...small([...more, ...ROWS], { colors: { ...source.colors, ...Object.fromEntries(rest.map((ch, i) => [ch, `#1020${(16 + i).toString(16)}`])) }, legs: marked([1, 14, 2, 15], [5, 14, 6, 15]), eyes: marked([1, 10, 1, 10], [6, 10, 6, 10]) }), ...names }));
    assert.equal(Object.keys(full.colors).length, 64);
    const last = patched(addSkin(full, goldBelly(full)));
    assert.deepEqual([last.front.art[0].slice(0, 3), waitingIn(last.skins[0], last).includes(C)], [C.repeat(3), true]);
  });
  test(`the belly is back with Undo (${what}), also in another color: it has the skin's color again`, () => {
    for (const back of [source, changeColor(source, C, DARK_TEAL)]) {
      const now = withSkins(back, addSkin(without, skin).skins);
      assert.deepEqual([belly(now, skin.id), noteOf(now, skin.id)], [[GOLD, GOLD], undefined]);
    }
  });
  test(`what is painted again after that is something new (${what}), also in the same place and in the same color: the color waits`, () => {
    const again = paint(mergeColors(source, C, A), 'front', [[3, 3], [4, 3], [3, 4], [4, 4]], WHITE), now = addSkin(again, skin);
    assert.equal(again.front.art[3], source.front.art[3]);
    assert.deepEqual([belly(now, skin.id), noteOf(now, skin.id).colors], [[WHITE, WHITE], [C]]);
  });
  test(`two skins say something about two things that had the same letter (${what}): each colors only its own`, () => {
    const onPink = colored(without, it => it.choose(C, TEAL), skinId(2)), both = [onPink, skin], pink = withSkins(without, both), back = withSkins(source, both);
    assert.deepEqual(both.map(({ id }) => top(pink, id)), [[TEAL, TEAL, TEAL], [PINK, PINK, PINK]]);
    assert.deepEqual(both.map(({ id }) => belly(back, id)), [[WHITE, WHITE], [GOLD, GOLD]]);
    // Neither is there.
    const none = withSkins(mergeColors(source, C, A), both);
    assert.deepEqual(both.map(({ id }) => noteOf(none, id).colors), [[C], [C]]);
    // Another color for the pink, in the editor that was open all the time.
    const blue = withSkins(changeColor(without, C, DARK_TEAL), both);
    assert.deepEqual(both.map(({ id }) => top(blue, id)), [[TEAL, TEAL, TEAL], [DARK_TEAL, DARK_TEAL, DARK_TEAL]]);
  });
  test(`an animation has the letter now (${what}): it looks the same in the skin`, () => {
    const merged = mergeColors(source, C, A), play = flat('sleep', [merged.front.art.map((row, r) => (r ? row : C.repeat(3) + row.slice(3)))]);
    const played = frozen(keepPlay(merged, { play, colors: { ...merged.colors, [C]: PINK }, follows: { [A]: A } }).source), now = addSkin(played, skin);
    assert.ok(lettersOf(played.plays[0]).has(C));
    assert.deepEqual([now, cleanSource(now)], [{ ...played, skins: [skin] }, now]);
    assert.deepEqual(noteOf(now, skin.id).colors, [C]);
    const looks = Object.keys(designOf(now).body.variants).map(look => seen(now, skin.id, `front.${look}`)).flat(2);
    assert.deepEqual([looks.includes(PINK), looks.includes(GOLD)], [true, false]);
  });
  test(`the same thing keeps the skin's color (${what}): with another color, painted on, in another place, beside a new edge`, () => {
    const file = addSkin(source, skin), counts = drawn => assert.deepEqual([waitingIn(skin, drawn), counted(skin, drawn) === skin], [[], true]);
    counts(source);
    counts(changeColor(source, C, PINK));
    counts(paint(changeColor(source, C, PINK), 'front', [...TOP, [3, 3]], TEAL));
    counts(changeColor(changeColor(source, C, PINK), A, GOLD));
    counts(paint(paint(changeColor(file, C, PINK), 'front', [[3, 3], [4, 3], [3, 4]], BLUE), 'front', TOP, PINK));
    assert.deepEqual(top(paint(paint(file, 'front', [[3, 3], [4, 3], [3, 4]], BLUE), 'front', TOP, WHITE), skin.id), [GOLD, GOLD, GOLD]);
  });
}

test('all 64 letters are on the body and one of them is something else by now: the skin’s color waits all the same', () => {
  const many = Object.fromEntries([...PAINT_LETTERS].map((ch, i) => [ch, `#2000${(i + 16).toString(16)}`])), rows = Array.from({ length: 12 }, (_, r) => (r < 8 ? PAINT_LETTERS.slice(8 * r, 8 * r + 8) : A.repeat(8)));
  const full = frozen(begun(drawing(rows, { kind: 'noLegs', colors: many, eyes: marked([1, 9, 1, 9], [6, 9, 6, 9]) }))), skin = colored(full, it => it.choose(C, GOLD)), at = [[2, 0]];
  const now = addSkin(paint(mergeColors(full, C, A), 'front', at, PINK), skin);
  assert.deepEqual([Object.keys(now.colors).length, now.front.art[0][2]], [64, C]);
  const colors = seen(now, skin.id);
  assert.deepEqual([colors[0][2], colors.flat().includes(GOLD), noteOf(now, skin.id).colors], [PINK, false, [C]]);
  assert.deepEqual(colors, seen(now), 'nothing else has another color');
  assert.equal(seen(addSkin(full, skin), skin.id)[0][2], GOLD);
});

test('a skin the editor still has, but the file doesn’t any more, goes', () => {
  const gone = colored(old, it => it.choose(A, TEAL), skinId(3)), skin = goldBelly(old);
  assert.deepEqual(withSkins(frozen({ ...onTop, skins: [gone] }), [skin]).skins, [skin]);
  assert.equal(Object.hasOwn(withSkins(frozen({ ...onTop, skins: [gone] }), []), 'skins'), false);
});

test('another color for what only an added part or the picture of an animation has: the skin’s color for it stays on it', () => {
  const tail = frozen(cleanSource({ ...old, colors: { ...old.colors, [E]: PINK }, front: { ...old.front, hanging: { how: 'added', parts: [{ at: [3, 6], art: [E + E, E + E] }] } } })), onTail = colored(tail, it => it.choose(E, GOLD));
  assert.deepEqual(waitingIn(onTail, changeColor(tail, E, TEAL)), []);
  const play = flat('sleep', [ROWS.map((row, r) => (r ? row : E.repeat(3) + row.slice(3)))]), played = frozen(cleanSource({ ...old, colors: { ...old.colors, [E]: PINK }, plays: [play], follows: { [E]: E }, picks: { sleep: play.id } }));
  assert.deepEqual(waitingIn(onTail, changeColor(played, E, TEAL)), []);
});

test('a belly gets the very color of a hat that isn’t there any more: the skin’s color for the hat is never on it, also when an animation still shows the hat', () => {
  const PASTED = { cells: [[0, 0], [1, 0], [0, 1], [1, 1]].map(at => [...at, PINK]) };
  for (const source of [old, named]) for (const isShown of [false, true]) for (const [becomes, its, waits] of [[bare => changeColor(bare, C, PINK), GOLD, [E]], [bare => fill(bare, 'front', [3, 3], PINK), PINK, [C, E]], [bare => lay(bare, 'front', PASTED, [3, 3]), PINK, [C, E]]]) {
    const drawn = paint(source, 'front', TOP, PINK), hat = frozen(isShown ? keepPlay(drawn, { play: flat('sleep', [drawn.front.art]), colors: drawn.colors, follows: { [E]: E } }).source : drawn);
    const skin = colored(hat, it => { it.choose(C, GOLD); it.choose(E, TEAL); }), bare = frozen(paint(hat, 'front', TOP, BLUE)), now = addSkin(becomes(bare), skin);
    assert.deepEqual([belly(now), belly(now, skin.id), top(now, skin.id), noteOf(now, skin.id).colors.toSorted()], [[PINK, PINK], [its, its], [BLUE, BLUE, BLUE], waits]);
    const back = addSkin(hat, skin);
    assert.deepEqual([belly(back, skin.id), top(back, skin.id), noteOf(back, skin.id)], [[GOLD, GOLD], [TEAL, TEAL, TEAL], undefined]);
  }
});

test('a hat that is cut or copied and pasted somewhere else is that hat: it has the skin’s color there, also when an animation still shows it', () => {
  for (const isShown of [false, true]) for (const source of [old, named]) {
    const drawn = paint(source, 'front', TOP, PINK), hat = frozen(isShown ? keepPlay(drawn, { play: flat('sleep', [drawn.front.art]), colors: drawn.colors, follows: { [E]: E } }).source : drawn);
    const skin = colored(hat, it => it.choose(E, GOLD)), piece = frozen(pieceOf(hat, 'front', [0, 0, 2, 0])), gone = frozen(emptied(hat, 'front', [0, 0, 2, 0])), at = [4, 0];
    const lies = now => seen(addSkin(now, skin), skin.id)[0].slice(4, 7), other = paint(gone, 'front', [[0, 1]], TEAL);
    assert.ok(!Object.values(gone.names ?? {}).includes(hat.names[E]));
    // (Something else was painted in between while the drawing had no such skin, it was colored in another window: that has the hat's letter
    // now, unless an animation has it. Then it's a new hat.)
    for (const [bare, its] of [[gone, GOLD], [hat, GOLD], [other, isShown ? GOLD : PINK]]) assert.deepEqual(lies(laid(bare, 'front', pieceAt(piece, at, [8, 8]), at)), [its, its, its]);
    assert.deepEqual(laid(gone, 'front', piece, piece.at), hat);
    // Something else has that very color meanwhile: what is pasted is more of that.
    assert.deepEqual(lies(laid(changeColor(gone, C, PINK), 'front', pieceAt(piece, at, [8, 8]), at)), [PINK, PINK, PINK]);
  }
});

test('a hat in two colors is cut, something else gets a new color, and the hat is pasted: it is in the skin’s colors, but for one that something else has the letter of', () => {
  const GREEN = '#2e8b57', LILAC = '#b388ff', NEW = '#102030', box = [0, 0, 2, 1];
  // (tries: so many other colors are tried in that animation first, and undone.)
  const napping = (now, tries = 0) => {
    const work = createPlayWork({ ...playToOpen(now, designOf(now)), name: 'Nap', id: playId(1), as: 'sleep' });
    work.begin('still');
    for (let i = 0; i < tries; i++) { work.choose(`#4050${(16 + i).toString(16)}`); work.press([4, 4]); work.undo(); }
    work.choose(NEW); work.press([4, 4]);
    return keepPlay(now, work.result().out).source;
  };
  // (With ready legs an animation begins with a color that had no letter in the drawing.)
  const added = frozen(begun(small(ROWS.slice(0, 6), { legs: { how: 'added', style: 'block', cols: [1, 5], width: 2, length: 2, color: '#a14b2f' } })));
  for (const source of [old, named, added]) for (const button of [[], [[5, 5]]]) {
    const drawn = paint(paint(source, 'front', [...TOP, ...button], PINK), 'front', TOP.map(([c]) => [c, 1]), GREEN), skin = colored(drawn, it => { it.choose(drawn.front.art[0][0], GOLD); it.choose(drawn.front.art[1][0], LILAC); });
    const hat = frozen(addSkin(drawn, skin)), piece = frozen(pieceOf(hat, 'front', box)), gone = frozen(emptied(hat, 'front', box));
    const between = { nothing: gone, painted: paint(gone, 'front', [[7, 5]], NEW), 'an animation': napping(gone), 'an animation, after many other colors': napping(gone, PAINT_LETTERS.length), ...(button.length && { 'the button in another color': changeColor(gone, hat.front.art[0][0], NEW) }) };
    for (const [what, bare] of Object.entries(between)) {
      assert.ok(what === 'nothing' || Object.values(bare.colors).includes(NEW), what);
      const its = seen(laid(bare, 'front', piece, piece.at), skin.id), lost = what === 'the button in another color';
      assert.deepEqual([its[0].slice(0, 3), its[1].slice(0, 3)], [Array(3).fill(lost ? PINK : GOLD), Array(3).fill(LILAC)], what);
    }
  }
});

test('ready eyes beside painted ones are painted in, too, in no letter of something that isn’t there any more: a skin’s color for that isn’t on them', () => {
  const dark = '#1a1a1a', legs = marked([1, 6, 2, 7], [5, 6, 6, 7]), eyed = frozen(begun(small(ROWS.map(row => row.replaceAll(D, A)), { eyes: { how: 'added', style: 'pupil', at: [[1, 1], [5, 1]], color: dark }, side: { art: ROWS.map(row => row.replace(D, A)), eyes: marked([6, 2, 6, 2]), legs } })));
  const hat = frozen(paint(eyed, 'front', TOP, dark)), letter = hat.front.art[0][0], skin = colored(hat, it => it.choose(letter, GOLD)), bare = addSkin(paint(hat, 'front', TOP, BLUE), skin), drawnOf = ({ skins, ...drawn }) => drawn;
  // (Shut, they are a line in their dark color.)
  assert.ok(Object.keys(designOf(bare).body.eyes.closed).length);
  assert.deepEqual([drawnOf(bare), seen(bare, skin.id)], [eyed, seen(eyed)]);
});

test('a hat in the very color of its legs, in another letter: the hat’s color of a skin isn’t on the legs once its side can be drawn', () => {
  const rows = ['BBBAAAAA', 'AAAAAAAA', 'ADAAAADA', 'AAAAAAAA', 'AAAAAAAA', '.C....C.'].map(row => [...row].map(ch => ({ A, B, C, D })[ch] ?? ch).join(''));
  const source = frozen(begun(small(rows, { colors: { [A]: BLUE, [B]: DARK, [C]: DARK, [D]: INK }, legs: marked([1, 5, 1, 5], [6, 5, 6, 5]) }))), skin = colored(source, it => it.choose(B, GOLD));
  const before = addSkin(source, skin), after = setSide(before, { from: 'drawn', ...sideToPaint(before) });
  for (const [what, one] of Object.entries({ before, after })) {
    const design = designOf(one);
    assert.deepEqual([top(one, skin.id), design.body.legs, lookFor(design, skin.id).color('@legs', 0, 0, 0)], [[GOLD, GOLD, GOLD], { cols: [1, 6], color: DARK }, DARK], what);
  }
});

test('a dark edge that gets another color on one side: the skin has its color for it whichever of the two came last', () => {
  const rows = ['.DDDDDD.', 'DAAAAAAD', 'DAAAAAAD', 'DAAAAAAD', 'DAAAAAAD', '.DDDDDD.'].map(row => [...row].map(ch => ({ A, D })[ch] ?? ch).join(''));
  const plain = frozen(drawing(rows, { kind: 'noLegs', colors: { [A]: BLUE, [D]: INK } })), skin = colored(plain, it => { it.choose(D, GOLD); it.paint('front', [[7, 1], [7, 2]], TEAL); });
  const side = paint(changeColor(plain, A, PINK), 'front', [[7, 1], [7, 2], [7, 3], [7, 4]], TEAL), last = addSkin(side, skin);
  assert.deepEqual(withSkins(side, [skin]), last);
  assert.equal(seen(last, skin.id)[1][0], GOLD);
});

// ---------- the copy that is looked at and colored ----------
test('the copy of a skin without what waits: the same one for the same letters, in letters that no drawing has, and known by the skin it is of', () => {
  const skin = goldBelly(named), without = patched(named), copy = counted(skin, without), all = [...Object.keys(copy.palette), ...Object.keys(copy.colors), ...Object.values(copy.drawings).flatMap(({ on }) => [...on.join('')])];
  assert.ok(!all.includes(C) && all.some(ch => ch.length === 1 && ch !== '.' && !PAINT_LETTERS.includes(ch)));
  assert.equal(counted(skin, { ...without, picks: {} }), copy);
  assert.deepEqual([counted(copy, without), waitingIn(copy, without)], [copy, []]);
  assert.equal(uncounted(skin), skin);
  assert.deepEqual(uncounted({ ...copy, id: skinId(7), name: 'Dawn' }), { ...skin, id: skinId(7), name: 'Dawn' });
});
test('a color that waits is on no pixel of an animation either, however many colors of its own that has', () => {
  const skin = colored(named, it => { for (const ch of [A, B, C, D]) it.choose(ch, GOLD); }), without = [A, B, C, D].reduce((now, ch, i) => paint(now, 'front', ROWS.flatMap((row, r) => [...row].flatMap((is, c) => (is === ch ? [[c, r]] : []))), `#10203${i}`), paint(named, 'front', ROWS.flatMap((row, r) => [...row].map((_, c) => [c, r])), PINK));
  const its = Object.fromEntries([...PAINT_LETTERS].slice(-8).map((ch, i) => [ch, `#a0b0c${i}`])), play = flat('sleep', [[Object.keys(its).join(''), ...without.front.art.slice(1)]]);
  const now = frozen(keepPlay(without, { play, colors: { ...without.colors, ...its } }).source), copy = counted(skin, now), design = designOf(now);
  assert.ok(waitingIn(skin, now).length > 2 && copy !== skin);
  const me = { design, look: lookFor({ ...design, skins: { [skin.id]: copy } }, skin.id) }, [look] = Object.keys(design.body.variants);
  assert.deepEqual([...play.pictures[0].art[0]].map((_, c) => squareColor(me, `front.${look}`, c, 0, 0).toLowerCase()), Object.values(its));
});
test('colored again while a color waits: unchanged it is the skin as it was, and changed it knows what the companion has now', () => {
  const skin = goldBelly(named), without = patched(named), it = open(without, { skin: counted(skin, without) });
  assert.equal(it.worn().colors[C], undefined, 'the new color isn’t the belly');
  assert.deepEqual(uncounted(it.result()), skin);
  it.choose(C, DARK_TEAL);
  const next = it.result();
  assert.deepEqual([uncounted(next), next.colors], [next, { [C]: DARK_TEAL }]);
  assert.ok(Object.entries(next.of).every(([ch, name]) => without.names[ch] === name) && next.of[C]);
  assert.deepEqual(top(addSkin(without, next), next.id), [DARK_TEAL, DARK_TEAL, DARK_TEAL]);
  it.undo();
  assert.deepEqual(uncounted(it.result()), skin, 'undone: as it was');
});
test('only another name while a color waits, also of a letter that is gone altogether: it is the skin as it was with that name', () => {
  for (const without of [patched(named), frozen(mergeColors(named, C, A))]) {
    const skin = goldBelly(named), it = open(without, { skin: counted(skin, without) });
    assert.ok(it.rename('Dusk'));
    assert.deepEqual([uncounted(it.result()), it.worn().label], [{ ...skin, name: 'Dusk' }, 'Dusk']);
    it.undo();
    assert.deepEqual(uncounted(it.result()), skin, 'the name undone');
    // With a color it's colored again, and once that is undone it only has another name.
    it.rename('Dusk'); it.choose(A, TEAL);
    const next = uncounted(it.result());
    assert.deepEqual([next.name, next.colors, next.drawings.front.on], ['Dusk', { [A]: TEAL }, designOf(without).body.art]);
    it.undo();
    assert.deepEqual(uncounted(it.result()), { ...skin, name: 'Dusk' });
  }
});

test('the place it had: behind the nearest that is still there, else the first', () => {
  const [one, two, three, four] = [1, 2, 3, 4].map(n => coloredFor(old, n)), all = [one, two, three, four].reduce((now, skin) => addSkin(now, skin), old), ids = now => now.skins.map(({ id }) => id);
  const back = (now, skin, after) => ids(addSkin(now, skin, after.map(({ id }) => id)));
  assert.deepEqual(back(removeSkin(all, three.id), three, [one, two]), ids(all));
  assert.deepEqual(back(removeSkin(removeSkin(all, three.id), two.id), three, [one, two]), [one, three, four].map(({ id }) => id));
  assert.deepEqual(back(removeSkin(all, one.id), one, []), ids(all));
  assert.deepEqual(back([one, two, three].reduce((now, { id }) => removeSkin(now, id), all), three, [one, two]), [three.id, four.id]);
  assert.deepEqual(back(old, three, [one, two]), [three.id]);
});

test('drawings and skins by chance: neither changes for the other, and a letter that waits colors nothing', () => {
  let waited = 0;
  for (let n = SEED; n < SEED + RUNS; n++) {
    const random = randomFrom(seedOf(`letters ${n}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)], color = () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}`;
    const source = n % 2 ? named : old;
    let drawn = random() < 0.3 ? everyMoment(source) : source;
    const file = frozen([1, 2].reduce((now, i) => addSkin(now, coloredFor(now, 10 * n + i)), drawn));
    for (let i = whole(1, 8); i > 0; i--) {
      const letters = Object.keys(drawn.colors);
      const does = one([() => mergeColors(drawn, one(letters), one(letters)), () => changeColor(drawn, one(letters), color()), () => paint(drawn, 'front', Array.from({ length: whole(1, 9) }, () => [whole(0, 7), whole(0, 5)]), color()),
        () => { const play = !drawn.plays && designOf(drawn) && animated(drawn, 'sleep', n, { squares: 3 }); return play ? given(drawn, play) : drawn; }]);
      drawn = does();
    }
    if (!designOf(drawn)) continue;
    const now = frozen(withSkins(frozen(drawn), file.skins)), looks = `${n}`, notes = built(now).skins;
    assert.deepEqual([cleanSource(now), now.skins, { ...now, skins: null }], [now, file.skins, { ...drawn, skins: null }], looks);
    assert.deepEqual([seen(now), picturesOf(now)], [seen(drawn), picturesOf(drawn)], looks);
    for (const skin of file.skins) {
      const waits = waitingIn(skin, drawn), copy = counted(skin, drawn), chosen = waits.filter(ch => Object.hasOwn(skin.colors, ch));
      assert.equal(copy === skin, !waits.length, looks);
      assert.deepEqual(uncounted(copy), skin, looks);
      for (const ch of waits) assert.ok(Object.hasOwn(drawn.colors, ch) && !Object.hasOwn(copy.colors, ch) && !Object.hasOwn(copy.palette, ch), looks);
      const note = notes.find(({ id }) => id === skin.id);
      if (note?.why !== 'another') assert.ok(chosen.every(ch => note.colors.includes(ch)), `${looks}: it is said`);
      if (note) assert.ok(note.colors.every(ch => ch.length > 1 || Object.hasOwn(skin.colors, ch)), `${looks}: in the letters of the skin`);
      waited += chosen.length;
    }
  }
  assert.ok(waited > RUNS / 20, `${waited} colors waited`);
});
