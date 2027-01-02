// How fast the snow piles up, as somebody chose (`piles`, engine/weather/snow.js): what lies there and when, that no more flakes come for it, that a change takes nothing from what lies
// there, and how much sooner companions play in it.   node --test tools/weather-piles.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lands, weather, field, beginning, hooks, SNOW, SECOND } from './lib/snow-lands.mjs';
import { snowballDesk } from './lib/snowball-desk.mjs';

const { piles, showers: { asked }, playing, building } = SNOW, windows = { a: [60, 150, 360, 260], b: [380, 100, 590, 300] };
const sum = page => page.sum('a') + page.sum('b');
// The whole weather without flakes: then everything comes down by the clock, the same every time.
async function snowing(at, more, does) {
  const page = await weather(windows, { at, saves: true });
  // (Chosen once more it brings the field to this very moment.)
  const now = also => { Object.assign(more, also); page.set({ started: at, ...more }); return page; };
  try { now(); return await does(page, now); } finally { page.close(); }
}

test('fast, three times as much comes down on bare edges, in as many lots; and it gets no higher than ever', async () => {
  assert.equal(piles.fast, 3 * piles.slowly);
  for (let seed = 1; seed <= 4; seed++) {
    const at = beginning(seed), after = (choice, ms) => snowing(at, { piles: choice }, (page, now) => { page.play(ms, 250); now(); return sum(page); });
    const [slow, fast] = [await after('slowly', 30 * SECOND), await after('fast', 30 * SECOND)];
    assert.ok(fast > 2 * slow && fast < 3 * slow + 1e-6, `seed ${seed}: ${fast} units after half a minute, slowly ${slow}`);      // (the nearer an edge is to full, the less of it stays)
    const [all, most] = [await after('slowly', asked), await after('fast', asked)];
    assert.ok(most >= all && most < 1.5 * all, `seed ${seed}: ${most} units after a whole shower, slowly ${all}`);
  }
  // The same lots at the same places: snow that stays where it comes down shows which.
  const spots = times => { const page = lands(windows); field.grow(page.field, page.wall, page.wall + 5 * SECOND, null, 0, null, times); return page.on('a').map(units => units > 0); };
  assert.ok(spots(1).some(Boolean)); assert.deepEqual(spots(3), spots(1));
});

test('there are no more flakes in the air for it', async () => {
  const flakes = async choice => { const page = await weather(windows); try { page.set({ piles: choice }); page.play(20 * SECOND); return page.weather.counts().flakes; } finally { page.close(); } };
  const [slow, fast] = [await flakes('slowly'), await flakes('fast')];
  // (Those that come down on higher snow are down a little sooner.)
  assert.ok(slow > 50 && fast <= slow && fast > 0.95 * slow, `${fast} flakes, slowly ${slow}`);
});

test('what fell until the change fell as it was chosen then, either way', async () => {
  for (const [first, then] of [['slowly', 'fast'], ['fast', 'slowly']]) {
    // (The last step of the weather is a while ago as somebody chooses: what fell since then is part of it.)
    const until = choice => snowing(beginning(7), { piles: first }, (page, now) => { page.play(40 * SECOND, 250); const lay = sum(page); page.wall += 1.5 * SECOND; now({ piles: choice }); page.frame(1, 0); return [page.depths('a'), sum(page) - lay]; });
    const [[stays, more], [changed]] = [await until(first), await until(then)];
    assert.ok(more > 1, `${more} units since the last step`);
    changed.forEach((units, c) => assert.ok(Math.abs(units - stays[c]) < 1e-9, `from ${first} to ${then}, column ${c}: ${units}, and ${stays[c]} without a change`));
  }
});

test('an unknown word for it counts as slowly', async () => {
  const after = choice => snowing(beginning(3), { piles: choice }, (page, now) => { page.play(20 * SECOND, 250); now(); return sum(page); });
  const slow = await after('slowly');
  for (const other of [undefined, null, 'at once', 7]) assert.equal(await after(other), slow, String(other));
});

test('a snowball fight and a snowman begin in a third of the time', async () => {
  for (const [choice, times] of [['slowly', 1], ['fast', 3]]) {
    const desk = await snowballDesk(['clawd', 'bit'], { windows: [[200, 1400, 520], [20, 180, 200, 400]], snow: false, start: 1e10 * times });
    try {
      await desk.until(() => ['clawd', 'bit'].every(id => desk.me(id).idle));
      desk.world.place('clawd', 'w0:top', 690); desk.world.place('bit', 'w0:top', 910);
      desk.snows({ piles: choice }); await desk.until(() => hooks.weather); await desk.play(50);
      const me = desk.me('clawd'), friend = desk.me('bit'), after = async ms => { desk.world.pass(ms); await desk.play(50); await desk.lie(); };
      // (What takes two of them, of what it could do there: a fight as long as no snowman is due.)
      const fights = () => hooks.weather.things(me).some(([, , , big]) => big === 2), builds = () => hooks.weather.builds(me, friend, 'any') !== null;
      await after(playing.first / times - 3 * SECOND); assert.deepEqual([fights(), builds()], [false, false], `${choice}: nothing yet`);
      await after(4 * SECOND); assert.deepEqual([fights(), builds()], [true, false], `${choice}: a fight`);
      await after((building.first - playing.first) / times - 4 * SECOND); assert.equal(builds(), false, `${choice}: no snowman yet`);
      await after(4 * SECOND); assert.equal(builds(), true, `${choice}: and a snowman`);
    } finally { await desk.close(); }
  }
});
