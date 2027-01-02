// When a picture of a recorded move begins (maker/record-cut.js), on films made here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINE, SMALL, STEP, cutInto, prepare } from '../maker/record-cut.js';

const COLORS = ['#202020', '#40a060', '#c04040', '#4060d0'], BODY = 1, FLOW = 2, THING = 3;
const box = (left, up, wide, high, n) => ({ left, up, wide, squares: new Uint16Array(wide * high).fill(n) });
const stands = more => ({ at: [0, 0], turn: 0, about: [0, 0], size: 1, stretch: [1, 1], view: 'front', left: false, sits: false, eyes: 'center', shut: false, usual: true, drawing: 0, joints: {}, parts: {}, off: [], covered: 0, scene: 0, ...more });
// A film of `n` moments, each by at(i), with these drawings and scenes beside the usual ones.
const film = (n, at, { drawings = [], scenes = [] } = {}) => prepare({ steps: Array.from({ length: n }, (_, i) => stands(at(i))), drawings: [box(-4, 8, 8, 8, BODY), ...drawings], scenes: [{ left: 0, up: 0, wide: 0, squares: new Uint16Array() }, ...scenes], colors: COLORS });
const lengths = list => list.map(({ ms }) => Math.round(ms / STEP));
const sum = list => list.reduce((n, { ms }) => n + ms, 0);

test('a movement is cut where it turns round and where it ends, and goes evenly in between', () => {
  const { pictures, around, ms } = cutInto(film(75, i => ({ at: [i < 30 ? i : Math.max(0, 60 - i), 0] })), FINE);
  assert.deepEqual(lengths(pictures), [30, 30, 15]);
  assert.deepEqual(pictures.map(({ glides }) => glides), [true, true, false]);
  assert.deepEqual(pictures.map(({ self }) => self.at[0]), [0, 30, 0]);
  assert.equal(ms, 2500);
  assert.deepEqual(around, [{ ms: 2500, show: null }]);
});

test('a joint that swings is cut at both ends of its swing, by about as much as it goes', () => {
  const { pictures } = cutInto(film(120, i => ({ joints: { armL: Math.sin(i * Math.PI / 20) * 0.9 } })), FINE);
  const ends = pictures.slice(1, -1).map(({ self }) => Math.abs(self.joints.armL ?? 0));
  assert.ok(pictures.length >= 7 && pictures.length <= 20, `${pictures.length}`);
  assert.ok(ends.filter(n => n > 0.6).length >= ends.length / 2);
});

test('a part that moves by itself is a movement like any other: an arm held higher, the end of a tail, something in a hand', () => {
  const up = i => i >= 10 && i < 20, kinds = { 'an arm four squares higher': i => ({ parts: up(i) ? { armR: { at: [0, 4] } } : {} }), 'an arm further out': i => ({ parts: up(i) ? { armL: { at: [-2, 0] } } : {} }),
    'the end of a tail': i => ({ joints: up(i) ? { tail2: 0.6 } : {} }), 'what it holds besides': i => ({ joints: up(i) ? { itemL: -0.5 } : {} }), 'a second head': i => ({ joints: up(i) ? { head1: 0.4 } : {} }) };
  for (const [name, at] of Object.entries(kinds)) {
    const { pictures } = cutInto(film(30, at), FINE), { parts, joints } = at(10), middle = pictures.filter(({ self }) => Object.keys(self.parts).length || Object.keys(self.joints).length);
    assert.deepEqual(lengths(pictures), [10, 10, 10], name);
    assert.deepEqual(middle.map(({ self }) => [self.parts, self.joints]), [[parts ?? {}, joints ?? {}]], name);
  }
  // Slowly up and down again it goes evenly, and each picture has where the arm is when it begins.
  const { pictures } = cutInto(film(60, i => ({ parts: { armR: { at: [0, i < 30 ? i / 5 : 12 - i / 5], front: true } } })), FINE);
  const ups = pictures.map(({ self }) => self.parts.armR.at[1]);
  assert.ok(ups[0] === 0 && Math.abs(ups[1] - 6) < 0.7 && pictures.length <= 3 && pictures[0].glides && pictures[1].glides, `${ups}`);
  assert.ok(pictures.every(({ self }) => self.parts.armR.front));
});

test('another drawing begins a picture; one that is only there for a moment doesn\'t', () => {
  const other = { drawings: [box(-5, 7, 10, 7, BODY)] };
  assert.deepEqual(lengths(cutInto(film(40, i => (i >= 10 && i < 20 ? { usual: false, drawing: 1, joints: undefined } : {}), other), FINE).pictures), [10, 10, 20]);
  assert.deepEqual(lengths(cutInto(film(40, i => (i === 10 ? { usual: false, drawing: 1, joints: undefined } : {}), other), FINE).pictures), [40]);
  assert.deepEqual(lengths(cutInto(film(40, i => (i >= 10 && i < 14 ? { shut: true } : {})), FINE).pictures), [10, 4, 26]);
});

// Something in its own color that gets wider with every second moment, in its place.
const flow = { scenes: Array.from({ length: 8 }, (_, i) => box(-4 - i, 3, 8 + 2 * i, 3, BODY)) };
test('where it isn\'t drawn itself everything that looks different is a picture, and that is in its place', () => {
  const { pictures, around, shows } = cutInto(film(60, i => (i >= 10 && i < 42 ? { gone: true, scene: 1 + Math.floor((i - 10) / 4) } : {}), flow), FINE);
  assert.deepEqual(lengths(pictures), [10, 4, 4, 4, 4, 4, 4, 4, 4, 18]);
  assert.deepEqual(pictures.map(({ self, instead }) => (self ? 'self' : shows[instead].wide)), ['self', 8, 10, 12, 14, 16, 18, 20, 22, 'self']);
  assert.deepEqual(around, [{ ms: 2000, show: null }]);
});

test('a single square that comes and goes is no reason for a picture, and nothing of it is in one', () => {
  const thing = box(10, 6, 4, 4, THING), speck = { left: 10, up: 20, wide: 4, squares: new Uint16Array(4 * 18) };
  for (let r = 0; r < 4; r++) speck.squares.fill(THING, (14 + r) * 4, (15 + r) * 4);
  speck.squares[0] = FLOW;
  const { around, shows } = cutInto(film(40, i => ({ scene: 1 + (i >> 2) % 2 }), { scenes: [thing, speck] }), FINE);
  assert.deepEqual(lengths(around), [40]);
  assert.deepEqual([...shows[around[0].show].squares], Array(16).fill(THING));
});

test('several of about the same size that go about where it isn\'t are around it', () => {
  const four = at => { const all = new Uint16Array(40 * 4); for (let n = 0; n < 4; n++) for (let r = 0; r < 4; r++) all.fill(BODY, r * 40 + n * 9 + at, r * 40 + n * 9 + at + 4); return { left: -20, up: 4, wide: 40, squares: all }; };
  const { pictures, around } = cutInto(film(40, i => (i >= 10 && i < 30 ? { gone: true, scene: 1 + Math.floor((i - 10) / 5) } : {}), { scenes: [0, 1, 2, 3].map(four) }), FINE);
  assert.ok(pictures.every(({ instead }) => instead === null));
  assert.deepEqual(lengths(around), [10, 5, 5, 5, 5, 10]);
});

test('what was there before it went stays around it', () => {
  const both = { left: -4, up: 3, wide: 30, squares: new Uint16Array(90) };
  for (let r = 0; r < 3; r++) { both.squares.fill(BODY, r * 30, r * 30 + 8); both.squares.fill(BODY, r * 30 + 20, r * 30 + 30); }
  const { pictures, around, shows } = cutInto(film(30, i => (i >= 10 ? { gone: true, scene: 2 } : { scene: 1 }), { scenes: [box(16, 3, 10, 3, BODY), both] }), FINE);
  assert.equal(shows[pictures.at(-1).instead].wide, 8);
  assert.deepEqual(around.map(({ show }) => shows[show].wide), [10]);
});

// Anything that can come: all three last as long as the move, nothing is too short, and no list is too long.
test('the small cut has no more colors than a kept animation, the nearest ones are one, and the fine cut has them all', () => {
  const colors = Array.from({ length: 90 }, (_, i) => `#${[i * 2, 60, i % 2 ? 200 : 20].map(v => v.toString(16).padStart(2, '0')).join('')}`), squares = Uint16Array.from({ length: 180 }, (_, i) => i % 90 + 1);
  const ready = prepare({ steps: Array.from({ length: 30 }, () => ({ gone: true, scene: 0 })), drawings: [], scenes: [{ left: 0, up: 9, wide: 18, squares }], colors }), inks = ({ shows }) => new Set(shows.flatMap(one => [...one.squares])).size;
  const fine = cutInto(ready, FINE), small = cutInto(ready, SMALL);
  assert.deepEqual([inks(fine), fine.over, inks(small) <= 32, small.over], [90, 'colors', true, null]);
  const isBlue = n => colors[n - 1].endsWith('c8');
  assert.ok(small.shows[0].squares.every((n, i) => n && isBlue(n) === isBlue(squares[i])), 'what is far apart stays apart');
});

test('in other colors for a while it is another picture, and still stands as it stands', () => {
  const ready = film(40, i => ({ ...(i >= 10 && i < 30 && { colored: i < 20 ? 1 : 2 }) }), { drawings: [box(-4, 8, 8, 8, FLOW), box(-4, 8, 8, 8, THING)] }), { pictures, shows } = cutInto(ready, FINE);
  assert.deepEqual(lengths(pictures), [10, 10, 10, 10]);
  assert.deepEqual(pictures.map(({ self }) => (self.colored === undefined ? null : shows[self.colored].squares[0])), [null, FLOW, THING, null]);
  assert.ok(pictures.every(({ self }) => self.usual && shows[self.drawing].squares[0] === BODY));
});

test('below the floor, where nothing of it is seen, it is one picture whatever it does there', () => {
  const ready = film(60, i => (i < 10 ? { at: [0, -i] } : i < 40 ? { at: [0, -12 - 3 * Math.sin(i)], shut: i % 7 === 0, hidden: true } : { at: [0, Math.min(0, i - 50)] })), { pictures } = cutInto(ready, FINE);
  assert.deepEqual(lengths(pictures), [10, 30, 10, 10]);
  assert.deepEqual(pictures.map(({ self, glides }) => [!!self.hidden, glides]), [[false, true], [true, false], [false, true], [false, false]]);
});

test('hundreds of made-up films keep to the limits', () => {
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = n => Math.floor(chance() * n);
  const drawings = Array.from({ length: 40 }, () => box(-pick(6), 4 + pick(8), 4 + pick(9), 3 + pick(3), 1 + pick(4))), scenes = Array.from({ length: 40 }, () => box(pick(30) - 15, 3 + pick(20), 1 + pick(9), 1 + pick(3), 1 + pick(4)));
  for (let n = 0; n < 200; n++) {
    let now = {}, x = 0, by = 0;
    const calm = chance() * 0.5, long = n < 3 ? n + 1 : 1 + pick(n % 10 ? 300 : 900);
    const ready = film(long, () => {
      if (chance() > calm) { by = pick(5) - 2; now = [{}, { gone: true, scene: 1 + pick(40) }, { usual: false, drawing: 1 + pick(40), joints: undefined }, { scene: 1 + pick(40) }, { view: 'side', left: chance() > 0.5 }, { joints: { armR: chance() * 3, tail2: chance() } }, { parts: { armR: { at: [pick(5) - 2, pick(5)] }, leg0: { front: true } } }][pick(7)]; }
      x += by;
      return { at: [x, 0], ...now };
    }, { drawings, scenes });
    for (const limits of [FINE, SMALL]) {
      const { ms, pictures, around, shows, over } = cutInto(ready, limits), seen = new Set(pictures.flatMap(({ self, instead }) => (self ? self.usual ? [] : [self.drawing] : instead === null ? [] : [instead])));
      assert.equal(ms, Math.min(limits.ms ?? Infinity, Math.round(long * STEP)));
      for (const list of [pictures, around]) {
        assert.equal(sum(list), ms);
        assert.ok(list.length <= limits.pictures, `${n}: ${list.length}`);
        if (long > 2) assert.ok(list.every(one => one.ms >= 80), `${n}: ${list.map(one => one.ms)}`);
      }
      assert.ok(seen.size <= (limits.shows ?? Infinity) && new Set(around.map(({ show }) => show)).size <= (limits.shows ?? Infinity) + 1);
      assert.ok(pictures.every(({ self, instead }) => (self ? shows[self.drawing] : instead === null || shows[instead])));
      if (limits === SMALL) assert.ok(!['steps', 'pictures', 'time'].includes(over), over);
    }
  }
});

test('the mark is the same for the same film, and another one for a square, a length or a place', () => {
  const mark = (at, more) => cutInto(film(40, at, more), FINE).mark, walks = i => ({ at: [i / 2, 0] }), other = [box(10, 6, 4, 4, THING)], first = mark(i => ({ ...walks(i), scene: i > 20 ? 1 : 0 }), { scenes: other });
  assert.equal(mark(i => ({ ...walks(i), scene: i > 20 ? 1 : 0 }), { scenes: other }), first);
  const changed = [mark(i => ({ ...walks(i), scene: i > 24 ? 1 : 0 }), { scenes: other }), mark(i => ({ at: [i / 2, 1], scene: i > 20 ? 1 : 0 }), { scenes: other }), mark(i => ({ ...walks(i), scene: i > 20 ? 1 : 0 }), { scenes: [box(10, 6, 4, 4, FLOW)] })];
  assert.equal(new Set([first, ...changed]).size, 4);
  // Its first half is only about how it stands: lengths and pictures of what is around it don't change that, its last digits neither.
  const half = one => one.split('.')[0];
  assert.deepEqual(changed.map(one => half(one) === half(first)), [true, false, true]);
  assert.equal(mark(i => ({ at: [i / 2 + 1e-12, 0], scene: i > 20 ? 1 : 0 }), { scenes: other }), first);
});
