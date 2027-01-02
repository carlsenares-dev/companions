import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginning, hooks, MINUTE, otherCanvases, S, SECOND, weather } from './lib/snow-lands.mjs';
import { COUNTED, helpingsOf, oneMore } from '../engine/weather-options.js';

// The page with companions on it brings canvases of its own, from the first time on that somebody opens one.
let pages = null;
async function open(ids, { dry, ...more }) {
  if (!pages) { otherCanvases(); pages = await import('./lib/snow-outside.mjs'); }
  return pages.open(ids, { ...more, ...(dry && { numbers: pages.NEVER }) });
}
const LEDGE = { a: [32, 260, 568, 390] };
const STEP = 30;
const SEEDS = [1, 3, 7];
const total = heights => heights.reduce((sum, height) => sum + height, 0);
const peak = heights => Math.max(0, ...heights);
const choice = page => page.runtime.getOptions().weather;
const more = page => page.runtime.commands.moreSnow();
const pack = (started, count) => `${started}:${count}`;

async function withWeather(windows, at, profiles, check) {
  const pages = [];
  try {
    for (const profile of profiles) pages.push(await weather(windows, { at, ...profile }));
    return await check(...pages);
  } finally {
    for (const page of pages.reverse()) page.close();
  }
}

function sameSnow(first, second, label) {
  const a = first.depths('a'), b = second.depths('a');
  assert.equal(b.length, a.length, label);
  assert.ok(total(a) > 20, `${label}: the reference edge has snow`);
  assert.ok(Math.abs(total(b) / total(a) - 1) <= 0.06, `${label}: totals ${total(a)} and ${total(b)}`);
  assert.ok(peak(a.map((height, column) => Math.abs(height - b[column]))) <= 1, label);
}

// (First what needs only the small page of snow-lands.mjs: one with companions on it takes its place for good.)
test('After the snow is shaken off, More snow now covers the edge again', async () => {
  for (const seed of SEEDS) {
    const started = beginning(seed);
    await withWeather(LEDGE, started, [{}], async page => {
      page.set({ started, more: 40 });
      page.play(12 * SECOND, 60);
      const full = page.sum('a');
      assert.ok(full > 100, `seed ${seed}: a snowy window to shake`);
      hooks.weather.shaken('a');
      page.frame(STEP);
      const left = page.sum('a');
      assert.ok(left < full / 2, `seed ${seed}: snow left after shaking: ${left} of ${full}`);
      page.set({ started, more: 41 });
      page.play(2 * SECOND, STEP);
      assert.ok(page.sum('a') > left + 10, `seed ${seed}: the edge visibly fills again`);
    });
  }
});

test('Each press on an already snowy page visibly thickens the falling snow', async () => {
  // (Seeds with an ordinary snowfall. In a big one it falls as thickly as it can already.)
  for (const seed of [1, 2, 7]) {
    const started = beginning(seed);
    await withWeather(LEDGE, started, [{}, {}], (pressed, plain) => {
      for (const page of [pressed, plain]) {
        page.set({ started, more: 1000 });
        page.play(15 * SECOND, 60);
        assert.ok(page.sum('a') > 100, `seed ${seed}: the edge is already snowy`);
      }
      for (let count = 1001; count <= 1004; count++) {
        const before = pressed.weather.counts().flakes;
        const sky = page => page.canvas.boxes.filter(([, y, , height]) => y >= 0 && y + height < 200).length;
        assert.ok(before > 0, 'snow was already falling');
        pressed.set({ started, more: count });
        let thicker = false;
        for (let elapsed = STEP; elapsed <= 2 * SECOND; elapsed += STEP) {
          plain.frame(STEP);
          pressed.frame(STEP);
          const flakes = pressed.weather.counts().flakes;
          thicker ||= flakes > before && flakes > plain.weather.counts().flakes && sky(pressed) > sky(plain);
        }
        assert.ok(thicker, `seed ${seed}: no thicker snowfall after press ${count}`);
        for (const page of [pressed, plain]) page.play(12 * SECOND, 60);
      }
    });
  }
});

test('Snow stays below the screen top and the window above, inside the draw budget', async () => {
  const windows = { top: [24, 5, 194, 110], above: [230, 120, 410, 249], a: [215, 260, 568, 390] };
  for (const seed of SEEDS) {
    const started = beginning(seed);
    await withWeather(windows, started, [{}, {}, {}], (eight, forty, thousand) => {
      const maxima = [];
      const settled = [];
      for (const [page, count] of [[eight, 8], [forty, 40], [thousand, 1000]]) {
        page.set({ started });
        page.play(8 * SECOND, 60);
        page.set({ started, more: count });
        const drawn = { flakes: 0, big: 0, heaps: 0, stripsPerFrame: 0 };
        for (let elapsed = STEP; elapsed <= 12 * SECOND; elapsed += STEP) {
          const stripsBefore = page.weather.counts().strips;
          page.frame(STEP);
          const counts = page.weather.counts();
          const frame = { ...counts, stripsPerFrame: counts.strips - stripsBefore };
          for (const key of Object.keys(drawn)) {
            assert.ok(Number.isFinite(Number(frame[key] ?? NaN)), `seed ${seed}: missing ${key} count`);     // (`big`: whether there is one)
            drawn[key] = Math.max(drawn[key], Number(frame[key]));
          }
          assert.ok(peak(page.depths('top')) < windows.top[1], `seed ${seed}, ${count}: snow reaches the top`);
          const lower = page.depths('a');
          lower.forEach((height, column) => {
            const x = windows.a[0] + (column + 0.5) * S;
            if (x > windows.above[0] + S && x < windows.above[2] - S) {
              const gap = windows.a[1] - windows.above[3];
              assert.ok(height < gap, `seed ${seed}, ${count}: snow touches the window above at x=${x}`);
            }
          });
        }
        assert.ok(drawn.flakes > 0 && drawn.heaps > 0, `seed ${seed}, ${count}: snow was drawn`);
        assert.ok(page.sum('a') > 50, `seed ${seed}, ${count}: there is snow on the open part`);
        maxima.push(drawn);
        settled.push(page.sum('a'));
      }
      assert.ok(settled[2] <= 1.5 * settled[1], `seed ${seed}: 40 and 1000 presses left ${settled.slice(1)}`);
      const [reference, ...larger] = maxima;
      for (const drawn of larger) for (const key of Object.keys(reference)) {
        assert.ok(drawn[key] <= reference[key], `seed ${seed}: ${key} peak ${drawn[key]} exceeds ${reference[key]}`);
      }
    });
  }
});

test('Fast presses rise as smoothly as one press and keep a bounded picture', async () => {
  for (const seed of SEEDS) {
    const peaks = [];
    for (const [presses, duration] of [[10, 3 * SECOND], [100, MINUTE]]) {
      const started = beginning(seed);
      await withWeather(LEDGE, started, [{ saves: true }, { saves: true }], (single, rapid) => {
        const traces = [];
        for (const [page, count] of [[single, 1], [rapid, presses]]) {
          page.set({ started });
          page.play(5 * SECOND, 100);
          let last = page.depths('a'), next = 1, column = 0, edge = 0, gain = 0;
          const initial = total(last), live = { heaps: 0, big: 0 };
          for (let elapsed = 0; elapsed <= duration + 12 * SECOND; elapsed += STEP) {
            if (next <= count && elapsed >= (next - 1) * duration / count) page.set({ started, more: next++ });
            page.frame(STEP);
            const current = page.depths('a');
            column = Math.max(column, peak(current.map((height, i) => Math.abs(height - last[i]))));
            edge = Math.max(edge, Math.abs(total(current) - total(last)));
            gain = Math.max(gain, total(current) - initial);
            const counts = page.weather.counts();
            for (const key of Object.keys(live)) live[key] = Math.max(live[key], counts[key]);
            last = current;
          }
          const resting = page.weather.counts();
          traces.push({ column, edge, gain, live, resting });
        }
        const [one, many] = traces, label = `seed ${seed}, ${presses} presses over ${duration / SECOND} seconds`;
        assert.ok(one.gain > 20 && many.gain > one.gain, label);
        assert.ok(many.column <= 1, `${label}: largest change in one column ${many.column}, one press ${one.column}`);
        assert.ok(many.edge <= 4 * one.edge, `${label}: largest change on the edge ${many.edge}, one press ${one.edge}`);
        assert.ok(many.live.heaps <= one.live.heaps, `${label}: extra heaps stay in the picture`);
        assert.equal(many.resting.big, one.resting.big, `${label}: extra flying lumps remain after settling`);
        peaks.push(many.live.big);
      });
    }
    assert.ok(peaks[1] <= peaks[0], `seed ${seed}: flying pieces peak at ${peaks.join(' and ')} for the short and long bursts`);
  }
});

test('Pages handle duplicates, missing presses, and late arrivals without more work for a large count', async () => {
  for (const seed of SEEDS) {
    const started = beginning(seed);
    const quiet = { saves: true };
    await withWeather(LEDGE, started, [quiet, quiet, quiet], async (every, duplicate, skipped) => {
      const openPages = [every, duplicate, skipped];
      for (const page of openPages) {
        page.set({ started, more: 0 });
        page.play(8 * SECOND, 100);
      }
      for (let count = 1; count <= 4; count++) {
        every.set({ started, more: count });
        duplicate.set({ started, more: count });
        if (count === 1 || count === 4) skipped.set({ started, more: count });
        for (const page of openPages) page.play(5 * SECOND, 50);
        const before = duplicate.depths('a');
        duplicate.set({ started, more: count });
        // (Told anything, it counts the snow up to that moment: a frame's worth.)
        assert.ok(peak(duplicate.depths('a').map((height, column) => Math.abs(height - before[column]))) < 0.1, `seed ${seed}: replay of ${count} changed the edge immediately`);
        for (const page of openPages) page.play(5 * SECOND, 50);
        sameSnow(every, duplicate, `seed ${seed}: replay of ${count} added snow`);
      }
      sameSnow(every, skipped, `seed ${seed}: skipped two numbers`);

      every.set({ started, more: 1000 });
      every.play(8 * SECOND, 50);
      await withWeather(LEDGE, every.wall, [quiet, quiet], (ten, thousand) => {
        const calls = [];
        for (const [page, count] of [[ten, 10], [thousand, 1000]]) {
          const { exp, random } = Math;
          const work = { exp: 0, random: 0, draws: 0 };
          Math.exp = value => { work.exp++; return exp(value); };
          Math.random = () => { work.random++; return random(); };
          try {
            const before = page.weather.counts().strips;
            page.set({ started, more: count });
            page.frame(STEP, 0);
            work.draws = page.weather.counts().strips - before;
          } finally {
            Math.exp = exp;
            Math.random = random;
          }
          calls.push(work);
        }
        assert.ok(calls[0].exp > 0, 'the counter saw the calculation on the late page');
        assert.deepEqual(calls[1], calls[0], `seed ${seed}: more work to lay a thousand presses`);
        sameSnow(every, thousand, `seed ${seed}: opened after a thousand presses`);
      });
    });
  }
});

test('More snow works at either piling speed, with less motion, and after a pause', async () => {
  for (const seed of SEEDS) {
    const started = beginning(seed);
    for (const calm of [false, true]) {
      await withWeather(LEDGE, started, [{ calm }, { calm }, { calm }, { calm }], (slow, fast, slowPlain, fastPlain) => {
        const results = [];
        for (const [page, plain, piles] of [[slow, slowPlain, 'slowly'], [fast, fastPlain, 'fast']]) {
          page.set({ started, piles, bottom: false, balls: false });
          plain.set({ started, piles, bottom: false, balls: false });
          page.play(20 * SECOND, 60);
          plain.play(20 * SECOND, 60);
          const before = page.sum('a');
          page.set({ started, piles, more: 1, bottom: false, balls: false });
          page.frame(STEP);
          plain.frame(STEP);
          const first = page.sum('a') - before;
          // (One of the few flakes may lie where the snow is higher, and still fall on the other page.)
          const same = () => Math.abs(page.weather.counts().flakes - plain.weather.counts().flakes) <= 2;
          if (calm) assert.ok(same(), 'reduced motion has no extra flurry');
          for (let elapsed = STEP; elapsed < 2 * SECOND; elapsed += STEP) {
            page.frame(STEP);
            plain.frame(STEP);
            if (calm) assert.ok(same(), 'reduced motion has no extra flurry');
          }
          const added = page.sum('a') - plain.sum('a');
          assert.ok(added > 20, `seed ${seed}, ${piles}: a press covers more of the window`);
          if (calm) {
            assert.ok(first > 0.9 * added, `seed ${seed}, ${piles}: a still picture gets its snow at once`);
          } else {
            assert.ok(first < 0.3 * added, `seed ${seed}, ${piles}: snow gradually settles`);
          }
          assert.equal(page.sum('floor'), 0, `seed ${seed}, ${piles}: bottom setting is off`);
          results.push({ added, fallen: plain.sum('a') });
        }
        assert.ok(results[1].fallen > 2 * results[0].fallen, `seed ${seed}: fast piles much more from the falling snow`);
        // (Where more lies already less of it stays.)
        const ratio = results[1].added / results[0].added;
        assert.ok(ratio > 0.4 && ratio < 1.25, `seed ${seed}: a press adds about the same at either speed, not ${ratio.toFixed(2)} times as much`);
      });
    }
  }

  const page = await open(['bit'], { seed: 1, lies: null, dry: true });
  let frames = 0;
  const off = page.runtime.on('frame', () => frames++);
  try {
    await page.play(SECOND);
    const before = page.snow();
    page.runtime.pause();
    const pausedAt = frames;
    assert.equal(more(page), true);
    assert.equal(more(page), true);
    await page.play(3 * SECOND);
    assert.equal(frames, pausedAt, 'no drawings while paused');
    page.runtime.resume();
    await page.play(2 * SECOND);
    assert.ok(frames > pausedAt, 'drawing resumes');
    assert.ok(page.snow() > before + 20, 'the presses made while paused are visible after resuming');
  } finally {
    off();
    await page.close();
  }
});

test('There is always another More snow now while snow is falling', async () => {
  const checkpoints = new Set([1, 8, 9, 40, 1000]);
  const page = await open(['bit'], { seed: 1, lies: null, dry: true });
  try {
    await page.play(SECOND);
    assert.ok(hooks.weather.falling());
    const started = choice(page).started;
    for (let count = 1; count <= 1000; count++) {
      if (checkpoints.has(count)) {
        await page.play(100);
        assert.ok(hooks.weather.falling(), `snow falling before press ${count}`);
        assert.deepEqual(oneMore(choice(page), Date.now()), { more: pack(started, count) });
      }
      assert.equal(more(page), true, `press ${count}`);
      assert.equal(choice(page).more, count);
      assert.equal(choice(page).started, started);
    }
    assert.equal(more(page), true, 'another press after the thousandth');
    assert.equal(choice(page).more, 1001);
  } finally { await page.close(); }
});

test('The saved count belongs to its shower and malformed counts read as none', async () => {
  const page = await open(['bit'], { seed: 3, lies: null, dry: true });
  try {
    await page.play(SECOND);
    const { runtime } = page, started = choice(page).started;
    for (const count of [3, 8, 1000, COUNTED - 1]) {
      const saved = pack(started, count);
      assert.equal(helpingsOf(saved, started), count);
      runtime.setOptions({ weather: { started, more: saved } });
      assert.equal(choice(page).more, count, saved);
      assert.equal(more(page), true);
      assert.equal(choice(page).more, count + 1, saved);
      assert.equal(runtime.getPreference('weather.more'), pack(started, count + 1), 'the command writes the packed count');
    }
    const invalid = ['', '8', 'NaN', '-1', pack(started - 1, 3), pack(started, ''), pack(started, 'NaN'),
      pack(started, '-3'), pack(started, '1e3'), pack(started, '2:3')];
    assert.equal(helpingsOf(pack(started, '9'.repeat(100)), started), COUNTED, 'there is an end to what is counted');
    for (const saved of invalid) {
      assert.equal(helpingsOf(saved, started), 0, `saved value ${JSON.stringify(saved)}`);
      runtime.setOptions({ weather: { started, more: saved } });
      assert.equal(choice(page).more, 0, `saved value ${JSON.stringify(saved)}`);
      assert.equal(more(page), true);
      assert.equal(choice(page).more, 1);
    }
    runtime.setOptions({ weather: { started, more: 8 } });
    assert.equal(choice(page).more, 8, 'a host can still pass a plain numeric count');
  } finally { await page.close(); }
});
