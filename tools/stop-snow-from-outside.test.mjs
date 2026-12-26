import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginning, hooks, MINUTE, otherCanvases, SECOND, showers, SNOW, weather } from './lib/snow-lands.mjs';
import { props } from '../engine/stage.js';

// The page with companions on it brings canvases of its own, from the first time on that somebody opens one.
let pages = null;
async function open(ids, { dry, ...more }) {
  if (!pages) { otherCanvases(); pages = await import('./lib/snow-outside.mjs'); }
  return pages.open(ids, { ...more, ...(dry && { numbers: pages.NEVER }) });
}
const SEEDS = [1, 3, 7];
const FLAKES_GONE = SECOND + 100;
const HEAPS_GONE = 10 * SECOND + 100;
const chosen = page => page.runtime.getOptions().weather;
const stop = page => page.runtime.commands.stopSnow();
const more = page => page.runtime.commands.moreSnow();
const falling = () => Boolean(hooks.weather?.falling());
const flakes = page => page.runtime.inspect.weatherCounts()?.flakes ?? 0;
const tell = (page, weather) => page.runtime.setOptions({ weather });
const packedStart = ({ started, ended }) => `${started}:${ended}`;

async function withPage(seed, ids, check, { natural = false } = {}) {
  const page = await open(ids, { seed, lies: null, dry: !natural });
  const errors = [];
  const off = page.runtime.on('change', event => {
    if (event.type === 'failed' || event.type === 'weather-failed') errors.push(event);
  });
  try {
    await check(page);
    assert.deepEqual(errors, [], 'nobody and nothing failed during the scenario');
  } finally {
    off();
    await page.close();
  }
}

async function goTo(page, at) {
  const elapsed = at - Date.now();
  assert.ok(elapsed >= 0, 'the clock only advances');
  page.desk.world.pass(elapsed);
  // (No flakes fall where nobody has touched the computer for ten minutes: somebody does.)
  page.mouse.to({ x: 500 + Date.now() % 7, y: 500 });
  await page.play(33);
}

function nextNatural(from, often) {
  const limit = from + 24 * 60 * MINUTE;
  const start = showers.nextSnow(from, limit, often, 0);
  assert.ok(start >= from && start < limit, 'a natural shower is scheduled');
  const shower = showers.showerAt(start + 1, often, 0);
  assert.ok(shower?.end > start + 3 * SECOND, 'the scheduled shower lasts long enough to see');
  return shower;
}

async function watchClear(page, label) {
  await page.play(FLAKES_GONE, 50);
  assert.equal(falling(), false, `${label}: no snowfall after about a second`);
  assert.equal(flakes(page), 0, `${label}: no flakes remain in the air`);
  await page.play(HEAPS_GONE - FLAKES_GONE, 100);
  assert.equal(page.snow(), 0, `${label}: no lying snow after ten seconds`);
}

// (First what needs only the small page of snow-lands.mjs: one with companions on it takes its place for good.)
test('A shaken window loses its thin line and takes new snow once still, while a nudge keeps its snow', async () => {
  const window = (x, y) => ({ a: [x, y, x + 360, y + 150] });
  for (const seed of SEEDS) {
    const started = beginning(seed);
    const page = await weather(window(100, 240), { at: started, saves: true });
    try {
      page.set({ started, more: 2 });
      page.play(12 * SECOND, 50);
      const loaded = page.depths('a');
      assert.ok(loaded.some(height => height > 2), `seed ${seed}: an edge with snow`);
      page.see(window(100, 241));
      page.frame(30);
      const nudged = page.depths('a');
      assert.equal(nudged.length, loaded.length);
      assert.ok(nudged.every((height, i) => height >= loaded[i] - 0.25), `seed ${seed}: a one-pixel nudge preserves the snow`);

      page.see(window(150, 210));
      page.frame(30);
      hooks.weather.shaken('a');
      page.frame(30);
      const shaken = page.depths('a');
      const sum = depths => depths.reduce((total, depth) => total + depth, 0);
      assert.ok(sum(shaken) < sum(nudged), `seed ${seed}: the hard shake removed snow`);
      assert.ok(shaken.every(height => height === 0 || height >= 2), `seed ${seed}: a thin line remains after shaking`);
      for (let i = 0; i < 20; i++) {
        const before = page.depths('a');
        page.see(window(125 + (i % 2) * 35, 205 - (i % 2) * 18));
        page.frame(50);
        const moving = page.depths('a');
        assert.ok(moving.every((height, column) => height <= before[column] + 0.25), `seed ${seed}: moving snow grew in frame ${i}`);
      }
      const bare = sum(page.depths('a'));
      page.play(SNOW.slips.still + 30 * SECOND, 100);
      assert.ok(sum(page.depths('a')) > bare + 10, `seed ${seed}: snow settles again after the window stands still`);
    } finally { page.close(); }
  }
});

test('Stop snow clears falling and lying snow on every page and leaves the natural schedule alone', async () => {
  for (const [seed, phase] of [[1, 'falling'], [3, 'lying'], [7, 'falling']]) {
    const often = 'often';
    let saved, when, beforeStop;
    await withPage(seed, ['bit'], async page => {
      const first = nextNatural(Date.now() + 2 * MINUTE, often);
      const next = nextNatural(first.end + 1, often);
      page.runtime.setOptions({ alive: false, weather: { kind: 'snow', often, started: 0, balls: false } });
      // (Only a page that was there before a natural snowfall has its snow once that is over.)
      await page.desk.until(() => hooks.weather?.depthAt, SECOND);
      await goTo(page, phase === 'falling' ? first.start + 30 * SECOND : first.end + 2 * SECOND);
      await page.play(2 * SECOND, 100);
      assert.equal(falling(), phase === 'falling', `seed ${seed}: begins with ${phase} snow`);
      assert.ok(page.snow() > 0, `seed ${seed}: begins with snow on the ground`);
      beforeStop = Date.now();
      assert.equal(stop(page), true, `seed ${seed}: stop while snow is ${phase}`);
      const state = chosen(page);
      saved = page.runtime.getPreference('weather.started');
      assert.equal(saved, packedStart(state), 'the start and stop were saved together');
      assert.equal(state.kind, 'snow');
      assert.equal(state.often, often);
      assert.equal(state.started, 0, 'the shower was natural');
      assert.equal(state.ended, beforeStop);
      await watchClear(page, phase);
      when = Date.now();
      assert.ok(next.start > when + 2 * SECOND, 'there is a dry gap before the next shower');
      await goTo(page, next.start - SECOND);
      assert.equal(falling(), false, 'dry immediately before the scheduled start');
      await page.play(2 * SECOND, 50);
      assert.ok(falling(), 'the next shower begins on its original schedule');
    }, { natural: true });

    await withPage(seed, ['bit'], async peer => {
      peer.runtime.setOptions({ alive: false, weather: { kind: 'snow', often, started: 0, balls: false } });
      await peer.desk.until(() => hooks.weather?.depthAt, SECOND);
      await goTo(peer, beforeStop);
      assert.ok(peer.snow() > 0, 'the other page already has the same snow');
      tell(peer, { started: saved });
      await watchClear(peer, 'already open page');
    }, { natural: true });

    await withPage(seed, ['bit'], async late => {
      await goTo(late, when);
      tell(late, { kind: 'snow', often, started: saved, balls: false });
      await late.play(2 * SECOND, 50);
      assert.equal(chosen(late).ended, beforeStop);
      assert.equal(falling(), false, 'a newly opened page does not replay the stopped shower');
      assert.equal(flakes(late), 0);
      assert.equal(late.snow(), 0);
    }, { natural: true });
  }
});

test('Stop and More snow now can alternate within a second and the last press wins', async () => {
  for (const seed of SEEDS) await withPage(seed, ['bit'], async page => {
    await page.play(SECOND);
    assert.ok(falling());
    assert.equal(more(page), true);
    assert.equal(more(page), true);
    assert.equal(chosen(page).more, 2);
    const first = Date.now();
    for (let turn = 0; turn < 2; turn++) {
      const before = chosen(page);
      assert.equal(stop(page), true);
      const stopped = chosen(page);
      assert.ok(stopped.ended >= before.started);
      assert.equal(stopped.more, 0, 'none of the stopped shower’s helpings belong to the next one');
      assert.equal(more(page), true);
      const restarted = chosen(page);
      assert.ok(restarted.started > restarted.ended, 'the restart is newer even on the same clock tick');
      assert.equal(restarted.ended, stopped.ended);
      assert.equal(restarted.more, 1, 'the new shower starts at one helping');
      await page.play(100, 25);
    }
    assert.ok(Date.now() - first < SECOND, 'all four presses fit within a second');
    await page.play(SECOND, 50);
    assert.ok(falling() && flakes(page) > 0, 'the last press starts falling snow straight away');
    assert.equal(chosen(page).more, 1);
  });
});

test('Undo, weather toggles and old or malformed saved values cannot revive stopped snow or end an active shower', async () => {
  for (const seed of SEEDS) await withPage(seed, ['bit'], async page => {
    page.runtime.setOptions({ alive: false });
    await page.play(SECOND);
    const old = chosen(page).started;
    assert.ok(old > 0 && falling());
    assert.equal(stop(page), true);
    const ended = chosen(page).ended;
    await watchClear(page, 'stopped shower');
    tell(page, { piles: 'fast', balls: false });
    tell(page, { piles: 'slowly', balls: true });
    tell(page, { kind: 'off' });
    tell(page, { kind: 'snow', started: 0 });
    await page.play(SECOND, 50);
    assert.equal(falling(), false, 'turning weather back on leaves the stopped shower gone');
    tell(page, { started: old });
    await page.play(2 * SECOND, 50);
    assert.equal(chosen(page).ended, ended, 'undo and a plain old start preserve the cutoff');
    assert.equal(falling(), false);
    assert.equal(page.snow(), 0);

    assert.equal(more(page), true);
    await page.play(SECOND, 50);
    const active = chosen(page).started;
    tell(page, { started: String(active) });
    await page.play(SECOND, 50);
    assert.equal(chosen(page).started, active, 'a legacy numeric string still gives a start');
    assert.equal(chosen(page).ended, ended);
    assert.ok(falling() && flakes(page) > 0, 'the legacy start does not end a newer shower');

    const future = Date.now() + 24 * 60 * MINUTE;
    tell(page, { started: `${active}:${future}` });
    await page.play(SECOND, 50);
    assert.equal(chosen(page).ended, 0, 'a stop far ahead of the clock is ignored');
    assert.equal(chosen(page).started, active);
    assert.ok(falling(), 'the future stop does not suppress the current shower');

    for (const saved of [`${active}:3:4`, `${active}:never`, 'no:stop']) {
      tell(page, { started: saved });
      assert.equal(chosen(page).started, 0, saved);
      assert.equal(chosen(page).ended, 0, saved);
      assert.equal(more(page), true, saved);
      await page.play(SECOND, 50);
      assert.ok(falling() && flakes(page) > 0, `${saved} cannot keep the next snow away`);
    }

    const natural = nextNatural(Date.now() + 10 * MINUTE, 'often');
    tell(page, { kind: 'snow', often: 'often', started: 0, ended: 0 });
    await goTo(page, natural.start + SECOND);
    await page.play(SECOND, 50);
    assert.ok(falling() && flakes(page) > 0, 'a natural shower is now under way');
    for (const saved of ['0:4:5', '0:never', `0:${Date.now() + MINUTE}`]) {
      tell(page, { started: saved });
      await page.play(FLAKES_GONE, 50);
      assert.ok(falling() && flakes(page) > 0, `${saved} cannot stop a natural shower`);
    }
  }, { natural: true });
});

test('Companions finish their snow play and stay whole and on screen when the snow is stopped', async () => {
  for (const [seed, what] of [[1, 'snowman'], [3, 'fight'], [7, 'snowman']]) {
    const ids = ['clawd', 'bit'];
    await withPage(seed, ids, async page => {
      const { runtime, desk } = page;
      runtime.setOptions({ alive: false });
      assert.equal(more(page), true);
      await page.play(3 * SECOND, 50);
      const changes = [];
      let regions = [];
      const off = runtime.on('showMe', event => changes.push(event));
      const offRegions = runtime.on('hitRegions', next => { regions = next; });
      try {
        let finished;
        const play = runtime.showMe.play('clawd', 'weather', { with: 'bit', what });
        play.then(result => { finished = result; }, error => { finished = error; });
        // (In a fight a snowball is in somebody's hands or in the air; at a snowman both are at work.)
        const both = ids.map(id => desk.me(id));
        const busy = what === 'fight' ? () => [...props].some(({ kind, owner }) => kind === 'snowball' && both.includes(owner)) : () => both.every(me => hooks.weather?.apart(me));
        const playing = () => changes.some(event => event.playing) && busy();
        await desk.until(playing, 40 * SECOND);
        assert.ok(playing(), `both companions are occupied by the ${what}`);
        assert.equal(finished, undefined, `the ${what} is still going when stopped`);
        const places = new Map(ids.map(id => [id, { x: desk.me(id).x, y: desk.me(id).y }]));
        assert.equal(stop(page), true);
        await page.play(2 * SECOND, 25);
        assert.ok(finished, `the ${what} releases its Show me within two seconds`);
        assert.notEqual(finished.reason, 'failed');
        assert.ok(!(finished instanceof Error), String(finished));
        assert.ok(changes.some(event => event.playing === false), 'the Show me announces its end');
        for (const id of ids) {
          const companion = desk.me(id);
          assert.ok(!hooks.weather?.apart(companion), `${id} is no longer occupied by snow play`);
          assert.ok(runtime.getOptions().companions.includes(id), `${id} is still on screen`);
          assert.ok(regions.some(region => region.id === id && region.parts.length), `${id} can be clicked again`);
          assert.ok(Number.isFinite(companion.x) && Number.isFinite(companion.y), `${id} has a place`);
          const before = places.get(id);
          assert.ok(Math.hypot(companion.x - before.x, companion.y - before.y) < 80, `${id} stays near the place where it was playing`);
        }
      } finally {
        off();
        offRegions();
      }
    });
  }
});

test('Stopping the snow takes the snowball out of the pointer’s hand', async () => {
  await withPage(3, ['bit'], async page => {
    const { runtime, mouse, desk } = page;
    runtime.setOptions({ alive: false });
    let regions = [];
    const off = runtime.on('hitRegions', next => { regions = next; });
    try {
      assert.equal(more(page), true);
      await page.play(4 * SECOND, 50);
      const hill = regions.find(region => /^snow-[1-4]$/.test(region.id));
      assert.ok(hill, 'a visible hill can be grabbed');
      const [part] = hill.parts;
      const point = { x: part.x + part.width / 2, y: part.y + part.height / 2 };
      mouse.to(point);
      mouse.down(point);
      mouse.to({ x: point.x + 18, y: point.y - 20 });
      await page.play(100, 25);
      assert.ok(desk.ball(), 'the drag made a snowball');
      assert.equal(stop(page), true);
      await page.play(100, 25);
      assert.ok(!desk.ball(), 'stop removed the ball while the button was down');
      mouse.up({ x: point.x + 18, y: point.y - 20 });
      await page.play(SECOND, 50);
      assert.ok(!desk.ball(), 'letting go does not drop the cancelled ball');
    } finally { off(); }
  });
});

test('Stop snow with nothing to stop says no and leaves the choice alone', async () => {
  await withPage(1, ['bit'], async page => {
    tell(page, { kind: 'off', started: 0 });
    await page.play(HEAPS_GONE, 100);
    const off = { ...chosen(page) };
    const savedOff = page.runtime.getPreference('weather.started');
    assert.equal(stop(page), false);
    assert.deepEqual(chosen(page), off);
    assert.equal(page.runtime.getPreference('weather.started'), savedOff);

    const next = nextNatural(Date.now() + MINUTE, 'rarely');
    await goTo(page, next.start - 20 * SECOND);
    tell(page, { kind: 'snow', often: 'rarely', started: 0, ended: Date.now() - 12 * SECOND });
    await page.play(100);
    assert.equal(falling(), false);
    assert.equal(page.snow(), 0);
    const dry = { ...chosen(page) };
    const savedDry = page.runtime.getPreference('weather.started');
    assert.equal(stop(page), false);
    assert.deepEqual(chosen(page), dry);
    assert.equal(page.runtime.getPreference('weather.started'), savedDry);

    await page.runtime.setOnScreen('bit', false);
    assert.deepEqual(page.runtime.getOptions().companions, []);
    tell(page, { started: Date.now() });
    const empty = { ...chosen(page) };
    const savedEmpty = page.runtime.getPreference('weather.started');
    assert.equal(stop(page), false);
    assert.deepEqual(chosen(page), empty);
    assert.equal(page.runtime.getPreference('weather.started'), savedEmpty);
  });
});
