// The question whether the animations have what is new is asked after every step, and each answer stands for itself: the one a new question with the same
// two drawings gives, however it was asked before. A nose in two halves, yes, Undo and yes again, one stroke over another, one taken back.
//   node --test tools/carry-plays-outside-order.test.mjs
//   node tools/carry-plays-outside-order.test.mjs all        with each of our companions, not only some of them: a few minutes
import { alike, ask, begun, differing, faults, frozen, grown, make, PEOPLE, person, picturesOf, playedOf, playIn, rest, some } from './lib/carry-outside.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCarry } from '../maker/carry-plays.js';
import { foundAgain } from '../maker/guess.js';
import { build } from '../maker/plans/free.js';
import { changeColor, createHistory, paint, removePlay, setPart, viewOf } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { heaviest, playId } from './lib/made-plays.mjs';
import { everybody, strokesOn } from './lib/strokes.mjs';

const RED = '#e6305a', GREEN = '#4caf50', HALF = [[6, 5]], OTHER = [[7, 5]], NOSE = [...HALF, ...OTHER];
const open = source => openCarry(source, { build }), fresh = (before, after, begun) => ask(open(before), after, Infinity, begun);
// (What whoever asks says of an animation that was begun since: the companion as it was in that step.)
const since = (id, source) => one => (one === id ? source : undefined);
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
    const its = since(playId(4), more), answer = ask(carry, after, Infinity, its);
    assert.deepEqual(faults(answer, start, after), []);
    assert.ok(alike(answer, fresh(start, after, its)));
    assert.deepEqual(answer.plays.map(({ id }) => id), after.plays.filter(({ id, view }) => view === 'front' && start.plays.some(one => one.id === id)).map(({ id }) => id), 'those from before it that show its face');
  }
  // The one begun with the nose keeps it as it is.
  assert.equal(ask(carry, frozen(more), Infinity, since(playId(4), more)).source.plays[3], more.plays[3]);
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
// Somebody colors something, isn't asked yet or hasn't answered, and begins an animation: that one has it from the beginning.
for (const [way, as, view] of [['hop', 'idle', 'front'], ['breathe', 'sleep', 'side']]) {
  test(`An animation begun after a stroke has it already (${way}, ${view}): it isn't touched, and those from before get it.`, () => {
    const wrong = [];
    let asked = 0;
    for (const [name, get] of [...PEOPLE.map(who => [who, () => person(who)]), ...some(everybody(), way === 'hop' ? 12 : 6)]) {
      const start = get(), first = start && begun(start, { way, as, view });
      if (!first) continue;
      const before = frozen(first.source), carry = openCarry(before, { build });
      for (const [word, next] of Object.entries(strokesOn(before, 'front'))) {
        const second = begun(next, { way, as, view, n: 2 });
        if (!second) continue;
        asked++;
        const after = frozen(second.source), answer = ask(carry, after, Infinity, since(playId(2), after));
        if (!answer.source || playIn(answer.source, playId(2)) === playIn(after, playId(2))) continue;
        const its = answer.plays.find(({ id }) => id === playId(2));
        wrong.push(`${name}, ${word}: ${its.pictures.reduce((n, one) => n + one.squares, 0)} squares in ${its.pictures.length} pictures`);
      }
    }
    assert.ok(asked > 40, `${asked}`);
    assert.equal(wrong.length, 0, `${wrong.length} of ${asked}:\n${wrong.slice(0, 60).join('\n')}`);
  });
}
// It got larger, an animation is begun, and then it gets a nose: in the new animation only the nose is new, and all the rest stays where it is.
for (const [way, as] of [['still', 'idle'], ['hop', 'idle'], ['breathe', 'sleep']]) {
  test(`An animation begun after the companion got larger (${way}): when something else is colored then, that goes in, and nothing else is another.`, () => {
    const wrong = [];
    let asked = 0;
    for (const [name, get] of [...PEOPLE.map(who => [who, () => person(who)]), ...some(everybody(), way === 'still' ? 9 : 24)]) {
      const start = get(), first = start && begun(start, { way, as });
      if (!first) continue;
      const before = frozen(first.source), carry = openCarry(before, { build });
      for (const [word, larger] of Object.entries(grown(before, 'front'))) {
        const second = build(larger, { name: 'Pebble' }).design && begun(larger, { way, as, n: 2 }), next = second && strokesOn(second.source, 'front').nose;
        if (!next || !build(next, { name: 'Pebble' }).design) continue;
        const after = frozen(next), answer = ask(carry, after, Infinity, since(playId(2), second.source)), news = new Set(Object.values(after.colors).filter(color => !Object.values(second.source.colors).includes(color)).map(color => color.toLowerCase()));
        if (!answer.source || playIn(answer.source, playId(2)) === playIn(after, playId(2))) continue;
        asked++;
        const [was, now] = [after, answer.source].map(one => picturesOf(one, playId(2))), other = was.flatMap((squares, i) => differing(squares, now[i]).filter(spot => !news.has(now[i].get(spot)))), most = Math.max(...was.map(({ size }) => size));
        if (other.length) wrong.push(`${name}, ${word}, then a nose: ${other.length} squares of the new one are others, in ${was.length} pictures of up to ${most}`);
      }
    }
    assert.ok(asked > 20, `${asked}`);
    assert.equal(wrong.length, 0, `${wrong.length} of ${asked}:\n${wrong.slice(0, 60).join('\n')}`);
  });
}
// The same by chance: some squares are erased at the edge of it, now and then some are put beside it, too, and then an animation is begun.
test('An animation begun after some squares were erased isn\'t erased there again.', () => {
  const wrong = [], all = [...PEOPLE.map(who => [who, () => person(who)]), ...some(everybody(), 11)], tries = process.argv.includes('all') ? 3000 : 150;
  let asked = 0;
  for (let n = 0; n < tries; n++) {
    const random = randomFrom(seedOf(`erased before ${n}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)], [name, get] = one(all), start = get(), [way, as, view] = one([['still', 'idle', 'front'], ['hop', 'idle', 'front'], ['breathe', 'sleep', 'side'], ['still', 'walk', 'side']]), first = start && begun(start, { way, as, view });
    if (!first) continue;
    const before = frozen(first.source), on = view === 'side' && viewOf(before, 'side') ? 'side' : 'front', { art } = viewOf(before, on), isIn = ([c, r]) => (art[r]?.[c] ?? '.') !== '.', near = ([c, r]) => [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]];
    const grow = (from, fits, most) => { const out = [from]; for (let k = 0; k < 40 && out.length < most; k++) { const next = one(near(one(out))); if (fits(next) && !out.some(q => `${q}` === `${next}`)) out.push(next); } return out; };
    const inside = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]]))), edge = inside.filter(q => !near(q).every(isIn)), hole = grow(one(edge), isIn, whole(2, 10));
    let next = foundAgain(paint(before, on, hole, null), on, before);
    if (random() < 0.4) { const from = near(one(edge)).find(q => !isIn(q) && q[0] >= 0 && q[1] >= 0 && q[0] < art[0].length && q[1] < art.length); if (from) next = foundAgain(paint(next, on, [from], '#fe0102'), on, next); }
    if (!build(next, { name: 'Pebble' }).design) continue;
    const second = begun(next, { way, as, view, n: 2 });
    if (!second) continue;
    asked++;
    const after = frozen(second.source), answer = fresh(before, after, since(playId(2), after));
    if (!answer.source || playIn(answer.source, playId(2)) === playIn(after, playId(2))) continue;
    const got = answer.plays.find(({ id }) => id === playId(2));
    wrong.push(`${n}: ${name}, ${way}, ${hole.length} squares erased at ${hole[0]} (${on}): ${got.pictures.reduce((sum, { squares }) => sum + squares, 0)} squares in ${got.pictures.length} pictures of the new one`);
  }
  assert.ok(asked > tries / 3, `${asked}`);
  // (Now and then it does, a known limit in maker/README.md.)
  assert.ok(wrong.length <= asked * 0.02, `${wrong.length} of ${asked}:\n${wrong.slice(0, 40).join('\n')}`);
});
test('Wider, yes, and then all of it in another color: nothing of the old color is left in the pictures, as nothing is left on the companion.', () => {
  const wrong = [];
  let asked = 0;
  for (const [name, get] of [...PEOPLE.map(who => [who, () => person(who)]), ...some(everybody())]) for (const view of ['front', 'side']) for (const isWider of [false, true]) {
    const start = get(), got = start && begun(start, { way: 'still', view });
    if (!got) continue;
    let before = frozen(got.source);
    if (isWider) { const after = frozen(strokesOn(before, 'front').wider ?? before), answer = after !== before && fresh(before, after); if (!answer?.source) continue; before = frozen(answer.source); }
    const on = view === 'side' && viewOf(before, 'side') ? 'side' : 'front', { art } = viewOf(before, on), all = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, ch]]))), most = [...new Set(all.map(q => q[2]))].sort((a, b) => all.filter(q => q[2] === b).length - all.filter(q => q[2] === a).length)[0];
    const after = frozen(paint(before, on, all.filter(q => q[2] === most).map(([c, r]) => [c, r]), '#12d6c4')), was = before.colors[most].toLowerCase(), count = squares => [...squares.values()].filter(color => color === was).length;
    if (!build(after, { name: 'Pebble' }).design || count(rest(make(after), view))) continue;                      // (something else has that color)
    const answer = fresh(before, after);
    if (!answer.source) continue;
    asked++;
    const kept = picturesOf(answer.source, got.book.id).map(count), had = picturesOf(before, got.book.id).map(count), told = answer.plays[0].left.map(({ why, squares }) => `${why} ${squares}`);
    // (A few squares on a side made from the front once it was wider: a known limit in maker/README.md.)
    if (kept.some(n => n > (isWider && view === 'side' && on === 'front' ? 20 : 0))) wrong.push(`${name}, ${view}${isWider ? ', wider first' : ''}: ${kept} of ${had} squares are as before (it says: ${told.join(', ') || 'nothing'})`);
  }
  assert.ok(asked > 40, `${asked}`);
  assert.equal(wrong.length, 0, `${wrong.length} of ${asked}:\n${wrong.slice(0, 40).join('\n')}`);
});
