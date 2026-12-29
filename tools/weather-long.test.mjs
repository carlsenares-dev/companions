// Snow without a break and at own times in the real runtime with the real snow (runtime/weather.js, engine/weather/): what a page does that was paused meanwhile, what a stop leaves, and how long a snowman stands.
//   node --test tools/weather-long.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { only } from './lib/snow-sizes.mjs';
import { hooks } from '../engine/hooks.js';
import { STAGES } from '../engine/weather/manlook.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR, { clearing, building, snowman: { melts }, melting: { lies }, showers: { longest } } = SNOW_WEATHER;
let desk = null, start = 9e10;
const closes = async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; only(); assert.deepEqual(wrong.map(String), []); };
afterEach(closes);
// A page at noon, or so long after that, with one of them on it. (By chance it snows none for three hours then.)
async function page({ after = 0, who = ['bit'], ...more } = {}) {
  await closes();
  desk = await snowballDesk(who, { snow: false, lies: null, start: start += 1e8, ...more });
  desk.world.pass(after); await desk.play(100);
}
// How many flakes are in the air, how many edges have snow that is drawn, and how much of it lies on the window for the companions (none once it is switched off, while what is drawn still melts). (Flakes are only drawn, and companions awake, while somebody is at the computer: comes.)
const there = () => { const { flakes = 0, heaps = 0 } = desk.runtime.inspect.weatherCounts() ?? {}; return [flakes, heaps, hooks.weather ? desk.snow() : 0]; };
const comes = async () => { desk.hears({ type: 'key' }); await desk.play(2 * SECOND); };
const paused = async (ms, does) => { desk.runtime.pause(); does(); desk.world.pass(ms); desk.runtime.resume(); await desk.play(SECOND); };

test('a page that was paused while how often it snows was changed goes by the new choice from that moment on', async () => {
  await page();
  desk.choose({ kind: 'snow', often: 'rarely', started: 0 }); await desk.play(SECOND);
  assert.equal(desk.snow(), 0);
  await paused(HOUR, () => desk.choose({ often: '10/9' }));
  const there = desk.snow();
  await page({ after: HOUR + SECOND });
  desk.choose({ kind: 'snow', often: '10/9', started: 0 }); await desk.play(SECOND);
  const later = desk.snow();
  assert.ok(later > 300 && Math.abs(there - later) < 0.1 * later, `${there} units, and ${later} on a page that opens then`);
  // The other way round: from then on none came down, and what lay there melted.
  await paused(2 * HOUR, () => desk.choose({ often: 'rarely' }));
  assert.equal(desk.snow(), 0);
});

test('switched off while the page was paused, it melts within seconds from when that goes on, and isn\'t gone at once', async () => {
  await page();
  desk.choose({ kind: 'snow', often: 'always' }); await desk.play(SECOND);
  desk.world.pass(HOUR); await desk.play(SECOND);
  const drawn = [there()[1]];
  await paused(HOUR, () => desk.choose({ kind: 'off' }));
  for (const ms of [0, 2 * SECOND, clearing.heaps]) { await desk.play(ms); drawn.push(there()[1]); }
  assert.ok(drawn.slice(0, 3).every(n => n > 0) && drawn[3] === 0, `${drawn} edges with snow: before, then after one second, three and ${3 + clearing.heaps / SECOND}`);
});

test('always, stopped: within seconds nothing falls or lies there any more, none comes for days, and asked for again it snows', async () => {
  await page();
  desk.choose({ kind: 'snow', often: 'always' }); await desk.play(SECOND);
  desk.world.pass(HOUR); await comes();
  assert.ok(there().every(n => n > 0) && desk.snow() > 300, `${there()}`);
  assert.equal(desk.runtime.commands.stopSnow(), true);
  await desk.play(clearing.heaps + 3 * SECOND);
  assert.deepEqual(there(), [0, 0, 0]);
  for (const ms of [10 * MINUTE, 3 * HOUR, 5 * DAY]) {
    desk.world.pass(ms); await comes();
    assert.deepEqual([...there(), desk.runtime.inspect.weatherLevel()], [0, 0, 0, 'still']);
  }
  desk.runtime.commands.startShower(); await desk.play(SECOND);
  desk.world.pass(5 * MINUTE); await comes();
  assert.ok(there().every(n => n > 0) && desk.snow() > 100, `${there()}`);
});

// ---------- a snowman ----------
const TWO = ['clawd', 'bit'], men = () => hooks.weather.snowmen().men, idle = () => TWO.every(id => desk.me(id).idle && !desk.me(id).sleeping);
const stand = async (on, at) => { TWO.forEach((id, i) => desk.world.place(id, on, at[i])); await desk.play(100); };
// Two build one where it snows like that, go to another window, and leave all of the snow alone: the snowman, and when it was finished. `later`: so much later than else.
async function built(weather, later = 0) {
  await page({ who: TWO, lies: 3, windows: [[200, 1400, 520], [20, 180, 200, 400]] });
  only('big');
  await desk.until(idle);
  // (In own times of twelve hours it snows by then, and for hours to come.)
  desk.world.pass(12 * HOUR - Date.now() % (12 * HOUR) + 25 * MINUTE + later);
  await comes(); await desk.until(idle); await stand('w0:top', [690, 910]);
  desk.choose({ kind: 'snow', ...weather });
  await desk.until(() => hooks.weather); await desk.play(50);
  desk.world.pass(building.first + 10 * SECOND); await desk.play(100); await desk.lie();
  const script = hooks.weather.builds(desk.me('clawd'), desk.me('bit'), 'any');
  assert.ok(script, 'they can build one');
  desk.runtime.commands.run(desk.me('clawd'), async g => { await script(g); });
  await desk.until(() => hooks.weather.snowmen().finished > 0, 40 * SECOND);
  const it = { man: men()[0], at: Date.now() };
  await desk.until(idle, 10 * SECOND);
  for (const id of TWO) desk.runtime.setCompanion(id, { does: { weather: false } });
  await stand('w1:top', [60, 140]);
  return it;
}

test('where it snows without a break, and for hours at own times, a snowman stands about as long as after a shower by chance and then melts as ever, each after a time of its own; and there is room for the next one', async () => {
  const stood = [];
  // (Everything goes the same way both times: they stand at the same place, and only the second in which they were finished is another.)
  for (const [weather, later] of [[{ often: 'always' }, 0], [{ often: '720/700', started: 0 }, 6 * SECOND]]) {
    const { man, at } = await built(weather, later), stages = [];
    let thaws = null;
    while (men().includes(man)) {
      await desk.world.play(5 * SECOND, SECOND);
      thaws ??= man.on.thaws;
      if (men().includes(man) && stages.at(-1) !== man.stage) stages.push(man.stage);
      assert.ok(Date.now() - at < 2 * HOUR, `${weather.often}: it stands for good`);
    }
    const whole = thaws - at, rest = Date.now() - thaws;
    assert.ok(whole > lies - 2 * SECOND && whole < lies + longest + 2 * SECOND, `${weather.often}: it begins to melt after ${whole / MINUTE} minutes`);
    assert.deepEqual(stages, [...Array(STAGES).keys()], 'picture by picture');
    assert.ok(Math.abs(rest - melts) < 10 * SECOND, `${weather.often}: that takes ${rest / MINUTE} minutes`);
    stood.push(whole);
    assert.ok(desk.snow() > 300, 'the snow stays');
    await comes(); await desk.until(idle, 30 * SECOND); await stand('w0:top', [690, 910]);
    for (const id of TWO) desk.runtime.setCompanion(id, { does: {} });
    assert.ok(hooks.weather.builds(desk.me('clawd'), desk.me('bit'), 'any'), `${weather.often}: another one can come`);
  }
  assert.ok(Math.abs(stood[0] - stood[1]) > SECOND / 2, `${stood.map(ms => ms / MINUTE)} minutes`);
});

test('a page that slept for hours in such snow has no snowman of before any more; one that stands there for long already when snow without a break is chosen begins to melt then, and isn\'t gone at once', async () => {
  await built({ often: 'always' });
  desk.world.pass(3 * HOUR); await desk.play(100);
  assert.deepEqual([men().length, hooks.weather.snowmen().air.length], [0, 0]);

  const { man } = await built({ often: 'rarely' });
  // (By chance one shower can follow another for hours, too: here somebody asks for them. As long as it is so it stands.)
  for (let k = 0; k < 6; k++) { desk.world.pass(20 * MINUTE); desk.snows(); await desk.play(SECOND); }
  assert.deepEqual([men().includes(man), man.stage, man.on.thaws], [true, 0, null]);
  desk.choose({ often: 'always' }); await desk.play(SECOND);
  assert.deepEqual([men().includes(man), man.stage], [true, 1]);
  assert.ok(Date.now() - man.on.thaws <= SECOND);
});

test('the clock set back by an hour while one melts in such snow: it goes on from the picture it is at', async () => {
  const { man } = await built({ often: 'always' }), each = melts / (STAGES - 1);
  while (man.stage < 2) { await desk.world.play(5 * SECOND, SECOND); assert.ok(men().includes(man)); }
  const now = Date.now;
  Date.now = () => now() - HOUR;
  await desk.play(SECOND);
  assert.equal(man.stage, 2);
  await desk.world.play(each + 5 * SECOND, SECOND);
  assert.deepEqual([men().includes(man), man.stage], [true, 3]);
});
