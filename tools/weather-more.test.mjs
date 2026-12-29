// More snow at once, for whoever asks for it ("More snow now", engine/weather/helpings.js): how much a helping is and that it only ever adds, that pages show the same whenever they hear of it, and the bottom of the
// screen in front of windows. (What is saved and what the button does: tools/weather-slot.test.mjs, menu-everyone.test.mjs.)   node --test tools/weather-more.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lands, weather, field, beginning, between, forSeeds, someWindows, showers, hooks, SNOW, ASKED, SECOND, MINUTE, S, W } from './lib/snow-lands.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { holdIdle } from '../engine/companion.js';

const { showers: { asked }, settling: { lasts }, more: { helping }, melting: { replay }, playing } = SNOW;
const TWO = { a: [60, 150, 360, 260], b: [380, 100, 590, 300] }, PLACES = ['a', 'b', 'floor'];
const sum = list => list.reduce((all, v) => all + v, 0), furthest = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);
// What lies there at this very moment, column by column, in one list. (Chosen once more it brings the field up to now.)
const lies = (page, chosen) => { page.set(chosen); return PLACES.flatMap(id => page.depths(id)); };
// A page without flakes, so that everything there is comes by the clock: in it a shower began `ago`, and it is told of this.
async function page(chosen, { at = beginning(1), windows = TWO, ...more } = {}) {
  const it = await weather(windows, { at, saves: true, bottom: true, ...more });
  if (chosen) it.set(chosen);
  return it;
}
async function closing(pages, does) { try { return await does(); } finally { for (const one of pages) one.close(); } }

test('a helping is about as much as falls in two minutes, and all of it settles in a moment', async () => {
  assert.equal(helping, 2 * MINUTE);
  let falls = 0, comes = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const at = beginning(seed), on = { started: at };
    const a = await page(on, { at }); a.play(helping, 250); falls += sum(lies(a, on)) - sum(a.depths('floor')); a.close();
    const b = await page(on, { at }); b.frame(33); b.set({ ...on, more: 1 }); b.play(lasts + 100, 33); comes += sum(lies(b, { ...on, more: 1 })) - sum(b.depths('floor')); b.close();
  }
  assert.ok(comes > 0.75 * falls && comes < 1.25 * falls, `${comes} units on the windows, ${falls} in two minutes`);
});

test('told of one more, an open page shows it settling, at the full pace, and then no more comes and the pace is as before', async () => {
  const at = beginning(2), on = { started: at }, a = await page(on, { at });
  await closing([a], () => {
    a.play(5 * SECOND, 250);
    const calm = a.weather.level(), before = sum(lies(a, on)), steps = [];
    a.set({ ...on, more: 1 });
    a.frame(33);
    assert.equal(a.weather.level(), 'active');
    for (let t = 33; t < lasts; t += 100) { a.frame(100); steps.push(sum(PLACES.flatMap(id => a.depths(id)))); }
    const all = steps.at(-1) - before;
    assert.ok(all > 100, `${all} units`);
    assert.ok(steps[3] - before < 0.35 * all && steps[8] - before > 0.2 * all && steps[8] - before < 0.8 * all, `${steps.map(v => Math.round(v - before))}`);
    steps.reduce((was, v) => { assert.ok(v >= was - 0.01); return v; }, before);
    // (On a narrow window there isn't room for all of it: that lies there for a moment, too, and sinks.)
    for (let ms = lasts; ms < lasts + 5 * SECOND && a.weather.level() === 'active'; ms += 100) a.frame(100);
    assert.equal(a.weather.level(), calm);
    const then = sum(lies(a, { ...on, more: 1 }));
    a.play(3 * SECOND, 50);
    assert.ok(sum(lies(a, { ...on, more: 1 })) - then < 0.1 * all, 'what falls anyway');
  });
});

test('while it settles its heaps are drawn anew often, and before and after that as seldom as ever', async () => {
  const at = beginning(2), on = { started: at }, a = await weather(TWO, { at, bottom: true });
  await closing([a], () => {
    a.set(on); a.play(MINUTE, 33);
    const drawn = ms => { const was = a.weather.counts().strips; a.play(ms, 33); return (a.weather.counts().strips - was) / ms * SECOND; };
    const before = drawn(20 * SECOND);
    a.set({ ...on, more: 1 }); const settles = drawn(lasts); a.play(SECOND, 33);
    const after = drawn(20 * SECOND);
    // (On a page without any more of it: about three and a half times for these three edges.)
    assert.ok(settles > 20 && before < 5.5 && after < 5.5, `${before}, ${settles} and ${after} times a second`);
  });
});

test('pressed again before the last one has settled, both come', async () => {
  const at = beginning(3), on = { started: at };
  const [a, b] = [await page(on, { at }), await page(null, { at })];
  await closing([b, a], () => {
    a.frame(33);
    for (let n = 1; n <= 4; n++) { a.set({ ...on, more: n }); a.play(400, 33); }
    a.play(lasts, 33);
    const its = lies(a, { ...on, more: 4 });
    b.wall = a.wall; b.set({ ...on, more: 4 }); b.frame(33, 0);
    assert.ok(furthest(its, lies(b, { ...on, more: 4 })) < 0.5);
  });
});

test('told the same twice nothing is added, and one that never came is made up for by the next', async () => {
  const at = beginning(4), on = { started: at }, pages = [await page(on, { at }), await page(on, { at }), await page(on, { at })];
  await closing(pages.toReversed(), () => {
    const [every, twice, misses] = pages, tells = (one, more) => one.set({ ...on, more });
    for (const one of pages) one.play(20 * SECOND, 250);
    for (let n = 1; n <= 3; n++) {
      tells(every, n);
      for (let i = 0; i < 3; i++) { tells(twice, n); twice.frame(10); }
      if (n !== 2) tells(misses, n);
      every.play(30, 10); misses.play(30, 10);
      for (const one of pages) one.play(5 * SECOND, 50);
    }
    const [a, b, c] = pages.map(one => lies(one, { ...on, more: 3 }));
    assert.ok(furthest(a, b) < 0.01, `${furthest(a, b)} units apart`); assert.ok(furthest(a, c) < 0.2, `${furthest(a, c)} units apart`);
  });
});

test('a page that begins later, or slept, has the same snow as one that was there, in the shower and after it, for as long as that lies', async () => {
  for (const [presses, seed] of [[[10 * SECOND], 1], [[30 * SECOND, MINUTE, 3 * MINUTE], 2], [[200 * SECOND], 3], [[], 4]]) for (const later of [10 * SECOND, 6 * MINUTE, 40 * MINUTE]) {
    const at = beginning(seed), on = { started: at }, open = await page(on, { at }), sleeps = await page(null, { at }), wakes = await page(null, { at });
    await closing([wakes, sleeps, open], async () => {
      sleeps.set({ started: 0 }); wakes.set({ started: 0 }); sleeps.frame(33); wakes.frame(33);
      let t = 0, n = 0;
      for (const press of presses) { open.play(press - t, 250); open.set({ ...on, more: ++n }); open.play(2 * SECOND, 50); t = press + 2 * SECOND; }
      open.play(later, 1000);
      const all = { ...on, more: n }, its = lies(open, all), wall = open.wall, same = (what, other) => assert.ok(furthest(its, other) < 0.35, `${what}, ${n} times, ${later / SECOND} s later: ${furthest(its, other)} units apart`);
      assert.ok(sum(its) > 100 || !n);
      const begins = await page(all, { at: wall });
      await closing([begins], () => { begins.frame(33, 0); same('begins', lies(begins, all)); });
      // It hears of it before its next frame; and only after that.
      sleeps.wall = wall; sleeps.set(all); sleeps.frame(33, 0); same('slept', lies(sleeps, all));
      wakes.wall = wall; wakes.frame(33, 0); wakes.set(all); wakes.frame(33, 0); wakes.play(lasts + 6 * SECOND, 100);
      // (What there is no room for lies there for a moment longer than the rest settles.)
      open.play(wakes.wall - open.wall, 100);
      const apart = furthest(lies(open, all), lies(wakes, all));
      assert.ok(apart < 0.5, `hears of it a frame after it woke, ${n} times, ${later / SECOND} s later: ${apart} units apart`);
    });
  }
  // Longer ago than any of it can lie there.
  const at = beginning(5), old = await page({ started: at - replay - SECOND, more: 5 }, { at });
  await closing([old], () => { old.play(3 * SECOND, 100); assert.equal(sum(PLACES.flatMap(id => old.depths(id))), 0); });
});

test('one that slept through the second of two snowfalls has as much as one that was there, column by column', async () => {
  for (const [seed, gap, presses] of [[1, 6, 1], [2, 20, 2], [3, 48, 0], [4, 6, 3], [6, 48, 2]]) {
    const at = beginning(seed), windows = someWindows(randomFrom(seedOf(`two ${seed}`)), 1 + seed % 4), [there, sleeps] = [await page({ started: at }, { at, windows }), await page({ started: at }, { at, windows })], places = [...Object.keys(windows), 'floor'];
    await closing([sleeps, there], () => {
      for (const one of [there, sleeps]) one.play(gap * MINUTE, 500);
      const on = { started: there.wall }, all = { ...on, more: presses };
      there.set(on); there.play(20 * SECOND, 250);
      for (let more = 1; more <= presses; more++) { there.set({ ...on, more }); there.play(10 * SECOND, 250); }
      there.play(MINUTE, 250);
      sleeps.wall = there.wall; sleeps.set(all); sleeps.frame(33, 0);
      for (const one of [there, sleeps]) one.play(20 * SECOND, 250);
      const [a, b] = [there, sleeps].map(one => places.flatMap(id => one.depths(id)));
      assert.ok(sum(a) > 100 && Math.abs(sum(b) / sum(a) - 1) < 0.02 && furthest(a, b) < 0.7, `seed ${seed}, ${gap} minutes apart: ${sum(a)} and ${sum(b)} units, ${furthest(a, b)} apart at most`);
    });
  }
});

test('asked for while it snows anyway, a page that slept has the snow of both', async () => {
  let tried = 0;
  for (let at = beginning(1); tried < 3; at += 30 * MINUTE) {
    // (A shower of its own that is over before the one somebody asked for in the middle of it.)
    const often = 'often', from = showers.nextSnow(at, at + 30 * MINUTE, often, 0), its = showers.showerAt(from, often, 0), started = its && its.end - MINUTE;
    if (!its || its.start !== from || its.end - from < 2 * MINUTE || showers.nextSnow(its.end + 1, started + asked + 4 * MINUTE, often, 0) < started + asked + 4 * MINUTE) continue;
    tried++;
    const before = { often, started: 0 }, all = { often, started, more: 1 }, [open, sleeps] = [await page(null, { at: from - 5 * SECOND }), await page(null, { at: from - 5 * SECOND })];
    await closing([sleeps, open], () => {
      for (const one of [open, sleeps]) { one.set(before); one.frame(33); }
      open.play(started - open.wall, 250); open.set({ often, started }); open.play(5 * SECOND, 250); open.set(all); open.play(asked + MINUTE, 250);
      sleeps.wall = open.wall; sleeps.set(all); sleeps.frame(33, 0);
      const [a, b] = [lies(open, all), lies(sleeps, all)];
      assert.ok(sum(a) > 200 && furthest(a, b) < 0.35, `${furthest(a, b)} units apart, ${sum(a)} and ${sum(b)} in all`);
    });
  }
});

test('a press that begins another shower: the same snow whichever of the two words is there first', async () => {
  const at = beginning(6), first = { started: at, more: 2 }, next = at + 6 * MINUTE;
  const seen = [];
  for (const between of [{ started: next, more: 0 }, { started: at, more: 0 }]) {
    const a = await page(first, { at });
    await closing([a], () => {
      a.play(6 * MINUTE, 500); a.wall = next; const lay = sum(lies(a, first));
      a.set(between); a.frame(20); a.set({ started: next, more: 1 }); a.play(3 * SECOND, 33);
      const now = lies(a, { started: next, more: 1 });
      assert.ok(sum(now) > lay, `${sum(now)} units, before it ${lay}`); seen.push(now);
    });
  }
  assert.ok(furthest(...seen) < 0.05, `${furthest(...seen)} units apart`);
});

test('there can be any number of them, laid in one go with no more work than one; and what is no number is none', async () => {
  const at = beginning(7), after = async more => { const a = await page({ started: at, more }, { at }); return closing([a], () => { a.frame(33); a.play(SECOND, 100); return lies(a, { started: at, more }); }); };
  const [none, some, many, most] = [await after(0), await after(3), await after(9), await after(5000)];
  assert.ok(sum(some) > sum(none) + 300 && sum(many) > sum(some) + 50 && sum(most) > sum(many), `${[none, some, many, most].map(sum)}`);
  for (const more of [1e6, 1e300, Infinity]) assert.ok(furthest(await after(more), most) < 0.01, String(more));
  // (Counted in how often one of the sums is worked out that each step takes. The first page takes some for good.)
  const works = async more => { const a = await page({ started: at, more }, { at }), { exp } = Math; let n = 0; return closing([a], () => { Math.exp = v => { n++; return exp(v); }; try { a.frame(33); } finally { Math.exp = exp; } return n; }); };
  await works(1);
  const one = await works(1);
  assert.ok(one > 0); assert.equal(await works(1e6), one);
  for (const more of [undefined, null, NaN, -3, 0.9, 'a lot']) assert.deepEqual(await after(more), none, String(more));
  assert.deepEqual(await after(2.7), await after(2));
});

test('as much of it however fast the rest piles up', async () => {
  const at = beginning(8), adds = async piles => { const a = await page({ started: at, piles }, { at }); return closing([a], () => { a.frame(1); const its = { started: at, piles, more: 1 }; a.set(its); holdIdle(true); try { a.frame(1); } finally { holdIdle(false); } return sum(lies(a, its)); }); };
  const [slow, fast] = [await adds('slowly'), await adds('fast')];
  assert.ok(slow > 100 && Math.abs(fast - slow) < 1, `${slow} and ${fast} units`);
});

test('where nobody is to see it move it is there at once: with less motion, in a held picture, and after a gap', async () => {
  const at = beginning(9), on = { started: at };
  for (const [what, setup, held, gap] of [['less motion', { calm: true }, false, 33], ['held', {}, true, 33], ['a gap', {}, false, 5 * SECOND]]) {
    const a = await page(on, { at, ...setup });
    await closing([a], () => {
      a.play(SECOND, 100);
      const before = sum(lies(a, on)), more = { ...on, more: 2 };
      a.set(more);
      if (held) holdIdle(true);
      try { a.frame(33, gap); } finally { if (held) holdIdle(false); }
      const there = sum(lies(a, more)); a.play(500, 100);
      assert.ok(there > before + 200 && sum(lies(a, more)) - there < 10, `${what}: ${before}, ${there}, ${sum(lies(a, more))}`);
      assert.notEqual(a.weather.level(), 'active');
    });
  }
});

test('switched off in the middle of it, what has not come by then never does', async () => {
  const at = beginning(3), on = { started: at }, all = { started: at, more: 8 }, a = await page(on, { at });
  await closing([a], () => {
    a.frame(33); a.set(all); a.play(200, 50);
    const some = sum(PLACES.flatMap(id => a.depths(id)));
    a.set({ ...all, kind: 'off' }); a.play(100, 50);
    const next = { started: a.wall };
    a.set(next); a.play(3 * SECOND, 50);
    assert.ok(sum(lies(a, next)) < some + 60, `${sum(lies(a, next))} units, ${some} as it went off`);
    a.set({ ...next, kind: 'off' }); a.play(SNOW.clearing.heaps + 2 * SECOND, 100); assert.equal(a.weather.over(), true);
  });
});
test('held still in the middle of it, the rest is there at once', async () => {
  const at = beginning(3), on = { started: at }, all = { started: at, more: 2 }, a = await page(on, { at });
  await closing([a], () => {
    a.frame(33); a.set(all); a.play(400, 50);
    const some = sum(PLACES.flatMap(id => a.depths(id)));
    holdIdle(true); try { a.frame(33); } finally { holdIdle(false); }
    const there = sum(PLACES.flatMap(id => a.depths(id))); a.play(2 * SECOND, 50);
    assert.ok(there > 3 * some && sum(lies(a, all)) < 1.1 * there, `${some}, ${there}, ${sum(lies(a, all))} units`);
  });
});

test('nothing is thrown dice for, and there are no more flakes for it', async () => {
  const flakes = [];
  for (const more of [0, 5]) {
    const at = beginning(1), a = await weather(TWO, { at }), dice = Math.random;
    await closing([a], () => {
      a.set({ started: at }); a.play(10 * SECOND);
      let threw = 0;
      Math.random = () => { threw++; return dice(); };
      try { a.set({ started: at, more }); holdIdle(true); a.weather.step(a.now); assert.equal(threw, 0); } finally { Math.random = dice; holdIdle(false); }
      a.play(12 * SECOND); flakes.push(a.weather.counts().flakes);
    });
  }
  assert.ok(flakes[1] <= flakes[0] * 1.05 && flakes[1] > 0.8 * flakes[0], `${flakes}`);
});

test('a Show me with a shower of its own in between: it comes once', async () => {
  const at = beginning(2), all = { started: at, more: 3 }, a = await page(all, { at }), plain = await page(all, { at });
  await closing([plain, a], () => {
    for (const one of [a, plain]) one.play(10 * SECOND, 100);
    a.set({ started: a.wall, more: 0 }); a.play(5 * SECOND, 100); a.set(all); a.play(5 * SECOND, 100);
    plain.play(10 * SECOND, 100);
    const [its, other] = [sum(lies(a, all)), sum(lies(plain, all))];
    assert.ok(its < 1.1 * other, `${its} units, ${other} without the other one`);
  });
});

// ---------- the bottom of the screen ----------
const WIDE = { a: [0, 100, W, 300] }, PART = { a: [100, 100, 500, 300] };

test('in front of a wide window the bottom of the screen gets of it, too, in hills as under the open sky, though none falls there; and none of that goes while it snows on', async () => {
  for (const [what, windows, [from, to]] of [['wide', WIDE, [0, W / S]], ['part', PART, [Math.ceil(100 / S) + 1, Math.floor(500 / S) - 1]]]) {
    let there = 0, open = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const at = beginning(seed), on = { started: at }, all = { ...on, more: 1 }, a = await page(on, { at, windows }), b = await page(on, { at, windows: {} });
      await closing([b, a], () => {
        const front = one => one.depths('floor').slice(from, to);
        a.play(MINUTE, 250); a.set(on); b.frame(1);
        assert.ok(sum(front(a)) < 0.15 * (to - from), `${what}: ${sum(front(a))} units fell there`);      // (only at the rims of the window)
        for (const one of [a, b]) { one.set(all); one.play(2 * SECOND, 50); one.set(all); }
        there += sum(front(a)); open += sum(front(b));
        // It lies in hills, over the whole of it, and none of that goes while it snows on. (But for what there was no room for: that sinks again within a few seconds.)
        for (let ms = 0; ms < 5 * SECOND && a.weather.level() === 'active'; ms += 50) a.frame(50);
        const lay = front(a), long = lay.reduce((most, units, c) => { most.now = units > 0.1 ? 0 : most.now + 1; most.all = Math.max(most.all, most.now); return most; }, { now: 0, all: 0 }).all;
        assert.ok(Math.max(...lay) > 2 && long < 0.75 * lay.length, `${what}, seed ${seed}: bare for ${long} of ${lay.length} columns, ${Math.max(...lay)} high`);
        a.play(2 * MINUTE, 500); a.set(all);
        front(a).forEach((units, c) => assert.ok(units > lay[c] - 0.05, `${what}, seed ${seed}, column ${c}: ${units}, and it was ${lay[c]}`));
      });
    }
    // (Beside snow that lies there anyway it goes down toward that, as that does toward the window's rim.)
    assert.ok(there > (what === 'wide' ? 0.7 : 0.4) * open && there < 1.3 * open, `${what}: ${there} units, ${open} under the open sky`);
  }
});

test('with the bottom switched off nothing of it lies there; switched on later it comes, and off again it goes', async () => {
  const at = beginning(4), all = { started: at, more: 2, bottom: false }, a = await page(all, { at, windows: WIDE });
  await closing([a], () => {
    a.play(5 * SECOND, 100); assert.equal(sum(a.depths('floor')), 0);
    const window = sum(a.depths('a')), on = { ...all, bottom: true };
    a.set(on); a.play(500, 50); const some = sum(a.depths('floor')); a.play(3 * SECOND, 50);
    const floor = sum(lies(a, on)) - sum(a.depths('a'));
    assert.ok(some > 0 && some < 0.8 * floor && floor > 200, `${some}, then ${floor} units`);
    assert.ok(sum(a.depths('a')) < window + 60, 'the window has had its own');
    a.set(all); a.play(12 * SECOND, 100); assert.equal(sum(a.depths('floor')), 0);
    a.set(on); a.play(3 * SECOND, 50); assert.ok(sum(a.depths('floor')) > 0.8 * floor, 'and on once more');
  });
});

test('the next snowfall on a bare bottom lies there as always: in front of windows none', async () => {
  const at = beginning(5), first = { started: at, more: 3 }, next = { started: at + replay + 20 * MINUTE }, a = await page(first, { at, windows: PART }), plain = await page({ started: at }, { at, windows: PART });
  await closing([plain, a], () => {
    for (const one of [a, plain]) { one.play(SECOND, 100); one.play(next.started - one.wall, 5 * SECOND); assert.equal(sum(one.depths('floor')), 0); one.set(next); one.play(2 * MINUTE, 500); }
    const [its, other] = [lies(a, next), lies(plain, next)];
    assert.ok(sum(its) > 100); assert.ok(furthest(its, other) < 1e-9);
  });
});

test('it fills a print, as what falls does', () => {
  const at = beginning(2), it = lands(TWO, { at }).snow(at); it.play(3 * MINUTE, 250);
  const heap = it.heap('a'), c = heap.h.indexOf(Math.max(...heap.h)), x = heap.x0 + (c + 0.5) * S;
  assert.ok(field.press(it.field, heap, x, 2));
  const [deep, print] = [heap.h[c], heap.trod[c]];
  assert.ok(print > 1);
  field.snowMore(it.field, helping, false, at, it.wall);
  assert.ok(heap.trod[c] < 0.9 * print, `${heap.trod[c]} of ${print} left`); assert.ok(heap.h[c] - deep > 1.9 * (print - heap.trod[c]), `${heap.h[c]}, and it was ${deep}`);
});

test('what lay at the bottom before a window came in front of it stays as high, whatever comes on top', () => forSeeds('more in front of what lay', 12, (random, seed) => {
  const at = beginning(seed), pages = [0, 1].map(() => lands({}, { at, bottom: true }).snow(at)), ms = between(random, 40, 200) * SECOND, l = Math.round(between(random, 0, 120)), r = Math.round(between(random, 400, W));
  const [it, plain] = pages;
  for (const one of pages) { one.play(ms, 250); one.see({ a: [l, 100, r, 300] }); one.play(20 * SECOND, 250); }
  const lay = it.on('floor');
  for (const share of [0.2, 1, 6]) { field.snowMore(it.field, share * helping, true, at, it.wall); for (const one of pages) one.play(10 * SECOND, 250); }
  const now = it.on('floor'), without = plain.on('floor');
  assert.ok(sum(now) > sum(without) + 5, `${sum(now)} units, without it ${sum(without)}`);
  now.forEach((units, c) => assert.ok(units > Math.min(lay[c], without[c]) - 0.3, `column ${c}: ${units}, and it was ${lay[c]}, without it ${without[c]}`));
}));

test('no column sinks by any of it, on any page, whatever lies there and wherever windows went; nor much afterwards', () => forSeeds('more never sinks', 80, (random, seed) => {
  const some = () => someWindows(random, 1 + Math.floor(random() * 4)), at = beginning(seed), quiet = seed % 2 === 0, it = lands(some(), { at, bottom: true, floor: { z: 99 } }).snow(at);
  const sinks = (before, by, when) => { for (const [id, units] of Object.entries(before)) it.on(id).forEach((now, c) => assert.ok(now >= units[c] - by, `${when}, ${id}, column ${c}: ${now}, and it was ${units[c]}`)); };
  for (let i = 0; i < 12; i++) {
    it.play(between(random, 1, 40) * SECOND, 250);
    if (!quiet && random() < 0.4) { it.see(some()); it.step(16); }
    // Somebody was at it: a heap put there, a hole.
    if (!quiet) for (const heap of it.field.heaps.values()) if (random() < 0.4 && heap.n > 12) {
      const x = heap.x0 + between(random, 2, heap.n - 2) * S;
      for (let c = -4; c <= 4; c++) if (random() < 0.5) field.take(it.field, heap, x + c * S, 9); else field.put(it.field, heap, x + c * S, 3, it.wall);
    }
    const before = it.all();
    field.snowMore(it.field, between(random, 1, 4 * 120) * SECOND, random() < 0.6, at, it.wall);
    sinks(before, 1e-9, 'at once');
    // (By up to about a unit and a quarter the thin layer between its hills moves within that time without any of this, too; and where a window has just gone, or somebody was, the snow moves on toward its hills in any case.)
    if (quiet) { const after = it.all(); it.play(5 * SECOND, 250); sinks(after, 1.5, 'in 5 s'); }
  }
}));

// ---------- with companions, in the real runtime ----------
// (Last: that one takes the pages of the others with it when it goes.)
test('it brings neither a fight nor a snowman any sooner', async () => {
  const desk = await snowballDesk(['clawd', 'bit'], { windows: [[200, 1400, 520], [20, 180, 200, 400]], snow: false });
  try {
    await desk.until(() => ['clawd', 'bit'].every(id => desk.me(id).idle));
    desk.snows(); await desk.until(() => hooks.weather); await desk.play(50);
    for (let i = 0; i < 3; i++) desk.runtime.commands.moreSnow();
    const me = desk.me('clawd'), fights = () => hooks.weather.things(me).some(([, , , big]) => big === 2);
    desk.world.pass(playing.first - 3 * SECOND); await desk.play(50); assert.equal(fights(), false);
    desk.world.pass(4 * SECOND); await desk.play(50); assert.equal(fights(), true);
    assert.equal(hooks.weather.builds(me, desk.me('bit'), 'any'), null);
  } finally { await desk.close(); }
});

test('two seconds after a press on a bare desktop the pointer rubs a snowball out of it', async () => {
  const desk = await snowballDesk(['clawd'], { snow: false, lies: null });
  try {
    await desk.until(() => desk.me('clawd').idle);
    desk.snows({ started: Date.now() - 10 * MINUTE, bottom: false }); await desk.until(() => hooks.weather); await desk.play(100);
    assert.equal(desk.runtime.commands.moreSnow(), true);
    await desk.play(2 * SECOND);
    assert.ok(desk.snow() > 300, `${desk.snow()} units`);
    // (Where it lies thin, between the hills.)
    const x = Array.from({ length: 120 }, (_, i) => 340 + 8 * i).find(x => [-20, -10, 0, 10, 20, 30].every(c => { const deep = desk.depth(x + 4 * c); return deep > 0.6 && deep < SNOW.press.deep; }));
    assert.ok(x, 'a thin place');
    await desk.rubs(x);
    await desk.until(() => desk.ball()?.state === 'lying', 2 * SECOND);
  } finally { await desk.close(); }
});
