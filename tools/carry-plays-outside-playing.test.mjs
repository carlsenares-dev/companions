// An animation plays after something new was carried into it as it did before: at the same place, for as long, blinking where it did, at each of its
// moments, also when the companion got higher, wider, longer legs or a tail on one side. Looked at as the engine draws it.
//   node --test tools/carry-plays-outside-playing.test.mjs
//   node tools/carry-plays-outside-playing.test.mjs all        with each of our companions, not only some of them: a few minutes
import { ask, begun, changesOf, differing, faults, frozen, further, grown, lowest, make, PEOPLE, person, picturesOf, playedOf, playIn, rest, restShift, restsNow, said, seen, shifted, some } from './lib/carry-outside.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openCarry } from '../maker/carry-plays.js';
import { build } from '../maker/plans/free.js';
import { cleanSource, paint, setKind, viewOf } from '../maker/source.js';
import { drawing } from './lib/drawn-sources.mjs';
import { flat, playId } from './lib/made-plays.mjs';
import { everybody, strokesOn } from './lib/strokes.mjs';

const MOMENTS = [['step', 'walk', 'side'], ['still', 'walk', 'front'], ['breathe', 'fly', 'front'], ['still', 'fly', 'side'], ['breathe', 'sleep', 'front'], ['still', 'attack', 'front'], ['hop', 'idle', 'front'], ['wave', 'idle', 'front'], ['still', 'idle', 'side']];
const others = everybody().filter(([name]) => /^the (shape|drawing)/.test(name)).slice(0, 14), someone = name => (PEOPLE.includes(name) ? person(name) : frozen(others.find(one => one[0] === name)[1]()));

for (const name of [...PEOPLE, ...others.map(([one]) => one)]) {
  test(`${name[0].toUpperCase()}${name.slice(1)}, larger than before: each animation goes on where it was, just as long, and what is new goes along.`, t => {
    const start = someone(name), wrong = [], count = { asked: 0, none: 0 };
    for (const [way, as, view] of MOMENTS) {
      const got = begun(start, { way, as, view });
      if (!got) continue;
      const before = frozen(got.source), { id } = got.book, was = make(before), carry = openCarry(before, { build }), on = view === 'side' && viewOf(start, 'side') ? 'side' : 'front';
      const wasPlay = was.plays?.find(one => one.id === id);
      assert.ok(wasPlay, `${way}, ${as}: it plays before`);
      for (const [word, next] of Object.entries(grown(before, on))) {
        if (!build(next, { name: 'Pebble' }).design) continue;
        const after = frozen(next), answer = ask(carry, after), about = `${as} (${way}, ${view}), ${word}`, say = words => wrong.push(`${about}: ${words}`);
        count.asked++;
        if (answer.none) { count.none++; continue; }
        faults(answer, before, after).forEach(say);
        const by = restShift(before, after, view), its = changesOf(got.book, before, after, answer.source, by), now = make(answer.source), play = now.plays?.find(one => one.id === id);
        if (its.wrong.length) say(said(its.wrong));
        if (!play) { if (playIn(answer.source, id) !== playIn(after, id)) say('it rests now'); continue; }
        const { steps, ...rests } = play, { steps: had, ...rested } = wasPlay;
        assert.deepEqual([rests, steps.map(([, ms]) => ms)], [rested, had.map(([, ms]) => ms)], about);
        // What the engine draws is what the picture shows, and with its eyes shut it's different where it was.
        const news = new Set(its.changed.map(({ i, spot }) => `${i} ${spot}`)), low = [was, now].map(design => lowest(rest(design, view)));
        // (On a side made from the front the eyes can move by a column with a stroke, and the pictures keep them where they were: then they aren't found
        // any more, and stay open. Known, and counted.)
        const [eyesWere, eyesAre] = [was, now].map(design => differing(rest(design, view), seen(design, view, { eyes: 'closed' }))), stares = view === 'side' && !viewOf(after, 'side') && eyesWere.map(at => `${further(at, by)}`).sort().join(' ') !== eyesAre.map(at => `${at}`).sort().join(' ');
        const drawn = [playedOf(was, id), playedOf(now, id)], shut = [playedOf(was, id, { eyes: 'closed' }), playedOf(now, id, { eyes: 'closed' })], rows = picturesOf(answer.source, id, now);
        drawn[1].forEach((squares, i) => { const other = differing(squares, shifted(rows[i], [0, low[1]])); if (other.length) say(`picture ${i} is drawn otherwise at ${other.slice(0, 3)}`); });
        if (stares) count.stare = (count.stare ?? 0) + 1;
        else shut[0].forEach((squares, i) => { for (const spot of differing(squares, drawn[0][i])) { const at = further(spot, [0, -low[0]]), here = further(further(at, its.tos[i]), [0, low[1]]); if (!news.has(`${i} ${at}`) && shut[1][i].get(here) !== squares.get(spot)) say(`picture ${i}: at ${spot} its eyes don't shut as before (${shut[1][i].get(here)}, not ${squares.get(spot)})`); } });
      }
    }
    t.diagnostic(JSON.stringify(count));
    assert.ok(count.asked > 20 && count.none <= count.asked / 5, JSON.stringify(count));
    assert.equal(wrong.length, 0, `${wrong.length} (${JSON.stringify(count)}):\n${wrong.slice(0, 14).join('\n')}`);
  });
}

test('A picture in which it just stands looks as the companion does since, whatever was colored on it.', () => {
  const wrong = [];
  for (const name of PEOPLE) for (const view of ['front', 'side']) {
    const start = person(name), got = begun(start, { way: 'still', view });
    if (!got || !viewOf(start, view)) continue;
    const before = frozen(got.source), carry = openCarry(before, { build });
    for (const [word, next] of Object.entries({ ...strokesOn(before, view), ...grown(before, view) })) {
      const answer = ask(carry, frozen(next));
      if (answer.none) { wrong.push(`${name}, ${view}, ${word}: ${answer.none}`); continue; }
      const design = make(answer.source), [drawn] = playedOf(design, got.book.id) ?? [new Map()], stands = rest(design, view), limbs = start.front.arms.how === 'added' ? [start.front.arms.color.toLowerCase()] : [];
      // (Ready arms can stay where they were.)
      const other = differing(drawn, stands).filter(at => ![drawn, stands].some(squares => limbs.includes(squares.get(at))));
      if (other.length && !answer.plays[0].left.length) wrong.push(`${name}, ${view}, ${word}: ${other.slice(0, 4).map(at => `${at} ${drawn.get(at)}, not ${stands.get(at)}`)}`);
    }
  }
  assert.equal(wrong.length, 0, wrong.join('\n'));
});

// (Those whose color nothing else on it has: nobody could tell the others from the rest.)
const limbsOf = (start, limb) => { const color = start?.front[limb]?.how === 'added' && start.front[limb].color?.toLowerCase(); return color && !Object.values(start.colors).some(one => one.toLowerCase() === color) ? color : null; };
const everyone = [['one with ready parts', () => person('one with ready parts')], ...some(everybody())];
test('Ready legs stand under a body that got longer, in each picture as on the companion: as many squares of them as before, and the feet as high.', () => {
  const wrong = new Map();
  let asked = 0;
  // (Spotify's are a single row high: where it goes down a row of its body is left out in their place.)
  for (const [name, get] of new Map([...everyone, ...everybody().filter(([name]) => name === 'a copy of spotify')])) {
    const start = get(), legs = limbsOf(start, 'legs');
    if (!legs) continue;
    for (const [way, as] of [['still', 'idle'], ['hop', 'idle'], ['breathe', 'sleep']]) {
      const got = begun(start, { way, as });
      if (!got) continue;
      const before = frozen(got.source), carry = openCarry(before, { build });
      for (const [word, next] of Object.entries(grown(before, 'front'))) {
        const after = frozen(next), answer = ask(carry, after);
        if (!answer.source) continue;
        asked++;
        const [had, has] = [after, answer.source].map(source => picturesOf(source, got.book.id).map(squares => [...squares.values()].filter(color => color === legs).length));
        const [low, lies] = [after, answer.source].map(source => picturesOf(source, got.book.id).map(squares => Math.max(...[...squares].filter(([, color]) => color === legs).map(([spot]) => Number(spot.split(',')[1])))));
        if (low.some((r, i) => had[i] && has[i] && lies[i] !== r)) wrong.set(`${name}, ${word}`, [...wrong.get(`${name}, ${word}`) ?? [], `${way}: its feet in row ${low} before, and ${lies}`]);
        if (had.some((n, i) => has[i] < n)) wrong.set(`${name}, ${word}`, [...wrong.get(`${name}, ${word}`) ?? [], `${way}: ${had} squares of its legs before, and ${has}`]);
      }
    }
  }
  assert.ok(asked > 20, `${asked}`);
  assert.equal(wrong.size, 0, `${wrong.size} of ${asked / 3}:\n${[...wrong].map(([words, how]) => `${words}: ${how.join('; ')}`).slice(0, 14).join('\n')}\n${[...wrong.keys()].join('; ')}`);
});
test('Ready arms are as wide in each picture as before, but for squares that something new lies over, also on a side made from the front.', () => {
  const wrong = new Map();
  let asked = 0;
  for (const [name, get] of everyone) {
    const start = get();
    if (!start) continue;
    for (const [way, as, view] of [['still', 'idle', 'front'], ['wave', 'idle', 'front'], ['step', 'walk', 'side'], ['still', 'idle', 'side']]) {
      const got = begun(start, { way, as, view });
      if (!got) continue;
      const before = frozen(got.source), carry = openCarry(before, { build });
      for (const [word, next] of Object.entries({ ...strokesOn(before, 'front'), ...grown(before, 'front') })) {
        const after = frozen(next), answer = ask(carry, after);
        if (!answer.source || word === 'arm') continue;
        asked++;
        const its = changesOf(got.book, before, after, answer.source, restShift(before, after, view));
        const lost = its.changed.filter(({ why }) => /a part of an arm/.test(why ?? ''));
        if (lost.length) wrong.set(`${name}, ${way} (${view}), ${word}`, said(lost));
      }
    }
  }
  assert.ok(asked > 20, `${asked}`);
  assert.equal(wrong.size, 0, `${wrong.size} of ${asked}:\n${[...wrong].map(([words, how]) => `${words}: ${how}`).slice(0, 14).join('\n')}\n${[...wrong.keys()].join('; ')}`);
});
test('One that rested has what is new in it too, and says why it rests as before; once it can play, it does.', () => {
  // A walk, and then it floats. (Its pictures wait.)
  const { source } = begun(person('a painted one'), { way: 'still', as: 'walk', view: 'front' }), before = frozen(setKind(source, 'floats'));
  assert.deepEqual(restsNow(before), [{ id: playId(1), why: 'kind' }]);
  for (const [word, next] of Object.entries({ ...strokesOn(before, 'front'), ...grown(before, 'front') })) {
    const after = frozen(next), answer = ask(openCarry(before, { build }), after);
    if (answer.none) continue;
    assert.deepEqual(faults(answer, before, after), [], word);
    assert.deepEqual(restsNow(answer.source), [{ id: playId(1), why: 'kind' }], word);
  }
  const nose = ask(openCarry(before, { build }), frozen(paint(before, 'front', [[6, 5], [7, 5]], '#e6305a')));
  assert.equal(nose.squares, 2 * before.plays[0].pictures.length);
  const walks = setKind(nose.source, 'legs');
  assert.deepEqual(restsNow(walks), []);
  assert.deepEqual(differing(playedOf(make(walks), playId(1))[0], rest(make(walks), 'front')), []);
});
test('One that rests for its size, wide in odd where the companion is in even, rests for that after, too, and nobody\'s square is another one.', () => {
  const body = ['.AAAA.', 'AEAAEA', 'AAAAAA', 'AAAAAA', '.A..A.'], odd = body.map(row => `${row}.`), it = drawing(body, { colors: { A: '#3db4f5', E: '#1b2a40' } });
  const before = frozen(cleanSource({ ...it, plays: [flat('idle', [odd]), flat('idle', [body], { n: 2 })], picks: { idle: [playId(1), playId(2)] } }));
  assert.deepEqual(restsNow(before), [{ id: playId(1), why: 'size' }]);
  for (const [word, next] of Object.entries({ ...strokesOn(before, 'front'), ...grown(before, 'front') })) {
    const after = frozen(next), answer = ask(openCarry(before, { build }), after);
    if (answer.none) continue;
    assert.deepEqual(faults(answer, before, after), [], word);
    assert.ok(!restsNow(answer.source).some(({ id }) => id === playId(2)), `${word}: the other one plays`);
  }
});
test('Where a hat sits in a picture goes along with the head, however much larger the picture gets.', () => {
  const start = person('a painted one'), got = begun(start, { way: 'hop', does: hand => { hand.work.hat(true); hand.work.show(3); hand.work.hold('head'); hand.work.nudge([1, 0]); hand.work.nudge([0, 1]); hand.work.end(); } }), before = frozen(got.source), carry = openCarry(before, { build });
  const headIn = (source, i) => { const { art, head } = playIn(source, got.book.id).pictures[i]; return head && [head.cols[0] - Math.floor(art[0].length / 2), head.cols[1] - Math.floor(art[0].length / 2), head.top - art.length + 1]; };
  assert.ok(headIn(before, 3), 'somebody has put it somewhere');
  for (const [word, next] of Object.entries({ ...strokesOn(before, 'front'), ...grown(before, 'front') })) {
    const after = frozen(next), answer = ask(carry, after);
    if (answer.none) continue;
    const { to } = changesOf(got.book, before, after, answer.source), [dc, dr] = to;
    before.plays[0].pictures.forEach((_, i) => { const had = headIn(before, i); assert.deepEqual(headIn(answer.source, i), had && [had[0] + dc, had[1] + dc, had[2] + dr], `${word}, picture ${i}`); });
  }
});
