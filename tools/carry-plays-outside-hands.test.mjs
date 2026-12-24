// What somebody did in a picture of an animation is never changed when something new on their companion is carried into it: a square colored otherwise,
// moved or erased, a part shifted, a picture drawn anew; in animations begun before the new thing and after it. First on a small companion, written
// out square by square, then all of it together on companions of each kind.
//   node --test tools/carry-plays-outside-hands.test.mjs
//   node tools/carry-plays-outside-hands.test.mjs all        with each of our companions, not only some of them: a few minutes
import { ask, begun, changesOf, DEEDS, differing, faults, frozen, make, PEOPLE, person, playedOf, rest, restShift, said, seen, some } from './lib/carry-outside.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCarry } from '../maker/carry-plays.js';
import { build } from '../maker/plans/free.js';
import { cleanSource, createHistory, paint, resize, viewOf } from '../maker/source.js';
import { drawing } from './lib/drawn-sources.mjs';
import { flat, playId } from './lib/made-plays.mjs';
import { everybody, strokesOn } from './lib/strokes.mjs';

const C = { A: '#3db4f5', E: '#1b2a40', N: '#e6305a', G: '#4caf50', Y: '#efbe51' };
const BODY = ['.AAAA.', 'AEAAEA', 'AAAAAA', 'AAAAAA', '.A..A.'], NONE = '......', LOW = [NONE, NONE, ...BODY], HIGH = [...BODY, NONE, NONE];
const NOSE = [[2, 2], [3, 2]];
// The small companion with one animation for each list of pictures, all of them played now and then.
function small(...plays) {
  const source = drawing(BODY, { colors: { A: C.A, E: C.E } }), used = new Set(plays.flat(2).join('').replaceAll('.', '')), all = plays.map((arts, n) => flat('idle', arts, { n: n + 1 }));
  const next = cleanSource({ ...source, colors: Object.fromEntries(Object.entries(C).filter(([ch]) => ch in source.colors || used.has(ch))), plays: all, picks: { idle: all.map(({ id }) => id) } });
  assert.equal(next.plays.length, plays.length);
  return frozen(next);
}
const signs = Object.fromEntries(Object.entries(C).map(([ch, color]) => [color, ch]));
// What the engine draws of one of them, as rows again: all its pictures in one frame, as small as it can be.
function look(source, n = 1) {
  const pictures = playedOf(make(source), playId(n)), all = pictures.flatMap(one => [...one.keys()].map(at => at.split(',').map(Number))), [cs, rs] = [0, 1].map(i => all.map(q => q[i])), range = list => Array.from({ length: Math.max(...list) - Math.min(...list) + 1 }, (_, i) => Math.min(...list) + i);
  return pictures.map(one => range(rs).map(r => range(cs).map(c => { const color = one.get(`${c},${r}`); return color ? signs[color] ?? '?' : '.'; }).join('')));
}
const carried = (before, after) => { const answer = ask(openCarry(before, { build }), after); assert.deepEqual(faults(answer, before, after), []); return answer; };
const with2 = (rows, row, text) => rows.with(row, text);
const nosed = source => frozen(paint(source, 'front', NOSE, C.N));
const LOWN = with2(LOW, 4, 'AANNAA'), HIGHN = with2(HIGH, 2, 'AANNAA');

// ---------- square by square ----------
test('A nose somebody gives their companion is in each picture, where its face is there, and nothing else is different.', () => {
  const before = small([LOW, HIGH]), answer = carried(before, nosed(before));
  assert.deepEqual(look(answer.source), [LOWN, HIGHN]);
  assert.deepEqual(answer.plays, [{ id: playId(1), pictures: answer.source.plays[0].pictures.map(({ art }, i) => ({ i, art, squares: 2 })), left: [] }]);
  assert.equal(answer.squares, 4);
});
// Each: what somebody did in the second picture, how that looks with the nose in, and what is said of it.
for (const [what, hand, wanted, left] of [
  ['A square colored in green where half of the nose would be stays green, and the other half goes in.', with2(HIGH, 2, 'AAGAAA'), with2(HIGH, 2, 'AAGNAA'), [{ i: 1, why: 'theirs', squares: 1 }]],
  ['With both of them green there is no nose in that picture.', with2(HIGH, 2, 'AAGGAA'), with2(HIGH, 2, 'AAGGAA'), [{ i: 1, why: 'theirs', squares: 2 }]],
  ['A square colored somewhere else stays, and the nose goes in.', with2(HIGH, 3, 'AGAAAA'), with2(with2(HIGH, 3, 'AGAAAA'), 2, 'AANNAA'), []],
  ['A square put beside it stays.', with2(HIGH, 2, 'AAAAAA').with(0, 'GAAAA.'), with2(HIGHN, 0, 'GAAAA.'), []],
  ['An eye in another color stays.', with2(HIGH, 1, 'AEAAGA'), with2(HIGHN, 1, 'AEAAGA'), []],
]) {
  test(what, () => {
    const before = small([LOW, hand]), answer = carried(before, nosed(before));
    assert.deepEqual(look(answer.source), [LOWN, wanted]);
    assert.deepEqual(answer.plays[0].left, left);
  });
}
test('A square that somebody erased where half of the nose would be stays empty, and so do both.', () => {
  for (const row of ['AA.AAA', 'AA..AA']) {
    const before = small([LOW, with2(HIGH, 2, row)]), answer = carried(before, nosed(before)), [low, high] = look(answer.source);
    assert.deepEqual(low, LOWN);
    assert.deepEqual([...high[2]].map(ch => ch === '.'), [...row].map(ch => ch === '.'), high.join('\n'));
    assert.deepEqual(high.toSpliced(2, 1), HIGH.toSpliced(2, 1));
  }
});
const DRAWN = {
  'a heart in another color': ['......', '......', '.G..G.', 'GGGGGG', 'GGGGGG', '.GGGG.', '..GG..'],
  'a heart with two squares of the companion\'s color in the middle': ['......', '......', '.G..G.', 'GGGGGG', 'GGAAGG', '.GGGG.', '..GG..'],
  'it rolled up in its colors': ['......', '......', '......', '..AA..', '.AEEA.', '.AAAA.', '..AA..'],
  'it lying flat in its colors': ['......', '......', '......', '......', '......', 'AAAAAA', 'AEAAEA'],
  'it lying on its side': ['......', '......', '......', '.AAAA.', '.AEAAA', '.AAAA.', '.AEAAA'],
};
for (const [what, anew] of Object.entries(DRAWN)) {
  test(`A picture drawn anew stays as it is: ${what}.`, () => {
    const before = small([LOW, HIGH, anew]), answer = carried(before, nosed(before)), alone = look(small([LOW, HIGH, anew])), got = look(answer.source);
    assert.deepEqual(got[2], alone[2]);
    assert.deepEqual(got.slice(0, 2), [LOWN, HIGHN], 'and the others have the nose');
  });
}
test('Where somebody shifted its upper half, only two squares side by side in that very row are the nose, and the rest is as they left it.', () => {
  // (In a row of one color it can be a pixel further on: known.)
  const shiftedUp = ['..AAAA.', '.AEAAEA', '.AAAAAA', 'AAAAAA.', '.A..A..'], wide = rows => rows.map(row => `.${row}.`), tilted = [...shiftedUp.map(row => `.${row}`), '........', '........'];
  const before = small([wide(LOW), tilted]), answer = carried(before, nosed(before)), [low, high] = look(answer.source);
  assert.deepEqual(low.map(row => row.replaceAll('N', 'A')), wide(LOW).map(row => row.slice(1)));
  const [plain] = look(before).slice(1);
  assert.deepEqual(high.map(row => row.replaceAll('N', 'A')), plain);
  assert.ok(high.every((row, r) => (r === 2 ? /^[^N]*(NN)?[^N]*$/.test(row) : !row.includes('N'))), high.join('\n'));
});
test('An animation begun with the nose is left alone, whole, or with the nose erased, colored over, or moved in one of its pictures.', () => {
  for (const [what, hand] of [['whole', HIGHN], ['erased', with2(HIGH, 2, 'AA..AA')], ['colored over', HIGH], ['in green', with2(HIGH, 2, 'AAGGAA')], ['a row higher', with2(HIGH, 1, 'AENNEA')], ['a column to the side', with2(HIGH, 2, 'ANNAAA')], ['half of it', with2(HIGH, 2, 'AANAAA')]]) {
    const before = small(), was = small([LOWN, hand]), after = frozen(cleanSource({ ...was, front: { ...was.front, art: with2(BODY, 2, 'AANNAA') } }));
    assert.deepEqual(carried(before, after), { none: 'same' }, what);
    // Beside one from before: that one gets it, and this one is the very same.
    const old = small([LOW, HIGH]), both = frozen(cleanSource({ ...after, plays: [...old.plays, { ...after.plays[0], id: playId(2), name: 'Animation 2' }], picks: { idle: [playId(1), playId(2)] } })), answer = carried(old, both);
    assert.deepEqual([look(answer.source, 1), look(answer.source, 2)], [[LOWN, HIGHN], look(both, 2)], what);
    assert.equal(answer.source.plays[1], both.plays[1], what);
  }
});
test('Somebody who has colored the nose into one of the pictures already is not asked for the others.', () => {
  const before = small([LOW, HIGH]), after = nosed(small([LOW, HIGHN]));
  assert.deepEqual(carried(before, after), { none: 'same' });
  assert.deepEqual(carried(before, nosed(small([LOW, with2(HIGH, 3, 'AANNAA')]))), { none: 'same' }, 'also when it\'s a row further down there');
});
test('Something else colored in an animation after the nose doesn\'t keep the nose out of it.', () => {
  const before = small([LOW, HIGH]), hand = with2(HIGH, 3, 'AGAAAA'), after = nosed(small([LOW, hand])), answer = carried(before, after);
  assert.deepEqual(look(answer.source), [LOWN, with2(hand, 2, 'AANNAA')]);
});
test('What was taken away on the companion goes in the pictures, but not a square somebody colored there, nor one they moved away.', () => {
  const before = small([LOW, with2(HIGH, 2, 'AAGAAA')]), after = frozen(paint(before, 'front', NOSE, null)), answer = carried(before, after);
  assert.deepEqual(look(answer.source), [with2(LOW, 4, 'AA..AA'), with2(HIGH, 2, 'AAG.AA')]);
});
test('A horn goes on top of it in each picture, and where somebody has put a hat already, the hat stays.', () => {
  const grown = source => frozen(paint(resize(source, 'front', { top: 2 }), 'front', [[2, 0], [2, 1]], C.N)), hat = ['..GG..', ...BODY, NONE];
  const before = small([LOW, hat]), answer = carried(before, grown(before)), [low, high] = look(answer.source), whole = rows => rows.filter(row => /[^.]/.test(row));
  assert.deepEqual(whole(low), ['..N...', '..N...', ...BODY]);
  assert.ok(whole(high).some(row => row.slice(2, 4) === 'GG'), high.join('\n'));
  assert.deepEqual(whole(high).slice(-5), BODY);
  assert.deepEqual(answer.plays[0].left.map(({ i, why }) => [i, why]), [[1, 'theirs']]);
});
test('A tail goes beside it in each picture, and where somebody has put a ball there, the ball stays.', () => {
  const grown = source => frozen(paint(resize(source, 'front', { right: 2 }), 'front', [[6, 3], [7, 3]], C.N)), wide = rows => rows.map(row => `..${row}..`), ball = wide(HIGH).with(3, '..AAAAAAYY');
  const before = small([wide(LOW), ball]), answer = carried(before, grown(before)), [low, high] = look(answer.source);
  assert.deepEqual(low, [...LOW.slice(0, 5), 'AAAAAANN', '.A..A.'].map(row => row.padEnd(8, '.')));
  assert.deepEqual(high, [...BODY.slice(0, 3), 'AAAAAAYY', '.A..A.', NONE, NONE].map(row => row.padEnd(8, '.')));
  assert.deepEqual(answer.plays[0].left.map(({ i, why }) => [i, why]), [[1, 'theirs']]);
});
test('Yes and then Undo: all pictures are as before, to the square and the letter.', () => {
  const before = small([LOW, with2(HIGH, 2, 'AAGAAA')], [HIGH, LOW]), history = createHistory(before), after = history.push(nosed(before));
  history.push(carried(before, after).source);
  assert.equal(history.undo(), after);
  assert.equal(history.now().plays, before.plays);
});

// ---------- all of it together ----------
for (const who of PEOPLE) {
  test(`${who[0].toUpperCase()}${who.slice(1)}: whatever somebody did in one of its pictures, and whatever they color on it then, only squares of the companion are different.`, () => {
    const start = person(who), wrong = [];
    let asked = 0, gone = 0;
    for (const [way, as, view] of [['hop', 'idle', 'front'], ['wave', 'idle', 'front'], ['step', 'walk', 'side'], ['still', 'attack', 'front'], ['breathe', 'fly', 'front']]) {
      for (const [deed, does] of Object.entries(DEEDS)) {
        if (/^turned/.test(deed) || (who === 'one of a single color' && /anew/.test(deed))) continue;    // (below)
        const got = begun(start, { way, as, view, does: hand => does(hand, Math.min(1, hand.count() - 1), [...hand.squares(Math.min(1, hand.count() - 1)).keys()]) });
        if (!got) continue;
        const before = frozen(got.source), carry = openCarry(before, { build });
        for (const [stroke, next] of Object.entries(strokesOn(before, view === 'side' && start.side?.from === 'drawn' ? 'side' : 'front'))) {
          const after = frozen(next), answer = ask(carry, after), about = `${way}, ${deed}, then ${stroke}`;
          wrong.push(...faults(answer, before, after).map(words => `${about}: ${words}`));
          if (answer.none) { gone++; continue; }
          asked++;
          const by = restShift(before, after, view), its = changesOf(got.book, before, after, answer.source, by);
          if (its.wrong.length) wrong.push(`${about}: ${said(its.wrong)}`);
        }
      }
    }
    assert.ok(asked > 3 * gone, `${asked} answers, and ${gone} times nothing`);
    assert.equal(wrong.length, 0, `${wrong.length} of ${asked}:\n${wrong.slice(0, 12).join('\n')}`);
  });
}
test('One of a single color lying flat, drawn anew: nothing is put on it.', () => {
  const wrong = [];
  for (const way of ['hop', 'still']) {
    const { source, book } = begun(person('one of a single color'), { way, does: hand => DEEDS['drew it anew, lying flat'](hand, Math.min(1, hand.count() - 1)) }), before = frozen(source);
    for (const [stroke, next] of Object.entries(strokesOn(before, 'front'))) {
      const after = frozen(next), answer = ask(openCarry(before, { build }), after);
      if (answer.none) continue;
      const its = changesOf(book, before, after, answer.source);
      if (its.wrong.length) wrong.push(`${way}, then ${stroke}: ${said(its.wrong)}`);
    }
  }
  assert.equal(wrong.length, 0, wrong.join('\n'));
});
// A picture somebody turned over with the button for that: what is new belongs on the square it's on on the companion, wherever that is in it now, or
// nowhere. On another square it's a nose on the back of its head.
for (const [deed, way, as, view] of [['turned it to the other side', 'still', 'idle', 'side'], ['turned it upside down', 'hop', 'idle', 'front']]) {
  test(`A picture somebody ${deed}: nothing new goes on another square of it than on the companion.`, () => {
    const wrong = [];
    for (const who of PEOPLE) {
      const start = person(who), got = viewOf(start, view) && begun(start, { way, as, view, does: hand => DEEDS[deed](hand, Math.min(1, hand.count() - 1)) });
      if (!got) continue;
      const before = frozen(got.source), carry = openCarry(before, { build });
      for (const [stroke, next] of Object.entries(strokesOn(before, view))) {
        const after = frozen(next), answer = ask(carry, after);
        if (answer.none) continue;
        assert.deepEqual(faults(answer, before, after), [], `${who}, ${stroke}`);
        const its = changesOf(got.book, before, after, answer.source, restShift(before, after, view));
        if (its.wrong.length) wrong.push(`${who}, ${stroke}: ${said(its.wrong)}`);
      }
    }
    assert.equal(wrong.length, 0, `${wrong.length}:\n${wrong.slice(0, 12).join('\n')}`);
  });
}
// The first thing many draw in a picture: shut eyes. In one picture all squares of the eyes get the color beside them, and the lowest row of each a line.
for (const [way, as, view] of [['still', 'idle', 'front'], ['hop', 'idle', 'front'], ['breathe', 'sleep', 'side']]) {
  test(`With its eyes shut by hand in one picture (${way}, ${view}), what is new is where it belongs in that one, too.`, () => {
    const wrong = [];
    let asked = 0;
    for (const [name, get] of [...PEOPLE.map(who => [who, () => person(who)]), ...some(everybody())]) {
      const start = get(), open = start && build(start, { name: 'Pebble' }).design && rest(make(start), view), eyes = open ? differing(open, seen(make(start), view, { eyes: 'closed' })) : [];
      if (!eyes.length) continue;
      const got = begun(start, { way, as, view, does: hand => {
        const i = Math.min(1, hand.count() - 1), spots = hand.at(i, eyes), [c, r] = spots[0]?.split(',').map(Number) ?? [], skin = hand.squares(i).get(`${c - 1},${r}`)?.color ?? '#808080', low = spots.filter(at => !spots.includes(at.replace(/-?\d+$/, row => Number(row) + 1)));
        hand.color(i, spots, skin); hand.color(i, low, '#20242c');
      } });
      if (!got) continue;
      const before = frozen(got.source), carry = openCarry(before, { build });
      for (const [stroke, next] of Object.entries(strokesOn(before, view === 'side' && viewOf(before, 'side') ? 'side' : 'front')).filter(([word]) => word !== 'eye')) {
        const after = frozen(next), answer = ask(carry, after);
        if (!answer.source) continue;
        asked++;
        const its = changesOf(got.book, before, after, answer.source, restShift(before, after, view));
        if (its.wrong.length) wrong.push(`${name}, ${stroke}: ${said(its.wrong)}`);
      }
    }
    assert.ok(asked > 40, `${asked}`);
    assert.equal(wrong.length, 0, `${wrong.length} of ${asked}:\n${wrong.slice(0, 40).join('\n')}`);
  });
}
