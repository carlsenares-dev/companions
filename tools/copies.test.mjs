// Our companions as drawings in the pixel editor (maker/copy.js). Every one of ours: how many can be copied, whether each copy
// looks like it at rest from every side, square by square, moves in the same kind of way, blinks and falls asleep.
//   node --test tools/copies.test.mjs
//   ONLY=neko,dog node --test tools/copies.test.mjs     just those, with what differs
import { play } from './lib/play-companion.mjs';               // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { laidFlat, mainOf, standsAtRest } from '../engine/at-rest.js';
import { NEEDS, kindOf } from '../engine/design-check.js';
import { cleanSource, mayPick } from '../engine/made-source.js';
import { MADE_MOVES } from '../engine/made-moves.js';
import { buildCompanion } from '../engine/rig.js';
import { lookFor } from '../engine/skins.js';
import { LIMIT, copyOf } from '../maker/copy.js';
import { canCopy, NOT_COPIED } from '../maker/editor/from-companion.js';
import { settled } from '../maker/editor/marks.js';
import { known } from '../maker/editor/words.js';
import { build } from '../maker/plans/free.js';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const only = process.env.ONLY?.split(','), ours = read('companions/index.json').filter(id => !only || only.includes(id)).map(id => read(`companions/${id}/design.json`));
const LOST = ['moves', 'poses', 'skins', 'seeThrough', 'moving', 'held', 'blink'];
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const at = (c, r) => `${c},${r}`;

// ---------- looking at one ----------
// What shows of it at rest: Map("column,row" → color), columns from its middle and rows from the ground up (-1 is the lowest).
function shown(design, view, pose = {}) {
  const rest = standsAtRest(design, view);
  return new Map([...laidFlat(buildCompanion(rest.design, { ...rest.pose, ...pose }, 0), lookFor(design)).values()].map(({ c, r, color }) => [at(c, r), color]));
}
// How many columns further right than the companion's own drawing the same drawing lies in the copy, which is wider where something
// is painted beside it. Found by the two drawings alone, on the same ground, before any limb is drawn.
function aside(was, copy, view) {
  const [from, to] = [was, copy].map(design => {
    const art = mainOf(design, view), { pose: { leg } } = standsAtRest(design, view), look = lookFor(design), left = -Math.floor(art[0].length / 2);
    return new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' || ch === ' ' ? [] : [[at(c + left, r - art.length - leg), look.color(`@${ch}`, 0, 0, 0).slice(0, 7).toLowerCase()]]))));
  });
  let best = { alike: -1 };
  for (let dx = -40; dx <= 40; dx++) { const alike = [...from].filter(([key, color]) => { const [c, r] = key.split(',').map(Number); return to.get(at(c + dx, r)) === color; }).length; if (alike > best.alike) best = { alike, dx }; }
  return best.dx;
}
const mirrored = squares => new Map([...squares].map(([key, color]) => { const [c, r] = key.split(',').map(Number); return [at(-1 - c, r), color]; }));
const moved = (squares, dx) => new Map([...squares].map(([key, color]) => { const [c, r] = key.split(',').map(Number); return [at(c + dx, r), color]; }));
const unalike = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter(key => a.get(key) !== b.get(key));
// The squares that differ in each view: { name: [how many, of how many the companion shows, which] }.
function compared(was, copy) {
  const out = {}, turns = was.body.faces === 'right';
  for (const view of !turns && mainOf(was, 'side') ? ['front', 'side'] : ['front']) for (const face of [1, -1]) {
    // (Facing left it is mirrored, but not a front that looks at you.)
    const turn = face < 0 && (turns || view === 'side') ? mirrored : squares => squares, a = turn(shown(was, view, { face })), b = moved(turn(shown(copy, view, { face })), -aside(was, copy, view)), wrong = unalike(a, b);
    out[`${view} ${face}`] = [wrong.length, a.size, wrong];
  }
  return out;
}
const blinks = (design, view) => unalike(shown(design, view), shown(design, view, { eyes: 'closed' })).length > 0;

// ---------- all of ours ----------
const copies = ours.map(design => { const before = JSON.stringify(design), got = copyOf(design); assert.equal(JSON.stringify(design), before, `${design.id} was changed`); return { id: design.id, was: design, got, ...(got && build(got.source, { name: design.name })) }; });
const offered = copies.filter(({ got }) => got), drawn = offered.filter(({ was }) => was.body.kind === 'art');

test('most of ours can be copied, and most copies are exact', t => {
  const exact = drawn.filter(({ was, design }) => Object.values(compared(was, design)).every(([wrong]) => !wrong));
  t.diagnostic(`${offered.length} of ${ours.length} can be copied, ${exact.length} to the square; not: ${copies.filter(({ got }) => !got).map(({ id }) => id).join(' ')}`);
  if (only) for (const { id, was, got, design } of drawn) t.diagnostic(`${id}: ${got.lost.join(', ')}; ${JSON.stringify(compared(was, design))}`);
  else { assert.ok(offered.length >= 0.9 * ours.length); assert.ok(exact.length >= 0.75 * ours.length); }
});

test('the list of companions to copy leaves out just those that can’t be', { skip: !!only }, () => {
  const not = copies.filter(({ got }) => !got).map(({ id }) => id);
  assert.deepEqual(NOT_COPIED.toSorted(), not.toSorted());
  assert.deepEqual(ours.map(({ id }) => id).filter(id => !canCopy(id)).toSorted(), not.toSorted());
});

test('each copy looks like it standing still, in front and from both sides, on the same ground', () => {
  for (const { id, was, design } of drawn) for (const [view, [wrong, all]] of Object.entries(compared(was, design))) assert.ok(wrong <= LIMIT * all, `${id} ${view}: ${wrong} of ${all}`);
});

test('what comes out is a source as it is kept, and a companion without a problem', () => {
  for (const { id, was, got, problem, notes, design } of offered) {
    assert.deepEqual(Object.keys(got), ['source', 'lost'], id);
    assert.deepEqual(cleanSource(got.source), got.source, id);
    assert.equal(problem, undefined, id);
    assert.deepEqual(notes.filter(note => note !== 'eyes-still'), [], id);                // (eyes that are drawn blink, but don't look around)
    assert.equal(JSON.stringify(copyOf(frozen(was))), JSON.stringify(got), `${id}: the same every time`);
    assert.deepEqual(got.lost, LOST.filter(code => got.lost.includes(code)), id);
    assert.equal(kindOf(design.body), was.body.kind === 'art' ? kindOf(was.body) : 'legs', id);
    assert.equal(got.source.faces, was.body.faces, id);
    const used = new Set(JSON.stringify([got.source.front, got.source.side]).replace(/"(how|style|art|artR|sideArt|at|from)":/g, ''));
    assert.deepEqual(Object.keys(got.source.colors).filter(ch => !used.has(ch)), [], `${id}: only colors that are there`);
  }
});

test('it blinks where the companion does', () => {
  for (const { id, was, design } of drawn) for (const view of was.body.faces !== 'right' && mainOf(was, 'side') ? ['front', 'side'] : ['front']) if (blinks(was, view)) assert.ok(blinks(design, view), `${id} ${view}`);
});

test('it keeps the moves that a drawn companion can have, and nothing else is picked', () => {
  for (const { id, was, got: { source: { picks }, lost }, design } of drawn) {
    const { moves = {} } = was, can = as => name => mayPick(as, name) && Object.entries(MADE_MOVES[name].needs || {}).every(([need, wanted]) => NEEDS[need](wanted, design.body));
    for (const as of ['walk', 'hop', 'sleep', 'attack']) assert.equal(picks[as], can(as)(moves[as]) ? moves[as] : undefined, `${id} ${as}`);
    for (const as of ['travel', 'idle']) assert.deepEqual(picks[as] ?? [], (moves[as] ?? []).filter(can(as)), `${id} ${as}`);
    for (const [as, name] of Object.entries(picks)) if (as !== 'no') assert.deepEqual(typeof name === 'string' ? design.moves[as] : design.moves[as].toSorted(), typeof name === 'string' ? name : name.toSorted(), `${id} ${as}`);
    assert.ok((picks.no ?? []).every(name => moves.no.includes(name)), id);
    assert.equal(lost.includes('skins'), Object.keys(was.skins ?? {}).length > 0, id);
  }
});

test('its mouth is marked where the design says it is', () => {
  for (const { id, was, got: { source }, design } of drawn) for (const view of ['front', 'side']) {
    const of = one => (view === 'side' ? one.body.side : one.body), places = of(was)?.mouths, mouth = source[view]?.mouth;
    if (!source[view]?.art) continue;
    // (What the design doesn't say is at most found, as in every drawing in the editor.)
    if (places?.length !== 1) { if (!of(was).mouth) assert.ok(mouth === undefined || mouth.how === 'auto', `${id} ${view}`); continue; }
    if (!mouth) { const [c, r] = places[0]; assert.equal(mainOf(was, view)[r]?.[Math.floor(c)] ?? '.', '.', `${id} ${view}: beside its drawing`); continue; }
    // (What the engine knows of it is one point: the middle of what is marked, here from the middle of the drawing and the ground up.)
    const from = (one, [c, r]) => [c - Math.floor(mainOf(one, view)[0].length / 2), r - mainOf(one, view).length - standsAtRest(one, view).pose.leg], [c, r] = from(was, places[0]), [x, y] = from(design, of(design).mouths[0]);
    const wide = (mouth[2] - mouth[0]) / 2, high = (mouth[3] - mouth[1]) / 2, dx = x - aside(was, design, view) - c;
    assert.ok(Math.abs(dx) <= wide + 1 && Math.abs(y - r) <= high + 1, `${id} ${view}: ${dx}, ${y - r}`);
  }
});

test('each lives a day: it stands, turns, walks and falls asleep', async () => {
  for (const { id, design } of offered) {
    // (This page doesn't carry along one that hops in a way of its own, so it takes the engine's hops here.)
    const { seen } = await play({ ...design, id: 'my-0123456789ab', ...(design.moves.walk === 'hop' && { moves: { ...design.moves, hop: undefined } }) });
    assert.ok(seen.has('asleep') && seen.has('stands side -1'), id);
  }
});

// ---------- drawings made for it ----------
const plain = (art, palette, body = {}, more = {}) => ({ id: 'test', name: 'Test', body: { kind: 'art', art, palette, eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 0 }, ...body }, ...more });
const block = (w, h, ch = 'K') => Array(h).fill(ch.repeat(w)), K = { K: '#208040', g: '#ff9ac0', c: '#c02020' };
const same = (design, got = copyOf(design)) => { const wrong = compared(design, build(got.source).design); for (const [view, [n, , which]] of Object.entries(wrong)) assert.equal(n, 0, `${view}: ${which}`); return got; };

test('one that has nothing but a drawing', () => {
  assert.deepEqual(copyOf(plain(['.KK.', 'KKKK', 'KggK', 'KKKK'], K)), { lost: [], source: { plan: 'free', by: 1, kind: 'noLegs', colors: { A: '#208040', B: '#ff9ac0' },
    front: { art: ['.AA.', 'AAAA', 'ABBA', 'AAAA'], eyes: { how: 'none' }, legs: { how: 'none' }, arms: { how: 'none' }, hanging: { how: 'none' } }, side: { from: 'front' }, picks: {} } });
});

test('its own limbs and eyes come as ready parts, moved along where something is painted beside its drawing', () => {
  const body = { eyes: { style: 'pupil', at: [[1, 1], [5, 1]], color: '#1a1a1a', lid: '@main', white: '@g' }, arms: { style: 'block', row: 3, width: 2, length: 3, color: '#a06020', hand: '#ffffff80' }, legs: { cols: [1, 6], length: 2, color: '#208040' },
    main: 'K', behind: [[-3, 1, ['ccc', 'ccc']]], side: { art: block(6, 6), eyes: [[4, 1]], legs: [1, 4], armCol: 2, tail: { art: ['g', 'g', 'g'], at: [0, 2], angle: 90 } } };
  const { source, lost } = same(plain(block(8, 6), K, body, { skins: { night: {} }, moves: { walk: 'profile', attack: 'something', no: ['jetpack', 'lean'] } }));
  const { front, side, colors, picks } = source, letter = color => Object.keys(colors).find(ch => colors[ch] === color);
  assert.equal(front.art[0].length, 11);
  assert.deepEqual([front.eyes.how, front.eyes.at], ['added', [[4, 1], [8, 1]]]);
  assert.deepEqual([front.eyes.lid, front.eyes.white], [`@${letter('#208040')}`, `@${letter('#ff9ac0')}`]);
  assert.deepEqual([front.legs.how, front.legs.cols, side.legs.cols[1] - side.legs.cols[0]], ['added', [4, 9], 3]);
  assert.deepEqual([front.arms.how, front.arms.row, front.arms.at, front.arms.hand, front.arms.right], ['added', 3, 3, '#ffffff', { at: 0 }]);
  assert.equal(side.arms.how, 'added');
  assert.deepEqual(picks, { walk: 'profile', no: ['lean'] });                                // (it has the general ways to travel, without one of its own)
  assert.deepEqual(lost, ['moves', 'skins', 'seeThrough', 'moving']);
});

test('what reaches down between its legs leaves less of them, and it still walks', () => {
  const { source } = copyOf(plain(block(8, 6), K, { legs: { style: 'block', cols: [1, 5], width: 2, length: 3, color: '#101010' }, behind: [[3, 6, ['cc', 'cc']]] }));
  assert.deepEqual([source.kind, source.front.legs], ['legs', { how: 'painted', boxes: [[1, 8, 2, 8], [5, 8, 6, 8]] }]);
  assert.equal(source.front.art[7], '.' + 'CCBBCC'.replace(/C/g, Object.keys(source.colors).find(ch => source.colors[ch] === '#101010')).replace(/B/g, Object.keys(source.colors).find(ch => source.colors[ch] === '#c02020')) + '.');
  // Down to the ground: then it's more than the few squares that may be missing.
  assert.equal(copyOf(plain(block(8, 6), K, { legs: { style: 'block', cols: [0, 6], width: 2, length: 1, color: '#101010' }, behind: [[2, 6, ['cccc']]] })), null);
});

test('legs that are only there from the side make the lowest rows in front legs', () => {
  const { source } = same(plain(block(8, 8), K, { legs: { style: 'block', cols: [1, 5], width: 2, length: 2, color: '#101010' }, side: { art: block(10, 5), eyes: [], legs: [1, 7] } },
    { shapes: { normal: [8, 8, 0], squash: [9, 7, 0], stretch: [7, 9, 0], tall: [7, 9, 0], side: [10, 5, 2], sideSquash: [11, 4, 2], lean: [10, 5, 2], lie: [9, 6, 0], sideLie: [10, 5, 0] } }));
  assert.deepEqual([source.kind, source.front.legs], ['legs', { how: 'painted', boxes: [[0, 6, 1, 7], [2, 6, 3, 7], [4, 6, 5, 7], [6, 6, 7, 7]] }]);
  assert.deepEqual(source.side.legs, { how: 'painted', boxes: [[1, 5, 2, 6], [7, 5, 8, 6]] });
});

test('drawn eyes get a frame each, and shut', () => {
  const art = ['KKKKKKKK', 'KegKKegK', 'KeeKKeeK', 'KKKKKKKK'], { source, lost } = same(plain(art, { ...K, e: '#101010' }, { eyes: { style: 'none', at: [], closed: { e: 'K', g: 'e' } } }));
  assert.deepEqual(source.front.eyes, { how: 'painted', boxes: [[1, 1, 2, 2], [5, 1, 6, 2]] });
  assert.deepEqual(lost, ['blink']);
});

test('a mouth the design doesn’t name is known from the beginning, not only after the first step', { skip: !!only }, () => {
  const { got: { source } } = drawn.find(({ id }) => id === 'bit');
  assert.deepEqual(known(source, 'front', 'mouth'), { key: 'has.found', n: 1 });
  for (const { id, got: { source } } of drawn) assert.deepEqual(settled(source), source, `${id}: a first step finds nothing more`);
});

test('its mouth is what is painted there, with the corners of a smile and without a nose', () => {
  const face = [...block(9, 3), 'KKKKgKKKK', 'KKcKKKcKK', 'KKKcccKKK', ...block(9, 6)], of = (body, art = face) => copyOf(plain(art, K, body)).source.front.mouth;
  assert.deepEqual(of({ mouths: [[4, 5]], nose: [4, 3] }), [2, 4, 6, 5]);
  assert.deepEqual(of({ mouths: [[4, 4]], nose: [4, 3] }), [2, 4, 6, 5], 'also said a row higher');
  assert.deepEqual(of({ mouths: [[4, 9]] }), [4, 9, 4, 9], 'nothing painted there: the place alone');
  assert.deepEqual(of({ mouths: [[4, 5]], behind: [[-3, 0, ['ggg']]] }), [5, 4, 9, 5], 'along with its drawing');
  for (const body of [{}, { mouths: [[2, 5], [6, 5]] }, { mouths: [[9, 7]] }]) assert.equal(of(body), undefined, 'none said, or several, or beside it');
});

test('what hangs from it hangs from the copy', () => {
  const { source, lost } = same(plain([...block(8, 4), '..KKKK..', '........'], K, { legs: { style: 'none', length: 3 }, behind: [[-2, 0, ['cc']]], hanging: { parts: [{ at: [1, 4], art: ['g', 'g'] }, { at: [6, 4], art: ['c'] }], turn: 5 } }));
  assert.deepEqual([source.kind, source.height, source.front.hanging.how, source.front.hanging.turn], ['floats', 3, 'added', 5]);
  assert.deepEqual(source.front.hanging.parts.map(q => q.at), [[3, 4], [8, 4]]);
  assert.deepEqual(lost, []);
});

test('a see-through color is solid, and one that can’t be seen at all isn’t there', () => {
  const { source, lost } = same(plain(['KKKK', 'KhhK', 'KzzK', 'KKKK'], { K: '#208040', h: '#30c0c080', z: '#30c0c000' }));
  assert.deepEqual([source.front.art, source.colors, lost], [['AAAA', 'ABBA', 'A..A', 'AAAA'], { A: '#208040', B: '#30c0c0' }, ['seeThrough']]);
});

test('a tiny one gets empty squares round it, one that is too large can’t be copied', () => {
  const { source } = same(plain(['KKKK', 'KggK'], K));
  assert.deepEqual(source.front.art, ['AAAA', 'ABBA', '....', '....']);
  assert.deepEqual(copyOf(plain(['KKK', 'KgK', 'KKK'], K)).source.front.art, ['AAAA', 'ABBA', 'AAAA', '....']);   // (the engine draws nothing narrower than 4)
  assert.equal(copyOf(plain(block(47, 20), K, { behind: [[-2, 3, ['cc']]] })), null);
  assert.ok(copyOf(plain(block(46, 20), K, { behind: [[-2, 3, ['cc']]] })));
  assert.equal(copyOf({ id: 'test', name: 'Test', body: { kind: 'block', eyes: { style: 'notch' } } }), null);
});

test('with more colors than a drawing can have the rarest ones take the nearest', () => {
  const letters = Array.from({ length: 70 }, (_, i) => String.fromCharCode(0x100 + i)), hex = i => `#${[40 + (i % 10) * 20, 40 + Math.floor(i / 10) * 25, 90].map(v => v.toString(16).padStart(2, '0')).join('')}`;
  const palette = { ...Object.fromEntries(letters.map((ch, i) => [ch, hex(i)])), K: '#101010' }, art = [...block(14, 20), ...Array.from({ length: 5 }, (_, r) => letters.slice(14 * r, 14 * r + 14).join(''))];
  const { source } = copyOf(plain(art, palette));
  assert.equal(Object.keys(source.colors).length, 64);
  assert.ok(Object.values(source.colors).includes('#101010'));
  assert.ok(source.front.art.every(row => !row.includes('.')));
});

test('one that is firm stays firm, and one that faces a way has the drawing that it shows', () => {
  const size = [6, 6, 0], firm = Object.fromEntries(['normal', 'squash', 'stretch', 'tall', 'side', 'sideSquash', 'lean', 'lie', 'sideLie'].map(shape => [shape, size]));
  assert.equal(copyOf(plain(block(6, 6), K, {}, { shapes: firm })).source.firm, true);
  const { source } = same(plain([...block(6, 5), 'KKKKgg'], K, { faces: 'right', side: { art: block(6, 6, 'g') } }));
  assert.deepEqual([source.faces, source.side, source.front.art.at(-1)], ['right', undefined, 'AAAABB']);
});

test('Clawd, a block without a drawing, has a copy that was drawn by hand', { skip: !!only }, () => {
  const { source } = copyOf(read('companions/clawd/design.json'));
  assert.deepEqual(source, cleanSource(read('tools/maker/clawd.json')));
});
