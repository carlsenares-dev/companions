// The snow that comes from its flakes, held against its rules by somebody who doesn't know how it is made: made-up windows, many seeds, and every limit from the rules or from
// engine/weather/snow.js. What goes wrong says for which seed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lands, weather, lose, otherCanvases, field, falling, showers, forSeeds, between, oneOf, beginning, someWindow, someWindows, env, hooks, world, SNOW, SECOND, MINUTE, NOON, ASKED, S, W, H } from './lib/snow-lands.mjs';
import { allSunk, brought, lay, evenDrifts, STAYS } from './lib/snow-lays.mjs';

const { landing, heights, windows: moved, hills, lumps, clearing, melting, flakes } = SNOW;
const EPS = 1e-9;
// Snow that stays where it comes down, for what is said of that alone. (How it settles: weather-hills.)
const STILL = { ...SNOW, hills: { ...SNOW.hills, ...STAYS } };
const heavyAt = start => !!showers.showerAt(start + 1, ASKED, start)?.heavy;
// What a lot is at most, and how many of them come down in that time at most (each has its moment: one more at either end of it).
const LOT = landing.units * (1 + landing.more);
const lotsIn = (ms, w = W) => Math.ceil(field.lotsOf(SNOW, S, w) * ms / SECOND) + 2;
// By how much each column has risen, by its number in the heap's pattern: that stays with the snow when a window grows to the left.
const heights0 = page => new Map([...page.field.heaps].map(([id, heap]) => [id, { first: heap.first, h: heap.h.slice(0, heap.n) }]));
function rises(page, before) {
  const all = [];
  for (const [id, heap] of page.field.heaps) for (let c = 0; c < heap.n; c++) {
    const was = before.get(id), more = heap.h[c] - (was?.h[heap.first + c - was.first] ?? 0);
    if (more > EPS) all.push({ id, c, more, x: heap.x0 + (c + 0.5) * S });
  }
  return all;
}
const total = list => list.reduce((all, one) => all + (one.more ?? one), 0);
const wide = { a: [-30, 300, W + 30, 390] };                // a window from edge to edge: whatever comes down comes down on it
const same = (a, b, what) => { for (const id in a) { assert.equal(a[id].length, b[id].length, what); a[id].forEach((v, c) => assert.ok(Math.abs(v - b[id][c]) < 1e-6, `${what}: column ${c} of ${id} has ${v} and ${b[id][c]}`)); } };

// As much, and the same form: how far it has settled in between differs by less than one can see.
const alike = (a, b, what) => { for (const id in a) { assert.equal(a[id].length, b[id].length, what); const [one, other] = [a[id], b[id]].map(total); assert.ok(Math.abs(one - other) <= 0.02 * other + 0.5, `${what}: ${one} and ${other} units on ${id}`); a[id].forEach((v, c) => assert.ok(Math.abs(v - b[id][c]) < 0.6, `${what}: column ${c} of ${id} has ${v} and ${b[id][c]}`)); } };

// ---------- only what comes down makes snow ----------
test('a column rises only where a lot comes down, and there are no more lots than the clock says', () => forSeeds('lots', 12, (random, seed) => {
  const page = lands(someWindows(random, 4), { at: beginning(seed), kind: STILL }).snow();
  page.advance(page.wall + between(random, 0, 2 * MINUTE));
  for (let second = 0, at = page.field.at; second < 3; second++) {
    let sum = 0;
    for (let ms = 0; ms < SECOND; ms++) {
      const before = heights0(page);
      page.advance(++at);
      const up = rises(page, before), marks = up.map(one => `${one.id} ${one.c}`);
      sum += total(up);
      // One after the other, not all over a window: in a thousandth of a second hardly ever two, each over so many columns.
      assert.ok(up.length <= 2 * landing.wide, `${up.length} columns rose at once: ${marks}`);
      assert.ok(total(up) <= 2 * LOT + EPS, `${total(up)} units at once`);
    }
    assert.ok(sum <= lotsIn(SECOND) * LOT, `${sum} units in a second`);
  }
}));

test('while it is dry nothing rises, and windows that stay as they are keep all their snow', () => forSeeds('dry', 12, (random, seed) => {
  const page = lands(someWindows(random, 4), { at: beginning(seed), kind: STILL }).snow();
  page.advance(page.wall + MINUTE);
  const end = showers.showerAt(page.wall, ASKED, page.started).end;
  page.advance(end);
  page.wall = end;
  const lain = page.all();
  for (let k = 0; k < 50; k++) {
    page.wall += between(random, 0, 20 * SECOND);
    page.now += 100;
    const before = heights0(page);
    page.sync(); page.advance();
    assert.deepEqual(rises(page, before), [], 'it rose');
  }
  assert.ok(page.wall < end + melting.lies);
  same(page.all(), lain, 'before the snow is old enough to melt');
}));

test('windows of the same size fill differently, and not in step', () => {
  let apart = 0, turns = 0;
  const starts = 40, three = { a: [10, 200, 190, 300], b: [205, 200, 385, 300], c: [400, 200, 580, 300] };
  for (let seed = 1; seed <= starts; seed++) {
    const page = lands(three, { at: beginning(seed) }).snow(), leads = new Set();
    for (let t = 10; t <= 60; t += 10) {
      const a = page.sum('a'), c = page.sum('c');
      page.advance(page.started + t * SECOND);
      leads.add(page.sum('a') - a > page.sum('c') - c);
    }
    const [less, more] = [page.sum('a'), page.sum('c')].sort((p, q) => p - q);
    if (more >= less * 1.1) apart++;
    if (leads.size > 1) turns++;
  }
  // (By a tenth or more after a minute: in most snowfalls. Now and then two can be alike in that. Their hills never are: tools/weather-hills.test.mjs.)
  assert.ok(apart > starts / 2, `only in ${apart} of ${starts} snowfalls two of them differ by a tenth after a minute`);
  assert.ok(turns > starts / 2, `only in ${turns} of ${starts} snowfalls it's now one, now the other that gets more`);
});

test('after 20 seconds there is a first thin dusting, and after 5 minutes a hill with a thin layer beside it', () => {
  const early = [], late = [], middle = list => list.sort((a, b) => a - b)[list.length >> 1];
  for (let seed = 1; seed <= 30; seed++) {
    const page = lands({ a: [10, 200, 590, 300] }, { at: beginning(seed) }).snow();
    page.advance(page.started + 20 * SECOND);
    early.push(Math.max(...page.on('a')));
    page.advance(page.started + 5 * MINUTE);
    const h = page.on('a').slice(6, -6);
    late.push(Math.max(...h) - Math.min(...h));
  }
  assert.ok(middle(early) > 0.2 && middle(early) < 2, `${middle(early)} units`);
  assert.ok(middle(late) >= 2.5, `no hill: ${middle(late)} units between the lowest and the highest place`);
});

// ---------- the amount goes by the clock ----------
test('many small steps and one large one over the same time give the same snow', () => forSeeds('steps', 16, (random, seed) => {
  const windows = someWindows(random, 5), at = beginning(seed), bottom = random() < 0.5;
  // A shower that was asked for; or as much time as is gone through again at once (`replay`), after an hour or two in which it snowed often: with dry time between and snow that melts.
  const [ms, often, started] = random() < 0.5 ? [Math.round(between(random, SECOND, 6 * MINUTE)), ASKED, at] : [Math.round(between(random, MINUTE, melting.replay)), 'often', oneOf(random, [0, at])];
  const few = lands(windows, { at, bottom }).snow(started, often), many = lands(windows, { at, bottom }).snow(started, often);
  const from = often === ASKED ? 0 : Math.round(between(random, 0, 2 * melting.replay));
  for (const page of [few, many]) for (let t = 0; t < from; t += 5 * SECOND) page.advance(at + t);
  few.advance(at + from + ms);
  const most = oneOf(random, [40, 700, 9000, ms / 7]) * Math.max(1, ms / (10 * MINUTE));
  for (let t = 0; t < ms;) { t = Math.min(ms, t + Math.ceil(random() * most)); many.advance(at + from + t); }      // (whole ms: a time of day has no finer ones to add up)
  alike(few.all(), many.all(), `${Math.round(ms / SECOND)} s, ${often}, steps of up to ${Math.round(most)} ms`);
}));

test('a page without flakes has the same snow at any frame rate, over a gap, and when it is opened in the middle of a shower', async () => {
  for (let seed = 1; seed <= 3; seed++) {
    const windows = { a: [20, 220, 300, 300], b: [250, 120, 560, 200], c: [320, 260, 590, 380] }, at = beginning(seed), end = 100 * SECOND, seen = {};
    const open = async (name, frames) => {
      const page = await weather(windows, { at, saves: true, bottom: true });
      try { page.set({ started: at }); frames(page); seen[name] = Object.fromEntries(['a', 'b', 'c', 'floor'].map(id => [id, page.depths(id)])); } finally { page.close(); }
    };
    await open('60 a second', page => page.play(end, 1000 / 60));
    await open('5 a second', page => page.play(end, 200));
    await open('a gap', page => { page.play(20 * SECOND); page.frame(60 * SECOND); page.play(20 * SECOND); });
    const late = await weather(windows, { at: at + 90 * SECOND, saves: true, bottom: true });
    try { late.set({ started: at }); late.play(10 * SECOND); seen['opened late'] = Object.fromEntries(['a', 'b', 'c', 'floor'].map(id => [id, late.depths(id)])); } finally { late.close(); }
    assert.ok(total(seen['60 a second'].b) > 10, `seed ${seed}: no snow`);
    for (const name in seen) for (const id of ['a', 'b', 'c', 'floor']) {
      // (The last frame can be a step of the clock before the end: what fell in that is all that can differ.)
      const [one, other] = [seen['60 a second'][id], seen[name][id]].map(total), step = lotsIn(SNOW.steps.falling) * LOT;
      assert.ok(Math.abs(one - other) <= step, `seed ${seed}: ${name}: ${other} units on ${id}, else ${one}`);
    }
  }
});

// How many lots come down on a page within that time, as a share of all that the clock has for it. All of them come down on one window that is kept 2 deep, so each leaves the same there.
// (The clock brings the snow up to now every `steps.falling`: frames that fit into that, so that none is on its way when it is counted.)
async function share(ms, at, { now = 1000, each = SNOW.steps.falling / 5, ...more } = {}) {
  const page = await weather(wide, { at, ...more });
  try {
    page.now = now;
    page.set();
    page.frame();
    const ledge = world.discoverLedges()[0], { depthAt, take, put } = hooks.weather;
    const even = () => { for (let x = S / 2; x < W; x += S) { const deep = depthAt(ledge, x); if (deep > 2) take(ledge, x, deep - 2); else put(ledge, x, 2 - deep); } };
    let all = 0;
    for (let t = 0; t < ms; t += SECOND) { even(); const before = page.sum('a'); page.play(SECOND, each); all += page.sum('a') - before; }
    return all / (landing.units * (1 - 2 / DEEP)) / (field.lotsOf(SNOW, S, W) * ms / SECOND);
  } finally { page.close(); }
}
const DEEP = 5;                                             // (how much of it can lie there, everywhere: a column takes the less the fuller it is)
async function compare(ways) {
  const back = evenDrifts(SNOW, DEEP), off = [];
  try {
    for (let seed = 1, looked = 0; looked < 4; seed++) {
      if (heavyAt(beginning(seed))) continue;
      looked++;
      const got = {};
      for (const name in ways) got[name] = await share(45 * SECOND, beginning(seed), ways[name]);
      const [first, ...others] = Object.values(got);
      // A tenth: with 700 lots, some of which fail by chance where it snows more thinly, chance alone makes about 2 % (one in a thousand times 6 %).
      if (others.some(one => Math.abs(one / first - 1) > 0.1)) off.push(`seed ${seed}: ${Object.entries(got).map(([name, v]) => `${name} ${v.toFixed(2)}`).join(', ')}`);
    }
  } finally { back(); }
  assert.deepEqual(off, [], 'shares of the lots that came down');
}
test('with flakes as much comes down at 4 frames a second as at 60', () => compare({ '60 a second': { each: SNOW.steps.falling / 15 }, '4 a second': { each: SNOW.steps.falling } }));
test('as much comes down with flakes as without, with less motion, and however long the page has been open', () =>
  compare({ 'no flakes': { saves: true }, flakes: {}, 'less motion': { calm: true }, 'open for 80 minutes': { now: 5e6 } }));

test('a big snowfall fills faster, up to the same limit', () => {
  const after = { true: [], false: [] };
  for (let seed = 1; after.true.length < 8 || after.false.length < 8; seed++) {
    const start = beginning(seed), page = lands({ a: [10, 200, 590, 300] }, { at: start }).snow();
    page.advance(start + 90 * SECOND);
    after[heavyAt(start)].push(page.sum('a') / total([...page.heap('a').cap]));
    page.advance(start + 7 * MINUTE);
    page.on('a').forEach((v, c) => assert.ok(v <= page.heap('a').cap[c] + EPS && v <= heights.window + EPS, `seed ${seed}: ${v} units on column ${c}`));
  }
  const mean = list => total(list) / list.length;
  assert.ok(mean(after.true) > 1.15 * mean(after.false), `${mean(after.true)} full after 90 s, otherwise ${mean(after.false)}`);
});

// ---------- where a flake lands, there is snow ----------
// Lets the clock go on in single milliseconds and gives what came down: [{ id, at, x }], x the middle of it.
function lotsOf(page, ms) {
  const all = [];
  for (let t = 0, at = page.field.at; t < ms; t++) {
    const before = heights0(page);
    page.advance(++at);
    let last = null, one = null;
    for (const { id, c, x, more } of rises(page, before)) {
      if (last?.id !== id || last.c !== c - 1) all.push(one = { id, at, x: 0, more: 0 });
      one.x = (one.x * one.more + x * more) / (one.more + more); one.more += more;
      last = { id, c };
    }
  }
  return all;
}
// Whether the i-th that came down did at x on that window. (Of those within the same millisecond nobody can say which was first.)
function cameTo(came, i, [id, x]) {
  const j = came.findIndex((one, k) => k >= i && one.at === came[i]?.at && one.id === id && Math.abs(one.x - x) <= 1.5 * S);
  assert.ok(j >= 0, `the ${i + 1}. came down on ${came[i]?.id} at ${came[i]?.x} and not on ${id} at ${x}`);
  [came[i], came[j]] = [came[j], came[i]];
}
const two = { a: wide.a, b: [200, 100, 420, 180] };
// Places on the two windows, away from their ends and so far from one another that each can be told from the others; no place twice within a full ring.
const PLACES = Array.from({ length: 17 }, (_, i) => (i < 5 ? ['b', 225 + i * 39] : ['a', i < 11 ? 25 + (i - 5) * 30 : 430 + (i - 11) * 27]));
const spots = (random, n) => { const from = Math.floor(random() * 17), by = 1 + Math.floor(random() * 16); return Array.from({ length: n }, (_, i) => PLACES[(from + i * by) % 17]); };
const RING = lands().field.told.heaps.length;

test('the lots that are due come down where the flakes told, the oldest word first, and then by themselves again', () => {
  const back = evenDrifts(SNOW, DEEP);
  try {
    forSeeds('told', 12, (random, seed) => {
      const at = beginning(seed), page = lands(two, { at }).snow(), alone = lands(two, { at }).snow(), n = 1 + Math.floor(random() * RING), words = spots(random, n);
      for (const one of [page, alone]) lay(one.field, { units: 1.5 });
      for (const [id, x] of words) field.tell(page.field, page.heap(id), x);
      const came = lotsOf(page, 3 * SECOND), without = lotsOf(alone, 3 * SECOND);
      words.forEach((word, i) => cameTo(came, i, word));
      // What nobody told of is as if nobody had ever told anything.
      const last = came[n - 1].at, later = list => list.filter(one => one.at > last).map(one => [one.id, one.at]);
      assert.deepEqual(later(came), later(without), 'the others');
    });
  } finally { back(); }
});

test('told more than fits, the oldest is forgotten', () => {
  const back = evenDrifts(SNOW, DEEP);
  try {
    forSeeds('full ring', 8, (random, seed) => {
      const page = lands(two, { at: beginning(seed) }).snow(), words = spots(random, RING + 1 + Math.floor(random() * 2 * RING));
      lay(page.field, { units: 1.5 });
      for (const [id, x] of words) field.tell(page.field, page.heap(id), x);
      const came = lotsOf(page, 3 * SECOND);
      words.slice(-RING).forEach((word, i) => cameTo(came, i, word));
    });
  } finally { back(); }
});

test('what comes down where nothing can lie, or on a full place, is gone and not put elsewhere', () => {
  const back = evenDrifts(SNOW, DEEP);
  try {
    forSeeds('nowhere', 12, (random, seed) => {
      const page = lands(two, { at: beginning(seed) }).snow();
      lay(page.field, { units: 1.5 });
      const full = page.heap('b'); full.h.set(full.cap);
      const words = spots(random, RING).map(word => (random() < 0.4 ? null : word));
      for (const word of words) field.tell(page.field, word && page.heap(word[0]), word?.[1] ?? 0);
      const came = lotsOf(page, 3 * SECOND);
      words.filter(word => word?.[0] === 'a').forEach((word, i) => cameTo(came, i, word));
      page.on('b').forEach((v, c) => assert.ok(v <= full.cap[c] + EPS, `column ${c} of the full one`));
    });
  } finally { back(); }
});

test('where a flake is seen to come down, snow comes to lie', () => {
  // So few of them that each tells of a lot at least. (Where many come down at once the oldest word can be forgotten before its turn: hardly ever.)
  const few = { ...SNOW, flakes: { ...flakes, per: 1200, thin: 1 } }, back = evenDrifts(few, DEEP);
  try {
    let looked = 0, missed = 0;
    forSeeds('seen', 8, (random, seed) => {
      const page = lands(two, { at: beginning(seed), kind: few }).snow().flurry({ of: few, seed, wind: between(random, -0.2, 0.2) }), waiting = [];
      lay(page.field, { units: 1 });
      let lain = page.flakes.lain.slice();
      page.play(40 * SECOND, 50, () => {
        page.flakes.lain.forEach((heap, k) => {
          if (heap && !lain[k] && page.flakes.size[k] > 2) { const x = page.flakes.x[k], c = field.columnAt(page.field, heap, x); if (c > 3 && c < heap.n - 4) waiting.push({ heap, c, had: heap.h[c], until: page.now + 2 * SECOND }); }
        });
        lain = page.flakes.lain.slice();
        for (const one of [...waiting]) {
          const { heap, c, had, until } = one;
          if (Math.max(heap.h[c - 1], heap.h[c], heap.h[c + 1]) > had + EPS || heap.cap[c] - heap.h[c] < 0.1) { waiting.splice(waiting.indexOf(one), 1); looked++; }
          else if (page.now > until) { waiting.splice(waiting.indexOf(one), 1); missed++; }
        }
      });
    });
    assert.ok(looked > 100, `only ${looked} looked at`);
    assert.ok(missed <= looked / 100, `after ${missed} of ${looked + missed} landings nothing came to lie there`);
  } finally { back(); }
});

// ---------- where it ends ----------
const ROOM = (heights.least + heights.air) * S, NARROW = heights.narrow * S, INSET = 4;
// By the rules alone: the highest top edge that shows at x and has room for snow, between two heights; null where there is none, and undefined where it's too close to call (an end of an
// edge or of what covers it within two columns).
function edgeAt(windows, x, from, to) {
  const list = Object.entries(windows), near = 2 * S;
  let best = null, unsure = false;
  list.forEach(([id, [l, t, r]], z) => {
    if (t <= from || t > to || x < l - near || x > r + near) return;
    const over = list.slice(z + 1).filter(([, [l2, t2, r2, b2]]) => t >= t2 - 1 && t < b2 + 1 && x > l2 - near && x < r2 + near);
    if (over.some(([, [l2, t2, r2, b2]]) => t > t2 && t < b2 - 1 && x > l2 + near && x < r2 - near)) return;
    const wide = r - l - 2 * INSET;
    if (t < ROOM - S || wide < NARROW - near) return;
    if (over.length || x < l + INSET + near || x > r - INSET - near || t < ROOM + S || wide < NARROW + near || list.some(([other, [, t2]]) => other !== id && Math.abs(t2 - t) < 2)) { if (!best || t <= best.t) unsure = true; }
    if (!best || t < best.t) { best = { id, t }; }
  });
  return unsure ? undefined : best;
}

test('what falls ends on the first top edge that shows there and has room, crossed from above', () => {
  let sure = 0, hits = 0;
  forSeeds('first edge', 60, random => {
    const windows = someWindows(random, 6), page = lands(windows);
    for (let k = 0; k < 60; k++) {
      const x = between(random, 5, W - 5), y1 = between(random, -20, H - 40), y2 = y1 + between(random, 1, 150), want = edgeAt(windows, x, y1, Math.min(y2, H - 21));
      if (want === undefined) continue;
      const got = field.comesDownAt(page.field, x, y1, x, y2);
      sure++; if (want) hits++;
      assert.equal(got.heap?.owner ?? null, want?.id ?? null, `from (${x}, ${y1}) down to ${y2}: ${JSON.stringify(windows)}`);
      if (want) assert.ok(Math.abs(got.x - x) < 1e-6);
      assert.equal(field.comesDownAt(page.field, x, y2, x, y1).heap, null, 'from below');
    }
  });
  assert.ok(sure > 2000 && hits > 400, `${sure} looked at, ${hits} came down on something`);
});

test('one that comes in from the side does not land, and one that comes down aslant lands where it crosses the edge', () => forSeeds('aslant', 40, random => {
  const a = [between(random, 100, 200), between(random, 80, 200), between(random, 300, 500), 380].map(Math.round), page = lands({ a }), [l, t, r] = a;
  const y = between(random, t + 1, 350);
  for (const [from, to] of [[l - 20, l + 30], [r + 20, r - 30]]) assert.equal(field.comesDownAt(page.field, from, y, to, y + between(random, 0, 20)).heap, null, 'from the side');
  // (As far aside as wind, gusts and flutter can take one on its way down.)
  const x1 = between(random, l + 40, r - 40), over = between(random, 1, 25), under = between(random, 1, 25), dx = between(random, -0.6, 0.6) * (over + under);
  const got = field.comesDownAt(page.field, x1, t - over, x1 + dx, t + under);
  assert.equal(got.heap?.owner, 'a');
  assert.ok(Math.abs(got.x - (x1 + dx * over / (over + under))) <= S, `at ${got.x} and not at ${x1 + dx * over / (over + under)}`);      // (snow lies by columns)
}));

test('no flake is seen inside a window that snow lies on, the far ones behind all windows, and a few in front of one without room', () => forSeeds('drawn', 6, (random, seed) => {
  const windows = { a: [100, 150, 380, 300], full: [420, 0, 590, 380] }, margin = 5 * S;
  const page = lands(windows, { at: beginning(seed), listens: true }).snow().flurry({ whole: false, wind: seed % 2 ? 0.2 : -0.2, seed }), seen = { a: 0, full: 0, open: 0, far: 0 };
  const inside = ([x, y], [l, t, r, b]) => x > l + margin && x < r - margin && y > t + margin && y < b - margin, share = ([l, t, r, b]) => (r - l - 2 * margin) * (b - t - 2 * margin);
  const open = [0, 0, 100, 380];
  page.play(40 * SECOND, 66, () => {
    page.blows = SNOW.showers.heavy ? showers.gustAt(page.wall, 0) : 0;
    page.canvas.wipe(); falling.drawNear(page.flakes);
    for (const box of page.canvas.boxes) { if (inside(box, windows.a)) seen.a++; if (inside(box, windows.full)) seen.full++; if (inside(box, open)) seen.open++; }
    page.canvas.wipe(); falling.drawFar(page.flakes);
    for (const box of page.canvas.boxes) if (inside(box, windows.a) || inside(box, windows.full)) seen.far++;
  });
  assert.equal(seen.a, 0, 'in front of a window with snow on top');
  assert.equal(seen.far, 0, 'far ones in front of a window');
  const veil = seen.full / share(windows.full) / (seen.open / share(open));
  assert.ok(veil > 0 && veil < 2 * flakes.veil, `in front of a window without room ${veil} of what falls beside it`);
}));

test('a window under another one gets nothing by itself, and with flakes only what drifts in at its sides', () => forSeeds('sheltered', 8, (random, seed) => {
  const windows = { roof: [150, 60, 450, 110], under: [120, 230, 480, 390] }, at = beginning(seed), wind = between(random, -0.2, 0.2);
  // Under the roof the columns from its ends on that no flake can reach: so far sideways do wind and flutter take the slowest of them on its way down between the two, and a mound is as wide again.
  const aside = Math.abs(wind) + Math.max(...flakes.sizes.filter(one => !one.far).map(({ sway, speed }) => sway / speed / flakes.pace[0]));
  const deep = aside * (230 - 60) + (hills.under + landing.wide) * S;
  const alone = lands(windows, { at }).snow(), snowy = lands(windows, { at }).snow().flurry({ whole: false, wind, seed });
  alone.advance(at + 4 * MINUTE);
  snowy.play(4 * MINUTE, 66);
  const parts = page => { const heap = page.heap('under'), all = { open: 0, side: 0, middle: 0 }; page.on('under').forEach((v, c) => { const x = heap.x0 + (c + 0.5) * S; all[x < 150 || x > 450 ? 'open' : x > 150 + deep && x < 450 - deep ? 'middle' : 'side'] += v; }); return all; };
  const mound = (hills.under + landing.wide) * S;
  alone.on('under').forEach((v, c) => { const x = alone.heap('under').x0 + (c + 0.5) * S; if (x > 150 + mound && x < 450 - mound) assert.equal(v, 0, `without flakes ${v} at ${x}`); });
  const got = parts(snowy);
  assert.equal(got.middle, 0, 'where no flake gets to');
  assert.ok(got.open > 0, 'in the open');
  assert.ok(alone.sum('roof') > 0 && got.side / ((450 - 150) / S) < 0.5 * snowy.sum('roof') / ((450 - 150) / S), `${got.side} units under the roof, ${snowy.sum('roof')} on it`);
}));

test('a window without room on top, or too narrow, gets none, whatever comes down', () => forSeeds('no room', 8, (random, seed) => {
  const windows = { high: [20, Math.round(between(random, 0, ROOM - 2)), 200, 200], narrow: [300, 150, 300 + 2 * INSET + Math.floor(between(random, 5, NARROW - 2)), 250], normal: [400, 150, 580, 250] };
  const page = lands(windows, { at: beginning(seed) }).snow().flurry({ seed });
  page.play(MINUTE, 100, () => { for (const id of ['high', 'narrow']) { const heap = page.heap(id); if (heap && random() < 0.05) { field.tell(page.field, heap, windows[id][0] + 20); field.put(page.field, heap, windows[id][0] + 20, 2, page.wall); brought(page.field, heap, windows[id][0] + 20, 1); } } });
  assert.equal(page.sum('high') + page.sum('narrow'), 0);
  assert.ok(page.sum('normal') > 0);
}));

// ---------- never more than there may be ----------
// (`sinks`: what lay at the bottom is on its way out there, where none may lie any more.)
function sound(page, what, sinks = false) {
  for (const heap of [...page.field.heaps.values(), ...page.field.away.values()]) {
    const max = heap.owner === 'floor' ? heights.floor : heights.window;
    for (let c = 0; c < heap.n; c++) {
      const { [c]: h } = heap.h, { [c]: cap } = heap.cap;
      if (!(h >= 0 && (h <= cap + 1e-6 || (sinks && heap.owner === 'floor' && h <= max)) && cap <= max + EPS && heap.trod[c] >= 0 && Number.isFinite(heap.got[c]))) assert.fail(`${what}: column ${c} of ${heap.owner}: ${h} of ${cap}, trodden ${heap.trod[c]}, ${heap.got[c]}`);
    }
  }
}
test('never more than the limit, however long it snows and whatever is put there, and a full column keeps nothing more', () => forSeeds('limit', 10, (random, seed) => {
  const page = lands(someWindows(random, 4), { at: beginning(seed), bottom: true }).snow().flurry({ seed });
  for (let k = 0; k < 12; k++) {
    page.snow().play(20 * SECOND, 200);
    for (const heap of page.field.heaps.values()) {
      if (!heap.n) continue;
      const x = heap.x0 + between(random, 0, heap.n) * S, before = page.sum(), stayed = field.put(page.field, heap, x, between(random, 0, 9), page.wall);
      assert.ok(Math.abs(page.sum() - before - stayed) < 1e-6, `put ${stayed}, there are ${page.sum() - before} more`);
      brought(page.field, heap, x, 9);
      field.land(page.field, { x, units: 40, got: page.wall, to: heap.owner, toY: heap.y });
    }
    sound(page, `after ${k}`);
  }
  allSunk(page.field); sound(page, 'without what was lent'); lay(page.field);
  // (What went over an end, and what is about to: engine/weather/ends.js.)
  const over = {}, goes = (off, units) => { over[off] = (over[off] ?? 0) + units; }, falls = () => { for (const { off, units } of field.goneOver(page.field)) goes(off, units); };
  const about = share => { for (const { owner, slides } of page.field.heaps.values()) for (const { owed } of slides ?? []) goes(owner, share * owed); };
  field.goneOver(page.field); about(-1);
  const full = page.all();
  page.snow().play(30 * SECOND, 200, falls);
  falls(); about(1);
  // (Filled up like that it settles into its hills, and is as much as before, with what slid over the ends of a window: full up to there it is too steep.)
  for (const id in full) assert.ok(Math.abs(total(page.all()[id]) + (over[id] ?? 0) - total(full[id])) < 1e-6, `${id} was full with ${total(full[id])}, and now has ${total(page.all()[id])}, and ${over[id] ?? 0} went over its ends`);
  assert.ok(!over.floor, 'something went over the end of the floor');
}));

test('beside one another columns are not far apart: what stands up steeply slides down', () => forSeeds('beside', 12, (random, seed) => {
  const at = beginning(seed), page = lands({ a: [10, 200, 590, 300] }, { at }).snow(), most = SNOW.hills.steep + 2 * landing.units * (heavyAt(at) ? 1 + landing.more : 1);
  for (let t = 5; t <= 300; t += 5) {
    page.advance(at + t * SECOND);
    const h = page.on('a');
    // (No more than `steep`, and what has just come down on the higher one: a lot or two.)
    for (let c = 1; c < h.length; c++) assert.ok(Math.abs(h[c] - h[c - 1]) <= most, `after ${t} s ${h[c - 1]} and ${h[c]} beside one another`);
  }
}));

test('prints fill only where something lands, and by the clock alone what shows stays fresh', () => forSeeds('prints', 10, (random, seed) => {
  // (That they fade by themselves, too, with time: tools/weather-hills.test.mjs.)
  const at = beginning(seed), page = lands({ a: [20, 200, 400, 300], front: [200, 150, 300, 380] }, { at, kind: STILL }).snow(), heap = page.heap('a');
  lay(page.field, { units: 3 });
  for (let k = 0; k < 40; k++) field.press(page.field, heap, heap.x0 + between(random, 0, heap.n) * S, 1);
  const trod = () => [...heap.trod.slice(0, heap.n)], fresh = [...heap.got.slice(0, heap.n)];
  for (let k = 0; k < 400; k++) {
    const h = page.on('a'), was = trod();
    page.advance(page.field.at + 20);
    trod().forEach((v, c) => assert.ok(v >= was[c] - EPS || heap.h[c] > h[c], `a print on column ${c} filled up by itself`));
  }
  for (let c = 0; c < heap.n; c++) assert.equal(heap.got[c], heap.show[c] ? page.field.at : fresh[c], `column ${c}, which ${heap.show[c] ? 'shows' : 'is covered'}`);
  const stale = heap.show.findIndex(v => !v), old = [...heap.got.slice(0, heap.n)];
  brought(page.field, heap, heap.x0 + (stale + 0.5) * S, 1); field.tell(page.field, heap, heap.x0 + 100);
  assert.deepEqual([...heap.got.slice(0, heap.n)], old, 'a landing made it fresh');
}));

test('switched off it melts within its time, and nothing lands any more', async () => {
  forSeeds('clear', 8, (random, seed) => {
    const page = lands(someWindows(random, 4), { at: beginning(seed), bottom: true }).snow().flurry({ seed });
    page.play(MINUTE, 100);
    let sum = page.sum(), left = true;
    for (let t = 0; t < clearing.heaps + 100; t += 100) {
      page.wall += 100; page.now += 100;
      falling.stepFlakes(page.flakes, page.field, world.windowList(), 100, page.now);
      left = field.clear(page.field, page.wall);
      assert.ok(page.sum() <= sum + EPS, 'it rose'); sum = page.sum();
    }
    assert.ok(!left && sum === 0, `${sum} units left`);
  });
  const page = await weather({ a: [50, 150, 550, 300] }, { at: beginning(3), bottom: true });
  try {
    page.set(); page.play(40 * SECOND);
    let had = page.sum('a') + page.sum('floor');
    assert.ok(had > 0);
    page.set({ kind: 'off', started: 0 });
    for (let t = 0; t < clearing.heaps + 500; t += 50) { page.frame(50); const now = page.sum('a') + page.sum('floor'); assert.ok(now <= had + EPS, `${now - had} landed ${t} ms after`); had = now; }
    assert.equal(had, 0);
  } finally { page.close(); }
});

test('when a shower is over nothing more comes to lie, though its last flakes still come down', async () => {
  for (let seed = 1; seed <= 4; seed++) {
    const page = await weather({ a: [50, 150, 550, 300] }, { at: beginning(seed) });
    try {
      page.set();
      const { end } = showers.showerAt(page.wall, ASKED, page.wall);
      page.play(20 * SECOND); page.frame(100, end - page.wall - 5 * SECOND); page.play(5 * SECOND + SNOW.steps.lying);
      const had = total(page.depths('a'));
      let flying = 0;
      page.play(2 * SECOND); flying = page.weather.counts().flakes;
      page.play(flakes.after + flakes.fades);
      assert.ok(flying > 0, `seed ${seed}: no flake in the air`);
      const has = total(page.depths('a')); assert.ok(has <= had + EPS, `seed ${seed}: ${has - had} units more`);
    } finally { page.close(); }
  }
});

test('whoever stands under a window is in the dry, and in front of one or beside it is not', () => {
  let dry = 0, wet = 0;
  forSeeds('in the dry', 60, random => {
    // (Windows that are wide enough for snow: the next test has the others.)
    const windows = Object.fromEntries(Object.entries(someWindows(random, 4)).map(([id, [l, t, r, b]]) => [id, [l, t, Math.max(r, l + NARROW + 2 * INSET + S), b]])), page = lands(windows, { bottom: true });
    for (let k = 0; k < 20; k++) {
      const l = between(random, 5, W - 60), r = l + between(random, 20, 50), top = between(random, 30, H - 30);
      let over = 0, all = 0, unsure = 0;
      for (let x = l + S / 2; x < r; x += S) { const edge = edgeAt(windows, x, -100, top); all++; if (edge === undefined) unsure++; else if (edge) over++; }
      if (Math.abs(over / all - 0.5) < 0.15 + unsure / all) continue;
      const want = over / all > 0.5;
      if (want) dry++; else wet++;
      assert.equal(!!field.shelteredAt(page.field, l, r, top), want, `from ${l} to ${r} at ${top}, ${over} of ${all} covered: ${JSON.stringify(windows)}`);
    }
  });
  assert.ok(dry > 100 && wet > 100, `${dry} and ${wet} looked at`);
});

test('a window too narrow for snow keeps whoever stands under it dry, like any other', () => forSeeds('narrow', 4, (random, seed) => {
  const l = Math.round(between(random, 200, 330)), r = l + 2 * INSET + NARROW - 2 * S, page = lands({ low: [100, 250, 500, 380], thing: [l, 60, r, 100] }, { at: beginning(seed) }).snow();
  page.advance(page.started + 5 * MINUTE);
  assert.equal(page.sum('thing'), 0, 'no snow on it');
  assert.equal(field.shelteredAt(page.field, l, r, 200), true, 'somebody under it');
}));

test('flakes and lots draw from numbers of their own', () => {
  const real = Math.random;
  Math.random = () => { throw new Error('Math.random'); };
  try {
    const run = seed => { const page = lands({ a: [50, 150, 550, 300] }, { at: beginning(1), bottom: true }).snow().flurry({ seed }); page.play(20 * SECOND); return page; };
    const [one, again, other] = [run(5), run(5), run(6)];
    assert.deepEqual(one.all(), again.all());
    assert.deepEqual([...one.flakes.x], [...again.flakes.x]);
    assert.notDeepEqual([...one.flakes.x], [...other.flakes.x]);
  } finally { Math.random = real; }
});

test('with less motion some lies there from the first picture on', async () => {
  for (let seed = 1; seed <= 4; seed++) {
    const page = await weather({ a: [10, 200, 590, 300] }, { at: beginning(seed), calm: true });
    try { page.set(); page.frame(); assert.ok(page.sum('a') >= 5, `seed ${seed}: ${page.sum('a')} units`); } finally { page.close(); }
  }
});

// ---------- windows that move ----------
test('a window that is moved drops its share once and keeps the rest, and one that is closed drops all', () => forSeeds('dropped', 20, (random, seed) => {
  const at = beginning(seed), a = [40, 150, 300, 260], other = [350, 100, 560, 200], page = lands({ a, other }, { at }).snow();
  page.advance(at + between(random, 40 * SECOND, 5 * MINUTE));
  page.wall = page.field.at; page.now += 5 * SECOND; page.sync();
  const before = page.on('a'), had = page.sum('a'), rest = page.sum('other'), to = a.map((v, i) => v + (i % 2 ? 20 : 30));
  page.see({ a: to, other });
  page.now += 50;
  const chunks = page.sync(), fell = total(chunks.map(one => one.units));
  assert.ok(chunks.length > 0 && Math.abs(had - page.sum('a') - fell) < 1e-6 && fell >= moved.shaken * had - 1e-6, `${fell} fell of ${had}, and ${page.sum('a')} are left`);
  // (What would be left of a column that is too thin goes, too.)
  page.on('a').forEach((v, c) => { const left = before[c] * (1 - moved.shaken); assert.ok(Math.abs(v - (left < moved.remainder ? 0 : left)) < 1e-6, `column ${c}: ${v} of ${before[c]}`); });
  const kept = page.sum('a');
  page.see({ a: to.map((v, i) => v + (i % 2 ? 2 : 5)), other }); page.now += 50;
  assert.deepEqual(page.sync(), [], 'dragged on it drops more');
  assert.ok(Math.abs(page.sum('a') - kept) < 1e-6);
  page.see({ other });
  let down = 0;
  for (let t = 0; t <= moved.hangs + 200; t += 50) { page.now += 50; down += total(page.sync().map(one => one.units)); if (t < moved.hangs - 100) assert.equal(down, 0, 'it hangs in the air for a moment'); }
  assert.ok(down <= kept + 1e-6 && down >= kept - lumps.most * moved.least, `closed ${down} fell of ${kept}`);
  assert.ok(!page.field.heaps.has('a') && Math.abs(page.sum('other') - rest) < 1e-6);
}));

test('a window that grows, or that another one passes over, keeps its snow where it lies', () => forSeeds('stays', 20, (random, seed) => {
  const at = beginning(seed), a = [150, 150, 400, 260], page = lands({ a }, { at }).snow();
  page.advance(at + 3 * MINUTE);
  page.wall = page.field.at;
  const where = () => Object.fromEntries(page.on('a').map((v, c) => [Math.round((page.heap('a').x0 - a[0] - INSET) / S) + c, v])), lain = where(), wider = [a[0] - S * Math.round(between(random, 1, 30)), a[1], a[2] + S * Math.round(between(random, 0, 30)), a[3]];
  for (const windows of [{ a: wider }, { a: wider, over: [200, 100, 330, 300] }, { a: wider, over: [300, 130, 420, 180] }, { a: wider }]) { page.see(windows); page.now += 700; assert.deepEqual(page.sync(), []); }
  const now = where();
  for (const c in lain) assert.ok(Math.abs(now[c] - lain[c]) < 1e-6, `column ${c} had ${lain[c]} and has ${now[c]}`);
  sound(page, 'then');
}));

// One of a number of things happens to the windows, as on a real desktop: to and fro, one over the other, small, large, gone and back again.
function shuffle(random, windows, put, n) {
  const next = { ...windows }, ids = Object.keys(next), id = oneOf(random, ids), one = next[id];
  const what = random(), shift = (dx, dy) => { next[id] = [one[0] + dx, one[1] + dy, one[2] + dx, one[3] + dy].map(v => Math.round(v) + 0); };      // (+ 0: no -0)
  if (!ids.length || (what < 0.12 && ids.length < 7)) next[`n${n}`] = someWindow(random);
  else if (what < 0.4) shift(between(random, -90, 90), between(random, -70, 70));
  else if (what < 0.5) shift(between(random, -2, 2), between(random, -2, 2));
  else if (what < 0.65) { const side = oneOf(random, [0, 1, 2, 3]); next[id] = one.map((v, i) => (i === side ? Math.round(v + between(random, -40, 40)) + 0 : v)); if (next[id][2] - next[id][0] < 20 || next[id][3] - next[id][1] < 20) next[id] = one; }
  else if (what < 0.75) { delete next[id]; put[id] = one; }
  else if (what < 0.85) { const back = oneOf(random, Object.keys(put)); if (back) { next[back] = random() < 0.6 ? put[back] : someWindow(random); delete put[back]; } }
  else if (what < 0.93) { delete next[id]; next[id] = one; }                                  // (to the front)
  else if (what < 0.96) next[id] = [0, 0, W, H - 20];
  else if (what < 0.98) { for (const gone of ids) { put[gone] = next[gone]; delete next[gone]; } }      // (another desktop)
  else next[id] = someWindow(random);
  return next;
}

// Minutes of it, looked at after every step. `flips`: the bottom of the screen is switched on and off, too.
function wild(random, seed, { minutes = 2, flips = false } = {}) {
  let bottom = random() < 0.5, offSince = bottom ? null : 0, came = 0, went = 0, n = 0, air = [];
  const page = lands(someWindows(random, 4), { at: beginning(seed), bottom }).snow().flurry({ seed, wind: between(random, -0.2, 0.2) }), put = {}, all = () => page.sum() + slid() + page.aside() + total([...page.field.away.values()].map(heap => total([...heap.h.slice(0, heap.n)])));
  // (What slides over the new end of a window that was made narrower: about to fall, or a lump that nobody has taken yet. engine/weather/ends.js)
  const slid = () => total([...page.field.heaps.values()].flatMap(({ slides }) => (slides ?? []).map(({ owed }) => owed))) + total(page.field.falls.map(one => one.units));
  const has = heap => total([...heap.h.slice(0, heap.n)]);
  for (let t = 0, ms = 0; t < minutes * MINUTE; t += ms) {
    const gap = random() < 0.003, was = page.windows, what = `after ${(t / SECOND).toFixed(1)} s`;
    ms = gap ? Math.round(between(random, 3, 30) * SECOND) : oneOf(random, [16, 50, 100, 250]);
    if (random() < 0.08) page.see(shuffle(random, page.windows, put, ++n));
    if (flips && random() < 0.004) { page.advance(); field.setBottom(page.field, bottom = !bottom); offSince = bottom ? null : page.now; }
    if (t > 5 * MINUTE + 20 * SECOND && random() < 0.001) page.snow();
    page.now += ms; page.wall += ms;
    // The windows: nothing comes of it, what is gone fell off or was too little to stay, and whoever wasn't touched keeps all.
    const before = all(), each = new Map([...page.field.heaps].map(([id, heap]) => [id, has(heap)])), hung = new Set([...page.field.heaps.values()].filter(heap => heap.goneAt != null).map(heap => heap.owner)), aside = page.aside();
    const fell = page.sync(gap), lost = before - all() - total(fell.map(one => one.units)), over = field.goneOver(page.field), lumpsNow = [...fell, ...over];
    assert.ok(lost >= -1e-6, `${what}: ${-lost} units more than before`);
    // (What a window that came back has no room for is gone a moment later.)
    if (was === page.windows && !hung.size) assert.ok((Math.abs(lost) < 1e-6 || (!page.aside() && Math.abs(lost - aside) < 1e-6)) && !fell.length, `${what}: ${lost} units gone and ${fell.length} lumps from windows that stay as they are`);
    went += total(lumpsNow.map(one => one.units)) + lost;
    for (const { x, y, units, to, toY } of lumpsNow) assert.ok([x, y, units, toY].every(Number.isFinite) && units > 0 && toY >= y && (to === null || page.field.heaps.has(to)), `${what}: a lump at (${x}, ${y}) with ${units} units, down to ${to} at ${toY}`);
    // What lies there lies on the top of its window, where that shows; only for a moment it hangs where one was.
    for (const heap of page.field.heaps.values()) {
      const window = page.windows[heap.owner];
      if (heap.owner === 'floor') { assert.equal(heap.y, H - 20); continue; }
      if (!window) { assert.ok(heap.goneAt != null && page.now - heap.goneAt <= moved.hangs + ms, `${what}: ${heap.owner} is gone and its snow still in the air`); continue; }
      assert.equal(heap.y, window[1], `${what}: how high ${heap.owner} is`);
      heap.h.slice(0, heap.n).forEach((v, c) => { const x = heap.x0 + (c + 0.5) * S; assert.ok(!(v > 0) || (x > window[0] && x < window[2]), `${what}: snow at ${x}, beside ${heap.owner}, ${window}`); });
    }
    // The clock: what comes is no more than the lots of that time.
    let had = page.sum() + slid();
    page.advance();
    const more = page.sum() + slid() - had;
    came += more;
    if (offSince === null || page.now - offSince > clearing.heaps + ms) assert.ok(more >= -1e-6 && more <= lotsIn(ms) * LOT, `${what}: ${more} units more within ${ms} ms`);
    if (offSince !== null && page.now - offSince > clearing.heaps + ms) assert.equal(page.sum('floor'), 0, `${what}: some lies at the bottom, which is switched off`);
    falling.stepFlakes(page.flakes, page.field, world.windowList(), Math.min(ms, SNOW.steps.longest), page.now);
    // Lumps come down, and hands touch it.
    air.push(...lumpsNow.map(one => ({ one, at: page.now + Math.sqrt(2 * (one.toY - one.y) / S / lumps.gravity) * SECOND })));
    for (const { one } of air.filter(({ at }) => at <= page.now)) { had = page.sum(); field.land(page.field, one); const stayed = page.sum() - had; assert.ok(stayed >= -1e-9 && stayed <= one.units * lumps.leaves + 1e-6, `${what}: ${stayed} of ${one.units} stayed`); came += stayed; }
    air = air.filter(({ at }) => at > page.now);
    if (random() < 0.1) {
      const heap = oneOf(random, [...page.field.heaps.values()]), x = heap.x0 + between(random, -2, heap.n + 2) * S, units = between(random, 0, 4), hand = oneOf(random, ['take', 'put', 'press', 'tell']);
      had = page.sum();
      if (hand === 'take') { const got = field.take(page.field, heap, x, units); assert.ok(got >= 0 && got <= units && Math.abs(had - page.sum() - got) < 1e-6, `${what}: took ${got}`); went += got; }
      if (hand === 'put') { const got = field.put(page.field, heap, x, units, page.wall); assert.ok(got >= 0 && got <= units && Math.abs(page.sum() - had - got) < 1e-6, `${what}: put ${got}`); came += got; }
      if (hand === 'press') { field.press(page.field, heap, x, 1); assert.ok(page.sum() <= had + 1e-9); went += had - page.sum(); }
      if (hand === 'tell') field.tell(page.field, heap, x);
    }
    sound(page, what, offSince !== null && page.now - offSince <= clearing.heaps + ms);
  }
  // (Each step was right to a millionth, and rounding is far below that: some thousand steps, sums of some thousand numbers.)
  assert.ok(Math.abs(came - went - all()) < 1e-3, `${came} units came, ${went} went and ${all()} are there`);
  return page;
}
test('windows that move, grow, shrink, close, come back and overlap: no snow in the air, none beside a window, none from nowhere, and the sums fit', () => forSeeds('wild', 16, (random, seed) => { wild(random, seed); }));

test('and then no place stays bare where it can snow', () => forSeeds('holes', 10, (random, seed) => {
  const page = wild(random, seed, { minutes: 1 });
  // (An own window with nothing near it, so that some of every page is in the open.)
  page.see({ ...page.windows, last: [40, 60, 560, 300] }); page.flakes = null;
  for (let k = 0; k < 2; k++) { page.now += 5 * SECOND; page.sync(); page.snow(); page.wall += 5 * MINUTE; page.advance(); }
  for (const [id, [l, t, r]] of Object.entries(page.windows)) {
    const heap = page.heap(id), others = Object.entries(page.windows).filter(([other]) => other !== id);
    if (!heap || t < ROOM + S || t >= H - 20 || r - l < 2 * NARROW) continue;
    // (At its ends it runs out.)
    for (let c = 20; c < heap.n - 20; c++) {
      const x = heap.x0 + (c + 0.5) * S;
      if (x < 4 * S || x > W - 4 * S || others.some(([, [l2, t2, r2, b2]]) => x > l2 - 4 * S && x < r2 + 4 * S && t2 <= t && (t2 < t || b2 > t))) continue;
      assert.ok(heap.h[c] > 0.1, `column ${c} of ${id} has ${heap.h[c]} of ${heap.cap[c]}`);
    }
  }
}));

// ---------- the bottom of the screen ----------
test('switched off nothing ever lies at the bottom, and the flakes fall on past it', () => forSeeds('no bottom', 6, (random, seed) => {
  const windows = { a: [200, 150, 400, 250] }, page = lands(windows, { at: beginning(seed), listens: true }).snow().flurry({ seed }), floor = page.heap('floor');
  let past = 0;
  page.play(MINUTE, 66, () => {
    assert.equal(page.sum('floor'), 0);
    page.canvas.wipe(); falling.drawNear(page.flakes);
    for (const [, y] of page.canvas.boxes) if (y > H - 20 + 4 * S) past++;
    if (random() < 0.05) {
      const x = between(random, 10, W - 10);
      field.tell(page.field, floor, x);
      assert.equal(field.put(page.field, floor, x, 3, page.wall), 0);
      field.land(page.field, { x, units: 9, got: page.wall, to: 'floor', toY: H - 20 });
    }
  });
  assert.ok(past > 0, 'no flake past it');
}));

test('the bottom switched on and off, again and again', () => forSeeds('flips', 8, (random, seed) => { wild(random, seed, { flips: true }); }));

// ---------- pictures that are lost ----------
test('when the browser has lost its pictures the next one has the snow again', async () => {
  const { look } = await import('../engine/lost.js');
  look();
  forSeeds('lost', 4, (random, seed) => {
    const page = lands({ a: [40, 150, 300, 260], b: [250, 220, 560, 330] }, { at: beginning(seed), bottom: true }).snow();
    page.advance(page.wall + 3 * MINUTE); page.wall = page.field.at;
    const had = new Map(page.draw().dots);
    assert.ok(had.size > 500, 'nothing was drawn');
    lose();
    assert.ok(look(), 'nobody noticed');
    page.now += 16;
    const now = page.draw().dots;
    assert.equal(now.size, had.size, 'as much of it');
    for (const [dot, color] of had) assert.equal(now.get(dot), color);
  });
});

// ---------- the whole weather, with companions ----------
// (Last: this brings a page of its own, whose canvases paint nothing.)
test('a snowman at the bottom goes with the snow when that is switched off, and both can come again', async () => {
  otherCanvases();
  const { open, bring, close } = await import('./lib/snow-stage.mjs');
  await bring('fox');
  const page = await open({ a: [200, 300, 1300, 700] }), men = () => hooks.weather.snowmen().men.length, lying = () => total(page.depths('floor'));
  const set = bottom => page.weather.set({ kind: 'snow', often: ASKED, started: page.wall, bottom });
  try {
    page.snow(); await page.pass(3.5 * MINUTE); await page.lie();
    const fox = page.add('fox', 'floor', 700);
    await page.play(500);
    for (let again = 0; again < 2; again++) {
      const build = hooks.weather.builds(fox, null, true);
      assert.ok(build, 'none can be built');
      await page.act(fox, build); await page.play(2 * SECOND, 50);
      assert.equal(men(), 1);
      // To and fro while it is on its way out, too.
      set(false); await page.play(2 * SECOND, 50); set(true); await page.play(SECOND, 50);
      set(false); await page.play(clearing.heaps + SECOND, 50);
      assert.equal(lying(), 0); assert.equal(men(), 0);
      await page.play(20 * SECOND, 100);
      assert.equal(lying(), 0);
      set(true); await page.pass(4 * MINUTE); await page.lie();
      assert.ok(lying() > 0);
    }
    assert.deepEqual(page.errors, []);
  } finally { close(); }
});
