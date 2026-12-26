// What openCarry says is so: how many squares, in which pictures, what doesn't go in and why, and "nothing" exactly when nothing would be different.
// What goes in is never changed, and what comes out can be kept, opened, built and saved, at the limits too.
//   node --test tools/carry-plays-outside-answers.test.mjs
import { ask, begun, changesOf, faults, frozen, grown, make, PEOPLE, person, picturesOf, playIn, rest, restShift, said } from './lib/carry-outside.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bytesIn, isTooLong, MAX_FILE, writeDraft, writeMade } from '../engine/made-file.js';
import { PAINT_LETTERS, same } from '../engine/made-source.js';
import { openCarry } from '../maker/carry-plays.js';
import { build } from '../maker/plans/free.js';
import { hasRoom } from '../maker/room.js';
import { changeColor, cleanSource, paint, playToOpen, removePlay, setKind, viewOf } from '../maker/source.js';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { everyMoment, flat, heaviest, playId } from './lib/made-plays.mjs';
import { crowded } from './lib/made-skins.mjs';
import { everybody, strokesOn } from './lib/strokes.mjs';

const RED = '#e6305a', NOSE = [[6, 5], [7, 5]];
const answers = (before, after) => { const answer = ask(openCarry(before, { build }), after); assert.deepEqual(faults(answer, before, after), []); return answer; };
const nose = source => frozen(paint(source, 'front', NOSE, RED));

// ---------- nothing ----------
test('"same": without any animation, with the same drawing, and when nothing is colored.', () => {
  const none = person('a painted one'), { source } = begun(none, { way: 'hop' }), before = frozen(source);
  assert.deepEqual(answers(none, nose(none)), { none: 'same' });
  assert.deepEqual(answers(before, before), { none: 'same' });
  assert.deepEqual(answers(before, frozen(structuredClone(before))), { none: 'same' });
  assert.deepEqual(answers(before, frozen(changeColor(before, 'B', '#7a3fd0'))), { none: 'same' });
  assert.deepEqual(answers(before, frozen(removePlay(nose(before), playId(1)))), { none: 'same' }, 'the last animation is gone');
});
test('"different": it floats now, or its legs, arms or eyes are other ones.', () => {
  const { source } = begun(person('a painted one'), { way: 'hop' }), before = frozen(source), ready = frozen(begun(person('one with ready parts'), { way: 'hop' }).source);
  const other = (was, view, more) => frozen(cleanSource({ ...was, [view]: { ...was[view], ...more } }));
  for (const [words, was, now] of [
    ['it floats', before, frozen(setKind(nose(before), 'floats'))],
    ['other squares are its legs', before, other(nose(before), 'front', { legs: marked([3, 9, 4, 11], [9, 9, 10, 11]) })],
    ['its ready eyes are further down', ready, other(nose(ready), 'front', { eyes: { ...ready.front.eyes, at: [[4, 4], [8, 4]] } })],
    ['its ready legs are longer', ready, other(nose(ready), 'front', { legs: { ...ready.front.legs, length: 3 } })],
  ]) assert.deepEqual(answers(was, now), { none: 'different' }, words);
});
test('"nowhere": what is new has no place in any picture, as all of them are something else.', () => {
  const before = frozen(begun(person('a painted one'), { way: 'hop', does: hand => { for (let i = 0; i < hand.count(); i++) hand.anew(i, new Map(Array.from({ length: 30 }, (_, k) => [`${k % 6 - 3},${-Math.floor(k / 6)}`, k % 4 ? '#4caf50' : '#efbe51']))); } }).source);
  assert.deepEqual(answers(before, nose(before)), { none: 'nowhere' });
});
test('Nothing to put in is said exactly when the pictures would stay as they are.', () => {
  const wrong = [], count = {};
  for (const [name, get] of [...PEOPLE.map(who => [who, () => person(who)]), ...everybody().filter((_, i) => i % 9 === 0)]) for (const [way, as, view] of [['hop', 'idle', 'front'], ['step', 'walk', 'side']]) {
    const start = get(), got = start && begun(start, { way, as, view });
    if (!got) continue;
    const before = frozen(got.source), carry = openCarry(before, { build });
    for (const [word, next] of Object.entries(strokesOn(before, 'front'))) {
      const after = frozen(next), answer = ask(carry, after), drawn = view === 'front' || viewOf(before, 'side'), stood = [before, after].map(source => rest(make(source), view)), by = restShift(before, after, view), about = `${name}, ${way}, ${word}`;
      count[answer.none ?? 'something'] = (count[answer.none ?? 'something'] ?? 0) + 1;
      // (On a side made from the front only the colors of the stroke are asked about.)
      const isSame = !drawn ? ![...stood[1].values()].some(color => ['#fe0102', '#fe01c2'].includes(color)) && stood[0].size === stood[1].size : stood[0].size === stood[1].size && [...stood[0]].every(([at, color]) => { const [c, r] = at.split(',').map(Number); return stood[1].get(`${c + by[0]},${r + by[1]}`) === color; });
      if (answer.none === 'same' && !isSame) wrong.push(`${about}: "same", and it looks different from there`);
      if (!answer.none && isSame) wrong.push(`${about}: nothing is different, and ${answer.squares} squares go in`);
      if (answer.none === 'nowhere' || answer.none === 'different') wrong.push(`${about}: ${answer.none}, in pictures nobody has touched`);
      if (answer.source && same(playIn(answer.source, playId(1)).pictures.map(({ art }) => art), playIn(after, playId(1)).pictures.map(({ art }) => art))) wrong.push(`${about}: something goes in, and the pictures are as before`);
    }
  }
  assert.ok(count.something > 100, JSON.stringify(count));
  assert.equal(wrong.length, 0, `${wrong.length} (${JSON.stringify(count)}):\n${wrong.slice(0, 20).join('\n')}`);
});

// ---------- how many, and why not ----------
test('The number of squares is what is new in the pictures, counted by hand on companions of each kind.', () => {
  const wrong = [];
  for (const who of PEOPLE) for (const way of ['hop', 'still']) {
    const { source, book } = begun(person(who), { way }), before = frozen(source), carry = openCarry(before, { build });
    for (const [word, next] of Object.entries(strokesOn(before, 'front'))) {
      const after = frozen(next), answer = ask(carry, after);
      if (answer.none) continue;
      const by = restShift(before, after, 'front'), its = changesOf(book, before, after, answer.source, by), strokes = its.changed.filter(({ i, spot }) => { const now = picturesOf(answer.source, book.id)[i]; const [c, r] = spot.split(',').map(Number); return ['#fe0102', '#fe01c2', undefined].includes(now.get(`${c + its.to[0]},${r + its.to[1]}`)); });
      // (Ready arms that go further out aren't counted: with those there can be more that is different.)
      const isReady = who === 'one with ready parts', [least, most] = [strokes.filter(({ i, spot }) => picturesOf(after, book.id)[i].get(spot) !== '#8b5a2b').length, its.changed.length];
      if (isReady ? answer.squares > most || answer.squares < least - 4 : answer.squares !== most) wrong.push(`${who}, ${way}, ${word}: it says ${answer.squares}, and there are ${isReady ? `${least} to ` : ''}${most}`);
      for (const { i, squares } of answer.plays[0].pictures) { const n = its.changed.filter(one => one.i === i).length; if (!isReady && squares !== n) wrong.push(`${who}, ${way}, ${word}, picture ${i}: it says ${squares}, and there are ${n}`); }
    }
  }
  assert.equal(wrong.length, 0, wrong.join('\n'));
});
test('What is missing in a picture and can be seen there is said, with a reason.', () => {
  const wrong = [], count = { said: 0, silent: 0 };
  for (const who of PEOPLE) for (const [way, as, view] of [['hop', 'idle', 'front'], ['wave', 'idle', 'front'], ['step', 'walk', 'side']]) for (const does of [undefined, hand => { const i = Math.min(1, hand.count() - 1), all = [...hand.squares(i).keys()]; hand.erase(i, all.filter((_, n) => n % 5 === 0)); }]) {
    if (!viewOf(person(who), view)) continue;
    const got = begun(person(who), { way, as, view, does });
    if (!got) continue;                                          // (no arm to wave with)
    const { source, book } = got, before = frozen(source), carry = openCarry(before, { build });
    for (const [word, next] of Object.entries(strokesOn(before, view))) {
      const after = frozen(next), answer = ask(carry, after);
      if (answer.none) continue;
      const its = changesOf(book, before, after, answer.source, restShift(before, after, view)), left = answer.plays[0]?.left ?? [], silent = its.missing.filter(({ i }) => !left.some(one => one.i === i));
      count.said += its.missing.length - silent.length; count.silent += silent.length;
      if (silent.length) wrong.push(`${who}, ${way}${does ? ', with squares erased' : ''}, ${word}: ${said(silent)}`);
    }
  }
  assert.equal(wrong.length, 0, `${wrong.length} (${JSON.stringify(count)}):\n${wrong.slice(0, 20).join('\n')}`);
});
test('A square colored otherwise there is "theirs", one by one.', () => {
  for (const n of [1, 2]) {
    const { source } = begun(person('a painted one'), { way: 'still', does: hand => hand.color(0, [[-1, -7], [0, -7]].slice(0, n).map(([c, r]) => `${c},${r + 1}`), '#4caf50') }), before = frozen(source), answer = answers(before, nose(before));
    if (n === 2) assert.deepEqual(answer, { none: 'nowhere' });
    else assert.deepEqual([answer.squares, answer.plays[0].left], [1, [{ i: 0, why: 'theirs', squares: 1 }]]);
  }
});

// ---------- the limits ----------
const BLOCK = ['..BBBB..', '.BBBBBB.', 'BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB', '.BBBBBB.'];
// The small one with as many letters as somebody says, most of them only in a picture of its own.
function lettered(n, arts = [BLOCK]) {
  const start = drawing(BLOCK, { colors: { B: '#3db4f5' } }), more = [...PAINT_LETTERS].filter(ch => ch !== 'B').slice(0, n - 1), rows = Array.from({ length: Math.ceil(more.length / 8) }, (_, i) => more.slice(8 * i, 8 * i + 8).join('').padEnd(8, 'B'));
  const source = cleanSource({ ...start, colors: { ...start.colors, ...Object.fromEntries(more.map((ch, i) => [ch, `#${(0x101010 + i * 0x030507).toString(16)}`])) }, plays: [flat('idle', arts), flat('idle', [rows], { n: 2 })], picks: { idle: [playId(1), playId(2)] } });
  assert.equal(Object.keys(source.colors).length, n);
  return frozen(source);
}
test('Colors: with 62 of the 64 used both new ones go in, with 63 what there is room for, and never more than 64.', () => {
  for (const [n, whys] of [[62, []], [63, []], [64, null]]) {
    const before = lettered(n), after = frozen(paint(before, 'front', [[3, 2], [4, 2]], RED));
    if (Object.keys(after.colors).length > 64 || !after.front.art[2].includes(Object.keys(after.colors).find(ch => after.colors[ch] === RED) ?? '?')) { assert.equal(n, 64); continue; }
    const answer = answers(before, after);
    assert.ok(Object.keys((answer.source ?? after).colors).length <= 64);
    if (whys) assert.deepEqual([answer.squares, answer.plays[0].left], [2, whys]);
  }
});
test('Colors: when a letter of the companion can\'t be used in the pictures and none is left, "colors" is the reason, and what can go in does.', () => {
  // Its red nose follows its arms: in the pictures a color that means something else needs a letter of its own.
  const { source } = begun(person('one with ready parts'), { way: 'hop' }), used = Object.keys(source.colors), letters = [...PAINT_LETTERS].filter(ch => !used.includes(ch));
  for (const n of [61, 62, 63, 64]) {
    const more = letters.slice(0, n - used.length), rows = Array.from({ length: Math.ceil(more.length / 8) }, (_, i) => more.slice(8 * i, 8 * i + 8).join('').padEnd(8, 'B'));
    const before = frozen(cleanSource({ ...source, colors: { ...source.colors, ...Object.fromEntries(more.map((ch, i) => [ch, `#${(0x101010 + i * 0x030507).toString(16)}`])) }, plays: [...source.plays, flat('idle', [rows], { n: 2 })], picks: { idle: [playId(1), playId(2)] } }));
    assert.equal(Object.keys(before.colors).length, n);
    for (const [word, next] of Object.entries(strokesOn(before, 'front'))) {
      const after = frozen(next), answer = answers(before, after);
      if (Object.keys(after.colors).length > 64) assert.fail(`${word}: that is no companion`);
      if (answer.source) assert.ok(Object.keys(answer.source.colors).length <= 64, word);
    }
  }
});
test('Size: a companion as large as one can be stays in its pictures as it was where these would be larger than 48, and "size" is said.', () => {
  const start = frozen(crowded(48, 48)), low = begun(crowded(44, 44), { way: 'hop' });
  for (const [source, book] of [[begun(start, { way: 'still' })], [low.source, low.book], [begun(crowded(48, 40), { way: 'hop' })]].map(([one, its]) => (its ? [one, its] : [one?.source, one?.book]))) {
    if (!source) continue;
    const before = frozen(source), carry = openCarry(before, { build });
    for (const [word, next] of Object.entries({ ...strokesOn(before, 'front'), ...grown(before, 'front') }).filter(([word]) => /^nose|^stripe|horn|tail|both sides/.test(word))) {
      if (!build(next, { name: 'Pebble' }).design) continue;
      const after = frozen(next), answer = ask(carry, after), wrong = faults(answer, before, after);
      assert.deepEqual(wrong, [], word);
      if (!answer.source) { assert.ok(['same', 'nowhere', 'different'].includes(answer.none)); continue; }
      const [play] = answer.source.plays;
      assert.ok(play.pictures.every(({ art }) => art.length <= 48 && art[0].length <= 48), word);
      if (answer.plays.some(({ left }) => left.some(({ why }) => why === 'size'))) { assert.equal(play, after.plays[0], `${word}: too large, so all of it stays`); }
      const its = changesOf(book, before, after, answer.source, restShift(before, after, 'front'));
      assert.equal(its.wrong.length, 0, `${word}: ${said(its.wrong)}`);
    }
  }
});
test('Size: with a horn that has room in one animation and not in another, it goes into the one, and the other says "size".', () => {
  let { source } = begun(crowded(40, 44), { way: 'hop' });
  ({ source } = begun(source, { way: 'still', n: 2 }));
  const before = frozen(source), after = frozen(grown(before, 'front')['a horn']), answer = answers(before, after), [high, stands] = answer.plays;
  assert.equal(after.front.art.length, 47);
  assert.ok(Math.max(...before.plays[0].pictures.map(({ art }) => art.length)) > 45, 'it hops high enough');
  assert.deepEqual([high.pictures, [...new Set(high.left.map(({ why }) => why))], stands.pictures.map(({ squares }) => squares), stands.left], [[], ['size'], [3], []]);
  assert.equal(answer.squares, 3);
});
test('16 animations: each of them is asked about, and all have the nose in.', () => {
  let source = person('a painted one');
  const ways = [['hop', 'idle', 'front'], ['still', 'walk', 'front'], ['breathe', 'sleep', 'front'], ['breathe', 'idle', 'front'], ['still', 'attack', 'front']];
  for (let n = 1; n <= 16; n++) { const [way, as, view] = ways[n % 5]; ({ source } = begun(source, { way, as, view, n })); }
  const before = frozen(source), answer = answers(before, nose(before));
  assert.equal(before.plays.length, 16);
  assert.deepEqual(answer.plays.map(({ id, left }) => [id, left]), before.plays.map(({ id }) => [id, []]));
  for (const { id, pictures } of answer.plays) assert.deepEqual(pictures.map(({ i, squares }) => [i, squares]), playIn(before, id).pictures.map((_, i) => [i, 2]), id);
});
test('Its files: with a full one what comes out is still a companion, and room.js says when it can\'t be kept.', t => {
  const { source, bytes } = heaviest(), before = frozen(source), carry = openCarry(before, { build });
  const sizes = Object.entries(strokesOn(before, 'front')).slice(0, 4).map(([word, next]) => {
    const after = frozen(next), answer = ask(carry, after);
    assert.deepEqual(faults(answer, before, after), [], word);
    if (!answer.source) return `${word}: ${answer.none}`;
    const texts = [writeDraft({ name: 'Pebble', was: null, source: answer.source }), writeMade({ source: answer.source, design: { ...make(answer.source), id: 'my-000000000001' } })];
    assert.equal(hasRoom(answer.source, 'Pebble'), !texts.some(isTooLong), word);
    return `${word}: ${bytesIn(texts[1])}`;
  });
  t.diagnostic(`${bytes} of ${MAX_FILE} bytes before; ${sizes.join(', ')}`);
});
test('What comes out can be opened in the editor of animations again, every picture of it.', () => {
  for (const who of PEOPLE) {
    const before = frozen(everyMoment(person(who))), after = nose(before), answer = answers(before, after);
    if (!answer.source) continue;
    for (const { id } of answer.source.plays) { const opened = playToOpen(answer.source, make(answer.source), id); assert.ok(opened, `${who}, ${id}`); }
  }
});
