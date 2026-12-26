// A companion with skins, and something new on it carried into its animations: in each skin a square that was carried looks as the one of the companion
// it comes from, everything else looks as it did, no skin loses anything, and no color means two things.
//   node --test tools/carry-plays-outside-skins.test.mjs
import { ask, begun, changesOf, DEEDS, differing, faults, frozen, make, PEOPLE, person, playedOf, rest, restShift, seen, skinsIn } from './lib/carry-outside.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PAINT_LETTERS } from '../engine/design-check.js';
import { openCarry } from '../maker/carry-plays.js';
import { openColoring } from '../maker/coloring.js';
import { build } from '../maker/plans/free.js';
import { addSkin, cleanSource, paint, viewOf } from '../maker/source.js';
import { flat, playId } from './lib/made-plays.mjs';
import { coloredFor, skinId, withNames } from './lib/made-skins.mjs';
import { everybody, strokesOn } from './lib/strokes.mjs';

const bare = source => { const { skins, ...design } = make(source); return withNames(design, source); };
// The source with a skin somebody colors: does({ choose(letter or part, color), paint(key, squares, color), drawings() }).
function dressed(source, n, does) {
  const coloring = openColoring(bare(source), { id: skinId(n), name: `Skin ${n}` });
  does(coloring);
  const next = addSkin(source, coloring.result());
  assert.equal(next.skins.at(-1).id, skinId(n));
  return next;
}
const NEW = ['#0a7d5c', '#d17a00', '#5b2fd6', '#b3123c'];
// Every letter in another color; then rows by hand in two colors; then both by chance.
const inSkins = source => {
  const letters = Object.keys(make(source).body.palette).filter(ch => PAINT_LETTERS.includes(ch));
  let next = dressed(source, 1, it => letters.forEach((ch, i) => it.choose(ch, NEW[i % 4])));
  next = dressed(next, 2, it => { for (const { key, on } of it.drawings()) it.paint(key, on.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && r % 3 === 1 ? [[c, r]] : []))), NEW[(on.length + 1) % 4]); });
  const any = coloredFor(source, 77);
  return any ? addSkin(next, any) : next;
};
const some = everybody().filter(([name]) => /shape (block|round|tall|animal|jellyfish)|copy of (bit|pippin|robot|ferris|santa|nibbles|pumpkin|zeus)$/.test(name));
const sum = { asked: 0, other: 0, carried: 0 };
for (const [name, get] of [...PEOPLE.map(who => [who, () => person(who)]), ...some]) {
  test(`${name[0].toUpperCase()}${name.slice(1)}, in three skins: what is new looks in each of them as on the companion.`, () => {
    const start = inSkins(get()), wrong = [];
    let seenIn = 0, other = [];
    for (const [way, as, view, deed] of [['hop', 'idle', 'front'], ['step', 'walk', 'side'], ['wave', 'idle', 'front', 'colored a few squares in the middle'], ['still', 'sleep', 'front', 'moved one square of its edge outwards']]) {
      const got = begun(start, { way, as, view, does: deed && (hand => { const i = Math.min(1, hand.count() - 1); DEEDS[deed](hand, i, [...hand.squares(i).keys()]); }) });
      if (!got) continue;
      const before = frozen(got.source), carry = openCarry(before, { build });
      for (const [word, next] of Object.entries(strokesOn(before, view === 'side' && viewOf(before, 'side') ? 'side' : 'front'))) {
        const after = frozen(next), answer = ask(carry, after), about = `${way}, ${word}`;
        if (answer.none) continue;
        wrong.push(...faults(answer, before, after).map(words => `${about}: ${words}`));
        const by = restShift(before, after, view), its = skinsIn(got.book, before, after, answer.source, changesOf(got.book, before, after, answer.source, by), by);
        seenIn += its.asked; other.push(...its.other.map(words => `${about}: ${words}`));
        // The skins are the very same ones, and on the companion itself they look as without this.
        if (answer.source.skins !== after.skins && answer.source.skins.some((skin, i) => skin !== after.skins[i])) wrong.push(`${about}: a skin is another one`);
        for (const { id } of after.skins) for (const one of ['front', 'side']) { const [was, is] = [after, answer.source].map(source => seen(make(source), one, { key: id })), far = differing(was, is); if (far.length) wrong.push(`${about}: at rest skin ${id.slice(-2)} is another one at ${far.slice(0, 3)}`); }
      }
    }
    sum.asked += seenIn; sum.other += other.length;
    assert.ok(seenIn > 1000, `${seenIn} squares looked at`);
    assert.equal(wrong.length, 0, wrong.slice(0, 10).join('\n'));
    assert.ok(other.length <= seenIn * 0.005, `${other.length} of ${seenIn} squares:\n${other.slice(0, 10).join('\n')}`);
  });
}

// One with ready arms, legs and eyes, and something new on it in the very color of one of them.
for (const [part, color, limb] of [['its arms', '#8b5a2b', 'arms'], ['its legs', '#1f78c2', 'legs']]) {
  test(`A nose in the color of ${part}: in a skin where the two have other colors, each has its own, in the pictures as well.`, () => {
    const { source } = begun(person('one with ready parts'), { way: 'hop' }), before = frozen(source), nose = frozen(paint(before, 'front', [[6, 5], [7, 5]], color));
    const letter = Object.keys(nose.colors).find(ch => nose.front.art[5][6] === ch), after = frozen(dressed(nose, 1, it => { it.choose(limb, '#00c2a8'); it.choose(letter, '#f2c200'); }));
    const answer = ask(openCarry(before, { build }), after), design = make(answer.source), key = skinId(1), count = (squares, one) => [...squares.values()].filter(is => is === one).length;
    assert.deepEqual(faults(answer, before, after), []);
    const stands = seen(design, 'front', { key }), pictures = playedOf(design, playId(1), { key });
    assert.deepEqual([count(stands, '#f2c200'), count(stands, '#00c2a8') > 0], [2, true]);
    pictures.forEach((squares, i) => assert.equal(count(squares, '#f2c200'), 2, `picture ${i}`));
    assert.equal(count(pictures[0], '#00c2a8'), count(stands, '#00c2a8'));
  });
}
test('Eyes that shut are the color of the new nose: it doesn\'t shut with them, in the pictures as on the companion.', () => {
  const { source } = begun(person('a painted one'), { way: 'hop' }), before = frozen(source), after = frozen(paint(before, 'front', [[6, 6], [7, 6]], '#1b2a40')), answer = ask(openCarry(before, { build }), after), design = make(answer.source);
  assert.deepEqual(faults(answer, before, after), []);
  const dark = squares => [...squares.values()].filter(color => color === '#1b2a40').length;
  const [open, shut] = ['center', 'closed'].map(eyes => [seen(design, 'front', { eyes }), ...playedOf(design, playId(1), { eyes })].map(dark));
  assert.equal(new Set(open).size, 1, `open: ${open}`);
  assert.equal(new Set(shut).size, 1, `shut: ${shut}`);
  assert.ok(shut[0] < open[0] && shut[0] >= 2, `${open[0]} and ${shut[0]}`);
});
test('With a letter for each thing there can be, a new color finds no room in the pictures: that is said, and nothing of a skin or a picture is lost.', () => {
  // All 64 letters: some of them only an animation has.
  const base = person('one of a single color'), letters = [...PAINT_LETTERS].filter(ch => ch !== 'B'), colors = { ...base.colors, ...Object.fromEntries(letters.slice(0, 62).map((ch, i) => [ch, `#${(0x101010 + i * 0x030507).toString(16)}`])) };
  const art = base.front.art, dots = art.map((row, r) => [...row].map((ch, c) => (ch !== '.' && letters[r * 8 + c] in colors ? letters[r * 8 + c] : ch)).join('')), rest62 = letters.slice(0, 62).filter(ch => !dots.join('').includes(ch));
  const more = Array.from({ length: Math.ceil(rest62.length / 8) }, (_, i) => rest62.slice(i * 8, i * 8 + 8).join('').padEnd(8, 'B')), full = [...more, ...Array(6).fill('BBBBBBBB')].slice(0, 6);
  const before = frozen(inSkins(cleanSource({ ...base, colors, plays: [flat('idle', [art, dots, full])], picks: { idle: [playId(1)] } }))), carry = openCarry(before, { build });
  assert.equal(Object.keys(before.colors).length, 63);
  for (const [word, next] of Object.entries(strokesOn(before, 'front'))) {
    const after = frozen(next), answer = ask(carry, after);
    assert.deepEqual(faults(answer, before, after), [], word);
    if (answer.source) assert.ok(Object.keys(answer.source.colors).length <= 64);
    assert.deepEqual([...differing(rest(make(after), 'front'), rest(make(answer.source ?? after), 'front'))], []);
  }
});
test('All of it together: hardly a square looks otherwise in a skin.', t => { t.diagnostic(JSON.stringify(sum)); assert.ok(sum.other <= sum.asked * 0.001, JSON.stringify(sum)); });
