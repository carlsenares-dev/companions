// Under a dry sky no snow grows (engine/weather/hills.js, hold): where the snow of an edge goes is decided only while it snows. Windows come and go, move and get another size; what was covered is bare when it
// is uncovered, and stays so until it snows on it. node --test tools/weather-dry.test.mjs
//
// The measure in all of it: what was steep slides down, so a column can come to be as high as a side of its slope (`steep` a column) that begins at any other one, and no higher. Settled snow is nowhere steeper,
// so where no window left a steep side that is as high as it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lands, weather, field as snow, SNOW, forSeeds, between, oneOf, someWindows, beginning, SECOND, MINUTE, ASKED, S } from './lib/snow-lands.mjs';
import { slopesOf } from '../engine/weather/ends.js';

const { hills: { steep, still }, melting: { lies, melts }, windows: { hangs } } = SNOW, WIDE = { w: 1500, h: 700 }, AT = beginning(5), NEAR = 0.05, { rests: slope } = slopesOf(SNOW);
const A = [40, 200, 1240, 600], B = [400, 100, 700, 500], BOTH = { a: A, b: B }, ALONE = { a: A };
const sum = list => list.reduce((all, v) => all + v, 0);

// It has snowed for so long on these windows, and has been dry for `ms` since. (On a page whose snow is done with at once: nothing that falls off a window lands anywhere.)
function snowed(windows, { minutes = 5, ms = 0, at = AT, ...more } = {}) {
  const page = lands(windows, { ...WIDE, at, ...more });
  falls(page, minutes * MINUTE);
  return rests(page, ms);
}
function goes(page, ms, each, started) {
  for (let left = ms; left > 0; left -= each) { const step = Math.min(each, left); page.now += step; page.sync(); snow.advance(page.field, page.field.at + step, ASKED, started); }
  return page;
}
const falls = (page, ms) => { const from = page.field.at; for (let t = 0; t < ms; t += MINUTE) goes(page, Math.min(MINUTE, ms - t), 250, from + t); return page; };   // (asked for again every minute, so that it goes on as long as that)
const rests = (page, ms, each = 250) => goes(page, ms, each, 0);
// Other windows from now on; or in so many steps, a frame each, as somebody drags them: windows(share of the way).
const see = (page, windows) => { page.see(windows); page.now += 16; page.sync(); return page; };
const drags = (page, windows, steps = 30) => { for (let i = 1; i <= steps; i++) { see(page, windows(i / steps)); if (i % 15 === 0) snow.advance(page.field, page.field.at + 250, ASKED, 0); } return page; };
const shift = ([l, t, r, b], x, y = 0) => [l + x, t + y, r + x, b + y];

// How high it lies, by the numbers of the columns in the heap's pattern: they stay with the snow, whatever the window does.
const line = (page, id = 'a') => { const heap = page.heap(id); return new Map(Array.from({ length: heap.n }, (_, c) => [heap.first + c, heap.h[c] + heap.trod[c]])); };
// How much higher than what may slide there is it anywhere? [by how much, on which column]
function grown(now, before) {
  let most = [0, null];
  for (const [at, high] of now) {
    let may = 0;
    for (const [from, was] of before) may = Math.max(may, was - (steep + 0.01) * Math.abs(at - from));      // (what is steeper by less than that lies still)
    if (high - may > most[0]) most = [high - may, at];
  }
  return most;
}
const nothingGrew = (now, before, what, near = NEAR) => { const [by, at] = grown(now, before); assert.ok(by <= near, `${what}: ${by} units more on column ${at}`); };
const alike = (now, before, what, by = NEAR) => { for (const [at, high] of now) assert.ok(Math.abs(high - (before.get(at) ?? 0)) <= by, `${what}: ${high} on column ${at}, not ${before.get(at) ?? 0}`); };
const all = lines => sum([...lines.values()]);
const inside = (lines, from, to) => [...lines].filter(([at]) => at >= from && at < to).map(([, high]) => high);
// Which columns of `a` a window covers, by those numbers.
const under = ([l, , r]) => [Math.ceil((l - A[0] - 4) / S), Math.floor((r - A[0] - 4) / S)];

// Right after the shower, long after it, and when it begins to melt soon.
// (Right after it the last of it still settles; what is less than `still` from where it will lie may stay where it is.)
const WHEN = [['right after the shower', 3 * SECOND, still + NEAR], ['ten minutes after', 10 * MINUTE, NEAR], ['a minute before it melts', lies - MINUTE, NEAR]];
// From then on, at these moments: held against the same page, on which nobody touched a window. (That one melts as well.)
const LATER = [250, 5 * SECOND, MINUTE, 3 * MINUTE, 6 * MINUTE];
function later(pages, look) { let been = 0; for (const ms of LATER) { for (const page of pages) rests(page, ms - been); been = ms; look(ms); } }

for (const [when, ms, near] of WHEN) {
  test(`a window in front goes aside ${when}: what it covered is bare and stays bare`, () => {
    const [from, to] = under(B), [, , , bottom] = B;
    const ways = {
      'at once': page => see(page, { a: A, b: shift(B, 0, 0).map((v, i) => (i % 2 ? v : v + 900)) }),
      'by hand': page => drags(page, part => ({ a: A, b: shift(B, 700 * part, 60 * part) })),
      'closed': page => { see(page, ALONE); page.now += hangs; page.sync(); return page; },
      'made smaller': page => drags(page, part => ({ a: A, b: [B[0] + 150 * part, B[1], B[2] - 100 * part, bottom] })),
    };
    for (const [way, does] of Object.entries(ways)) {
      const page = snowed(BOTH, { ms }), twin = snowed(BOTH, { ms: ms + (way === 'by hand' || way === 'made smaller' ? 500 : 0) }), before = all(line(page));
      assert.ok(Math.max(...inside(line(page), from + 1, to - 1)) === 0 && before > 200, 'covered it is bare');
      does(page);
      later([page, twin], after => {
        const now = line(page), were = line(twin), sides = were.get(from - 1) ** 2 + were.get(to) ** 2;
        nothingGrew(now, were, `${way}, ${after} ms later`, near);
        if (page.field.at - AT < lies) assert.ok(Math.abs(all(now) - before) < 1e-6, `${way}: ${before} units, then ${all(now)}`);
        // (A steep side of h units slides down over h² / 2 steep of them at most.)
        assert.ok(sum(inside(now, from, to)) <= sides / steep + 2, `${way}, ${after} ms later: ${sum(inside(now, from, to))} units on it`);
        const mid = (from + to) / 2;
        assert.deepEqual(inside(now, mid - 10, mid + 10).filter(Boolean), [], `${way}: bare in the middle`);
      });
    }
  });

  test(`a window comes in front ${when} and goes again: no column moves for it, neither then nor after`, () => {
    const page = snowed(ALONE, { ms }), twin = snowed(ALONE, { ms });
    see(page, BOTH);
    later([page, twin], after => alike(line(page), line(twin), `covered for ${after} ms`, near));
    see(page, ALONE);
    later([page, twin], after => alike(line(page), line(twin), `uncovered for ${after} ms`, near));
  });

  test(`made wider or narrower ${when}, on either side: what was there stays, what is new is bare, and where it was cut off it slides down to the end`, () => {
    const [l, t, r, b] = A, sizes = { 'wider on the right': [l, t, r + 200, b], 'wider on the left': [l - 30, t, r, b], 'narrower on the right': [l, t, r - 400, b], 'narrower on the left': [l + 500, t, r, b], 'narrower on both': [l + 300, t, r - 300, b] };
    for (const [size, to] of Object.entries(sizes)) for (const slowly of [false, true]) {
      const page = snowed(ALONE, { ms }), twin = snowed(ALONE, { ms: ms + (slowly ? 1000 : 0) }), what = `${size}${slowly ? ', dragged' : ''}`;
      if (slowly) drags(page, part => ({ a: A.map((v, i) => Math.round(v + (to[i] - v) * part)) }), 60); else see(page, { a: to });
      // (Near a new end it only gets lower: tools/weather-ends.test.mjs. Further in than such a slope can go nothing changes.)
      const { first, n } = page.heap('a'), cut = [to[0] > l + S ? first : -Infinity, to[2] < r - S ? first + n - 1 : Infinity], far = at => Math.min(at - cut[0], cut[1] - at);
      later([page, twin], after => {
        const now = line(page), were = line(twin), which = `${what}, ${after} ms later`;
        alike(new Map([...now].filter(([at]) => far(at) >= slope.length)), were, which, near);
        for (const [at, high] of now) if (far(at) < slope.length) assert.ok(high <= were.get(at) + near && (after < 2 * SECOND || high <= slope[far(at)] + near), `${which}: ${high} on column ${at}, ${far(at)} from the end, before ${were.get(at)}`);
      });
      // And back again: what was cut off is gone, and beside it only slides what stands steeply now.
      const kept = line(page);
      see(page, ALONE); rests(page, 2 * MINUTE);
      nothingGrew(line(page), kept, `${what}, and back`);
    }
  });
}

test('put away and back again, on the same place or another, and pulled half off the page and back: nothing grows on it', () => {
  const others = { b: [1300, 300, 1450, 500] };
  for (const back of [A, shift(A, 60, 80), [A[0], A[1], A[2] - 300, A[3]], [A[0] + 90, A[1] + 40, A[2] + 200, A[3]]]) {
    const page = snowed({ a: A, ...others }, { ms: 10 * MINUTE }), before = line(page);
    see(page, {}); assert.ok(page.field.away.has('a'));
    rests(page, 2 * MINUTE);
    see(page, { a: back, ...others });
    for (const ms of [250, MINUTE, 4 * MINUTE]) { rests(page, ms); nothingGrew(line(page), before, `back at ${back} for ${ms} ms`); }
  }
  const page = snowed(ALONE, { ms: 10 * MINUTE });
  drags(page, part => ({ a: shift(A, -700 * part, 30 * part) }));
  const shook = line(page);
  assert.ok(all(shook) > 5);
  rests(page, MINUTE); nothingGrew(line(page), shook, 'half off the page');
  drags(page, part => ({ a: shift(A, -700 + 700 * part, 30) }));
  const left = line(page);
  assert.ok(all(left) < all(shook) + 1e-6);              // (shaken a second time there may be nothing left on it)
  rests(page, 5 * MINUTE); nothingGrew(line(page), left, 'and back');
});

// The number of the column that lies there now: the same snow has the same number.
const columnAt = (page, x, { first, x0 } = page.heap('a')) => first + Math.floor((x - x0) / S + 0.01);
test('dragged over a side of the screen, where its edge is cut off, and back: nothing grows, and what is on it stays where it is on it', () => {
  for (const x of [-700, 900]) for (const steps of [30, 1]) {
    const what = `${x} in ${steps}`, page = snowed(ALONE, { ms: 10 * MINUTE, cut: true }), had = page.heap('a').n, at = (x < 0 ? A[2] : A[0]) - Math.sign(x) * 200, one = columnAt(page, at);
    let before = line(page);
    for (const [way, there] of [['off', part => x * part], ['and back', part => x - x * part]]) {
      drags(page, part => ({ a: shift(A, there(part)) }), steps);
      const now = line(page);
      assert.ok(way === 'off' ? now.size < had : now.size === had, `${what}, ${way}: ${now.size} columns of ${had}`);
      // (Back again it was shaken twice; and off to the right only the low end of its snow shows, all of which comes off.)
      if (way === 'off' && x < 0) assert.ok(all(now) > 5, `${what}, ${way}: with snow on it`);
      assert.equal(columnAt(page, at + there(1)), one, `${what}, ${way}: the same snow in the same place on it`);
      for (const [c, high] of now) assert.ok(high <= (before.get(c) ?? 0) + NEAR, `${what}, ${way}: ${high} on column ${c}, not ${before.get(c) ?? 0}`);
      rests(page, 5 * MINUTE); nothingGrew(line(page), now, `${what}, ${way}, and left there`);
      before = line(page);
    }
  }
});

test('past the right side of the screen, made larger or smaller by its upper left corner: its snow stays where it is on the screen', () => {
  const out = [700, 200, 1900, 600];
  for (const [dx, dy] of [[-200, -60], [200, 60], [-200, 0], [200, 0]]) {
    const page = snowed({ a: out }, { ms: 10 * MINUTE, cut: true }), before = line(page), one = columnAt(page, 1200);
    see(page, { a: [out[0] + dx, out[1] + dy, out[2], out[3]] });
    const now = line(page);
    assert.equal(columnAt(page, 1200), one, `by ${dx}, ${dy}`);
    assert.ok(all(now) > 5);
    for (const [c, high] of now) assert.ok(high <= (before.get(c) ?? 0) + NEAR, `by ${dx}, ${dy}: ${high} on column ${c}, not ${before.get(c) ?? 0}`);
  }
});

// (As macOS's Stage Manager does it: whatever goes to the strip at the side is gone at once, and what comes from there appears small and grows to its size in half a second.)
const SMALL = [8, 300, 276, 522], BIG = [230, 120, 1270, 690];
const comes = (page, id, others = {}, to = BIG) => { let fell = 0; for (let i = 0; i <= 30; i++) { see(page, { ...others, [id]: SMALL.map((v, k) => Math.round(v + (to[k] - v) * i / 30)) }); fell += page.fell.splice(0).filter(({ y }) => y).length; if (i % 15 === 14) snow.advance(page.field, page.field.at + 250, ASKED, page.wet ? page.field.at : 0); } return fell; };
test('out of the strip at the side a window comes small and grows: all its snow is there again, nothing spreads and nothing falls off', () => {
  for (const [away, wait] of [[MINUTE, 0], [20 * MINUTE, 0], [MINUTE, 10 * MINUTE]]) {
    const page = snowed({ a: BIG }, { ms: 5 * MINUTE + wait }), twin = snowed({ a: BIG }, { ms: 5 * MINUTE + wait + away + 500 });
    see(page, {}); rests(page, away, SECOND);
    page.fell.length = 0;
    assert.equal(comes(page, 'a'), 0, 'nothing falls off');
    for (const [ms, more] of [[0, 0], [SECOND, SECOND], [5 * MINUTE, 5 * MINUTE - SECOND]]) { rests(page, more); rests(twin, more); alike(line(page), line(twin), `${ms} ms after it came back`); }
    // And from then on it is a window like any other: moved it shakes most of it off.
    see(page, { a: shift(BIG, 40, 0) }); assert.ok(all(line(page)) < 0.4 * all(line(twin)));
  }
  // Gone for longer than snow lies there is none.
  const page = snowed({ a: BIG }); see(page, {}); rests(page, lies + melts + MINUTE, 5 * SECOND); comes(page, 'a');
  assert.equal(all(line(page)), 0);
  // One that stays small has only what lies on so much of it, and nothing comes back when it is made larger later.
  const small = snowed({ a: BIG }, { ms: 5 * MINUTE }), had = line(small);
  see(small, {}); rests(small, MINUTE); see(small, { a: SMALL }); rests(small, SECOND);
  const kept = line(small); alike(kept, had, 'small');
  see(small, { a: BIG.map((v, i) => (i % 2 ? v : v - 222)) }); rests(small, MINUTE); nothingGrew(line(small), kept, 'and larger later');
});
test('gone once more for a frame on its way out of the strip, it still has all of its snow', () => {
  const others = { o: [20, 20, 200, 90], x: [1300, 30, 1480, 100] };
  for (const missing of [1, 3, 10, 25]) {
    const page = snowed({ a: BIG, ...others }, { ms: 5 * MINUTE }), had = all(line(page));
    see(page, { o: others.o }); rests(page, 20 * SECOND);
    for (let i = 0; i <= 30; i++) see(page, i === missing ? { o: others.o } : { o: others.o, a: SMALL.map((v, k) => Math.round(v + (BIG[k] - v) * i / 30)) });
    rests(page, 2 * SECOND);
    assert.ok(Math.abs(all(line(page)) - had) < 1 && !page.heap('a').whole, `missing in frame ${missing}: ${had} units, then ${all(line(page))}`);
  }
});
test('what happens in its snow while it grows stays so: nothing is there twice, and nothing is gone', () => {
  const page = snowed({ a: BIG }, { ms: 5 * MINUTE }), had = all(line(page)), size = part => SMALL.map((v, k) => Math.round(v + (BIG[k] - v) * part));
  see(page, {}); rests(page, MINUTE);
  see(page, { a: size(0) }); let heap = page.heap('a'), x = heap.x0 + 40 * S; const took = snow.take(page.field, heap, x, 5);
  assert.ok(took > 1, `${took} taken`); assert.ok(Math.abs(all(line(page)) + page.aside() - had + took) < 1e-6);
  see(page, { a: size(0.5) }); heap = page.heap('a'); const put = snow.put(page.field, heap, heap.x0 + 120 * S, 3, page.field.at);
  assert.ok(put > 1, `${put} put down`);
  // Smaller again on the way, too.
  for (const part of [0.6, 0.3, 0.7, 1]) { see(page, { a: size(part) }); assert.ok(Math.abs(all(line(page)) + page.aside() - (had - took + put)) < 1e-6, `at ${part}: ${all(line(page))} and ${page.aside()} set aside, not ${had - took + put}`); }
  assert.equal(page.aside(), 0); rests(page, 5 * MINUTE);
  assert.ok(Math.abs(all(line(page)) - (had - took + put)) < 1e-6 * had);
});
test('dragged on right after it came back it carries its snow for a second, and then it shakes it off like any other', () => {
  const page = snowed({ a: BIG }, { ms: 5 * MINUTE }), had = all(line(page));
  see(page, {}); rests(page, MINUTE); see(page, { a: BIG }); page.fell.length = 0;
  for (let i = 1; i <= 120; i++) {
    see(page, { a: shift(BIG, i, 0) });
    if (i === 50) { assert.equal(page.fell.length, 0); assert.ok(Math.abs(all(line(page)) - had) < 1e-6 * had, `${all(line(page))}, not ${had}`); }
  }
  assert.ok(all(line(page)) < 0.4 * had, `${all(line(page))} of ${had}`);
});
test('three windows that change places like that one after the other keep what each of them had', () => {
  const page = snowed({ a: BIG }, { minutes: 3 }), had = {};
  for (const [id, minutes] of [['b', 2], ['c', 1]]) { had[Object.keys(page.windows)[0]] = line(page, Object.keys(page.windows)[0]); see(page, {}); comes(page, id); falls(page, minutes * MINUTE); }
  rests(page, 5 * MINUTE); had.c = line(page, 'c'); assert.ok(all(had.b) > 50 && all(had.c) > 50);
  for (let turn = 0; turn < 2; turn++) for (const [id, other] of [['a', 'c'], ['b', 'a'], ['c', 'b']]) {
    // (The one that goes is gone in the same moment, or some frames after the other one came.)
    if (turn) { page.fell.length = 0; assert.equal(comes(page, id, { [other]: page.windows[other] }), 0); see(page, { [id]: BIG }); assert.ok(page.field.away.has(other), `${other} is put away`); } else comes(page, id);
    rests(page, 20 * SECOND);
    alike(line(page, id), had[id], `${id}, for the ${turn + 1}. time`, id === 'c' ? NEAR : 1);
    if (!turn) had[id] = line(page, id);
  }
});
test('while it snows it has its snow again, too, and what comes on top is as much as anywhere', () => {
  const page = snowed({ a: BIG }, { minutes: 2 }), before = line(page);
  see(page, {}); goes(page, 2 * SECOND, 250, page.field.at); page.wet = true; page.fell.length = 0;
  assert.equal(comes(page, 'a'), 0);
  alike(line(page), before, 'half a second later', 0.5); assert.ok(all(line(page)) >= all(before) - 1e-6);
  const was = all(line(page)); falls(page, MINUTE); assert.ok(all(line(page)) > was + 50, `${was}, then ${all(line(page))}`);
});

test('a window that is moved lets most of its snow fall, and what stays on it goes nowhere from there', () => {
  const page = snowed(ALONE, { ms: 10 * MINUTE }), had = all(line(page));
  drags(page, part => ({ a: shift(A, 100 * part, 50 * part) }));
  const kept = line(page), bare = [...kept.values()].filter(high => !high).length;
  assert.ok(all(kept) > 0.1 * had && all(kept) < 0.4 * had && bare > 100, `${all(kept)} of ${had}, ${bare} columns bare`);
  rests(page, 5 * MINUTE);
  // (Only the sides of what is left run out softly.)
  nothingGrew(line(page), kept, 'five minutes later'); assert.ok(Math.abs(all(line(page)) - all(kept)) < 1e-6);
});

test('a window under a higher one, taken out from under it, and one pushed under it: only a steep side slides', () => {
  // (The upper one catches the snow over a part of it, and leaves room for hardly any.)
  const high = { b: [500, 90, 900, 190] }, far = { b: [1300, 90, 1450, 190] };
  const roofed = snowed({ a: A, ...high }, { ms: 10 * MINUTE }), before = line(roofed);
  see(roofed, { a: A, ...far });
  for (const ms of [250, MINUTE, 4 * MINUTE]) { rests(roofed, ms); nothingGrew(line(roofed), before, `without what was over it for ${ms} ms`); assert.ok(Math.abs(all(line(roofed)) - all(before)) < 1e-6); }
  const open = snowed({ a: A, ...far }, { ms: 10 * MINUTE }), was = line(open);
  see(open, { a: A, ...high });
  for (const ms of [250, MINUTE, 4 * MINUTE]) { rests(open, ms); alike(line(open), was, `under it for ${ms} ms`); }
  see(open, { a: A, ...far });
  rests(open, 4 * MINUTE); alike(line(open), was, 'and out again');
});

test('beside a camera notch, pushed below it, up to it and down again: where there was no room it is bare', () => {
  const notch = [600, 30, 800, 30], low = shift(A, 0, 100), up = [A[0], 40, A[2], 440];
  const page = snowed({ a: up }, { ms: 10 * MINUTE, notch }), before = line(page), [from, to] = under([600, 0, 800, 0]);
  assert.deepEqual(inside(before, from + 1, to - 1).filter(Boolean), [], 'no room under it');
  see(page, { a: low });
  const shook = line(page);
  for (const ms of [250, MINUTE, 4 * MINUTE]) { rests(page, ms); nothingGrew(line(page), shook, `below it for ${ms} ms`); }
  see(page, { a: up }); const cut = line(page);
  rests(page, 4 * MINUTE); nothingGrew(line(page), cut, 'up again');
  // Pushed up under the top of the page there is less room everywhere: what is higher is gone, and what is left stays as it is.
  const under10 = snowed(ALONE, { ms: 10 * MINUTE });
  see(under10, { a: [A[0], 5 * S + 2 * S, A[2], 400] });
  const lower = line(under10);
  rests(under10, 4 * MINUTE); nothingGrew(line(under10), lower, 'with little room above it');
});

test('at the bottom of the screen, too: a window comes before it, goes, and the switch is turned off and on', () => {
  const front = { a: [300, 200, 800, 678] }, page = snowed({}, { ms: 10 * MINUTE, bottom: true }), before = line(page, 'floor');
  assert.ok(all(before) > 300);
  see(page, front);
  for (const ms of [250, MINUTE, 4 * MINUTE]) { rests(page, ms); alike(line(page, 'floor'), before, `before it for ${ms} ms`); }
  see(page, {}); rests(page, 4 * MINUTE); alike(line(page, 'floor'), before, 'gone again');
  // It snowed with the window there: before that lies what blew in under it, and no more comes.
  const other = snowed(front, { ms: 10 * MINUTE, bottom: true }), were = line(other, 'floor');
  see(other, {});
  for (const ms of [250, MINUTE, 4 * MINUTE]) { rests(other, ms); nothingGrew(line(other, 'floor'), were, `without it for ${ms} ms`); }
  // Off, and on again before all of it is gone; and after.
  snow.setBottom(page.field, false); page.sync(); rests(page, 3 * SECOND);
  const sunk = line(page, 'floor');
  assert.ok(all(sunk) > 20 && all(sunk) < 0.8 * all(before), `${all(sunk)} of ${all(before)}`);
  snow.setBottom(page.field, true); page.sync(); rests(page, 4 * MINUTE);
  nothingGrew(line(page, 'floor'), sunk, 'off and on');
  snow.setBottom(page.field, false); page.sync(); rests(page, MINUTE); snow.setBottom(page.field, true); page.sync(); rests(page, MINUTE);
  assert.equal(all(line(page, 'floor')), 0);
});

test('a window that goes in the first seconds after a shower leaves a bare place, and it stays bare', async () => {
  const front = [400, -20, 700, 500], [from, to] = [150, 215];
  for (const [seed, after] of [[1, 300], [2, SECOND], [3, 2500], [4, 4500]]) {
    const page = await weather({ a: A, b: front }, { ...WIDE, at: beginning(seed) });
    try {
      page.set(); page.play(5 * MINUTE + after);
      assert.ok(sum(page.depths('a')) > 100, 'snow lies beside it');
      page.see(ALONE); page.play(2 * MINUTE + 100);
      const bare = sum(page.depths('a').slice(from, to));
      assert.ok(bare < 1, `gone ${after} ms after the shower: ${bare} units two minutes later`);
    } finally { page.close(); }
  }
});

test('switched off and on again before all of it is gone: the rest lies as it is', async () => {
  const page = await weather(ALONE, WIDE);
  try {
    page.set(); page.play(6 * MINUTE, 250);
    page.set({ kind: 'off', started: 0 }); page.play(4 * SECOND);
    page.set({ started: 0 }); page.play(500);
    const left = page.depths('a'), shown = new Map(left.map((high, c) => [c, high]));
    assert.ok(sum(left) > 20 && left.filter(Boolean).length < 0.9 * left.length, `${sum(left)} units left`);
    page.play(3 * MINUTE, 250);
    nothingGrew(new Map(page.depths('a').map((high, c) => [c, high])), shown, 'three minutes later');
  } finally { page.close(); }
});

// A minute of snow in which nothing jumps: no column goes up or down by a unit within a second.
function slowly(page) {
  let before = line(page);
  for (let s = 0; s < 60; s++) { falls(page, SECOND); const now = line(page); for (const [at, high] of now) assert.ok(Math.abs(high - before.get(at)) < 1, `from ${before.get(at)} to ${high} within a second`); before = now; }
}
test('uncovered in the middle of a shower it fills up as ever, and slowly', () => {
  const page = snowed(BOTH, { minutes: 2 }), [from, to] = under(B), mid = () => sum(inside(line(page), from, to)) / (to - from);
  assert.ok(mid() < 0.1);
  see(page, ALONE);
  slowly(page);
  assert.ok(mid() > 0.8, `${mid()} units on average after a minute`);
  falls(page, MINUTE);
  assert.ok(mid() > 1, `${mid()} after two`);
});

test('when it snows again it lies there like anywhere else: half an hour later on what still lies, and after all of that has melted', () => {
  const [from, to] = under(B);
  for (const pause of [30 * MINUTE, lies + melts + 10 * MINUTE]) {
    const page = snowed(BOTH, { ms: 5 * MINUTE }), mid = () => sum(inside(line(page), from, to)) / (to - from);
    see(page, ALONE); rests(page, pause, 5 * SECOND);
    assert.ok(mid() < 0.3, `${mid()} units while dry`);
    slowly(page);
    falls(page, 2 * MINUTE);
    assert.ok(mid() > 1, `${mid()} units after three minutes`);
    // And that is what it is now: dry again nothing more comes, whatever windows do.
    rests(page, 5 * MINUTE); const now = line(page);
    see(page, BOTH); rests(page, MINUTE); see(page, ALONE); rests(page, MINUTE);
    alike(line(page), now, 'dry again', still);
  }
});

test('a page that begins in a shower somebody asked for, or after it, has its snow on the windows as they are, for as long as that lies', async () => {
  for (const [since, some] of [[3 * MINUTE, true], [7 * MINUTE, true], [40 * MINUTE, true], [61 * MINUTE, false]]) {
    const page = await weather(ALONE, WIDE);
    try { page.set({ started: page.wall - since }); page.play(SECOND); assert.equal(page.sum('a') > 50, some, `${page.sum('a')} units, ${since} ms after it began`); } finally { page.close(); }
  }
});

test('what a hand does on it goes on: put down where it is bare it stays a heap, in the snow it settles, a print and a hollow fill up', () => {
  const page = snowed(BOTH, { ms: 10 * MINUTE }), heap = page.heap('a'), [from, to] = under(B), mid = Math.round((from + to) / 2), xOf = at => heap.x0 + (at - heap.first + 0.5) * S;
  see(page, ALONE);
  rests(page, MINUTE);
  const before = line(page);
  for (let c = -4; c <= 4; c++) snow.put(page.field, heap, xOf(mid + c), 4, page.field.fell);
  rests(page, 5 * MINUTE);
  const now = line(page), heaped = inside(now, mid - 20, mid + 20);
  assert.ok(Math.abs(sum(heaped) - 36) < 1e-6 && Math.max(...heaped) > 3, `${sum(heaped)} units there, ${Math.max(...heaped)} high`);
  for (const [at, high] of now) if (Math.abs(at - mid) >= 20) assert.ok(Math.abs(high - before.get(at)) < NEAR, `${high} on column ${at}, not ${before.get(at)}`);
  // In a hill beside it: a hollow, a print, and a ball's snow.
  const top = [...now].reduce((best, one) => (one[1] > best[1] ? one : best))[0];
  for (let c = -5; c <= 5; c++) snow.take(page.field, heap, xOf(top + c), 99);
  assert.equal(line(page).get(top), 0);
  rests(page, 6 * MINUTE);
  assert.ok(line(page).get(top) > 0.7 * now.get(top) && !snow.moves(page.field), `${line(page).get(top)} of ${now.get(top)}`);
  snow.press(page.field, heap, xOf(top), 1); assert.ok(heap.trod[top - heap.first] > 0.5);
  rests(page, 10 * MINUTE); assert.equal(heap.trod[top - heap.first], 0);
  const had = all(line(page));
  for (let c = -4; c <= 4; c++) snow.put(page.field, heap, xOf(top + 30 + c), 4, page.field.fell);
  rests(page, 5 * MINUTE);
  assert.ok(Math.abs(all(line(page)) - had) > 10 && Math.max(...inside(line(page), mid - 30, mid - 20)) < NEAR && !snow.moves(page.field), 'nothing of it where it is bare');
});

test('on a window that was opened after the shower what falls there stays where it falls', () => {
  const page = snowed({ b: B }, { ms: 5 * MINUTE });
  see(page, { a: A, b: B }); rests(page, SECOND);
  const heap = page.heap('a');
  assert.ok(snow.land(page.field, { x: 1000, y: 100, units: 40, got: page.field.fell, to: 'a', toY: A[1] }));
  const fell = all(line(page)), at = heap.first + Math.floor((1000 - heap.x0) / S);
  rests(page, 5 * MINUTE);
  assert.ok(fell > 15 && Math.abs(sum(inside(line(page), at - 12, at + 13)) - fell) < 1e-6 && Math.abs(all(line(page)) - fell) < 1e-6, `${sum(inside(line(page), at - 12, at + 13))} of ${fell} units there`);
});

// What went over the ends of its edge since the last time, or is about to.
const over = (page, owner, gone) => sum(gone.filter(({ off }) => off === owner).map(({ units }) => units)) + sum((page.heap(owner).slides ?? []).map(({ owed }) => owed));
test('whatever windows do one after the other: between two of them nothing is lost but what slides over a new end, nothing grows, and it comes to rest', () => forSeeds('dry', Number(process.env.MANY ?? 40), (random, seed) => {
  let windows = someWindows(random, 3, WIDE);
  const page = snowed(windows, { minutes: between(random, 1, 6), ms: 4 * MINUTE, at: beginning(seed), bottom: seed % 2 === 0, notch: seed % 3 ? null : [600, 30, 800, 30] });
  for (let i = 0; i < 25; i++) {
    const id = oneOf(random, Object.keys(windows)), what = random(), [l, t, r, b] = windows[id];
    if (what < 0.25) windows = { ...windows, [id]: shift(windows[id], between(random, -200, 200), random() < 0.5 ? 0 : between(random, -60, 60)) };
    else if (what < 0.6) windows = { ...windows, [id]: [l + between(random, -120, 120), t, Math.max(l + 200, r + between(random, -120, 120)), b] };
    else if (what < 0.7 && Object.keys(windows).length > 1) { const { [id]: _, ...rest } = windows; windows = rest; }
    else windows = { ...windows, [`w${3 + i}`]: Object.values(someWindows(random, 1, WIDE))[0] };
    windows = Object.fromEntries(Object.entries(windows).map(([name, box]) => [name, box.map(Math.round)]));
    see(page, windows); page.now += 300; page.sync();
    snow.goneOver(page.field);
    const before = new Map([...page.field.heaps.keys()].map(owner => [owner, line(page, owner)])), owed = new Map([...before.keys()].map(owner => [owner, over(page, owner, [])]));
    rests(page, oneOf(random, [250, 5 * SECOND, 40 * SECOND]));
    const gone = snow.goneOver(page.field);
    for (const [owner, was] of before) {
      const now = line(page, owner), what = `after ${i + 1} changes, on ${owner}`, slid = over(page, owner, gone) - owed.get(owner);
      assert.ok(Math.abs(all(now) + slid - all(was)) <= 1e-6 * (1 + all(was)), `${what}: ${all(was)} units, then ${all(now)}, and ${slid} went over its ends`);
      // (What was sliding when its end went elsewhere lies there again, spread over nine columns.)
      nothingGrew(now, was, what, NEAR + owed.get(owner) / 9);
    }
  }
  rests(page, 3 * MINUTE);
  assert.ok(!snow.moves(page.field), 'it still moves');
}));
