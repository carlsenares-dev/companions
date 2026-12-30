// What a person does where they make an animation, without a page (maker/editor/play-work.js): how it begins, its pictures and
// their squares, colors, moments, hats, Undo, and the animation that comes out.
//   node --test tools/play-work.test.mjs                  with a few random days on each of the companions below
//   DAYS=40 node --test tools/play-work.test.mjs          more of them (and 40 days with colors, each on any companion there is)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { laidFlat, mainOf, squareOf, standsAtRest } from '../engine/at-rest.js';
import { airborne } from '../engine/catalog.js';
import { layPlays } from '../engine/lay-plays.js';
import { LIMITS, PAINT_LETTERS } from '../engine/design-check.js';
import { cleanAnimation, cleanPlay } from '../engine/own-file.js';
import { roundMs } from '../engine/play-pictures.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { standingFigure } from '../engine/standing.js';
import { begin, headOn } from '../engine/beginnings.js';
import { PACES, createPlayWork } from '../maker/editor/play-work.js';
import { build } from '../maker/plans/free.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { drawing, marked } from './lib/drawn-sources.mjs';

const text = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), load = id => JSON.parse(text(`companions/${id}/design.json`)), copy = value => JSON.parse(JSON.stringify(value));
const ID = 'my-000000000001', OTHER = 'my-000000000002', RED = '#ff0000', LIME = '#00ff01', BLUE = '#0000ff', spot = ([c, r]) => [c + 0.5, r + 0.5];

// One somebody made, with arms and legs: what a host gives of it.
const source = drawing(['...BBBBBB...', '..BBBBBBBB..', '..BKBBBBKB..', '..BBBBBBBB..', 'WWBBBBBBBBWW', 'WWBBDDDDBBWW', '..BBDDDDBB..', '...DD..DD...', '...DD..DD...', '...KK..KK...'],
  { kind: 'legs', eyes: marked([3, 2, 3, 2], [8, 2, 8, 2]), arms: marked([0, 4, 1, 5], [10, 4, 11, 5]), legs: marked([3, 7, 4, 9], [7, 7, 8, 9]) });
const made = { design: { ...build(source).design, id: 'my-0000000000aa' }, colors: source.colors, reserved: Object.keys(source.colors) };
// Little Bit, one that flies, one that floats with its arms out (it can't fly in a picture), one with a left side of its own, one with
// eyes that are painted, one with little room, and one that was made.
const CAST = { bit: { design: load('bit') }, jellyfish: { design: load('jellyfish') }, ghost: { design: load('ghost') }, goldfish: { design: load('goldfish') }, snail: { design: load('snail') }, medusa: { design: load('medusa') }, made };

function open(who, more = {}) {
  const given = { ...(typeof who === 'string' ? CAST[who] : who), id: ID, ...more }, kept = [], told = { changed: [], released: 0 };
  const work = createPlayWork(given, { kept: about => kept.push(about), changed: what => told.changed.push(what), release() { told.released++; } });
  const one = {
    work, kept, told, given,
    press(...squares) { work.down(spot(squares[0])); for (const square of squares.slice(1)) work.move([spot(square)]); work.up(); },
    // The rows on the grid, and all pictures as colors.
    rows: () => work.picture().art, arts: () => work.row().pictures.map(({ art }) => art),
    // The first square on the grid that shows a color, or that has a letter.
    find: (what, n = 0) => { const { art, colors } = work.picture(), all = art.flatMap((row, r) => [...row].flatMap((ch, c) => (what === ch || colors[ch] === what ? [[c, r]] : []))); return all.at(n); },
    // Another color for all that has this one.
    recolor(from, to) { work.choose(from); work.chooser(from); work.mix(to); work.end(); },
    out() { const { out, problem } = work.result(); assert.equal(problem, null, `there is one: ${problem}`); return out; },
    sound() { return sound(one); },
  };
  return one;
}

// What is always so: what is handed over is clean and goes whole, or there is none and it says why. And what the grid shows is
// what plays.
const WHY = ['none', 'empty', 'room', 'size', 'kind'];
function sound({ work, given: { design, colors: source, follows: shared = {}, reserved, others } }) {
  const about = work.now(), { out, design: laid, problem, at } = work.result(about), { pictures, colors } = work.row(about);
  if (!out) { assert.ok(WHY.includes(problem), problem); assert.equal(laid, null); assert.equal(problem === 'none', !pictures.length); if (problem === 'empty') assert.ok(at.length); return problem; }
  const { play } = out;
  assert.equal(problem, null);
  assert.deepEqual(cleanPlay(copy(play), out.colors), { play, left: false });
  assert.deepEqual(layPlays(design, [play], out).left, []);
  if (reserved) for (const ch of reserved) assert.deepEqual([out.colors[ch], out.follows[ch] ?? shared[ch]], [source[ch], out.follows[ch]], `${ch} is as it was`);
  else assert.deepEqual(cleanAnimation(copy({ for: design.id, ...out })), { for: design.id, ...out, left: false });
  const used = new Set(play.pictures.flatMap(({ art }) => [...art.join('')]));
  for (const ch of Object.keys(out.colors)) assert.ok(used.has(ch) || reserved?.includes(ch) || (source && Object.hasOwn(source, ch)), `${ch} has a use`);
  if (others) for (const one of others.plays) if (one.id !== play.id && (['idle', 'dance'].includes(one.as) || one.as !== play.as)) assert.ok(laid.plays.some(({ id }) => id === one.id) || layPlays(design, others.plays, others).left.some(({ id }) => id === one.id));
  assert.deepEqual(play.pictures.map(({ art }, i) => inFrame(pictures[i].art, art)), play.pictures.map(({ art }) => art));
  assert.deepEqual(laid.plays.find(({ id }) => id === play.id).steps.map(([, ms]) => ms), pictures.map(({ ms }) => ms));
  drawn(laid, play).forEach((rows, i) => assert.deepEqual(rows, shownAs(play.pictures[i].art, colors), `picture ${i}`));
  return null;
}
// The pictures of an animation as the rig draws them, in the design it's laid in: rows of colors. (What lies beside the picture is an
// error.) more: what it does. And the rows of a picture's letters as that.
const shownAs = (art, colors) => art.map(row => [...row].map(ch => colors[ch] ?? '.').join(' '));
const offset = (paper, art) => [(paper[0].length - art[0].length) / 2, paper.length - art.length];
const inFrame = (paper, art) => { const [x, y] = offset(paper, art); return paper.slice(y).map(row => row.slice(x, x + art[0].length)); };
const headOnPaper = ({ cols, top }, [x, y]) => ({ cols: cols.map(c => c + x), top: top + y });
function drawn(laid, { id, view, pictures }, more = {}) {
  const { design: still, pose } = standsAtRest(laid, view), look = lookFor(laid);
  return laid.plays.find(one => one.id === id).steps.map(([variant], i) => {
    const { art } = pictures[i], w = art[0].length, rig = buildCompanion(still, { ...pose, ...more, variant, bw: w, bh: art.length }, 0), squares = laidFlat(rig, look);
    const rows = art.map((row, r) => [...row].map((_, c) => { const at = squareOf(c - Math.floor(w / 2), r + rig.bottom - art.length + 1), color = squares.get(at)?.color; squares.delete(at); return color ?? '.'; }).join(' '));
    assert.equal(squares.size, 0, `picture ${i}: nothing beside it`);
    return rows;
  });
}
// All that can be seen of an animation in the companion's own look, as text: awake, blinking, asleep and looking aside, from either
// side, with a hat and clothes, and while its lights blink and flicker, also how much shows through and what a bowl that turns takes round.
const LOOKS = [{}, { eyes: 'closed' }, { eyes: 'sleep' }, { eyes: 'left' }, { eyes: 'right' }, { blink: true }, { outfit: { head: 'tophat', body: 'hoodie' } }].flatMap(more => [{ ...more, face: 1 }, { ...more, face: -1 }]);
function everyLook(design, play, out) {
  const { design: laid, left } = layPlays(design, [play], out), { design: still, pose } = standsAtRest(laid, play.view), look = lookFor(laid), { blink, flicker } = design.body;
  assert.deepEqual(left, []);
  const times = [0, ...(blink ? [blink.period * 1.5] : []), ...(flicker ? [0, 1, 2, 3, 4, 5].map(i => (i + 0.5) * flicker.every) : [])];
  return laid.plays[0].steps.flatMap(([variant], i) => { const { art } = play.pictures[i]; return LOOKS.flatMap(more => times.map(now => [...laidFlat(buildCompanion(still, { ...pose, ...more, variant, bw: art[0].length, bh: art.length }, now), look)].map(([at, { tag, c, r, layer }]) => `${at} ${layer} ${tag[0] === '@' ? look.color(tag, c, r, 0) : tag}`).sort().join().toLowerCase())); });
}
// The color of every square in all pictures.
const allColors = ({ work }) => { const { pictures, colors } = work.row(); return pictures.map(({ art }) => shownAs(art, colors)); };
const lettersOf = play => new Set(play.pictures.flatMap(({ art }) => [...art.join('').replaceAll('.', '')]));
// Colors one square of the picture that is open, and looks whether that is all that changed: no other square, no hat, and in the
// companion's own look nothing at all but that square, whatever became of the letters. (itself: also not the hat of this picture. In one
// that has many colored squares it can be found somewhere else with one more.) Gives the letters that went.
function oneSquare(one, square, color, itself = true) {
  const { work, given: { design } } = one, before = copy(one.out()), was = allColors(one), { open: at } = work.state();
  work.choose(color); assert.equal(work.state().message, null, 'there is room for it'); one.press(square);
  const out = copy(one.out()), [c, r] = square, row = was[at][r].split(' ');
  row[c] = color; was[at][r] = row.join(' '); assert.deepEqual(allColors(one), was);
  const paper = one.rows(), onPaper = ({ art, head }) => head && headOnPaper(head, offset(paper, art));
  assert.ok(lettersOf(out.play).size <= 32 || one.given.reserved);
  const hats = ({ play }) => play.pictures.map((one, i) => (itself || i !== at) && onPaper(one));
  assert.deepEqual(hats(out), hats(before));
  const without = ({ play }) => {
    const next = copy(play), pic = next.pictures[at], [x, y] = offset(paper, pic.art);
    if (pic.art[r - y]?.[c - x] !== undefined) pic.art[r - y] = `${pic.art[r - y].slice(0, c - x)}.${pic.art[r - y].slice(c - x + 1)}`;
    const head = onPaper(before.play.pictures[at]);
    pic.head = head && headOnPaper(head, [-x, -y]);
    return next;
  };
  const now = everyLook(design, without(out), out), then = everyLook(design, without(before), before), other = now.findIndex((look, i) => look !== then[i]);
  assert.equal(other, -1, 'nothing else looks another way, whatever it does');
  return Object.keys(before.colors).filter(ch => !out.colors[ch]);
}

test('somebody clicks "Hop" and changes two pixels: it hops that way', () => {
  const one = open('bit'), { work } = one;
  assert.deepEqual([work.state().begins, work.state().as, work.state().view, work.size(), work.picture()], [true, 'idle', 'front', null, null]);
  assert.deepEqual(work.result().problem, 'none');
  assert.deepEqual(work.ways().map(({ id }) => id).at(-1), 'still');
  assert.ok(work.ways().every(({ play, colors }) => play.pictures.every(({ art }) => /^[.]*$/.test([...art.join('')].filter(ch => !colors[ch]).join('')))));
  work.begin('hop');
  assert.deepEqual([one.kept.length, work.state().begins, work.state().open, work.now().name], [1, false, 0, '']);
  assert.equal(sound(one), null);
  const before = one.arts(), square = one.find(work.colors().own[0][0], 5);
  work.mirror(); work.choose(RED);
  one.press(square, [square[0] + 1, square[1]]);
  assert.equal(one.kept.length, 2);
  assert.deepEqual([work.colorAt(square), work.colorAt([square[0] + 1, square[1]])], [RED, RED]);
  assert.deepEqual(one.arts().slice(1), before.slice(1), 'only in this picture');
  sound(one);
  const { play, on } = one.out();
  assert.deepEqual([play.id, play.name, play.as, play.view, play.pictures.length, on.view], [ID, 'My animation', 'idle', 'front', 6, 'front']);
  work.typing('Red hop'); work.end();
  assert.deepEqual([work.now().name, one.out().play.name], ['Red hop', 'Red hop']);
  work.undo(); work.undo(); assert.deepEqual(one.arts(), before);
  work.undo(); assert.deepEqual([work.state().begins, work.can()], [true, { undo: false, redo: true }]);
  work.redo(); work.redo(); assert.equal(work.colorAt(square), RED);
});

test('twelve pictures from nothing but how it stands', () => {
  const one = open('bit'), { work } = one;
  work.begin('still');
  assert.equal(one.arts().length, 1); const { color: body } = work.state();
  for (let i = 1; i < 12; i++) { work.add(); assert.equal(work.state().open, i); work.choose(i % 2 ? RED : BLUE); work.press(one.find(body, i)); }
  assert.deepEqual([one.arts().length, one.kept.length, new Set(one.arts().map(art => art.join())).size], [12, 23, 12]);
  work.time(PACES.quick); work.time(PACES.slow, 3); work.thereAndBack(true);
  assert.deepEqual(work.row().pictures.map(({ pace }) => pace).join(' '), 'quick quick quick slow quick quick quick quick quick quick quick quick');
  assert.equal(work.clock().round, 22 * 100 + 2 * 300);
  assert.equal(one.sound(), null);
  assert.equal(one.out().play.back, true);
  work.often(4); assert.equal(one.out().play.times, 4);
  work.often(100); assert.equal(one.out().play.times, work.clock().most);
  for (let i = one.kept.length; i > 0; i--) work.undo();
  assert.deepEqual([work.state().begins, work.can().undo], [true, false]);
});

for (const [name, who] of Object.entries(CAST)) test(`opened again it’s the same, whatever it was, also after something was changed and taken back (${name})`, () => {
  for (const as of open(name).work.moments().map(one => one.as)) {
    const first = open(name, { as, name: 'Mine' });
    for (const { id: way } of first.work.ways()) {
      first.work.begin(way); first.work.mirror(); first.work.choose(RED); first.press(first.find('.', 3));
      const out = copy(first.out()), again = open(who, { play: out.play, colors: out.colors, follows: out.follows, ...(out.on && { on: out.on }) });
      assert.deepEqual([again.out(), again.work.now().name, again.work.state().begins], [out, 'Mine', false], `${name} ${as} ${way}`);
      assert.equal(again.sound(), null);
      again.work.choose(LIME); again.press(again.find('.')); again.work.add(); again.work.time(300);
      assert.notDeepEqual(again.out(), out);
      again.work.undo(); again.work.undo(); again.work.undo();
      assert.deepEqual(again.out(), out);
      first.work.anew();
    }
  }
});

test('what a file says of the numbers and the hat stays, and a picture without a place for the hat gets none until it’s changed', () => {
  const one = open('bit'); one.work.begin('hop'); one.work.often(5);
  const file = copy(one.out()), marked = { cols: [2, file.play.pictures[2].art[0].length - 1], top: 3 };
  delete file.play.pictures[1].head; file.play.pictures[2].head = marked;
  const { work, out, press, find } = open('bit', file);
  assert.deepEqual(out(), file);
  work.add(0); assert.equal(out().play.times, 5, 'how often it is said stays');
  work.show(2); work.choose(RED); press(find('.')); assert.ok(out().play.pictures[2].head);
  work.show(3); press(find('.')); assert.deepEqual(headOnPaper(out().play.pictures[3].head, offset(work.picture().art, out().play.pictures[3].art)), headOnPaper(marked, [3, 5]));
});

// ---------- colors ----------
test('a pixel that’s colored over changes, and nothing else. Two things in one color stay two', () => {
  const one = open('bit'), { work } = one;
  work.begin('still'); work.mirror(); work.more('top');
  const { colors, art } = work.picture(), { follows } = one.out(), twice = Object.keys(colors).filter(ch => Object.keys(colors).some(other => other !== ch && colors[other] === colors[ch]));
  assert.ok(twice.length >= 2, 'it has two letters with one color');
  // (With the color of one of them, picked up from it, a square gets that very letter.)
  for (const ch of twice) {
    const square = one.find('.', 7 + twice.indexOf(ch));
    work.pick(one.find(ch)); assert.equal(work.state().color, colors[ch]); one.press(square);
    assert.equal(one.rows()[square[1]][square[0]], ch);
  }
  assert.equal(one.kept.length, 2 + twice.length);
  // Coloring one that has that color already is no step, and it stays what it was.
  work.pick(one.find(twice[0])); one.press(one.find(twice[1])); assert.equal(one.kept.length, 2 + twice.length);
  assert.deepEqual(one.out().follows, follows);
  assert.equal(art.length, one.rows().length); one.sound();
});

test('a new color has a letter of its own, also beside those Undo can bring back, and what nothing has goes in the end', () => {
  const one = open('bit'), { work } = one;
  work.begin('still'); work.mirror(); work.choose(RED); const at = one.find('.'); one.press(at);
  const red = one.rows()[at[1]][at[0]];
  work.undo(); work.choose(BLUE); one.press(at);
  assert.notEqual(one.rows()[at[1]][at[0]], red);
  work.tool('eraser'); one.press(at);
  assert.ok(!Object.values(one.out().colors).includes(BLUE));
  work.undo(); assert.ok(Object.values(one.out().colors).includes(BLUE)); one.sound();
});

test('one color changed for all pictures: it’s no longer the companion’s, and one step', () => {
  const one = open('bit'), { work } = one;
  work.begin('hop');
  const [[body]] = work.colors().own, ch = one.rows().flatMap(row => [...row]).find(letter => work.picture().colors[letter] === body), before = copy(one.out());
  assert.ok(before.follows[ch]);
  work.choose(body); work.chooser(body); work.mix(RED);
  assert.deepEqual([work.colorAt(one.find(RED)), work.now().colors[ch], work.can().undo], [body, body, true], 'seen, not kept');
  assert.ok(Object.values(work.trial().colors).includes(RED)); assert.equal(work.colors().own[0][0], RED);
  work.end();
  assert.deepEqual([one.kept.length, one.out().colors[ch], one.out().follows[ch]], [2, RED, undefined]);
  assert.ok(one.out().play.pictures.every(({ head }, i) => assert.deepEqual(head, before.play.pictures[i].head) === undefined), 'the hat sits where it sat');
  assert.equal(one.sound(), null);
  // Its head is still found in a picture that is changed afterwards.
  work.show(3); work.mirror(); work.choose(LIME); one.press(one.find('.', 0));
  const onPaper = ({ art, head }) => headOnPaper(head, offset(one.rows(), art));
  assert.deepEqual(onPaper(one.out().play.pictures[3]), onPaper(before.play.pictures[3]));
  work.undo(); work.undo(); assert.deepEqual(one.out(), before);
});

test('what a made companion shares with its drawing never changes from here', () => {
  const one = open('made'), { work } = one;
  work.begin('hop');
  const { B } = source.colors;
  assert.ok(one.rows().join('').includes('B'), 'its pictures have the letters of its drawing');
  one.recolor(B, RED);
  const { colors, follows, play } = one.out(), [red] = Object.keys(colors).filter(ch => colors[ch] === RED);
  assert.deepEqual([colors.B, follows[red], source.colors[red]], [B, undefined, undefined]);
  assert.ok(!play.pictures.some(({ art }) => art.join('').includes('B')) && play.pictures.every(({ art }) => art.join('').includes(red)));
  // Now it's this animation's alone: another color is only another color. One that the source has already is that one.
  one.recolor(RED, LIME); assert.equal(one.out().colors[red], LIME);
  one.recolor(LIME, source.colors.D); assert.ok(!Object.hasOwn(one.out().colors, red) && one.rows().join('').includes('D'));
  assert.equal(one.sound(), null);
  // Opened again with what it gave, the letter it had alone is still its own.
  work.undo(); const out = copy(one.out()), again = open('made', { play: out.play, colors: out.colors, follows: out.follows });
  assert.deepEqual(again.out(), out); again.recolor(LIME, BLUE); assert.equal(again.out().colors[red], BLUE); again.sound();
});

test('there is an end of colors: 32 in a file, and no letter of a source is taken twice', () => {
  function full({ work, press, find, rows }, most) {
    let said = 0;
    work.begin('still'); work.mirror(); for (let i = 0; i < 6; i++) work.more('top');
    for (let i = 0; i < 70; i++) { work.choose(`#${(0x100000 + i * 4099).toString(16)}`); if (work.state().message?.key === 'tooMany') said++; else press(find('.')); }
    assert.equal(new Set(rows().join('').replaceAll('.', '')).size, most); assert.ok(said > 0);
    work.chooser(RED, true); assert.equal(work.state().message.key, 'tooMany');
  }
  const bit = open('ghost'); full(bit, 32); assert.ok([null, 'room'].includes(bit.sound())); assert.equal(Object.keys(bit.out().colors).length, 32);
  // (Those of the source its pictures don't have are taken all the same.)
  const rest = Object.fromEntries([...'EFGHIJ'].map((ch, i) => [ch, `#0${i}0${i}0${i}`])), one = open(made, { colors: { ...made.colors, ...rest }, reserved: [...made.reserved, ...Object.keys(rest)] });
  full(one, PAINT_LETTERS.length - 6); assert.ok(![...'EFGHIJ'].some(ch => one.rows().join('').includes(ch)));
});

test('a new color fits where all letters are in use for fewer colors: two with one color become one, and nothing else is seen of it', () => {
  // (Those three have all 32, Almost only from the front.)
  for (const [id, ...views] of [['slime', 'front', 'side'], ['unread', 'front', 'side'], ['almost', 'front']]) for (const view of views) {
    const one = open({ design: load(id) }), { work } = one;
    work.look(view); work.begin('hop'); if (work.state().mirror) work.mirror();
    const before = copy(one.out()), steps = one.kept.length;
    assert.equal(lettersOf(before.play).size, 32, id); work.chooser(RED, true); assert.equal(work.state().message, null); work.takeBack();
    assert.equal(oneSquare(one, one.find('.'), RED).length, 1, 'one went for it');
    for (let i = 1; i < before.play.pictures.length; i++) { work.show(i); assert.deepEqual(oneSquare(one, one.find('.', i), RED), []); }
    assert.equal(one.sound(), null); assert.equal(one.kept.length, steps + before.play.pictures.length);
    // It's in the same step: with the square gone all letters are there again.
    for (const _ of before.play.pictures) work.undo();
    assert.deepEqual(one.out(), before);
    // More of them, until nothing can become one any more.
    let n = 0; work.show(0); for (let i = 0; i < 3; i++) work.more('top');
    for (; n < 32; n++) { work.choose(`#${(0x100000 + n * 4099).toString(16)}`); if (work.state().message) break; one.press(one.find('.')); assert.ok(lettersOf(one.out().play).size <= 32); }
    assert.ok(n > 15, `${id}: ${n}`); assert.equal(one.sound(), null);
  }
});

// An animation for Bit with these letters, one after the other in an otherwise empty picture: [letter, color, how many, what it follows].
function lettered(who, letters) {
  const { art } = who.design.body, w = art[0].length, all = letters.map(([ch, , n]) => ch.repeat(n)).join('').padEnd(w * Math.ceil(letters.reduce((sum, [, , n]) => sum + n, 1) / w), '.');
  const pictures = [{ art: ['.'.repeat(w), ...all.match(new RegExp(`.{${w}}`, 'g'))], ms: 200 }];
  return open(who, { play: { id: ID, name: 'Letters', as: 'idle', view: 'front', times: 1, pictures }, colors: Object.fromEntries(letters.map(([ch, color]) => [ch, color])), follows: Object.fromEntries(letters.filter(([, , , to]) => to).map(([ch, , , to]) => [ch, to])) });
}
const others = n => Array.from({ length: n }, (_, i) => [PAINT_LETTERS[i + 10], `#${(0x200000 + i * 4099).toString(16)}`, 2]);
test('which two become one: first those that follow the same or nothing, then the one with the fewest squares, never an eye and what is no eye', () => {
  // (Bit's mouth and its eyes' color are one: "m" and "K".)
  const { palette } = CAST.bit.design.body, dark = palette.K.toLowerCase(), one = lettered(CAST.bit, [['A', LIME, 9], ['B', LIME, 7], ['C', dark, 3, 'K'], ['D', dark, 5, 'm'], ...others(28)]), { work } = one;
  const next = color => { const before = lettersOf(one.out().play); work.choose(color); if (work.state().message) return work.state().message.key; one.press(one.find('.')); const now = lettersOf(one.out().play); return [...before].filter(ch => !now.has(ch)).join(); };
  assert.equal(palette.m.toLowerCase(), dark); assert.equal(lettersOf(one.out().play).size, 32); work.mirror(); if (work.state().mirror) work.mirror();
  assert.deepEqual([next(RED), one.rows().join('').split('A').length - 1], ['B', 16]);
  assert.deepEqual([next(BLUE), one.rows().join('').split('D').length - 1, one.out().follows.D], ['C', 8, 'm']);
  assert.equal(next('#010203'), 'tooMany'); assert.equal(one.sound(), null);
  // One whose last square is colored over is free again: nothing has to become one for that.
  const last = lettered(CAST.bit, [['A', LIME, 9], ['B', LIME, 7], ['E', '#abcdef', 1], ...others(29)]); last.work.choose(RED); if (last.work.state().mirror) last.work.mirror(); last.press(last.find('E'));
  assert.deepEqual([['A', 'B', 'E'].map(ch => last.rows().join('').includes(ch)), last.sound()], [[true, true, false], null]);
  // The bee's feelers are drawn over a hat, a leprechaun's hat isn't under its clothes, some of a goldfish's water goes round in its
  // bowl, and the shine on that is a little see-through. What has the same color and isn't like that is another.
  for (const [id, a, b] of [['bee', 'A', 'K'], ['leprechaun', 'H', 'G'], ['goldfish', 'O', 'N'], ['goldfish', 'i', 'x']]) for (const to of [b, undefined]) {
    const { palette } = load(id).body, two = lettered({ design: load(id) }, [['A', palette[a].toLowerCase(), 4, a], ['B', palette[b].toLowerCase(), 4, to], ...others(30)]);
    assert.equal(palette[a].toLowerCase(), palette[b].toLowerCase()); two.work.choose(RED); assert.equal(two.work.state().message?.key, 'tooMany', `${id} ${a} ${to}`);
  }
  // The white of the duck's eye shuts, another white doesn't.
  const duck = lettered({ design: load('duck') }, [['A', '#ffffff', 4, 'H'], ['B', '#ffffff', 4], ...others(30)]); duck.work.choose(RED); assert.equal(duck.work.state().message.key, 'tooMany');
});

test('no reserved letter goes when there is no other left', () => {
  const rest = Object.fromEntries([...PAINT_LETTERS].filter(ch => !made.colors[ch]).slice(0, 58).map((ch, i) => [ch, `#${(0x300000 + i * 4099).toString(16)}`])), colors = { ...made.colors, ...rest }, one = open(made, { colors, reserved: Object.keys(colors) }), { work } = one;
  work.begin('hop'); work.mirror(); work.choose(LIME); one.press(one.find('.', 0)); work.choose(BLUE); one.press(one.find('.', 0));
  one.recolor(LIME, BLUE); const its = () => Object.keys(one.out().colors).filter(ch => !colors[ch]);
  assert.deepEqual([its().length, Object.keys(one.out().colors).length], [2, 64]);
  work.choose(RED); assert.equal(work.state().message, null); one.press(one.find('.', 0));
  assert.deepEqual([its().map(ch => one.out().colors[ch]).sort(), one.sound()], [[BLUE, RED], null]);
  work.choose(LIME); assert.equal(work.state().message.key, 'tooMany');
});

// A made one whose eyes are painted in three colors, and so shut by themselves. Its white is only there.
const eyed = drawing(['....BBBBBB....', '..BBBBBBBBBB..', '..WPBBBBBBWP..', '..KWBBBBBBKW..', '..KKBBBBBBKK..', '..BBBDDDDBBB..', '....DD..DD....'], { kind: 'legs', eyes: marked([2, 2, 3, 4], [10, 2, 11, 4]), legs: marked([4, 6, 5, 6], [8, 6, 9, 6]) });
const withEyes = { design: { ...build(eyed).design, id: 'my-0000000000ab' }, colors: eyed.colors, reserved: Object.keys(eyed.colors) };
const WHITE = '#ffffff', asleep = ({ work, out }) => drawn(work.result().design, out().play, { eyes: 'sleep' });
function sleeping(one, [c, r], i = 0) {
  const [x, y] = offset(one.rows(), one.out().play.pictures[i].art);
  return asleep(one)[i][r - y]?.split(' ')[c - x] ?? '.';
}
test('white is white all the while, also where the companion has it only in its eyes. The eye’s own is what was picked up there', () => {
  const duck = open({ design: load('duck') }, { as: 'sleep' }), { work } = duck;
  work.begin('breathe'); if (work.state().mirror) work.mirror(); const eye = duck.find(WHITE), its = () => duck.rows()[eye[1]][eye[0]], letter = ([c, r]) => duck.rows()[r][c];
  work.choose(WHITE); duck.press([1, 0]); assert.deepEqual([work.colorAt([1, 0]), sleeping(duck, [1, 0]), letter([1, 0]) === its()], [WHITE, WHITE, false]);
  assert.notEqual(sleeping(duck, eye), WHITE, 'its eye shuts');
  // Filled, and with both halves at once.
  work.tool('fill'); duck.press([11, 0]); assert.equal(sleeping(duck, [11, 0]), WHITE); work.undo(); work.tool('pencil'); work.mirror(); duck.press([0, 1]); assert.deepEqual([[0, 1], [work.size()[0] - 1, 1]].map(at => sleeping(duck, at)), [WHITE, WHITE]); work.mirror();
  // Picked up from the eye it's that eye's, until another color is chosen or mixed, or the pick is taken back.
  const next = (does, at) => { does(); work.tool('pencil'); duck.press(at); return letter(at) === its(); }, pick = () => work.pick(eye);
  assert.equal(next(pick, [2, 0]), true); assert.notEqual(sleeping(duck, [2, 0]), WHITE);
  assert.equal(next(() => { pick(); work.choose(WHITE); }, [3, 0]), false);
  assert.equal(next(() => { pick(); work.chooser(WHITE, true); work.mix(RED); work.mix(WHITE); work.end(); }, [8, 0]), false);
  assert.equal(next(() => { work.choose(WHITE); work.tool('picker'); work.down(spot(eye)); work.takeBack(); }, [9, 0]), false);
  // A square that is white already stays what it was, and the eye moved as a piece is still the eye.
  assert.equal(next(() => work.choose(WHITE), eye), true); assert.equal(duck.sound(), null);
  work.tool('select'); duck.press([0, 0], [work.size()[0] - 1, eye[1] + 1]); work.copy(); const was = duck.rows()[eye[1]]; work.show(1); work.paste(); work.end(); assert.equal(duck.rows()[eye[1]], was);
});

test('the white that was picked up from an eye is a white like any other once nothing is left of that eye', () => {
  const duck = open({ design: load('duck') }, { as: 'sleep' }), { work } = duck; work.begin('still'); if (work.state().mirror) work.mirror();
  const eye = duck.find(WHITE), ch = duck.rows()[eye[1]][eye[0]]; work.pick(eye); work.tool('eraser'); for (let at; (at = duck.find(ch)); ) duck.press(at);
  work.tool('pencil'); duck.press([1, 0]); assert.deepEqual([work.colorAt([1, 0]), sleeping(duck, [1, 0]), duck.rows()[0][1] === ch], [WHITE, WHITE, false]);
  while (!duck.find(ch)) work.undo(); duck.press([1, 0]); assert.equal(duck.rows()[0][1], ch, 'and that eye’s again when it’s back');
});

test('a piece from another companion is colors somebody chose, whatever its letters are here', () => {
  const clipboard = { piece: null }, duck = createPlayWork({ design: load('duck'), id: ID, as: 'sleep' }, { clipboard }); duck.begin('still'); const { art, colors } = duck.picture(), row = art.findIndex(one => [...one].some(ch => colors[ch] === WHITE)), at = [...art[row]].findIndex(ch => colors[ch] === WHITE), ch = art[row][at];
  // (White with the very letter that the duck's eye has.)
  clipboard.piece = { at: [0, 0], size: [2, 1], cells: [[0, 0, WHITE, ch], [1, 0, WHITE, ch]] }; duck.paste(); duck.end();
  assert.deepEqual([duck.colorAt([0, 0]), duck.colorAt([1, 0]), duck.picture().art[0].slice(0, 2).includes(ch)], [WHITE, WHITE, false]);
  const { design, out } = duck.result(); assert.equal(drawn(design, out.play, { eyes: 'sleep' })[0][0].slice(0, 15), `${WHITE} ${WHITE}`);
});

test('a made one that turns white doesn’t shut with its eyes, and its next animation has the eyes’ own white again', () => {
  const one = open(withEyes, { as: 'sleep' }), { work } = one; work.begin('breathe'); const { B } = eyed.colors, body = one.find(B);
  assert.notEqual(one.out().follows.W, undefined); one.recolor(B, WHITE); assert.equal(one.sound(), null); assert.ok(!one.rows()[body[1]][body[0]].includes('W')); assert.equal(sleeping(one, body), WHITE);
  const { play, colors, follows } = copy(one.out()), [white] = Object.keys(colors).filter(ch => !eyed.colors[ch]);
  const next = open(withEyes, { id: OTHER, colors, follows, others: { plays: [play], colors, follows }, reserved: Object.keys(colors) }); next.work.begin('hop');
  assert.deepEqual([next.rows().join('').includes('W'), next.rows().join('').includes(white), next.out().follows[white], next.out().colors[white], next.sound()], [true, false, undefined, WHITE, null]);
});

test('a color whose squares are all gone comes back with a letter there is room for: never 33', () => {
  for (const id of ['slime', 'ghost', 'duck']) {
    const one = open({ design: load(id) }), { work } = one, letters = () => lettersOf({ pictures: work.now().pictures }).size;
    work.begin('still'); if (work.state().mirror) work.mirror(); for (let i = 0; i < 8; i++) work.more('top');
    work.choose(RED); const at = one.find('.'); one.press(at); work.tool('select'); one.press(at, at); work.copy(); work.tool('eraser'); one.press(at); work.tool('pencil');
    for (let n = 0; n < 60; n++) { work.choose(`#${(0x100000 + n * 4099).toString(16)}`); if (work.state().message) break; one.press(one.find('.')); }
    assert.equal(work.state().message.key, 'tooMany'); assert.deepEqual([letters(), one.sound()], [32, null], id);
    work.choose(RED); if (!work.state().message) { one.press(one.find('.')); assert.equal(letters(), 32, id); }
    assert.equal(work.state().message?.key, 'tooMany'); work.paste(); assert.equal(work.state().message.key, 'tooManyPasted'); work.end(); assert.deepEqual([letters(), one.sound()], [32, null], id);
    // With one step less there is room for it, and for nothing else.
    work.undo(); work.choose(RED); assert.equal(work.state().message, null); one.press(one.find('.')); assert.deepEqual([letters(), one.sound()], [32, null], id);
  }
});

test('a piece with a color that needs room: seen while it floats, nothing if it’s taken back, and one step', () => {
  const clipboard = { piece: null }, kept = [], work = createPlayWork({ design: load('slime'), id: ID }, { clipboard, kept: about => kept.push(about) }), one = { work };
  work.begin('hop'); const before = copy(work.result().out), was = allColors(one);
  clipboard.piece = { at: [0, 0], size: [2, 1], cells: [[0, 0, RED, 'A'], [1, 0, BLUE, 'B']] };
  const grid = () => { const { art, colors } = work.picture(); return shownAs(art, colors); }, row = [RED, BLUE, ...was[0][0].split(' ').slice(2)].join(' ');
  work.paste(); assert.equal(work.state().message, null); assert.deepEqual(grid(), [row, ...was[0].slice(1)]); assert.equal(kept.length, 1); work.takeBack();
  assert.deepEqual([copy(work.result().out), grid(), kept.length], [before, was[0], 1]);
  work.paste(); work.end(); assert.deepEqual([allColors(one), kept.length, work.result().problem, lettersOf(work.result().out.play).size], [[[row, ...was[0].slice(1)], ...was.slice(1)], 2, null, 32]);
  // Put down and cut in one go: what was under it is there again, in letters there still are.
  work.undo(); work.paste(); work.copy(true); assert.deepEqual([allColors(one), work.result().problem], [was, null]);
});

test('a piece that needed room, put down and taken back with Undo: the grid has its letters again, and what comes next changes only its own squares', () => {
  const clipboard = { piece: null }, work = createPlayWork({ design: load('slime'), id: ID }, { clipboard }), letters = () => work.row().pictures.map(({ art }) => art);
  work.begin('hop'); const was = work.picture(), before = copy(work.result().out), all = letters(), row = was.art.length - 1, col = [...was.art[row]].findIndex(ch => ch !== '.');
  clipboard.piece = { at: [0, 0], size: [2, 1], cells: [[0, 0, RED, 'A'], [1, 0, BLUE, 'B']] };
  work.paste(); assert.notDeepEqual(work.picture().art.slice(1), was.art.slice(1), 'two letters are one now'); work.end(); work.undo();
  assert.deepEqual([work.picture(), copy(work.result().out)], [was, before]);
  work.tool('select'); work.down(spot([col, row])); work.up(); work.empty();
  assert.deepEqual(letters(), all.map((art, i) => (i ? art : art.map((line, r) => (r === row ? `${line.slice(0, col)}.${line.slice(col + 1)}` : line)))));
});

// ---------- the moments ----------
test('the editor opens both fight templates on their chosen hit and keeps that picture through edits', () => {
  for (const [way, expected] of [['bump', 2], ['hop', 5]]) {
    const { work, out } = open('bit', { as: 'fight' });
    work.look('side');
    assert.ok(work.ways().some(({ id }) => id === way));
    work.begin(way);
    assert.equal(out().play.hit, expected);
    work.add();
    assert.equal(out().play.hit, expected + 1);
    work.hit(1);
    work.shift(1, 0);
    work.moment('attack');
    assert.equal(out().play.hit, 0);
  }
});

for (const as of ['fight', 'attack']) test(`${as}: the hit follows its picture, even when it was the last one in the file`, () => {
  const { work, out } = open('bit', { as });
  work.begin('still');
  assert.equal(out().play.hit, 0);
  work.add(); work.add();
  assert.equal(work.row().hit, 2);
  work.show(1); work.hit();
  assert.equal(out().play.hit, 1);
  work.shift(1, 2);
  assert.equal(out().play.hit, 2);
  const next = open('bit', out()).work;
  next.add(2);
  assert.equal(next.row().hit, 2);
  next.remove(2);
  assert.equal(next.result().out.play.hit, 2);
  next.remove(2);
  assert.equal(next.row().hit, 1);
  next.undo(); next.moment('dance');
  assert.ok(!('hit' in next.result().out.play));
  next.moment(as); next.hit(-1); next.hit(3);
  assert.equal(next.result().out.play.hit, 2);
  next.time(750);
  assert.equal(next.result().late, false);
  next.time(751, 0);
  assert.equal(next.result().late, as === 'fight');           // (a bug doesn't get out of the way)
  next.hit(1);
  assert.equal(next.result().late, false);
});

test('a fight counts the way back and is absent on a companion that never duels', () => {
  const { work } = open('made', { as: 'fight' });
  work.begin('still'); work.add(); work.add(); work.hit(0);
  work.time(1000); work.thereAndBack(true);
  assert.equal(work.clock().round, 4000);
  work.time(1001, 1);
  assert.ok(work.clock().round <= 4000 && work.result().less.includes('ms'));
  const bit = load('bit'), quiet = open({ design: { ...bit, moves: { ...bit.moves, no: ['fight.duel'] } } }, { as: 'fight' }).work;
  assert.ok(!quiet.moments().some(one => one.as === 'fight'));
  quiet.begin('still'); quiet.moment('fight');
  assert.notEqual(quiet.result().out.play.as, 'fight');
});

const usual = { bit: 'side', medusa: 'side', snail: 'side' };
test('what is offered, and from where: walking from the side, flying as its first way does', () => {
  const at = (name, as) => { const { work } = open(name); work.moment(as); return [work.state().view, work.views()]; };
  assert.deepEqual(open('bit').work.moments(), ['idle', 'dance', 'walk', 'hop', 'travel', 'pointer', 'sleep', 'fight', 'attack', 'win', 'lose'].map(as => ({ as, why: null })));
  assert.deepEqual(open('jellyfish').work.moments().map(({ as }) => as), ['idle', 'dance', 'fly', 'pointer', 'sleep', 'fight', 'attack', 'win', 'lose']);
  // (It stands on the ground and never walks: a walk would be seen here and nowhere else.)
  assert.deepEqual(open({ design: load('corner') }).work.moments().map(({ as }) => as), ['idle', 'dance', 'travel', 'pointer', 'sleep', 'fight', 'attack', 'win', 'lose']);
  for (const name of Object.keys(usual)) assert.deepEqual(at(name, 'walk'), ['side', ['front', 'side']], name);
  assert.deepEqual([at('jellyfish', 'fly'), at('bit', 'sleep'), at('jellyfish', 'walk')], [['front', ['front', 'side']], ['front', ['front', 'side']], ['front', ['front', 'side']]]);
  // (The two keep their places whatever is chosen: only the one it begins with differs.) A bee is seen from the side only as it flies.
  assert.deepEqual([at({ design: load('bee') }, 'fly'), at({ design: load('spark') }, 'fly')], [['side', ['side']], ['front', ['front', 'side']]]);
  // One whose arms reach out of its drawing can't fly in a picture. That is said before it begins, and nothing is offered for that.
  const ghost = open('ghost', { as: 'fly' }).work; assert.deepEqual([ghost.state().as, ghost.state().isSaid, ghost.moments().find(({ as }) => as === 'fly')], ['fly', true, { as: 'fly', why: 'size' }]);
  assert.deepEqual([ghost.ways(), ghost.free(), ghost.views(), ghost.templates()], [[], [], [], { ways: [], views: [], view: null }]);
  for (const view of [undefined, 'front', 'side']) for (const way of ['still', 'breathe', 'hop']) { ghost.begin(way, view); ghost.look(view); assert.deepEqual([ghost.state().begins, ghost.can().undo], [true, false], `${way} ${view}`); }
  ghost.moment('sleep'); ghost.moment('fly'); assert.deepEqual([ghost.state().as, ghost.state().message], ['sleep', { at: 'row', key: 'play.not.size', vars: undefined }]);
  ghost.begin('breathe'); assert.equal(ghost.now().as, 'sleep');
  // Another view, and another moment that hasn't got it.
  const { work } = open('bit', { as: 'walk' });
  work.look('front'); assert.equal(work.state().view, 'front'); assert.ok(work.ways().every(({ play }) => play.view === 'front'));
  work.moment('idle'); work.look('side'); work.begin('hop'); assert.equal(work.now().view, 'side');
  const drawn = open('bit').work;
  assert.deepEqual(drawn.free().map(({ id, view, play }) => [id, view, play.view]), [['still', 'front', 'front'], ['still', 'side', 'side']]);
  drawn.begin('still', 'side'); assert.deepEqual([drawn.now().view, drawn.now().pictures.length], ['side', 1]);
  const walks = open('bit').work; walks.moment('walk'); assert.equal(walks.free()[0].view, walks.state().view, 'the usual one is the first');
});

// What every movement can be for, and which moment it gets when nobody says one.
const GETS = { step: 'walk', bump: 'attack', kick: 'attack', punch: 'attack' };
const offers = (work, look) => ['front', 'side'].flatMap(view => { work.look(view); return work.state().view === view ? look(view) : []; });
test('nobody has to say what it’s for: every movement on the start page is made in the moment it suits, just as it’s shown', () => {
  const seen = new Set();
  for (const id of ['bit', 'clawd', 'ghost', 'ares', 'bee', 'jellyfish', 'cat', 'robot', 'made']) {
    const who = CAST[id] ?? { design: load(id) }, { work } = open(who);
    assert.deepEqual([work.state().as, work.state().isSaid, work.state().view], ['idle', false, 'front'], id);
    offers(work, view => {
      const { ways } = work.templates();
      for (const [free, all] of [[true, work.free()], [false, ways]]) for (const { id: way, play } of all) {
        const name = [id, free ? play.view : view, way].join(' ');
        assert.equal(play.as, GETS[way] ?? 'idle', name); seen.add(way);
        const one = open(who); one.work.begin(way, play.view);
        const { out, problem } = one.work.result();
        assert.deepEqual([problem, one.work.now().as, one.work.now().view, one.work.state().isSaid], [null, play.as, play.view, false], name);
        assert.deepEqual(out.play.pictures.map(({ art, ms }) => [art, ms]), play.pictures.map(({ art, ms }) => [art, ms]), name);
      }
      // Those there have always been come first in what is offered.
      assert.ok(ways.some(one => one.more) && ways.some(one => !one.more), [id, view].join(' '));
    });
  }
  for (const way of ['still', 'hop', 'breathe', 'step', 'bump', 'kick', 'punch', 'crouch', 'sit', 'nod', 'stretch', 'cheer']) assert.ok(seen.has(way), way);
});

test('with a moment somebody said only what can be that is offered, and it stays that', () => {
  for (const id of ['bit', 'cat', 'ares', 'jellyfish']) for (const as of ['idle', 'dance', 'walk', 'fly', 'sleep', 'attack', 'fight', 'win', 'lose', 'pointer']) {
    const who = CAST[id] ?? { design: load(id) }, { work } = open(who, { as });
    if (!work.moments().some(one => one.as === as)) { assert.deepEqual([work.state().as, work.state().isSaid], ['idle', false], `${id} ${as}: it never does that, so as if nobody had said it`); continue; }
    assert.deepEqual([work.state().as, work.state().isSaid], [as, true]);
    offers(work, view => {
      for (const { id: way, play } of [...work.free(), ...work.templates().ways]) {
        const one = open(who, { as }); one.work.begin(way, play.view);
        assert.deepEqual([play.as, one.work.now().as, one.work.now().view, one.work.result().problem], [as, as, play.view, null], [id, as, view, way].join(' '));
      }
    });
  }
});

test('a companion that flies keeps the requested moment on the start page', () => {
  const unexpected = [];
  for (const id of JSON.parse(text('companions/index.json'))) {
    const design = load(id);
    if (!airborne(design)) continue;
    const flying = createPlayWork({ design, id: ID, as: 'fly' });
    const { as, isSaid } = flying.state();
    const tiles = [...flying.free(), ...flying.templates().ways];
    if (as === 'fly' && isSaid && tiles.every(one => one.play.as === 'fly')) continue;
    if (tiles.some(one => one.id === 'still')) flying.begin('still');
    unexpected.push({ id, visibleMoment: isSaid ? as : null, drawItProduces: flying.result().out?.play.as });
  }
  assert.deepEqual(unexpected, []);
});

test('begun again it offers everything, until somebody says what it’s for', () => {
  const { work } = open({ design: load('cat') }), ids = () => work.ways().map(({ id }) => id).join(), all = ids();
  work.begin('hop'); work.anew(); assert.deepEqual([ids(), work.state().as, work.state().isSaid], [all, 'idle', false]);
  work.look('side'); work.begin('bump'); assert.deepEqual([work.now().as, work.now().view], ['attack', 'side']);
  work.anew('front'); assert.equal(ids(), all, 'a movement that hits a bug has said nothing');
  work.stay(); work.undo(); work.undo(); assert.deepEqual([work.state().begins, ids()], [true, all]);
  // On the card, beside the pictures.
  work.begin('hop'); work.moment('dance'); work.anew(); assert.deepEqual([work.state().as, work.state().isSaid], ['dance', true]);
  assert.ok(!ids().includes('nod') && ids() !== all);
  work.stay(); work.undo(); work.anew(); assert.equal(ids(), all, 'and that taken back');
  // One that was made before keeps its own.
  const old = open({ design: load('cat') }); old.work.begin('hop');
  const { play, colors, follows } = copy(old.out()), again = open({ design: load('cat') }, { play, colors, follows }).work;
  again.anew(); assert.deepEqual([again.state().as, again.state().isSaid], ['idle', true]);
});

test('who doesn’t bend their knees isn’t offered to crouch, and one that has a crouch keeps it', () => {
  const offered = id => { const { work } = open({ design: load(id) }); return offers(work, () => work.ways().map(one => one.id)); };
  const crouch = design => { const figure = standingFigure(design, 'front'); return { figure, play: begin('crouch', figure, { design, view: 'front', as: 'idle' }) }; };
  for (const id of ['athena', 'sherlock', 'cactus', 'ghost']) { assert.ok(crouch(load(id)).play, `${id}: its body could`); assert.ok(!offered(id).includes('crouch'), id); }
  for (const id of ['cat', 'robot', 'clawd', 'bit']) assert.ok(offered(id).includes('crouch'), id);
  const design = load('athena'), { figure, play: down } = crouch(design), play = { id: ID, name: 'Down', ...down };
  const { work } = open({ design }, { play, colors: figure.colors, follows: figure.follows }), { out, problem } = work.result();
  assert.deepEqual([problem, out.play.pictures.map(({ art, ms }) => [art, ms])], [null, play.pictures.map(({ art, ms }) => [art, ms])]);
});

test('the templates are always from where there are some, and the choice between the sides is there only where both have some', () => {
  const at = (name, as, view) => { const { work } = open(name); work.moment(as); if (view) work.look(view); const it = work.templates(); return [it.ways.filter(({ more }) => !more).map(({ id }) => id), it.views, it.view]; };
  // (Legs are seen to walk from the side alone.) Whoever looked from the front before still sees it, and it can be begun from there.
  for (const view of [null, 'front', 'side']) assert.deepEqual(at({ design: load('hamster') }, 'walk', view), [['step'], ['side'], 'side'], String(view));
  const { work } = open({ design: load('hamster') }); work.look('front'); work.moment('walk');
  const [{ id, play }] = work.templates().ways; work.begin(id, play.view);
  assert.deepEqual([work.now().view, work.now().pictures.length > 1], ['side', true]);
  assert.deepEqual(at('bit', 'walk'), [[], [], null], 'none can be seen on Bit');
  for (const view of ['front', 'side']) assert.deepEqual(at('bit', 'sleep', view), [['breathe'], ['front', 'side'], view]);
});

test('Clawd, whose body is a block, has the same beginnings, and what comes out is the block with the pictures laid in', () => {
  const design = load('clawd');
  assert.deepEqual([open({ design }).work.views(), open({ design }).work.moments().map(({ why }) => why)], [['front', 'side'], Array(11).fill(null)]);
  for (const view of ['front', 'side']) {
    const { work } = open({ design });
    work.look(view);
    assert.ok(work.ways().length > 2, view);
    for (const { id } of work.ways()) {
      work.begin(id);
      const { problem, out, design: laid } = work.result(), { variants, sideVariants } = laid.body;
      assert.deepEqual([problem, laid.body.kind, laid.plays[0].id, out.play.view], [null, 'block', ID, view], id);
      // (A block has no "side": block.js.)
      assert.deepEqual([variants, sideVariants].map(looks => Object.keys(looks ?? {}).length > 0), [view === 'front', view === 'side'], id);
      assert.deepEqual({ ...laid.body, palette: undefined, variants: undefined, sideVariants: undefined }, { ...design.body, palette: undefined, variants: undefined, sideVariants: undefined }, id);
    }
  }
});

test('there is room around it, five rows on top and three columns at each side', () => {
  for (const [name, as, view] of [['bit', 'idle'], ['bit', 'walk', 'side'], ['ghost', 'sleep'], ['medusa', 'attack', 'side'], ['snail', 'idle', 'side']]) {
    const one = open(name, { as }), { work } = one; if (view) work.look(view);
    const { play: { pictures: [{ art }] } } = work.ways().find(({ id }) => id === 'still'), [w, h] = [art[0].length, art.length];
    work.begin('still');
    assert.deepEqual([work.size(), work.state().view], [[w + 6, h + 5], view ?? 'front'], `${name} ${as}`);
    for (const rows of one.arts()) assert.deepEqual(rows, [...Array(5).fill('.'.repeat(w + 6)), ...art.map(row => `...${row}...`)], 'and it stands on the ground, in the middle');
    // All of it goes up, and its head is still whole.
    work.tool('select'); work.down([0.5, 5.5]); work.move([[w + 5.5, h + 4.5]]); work.up(); for (let i = 0; i < 5; i++) work.nudge([0, -1]); work.confirm([0, 0]);
    assert.deepEqual(one.rows(), [...art.map(row => `...${row}...`), ...Array(5).fill('.'.repeat(w + 6))]);
    one.sound();
    work.more('top'); assert.deepEqual(work.size(), [w + 6, h + 6], 'and there can be more');
    // Those that move already have it, too.
    const [first] = work.ways(), [w1, h1] = [first.play.pictures[0].art[0].length, first.play.pictures[0].art.length], other = open(name, { as }).work; if (view) other.look(view);
    other.begin(first.id); assert.deepEqual(other.size(), [w1 + 6, h1 + 5], `${name} ${first.id}`);
  }
  // Flying they have the size of its drawing.
  const fly = open('jellyfish', { as: 'fly' }).work, { art } = CAST.jellyfish.design.body; fly.begin('still'); assert.deepEqual(fly.size(), [art[0].length, art.length]);
  // Never larger than a picture can be, and as wide in odd or even.
  const large = (w, h) => { const rows = Array.from({ length: h }, () => 'B'.repeat(w)), { design } = build(drawing(rows, { eyes: marked([4, 4, 5, 5], [w - 6, 4, w - 5, 5]) })), { work } = open({ design: { ...design, id: 'my-0000000000ab' } }); work.begin('still'); return work.size(); };
  const [w, h] = large(40, 40); assert.deepEqual([w, h], [46, 45]);
  assert.deepEqual([large(46, 46), large(45, 48), large(48, 47)], [[48, 48], [47, 48], [48, 48]]);
});

test('a hop from the front becomes a dance, a walk from the front, a nap, and a hop again, just as it was', () => {
  const one = open('bit'), { work } = one;
  work.begin('hop'); work.often(7); work.show(2); work.choose(RED); one.press(one.find('.'));
  const hop = copy(one.out());
  for (const as of ['dance', 'walk', 'sleep', 'attack', 'idle']) {
    work.moment(as);
    assert.deepEqual([work.now().as, work.now().view, work.state().open, one.sound()], [as, 'front', 2, null]);
    assert.deepEqual(one.arts(), hop.play.pictures.map(({ art }) => art));
  }
  assert.deepEqual(one.out(), hop);
  assert.equal(one.kept.length, 8);
  work.undo(); assert.equal(one.out().play.as, 'attack');
});

test('a dance that is opened stays one, whatever is changed, and has no number of times', () => {
  const first = open('bit', { as: 'dance', name: 'Twirl' }); first.work.begin('hop');
  const was = copy(first.out()), one = open('bit', { play: was.play, colors: was.colors, follows: was.follows }), { work } = one;
  assert.deepEqual([was.play.as, Object.hasOwn(was.play, 'times'), one.out(), work.state().as], ['dance', false, was, 'dance']);
  work.choose(RED); one.press(one.find('.')); work.often(5);
  const { play } = one.out();
  assert.deepEqual([play.as, Object.hasOwn(play, 'times'), work.clock().times, work.clock().most, one.sound()], ['dance', false, null, null, null]);
  assert.equal(one.kept.length, 1, 'there is nothing to choose of how often');
  // Begun again it is a dance, too. And no longer than one can be.
  work.anew(); assert.equal(work.state().as, 'dance'); work.begin('still'); for (let i = 0; i < 3; i++) work.add(); work.time(5000);
  assert.deepEqual([one.out().play.as, work.result().less, one.sound()], ['dance', ['ms'], null]); assert.ok(work.clock().round <= 8000);
});

test('one picture is there twice for a walk, and once again after it, unless somebody changed one', () => {
  const one = open('bit'), { work } = one;
  work.begin('still'); const alone = copy(one.out());
  work.moment('walk'); assert.equal(one.arts().length, 2); assert.equal(one.sound(), null);
  work.moment('idle'); assert.deepEqual(one.out(), alone);
  work.moment('walk'); work.show(1); work.choose(RED); one.press(one.find('.'));
  assert.notDeepEqual(...one.arts()); work.moment('idle'); assert.equal(one.arts().length, 2);
  // A copy that somebody made themselves stays.
  const other = open('bit'); other.work.begin('still'); other.work.add(); other.work.moment('walk'); other.work.moment('sleep'); assert.equal(other.arts().length, 2);
  other.work.undo(); other.work.undo(); other.work.undo(); other.work.moment('walk'); other.work.add(); other.work.remove(0); other.work.moment('sleep'); assert.equal(other.arts().length, 2);
});

test('times that are too long for a moment are shorter there, and as they were after it', () => {
  const one = open('bit'), { work } = one;
  work.moment('sleep'); work.begin('breathe'); for (let i = 0; i < 4; i++) work.add(); work.time(5000);
  assert.deepEqual([work.result().seconds, one.sound()], [50, null]);
  work.moment('attack'); assert.deepEqual([work.result().less, work.result().seconds], [['ms'], null]); assert.ok(work.clock().round <= 10000); assert.equal(one.sound(), null);
  work.moment('sleep'); assert.deepEqual([work.result().less, work.row().pictures.map(({ ms }) => ms)], [[], Array(6).fill(5000)]);
  work.moment('idle'); assert.ok(work.clock().round <= 20000); assert.equal(work.result().seconds, null); assert.equal(one.sound(), null);
});

test('one that can’t play as the companion is now waits: what is colored is kept, with the times that are shown, and an empty picture isn’t', () => {
  const walk = open('made', { as: 'walk' }), attack = open('made', { as: 'attack' });
  walk.work.begin('still'); walk.work.add();
  attack.work.begin('still'); for (let i = 0; i < 17; i++) attack.work.add(); attack.work.thereAndBack(true);
  const floats = { ...build({ ...source, kind: 'floats', height: 3 }).design, id: made.design.id }, odd = { ...made.design, body: { ...made.design.body, art: made.design.body.art.map(row => row + '.') } };
  for (const [why, had, more] of [['kind', walk.out(), { design: floats, floats: true }], ['size', attack.out(), { design: odd }]]) {
    const one = open('made', { ...more, play: had.play, colors: { ...source.colors, ...had.colors }, follows: had.follows, as: had.play.as }), { work } = one, now = () => { const { out, design, problem, at } = work.result(); return { out, design, problem, at }; };
    assert.deepEqual([now().problem, now().design, now().out.play], [why, null, had.play], 'opened and not changed it’s what it was');
    const place = one.find('.', 0); work.mirror(); work.choose(RED); one.press(place);
    const { out } = now(), letter = out.play.pictures[0].art[place[1]][place[0]];
    assert.deepEqual([now().problem, out.colors[letter], work.picture().colors[letter]], [why, RED, RED]);
    assert.deepEqual(cleanPlay(copy(out.play), out.colors), { play: out.play, left: false });
    // The slow pace is as slow as this moment lets it be, and that is what the row shows.
    if (why === 'size') { work.time(400); for (let i = 1; i < had.play.pictures.length; i++) { work.show(i); work.time(400); } }
    const { play } = now().out;
    assert.deepEqual(work.row().pictures.map(({ ms }) => ms), play.pictures.map(({ ms }) => ms));
    assert.ok(why !== 'size' || play.pictures.every(({ ms }) => ms < 400));
    work.show(1); work.tool('eraser'); one.press(...work.picture().art.flatMap((row, r) => [...row].map((_, c) => [c, r])));
    assert.ok(work.picture().art.every(row => /^\.+$/.test(row)));
    assert.deepEqual(now(), { out: null, design: null, problem: 'empty', at: [1] });
    work.undo(); assert.deepEqual([now().problem, now().out.play], [why, play]);
    // Another picture goes in for as long as one could be kept, with nothing said about room.
    const there = play.pictures.length; assert.equal(work.pictureRoom(), LIMITS.pictures - there);
    work.add(); assert.deepEqual([now().problem, now().out.play.pictures.length, work.state().message ?? null], [why, there + 1, null]);
    while (work.pictureRoom()) work.add();
    assert.deepEqual([now().problem, now().out.play.pictures.length], [why, LIMITS.pictures]);
    work.add(); assert.equal(work.state().message.key, 'play.most');
  }
});

test('flying it’s as large as its drawing: what is empty around it goes and comes back, and a hop stays on the ground', () => {
  for (const [name, view = 'front'] of [['jellyfish'], ['bee', 'side'], ['spark'], ['docker']]) {
    const one = open({ design: load(name) }), { work } = one; work.look(view);
    work.begin('hop'); assert.deepEqual(work.moments().find(({ as }) => as === 'fly'), { as: 'fly', why: 'size' });
    const steps = one.kept.length; work.moment('fly'); assert.deepEqual([one.kept.length, work.state().message], [steps, { at: 'row', key: 'play.not.size', vars: undefined }]);
    work.anew(); work.begin('still'); work.more('top'); work.more('sides');
    const wide = copy(one.out()), main = mainOf(one.given.design, view);
    work.moment('fly'); assert.deepEqual([work.size(), one.sound()], [[main[0].length, main.length], null], name);
    work.choose(RED); work.mirror(); work.show(1); one.press(one.find('.', 0)); assert.equal(one.sound(), null);
    assert.deepEqual([work.fits('top'), work.fits('sides')], ['fly', 'fly']); work.more('top'); assert.equal(work.state().message.key, 'play.flyRoom');
    work.undo(); work.moment('idle'); assert.deepEqual(one.out(), wide, name);
  }
  // One that was kept flying, on the ground: every square is where it was.
  const one = open('jellyfish', { as: 'fly' }); one.work.begin('breathe'); const kept = copy(one.out()), again = open('jellyfish', kept);
  again.work.moment('sleep'); assert.equal(again.sound(), null); again.work.moment('fly'); assert.deepEqual([again.work.now().as, again.arts()], ['fly', one.arts()]);
  // One whose drawing ends in an empty row flies with something in that row, and stands on it.
  const jelly = load('jellyfish'), { art } = jelly.body, low = open({ design: { ...jelly, body: { ...jelly.body, art: [...art, '.'.repeat(art[0].length)] } } }, { as: 'fly' }), { work } = low;
  work.begin('still'); work.mirror(); work.choose(RED); const [, h] = work.size(); assert.equal(h, art.length + 1); low.press([6, h - 1]); const flown = low.arts();
  assert.equal(low.sound(), null); work.moment('sleep'); assert.equal(low.sound(), null); assert.equal(work.picture().colors[low.rows().at(-1)[6]], RED);
  work.moment('fly'); assert.deepEqual([work.now().as, low.arts(), low.sound()], ['fly', flown, null]);
});

test('a hat for which there is no room in the air is where it was afterwards, unless somebody put it somewhere else', () => {
  for (const id of ['jellyfish', 'spark', 'bee']) {
    const one = open({ design: load(id) }), { work } = one, head = () => one.out().play.pictures[0].head; if (id === 'bee') work.look('side');
    work.begin('still'); work.more('top'); work.more('top'); work.hat(true); work.hold('head'); work.nudge([0, -work.marks()[0].box[1]]); work.end();
    const put = copy(one.out()); assert.equal(head().top, 0); work.moment('fly'); assert.equal(work.now().as, 'fly'); assert.equal(one.sound(), null);
    work.moment('sleep'); assert.deepEqual(head(), put.play.pictures[0].head, id); work.moment('fly'); work.moment('idle'); assert.deepEqual(one.out(), put, id);
    work.moment('fly'); const flown = head(); work.nudge([1, 0]); work.end(); assert.deepEqual(head(), { cols: flown.cols.map(c => c + 1), top: flown.top }); work.moment('idle'); assert.ok(head().top > 0, id);
  }
});

test('a hop can’t fly where it never flies seen from there: a whale from the side, a bee from the front', () => {
  for (const [name, view] of [['docker', 'side'], ['bee', 'front']]) {
    const one = open({ design: load(name) }), { work } = one;
    work.look(view); work.begin('still');
    assert.equal(work.moments().find(({ as }) => as === 'fly').why, 'view');
    work.moment('fly'); assert.equal(work.state().message.key, 'play.not.view');
  }
});

test('begin again from the side: the pictures go when a beginning is clicked, and Undo brings them back', () => {
  const one = open({ design: load('cat') }), { work } = one;
  work.begin('hop'); const hop = copy(one.out());
  work.anew('side'); assert.deepEqual([work.state().begins, work.state().view, work.picture(), one.kept.length], [true, 'side', null, 1]);
  one.press([3, 3]); assert.equal(work.state().message.at, 'locked');
  work.stay(); assert.deepEqual(one.out(), hop);
  work.anew('side'); work.undo(); assert.deepEqual([work.state().begins, one.out()], [false, hop]);
  work.anew('side'); work.moment('walk'); work.begin('step');
  assert.deepEqual([work.now().as, work.now().view, one.out().on.view, one.sound()], ['walk', 'side', 'side', null]);
  work.undo(); assert.deepEqual(one.out(), hop);
});

test('a name typed before it begins, and taken back: the moment and the view that were chosen stay', () => {
  const { work } = open('bit', { as: 'walk' });
  work.look('front'); work.typing('Dance'); work.end(); assert.equal(work.now().name, 'Dance');
  work.undo(); assert.deepEqual([work.now().name, work.state().as, work.state().view], ['', 'walk', 'front']);
  work.redo(); assert.deepEqual([work.now().name, work.state().as, work.state().view], ['Dance', 'walk', 'front']);
  // Begun, and that taken back: what it was begun for.
  work.moment('sleep'); work.begin('still'); work.undo(); assert.deepEqual([work.state().begins, work.state().as], [true, 'sleep']);
});

// ---------- the row ----------
test('after deleting the open picture the one before it is open, and another one leaves the open one open', () => {
  const { work } = open('bit'), at = () => work.row().pictures[work.state().open].key;
  work.begin('hop'); const [a, b, c, d, e, f] = work.row().pictures.map(({ key }) => key);
  work.show(3); work.remove(); assert.equal(at(), c, 'the one before');
  work.show(4); work.remove(4); assert.equal(at(), e, 'the last one');
  work.show(2); work.remove(0); assert.equal(at(), c, 'one before the open one goes');
  work.remove(2); assert.equal(at(), c, 'one after it goes');
  work.show(0); work.remove(0); assert.equal(at(), c, 'the first one: the new first');
  for (const open of [b, c, c, f, d]) { work.undo(); assert.equal(at(), open, 'Undo shows it again'); }
  assert.deepEqual(work.row().pictures.map(({ key }) => key), [a, b, c, d, e, f]);
});
test('pictures: a copy after it, moved, taken away, and Undo shows where it was', () => {
  const one = open('bit'), { work } = one, keys = () => work.row().pictures.map(({ key }) => key).join();
  work.begin('hop'); const [a, b, c, d, e, f] = work.row().pictures.map(({ key }) => key);
  work.shift(0, 2); assert.deepEqual([keys(), work.state().open], [[b, c, a, d, e, f].join(), 2]);
  work.show(5); work.add(1); assert.equal(work.state().open, 2); assert.equal(one.arts()[1], one.arts()[2]);
  work.remove(0); assert.deepEqual([one.arts().length, work.state().open], [6, 1]);
  work.show(4); work.undo(); assert.deepEqual([one.arts().length, work.state().open], [7, 2]);
  work.undo(); assert.deepEqual([keys(), work.state().open], [[b, c, a, d, e, f].join(), 5]);
  work.undo(); assert.deepEqual([keys(), work.state().open], [[a, b, c, d, e, f].join(), 0]);
  for (let i = 0; i < 5; i++) work.remove(0);
  const steps = one.kept.length; work.remove(0); assert.deepEqual([one.kept.length, work.state().message.key, work.state().message.vars], [steps, 'play.least', { n: 1 }]);
  work.moment('walk'); work.remove(); assert.deepEqual([one.arts().length, work.state().message.vars], [2, { n: 2 }]);
  work.turn(1); work.turn(1); assert.equal(work.state().open, 0); work.turn(-1); assert.equal(work.state().open, 1);
  work.shift(1, 1); work.shift(7, 0); work.show(9); work.add(-1); assert.equal(one.arts().length, 2);
});

test('the picture before shows through, and the last one before the first only on a walk, flying, asleep and dancing', () => {
  const one = open('bit'), { work } = one, before = () => one.arts().indexOf(work.picture().before);
  work.begin('hop'); assert.equal(work.clock().times, 3); assert.equal(work.picture().before, null, 'now and then it begins with that one');
  work.show(3); assert.equal(before(), 2);
  work.show(0); for (const as of ['dance', 'walk', 'sleep']) { work.moment(as); assert.equal(work.picture().before, one.arts().at(-1), as); }
  work.thereAndBack(true); assert.equal(before(), 1);
  work.moment('attack'); assert.equal(work.picture().before, null, 'a bug');
  const fly = open('jellyfish', { as: 'fly' }); fly.work.begin('breathe'); assert.equal(fly.work.picture().before, fly.arts()[1]);
  work.before(false); assert.deepEqual([work.picture().before, work.state().before], [null, false]);
});

test('24 pictures at most, and Medusa has room for ten', () => {
  const bit = open('bit'); bit.work.begin('still'); assert.equal(bit.work.pictureRoom(), 23);
  for (let i = 0; i < 23; i++) bit.work.add();
  assert.deepEqual([bit.arts().length, bit.work.pictureRoom()], [24, 0]); bit.work.add(); assert.deepEqual([bit.arts().length, bit.work.state().message.key], [24, 'play.most']);
  const one = open('medusa'), { work } = one, differ = () => new Set(one.arts().map(String)).size;
  work.begin('still'); work.mirror(); work.choose(RED); assert.equal(work.pictureRoom(), 9);
  for (let i = 1; i < 10; i++) { work.add(); one.press(one.find('.', i)); assert.equal(work.pictureRoom(), 9 - i); }
  // One that is there twice takes no room, and one that is changed when there is none left is said.
  for (let i = 10; i < 24; i++) work.add();
  assert.deepEqual([one.arts().length, differ(), one.sound()], [24, 10, null]);
  work.add(); assert.equal(work.state().message.key, 'play.most');
  work.show(22); one.press(one.find('.', 20)); assert.equal(one.sound(), 'room');
  const again = open('medusa', work.result().draft);
  assert.deepEqual(again.work.result().draft, work.result().draft);
  work.undo(); assert.equal(one.sound(), null);
});

test('the others count: they’re laid in too, but for one of the same moment, and their letters are theirs', () => {
  const walk = open('bit', { as: 'walk', id: OTHER }); walk.work.begin('still'); walk.recolor(walk.work.colors().own[0][0], LIME);
  const { play, colors, follows } = walk.out(), others = { plays: [play], colors, follows }, one = open('bit', { others });
  one.work.begin('hop'); one.recolor(one.work.colors().own[0][0], RED);
  const { design: laid, out } = one.work.result();
  assert.deepEqual(laid.plays.map(({ id }) => id), [OTHER, ID]); assert.equal(one.sound(), null);
  assert.ok(Object.keys(out.colors).some(ch => colors[ch] && colors[ch] !== out.colors[ch]), 'they have one letter for two colors');
  assert.deepEqual(drawn(laid, play)[0], shownAs(play.pictures[0].art, colors)); assert.ok(drawn(laid, play)[0].join().includes(LIME), 'the other one is as it was');
  one.work.moment('walk'); assert.deepEqual(one.work.result().design.plays.map(({ id }) => id), [ID]);
  // Of dances there can be several, like those for now and then.
  for (const [as, now, all] of [['dance', 'dance', [OTHER, ID]], ['idle', 'idle', [OTHER, ID]], ['dance', 'idle', [OTHER, ID]], ['walk', 'walk', [ID]]]) {
    const first = open('bit', { as, id: OTHER }); first.work.begin('still'); const its = first.out(), next = open('bit', { as: now, others: { plays: [its.play], colors: its.colors, follows: its.follows } });
    next.work.begin('still'); assert.deepEqual(next.work.result().design.plays.map(({ id }) => id), all, `${as} beside ${now}`);
  }
  // Medusa's others take up her room.
  const hop = open('medusa', { id: OTHER }); hop.work.begin('hop'); const its = hop.out(), full = open('medusa', { others: { plays: [its.play], colors: its.colors, follows: its.follows } });
  const theirs = new Set(its.play.pictures.map(({ art }) => art.join())).size, { work: more } = full;
  more.begin('still'); assert.equal(more.pictureRoom(), 10 - theirs - 1);
});

test('one that doesn’t fit beside the others is there all the same, by itself: only one that is too much alone can’t be kept', () => {
  const hop = open('medusa', { id: OTHER }); hop.work.begin('hop'); const its = hop.out(), theirs = new Set(its.play.pictures.map(({ art }) => art.join())).size;
  const one = open('medusa', { others: { plays: [its.play], colors: its.colors, follows: its.follows } }), { work } = one, ids = () => work.result().design?.plays.map(({ id }) => id) ?? work.result().problem;
  // Eleven pictures, and all of them the same one: that counts once.
  work.begin('still'); work.choose(RED); for (let i = 1; i < 11; i++) work.add();
  const change = i => { work.show(i); one.press(one.find('.', i)); };
  for (let n = 2; n <= 10 - theirs; n++) change(n);
  assert.deepEqual([ids(), work.pictureRoom()], [[OTHER, ID], 0], 'as many as there are places beside the other one');
  for (let n = 11 - theirs; n <= 10; n++) { change(n); assert.deepEqual([ids(), work.pictureRoom(), one.out().play.pictures.length], [[ID], 10 - n, 11], `${n} that differ`); }
  // The preview shows it, and each letter of it is still its own.
  assert.deepEqual(drawn(work.result().design, one.out().play), work.row().pictures.map(({ art }, i) => shownAs(inFrame(art, one.out().play.pictures[i].art), work.row().colors)));
  change(0); assert.deepEqual([ids(), work.result().out], ['room', null]);
  work.undo(); assert.deepEqual(ids(), [ID]);
});

// ---------- more room, and the hat ----------
test('more room: a row on top or a column on both sides of all pictures, with their hats, 48 at most', () => {
  const one = open('bit'), { work } = one;
  work.begin('hop'); const [w, h] = work.size(), { play } = copy(one.out());
  work.more('top'); work.more('sides');
  assert.deepEqual([work.size(), one.kept.length, one.sound()], [[w + 2, h + 1], 3, null]);
  assert.deepEqual(one.out().play, play);
  for (let i = 0; i < 50; i++) { work.more('top'); work.more('sides'); }
  assert.deepEqual(work.size(), [48 - w % 2, 48]); assert.deepEqual([work.fits('top'), work.fits('sides')], ['most', 'most']); assert.deepEqual(work.state().message, { at: 'top', key: 'most', vars: { n: 48 } });
  assert.equal(one.sound(), null);
});

test('the hat goes along with a picture that is changed, and stays where somebody put it', () => {
  const one = open('bit'), { work } = one, heads = () => one.out().play.pictures.map(({ art, head }) => headOnPaper(head, offset(one.rows(), art)));
  work.begin('still'); const [at] = heads(), figure = standingFigure(CAST.bit.design, 'front'), on = headOn(figure, CAST.bit.design, 'front'); assert.deepEqual(at, { cols: on.cols.map(c => c + 3), top: on.top + 5 });
  assert.deepEqual(work.marks(), []); work.more('top'); work.more('top'); work.hat(true);
  // All of it two rows up, as a piece: the hat goes up with it.
  work.tool('select'); const [w, h] = work.size(); work.down([0.5, 0.5]); work.move([[w - 0.5, h - 0.5]]); work.up(); work.nudge([0, -1]); work.nudge([0, -1]); work.confirm(null);
  assert.deepEqual(heads(), [at]);
  assert.deepEqual([work.marks()[0].box, work.marks()[0].goes], [[at.cols[0], at.top, at.cols[1], at.top], false]);
  // Dragged one down and one to the right.
  work.down([at.cols[0] + 2, at.top], { id: 'head', way: null }); work.move([[at.cols[0] + 3, at.top + 1]]);
  const put = { cols: at.cols.map(c => c + 1), top: at.top + 1 };
  const tried = work.result(work.trial()).out.play.pictures[0];
  assert.deepEqual([heads(), headOnPaper(tried.head, offset(one.rows(), tried.art))], [[at], put]); work.up();
  assert.deepEqual([heads(), work.marks()[0].goes, work.state().mark], [[put], true, 'head']);
  // It stays through a stroke, more room, Undo and Redo, and a copy has it as well.
  work.tool('pencil'); work.choose(RED); one.press([0, h - 1]); work.more('sides'); const moved = { cols: put.cols.map(c => c + 1), top: put.top };
  assert.deepEqual(heads(), [moved]); work.undo(); work.undo(); work.redo(); work.redo(); work.add(); one.press([1, 0]); assert.deepEqual(heads(), [moved, moved]);
  work.away('head'); assert.deepEqual(heads()[1], { cols: at.cols.map(c => c + 1), top: at.top });
  // With the keys: wider, and taken back.
  work.hold('head'); work.nudge([1, 0], true); assert.equal(work.trial().pictures[1].head.cols[1], at.cols[1] + 2); work.takeBack(); assert.deepEqual(work.marks()[0].goes, false);
  assert.equal(one.sound(), null);
});

test('in other colors, kept and opened again: a hat goes along with a head that is moved, and one that was set by hand stays', () => {
  for (const id of ['bit', 'slime', 'snail', 'jellyfish']) for (const by of [0, 1]) {
    const one = open({ design: load(id) }), { work } = one, count = {}; work.begin('hop'); for (const ch of one.arts().join('').replace(/[.,]/g, '')) { const color = work.row().colors[ch]; count[color] = (count[color] ?? 0) + 1; }
    const [most, second] = Object.keys(count).sort((a, b) => count[b] - count[a]); work.show(1); work.hat(true); work.hold('head'); work.nudge([0, 2]); work.end();
    one.recolor(most, by ? second : RED); const again = open({ design: load(id) }, copy(one.out())), { work: next } = again; next.hat(true);
    assert.deepEqual(again.arts().map((_, i) => { next.show(i); return next.marks()[0].goes; }), again.arts().map((_, i) => i === 1), id);
    // All of the first picture a row up, as a piece.
    const heads = () => again.out().play.pictures.map(({ head }) => head), was = heads(); if (again.arts()[0][0].replaceAll('.', '')) next.more('top');
    const up = heads()[0]; next.show(0); next.tool('select'); const [w, h] = next.size(); again.press([0, 0], [w - 1, h - 1]); next.nudge([0, -1]); next.end();
    assert.deepEqual(heads()[0], { ...up, top: up.top - 1 }, id); assert.equal(heads().length, was.length);
  }
});

// ---------- the selection ----------
test('a piece that is moved or copied keeps its letters, also into another picture', () => {
  const one = open('medusa'), { work } = one;
  work.begin('hop'); const { art, w } = work.picture();
  const all = () => { work.tool('select'); work.down([0.5, 0.5]); work.move([[w - 0.5, art.length - 0.5]]); work.up(); };
  all(); assert.deepEqual(work.selected(), [0, 0, w - 1, art.length - 1]);
  work.nudge([0, -1]); assert.equal(one.kept.length, 1, 'it floats'); work.confirm(null);
  assert.deepEqual([one.rows().slice(0, -1), one.kept.length], [art.slice(1), 2]);
  work.copy(); work.show(1); const under = one.rows(); work.paste(); assert.ok(work.isOpen()); work.end();
  assert.ok([...new Set(art.join(''))].every(ch => one.rows().join('').includes(ch)), 'with all of its letters');
  work.undo(); assert.deepEqual(one.rows(), under); assert.equal(work.state().open, 1);
  // Taken back while it floats: nothing was there.
  work.paste(); work.takeBack(); assert.deepEqual([one.rows(), one.kept.length, work.selected()], [under, 4, null]);
  // Turned over, emptied.
  work.show(3); all(); const it = one.rows(); work.flip('across'); assert.deepEqual(one.rows(), it.map(row => [...row].reverse().join(''))); work.empty(); assert.match(one.rows().join(''), /^[.]+$/);
  assert.equal(one.sound(), 'empty'); assert.deepEqual(work.result().at, [3]);
});

for (const copy of [false, true]) test(`Undo after ${copy ? 'copying onto identical squares' : 'moving an empty selection'} leaves the last stroke alone`, () => {
  const one = open('bit'), { work } = one;
  work.begin('still');
  if (work.state().mirror) work.mirror();
  work.choose(RED);
  if (copy) one.press([0, 0]);
  one.press(copy ? [1, 0] : [3, 0]);
  const rows = one.rows(), steps = one.kept.length;
  work.tool('select'); one.press([0, 0]);
  if (copy) { work.down([0.5, 0.5], null, true); work.move([[1.5, 0.5]]); work.up(); }
  else work.nudge([1, 0]);
  assert.deepEqual(work.selected(), [1, 0, 1, 0]);
  work.undo();
  assert.deepEqual([one.rows(), work.selected(), one.kept.length], [rows, [0, 0, 0, 0], steps]);
  work.undo();
  assert.notDeepEqual(one.rows(), rows);
});

test('Redo restores the stroke on the first press after moving an empty selection', () => {
  const one = open('bit'), { work } = one;
  work.begin('still'); work.choose(RED); one.press([3, 0]);
  const rows = one.rows();
  work.undo();
  work.tool('select'); one.press([0, 0]); work.nudge([1, 0]);
  assert.deepEqual(work.selected(), [1, 0, 1, 0]);
  assert.ok(work.can().redo);
  work.redo();
  assert.deepEqual([one.rows(), work.selected()], [rows, null]);
});

test('with the keys, with Alt held, and cut while it floats: what was under it is there again', () => {
  const one = open('bit'), { work } = one, over = (row, under) => [...row].map((ch, c) => (ch === '.' ? under[c] : ch)).join('');
  work.begin('still'); const { art, w } = work.picture();
  work.tool('select'); assert.equal(work.nudge([1, 0]), false, 'nothing is selected yet');
  assert.ok(work.confirm([w - 1, 4])); work.reach([0, 5]); assert.ok(work.confirm([0, 5])); assert.deepEqual(work.selected(), [0, 4, w - 1, 5]);
  // A copy of its two top rows, four rows further down, and taken hold of again to go one more.
  const down = [...art]; down[9] = over(art[4], art[9]); down[10] = over(art[5], art[10]);
  work.down([5.5, 4.5], null, true); work.move([[5.5, 8.5]]); work.up(); work.down([5.5, 8.5]); work.move([[5.5, 9.5]]); work.up();
  assert.deepEqual([one.rows(), one.kept.length], [down, 1]); assert.notDeepEqual(down, art);
  // (Put down is one step, cut the next.)
  work.copy(true); assert.deepEqual([one.rows(), one.kept.length, one.sound()], [art, 3, null]);
  work.undo(); assert.deepEqual(one.rows(), down); work.redo();
  work.paste(); work.confirm(null); assert.deepEqual(one.rows(), down);
  work.unselect(); assert.equal(work.selected(), null);
});

test('what was copied has its color, also where its letter has another one by now, and beside no letter left it says so', () => {
  const clipboard = { piece: null }, give = more => createPlayWork({ ...CAST.bit, id: ID, ...more }, { clipboard }), first = give();
  first.begin('still'); first.mirror(); first.tool('select'); const [w, h] = first.size(); first.down([0.5, 0.5]); first.move([[w - 0.5, h - 0.5]]); first.up(); first.copy();
  const colorsOf = work => { const { art, colors } = work.picture(); return art.map(row => [...row].map(ch => colors[ch] ?? '.').join()).join('/'); }, before = colorsOf(first), [[body]] = first.colors().own;
  first.choose(body); first.chooser(body); first.mix(RED); first.end(); first.paste(); assert.equal(colorsOf(first), before, 'seen while it floats'); first.end();
  assert.equal(colorsOf(first), before); assert.ok(!first.result().problem);
  // Into another companion's.
  const other = createPlayWork({ ...CAST.ghost, id: ID }, { clipboard }); other.begin('still'); other.paste(); other.end();
  assert.ok(Object.values(other.result().out.colors).includes(body));
});

// ---------- what there is to say ----------
test('why it doesn’t blink, and in which picture', () => {
  const one = open('bit'), { work } = one;
  work.begin('hop'); assert.equal(work.result().eyes, null);
  // (The first picture of a hop may have it lower: each of its eye's squares wherever it is.)
  const { art, parts: { eyes: [[[c, r]]] } } = standingFigure(CAST.bit.design, 'front'), eye = work.picture().colors[art[r][c]];
  work.choose(RED); work.press(one.find(eye));
  assert.deepEqual([work.result().eyes, one.sound()], [{ all: true, at: [0] }, null]);
  // In another color they're no eyes of its own any more in any picture, and with that taken back they are.
  one.recolor(eye, LIME); assert.deepEqual(work.result().eyes, { all: true, at: [0, 1, 2, 3, 4, 5] });
  work.undo(); assert.deepEqual(work.result().eyes.at, [0]); work.undo(); assert.equal(work.result().eyes, null);
  // One whose eyes are in its drawing shuts them by itself, but for where they were painted over.
  const snail = open('snail'); snail.work.begin('breathe'); assert.equal(snail.work.result().eyes, null);
  snail.work.mirror(); snail.work.choose(RED); const { closed } = CAST.snail.design.body.eyes, { follows } = snail.out(), its = Object.keys(follows).filter(ch => Object.hasOwn(closed, follows[ch]));
  assert.ok(its.length); snail.work.show(1); for (const ch of its) for (let at = snail.find(ch); at; at = snail.find(ch)) snail.press(at);
  assert.deepEqual(snail.work.result().eyes, { all: false, at: [1] }); assert.equal(snail.sound(), null);
});

test('a left side of its own shows them mirrored: that is said from the side', () => {
  const { work } = open('goldfish'); work.begin('hop'); assert.equal(work.result().mirrored, false);
  work.anew('side'); work.begin('hop'); assert.equal(work.result().mirrored, true);
});

test('symmetry starts off for a new or reopened animation and a switch holds for the visit', () => {
  const design = load('robot'), one = open({ design }), { work } = one;
  work.begin('hop'); assert.deepEqual([work.state().mirror, work.state().mirrors], [false, true]);
  const reopened = open({ design }, one.out()).work;
  assert.deepEqual([reopened.state().mirror, reopened.state().mirrors], [false, true]);
  work.mirror(); work.show(2); assert.equal(work.state().mirror, true);
  work.anew(); work.begin('wave'); assert.equal(work.state().mirror, true);
  work.anew('side'); work.begin('hop'); assert.deepEqual([work.state().mirror, work.state().mirrors], [false, false]);
  work.undo(); assert.equal(work.state().mirror, true);
  work.mirror(); work.undo(); assert.equal(work.state().mirror, false);
});

// ---------- anything at all ----------
// A day of somebody who tries everything. After every action what is always so (sound), and Undo and Redo lead back and forth.
// Each is one step at most. (Where what is selected already is taken along by the press, that is one before it.)
for (const name of Object.keys(CAST)) test(`whatever somebody does: it can be kept or it says why, and Undo brings everything back (${name})`, () => {
  const seen = new Set();
  for (let day = 0; day < (Number(process.env.DAYS) || 3); day++) {
    const random = randomFrom(seedOf(`${name} ${day}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), pick = list => list[whole(0, list.length - 1)], one = open(name), { work } = one;
    const square = () => { const [w, h] = work.size(); return [whole(0, w - 1), whole(0, h - 1)]; }, colors = () => [...work.colors().own.map(([, color]) => color), RED, LIME, BLUE, '#123456'], n = () => work.now().pictures.length;
    const beginning = () => { const ways = work.ways(); work.begin(pick(ways).id); };
    work.moment(pick(work.moments()).as); work.look(pick(work.views())); beginning();
    const DO = {
      stroke() { work.tool('pencil'); work.tip(whole(1, 3)); work.choose(pick(colors())); one.press(square(), square()); }, erase() { work.tool('eraser'); one.press(square(), square()); },
      fill() { work.tool('fill'); work.choose(pick(colors())); one.press(square()); }, picked() { work.pick(square()); work.press(square()); }, everywhere() { work.tool('pencil'); work.choose(pick(colors())); one.press(square(), square()); work.repeat(); },
      recolor() { one.recolor(pick(work.colors().own)?.[0] ?? RED, pick(colors())); }, mirror() { work.mirror(); }, add() { work.add(whole(0, n() - 1)); }, shift() { work.shift(whole(0, n() - 1), whole(0, n())); }, remove() { work.remove(whole(0, n() - 1)); }, show() { work.show(whole(0, n() - 1)); },
      time() { work.time(pick([80, 100, 400, 5000]), whole(0, n() - 1)); }, times() { work.time(pick([100, 200, 400, 3000])); }, thereAndBack() { work.thereAndBack(random() < 0.5); }, often() { work.often(whole(1, 20)); },
      moment() { work.moment(pick(work.moments()).as); }, more() { work.more(pick(['top', 'sides'])); }, anew() { work.anew(pick(['front', 'side'])); beginning(); }, name() { work.typing(pick(['Hop', 'Dance', 'Zz'])); work.end(); },
      moved() { work.tool('select'); one.press(square(), square()); work.nudge([whole(-3, 3), whole(-3, 3)]); }, copied() { work.tool('select'); one.press(square(), square()); work.copy(random() < 0.3); work.show(whole(0, n() - 1)); work.paste(); work.nudge([whole(-3, 3), whole(-3, 3)]); },
      flip() { work.tool('select'); one.press(square(), square()); work.flip(pick(['across', 'down'])); }, hat() { work.hat(true); work.hold('head'); work.nudge([whole(-2, 2), whole(-2, 2)], random() < 0.3); }, away() { work.hat(true); work.away('head'); },
      undo() { work.undo(); if (work.state().begins) work.redo(); }, redo() { work.redo(); },
    };
    const all = () => ({ about: work.now(), row: copy(work.row()), out: copy(work.result().out) }), sameAs = (was, words) => { assert.equal(work.now(), was.about, words); const { row, out } = all(); assert.deepEqual([{ ...row, open: 0 }, out], [{ ...was.row, open: 0 }, was.out], words); };
    for (let i = 0; i < 30; i++) {
      const before = all(), steps = one.kept.length, what = pick(Object.keys(DO)), words = `${name} ${day}, ${i}: ${what}`;
      DO[what](); work.end();
      seen.add(one.sound() ?? 'kept');
      if (what === 'undo' || what === 'redo') continue;
      const made = one.kept.length - steps, after = all();
      assert.ok(made <= ({ copied: 3, flip: 2, everywhere: 2 }[what] ?? 1), words);
      for (let k = 0; k < made; k++) work.undo(); sameAs(before, words);
      for (let k = 0; k < made; k++) work.redo(); sameAs(after, words);
    }
  }
  assert.ok(seen.has('kept'));
});

// Colors on any companion there is: whatever is done with them, each square has the color it was given and every other one its own, a
// file has room for all of it, and what is opened again is the same to the letter. (Every fourth day one of those with the most letters.)
test('a day with colors on any companion', () => {
  const ids = JSON.parse(text('companions/index.json')).filter(id => load(id).body.kind === 'art');
  for (let day = 0; day < (Number(process.env.DAYS) || 8); day++) {
    const random = randomFrom(seedOf(`colors ${day}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), pick = list => list[whole(0, list.length - 1)], id = pick(day % 4 ? ids : ['slime', 'unread', 'almost', 'goldfish', 'mantis-shrimp']), one = open({ design: load(id) }), { work } = one;
    work.moment(pick(work.moments().filter(({ why }) => !why)).as); work.look(pick(work.views())); work.begin(pick(work.ways()).id); if (work.state().mirror) work.mirror(); if (!work.fits('top')) work.more('top');
    const anyColor = () => (random() < 0.7 ? `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}` : pick(work.colors().own)[0]), square = () => { const [w, h] = work.size(); return [whole(0, w - 1), whole(0, h - 1)]; };
    for (let i = 0; i < 12; i++) {
      work.show(whole(0, work.now().pictures.length - 1)); const words = `${id} ${day}, ${i}`, was = allColors(one), { open: at } = work.state(), out = work.result().out && copy(work.result().out), [c, r] = square(), color = anyColor(), what = pick(['square', 'square', 'picked', 'recolor', 'fill']);
      if (what === 'recolor') {
        const from = pick(work.colors().own)[0]; one.recolor(from, color);
        if (!work.state().message) assert.deepEqual(allColors(one), was.map(rows => rows.map(row => row.replaceAll(from, color))), words);
      } else if (what === 'fill') { work.tool('fill'); work.choose(color); const { message } = work.state(); one.press([c, r]); work.tool('pencil'); if (!message) assert.equal(work.colorAt([c, r]), color, words); }
      else if (what === 'picked') {
        const [x, y] = square(), { art, colors } = work.picture(), ch = art[y][x], from = colors[ch];
        if (from) { const kept = work.colorAt([c, r]) === from ? one.rows()[r][c] : ch; work.pick([x, y]); one.press([c, r]); assert.equal(one.rows()[r][c], kept, words); }
      } else {
        const empty = one.find('.'); work.choose(color);
        if (empty && out && !work.state().message) { try { oneSquare(one, empty, color, false); } catch (e) { e.message = `${words}: ${e.message}`; throw e; } }
      }
      assert.ok(lettersOf({ pictures: work.now().pictures }).size <= 32, words); assert.ok([null, 'room'].includes(one.sound()), words);
      if (out && work.can().undo) { const after = work.now(), made = work.result().out; work.undo(); work.redo(); assert.equal(work.now(), after); assert.equal(work.result().out, made); }
    }
    if (work.result().out) { const file = JSON.stringify(one.out()); assert.equal(JSON.stringify(open({ design: load(id) }, JSON.parse(file)).out()), file, id); }
  }
});

// ---------- the same in all pictures ----------
// How many squares of a color there are in each picture.
const howMany = (one, color) => allColors(one).map(rows => rows.join(' ').split(color).length - 1);

test('an eye that is red in one picture of a hop is red in all of them with one click, and one Undo takes that back', () => {
  const one = open('bit'), { work } = one;
  work.begin('hop'); if (work.state().mirror) work.mirror();
  assert.deepEqual([work.elsewhere(), work.state().run], [null, null], 'nothing is colored yet');
  const first = one.find('#1b2a40'), second = [first[0], first[1] + 1], DARK = work.colorAt(second);
  work.choose(RED); one.press(first);
  const { run } = work.state(), before = allColors(one);
  assert.ok(run); assert.equal(DARK, '#1b2a40'); assert.deepEqual(work.elsewhere(), { n: 5, all: true });
  one.press(second);
  assert.equal(work.state().run, run, 'one stroke after the other is still the same thing'); assert.deepEqual(work.elsewhere(), { n: 5, all: true });
  const steps = one.kept.length, both = allColors(one);
  work.repeat();
  assert.deepEqual([one.kept.length, work.state().open, work.state().message, work.state().run], [steps + 1, 0, { at: 'row', key: 'play.done', vars: { n: 5 } }, null]);
  assert.deepEqual(howMany(one, RED), [2, 2, 2, 2, 2, 2]); assert.equal(sound(one), null);
  // (Each of them where that eye is there: the whole picture is one row higher, and two.)
  const reds = allColors(one).map(rows => rows.findIndex(row => row.includes(RED)));
  assert.deepEqual([reds[2], reds[3], reds[4], reds[5]].map(row => row - first[1]), [-1, -2, -1, reds[1] - first[1]]);
  work.undo(); assert.deepEqual([allColors(one), work.elsewhere()], [both, { n: 5, all: true }]);
  work.undo(); assert.deepEqual([allColors(one), work.elsewhere()], [before, { n: 5, all: true }]);
});

test('it’s offered only for what was colored last, in the picture it was colored in', () => {
  const one = open('bit'), { work } = one;
  work.begin('hop'); work.choose(RED); const square = one.find(work.colors().own[0][0], 5); one.press(square);
  assert.ok(work.elsewhere());
  work.show(2); assert.deepEqual([work.elsewhere(), work.state().run], [null, null]); work.repeat(); assert.equal(one.kept.length, 2, 'and nothing happens there');
  work.show(0); assert.ok(work.elsewhere(), 'back there it is again');
  work.time(PACES.slow); assert.equal(work.elsewhere(), null, 'something else was done');
  work.tool('eraser'); one.press(square); assert.equal(work.elsewhere(), null, 'the others never had that color there');
  const other = one.find(work.colors().own[0][0], 5); one.press(other); work.undo(); work.undo(); one.press(other); assert.deepEqual(work.elsewhere(), { n: 5, all: true }, 'emptying is something, too');
  work.repeat(); assert.equal(sound(one), null); assert.equal(work.elsewhere(), null);
});

test('where it has no place nothing is done, and it says in how many more it is', () => {
  const one = open('bit'), { work } = one;
  work.begin('hop'); if (work.state().mirror) work.mirror();
  // The fourth picture is empty but for one square: nothing there is like the first.
  work.show(3); work.tool('select'); one.press([0, 0], [work.size()[0] - 1, work.size()[1] - 1]); work.empty(); work.choose(LIME); one.press([0, work.size()[1] - 1]);
  work.show(0); const square = one.find(work.colors().own[0][0], 5); work.choose(RED); one.press(square);
  assert.deepEqual(work.elsewhere(), { n: 4, all: false });
  work.repeat(); assert.deepEqual(howMany(one, RED), [1, 1, 1, 0, 1, 1]);
  const alone = open('bit'); alone.work.begin('still'); alone.work.choose(RED); alone.press(alone.find(alone.work.colors().own[0][0], 5)); assert.equal(alone.work.elsewhere(), null, 'there is no other picture');
});

test('looking through the other pictures can be done a little at a time', () => {
  const one = open('bit'), { work } = one;
  work.begin('hop'); work.choose(RED); one.press(one.find(work.colors().own[0][0], 5));
  let asked = 0, got;
  while ((got = work.elsewhere(-1)) === undefined) assert.ok(++asked < 10);
  assert.ok(asked > 0); assert.deepEqual([got, work.elsewhere(-1)], [{ n: 5, all: true }, { n: 5, all: true }]);
});

test('closed in the middle of a stroke the stroke is the last step', () => {
  const one = open('bit'), { work } = one; work.begin('hop'); work.choose(RED); work.down(spot(one.find('.'))); work.close();
  assert.equal(one.kept.length, 2); work.add(); assert.equal(one.kept.length, 2);
  assert.equal(roundMs({ steps: work.row().pictures.map(({ ms }) => [null, ms]) }), work.clock().round);
});

test('a stroke in one picture leaves the rows of all the others the same ones, so none of those is worked out again', () => {
  const { work } = open('medusa');
  work.begin('hop');
  while (work.pictureRoom()) work.add();
  work.tool('pencil'); if (work.state().mirror) work.mirror();
  const rows = () => work.result().out.play.pictures.map(({ art }) => art), before = rows();
  work.show(3); work.choose('#12f3a7'); work.press(work.size().map(n => Math.floor(n / 2)));
  assert.deepEqual(rows().map((art, i) => art === before[i]), before.map((_, i) => i !== 3));
});
