// "More snow now" and how fast snow piles up, held against what was promised for it and never against the code: made-up windows, many seeds, two pages beside each other of which only one hears of a press.
// Heights are in units (one is a pixel of the drawings). What goes wrong says for which seed; one again: OUTSIDE_SEED=7 node --test tools/snow-more-from-outside.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weather, someWindows, beginning, hooks, SNOW, SECOND, MINUTE } from './lib/snow-lands.mjs';
import { chance, eachSeed, NEVER, open, some, total } from './lib/snow-outside.mjs';
import { evenDrifts } from './lib/snow-lays.mjs';
import { helpingsOf, oneMore, SHOWER_AGO, WEATHER_PILES } from '../engine/weather-options.js';

// (The picture of the snow is drawn in quarters of a unit: less than that nobody can see.)
const SEEN = 0.25;
const sum = heights => heights.reduce((all, h) => all + h, 0);
// Pages that all begin at the same moment, with the same windows.
async function pages(n, windows, how = {}) { const all = []; for (let i = 0; i < n; i++) all.push(await weather(windows, how)); return all; }
const closes = all => { for (const page of all) page.close(); };
// Snow that lies as high as it comes down, with room for more than there ever is: for how much it is.
async function counting(test) { const back = evenDrifts(SNOW, 400); try { await test(); } finally { back(); } }

test('one more brings about as much as falls in two minutes, and so does each up to the eighth', () => counting(async () => {
  const presses = [], falls = [];
  await eachSeed(8, async seed => {
    // (From one side of the page to the other, so that nothing falls past it, and far below its top, where there is less room.)
    const windows = { a: [-30, 300, 630, 390] }, had = seed - 1, ago = chance(seed).between(0, 3) * MINUTE, at = beginning(seed) + seed * 24 * 60 * MINUTE, [with_, without, plain] = await pages(3, windows, { at });
    try {
      for (const page of [with_, without]) { page.set({ started: at, more: had }); page.play(ago); }
      with_.set({ started: at, more: had + 1 });
      for (const page of [with_, without]) page.play(2.5 * SECOND);
      presses.push(with_.sum('a') - without.sum('a'));
      plain.set({ started: at, more: 0 }); plain.play(5 * MINUTE); falls.push(plain.sum('a') * 2 / 5);
    } finally { closes([with_, without, plain]); }
  });
  // (Now and then it snows about twice as hard as usual; the usual snowfall is the one that counts.)
  const usual = falls.sort((a, b) => a - b)[Math.floor((falls.length - 1) / 2)], shares = presses.map(units => units / usual), says = `${shares.map(v => v.toFixed(2))} times the ${usual.toFixed(0)} units of two minutes`;
  assert.ok(usual > 300 && shares.every(share => share > 0.7 && share < 1.3), says);
}));

test('how many more there are is saved with the snowfall it belongs to, and whatever else is saved there counts as none', () => {
  assert.deepEqual(WEATHER_PILES, ['slowly', 'fast']);
  for (const [saved, started, n] of [['1000:3', 1000, 3], ['1000.5:3', 1000.5, 3], ['1000:12', 1000, 12], ['1000:0', 1000, 0], ['1000:3', 2000, 0], ['0:3', 0, 0], ['', 1000, 0], [null, 1000, 0], [undefined, 1000, 0], ['3', 1000, 0], [' 1000:3', 1000, 0], ['1000:3 ', 1000, 0], ['1000:-1', 1000, 0], ['1000:2.5', 1000, 0], ['1e3:3', 1000, 0], ['1000:3:4', 1000, 0]]) assert.equal(helpingsOf(saved, started), n, JSON.stringify([saved, started]));
  const now = 9e6;
  for (const [ago, more, wants] of [[0, 0, { more: `${now}:1` }], [MINUTE, 7, { more: `${now - MINUTE}:8` }], [MINUTE, 8, { more: `${now - MINUTE}:9` }], [SHOWER_AGO, 2, { more: `${now - SHOWER_AGO}:3` }], [SHOWER_AGO + 1, 8, { started: now, more: `${now}:1` }], [-MINUTE, 2, { started: now, more: `${now}:1` }]]) assert.deepEqual(oneMore({ started: now - ago, more }, now), wants, `${ago} ms ago, with ${more}`);
  assert.deepEqual(oneMore({ started: 0, more: 0 }, now), { started: now, more: `${now}:1` });
});

// One of two pages gets a press, and nothing else is different: the column that got lowest by it, by how much, within `seconds`. (Lower than it was before and than it is without.
// `step`: the page without the press shows only so often what its snow does, and one on which a press settles does in every frame; so there what the first one shows by its next step counts, too.)
async function lowered({ windows, then = windows, ago, had = 0, piles = 'slowly', bottom = false, waits = 0, seconds = 8, step = 0 }) {
  const [a, b] = await pages(2, windows, { bottom }), started = a.wall - ago;
  try {
    for (const page of [a, b]) { page.set({ started, more: had, piles }); page.play(3 * SECOND); page.see(then); page.play(waits, 33); }
    const ids = [...Object.keys(then), ...(bottom ? ['floor'] : [])], was = new Map(ids.map(id => [id, b.depths(id)])), lay = sum(ids.map(id => b.sum(id)));
    // (As the button does it: for this snowfall, or for a new one.)
    const { started: anew = started, more } = oneMore({ started, more: had }, b.wall);
    b.set({ started: anew, more: Number(more.split(':')[1]), piles });
    const worst = { by: 0, says: '' }, plain = [];
    for (let ms = 0; ms < seconds * SECOND + step; ms += 50) { a.frame(50); plain.push(new Map(ids.map(id => [id, a.depths(id)]))); }
    for (let ms = 0; ms < seconds * SECOND; ms += 50) {
      b.frame(50);
      for (const id of ids) {
        const without = plain.slice(ms / 50, (ms + step) / 50 + 1).map(all => all.get(id)).reduce((least, now) => least.map((h, c) => Math.min(h, now[c])));
        b.depths(id).forEach((h, c) => { const by = Math.min(without[c], was.get(id)[c]) - h; if (by > worst.by) Object.assign(worst, { by, says: `column ${c} of ${id} had ${was.get(id)[c].toFixed(2)}, has ${h.toFixed(2)} ${((ms + 50) / 1000).toFixed(2)} s later, and ${without[c].toFixed(2)} without the press` }); });
      }
    }
    return { ...worst, more: sum(ids.map(id => b.sum(id))) - lay, anew: anew !== started };
  } finally { closes([a, b]); }
}
test('no column of snow gets lower by a press while the windows stay where they are', async () => {
  const seen = {};
  await eachSeed(24, async seed => {
    const { random, between, oneOf } = chance(seed), windows = someWindows(random, 1 + seed % 4), ago = between(0, 7) * MINUTE;
    const { by, says, more, anew } = await lowered({ windows, ago, had: Math.floor(between(0, 7.99)), piles: oneOf(WEATHER_PILES), bottom: seed % 2 === 0, seconds: 4 });
    assert.ok(by < SEEN, `seed ${seed}, ${(ago / MINUTE).toFixed(1)} minutes after it began: ${says}`);
    total(seen, { more: more > 20 ? 1 : 0, 'a new snowfall': anew ? 1 : 0, 'the same one': anew ? 0 : 1 });
  });
  some(seen, 'more', 'a new snowfall', 'the same one');
});
// One window over another one; the upper one goes away, and what lay on it comes down on the lower one.
const OVER = { upper: [150, 150, 450, 300], lower: [60, 250, 540, 390] }, LOWER = { lower: OVER.lower };
test('no column of snow gets lower by a press while it snows and the snow of a window that was closed has just come down', async () => {
  // (That heap stands up steeply and slides down by 2 units within a quarter of a second, with a press and without.)
  const wrong = [];
  for (const ago of [1, 2, 3.3]) for (const waits of [1, 2]) { const { by, says } = await lowered({ windows: OVER, then: LOWER, ago: ago * MINUTE, had: 2, waits: waits * SECOND, step: SECOND / 4 }); if (by >= SEEN) wrong.push(`${ago} minutes after it began, ${waits} s after the window was closed: ${says}`); }
  assert.deepEqual(wrong, []);
});
test('no column of snow gets lower by a press that begins a new snowfall, wherever windows went before', async () => {
  const wrong = [], one = { a: [150, 150, 450, 300] };
  for (const [what, windows, then, bottom] of [['a window over another one was closed', OVER, LOWER, false], ['a window got narrower', one, { a: [150, 150, 350, 300] }, false], ['a window was moved', one, { a: [230, 150, 530, 300] }, true]]) {
    const { by, says } = await lowered({ windows, then, ago: 5.5 * MINUTE, bottom, waits: 5 * SECOND, seconds: 10 });
    if (by >= SEEN) wrong.push(`${what}: ${says}`);
  }
  assert.deepEqual(wrong, []);
});

// Three pages of the same app, each with its own copy of the snow. The first one hears of each press at once; the second one of some, late, and of some twice; the third one is only opened when all is over. How far another
// one is from the first in every column, once all has settled, the farthest first.
let copies = null;
const copied = () => copies ??= (async () => {
  const late = [], opened = [];
  await eachSeed(16, async seed => {
    const { random, between, oneOf } = chance(seed), windows = someWindows(random, 1 + seed % 4), bottom = seed % 2 === 0, at = beginning(seed), piles = oneOf(WEATHER_PILES), ids = [...Object.keys(windows), ...(bottom ? ['floor'] : [])];
    const all = await pages(2, windows, { at, bottom }), [first, second] = all, presses = 2 + Math.floor(between(0, 6.99));
    try {
      for (const page of all) { page.set({ started: at, more: 0, piles }); page.play(20 * SECOND); }
      for (let more = 1; more <= presses; more++) {
        first.set({ started: at, more, piles });
        if (random() < 0.4) for (let n = 0; n < 1 + 2 * random(); n++) second.set({ started: at, more, piles });
        const ms = Math.round(between(1, 40)) * 100;
        for (const page of all) page.play(ms);
      }
      const apart = Math.max(...ids.flatMap(id => { const heights = second.depths(id); return first.depths(id).map((h, c) => Math.abs(h - heights[c])); }));
      // (An older number that comes after a newer one is no news. And in the end every one has heard of the last press.)
      second.set({ started: at, more: presses, piles });
      for (const page of all) page.play(3 * SECOND);
      const later = await weather(windows, { at: first.wall, bottom });
      all.push(later);
      later.set({ started: at, more: presses, piles });
      for (const page of all) page.play(20 * SECOND);
      const from = (page, to) => {
        const columns = ids.flatMap(id => { const heights = page.depths(id); return first.depths(id).map((h, c) => ({ by: Math.abs(h - heights[c]), says: `seed ${seed}, ${presses} presses, ${piles}: column ${c} of ${id} has ${h.toFixed(2)} on the first page and ${heights[c].toFixed(2)} on the other one` })).filter((_, c) => heights[c] || first.depths(id)[c]); }).sort((a, b) => b.by - a.by);
        to.push({ seed, columns, apart, sums: [first, page].map(one => sum(ids.map(id => one.sum(id)))) });
      };
      from(second, late); from(later, opened);
    } finally { closes(all); }
  });
  return { late, opened };
})();
// (A page that wasn't there all the while makes up for the snow at once, so single columns may lie about a unit apart where it slides down beside another window: only somebody who sees the same edge on both could tell. The sums are the same.)
const ABOUT = 1, wrong = (all, most = SEEN + 0.05) => all.map(({ columns }) => columns[0]).filter(one => one && one.by > most).map(({ says }) => says);
test('pages that hear of the presses late, twice or not of every one, and one that is opened later have as much snow in the end, and nearly every column is as high', async () => {
  const { late, opened } = await copied();
  assert.ok(Math.max(...late.map(({ apart }) => apart)) > 1, 'they were different before');
  for (const [all, least] of [[late, 0.98], [opened, 0.8]]) for (const { seed, columns, sums: [first, other] } of all) {
    assert.ok(first > 20 && Math.abs(other / first - 1) < 0.06, `seed ${seed}: ${first.toFixed(0)} and ${other.toFixed(0)} units`);
    const same = columns.filter(({ by }) => by <= SEEN + 0.05).length / columns.length;
    assert.ok(same >= least, `seed ${seed}: ${(same * 100).toFixed(1)} of 100 columns are as high; ${columns[0].says}`);
  }
});
test('pages that hear of the presses late, twice or not of every one show the same snow to a quarter of a unit', async () => { assert.deepEqual(wrong((await copied()).late), []); });
test('one that hears only of the seventh press has as much snow, and no column is more than about a unit apart', async () => {
  const windows = { w0: [257, 149, 401, 260], w1: [405, 40, 463, 203], w2: [211, 181, 320, 213], w3: [221, 225, 380, 338] }, at = beginning(3), [first, second] = await pages(2, windows, { at });
  try {
    for (const page of [first, second]) { page.set({ started: at, more: 0 }); page.play(20 * SECOND); }
    for (let more = 1; more <= 7; more++) { first.set({ started: at, more }); for (const page of [first, second]) page.play(2 * SECOND); }
    second.set({ started: at, more: 7 });
    for (const page of [first, second]) page.play(20 * SECOND);
    const [a, b] = [first, second].map(page => sum(Object.keys(windows).map(id => page.sum(id))));
    assert.ok(a > 20 && Math.abs(b / a - 1) < 0.06, `${a.toFixed(0)} and ${b.toFixed(0)} units`);
    for (const id in windows) { const heights = second.depths(id); first.depths(id).forEach((h, c) => assert.ok(Math.abs(h - heights[c]) <= ABOUT, `column ${c} of ${id} has ${h.toFixed(2)} on the first page and ${heights[c].toFixed(2)} on the other one`)); }
  } finally { closes([first, second]); }
});
test('on a page that is opened later no column is more than about a unit apart', async () => { assert.deepEqual(wrong((await copied()).opened, ABOUT), []); });

test('at the bottom of the screen nothing comes by a press while snow is switched off there, and as soon as it is switched on it does', async () => {
  const seen = {};
  await eachSeed(6, async seed => {
    const { random } = chance(seed), windows = someWindows(random, seed % 3), [off, on] = await pages(2, windows);
    try {
      for (let more = 0; more <= 8; more += 2) {
        off.set({ started: off.started ??= off.wall, more, bottom: false }); on.set({ started: on.started ??= on.wall, more, bottom: true });
        for (let ms = 0; ms < 3 * SECOND; ms += 100) { off.frame(100); on.frame(100); assert.equal(off.sum('floor'), 0, `seed ${seed}, with ${more}: ${off.sum('floor')} units at the bottom`); }
      }
      total(seen, { on: on.sum('floor') });
    } finally { closes([off, on]); }
  });
  some(seen, 'on');
});

test('fast, about three times as much piles up from the same flakes, and a press brings as much as it does slowly', () => counting(async () => {
  const seen = {};
  await eachSeed(3, async seed => {
    const windows = { a: [-30, 300, 630, 390] }, at = beginning(seed), [slowly, fast, pressed, both] = await pages(4, windows, { at });
    try {
      const flakes = new Map([[slowly, 0], [fast, 0]]);
      slowly.set({ piles: 'slowly', more: 0 }); fast.set({ piles: 'fast', more: 0 }); pressed.set({ piles: 'slowly', more: 1 }); both.set({ piles: 'fast', more: 1 });
      // (Whatever is drawn above the window is a flake.)
      for (let ms = 0; ms < 2 * MINUTE; ms += 100) { for (const page of [slowly, fast]) { page.frame(100); if (ms % 1000 === 0) flakes.set(page, flakes.get(page) + page.canvas.boxes.filter(([, y, , h]) => y + h < 250).length); } }
      for (const page of [pressed, both]) page.play(2 * MINUTE);
      const [a, b, c, d] = [slowly, fast, pressed, both].map(page => page.sum('a')), at = `seed ${seed}: ${[a, b, c, d].map(Math.round)}`;
      assert.ok(b / a > 2.4 && b / a < 3.3, `${(b / a).toFixed(2)} times as much, ${at}`);
      assert.ok(flakes.get(slowly) > 1000, `${flakes.get(slowly)} flakes`);
      assert.ok(Math.abs(flakes.get(fast) / flakes.get(slowly) - 1) < 0.02, `${[...flakes.values()]} flakes, ${at}`);
      assert.ok(Math.abs((d - b) / (c - a) - 1) < 0.25, `a press brought ${(c - a).toFixed(0)} slowly and ${(d - b).toFixed(0)} fast, ${at}`);
      total(seen, { flakes: flakes.get(slowly) });
    } finally { closes([slowly, fast, pressed, both]); }
  });
  some(seen, 'flakes');
}));

test('with less motion the snow of a press is there at once, and else it comes little by little within two seconds', async () => {
  await eachSeed(6, async seed => {
    const windows = someWindows(chance(seed).random, 2), at = beginning(seed), all = [];
    // (One after the other: the computer's switch is the same for all pages.)
    for (const calm of [true, false]) {
      const page = await weather(windows, { at, calm }), lies = () => page.sum('w0') + page.sum('w1');
      try {
        page.set({ started: at, more: 0 }); page.play(30 * SECOND);
        const lay = lies();
        page.set({ started: at, more: 3 }); page.frame(16);
        const first = lies() - lay;
        page.play(2 * SECOND);
        all.push({ first, then: lies() - lay });
      } finally { page.close(); }
    }
    const [calm, other] = all, says = `seed ${seed}: ${JSON.stringify(all)}`;
    assert.ok(calm.then > 10 && Math.abs(calm.then - calm.first) < 0.05 * calm.then + 3, says);
    assert.ok(other.first < 0.2 * other.then && other.then > 10, says);
  });
});

test('when snow is switched off while a press still settles, the rest of it never comes', async () => {
  const seen = {};
  await eachSeed(6, async seed => {
    const { between, random } = chance(seed), windows = someWindows(random, 2), [page] = await pages(1, windows, { at: beginning(seed) }), lies = () => (hooks.weather?.depthAt ? page.sum('w0') + page.sum('w1') : 0);
    try {
      page.set({ more: 0 }); page.play(20 * SECOND);
      const started = page.wall - 20 * SECOND, before = lies();
      page.set({ started, more: 4 }); page.play(Math.round(between(1, 12)) * 100);
      let last = lies();
      const there = last;
      page.set({ kind: 'off', started, more: 4 });
      for (let ms = 0; ms < 20 * SECOND; ms += 100) { page.frame(100); const now = lies(); assert.ok(now <= last + 0.01, `seed ${seed}: ${last.toFixed(1)} and then ${now.toFixed(1)}, ${ms} ms after it was switched off`); last = now; }
      total(seen, { there: there - before, left: last });
    } finally { page.close(); }
  });
  some(seen, 'there');
});

// (From here on it is the real app with somebody at it, and no made-up page can come after it.)
test('twelve presses, one after the other, all count and each is seen to settle, and with the next snowfall it begins again from one; a press while none falls begins one, and one while snow is switched off does nothing', async () => {
  await eachSeed(2, async seed => {
    const page = await open(['bit'], { seed, lies: null, numbers: NEVER }), { runtime, desk } = page, chosen = () => runtime.getOptions().weather, press = () => runtime.commands.moreSnow();
    // (Somebody is there: the pointer moves now and then.)
    page.each = () => { if (page.frames % 300 === 0) page.mouse.to({ x: 100 + page.frames / 300 % 5 * 9, y: 100 }); };
    try {
      for (let fall = 1; fall <= 2; fall++) {
        const at = `seed ${seed}, ${fall}. snowfall`;
        if (fall === 2) {
          await page.play(9 * MINUTE, 100);
          assert.ok(!hooks.weather.falling(), `${at}: the first one is over`);
        }
        await page.play(10 * SECOND);
        const first = fall === 2 ? 1 : 0, before = Date.now();
        if (first) { assert.equal(press(), true, at); assert.ok(chosen().started >= before && chosen().more === 1, `${at}: it begins now, with one more: ${JSON.stringify(chosen())}`); await page.play(SECOND); assert.ok(hooks.weather.falling(), `${at}: it falls`); }
        for (let n = first + 1; n <= 12; n++) {
          // (What there was no room for the last time sinks again first.)
          for (let ms = 0; ms < 8 * SECOND && runtime.inspect.weatherLevel() === 'active'; ms += 100) await page.play(100);
          const lay = page.snow();
          assert.equal(press(), true, `${at}, ${n}. press`);
          assert.equal(chosen().more, n, at);
          await page.play(500);
          assert.equal(runtime.inspect.weatherLevel(), 'active', `${at}: it settles`);
          await page.play(2 * SECOND);
          // (Each brings less than the one before it. After so many it may be too little to count.)
          if (n <= 8) assert.ok(page.snow() > lay, `${at}, ${n}. press: ${lay} units before, ${page.snow()} after`);
        }
        await page.play(8 * SECOND);
        assert.notEqual(runtime.inspect.weatherLevel(), 'active', `${at}: all of it has settled`);
      }
      desk.choose({ kind: 'off' }); await page.play(SECOND);
      const saved = JSON.stringify(chosen());
      assert.equal(press(), false); assert.equal(JSON.stringify(chosen()), saved);
    } finally { await page.close(); }
  });
});
