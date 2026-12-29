// Where a window that moves is taken to be, with what is on it (../app/ahead.js), and how far from its place on the window whoever stands on it is
// seen while somebody drags that by hand.   node --test desktop/tests/ahead.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAhead, LAG, SETTLES, STOPS } from '../app/ahead.js';
import { env } from '../../engine/core.js';
import * as engineWorld from '../../engine/world.js';
import { createField, setBottom, sync } from '../../engine/weather/field.js';
import { SNOW_WEATHER } from '../../engine/weather/snow.js';
import { edgesOf } from '../../tools/lib/cut-edges.mjs';

const W = 1500, LOOK = 1000 / 60;
const win = (l, t, r, b, id = 'win:1') => ({ id, z: 2, l, t, r, b });
const top = ({ id, l, t, r }, more = {}) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: Math.max(0, l + 4), x2: Math.min(W, r - 4), y: t, weight: 2, ...more });
const world = (windows, surfaces = windows.map(w => top(w))) => ({ viewport: { width: W, height: 900 }, surfaces, occluders: windows });
const box = ({ l, t, r, b }) => [l, t, r, b].map(v => Math.round(v * 100) / 100);
// One window as the app tells it: only as much of it as is on the screen, and where its top edge begins and ends when that is off it.
const onScreen = (l, t, r, b) => world([{ ...win(l, t, r, b), l: Math.max(0, l), r: Math.min(W, r) }], [top(win(l, t, r, b), { ...(l < -4 && { from: l + 4 }), ...(r - 4 > W && { to: r - 4 }) })]);
// What it says of worlds told at these times, each [ms, world].
const told = (...worlds) => { const ahead = createAhead(() => 4); let is; for (const [at, w] of worlds) is = ahead(w, at); return is; };

test('a window that moves is as much further on as it goes in that time, with its edge, and says all that it covers on the way', () => {
  const { world: w, again } = told([1000, world([win(100, 100, 400, 300)])], [1020, world([win(120, 80, 420, 280)])]), far = 20 * LAG / 20;
  assert.deepEqual(box(w.occluders[0]), [120 + far, 80 - far, 420 + far, 280 - far]);
  assert.deepEqual([box(w.occluders[0].ahead), w.occluders[0].ahead.id, w.occluders[0].ahead.z], [[120, 80 - far, 420 + far, 280], 'win:1', 2]);
  assert.deepEqual([w.surfaces[0].x1, w.surfaces[0].x2, w.surfaces[0].y, w.surfaces[0].told], [124 + far, 416 + far, 80 - far, 80]);
  assert.equal(again, SETTLES);
});

test('a moving window that loses its places still covers the whole distance', () => {
  const before = win(100, 100, 400, 300), next = { ...win(120, 100, 420, 300), walkable: false };
  const { world: w } = told([1000, world([before])], [1020, world([next], [])]);
  assert.deepEqual(w.surfaces, []);
  assert.equal(w.occluders[0].walkable, false);
  assert.deepEqual(box(w.occluders[0].ahead), [120, 100, 420 + LAG, 300]);
});

test('the window that is dragged says where it really is and when it was seen there, not where we put it, and no other one does', () => {
  const ahead = createAhead(() => 4), other = win(900, 300, 1200, 600, 'win:2'), looks = w => w.occluders.map(o => o.look);
  const look = (at, x, y) => ({ id: 'win:1', at, x, y, w: 300, h: 200 }), dragged = (l, t, at) => ({ ...world([win(l, t, l + 300, t + 200), other]), look: look(at, l, t) });
  assert.deepEqual(looks(ahead(dragged(100, 100, 5000), 1000).world), [look(5000, 100, 100), undefined]);
  const next = dragged(120, 80, 5020), { world: there } = ahead(next, 1020);
  assert.ok(there.occluders[0].l > 120, 'it is drawn further on');
  assert.deepEqual(looks(there), [look(5020, 120, 80), undefined]);
  // The same world once more, when it stands still: that is no new look.
  assert.deepEqual(looks(ahead(next, 1020 + SETTLES + 1).world), [look(5020, 120, 80), undefined]);
  assert.deepEqual(looks(ahead(next, 1020 + STOPS + 1).world), [look(5020, 120, 80), undefined]);
  // Let go of, nothing is said of it any more, and the world is the one that came.
  const free = world([win(120, 80, 420, 280), other]), { world: is } = ahead(free, 1300);
  assert.equal(is, free);
  assert.deepEqual(looks(is), [undefined, undefined]);
  // One that isn't on this screen is nobody's here.
  assert.deepEqual(looks(ahead({ ...free, look: { ...look(5400, 2000, 80), id: 'win:3' } }, 1400).world), [undefined, undefined]);
});

test('one that is made wider goes on that side only, and so does its edge', () => {
  const { world: w } = told([1000, world([win(100, 100, 400, 300)])], [1020, world([win(100, 100, 420, 300)])]);
  assert.deepEqual([box(w.occluders[0]), w.surfaces[0].x1, w.surfaces[0].x2], [[100, 100, 420 + LAG, 300], 104, 416 + LAG]);
});

test('one that is half a pixel wider than whole ones, as on a Mac, stays as wide on its way as it is told to be', () => {
  for (const pace of [90, 150, 400]) {
    const ahead = createAhead(() => 2), wide = new Set();
    let moves = 0;
    for (let k = 0; k < 90; k++) {
      const l = 100 + pace * k / 60, now = win(Math.round(l), 100, Math.round(l + 600.5), 500), { occluders: [is] } = ahead(world([now]), 1000 + k * LOOK).world;
      wide.add(Math.round((is.r - is.l - (now.r - now.l)) * 100) / 100); moves += is.l > now.l;
    }
    assert.deepEqual([[...wide], moves > 60], [[0], true], `${pace} px a second`);
  }
});

test('what is inside a window goes along with it', () => {
  const inside = l => [{ id: 'line', ownerId: 'win:1', kind: 'text', x1: l + 50, x2: l + 200, y: 160, scale: 3, room: 30 },
    { id: 'search', ownerId: 'win:1', kind: 'pill', x1: l + 14, x2: l + 90, y: 147, pill: { l: l + 10, t: 130, r: l + 94, b: 150 } }];
  const at = l => world([win(l, 100, l + 300, 300)], [top(win(l, 100, l + 300, 300)), ...inside(l)]);
  const { world: w } = told([1000, at(100)], [1020, at(120)]);
  assert.deepEqual(w.surfaces, [top(win(120 + LAG, 100, 420 + LAG, 300)), ...inside(120 + LAG)].map((s, i) => ({ ...s, from: undefined, to: undefined, ...(i === 0 && { x2: 416 + LAG }) })));
});

test('an edge in pieces: its own ends go, those at a camera notch and at the sides of the screen stay', () => {
  // The notch is from 700 to 800, the window begins off the left side.
  const at = l => world([win(l, 50, l + 900, 300)], [
    { id: 'win:1:top', ownerId: 'win:1', kind: 'edge', x1: 0, x2: 700, y: 50, from: l + 4, inside: true },
    { id: 'win:1:1:top', ownerId: 'win:1', kind: 'edge', x1: 700, x2: 800, y: 50, from: l + 4, edge: 'win:1:top', room: 18 },
    { id: 'win:1:2:top', ownerId: 'win:1', kind: 'edge', x1: 800, x2: l + 896, y: 50, from: l + 4, edge: 'win:1:top', inside: true }]);
  const { world: w } = told([1000, at(-60)], [1020, at(-50)]);
  assert.deepEqual(w.surfaces.map(s => [s.x1, s.x2, s.from]), [[0, 700, -46 + LAG / 2], [700, 800, -46 + LAG / 2], [800, 846 + LAG / 2, -46 + LAG / 2]]);
  // Its beginning comes onto the screen, and its end goes to the notch.
  const { world: on } = told([1000, at(-40)], [1020, at(-10)]);
  assert.deepEqual([on.surfaces[0].x1, on.surfaces[0].from], [-6 + 1.5 * LAG, undefined]);
  const { world: off } = told([1000, at(-60)], [1020, at(-90)]);
  assert.deepEqual(off.surfaces.map(s => s.id), ['win:1:top', 'win:1:1:top'], 'nothing is left on the other side of it');
});

test('an edge whose end goes past the notch ends there on the piece before it', () => {
  const at = r => world([win(100, 50, r, 300)], [
    { id: 'win:1:top', ownerId: 'win:1', kind: 'edge', x1: 104, x2: 700, y: 50, inside: true },
    { id: 'win:1:1:top', ownerId: 'win:1', kind: 'edge', x1: 800, x2: r - 4, y: 50, from: 104, edge: 'win:1:top', inside: true }]);
  for (const [first, second, ends] of [[840, 830, [[104, 700], [800, 826 - LAG / 2]]], [820, 810, [[104, 700]]], [900, 810, [[104, 806 - 4.5 * LAG]]]]) {
    const { world: w } = told([1000, at(first)], [1020, at(second)]);
    assert.deepEqual(w.surfaces.map(s => [s.x1, s.x2]), ends, `from ${first} to ${second}`);
  }
});

test('the snow on a window keeps its place while that is dragged along under a camera notch and out over the sides', () => {
  const NOTCH = [660, 33, 850], WIDE = 1512, HIGH = 900, S = 5;
  for (const [l, r] of [[300, 1300], [300, 800], [60, 1460]]) for (const pace of [-22, -14, -8, 8, 14, 22]) {
    const ahead = createAhead(() => 2), at = x => ({ viewport: { width: WIDE, height: HIGH, dpr: 2 }, ceiling: 33, floor: { x1: 0, x2: WIDE, y: HIGH - 6, z: 2, weight: 1.2 },
      surfaces: edgesOf({ id: 'win:a', l: l + x, t: 200, r: r + x }, { W: WIDE, notch: NOTCH }), occluders: [{ id: 'win:a', z: 1, l: Math.max(0, l + x), t: 200, r: Math.min(WIDE, r + x), b: 700 }] });
    let snap = at(0), now = 100;
    Object.assign(env, { S, W: WIDE, H: HIGH });
    engineWorld.initWorld({ snapshot: () => snap });
    const field = createField(SNOW_WEATHER, S, WIDE, HIGH, Date.UTC(2026, 11, 22));
    setBottom(field, true);
    sync(field, engineWorld, now, false);
    // Where the heap's columns begin, from where the window's edge does.
    const place = () => { const heap = field.heaps.get('win:a'), [first] = snap.surfaces.filter(s => s.ownerId === 'win:a').sort((a, b) => a.x1 - b.x1); return heap.x0 - heap.first * S - (first.from ?? first.x1); };
    const from = place();
    for (let x = pace; Math.abs(x) < 1500; x += pace) {
      snap = ahead(at(x), now += 16).world;
      if (!snap.surfaces.some(s => s.ownerId === 'win:a')) break;
      engineWorld.refreshWorld();
      sync(field, engineWorld, now, false);
      assert.ok(Math.abs(place() - from) <= 1, `${l} to ${r}, ${pace} px a look, at ${x}: ${place() - from} px off its place`);
    }
  }
});

test('where it goes out over a side of the screen its edge ends there, and says how far it goes on', () => {
  const right = told([1000, world([win(1150, 100, 1450, 300)])], [1020, world([win(1180, 100, 1480, 300)])]).world.surfaces[0], far = 1.5 * LAG;
  assert.deepEqual([right.x1, right.x2, right.from, right.to], [1184 + far, W, undefined, 1476 + far]);
  const left = told([1000, world([win(50, 100, 350, 300)])], [1020, world([win(20, 100, 320, 300)])]).world.surfaces[0];
  assert.deepEqual([left.x1, left.x2, left.from, left.to], [0, 316 - far, 24 - far, undefined]);
});

test('dragged out over a side of the screen and back it is as far ahead all the way, and its edge as long as it is', () => {
  const ends = ({ x1, x2, from = x1, to = x2 }) => [from, to];
  for (const [side, start, pace] of [['left', 150, -10], ['right', W - 750, 10]]) {
    const ahead = createAhead(() => 4);
    let l = start, now = 1000;
    for (const goes of [pace, -pace]) for (let k = 0; k < 40; k++) {
      const { occluders: [w], surfaces: [edge] } = ahead(onScreen(l += goes, 100, l + 600, 400), now += 20).world, far = k ? goes * LAG / 20 : null, what = `${side}, ${goes < 0 ? 'to the left' : 'to the right'}, ${l}`;
      const [from, to] = ends(edge);
      assert.ok(Math.abs(to - from - 592) < 0.5, `${what}: its edge goes from ${from} to ${to}`);
      if (far !== null) assert.deepEqual([from, box(w)], [l + 4 + far, box({ l: Math.max(0, l + far), t: 100, r: Math.min(W, l + 600 + far), b: 400 })], what);
    }
  }
});

test('beside a window that fills the screen, the first other one doesn\'t move that', () => {
  const full = win(0, 0, W, 900, 'win:2'), ahead = createAhead(() => 4), last = world([full, win(500, 200, 900, 400)]);
  ahead(world([full]), 1000);
  assert.deepEqual(ahead(last, 1020), { world: last, again: null });
});

test('one that stands still, or another one that moves beside it, goes nowhere', () => {
  const other = win(700, 100, 900, 300, 'win:2'), ahead = createAhead(() => 4);
  ahead(world([win(100, 100, 400, 300), other]), 1000);
  const { world: w } = ahead(world([win(120, 100, 420, 300), other]), 1016);
  assert.ok(w.occluders[0].ahead); assert.equal(w.occluders[1], other); assert.equal(w.surfaces[1].x1, 704);
  // Without another move it is where it was told to be, and after a while nothing more is said of it.
  const still = world([win(120, 100, 420, 300), other]), { world: soon, again } = ahead(still, 1016 + SETTLES);
  assert.deepEqual([box(soon.occluders[0]), soon.surfaces[0].x1, !!soon.occluders[0].ahead, again], [[120, 100, 420, 300], 124, true, STOPS - SETTLES]);
  assert.deepEqual(ahead(still, 1016 + STOPS), { world: still, again: null });
});

test('told again for something else while one moves, it is still on its way', () => {
  const ahead = createAhead(() => 4), at = l => world([win(l, 100, l + 300, 300)]);
  ahead(at(100), 1000);
  const first = ahead(at(120), 1020), then = ahead(at(120), 1025);
  assert.deepEqual([then.world, then.again], [first.world, SETTLES - 5]);
  assert.equal(ahead(at(140), 1040).world.surfaces[0].x1, 144 + LAG, 'at its pace since it last moved');
});

test('a move after a pause didn\'t take the pause, two at once are no jump, and one that jumps goes nowhere from there', () => {
  const ahead = createAhead(() => 4), further = (l, now) => ahead(world([win(l, 100, l + 300, 300)]), now).world.occluders[0].l - l;
  further(100, 1000);
  assert.equal(further(120, 9000), Math.round(4 * 20 * LAG / 50) / 4);
  assert.equal(further(130, 9000.5), Math.round(4 * 10 * LAG / LOOK) / 4);
  assert.equal(further(300, 9020), 0);
  assert.equal(further(280, 9040), -LAG);
});

test('one that jumped goes nowhere, neither then nor told again, and goes on from there as soon as it moves', () => {
  // Further than it can be dragged from one look to the next, or suddenly as large as the screen, however large it was before.
  for (const [from, ...jumps] of [[[110, 100, 410, 300], [271, 100, 571, 300], [110, 100, 410, 300], [0, 0, W, 900], [100, 100, 400, 300]], [[100, 60, W - 100, 860], [0, 0, W, 900]]]) {
    const pace = 20, ahead = createAhead(() => 4), its = (...at) => { const { occluders: [w], surfaces: [edge] } = ahead(onScreen(...at), now += 20).world; return [w.ahead, w.l - Math.max(0, at[0]), edge.told]; };
    let now = 1000;
    its(from[0] - 10, ...from.slice(1)); its(...from);
    for (const at of jumps) for (const which of ['then', 'told again']) assert.deepEqual(its(...at), [undefined, 0, undefined], `${at}, ${which}`);
    // At its pace since it last moved, whatever it did before that.
    const [l, t, r, b] = jumps.at(-1), goes = pace * LAG / 40, [all, further] = its(l + pace, t, r + pace, b);
    assert.equal(further, goes);
    assert.deepEqual(box(all), [l + pace, t, Math.min(W, r + pace + goes), b]);
  }
});

test('a bar that slides in is where it is told to be', () => {
  const bar = t => world([win(300, t, 900, 900, 'dock')], [{ ...top(win(300, t, 900, 900, 'dock')), kind: 'bar' }]), last = bar(850);
  assert.deepEqual(told([1000, bar(880)], [1050, last]), { world: last, again: null });
});

// ---------- drags ----------
// A window is at at(ms). The app looks at it 60 times a second and tells of a move a little later, and what the page draws then is on the screen LAG after
// the look, by 2 ms more or less. How far from their place on the window somebody on it is seen in each picture while it moves (`now`), and how far they
// would be if they went by where it was told to be (`before`): the average, the most, and what changes from one picture to
// the next, on average (`each`) and at most (`shakes`). `down`: how far down it is as well; `still`: also while it hardly moves.
function dragged(at, { from = -100, to, down = () => 0, still = false }) {
  const ahead = createAhead(() => 2), off = { before: [], now: [] };
  let seed = 11, was = null, last = null, due = Infinity, there = null;
  const some = most => { seed = seed * 48271 % 2147483647; return seed / 2147483647 * most; };
  for (let look = from; look < to; look += LOOK) {
    const l = Math.round(at(look)), t = Math.round(down(look)), heard = look + some(3), picture = look + LAG - 2 + some(4);
    if (`${l},${t}` !== was || heard >= due) { last = { viewport: { width: 9000, height: 9000 }, surfaces: [], occluders: [win(3000 + l, 100 + t, 3300 + l, 300 + t)] }; const { world: w, again } = ahead(last, heard); there = w.occluders[0].l - 3000; due = again === null ? Infinity : heard + again; was = `${l},${t}`; }
    if (!still && Math.abs(at(picture + 20) - at(picture - 70)) <= 1) continue;
    const real = Math.round(at(picture)); off.before.push(l - real); off.now.push(there - real);
  }
  const sum = list => ({ mean: list.reduce((all, v) => all + Math.abs(v), 0) / list.length, most: Math.max(...list.map(Math.abs)), each: list.reduce((all, v, i) => all + (i && Math.abs(v - list[i - 1])), 0) / list.length, shakes: Math.max(...list.slice(8, -8).map((v, i) => Math.abs(v - list[i + 7]))) });
  return { before: sum(off.before), now: sum(off.now) };
}
const during = (ms, pace) => t => pace * Math.min(ms, Math.max(0, t)) / 1000;
const sideToSide = (wide, times) => t => wide / 2 * Math.sin(Math.max(0, t) / 1000 * times * 2 * Math.PI);

test('dragged on at one pace they are on their place, and slowly nothing trembles', () => {
  for (const [pace, trails, now] of [[40, 1.1, 0.7], [90, 2.3, 0.9], [150, 4, 1.2], [600, 16, 3]]) {
    const is = dragged(during(3000, pace), { to: 3300 });
    assert.ok(is.before.mean > trails && is.now.mean < now, `${pace} px a second: ${JSON.stringify(is)}`);
    // (A window goes by whole pixels: seen from it, whoever trails goes to and fro by one or two of them as well.)
    if (pace < 100) assert.ok(is.now.shakes < is.before.shakes + 1, `${pace} px a second: ${JSON.stringify(is)}`);
  }
});

test('held nearly still by a hand that shakes a little, they shake no more than the window, and on a slow way up or across no more than on one straight ahead', () => {
  const hand = (pace, far) => t => (t < 0 ? 0 : pace * t / 1000 + far * Math.sin(t * 9 * 2 * Math.PI / 1000));
  for (const [pace, far] of [[0, 0.7], [0, 1], [0, 1.4], [10, 1], [10, 1.4]]) {
    const { before, now } = dragged(hand(pace, far), { to: 5000, still: true });
    assert.ok(now.mean < before.mean + 0.2 && now.each < before.each * 1.2, `${far} px, ${pace} px a second: ${JSON.stringify({ before, now })}`);
  }
  for (const down of [100, 300]) {
    const { before, now } = dragged(during(3000, 40), { to: 3300, down: during(3000, down) });
    assert.ok(now.mean < 0.7 && now.each < before.each * 1.2, `40 px a second, and ${down} down: ${JSON.stringify({ before, now })}`);
  }
});

test('dragged fast from side to side they are less than a third as far off, and half when it turns five times a second', () => {
  for (const [wide, times, share] of [[600, 1.2, 0.3], [300, 1.5, 0.3], [400, 2.5, 0.5]]) {
    const is = dragged(sideToSide(wide, times), { from: 0, to: 4000 });
    assert.ok(is.now.mean < is.before.mean * share, `${wide} px, ${times} times: ${JSON.stringify(is)}`);
  }
});

test('stopped all at once they are never further off than they were on the way without it, and put down slowly hardly at all', () => {
  const sudden = dragged(during(500, 1500), { to: 900 });
  assert.ok(sudden.now.most <= sudden.before.most + 1 && sudden.now.mean < sudden.before.mean / 3, JSON.stringify(sudden));
  const slows = t => (t < 0 ? 0 : t < 600 ? t : 600 + 150 * (1 - (1 - Math.min(1, (t - 600) / 300)) ** 2)), down = dragged(slows, { to: 1300 });
  assert.ok(down.now.mean < down.before.mean / 4, JSON.stringify(down));
});
