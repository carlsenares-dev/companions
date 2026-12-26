// Skins people made of our companions still fit after we draw one anew: three standard paints (lib/standard-paints.mjs) on
// every main drawing we ever released, and on each step of an idle animation, are carried to the drawings of today by the
// rule of engine/own-skin.js. A redraw that loses them fails here, unless it is wanted: then it goes on the list below.
//   node --test tools/own-skin-gate.test.mjs
// What was released is in tools/released-drawings.json; a release adds its drawings: node tools/released-drawings.mjs <version>.
import test from 'node:test';
import assert from 'node:assert/strict';
import { carry } from '../engine/carry.js';
import { fitSkin } from '../engine/own-skin.js';
import { STANDARD, STANDARD_COLORS } from './lib/standard-paints.mjs';
import { companions, mainDrawings, released, withRelease } from './released-drawings.mjs';

// Companions drawn so differently on purpose that skins people made of them don't fit any more, each with one line why:
//   'some-id': 'It is a fox now, no dog.',
const WANTED = {};

const SIGN = 0.8, DESIGNS = companions();
const viewOf = key => /^[a-z]+/.exec(key)[0];
const paintedSquares = ink => ink.join('').replaceAll('.', '').length;

// What the paint of a release loses on a design of today: lines, none when all is well.
function lost({ version, drawings }, design) {
  const today = mainDrawings(design), out = [];
  if (JSON.stringify(drawings) === JSON.stringify(today)) return out;
  for (const [paint, on] of Object.entries(STANDARD)) {
    const kept = Object.fromEntries(Object.entries(drawings).map(([key, rows]) => [key, { on: rows, ink: on(rows) }]));
    const { skin } = fitSkin({ id: 'my-aaaaaaaaaaaa', name: 'Paint', palette: {}, colors: {}, inks: STANDARD_COLORS, drawings: kept }, design);
    const say = (what, why) => out.push(`${design.id}, ${paint} of ${version}: ${what} ${why}`);
    if (!skin) { say('all of it', 'is another companion now'); continue; }
    for (const [key, { ink }] of Object.entries(kept)) if (today[key] && paintedSquares(ink) && !skin.ink.drawings[key]) say(key, 'has no paint');
    // The steps keep what landed as long as the main drawing has its paint, so how much that is is looked at here.
    for (const view of new Set(Object.keys(kept).map(viewOf))) {
      const steps = Object.keys(kept).filter(key => viewOf(key) === view && today[key]).map(key => carry(kept[key].on, kept[key].ink, today[key]));
      const sum = part => steps.reduce((n, step) => n + step[part], 0);
      if (sum('landed') < SIGN * sum('painted') || sum('placed') < SIGN * sum('squares')) say(view, `keeps ${sum('landed')} of ${sum('painted')} painted squares, ${sum('placed')} of its ${sum('squares')} are found`);
    }
  }
  return out;
}

test('three paints from every main drawing ever released fit the companions of today', () => {
  const misses = new Map();
  for (const [id, releases] of Object.entries(released())) {
    assert.ok(DESIGNS.has(id), `${id} isn't a companion any more: its drawings go too (node tools/released-drawings.mjs <version>)`);
    const lines = releases.flatMap(one => lost(one, DESIGNS.get(id)));
    if (lines.length) misses.set(id, lines);
  }
  assert.deepEqual([...misses].filter(([id]) => !WANTED[id]).flatMap(([, lines]) => lines), []);
  assert.deepEqual(Object.keys(WANTED).filter(id => !misses.has(id)), [], 'on the list of wanted redraws, but nothing is lost');
});

test('the gate notices a redraw that loses paint, and lets small changes through', () => {
  const change = (design, to) => {
    const copy = structuredClone(design), { body } = copy;
    for (const [key, part] of [['front', body], ['side', body.side]]) if (part?.art) for (const one of [part, ...(body.cycle?.variants ?? []).map(look => part.variants?.[look]).filter(look => look?.art)]) one.art = to(one.art, key);
    return copy;
  };
  const mixed = rows => { const all = [...rows.join('')].filter(ch => ch !== '.'); let n = 0; return rows.map(row => [...row].map(ch => (ch === '.' ? ch : all[(n++ * 97) % all.length])).join('')); };
  const lower = rows => ['.'.repeat(rows[0].length), ...rows];
  for (const id of ['ziggy', 'ghost', 'medusa', 'camelia', 'cactus']) {
    const design = DESIGNS.get(id), today = { version: '0', drawings: mainDrawings(design) };
    assert.deepEqual(lost(today, change(design, lower)), [], id);
    assert.ok(lost(today, change(design, mixed)).length, id);
    assert.ok(lost(today, change(design, (rows, key) => (key === 'side' ? mixed(rows) : rows))).some(line => line.includes('side')), id);
  }
});

test('a release adds what is drawn otherwise, the same one again replaces its own, and who is gone goes', () => {
  const body = art => ({ body: { kind: 'art', art: [art], side: { art: ['S'], variants: { b: { art: ['T'] } } }, cycle: { variants: ['', 'b'], every: 100 } } });
  const first = withRelease({ gone: [{ version: '1', drawings: {} }] }, new Map([['one', body('A')], ['two', body('B')], ['block', { body: { kind: 'block' } }]]), '1');
  assert.deepEqual(first, { one: [{ version: '1', drawings: { front: ['A'], side: ['S'], 'side.b': ['T'] } }], two: [{ version: '1', drawings: { front: ['B'], side: ['S'], 'side.b': ['T'] } }] });
  const second = withRelease(first, new Map([['one', body('A')], ['two', body('C')]]), '2');
  assert.deepEqual([second.one, second.two.map(one => [one.version, one.drawings.front[0]])], [first.one, [['1', 'B'], ['2', 'C']]]);
  assert.deepEqual(withRelease(second, new Map([['one', body('A')], ['two', body('D')]]), '2').two.map(one => one.drawings.front[0]), ['B', 'D']);
  const start = withRelease({}, new Map([['one', body('A')]]), '0');
  assert.deepEqual([start.one[0].version, withRelease(start, new Map([['one', body('A')]]), '1').one.map(one => one.version)], ['0', ['1']]);
});
