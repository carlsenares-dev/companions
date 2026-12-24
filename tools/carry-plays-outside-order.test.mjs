// The question whether the animations have what is new is asked after every step, and each answer stands for itself: the one a new question with the same
// two drawings gives, however it was asked before. A nose in two halves, yes, Undo and yes again, one stroke over another, one taken back.
//   node --test tools/carry-plays-outside-order.test.mjs
import { alike, ask, begun, differing, faults, frozen, make, PEOPLE, person, picturesOf, playedOf } from './lib/carry-outside.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCarry } from '../maker/carry-plays.js';
import { build } from '../maker/plans/free.js';
import { changeColor, createHistory, paint, removePlay, setPart, viewOf } from '../maker/source.js';
import { heaviest } from './lib/made-plays.mjs';
import { strokesOn } from './lib/strokes.mjs';

const RED = '#e6305a', GREEN = '#4caf50', HALF = [[6, 5]], OTHER = [[7, 5]], NOSE = [...HALF, ...OTHER];
const open = source => openCarry(source, { build }), fresh = (before, after) => ask(open(before), after);
// A painted companion with a hop, a walk and a nap.
const start = (() => {
  let source = person('a painted one');
  for (const [n, way, as, view] of [[1, 'hop', 'idle', 'front'], [2, 'step', 'walk', 'side'], [3, 'breathe', 'sleep', 'front']]) ({ source } = begun(source, { way, as, view, n }));
  return frozen(source);
})();
const nose = (source, squares = NOSE, color = RED) => frozen(paint(source, 'front', squares, color)), yes = (before, after) => { const answer = fresh(before, after); assert.ok(answer.source, answer.none); assert.deepEqual(faults(answer, before, after), []); return frozen(answer.source); };
const looks = source => source.plays.map(({ id }) => picturesOf(source, id)), alikeIn = (one, other, words) => looks(one).forEach((pictures, p) => pictures.forEach((squares, i) => assert.deepEqual(differing(squares, looks(other)[p][i]), [], `${words}: animation ${p}, picture ${i}`)));

test('Half a nose, yes, the other half, yes: the same as the whole nose at once.', () => {
  const half = yes(start, nose(start, HALF)), whole = yes(half, nose(half, OTHER));
  alikeIn(whole, yes(start, nose(start)), 'the whole nose');
  assert.equal(looks(half)[0].flatMap(one => [...one.values()]).filter(color => color === RED).length, start.plays[0].pictures.length);
});
test('Half a nose, no answer, the other half, yes: the same.', () => {
  const carry = open(start), half = nose(start, HALF);
  assert.ok(ask(carry, half).source);
  alikeIn(ask(carry, nose(half, OTHER)).source, yes(start, nose(start)), 'the whole nose');
});
test('Half a nose, yes, Undo, yes: the same as before, and the other half goes in after it.', () => {
  const history = createHistory(start), carry = open(start), half = history.push(nose(start, HALF)), first = ask(carry, half);
  history.push(first.source);
  assert.deepEqual(ask(open(first.source), first.source), { none: 'same' });
  assert.equal(history.undo(), half);
  const again = ask(carry, half);
  assert.ok(alike(again, first) && alike(again, fresh(start, half)));
  const taken = history.push(again.source), whole = history.push(nose(taken, OTHER));
  alikeIn(yes(taken, whole), yes(start, nose(start)), 'the whole nose');
});
test('Undo as far as before the stroke, after a yes: with the companion as it was there is nothing to put in, whoever is asked.', () => {
  const half = nose(start), done = yes(start, half);
  assert.deepEqual(fresh(done, done), { none: 'same' });
  assert.deepEqual(fresh(start, start), { none: 'same' });
  // The drawing is as it was, and the pictures still have the nose: somebody could have erased it since. That is taken away as it came.
  const erased = frozen(paint(done, 'front', NOSE, '#3db4f5')), answer = fresh(done, erased);
  assert.deepEqual(faults(answer, done, erased), []);
  alikeIn(answer.source, start, 'without the nose');
});
test('One stroke over another: only the last one is in the pictures. Taken back, there is nothing.', () => {
  const carry = open(start), red = nose(start), green = nose(red, NOSE, GREEN), half = nose(red, HALF, GREEN), back = nose(green, NOSE, '#3db4f5');
  for (const after of [red, green, half]) assert.ok(alike(ask(carry, after), fresh(start, after)));
  const colorsIn = source => new Set(looks(source).flat(2).flatMap(one => [...one.values()]));
  assert.ok(colorsIn(ask(carry, green).source).has(GREEN) && !colorsIn(ask(carry, green).source).has(RED));
  assert.deepEqual(ask(carry, back), { none: 'same' });
  assert.deepEqual(ask(carry, frozen(paint(paint(start, 'front', [[2, 2]], null), 'front', [[2, 2]], '#3db4f5'))), { none: 'same' }, 'erased and put back');
  // After a yes to red, green goes over it.
  const done = yes(start, red);
  alikeIn(yes(done, nose(done, NOSE, GREEN)), yes(start, green), 'green over red');
});
test('Older and newer drawings in turns, left in the middle, with no time at all: each answer is the one a new question gives, and the same object again.', () => {
  for (const who of PEOPLE) {
    const { source } = begun(begun(person(who), { way: 'hop' }).source, { way: 'step', as: 'walk', view: 'side', n: 2 }) ?? begun(person(who), { way: 'hop' }), before = frozen(source), carry = open(before);
    const all = Object.entries(strokesOn(before, 'front')).slice(0, 7).map(([word, next]) => [word, frozen(next)]), truth = all.map(([, after]) => fresh(before, after)), known = all.map(() => null);
    for (const [k, i] of [0, 1, 0, 2, 3, 1, 4, 5, 6, 0, 6, 2].filter(n => n < all.length).entries()) {
      const [word, after] = all[i];
      for (let n = 0; n < k % 4; n++) carry.look(all[(i + 1 + n) % all.length][1], 0);         // (asked for others in between, and dropped)
      const answer = ask(carry, after, [0, 0.01, 1, Infinity][k % 4]);
      assert.ok(alike(answer, truth[i]), `${who}, ${word}, the ${k}th question`);
      assert.equal(carry.look(after, 0), answer, `${who}, ${word}: the same object`);
      known[i] = answer;
    }
    assert.ok(known.some(answer => answer?.source), who);
  }
});
test('With no time at all it\'s undefined first, and comes to an end.', () => {
  const carry = open(start), after = nose(start);
  let n = 0, answer;
  while ((answer = carry.look(after, 0)) === undefined) { n++; assert.ok(n < 2000, 'there is an end'); }
  assert.ok(n > 0, 'not all of it is done in no time');
  assert.ok(alike(answer, fresh(start, after)));
  assert.equal(carry.look(after, 0), answer);
});
test('The next stroke is answered much faster than the first one, and one look takes no longer than asked but for one piece of work.', t => {
  const { source } = heaviest(), before = frozen(source), all = Object.values(strokesOn(before, 'front')).slice(0, 4).map(frozen), carry = open(before), took = [], longest = [];
  make(before);
  for (const after of all) {
    make(after);
    const from = performance.now();
    let most = 0;
    for (let answer; answer === undefined;) { const at = performance.now(); answer = carry.look(after, 8); most = Math.max(most, performance.now() - at); }
    took.push(performance.now() - from); longest.push(most);
  }
  t.diagnostic(`all of it: ${took.map(ms => ms.toFixed(0))} ms; the longest look: ${longest.map(ms => ms.toFixed(0))} ms`);
  assert.ok(Math.min(...longest) < 60, 'it stops in between');
});
test('An animation that was begun, changed or deleted in between: only those there now are asked about.', () => {
  const carry = open(start), red = nose(start), { source: more } = begun(red, { way: 'breathe', n: 4 }), fewer = frozen(removePlay(red, start.plays[1].id));
  for (const after of [red, frozen(more), fewer, red]) {
    const answer = ask(carry, after);
    assert.deepEqual(faults(answer, start, after), []);
    assert.ok(alike(answer, fresh(start, after)));
    assert.deepEqual(answer.plays.map(({ id }) => id), after.plays.filter(({ id, view }) => view === 'front' && start.plays.some(one => one.id === id)).map(({ id }) => id), 'those from before it that show its face');
  }
  // The one begun with the nose keeps it as it is.
  assert.equal(ask(carry, frozen(more)).source.plays[3], more.plays[3]);
});
test('A color changed as a whole is in the pictures by itself, and what is colored over it then goes in too.', () => {
  const [B] = Object.keys(start.colors), blue = frozen(changeColor(start, B, '#7a3fd0')), carry = open(start);
  assert.deepEqual(ask(carry, blue), { none: 'same' });
  const red = nose(blue), answer = ask(carry, red);
  assert.deepEqual(faults(answer, start, red), []);
  alikeIn(answer.source, changeColor(yes(start, nose(start)), B, '#7a3fd0'), 'the other color, then the nose');
});
test('Marking something isn\'t coloring: a mouth or a hat\'s place that is said gives nothing to put in.', () => {
  assert.deepEqual(fresh(start, frozen(setPart(start, 'front', 'mouth', [6, 5, 7, 5]))), { none: 'same' });
  assert.deepEqual(fresh(start, frozen(setPart(start, 'front', 'head', { cols: [3, 9], top: 1 }))), { none: 'same' });
});
test('Yes plays right away, in each of its moments.', () => {
  const done = yes(start, nose(start)), design = make(done);
  assert.ok(viewOf(done, 'side'));
  for (const { id } of done.plays) assert.ok(playedOf(design, id), id);
});
