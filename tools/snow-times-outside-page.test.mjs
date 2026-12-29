import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextSnow, showerAt } from '../engine/weather/showers.js';
import { hooks, MINUTE, NEVER, open, SECOND } from './lib/snow-outside.mjs';
import { only } from './lib/snow-sizes.mjs';

const DAY = 24 * 60 * MINUTE;
const CLOCK = Date.UTC(2035, 0, 1, 0, 3);
const WINDOW = [200, 820, 420];
const chosen = page => page.runtime.getOptions().weather;
const tell = (page, weather) => page.runtime.setOptions({ weather });
const falling = () => Boolean(hooks.weather?.falling());
const counts = page => page.runtime.inspect.weatherCounts();

async function withPage(check) {
  const page = await open(['bit'], { seed: 3, snow: false, lies: null, windows: [WINDOW], numbers: NEVER });
  const errors = [];
  const off = page.runtime.on('change', event => {
    if (event.type === 'failed' || event.type === 'weather-failed') errors.push(event);
  });
  try {
    await check(page);
    assert.deepEqual(errors, [], 'no companion or weather errors');
  } finally {
    off();
    await page.close();
  }
}

async function goTo(page, at) {
  const jump = at - Date.now() - 50;
  assert.ok(jump >= 0, `advance the page to ${at} from ${Date.now()}`);
  page.desk.world.pass(jump);
  page.mouse.to({ x: 100 + (at % 29), y: 120 });
  await page.play(50, 50);
  assert.equal(Date.now(), at);
}

function showSnow(page, often, started, more = {}) {
  tell(page, { kind: 'snow', often, started, balls: false, ...more });
}

function closeAmount(actual, expected, label) {
  assert.ok(expected > 0 && Math.abs(actual - expected) <= expected * 0.1,
    `${label}: ${actual} units with ${expected} on the reference page`);
}

test('Let it snow now keeps an always snowfall intact and restarts it after Stop', async () => {
  for (const often of ['always', '30/30']) {
    await withPage(async page => {
      await goTo(page, CLOCK);
      showSnow(page, often, CLOCK - 2 * MINUTE);
      await page.play(SECOND, 50);
      assert.ok(falling() && page.snow() > 0, often);
      const before = chosen(page);
      const saved = page.runtime.getPreference('weather.started');
      page.runtime.commands.startShower();
      await page.play(SECOND, 50);
      assert.deepEqual(chosen(page), before, `${often} keeps its snowfall`);
      assert.equal(page.runtime.getPreference('weather.started'), saved);
      assert.ok(falling(), `${often} still snows`);

      const stopped = Date.now();
      assert.equal(page.runtime.commands.stopSnow(), true, often);
      assert.equal(chosen(page).ended, stopped);
      assert.equal(chosen(page).often, often);
      await page.play(11 * SECOND, 100);
      assert.equal(falling(), false);
      assert.equal(counts(page)?.flakes ?? 0, 0);
      assert.equal(page.snow(), 0);
      await goTo(page, stopped + DAY);
      assert.equal(falling(), false, `${often} stays stopped the next day`);
      page.runtime.commands.startShower();
      await page.play(SECOND, 50);
      const { started, ended } = chosen(page);
      assert.ok(started > stopped && ended === stopped, `${often} restarts after its stop`);
      assert.ok(falling() && counts(page)?.flakes > 0, `${often} has flakes again`);
      await goTo(page, started + 7 * MINUTE);
      assert.ok(falling(), `${often} restarts without a five-minute end`);

      assert.equal(page.runtime.commands.stopSnow(), true);
      await page.play(11 * SECOND, 100);
      assert.equal(falling(), false);
      tell(page, { often });
      await page.play(SECOND, 50);
      assert.ok(falling(), `choosing ${often} again restarts it`);
    });
  }
});

test('an own-time request falls in the dry gap and Stop skips the still-pending natural shower', async () => {
  const often = '30/5', width = 30 * MINUTE;
  let slot = Math.ceil(CLOCK / width) * width, start;
  for (; slot < CLOCK + DAY; slot += width) {
    start = nextSnow(slot, slot + width, often, 0);
    if (start - slot >= 8 * MINUTE) break;
  }
  assert.ok(slot < CLOCK + DAY && start < slot + width);
  const next = nextSnow(slot + width, slot + 2 * width, often, 0);
  await withPage(async page => {
    await goTo(page, start - 7 * MINUTE);
    showSnow(page, often, 0);
    await page.play(SECOND, 50);
    assert.equal(falling(), false);
    page.runtime.commands.startShower();
    await page.play(2 * SECOND, 50);
    assert.ok(falling() && counts(page)?.flakes > 0, 'a requested shower starts in the gap');
    const requested = chosen(page).started;
    await goTo(page, requested + 5 * MINUTE + 2 * SECOND);
    assert.equal(falling(), false, 'the requested shower ends independently');
    assert.ok(page.snow() > 0, 'the request leaves snow that can be stopped');
    assert.equal(page.runtime.commands.stopSnow(), true);
    await goTo(page, start + MINUTE);
    assert.equal(falling(), false, 'the pending natural shower was skipped');
    assert.equal(page.snow(), 0, 'the stopped stretch leaves no snow');
    await goTo(page, next + 30 * SECOND);
    assert.ok(falling() && page.snow() > 0, 'the next stretch has its own shower');
  });
});

test('More snow increases the amount and a later page sees the saved helpings', async () => {
  let saved, at, amount;
  await withPage(async page => {
    await goTo(page, CLOCK);
    showSnow(page, 'always', CLOCK);
    await page.play(30 * SECOND, 100);
    const before = page.snow();
    assert.ok(before > 0 && falling());
    for (let i = 0; i < 2; i++) assert.equal(page.runtime.commands.moreSnow(), true);
    await page.play(3 * SECOND, 50);
    amount = page.snow();
    assert.ok(amount > before * 1.2, `two helpings: ${before} to ${amount}`);
    at = Date.now();
    assert.equal(chosen(page).started, CLOCK);
    assert.equal(chosen(page).more, 2);
    saved = {
      started: page.runtime.getPreference('weather.started'),
      more: page.runtime.getPreference('weather.more'),
    };
  });

  await withPage(async page => {
    await goTo(page, at - SECOND);
    showSnow(page, 'always', saved.started, { more: saved.more });
    await page.play(SECOND, 50);
    assert.equal(Date.now(), at);
    assert.equal(chosen(page).more, 2);
    assert.ok(falling());
    closeAmount(page.snow(), amount, 'late page with two helpings at the same clock reading');
  });
});

test('days and years of always keep the snow and visible weather resources bounded', { timeout: 5000 }, async () => {
  await withPage(async page => {
    await goTo(page, CLOCK);
    showSnow(page, 'always', CLOCK);
    await page.play(SECOND, 50);
    let first, high;
    for (const days of [1, 3, 10, 31, 365, 3650]) {
      await goTo(page, CLOCK + days * DAY);
      const amount = page.snow(), { heaps, strips, flakes } = counts(page);
      let peak = 0;
      for (let x = WINDOW[0]; x <= WINDOW[1]; x += page.S) peak = Math.max(peak, page.desk.depth(x, 0));
      assert.ok(falling() && amount > 0, `day ${days}: ${amount} units`);
      assert.equal(heaps, 1, `day ${days}: the page has one snowy edge`);
      assert.ok(strips <= 12 && flakes <= 10_000, `day ${days}: ${strips} strips, ${flakes} flakes`);
      first ??= amount;
      high ??= peak;
      closeAmount(amount, first, `day ${days} on the same edge`);
      closeAmount(peak, high, `day ${days} at the highest point`);
    }
  });
});

test('a snowman melts on its own schedule even while new snow keeps falling', async () => {
  only('small');
  try {
    const own = '120/90';
    const start = nextSnow(CLOCK, CLOCK + DAY, own, 0);
    for (const [often, at, started] of [['always', CLOCK, CLOCK - 3 * MINUTE], [own, start + 3 * MINUTE, 0]]) {
      await withPage(async page => {
        await goTo(page, at);
        showSnow(page, often, started);
        await page.play(SECOND, 50);
        page.stand('bit', 0, 500);
        const show = page.shows('bit', 'weather', { what: 'snowman' });
        assert.ok(await page.until(() => show.over !== null, 30 * SECOND, 50), `${often}: Show me finishes`);
        assert.ok(show.played, `${often}: ${show.reason}`);
        const finished = Date.now();
        const men = () => hooks.weather.snowmen().men;
        const [man] = men();
        assert.ok(man?.shown && !man.site, `${often}: the completed snowman stands`);
        await goTo(page, finished + 45 * MINUTE - SECOND);
        assert.ok(men().includes(man) && !man.on.thaws, `${often}: intact just before 45 minutes`);
        const firstPoll = finished + 45 * MINUTE + 14 * SECOND;
        let firstMelt = null;
        for (let at = firstPoll; at <= finished + 52 * MINUTE + 14 * SECOND; at += 15 * SECOND) {
          await goTo(page, at);
          if (man.on.thaws) { firstMelt = at; break; }
        }
        assert.ok(firstMelt && men().includes(man), `${often}: starts melting at 45–52 minutes while still standing`);
        await goTo(page, firstMelt + 19 * MINUTE);
        assert.ok(men().includes(man) && man.shown, `${often}: still visible in the twentieth minute of melting`);
        await goTo(page, firstMelt + 20 * MINUTE + SECOND);
        assert.ok(!men().includes(man), `${often}: gone after 20 minutes of melting`);
        assert.ok(falling() && page.snow() > 0, `${often}: the snowfall and its snow are still there`);
      });
    }
  } finally { only(); }
});

test('the page saves unfamiliar frequency words verbatim and follows sometimes', async () => {
  const words = ['future-frequency', '9/5', '30/31', '030/5', ' 30/5', 'always ', ''];
  const start = nextSnow(CLOCK, CLOCK + 2 * DAY, 'sometimes', 0);
  assert.ok(start < CLOCK + 2 * DAY);
  const { end } = showerAt(start, 'sometimes', 0);
  await withPage(async page => {
    await goTo(page, start + MINUTE);
    showSnow(page, 'sometimes', 0);
    await page.play(SECOND, 50);
    assert.ok(falling(), 'the reference frequency is wet');
    for (const word of words) {
      tell(page, { often: word });
      await page.play(200, 50);
      assert.equal(page.runtime.getPreference('weather.often'), word, JSON.stringify(word));
      assert.ok(falling(), `${JSON.stringify(word)} at ${Date.now()} during a sometimes shower`);
    }
    await goTo(page, end + SECOND);
    for (const word of words) {
      tell(page, { often: word });
      await page.play(200, 50);
      assert.equal(page.runtime.getPreference('weather.often'), word, JSON.stringify(word));
      assert.equal(falling(), false, `${JSON.stringify(word)} at ${Date.now()} after a sometimes shower`);
    }
  });
});

test('paused and sleeping pages catch up to a page that kept drawing', async () => {
  const own = '30/5';
  const ownStart = nextSnow(CLOCK, CLOCK + DAY, own, 0);
  for (const [often, from, to, start] of [
    ['always', CLOCK, CLOCK + 4 * MINUTE, CLOCK],
    [own, ownStart - SECOND, ownStart + 7 * MINUTE, 0],
  ]) {
    let reference;
    for (const mode of ['drawing', 'paused', 'asleep']) {
      await withPage(async page => {
        await goTo(page, from);
        showSnow(page, often, start);
        await page.play(SECOND, 50);
        const before = page.snow();
        if (mode === 'drawing') {
          await page.play(to - Date.now(), 500);
          reference = { amount: page.snow(), falling: falling() };
          assert.ok(reference.amount > before + 10, `${often} accumulated during the comparison`);
        } else {
          if (mode === 'paused') page.runtime.pause();
          page.desk.world.pass(to - Date.now() - 50);
          if (mode === 'paused') page.runtime.resume();
          page.mouse.to({ x: 140, y: 120 });
          await page.play(50, 50);
          assert.equal(Date.now(), to);
          closeAmount(page.snow(), reference.amount, `${often}, ${mode}`);
          assert.equal(falling(), reference.falling, `${often}, ${mode}`);
        }
      });
    }
  }
});
