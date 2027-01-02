// Where the snow on a window ends (engine/weather/ends.js): what somebody leaves at an end of its edge slides over it and falls past the window's side, until it slopes down there as snow does that fell.
//   node --test tools/weather-ends.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { lands, weather, field as snow, hooks, SNOW, env, forSeeds, between, oneOf, beginning, SECOND, MINUTE, ASKED } from './lib/snow-lands.mjs';
import { lay } from './lib/snow-lays.mjs';
import { slopesOf } from '../engine/weather/ends.js';

const { from: steep, fresh, rests } = slopesOf(SNOW), { ball, lumps } = SNOW, TINY = 1e-6, WIDE = { w: 1500, h: 700 };
const lies = heap => Array.from({ length: heap.n }, (_, c) => heap.h[c] + heap.trod[c]), sum = list => list.reduce((all, v) => all + v, 0), units = page => sum([...page.field.heaps.values()].map(heap => sum(lies(heap)) + sum((heap.slides ?? []).map(one => one.owed))));
// How high it lies from an end inward: side -1 is the left one, 1 the right one.
const inward = (heap, side) => (side < 0 ? lies(heap) : lies(heap).reverse());
const isWall = row => row.slice(0, steep.length).some((tall, d) => tall > steep[d] + TINY), slopes = row => row.slice(0, rests.length).every((tall, d) => tall <= rests[d] + 0.3);
// A ball of so many units in radius bursts at column c, as ball.js has it. How many units stay.
function bursts({ field }, heap, c, r) {
  const n = Math.round(2 * r), all = ball.holds * r ** 2 * lumps.leaves;
  return sum(Array.from({ length: n }, (_, i) => snow.put(field, heap, heap.x0 + (Math.max(0, Math.min(heap.n - 1, Math.round(c + i - (n - 1) / 2))) + 0.5) * field.S, all * snow.shareOf(i, n), field.at)));
}
// A window's box on the way from one to the other.
const between2 = (from, to) => part => from.map((v, i) => Math.round(v + (to[i] - v) * part));
// Snow lies there, after a shower of so long; from then on it is dry (`wet`: it goes on).
function snowed(windows, ms, { at = beginning(1), wet = false, ...more } = {}) {
  const page = lands(windows, { ...WIDE, at, ...more });
  for (let t = at; t < at + ms;) snow.advance(page.field, t += 250, ASKED, at);
  page.started = wet ? at : 0;
  return page;
}
// On for so long, in steps of `each`. Gives the lumps that went over an end meanwhile: [{ at, x, units, ... }].
function on(page, ms, each = 50) {
  const gone = [];
  for (let left = ms, t = 0; left > 0; left -= each) {
    page.now += Math.min(each, left); page.sync();
    snow.advance(page.field, page.field.at + Math.min(each, left), ASKED, page.started); t += Math.min(each, left);
    gone.push(...snow.goneOver(page.field).map(lump => ({ ...lump, at: t })));
  }
  return gone;
}

test('what a snowball leaves at the end of a window slides over it and falls past its side, until snow slopes down there: within two seconds, not at once, and then no more', () => forSeeds('bursts', 24, (random, seed) => {
  const size = oneOf(random, [2, 3, 4, 5]), wide = Math.round(between(random, 45, 260)) * size, l = 100, box = [l, 200, l + wide, 420], side = oneOf(random, [-1, 1]);
  const page = snowed({ a: box }, oneOf(random, [0, 30, 100, 200]) * SECOND, { at: beginning(seed), size, w: 1600 }), heap = page.heap('a'), r = between(random, 10, 15), far = between(random, 0, 6);
  bursts(page, heap, side < 0 ? far : heap.n - 1 - far, r);
  const all = units(page);
  assert.ok(isWall(inward(heap, side)), 'nothing stood there like a wall');
  const soon = on(page, 200);
  assert.ok(isWall(inward(heap, side)), 'gone in one go');
  const gone = [...soon, ...on(page, 1800)], row = inward(heap, side);
  assert.ok(slopes(row), `two seconds later: ${row.slice(0, 16).map(v => v.toFixed(1))}`);
  assert.ok(gone.length >= 3, `${gone.length} lumps`);
  for (const { x, y, at } of gone) assert.ok((side < 0 ? x < box[0] : x > box[2]) && y < box[1] && at <= 2000, `one at ${x}, ${y} after ${at} ms`);
  assert.ok(Math.abs(all - units(page) - sum(gone.map(one => one.units))) < 1e-6 * all, `${all} units, now ${units(page)} and ${sum(gone.map(one => one.units))} fell`);
  assert.equal(on(page, 2 * MINUTE, 250).length, 0, 'more of it later');
  assert.ok(slopes(inward(heap, side)), `later: ${inward(heap, side).slice(0, 16).map(v => v.toFixed(1))}`);
}));

test('however long the steps are, it comes to the same; and after a gap nothing stands there either', () => forSeeds('steps', 12, (random, seed) => {
  const r = between(random, 9, 14), far = between(random, 0, 8), ms = between(random, 300, 2500), rows = [50, 16, 250, 1e9].map(each => {
    const page = snowed({ a: [100, 200, 700, 420] }, 60 * SECOND, { at: beginning(seed) }), heap = page.heap('a');
    bursts(page, heap, heap.n - 1 - far, r);
    return { each, gone: sum(on(page, ms, each).map(one => one.units)), row: lies(heap), all: units(page) };
  });
  for (const { each, row, gone, all } of rows) {
    assert.ok(Math.abs(gone + all - rows[0].gone - rows[0].all) < 1e-6 * all);
    if (each > ms) assert.ok(ms < SNOW.slips.within || !isWall([...row].reverse()));      // (what lies further in settles in less detail then)
    else row.forEach((tall, c) => assert.ok(Math.abs(tall - rows[0].row[c]) < 1.3, `column ${c} of ${row.length}: ${tall} and ${rows[0].row[c]}`));
  }
}));

test('snow that fell is never too steep there, however much of it', () => forSeeds('fell', 10, (random, seed) => {
  const wide = Math.round(between(random, 45, 1200)), at = beginning(seed), page = lands({ a: [100, 200, 100 + wide, 420] }, { ...WIDE, at }), heap = page.heap('a'), times = oneOf(random, [1, 3]);
  // (As if somebody had just touched it: else nobody looks.)
  for (let t = at; t < at + 6 * MINUTE;) { heap.loose = true; snow.advance(page.field, t += 250, ASKED, at, times); assert.equal(page.field.falls.length + (heap.slides?.length ?? 0), 0, `after ${(t - at) / 1000} s`); }
}));

test('it slides only where the edge ends: not where a window is in front of it or stands beside it, where the page ends, or at the bottom of the screen; but beside a camera notch', () => {
  const stands = (windows, more, owner, c) => {
    const page = snowed(windows, 60 * SECOND, { ...more, bottom: true }), heap = page.heap(owner), at = c(heap);
    bursts(page, heap, at, 12);
    const all = units(page), gone = on(page, 2 * SECOND);
    assert.ok(Math.abs(all - units(page) - sum(gone.map(one => one.units))) < 1e-6 * all);
    return { gone, high: heap.h[at] + heap.trod[at] };
  };
  const last = heap => heap.n - 1, lastSeen = heap => heap.show.lastIndexOf(1);
  for (const [what, ...its] of [
    ['in front', { a: [100, 200, 600, 420], b: [450, 100, 900, 500] }, {}, 'a', lastSeen],
    ['beside it', { a: [100, 200, 600, 420], b: [600, 100, 900, 500] }, {}, 'a', last],
    ['the page', { a: [1000, 200, 1700, 420] }, { cut: true }, 'a', last],
    ['the bottom', { a: [100, 200, 600, 420] }, {}, 'floor', last],
  ]) {
    const { gone, high } = stands(...its);
    assert.equal(gone.length, 0, what); assert.ok(high > 4, `${what}: ${high}`);
  }
  const notch = stands({ a: [100, 60, 1400, 420] }, { notch: [700, 50, 860] }, 'a', heap => heap.limit.indexOf(0) - 1);
  assert.ok(notch.gone.length > 2 && notch.high < 2, `${notch.gone.length} lumps, ${notch.high} units`);
  // (Two side by side: over the end of one onto the other.)
  const beside = stands({ a: [100, 200, 600, 420], b: [606, 200, 1000, 420] }, {}, 'a', last);
  assert.ok(beside.gone.length > 2 && beside.gone.every(({ to, off }) => off === 'b' || to === 'b'), JSON.stringify(beside.gone.map(({ to }) => to)));
});

test('whatever is done to the snow, also when windows change their size, two seconds later no edge ends in a wall, and none of it is lost', () => forSeeds('mixed', Number(process.env.MANY ?? 40), (random, seed) => {
  // (Not in front of each other's ends: what leans on a window stays.)
  const y = () => Math.round(between(random, 150, 300)), size = oneOf(random, [2, 3, 4]), windows = { a: [60, y(), 60 + Math.round(between(random, 45, 200)) * size, 640], b: [900, y(), 900 + Math.round(between(random, 45, 170)) * size, 640] };
  const page = snowed(windows, between(random, 0, 250) * SECOND, { at: beginning(seed), size, w: 1700, wet: random() < 0.3 }), heaps = ['a', 'b'].map(page.heap);
  // (While it snows there gets more of it; and what comes into a print only fills that.)
  const goesOn = ms => { const has = units(page), gone = on(page, ms), now = units(page) + sum(gone.map(one => one.units)); for (const { x, off } of gone) { const [l, , r] = windows[off]; assert.ok(x < l || x > r, `${off}: at ${x}`); } if (!page.started) assert.ok(Math.abs(now - has) < 1e-6 * (1 + has), `${now} units and not ${has}`); };
  for (let i = 0; i < 14; i++) {
    const heap = oneOf(random, heaps), near = Math.floor(between(random, 0, 14)), c = random() < 0.7 ? (random() < 0.5 ? near : heap.n - 1 - near) : Math.floor(random() * heap.n), x = heap.x0 + (c + 0.5) * size, what = i > 11 ? 'size' : oneOf(random, ['ball', 'lump', 'press', 'kick', 'back', 'size']);
    // (Made narrower or wider at either end, or at both, in some frames or at once; the last two times, too, so that nobody touches it afterwards.)
    if (what === 'size') {
      const [low, high] = heap.owner === 'a' ? [60, 860] : [900, 1640], [l, t, r, b] = windows[heap.owner], least = 45 * size, steps = oneOf(random, [1, 6]);
      const from = random() < 0.6 ? Math.round(between(random, low, Math.min(r, high) - least)) : l, to = from === l || random() < 0.3 ? Math.round(between(random, from + least, high)) : Math.max(r, from + least);
      for (let i = 1; i <= steps; i++) { windows[heap.owner] = between2([l, t, r, b], [from, t, to, b])(i / steps); page.see(windows); page.now += 16; page.sync(); }
    } else if (what === 'ball') bursts(page, heap, c, between(random, 5, 14));
    else if (what === 'lump') snow.land(page.field, { x, units: between(random, 5, 45), got: page.field.at, to: heap.owner, toY: heap.y });
    else if (what === 'press') snow.press(page.field, heap, x, 1, 0.02);
    else for (let k = 0; k < 5; k++) { const some = snow.take(page.field, heap, x + k * size, between(random, 1, 5)); if (what === 'kick') snow.put(page.field, heap, x - 3 * size, some, page.field.at); else snow.putBack(page.field, heap, x + k * size, some, page.field.at); }
    goesOn(i === 11 ? 20 * SECOND : between(random, 0, 700));
  }
  goesOn(2 * SECOND);
  for (const heap of heaps) for (const side of [-1, 1]) { const row = inward(heap, side); assert.ok(!isWall(row), `${heap.owner}, ${side}: ${row.slice(0, 16).map(v => v.toFixed(1))}`); }
}));

test('windows that are full to the top slide at both ends alike, once, also small ones and while it snows on; and each has lost what came off it', () => forSeeds('full', 10, (random, seed) => {
  const wide = () => Math.round(between(random, 45, 130)) * 3, windows = { a: [60, 200, 60 + wide(), 640], b: [600, 260, 600 + wide(), 640], c: [1150, 230, 1150 + wide(), 640] };
  const page = snowed(windows, 100 * SECOND, { at: beginning(seed), w: 1700, wet: true }), heaps = Object.keys(windows).map(page.heap), over = (gone, id, side) => sum(gone.filter(one => one.off === id && (side < 0) === (one.x < windows[id][0])).map(one => one.units));
  lay(page.field);
  for (const heap of heaps) { snow.take(page.field, heap, heap.x0 + heap.n / 2 * 3, 2); snow.put(page.field, heap, heap.x0 + heap.n / 2 * 3, 2, page.field.at); }
  const had = heaps.map(heap => sum(lies(heap))), gone = on(page, 2 * SECOND);
  heaps.forEach((heap, i) => {
    const [left, right] = [-1, 1].map(side => over(gone, heap.owner, side)), now = sum(lies(heap));
    assert.ok(left > 50 && Math.abs(left - right) < 0.15 * left, `${heap.owner}, ${heap.n} columns: ${left} over the left end, ${right} over the right one`);
    // (It snows on: a little more of it than before, and never less.)
    assert.ok(now + left + right > had[i] - 1e-6 * had[i] && now + left + right < had[i] + 0.1 * had[i], `${heap.owner} had ${had[i]}, now ${now}, and ${left + right} went over`);
  });
  const later = on(page, MINUTE);
  assert.equal(later.length, 0, `${later.length} lumps later, the last after ${later.at(-1)?.at} ms`);
}));

// Dry, and the windows as somebody drags them, a frame each: windows(share of the way). Then so long. Gives what went over an end: [{ at, units, ... }], `at` counted from when they stood still.
function drags(page, windows, ms, { steps = 20, each = 50 } = {}) {
  const gone = [], step = (ms, at) => { page.now += ms; page.sync(); snow.advance(page.field, page.field.at + ms, ASKED, page.started); gone.push(...snow.goneOver(page.field).map(lump => ({ ...lump, at }))); };
  for (let i = 1; i <= steps; i++) { page.see(windows(i / steps)); step(16, i === steps ? 0 : -1); }
  for (let t = each; t <= ms; t += each) step(each, t);
  return gone;
}
const { still, within } = SNOW.slips;
const isCut = row => row.slice(0, fresh.length).some((tall, d) => tall > fresh[d] + TINY);
test('a window made narrower while snow lies on it: once it stands still it slides over the new end as after a burst, and is the same everywhere else', () => forSeeds('narrower', 24, (random, seed) => {
  const size = oneOf(random, [2, 3, 4, 5]), wide = 240 * size, box = [100, 200, 100 + wide, 420], side = oneOf(random, [-1, 1]), ms = between(random, 90, 200) * SECOND, by = Math.round(between(random, 30, 150)) * size;
  const page = snowed({ a: box }, ms, { at: beginning(seed), size, w: 1600 }), lain = on(page, 20 * SECOND, 250), heap = page.heap('a'), other = side < 0 ? 1 : -1, to = side < 0 ? [box[0] + by, 200, box[2], 420] : [box[0], 200, box[2] - by, 420];
  const way = part => ({ a: between2(box, to)(part) }), gone = drags(page, way, 0);
  assert.equal(lain.length + gone.length, 0, 'it slides while it is dragged');
  const cut = inward(heap, side), far = inward(heap, other), all = units(page), steps = drags(page, () => way(1), 2 * SECOND, { steps: 1 });
  if (!isCut(cut)) { assert.equal(steps.length, 0, 'not steep, and it slides'); assert.deepEqual(inward(heap, side), cut); return; }
  const row = inward(heap, side), edge = way(1).a;
  assert.ok(slopes(row), `two seconds later: ${row.slice(0, 16).map(v => v.toFixed(1))}, cut off ${cut.slice(0, 16).map(v => v.toFixed(1))}`);
  assert.ok(steps.length > 0 && steps[0].at >= still && steps.at(-1).at <= still + within + 100, `from ${steps[0]?.at} to ${steps.at(-1)?.at} ms`);
  for (const { x } of steps) assert.ok(side < 0 ? x < edge[0] : x > edge[2], `one at ${x}`);
  assert.ok(Math.abs(all - units(page) - sum(steps.map(one => one.units))) < 1e-6 * all);
  const later = inward(heap, side);
  assert.deepEqual(later.slice(rests.length), cut.slice(rests.length), 'further in'); assert.deepEqual(inward(heap, other).slice(0, 60), far.slice(0, 60), 'the other end');
  assert.equal(drags(page, () => way(1), MINUTE, { steps: 1, each: 250 }).length, 0, 'more of it later');
}));

test('a new end is one also at a camera notch, beside a window that goes, and out from under one in front; after a gap it slid long ago', () => {
  const box = [100, 200, 900, 420], hill = (page, at, r = 14) => { const heap = page.heap('a'), c = at(heap); bursts(page, heap, c, r); page.play(20 * SECOND, 250); snow.goneOver(page.field); return heap; }, middle = heap => heap.n >> 1, x = heap => heap.x0 + (heap.n >> 1) * page().S;
  let its = null; const page = () => its;
  const begins = (windows, more) => { its = snowed(windows, 60 * SECOND, more); return its; };
  const slid = (page, heap, side, ms = 2 * SECOND, windows = page.windows) => { const gone = drags(page, () => windows, ms, { steps: 1 }), row = inward(heap, side); assert.ok(!isCut(row), row.slice(0, 16).map(v => v.toFixed(1)).join()); return gone; };
  // Its end is behind a window when it is made narrower there, and nothing slides; then that one goes.
  let p = begins({ a: box }), heap = hill(p, middle), end = x(heap);
  const front = [end - 60, 100, end + 500, 500], short = [box[0], 200, end + 4, 420];
  drags(p, () => ({ a: box, f: front }), 300, { steps: 1 });
  assert.equal(drags(p, () => ({ a: short, f: front }), 3 * SECOND, { steps: 1 }).filter(({ off }) => off === 'a').length, 0, 'behind another one');
  assert.ok(isCut(inward(heap, 1)));
  assert.ok(slid(p, heap, 1, 2 * SECOND, { a: short, z: [1200, 500, 1400, 600] }).some(({ off }) => off === 'a'), 'uncovered');
  // It leant on a window right beside it, and that one is taken away.
  p = begins({ a: [box[0], 200, 500, 420], f: [500, 60, 900, 500] }); heap = hill(p, heap => heap.n - 3);
  assert.ok(isCut(inward(heap, 1)), 'it leans on it');
  assert.ok(slid(p, heap, 1, 2 * SECOND, { a: [box[0], 200, 500, 420], f: [800, 60, 1200, 500] }).some(({ off }) => off === 'a'), 'beside it nothing any more');
  // Up beside the notch with it: there is no room below that.
  p = begins({ a: [100, 60, 1400, 420] }, { notch: [700, 20, 860] }); heap = hill(p, heap => Math.floor((690 - heap.x0) / p.S));
  p.notch = [700, 55, 860];
  assert.ok(slid(p, heap, 1, 2 * SECOND, { a: [100, 61, 1400, 420] }), 'notch');
  const c = heap.limit.indexOf(0) - 1;
  assert.ok(c > 0 && !isCut(lies(heap).slice(0, c + 1).reverse()), 'at the notch');
  // Nobody saw it: nothing of it is to be seen when they come back.
  p = begins({ a: box }); heap = hill(p, middle);
  p.see({ a: [box[0], 200, x(heap), 420] }); p.now += 5 * MINUTE; p.sync(true);
  assert.ok(!isCut(inward(heap, 1)) && !heap.slides, 'after a gap');
});

test('it is seen to slide: frames are asked for until the last of it is down, and half of what fell lies further down then', async () => {
  const page = await weather({ low: [500, 330, 1000, 380], a: [100, 150, 600, 300] }, { w: 1100 }), edge = { id: 'a:top', ownerId: 'a', geom: () => ({ y: 150 }) };
  page.set({ started: 0 });
  page.play(100);
  assert.equal(page.weather.level(), 'still');
  for (let i = 0; i < 24; i++) hooks.weather.put(edge, 595 - (i + 0.5) * env.S, 8 * (1 - i / 30), page.wall);
  const was = page.sum('a');
  assert.equal(page.weather.level(), 'active');
  let ms = 0;
  for (; page.weather.level() === 'active' && ms < 10000; ms += 16) page.frame(16);
  assert.ok(ms > 800 && ms < 3000, `${ms} ms`);
  const fell = was - page.sum('a'), came = page.sum('low');
  assert.ok(fell > 20, `${fell} units`); assert.ok(Math.abs(came - fell * lumps.leaves) < 1e-6 * fell, `${came} of ${fell}`);
  // The same for a window made narrower: from then on until the last of it is down.
  for (let i = 0; i < 40; i++) hooks.weather.put(edge, 350 + (i - 20) * env.S, 6 * (1 - Math.abs(i - 20) / 40), page.wall);
  page.play(30 * SECOND, 100);
  assert.equal(page.weather.level(), 'still');
  const lay = page.sum('low');
  page.see({ low: [350, 330, 1000, 380], a: [100, 150, 350, 300] }); page.frame(16);
  for (ms = 0; page.weather.level() === 'active' && ms < 10000; ms += 16) page.frame(16);
  assert.ok(ms > still + 800 && ms < 3000, `${ms} ms`); assert.ok(page.sum('low') > lay, 'none of it came down below');
  // (Switched off meanwhile it is over, too, and nothing asks for frames for ever.)
  for (let i = 0; i < 24; i++) hooks.weather.put(edge, 595 - (i + 0.5) * env.S, 8, page.wall);
  page.frame(16); page.set({ kind: 'off' }); page.play(12 * SECOND, 100);
  assert.equal(page.weather.level(), 'still');
  page.close();
});
