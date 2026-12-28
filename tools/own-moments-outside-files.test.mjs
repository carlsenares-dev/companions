import { answerOf, byChance, idFor, made, noted, opens, pageOf, people } from './lib/dances-outside.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanDesign } from '../engine/design-check.js';
import { readKept } from '../engine/made-file.js';
import { writeAnimation } from '../engine/own-file.js';
import { keepPlay, pickPlay, setKind } from '../maker/source.js';

const CAPS = { hop: 4000, travel: 8000, pointer: 8000, win: 5000, lose: 5000 };
const COLORS = { A: '#123456', B: '#a65432' };
const first = idFor(1), missing = idFor(90);
const [, walker] = people[0];
const envelope = play => ({
  format: 'companion-animation', version: 1, for: 'bit', colors: COLORS,
  follows: { A: 'A' }, on: { view: play.view, palette: { A: COLORS.A }, art: ['AA', 'AA'] },
  play,
});
function pictures(as, times, { back = false, view = 'front' } = {}) {
  return {
    id: first, name: 'leap', as, view, ...(back && { back }),
    pictures: times.map((ms, i) => ({ art: ['AB', i % 2 ? 'BA' : '.A'], ms, head: { cols: [0, 1], top: 0 } })),
  };
}
const parse = play => readKept(JSON.stringify(envelope(play)));

for (const [as, cap] of Object.entries(CAPS)) {
  test(`${as}: the round cap includes the return, with every picture kept at the cap`, t => {
    for (let seed = 0; seed < 32; seed++) {
      const by = byChance(`${as} cap ${seed}`), back = seed % 2 === 0;
      const middle = by.whole(80, 800), ends = cap - middle * (back ? 2 : 1);
      const firstMs = by.whole(Math.ceil(ends / 3), Math.floor(ends * 2 / 3));
      const times = [firstMs, middle, ends - firstMs];
      const play = pictures(as, times, { back, view: by.one(['front', 'side']) });
      if (times.some(ms => ms >= 5000)) play.pictures[0].ms = Math.floor(ends / 2);
      play.pictures[2].ms = ends - play.pictures[0].ms;
      const about = `${as}, seed ${seed}, ${back ? 'return' : 'forward'}`;
      const text = JSON.stringify(envelope(play)), read = readKept(text);
      assert.equal(read.problem, undefined, about);
      assert.equal(Boolean(read.locked), false, about);
      assert.deepEqual(read.play, play, about);
      assert.deepEqual(parse(JSON.parse(writeAnimation(read)).play).play, play, about);
      play.pictures[0].ms++;
      assert.equal(parse(play).problem, 'refused', `${about}, one ms over`);
    }
    t.diagnostic('32 seeds, two boundary reads each');
  });

  test(`${as}: malformed files are refused or locked with their usable pixels intact`, () => {
    const play = pictures(as, [150, 200]);
    const wrong = [
      ['duration as text', { pictures: [{ ...play.pictures[0], ms: '150' }] }],
      ['capitalized moment', { as: as.toUpperCase() }],
      ['invisible character in moment', { as: as + '\u200b' }],
      ['list as moment', { as: [as] }],
      ['ready move as id', { id: 'leap' }],
      ['4,000 pictures', { pictures: Array(4000).fill(play.pictures[0]) }],
    ];
    for (const [about, changes] of wrong) assert.equal(parse({ ...play, ...changes }).problem, 'refused', about);
    for (const [field, value] of Object.entries(JSON.parse(
      '{"stride":8,"times":2,"hit":0,"unknown":true,"__proto__":{"momentPolluted":true},"constructor":{"prototype":{"momentPolluted":true}}}',
    ))) {
      const answer = parse({ ...play, [field]: value });
      assert.deepEqual([answer.problem, answer.locked, answer.play], [undefined, true, play], field);
      assert.equal({}.momentPolluted, undefined, field);
    }
  });

  test(`${as}: a companion round trip keeps the source and lays in the selected steps`, () => {
    const out = made(walker, as, { id: first });
    assert.ok(out, `${as} can be started`);
    const { source, picked, problem } = keepPlay(walker, out);
    assert.deepEqual([picked, problem], [true, null]);
    assert.deepEqual(pageOf(source, first), noted(out));
    assert.deepEqual(source.picks[as], as === 'travel' ? [first] : first);
    if (as === 'pointer') assert.equal(source.pointerOn, true);
    const { design } = opens(source);
    if (as === 'pointer') assert.equal(design.does.pointer, true);
    const play = design.plays.find(one => one.id === first);
    assert.deepEqual(
      Object.keys(play).sort(), ['as', 'id', 'label', 'steps', 'view'],
    );
    assert.deepEqual([play.as, play.label, play.view], [as, out.play.name, out.play.view]);
    assert.deepEqual(play.steps.map(([, ms]) => ms), out.play.pictures.map(({ ms }) => ms));
    const checked = cleanDesign(design, { made: true });
    assert.deepEqual(checked.design.plays, design.plays);
  });
}

test('Travel shares twelve selections with leap and missing files', () => {
  const ids = Array.from({ length: 11 }, (_, i) => idFor(i + 2));
  const full = ['leap', missing, ...ids.slice(0, 10)];
  const withTravel = (source, travel) => ({ ...source, picks: { ...source.picks, travel } });
  let source = opens(withTravel(walker, full)).source;
  assert.deepEqual(source.picks.travel, full);
  for (const id of ids.slice(0, 10)) {
    const kept = keepPlay(source, made(source, 'travel', { id, squares: 0 }), { pick: false });
    assert.equal(kept.problem, null, id);
    source = kept.source;
  }
  assert.deepEqual(opens(source).source.picks.travel, full);
  const out = made(source, 'travel', { id: ids.at(-1) });
  const used = keepPlay(source, out);
  assert.deepEqual([used.picked, used.problem, used.says], [false, null, 'twelve']);
  assert.deepEqual(pageOf(used.source, out.play.id), noted(out));
  assert.deepEqual(used.source.picks.travel, full);
  const less = opens(withTravel(used.source, full.slice(1))).source;
  const keptAgain = keepPlay(less, out);
  assert.deepEqual([keptAgain.picked, keptAgain.problem, keptAgain.source.picks.travel], [false, null, full.slice(1)],
    'keeping an off animation again leaves it off');
  assert.deepEqual(pageOf(keptAgain.source, out.play.id), noted(out), 'an already saved animation keeps its pictures');
  const enabled = pickPlay(keptAgain.source, out.play.id, true);
  assert.deepEqual(opens(enabled).source.picks.travel, [...full.slice(1), out.play.id],
    'the switch can use the space made by removing the ready way');
  const restored = withTravel(pickPlay(enabled, out.play.id, false), full);
  assert.deepEqual(opens(restored).source.picks.travel, full);
  assert.deepEqual(pageOf(restored, out.play.id), noted(out));
});

test('Travel and its pick wait while the companion flies, then return', () => {
  const { source } = keepPlay(walker, made(walker, 'travel', { id: first }));
  const flies = setKind(source, 'floats');
  assert.deepEqual(flies.picks.travel, [first]);
  assert.deepEqual(pageOf(flies, first), pageOf(source, first));
  const result = answerOf(flies);
  assert.equal(result.plays.find(play => play.id === first)?.why, 'kind');
  assert.ok(!result.design.plays?.some(play => play.id === first));
  const walks = setKind(opens(flies).source, 'legs');
  assert.deepEqual(pageOf(walks, first), pageOf(source, first));
  assert.deepEqual(opens(walks).design.plays.map(({ id }) => id), [first]);
});
