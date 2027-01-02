// Real input, action records and heaps. The desk advances both clocks.
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomFrom } from '../preview/gallery/random.js';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { fighters } from '../engine/abilities/snowballfight.js';
import { hooks } from '../engine/hooks.js';
import { doing, during } from '../engine/records.js';
import { props } from '../engine/stage.js';
import { FLOOR } from '../engine/world.js';
import { nextSnow } from '../engine/weather/showers.js';
import { SNOW_TIMES } from '../engine/weather/snow-times.js';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';

let start = 1e10;
const random = randomFrom(829);
const pair = ['clawd', 'bit'];
const second = 1000, minute = 60 * second;
async function page(t, ids, mode, lies) {
  const saved = new Map(), writes = [];
  const storage = {
    get: key => saved.get(key),
    set(key, text) { saved.set(key, text); if (key.startsWith('weather')) writes.push([key, text]); },
  };
  // The floor under this window is covered. Start the requested show
  // on its ledge so a quiet walk out from under it cannot delay setup.
  const initialSpots = mode === 'ambient' ? Object.fromEntries(ids.map((id, i) =>
    [id, { surfaceId: 'w0:top', at: .4 + .2 * i }])) : undefined;
  const d = await snowballDesk(ids, { start: start += 1e8, snow: false, every: 40, lies, storage, options: { mode, snowByMode: true, initialSpots } });
  t.after(async () => { only(); await d.close(); assert.deepEqual(d.errors.map(String), []); });
  await d.until(() => ids.every(id => d.me(id).idle), 30000);
  ids.forEach((id, i) => d.world.place(id, 'w0:top', ids.length > 1 ? 690 + 220 * i : 1000));
  d.snapshot = () => JSON.stringify([writes, d.runtime.inspect.weatherChoice()]);
  return d;
}

function action(me, id) {
  for (let r = doing(me); r; r = r.outer) if (r.id === id) return r;
}

function show(d) {
  let answer;
  d.runtime.showMe.play('clawd', 'weather', { with: 'bit', what: 'fight' }).then(a => { answer = a; });
  return async () => {
    await d.until(() => answer, minute);
    assert.deepEqual(answer, { played: true, reason: null });
  };
}

test('a requested fight can load its own snow in Ambient without waking a neighbor', async t => {
  const d = await page(t, [...pair, 'cat'], 'ambient', null), before = d.snapshot();
  d.world.place('cat', 'floor', 100);
  const cat = d.me('cat');
  cat.sleeping = cat.napping = true;
  assert.equal(d.weather, null);
  const done = show(d);
  await d.until(() => fighters() && hooks.weather?.snows() && hooks.weather.falling(), minute);
  await done();
  await d.play(second);
  assert.ok(cat.sleeping && !cat.wakeRequest);
  assert.ok(!hooks.weather?.on());
  assert.equal(d.snapshot(), before);
});

// Use an offered move with its ordinary decision, on a live run token.
function play(d, id, act) {
  assert.ok(act, id);
  d.runtime.commands.run(d.me('clawd'), g => during(g, { id, turn: true, asked: false }, act));
}
const ballGames = ['hand', 'flight', 'hit'];
async function prepare(d, phase) {
  const me = d.me('clawd');
  const wait = ms => d.play(1 + Math.floor(random() * ms));
  if (phase === 'falling' || phase === 'melting') {
    await d.until(() => d.runtime.inspect.weatherCounts()?.flakes && d.snow() > 0, 3000);
    if (phase === 'melting') {
      const { showers, melting } = SNOW_TIMES;
      d.world.pass(d.runtime.getOptions().weather.started + showers.asked + melting.lies + 1000 - Date.now());
      await d.play(200);
      const before = d.snow();
      d.world.pass(5000 + random() * minute);
      await d.play(200);
      assert.ok(d.snow() > 0 && d.snow() < before);
      assert.ok(!hooks.weather.snows());
    } else {
      d.world.pass(random() * 2 * minute);
      await d.play(200);
      assert.ok(hooks.weather.snows() && d.runtime.inspect.weatherCounts().flakes > 0);
    }
  } else if (ballGames.includes(phase)) {
    await d.aBall();
    d.every = 16;
    assert.deepEqual(await d.grab(), { thing: 'snowball' });
    if (phase === 'hand') {
      await d.mouse.moves([{ x: 700, y: 200, ms: 300 }]);
      await wait(800);
      assert.equal(d.ball()?.state, 'inHand');
    } else {
      await d.throwsAt('clawd');
      if (phase === 'flight') {
        await wait(80);
        assert.equal(d.ball()?.state, 'flying');
      } else {
        await d.until(() => doing(me)?.id === 'hit', 3000);
        await wait(80);
        assert.equal(doing(me)?.id, 'hit');
      }
    }
  } else if (phase === 'climb') {
    for (let x = 2; x < 1600; x += 4) hooks.weather.take(FLOOR, x, 99);
    d.world.place('clawd', 'floor', 300);
    await d.play(100);
    play(d, 'up', hooks.weather.things(me).find(p => p[4] === 'up')?.[2]);
    await d.until(() => me.moving || me.dest, 5000);
    await wait(120);
    assert.ok(!me.idle && (me.moving || me.dest || me.inLeap));
  } else if (phase === 'snowman') {
    only('big');
    play(d, 'snowman', hooks.weather.builds(me, d.me('bit'), 'any'));
    const half = () => hooks.weather.snowmen().men.some(m => m.site && m.n === 1);
    await d.until(half, 20000);
    await wait(200);
    assert.ok(half());
  } else {
    const done = phase === 'show' ? show(d) : null;
    if (!done) play(d, 'snowFight', () => { assert.ok(hooks.weather.fights(me, d.me('bit'))); });
    await d.until(() => fighters() && d.left().length, 15000);
    await wait(1800);
    assert.equal(fighters()?.length, 2);
    return done;
  }
}

for (const phase of ['falling', 'melting', ...ballGames, 'climb', 'snowman', 'fight', 'show']) {
  for (let n = 0; n < 20; n++) test(phase + ' interrupted at a different frame ' + n, async t => {
    const ids = phase === 'show' ? [...pair, 'cat'] : ['snowman', 'fight'].includes(phase) ? pair : ['clawd'];
    const lies = ['falling', 'melting'].includes(phase) ? null : 4;
    const d = await page(t, ids, 'lively', lies);
    d.snows({ bottom: phase !== 'climb' });
    await d.play(200);
    d.world.pass(100 * second);
    await d.play(200);
    if (lies) { await d.lie(); await d.play(200); }
    const before = d.snapshot(), done = await prepare(d, phase);
    // A throw records its own hint before the change.
    const atCut = d.snapshot(), me = d.me('clawd');
    const climb = phase === 'climb' && action(me, 'up');
    if (phase === 'climb') assert.ok(climb && !climb.asked && !climb.over);
    if (phase === 'show') assert.equal(atCut, before);
    assert.ok(d.runtime.commands.setMode('ambient', { gently: !!(n % 2) }));
    assert.equal(d.ball(), null);
    assert.ok(!hooks.weather?.inBall(d.me('clawd')));
    if (done) {
      await d.play(200);
      assert.ok(fighters() && hooks.weather.on());
      assert.equal(hooks.weather.notice(d.me('cat')), null);
      assert.deepEqual(hooks.weather.things(d.me('cat')), []);
      await done();
    }
    await d.world.play(second, 40);
    assert.ok(!hooks.weather?.snows());
    if (done) assert.ok(d.runtime.inspect.weatherCounts()?.heaps > 0, 'snow melts after the requested fight');
    await d.world.play(2 * second, 40);
    if (climb) {
      assert.ok(climb.over && !action(me, 'up'));
      // A stop below the window leaves Clawd on a covered stretch of
      // floor. Only the new walk out of it may outlast the snow.
      if (!me.idle) {
        assert.ok(action(me, 'moveOn') && doing(me).trip?.rescue);
        assert.equal(doing(me).id, 'walk');
        await d.until(() => me.idle, 30000);
      }
    }
    for (const id of ids) assert.deepEqual(leftOn(d.me(id)), [], id);
    assert.equal(fighters(), null);
    assert.deepEqual([...props].filter(p => ['snowball', 'bigSnowball', 'specks', 'flake'].includes(p.kind)).map(p => p.kind), []);
    d.world.pass(12000);
    await d.play(200);
    assert.equal(hooks.weather, undefined);
    d.runtime.commands.setMode('lively');
    await d.play(200);
    assert.ok(!hooks.weather.snows() && !d.snow());
    const next = nextSnow(Date.now(), Date.now() + 7 * 24 * 60 * minute, 'rarely', 0);
    d.world.pass(next - Date.now() + minute);
    await d.until(() => hooks.weather.snows() && d.snow() > 0, 2000);
    assert.equal(d.snapshot(), atCut);
  });
}
