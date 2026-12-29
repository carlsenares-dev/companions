// What companions do in the snow they stand in: a ball thrown up that comes down on their own head, and a snowball fight with a friend
// (engine/abilities/snowballfight.js, engine/weather/moves.js, engine/weather/fight.js: more about that in weather-fight.test.mjs). For every kind of body, only now and then, only where snow lies, and never
// with anything left of it, whatever ends it. How deep it lies is made up here, and how much of it is drawn (depthAt, drawnAt, take).   node --test tools/weather-games.test.mjs
import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { makeStage, crooked, props, hooks, loadAbilities, ability } from './lib/pretend-stage.mjs';   // (first: its canvas draws turned ones)
import { live, ids, designs } from './lib/live.mjs';
import { armsKind } from '../engine/arms.js';
import { holdIdle } from '../engine/companion.js';
import { pace } from '../engine/activity.js';
import { can } from '../engine/catalog.js';
import { arrive, baseOf } from '../engine/travel.js';
import { discoverWalls } from '../engine/world.js';
import { practise, snowballFight, fightDue, fight } from '../engine/abilities/snowballfight.js';
import { had, showsAt, thingsInSnow } from '../engine/weather/moves.js';
import { setMode } from '../engine/modes.js';
import { during } from '../engine/records.js';
import { snowFight } from '../engine/weather/fight.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { hours, crowd, broken } from './soak/snow.mjs';
import '../engine/weather/index.js';                         // (here already when somebody wants weather)

const SECOND = 1000, MINUTE = 60000, { playing } = SNOW_WEATHER;
await loadAbilities(designs);
const balls = me => [...props].filter(p => p.kind === 'snowball' && (!me || p.owner === me));
const handless = id => armsKind(designs[id].body) === 'none';
const deep = (more = {}) => { hooks.weather = { falling: () => true, notice: () => null, depthAt: () => 3, drawnAt: () => 3, take: () => 1, ...more }; return hooks.weather; };
afterEach(() => { delete hooks.weather; pace.gatherings = 'normal'; });

// ---------- a ball in the air ----------
const stageOf = (seed, more = {}) => makeStage({ seed, w: 260, windows: [{ id: 'win', x1: 20, x2: 240, rise: 40 }], ...more });
test('a refused snow slide or ladder leaves time for a ball and spends no clock without one', async () => {
  for (const id of ['tux', 'frog']) for (const mode of ['relaxed', 'lively']) for (const visible of [true, false]) {
    const stage = stageOf(id), me = stage.add(designs[id], 'win', 130);
    const way = ability(me.design.moves.weather[0]), snow = way.snow;
    let played = false, ball = false;
    try {
      setMode(mode, [me]);
      deep({ drawnAt: () => visible ? 3 : 0 });
      way.snow = async () => { played = true; }; // success with no return value
      Math.random = () => .1;                    // choose its own way
      const [[, , play]] = thingsInSnow(me, 1, false);
      stage.run(me, g => during(g, { id: 'snowball', turn: true }, play));
      await stage.play(6000, () => { ball ||= balls(me).length > 0; return !me.busy; });
      assert.deepEqual(stage.errors, []);
      assert.deepEqual([played, ball, had(me)], [mode === 'lively', mode === 'relaxed' && visible, mode === 'lively' || visible],
        id + ' ' + mode + ' visible=' + visible);
    } finally { way.snow = snow; setMode(null); stage.done(); }
  }
});
// How many of its pixels a point is above (or, less than 0, under) the top of what is drawn of it there; far off beside it.
function overTop(me, { x, y }) {
  const col = (x - Math.round(me.x)) / me.s, near = me.rig.px.filter(([c]) => Math.abs(c + 0.5 - col) <= 1).map(([, r]) => r);
  return near.length ? Math.min(...near) - (y - me.y) / me.s : -Infinity;
}
test('everybody throws one up, and it comes down on top of its own head: from the hands, or without any from the ground beside it', async () => {
  const off = [];
  for (const id of ids) {
    const stage = stageOf(`up:${id}`), me = stage.add(designs[id], 'win', 130), t0 = stage.now(), taken = [];
    deep({ take: (ledge, x, units) => { taken.push(ledge.id, units); return units; } });
    try {
      let first = null, last = null, top = Infinity, done = null;
      stage.run(me, async g => { await practise(g); done = stage.now() - t0; });
      await stage.play(8000, () => {
        const [ball] = balls(me);
        if (ball) {
          const at = ball.held ? ball.held() : ball;
          first ??= { held: !!ball.held, up: (me.y - at.y) / me.s };
          top = Math.min(top, at.y);
          last = { over: overTop(me, at), high: (me.y - me.bbox.t) / me.s, held: !!ball.held };
        }
        return done !== null;
      });
      assert.deepEqual([stage.errors, props.size, crooked(me)], [[], 0, []], id);
      assert.ok(done > 2000 && done < 4000, `${id} takes ${done} ms`);
      if (handless(id) ? first.held || first.up > 3 : !first.held) off.push(`${id} begins ${JSON.stringify(first)}`);
      if (handless(id)) assert.deepEqual(taken, ['win', 1], `${id} takes ${taken}`);
      if (last.held || Math.abs(last.over) > 2.5) off.push(`${id} lands ${last.over.toFixed(1)} over its head`);
      if ((me.y - top) / me.s < last.high + 10) off.push(`${id} throws only ${((me.y - top) / me.s).toFixed(1)} high`);
    } finally { stage.done(); }
  }
  assert.deepEqual(off, []);
});

test('without hands it kicks on the side with room for the ball', async () => {
  for (const [x, face, side] of [[130, 1, 1], [130, -1, -1], [232, 1, -1], [28, -1, 1]]) {
    const stage = stageOf(`side:${x}:${face}`), me = stage.add(designs.bit, 'win', x);
    try {
      let at = null;
      me.target.face = me.face = face;
      stage.run(me, practise);
      await stage.play(900, () => { const [ball] = balls(me); if (ball) at = Math.sign(ball.x - me.x); return at !== null; });
      assert.equal(at, side, `at ${x}, facing ${face}`);
    } finally { stage.done(); }
  }
});

// ---------- a fight ----------
const PAIRS = [['clawd', 'cat'], ['duck', 'tux'], ['docker', 'snail'], ['zeus', 'bat'], ['slonik', 'ghost'], ['capybara', 'chrome'], ['krampus', 'almost'], ['clippy', 'sloth'], ['snowman', 'bit']];
const GAME = { begins: 0, throws: ['hit', 'high', 'hit'].map((goes, n) => ({ by: n % 2, goes, cross: n === 0 })), loser: 1, lastWord: false };
test('two of any kind have a fight, sitting before it or not: they throw in turns, and both stand as before', async () => {
  for (const [one, other] of PAIRS) for (const rest of ['stand', 'sit']) {
    const stage = stageOf(`fight:${one}:${rest}`), G = stage.add(designs[one], 'win', 70, { rest }), F = stage.add(designs[other], 'win', 130, { rest });
    deep();
    try {
      let done = false;
      let most = 0;
      const thrown = [], seen = new Set();
      hooks.playWith(G, [F], async gs => { await snowFight(...gs, GAME); assert.deepEqual([G.anchor.rest, F.anchor.rest], ['stand', 'stand']); done = true; });
      await stage.play(20000, () => { most = Math.max(most, balls().length); for (const b of balls()) if (!seen.has(b)) { seen.add(b); thrown.push([b.owner.design.id, !!b.held]); } return done && !G.busy && !F.busy; });
      const by = id => [id, !handless(id)];
      assert.deepEqual([stage.errors, done, thrown, most], [[], true, [by(one), by(other), by(one)], 1], `${one} and ${other}`);   // (a ball is gone once it has hit)
      assert.deepEqual([props.size, crooked(G), crooked(F)], [0, [], []], `${one} and ${other}`);
    } finally { stage.done(); }
  }
});
test('in the Snowman\'s own game a friend without hands throws as ever', async () => {
  const stage = stageOf('own'), G = stage.add(designs.snowman, 'win', 70), F = stage.add(designs.bit, 'win', 130);
  try {
    let held = null;
    hooks.playWith(G, [F], gs => snowballFight(...gs));
    await stage.play(9000, () => { const [ball] = balls(F); if (ball) held ??= !!ball.held; return held !== null; });
    assert.equal(held, true);
  } finally { stage.done(); }
});

// ---------- one clock for all fights ----------
// The Snowman does his own thing at rest, as in his life (`asked`: for a Show me), and what came of it: a fight, or one up in the air.
async function hisOwn(stage, G, { asked = false } = {}) {
  let what = 'up';
  const { playWith } = hooks;
  hooks.playWith = (...of) => { const took = playWith(...of); if (took) what = 'fight'; return took; };
  stage.run(G, async g => { G.idle = !asked; await ability('snowballfight').idle(g); });
  await stage.play(20000, () => !G.busy);
  hooks.playWith = playWith;
  return what;
}
test('fights are at least three minutes apart on the whole page, whoever has them, and longer where getting together is rarer', async () => {
  const stage = stageOf('clock', { fps: 20 }), G = stage.add(designs.snowman, 'win', 70), F = stage.add(designs.clawd, 'win', 130);
  deep();
  const inSnow = () => thingsInSnow(F, 36, true).length;
  try {
    assert.deepEqual([fightDue(), inSnow()], [true, 2]);
    assert.equal(await hisOwn(stage, G), 'fight');
    assert.deepEqual([fightDue(), inSnow()], [false, 1], 'after the Snowman\'s own the snow offers none');
    assert.equal(await hisOwn(stage, G), 'up');
    await stage.play(2 * MINUTE);
    assert.equal(fightDue(), false);
    assert.equal(await hisOwn(stage, G, { asked: true }), 'fight', 'asked to, he always looks for somebody');
    await stage.play(2 * MINUTE);
    assert.equal(fightDue(), false, 'and that one counts, too');
    await stage.play(MINUTE);
    assert.deepEqual([fightDue(), inSnow()], [true, 2]);
    // One begun by the weather keeps him waiting.
    assert.equal(fight(F, G, { game: snowFight }), true);
    await stage.play(20000, () => !G.busy);
    assert.equal(await hisOwn(stage, G), 'up');
    pace.gatherings = 'sometimes';                           // three times as long
    await stage.play(4 * MINUTE);
    assert.equal(fightDue(), false);
    await stage.play(5 * MINUTE);
    assert.equal(fightDue(), true);
    pace.gatherings = 'never';
    await stage.play(30 * MINUTE);
    assert.deepEqual([fightDue(), inSnow(), await hisOwn(stage, G)], [false, 1, 'up']);
    assert.deepEqual(stage.errors, []);
  } finally { stage.done(); }
});
test('one that the host refuses doesn\'t count', () => {
  const stage = stageOf('refused'), G = stage.add(designs.tux, 'win', 70), F = stage.add(designs.clawd, 'win', 130);
  try {
    hooks.playWith = () => false;
    assert.deepEqual([fight(G, F), fightDue()], [false, true]);
  } finally { stage.done(); }
});

// ---------- what the weather offers ----------
// The real weather over real companions, that don't live by themselves. Its time of day is made up, and so is how deep it lies.
const NOON = Date.UTC(2026, 11, 22, 12), realNow = Date.now;
const TOP = { id: 'window', ownerId: 'one', kind: 'edge', x1: 100, x2: 1500, y: 500 }, BEHIND = { id: 'one', l: 100, r: 1500, t: 500, b: 600, z: 1 };
let start = 1e9;                                             // (each world's clock begins later than the last one's ended)
after(() => { Date.now = realNow; });
async function snowy(who, play, more = {}) {
  start += 1e8;
  const world = await live(who, { weather: () => import('../engine/weather/index.js'), start, surfaces: [TOP], occluders: [BEHIND], ...more }), from = world.now;
  Date.now = () => NOON + world.now - from;
  try {
    const snow = async () => { world.runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: Date.now(), bottom: true } }); await world.until(() => hooks.weather); await world.play(100); Object.assign(hooks.weather, { depthAt: () => 3, drawnAt: () => 3 }); };
    const things = id => hooks.weather.things(world.me(id)).filter(([, , act]) => !['goes', 'withFriend'].includes(act.name));      // (Going up into it is something else: weather-goingup.test.mjs.)
    await play({ world, snow, things, me: world.me });
    assert.deepEqual(world.errors, []);
  } finally { delete hooks.weather; Date.now = realNow; await world.close(); }
}
// So much later: nothing is drawn in between. (Nobody does anything by itself here.)
const lets = async (world, ms) => { world.pass(ms); await world.play(100); };
const sum = list => list.reduce((n, [, share]) => n + share, 0);
const ONE = 1, TWO = 2, THREE = 3;                           // entries: a ball up, or that and a fight, or these and a snowman

test('36 of it while it snows, 12 while it lies, none from ten minutes after the last flake: by the clock, whether flakes are drawn or not', async () => {
  for (const still of [false, true]) {
    holdIdle(still);                                         // (where everybody is held still there are no flakes)
    try {
      // (Not alone on the page: whoever is wants to build this snowfall's snowman more than anything else.)
      await snowy(['clawd', 'docker'], async ({ world, snow, things }) => {
        world.place('clawd', 'window', 800); world.place('docker', 'floor', 800);
        await snow();
        await world.play(20000);
        assert.equal(hooks.weather.falling(), !still);
        assert.deepEqual([things('clawd').length, sum(things('clawd')), things('clawd')[0][0]], [ONE, playing.falling, 'weather']);
        await world.play(SNOW_WEATHER.showers.asked - 21000);
        assert.equal(sum(things('clawd')), playing.falling);
        await world.play(2000);
        assert.equal(sum(things('clawd')), playing.lying);
        await world.play(playing.after - 5000);
        assert.equal(sum(things('clawd')), playing.lying);
        await world.play(5000);
        assert.deepEqual(things('clawd'), []);
      });
    } finally { holdIdle(false); }
  }
  assert.deepEqual([playing.falling, playing.lying, playing.after], [36, 12, 10 * MINUTE]);
});
test('switched off, it offers nothing at once, also while the snow still melts', () => snowy(['clawd'], async ({ world, snow, things }) => {
  world.place('clawd', 'window', 800);
  await snow();
  await world.play(30000);
  assert.equal(things('clawd').length, ONE);
  world.runtime.setOptions({ weather: { kind: 'off' } });
  await world.play(100);
  assert.deepEqual(hooks.weather?.things(world.me('clawd')) ?? [], []);
}));
test('only where it stands in snow, on its feet, sitting or lounging', () => snowy(['clawd'], async ({ world, snow, things, me }) => {
  world.place('clawd', 'window', 800);
  await snow();
  await world.play(30000);
  const asked = [];
  hooks.weather.depthAt = (ledge, x) => { asked.push([ledge.id, x]); return playing.deep - 0.1; };
  assert.deepEqual([things('clawd'), [...new Set(asked.map(String))]], [[], [`window,${me('clawd').x}`]]);
  hooks.weather.depthAt = () => playing.deep;
  for (const [rest, n] of [['stand', 1], ['sit', 1], ['lounge', 1], ['lean', 0], ['hang', 0], ['chair', 0], ['bed', 0], ['air', 0]]) {
    me('clawd').anchor.rest = rest;
    assert.equal(things('clawd').length, n, rest);
  }
  me('clawd').anchor.rest = 'stand';
}));
test('a fight only from its first minute on, with a friend that is free, stands in the snow on the same surface, and neither too near nor too far', () => snowy(['clawd', 'docker'], async ({ world, snow, things, me }) => {
  const { runtime } = world, second = { id: 'other', ownerId: 'two', kind: 'edge', x1: 100, x2: 1500, y: 700 };
  world.screen.surfaces.push(second);
  world.place('clawd', 'window', 600); world.place('docker', 'window', 760);
  await snow();
  await world.play(playing.first - 2000);
  assert.equal(things('clawd').length, ONE, 'it has only just begun');
  await world.play(2500);
  const both = things('clawd');
  assert.deepEqual([both.length, both[0][1], both[1][1], both.every(([id]) => id === 'weather')], [TWO, 18, 18, true]);
  const friend = me('docker'), not = async (why, change, back) => { await change(); await world.play(50); assert.equal(things('clawd').length, ONE, why); await back(); await world.play(50); assert.equal(things('clawd').length, TWO, `${why}, and back`); };
  // (Five of their squares are left between their two bodies.)
  const beside = 600 + ((me('clawd').shape.bw + friend.shape.bw) / 2 + 5) * friend.s;
  await not('too near', () => world.place('docker', 'window', beside), () => world.place('docker', 'window', 760));
  await not('too far', () => world.place('docker', 'window', 1100), () => world.place('docker', 'window', 760));
  await not('on another window', () => world.place('docker', 'other', 760), () => world.place('docker', 'window', 760));
  await not('no snow where the friend is', () => { hooks.weather.depthAt = (l, x) => (x > 700 ? 0 : 3); }, () => { hooks.weather.depthAt = () => 3; });
  await not('the friend\'s switch', () => runtime.setCompanion('docker', { does: { weather: false } }), () => runtime.setCompanion('docker', { does: {} }));
  await not('at Still', () => runtime.setCompanion('docker', { activity: 'still' }), () => { runtime.setCompanion('docker', { activity: null }); world.place('docker', 'window', 760); });
  await not('in the middle of something', () => { friend.idle = false; }, () => { friend.idle = true; });
  await not('asleep', () => { friend.sleeping = true; }, () => { friend.sleeping = false; });
  await not('where nobody gets together', () => runtime.setOptions({ gatherings: 'never' }), () => runtime.setOptions({ gatherings: 'normal' }));
}));
test('one that only visits for a Show me is no friend for a fight', () => snowy(['clawd', 'tux'], async ({ world, snow, things, me }) => {
  world.runtime.setOnScreen('tux', false);
  await world.until(() => !world.runtime.inspect.cast.includes(me('tux')));
  world.place('clawd', 'window', 600);
  await snow();
  await world.play(playing.first + 1000);
  world.runtime.showMe.run('tux', 'think');
  await world.until(() => world.runtime.inspect.cast.includes(me('tux')) && !me('tux').moving);
  world.place('tux', 'window', 760);
  me('tux').idle = true;
  assert.equal(things('clawd').length, ONE);
}));

test('two that had a fight may have the next one 80 to 160 seconds later, each time after another while', () => snowy(['clawd', 'docker'], async ({ world, snow, things, me }) => {
  world.place('clawd', 'window', 600); world.place('docker', 'window', 760);
  await snow();
  await lets(world, 4.2 * MINUTE);
  const waits = [], offers = () => things('clawd').find(([, , act]) => act.name === 'hasFight')?.[2];
  for (let k = 0; k < 3; k++) {
    const fights = offers();
    assert.ok(fights, `for the ${k + 1}th time`);
    world.runtime.commands.run(me('clawd'), fights);
    const from = world.now;
    await world.play(100);
    assert.equal(me('docker').idle, false);
    await world.until(() => me('clawd').idle && me('docker').idle);
    while (!offers() && world.now - from < 5 * MINUTE) { await world.play(1000); if ((world.now - from) % 30000 < 1000) await snow(); }
    waits.push(world.now - from);
  }
  assert.deepEqual(playing.rematch, [80000, 160000]);
  assert.ok(waits.every(ms => ms >= 80000 && ms <= 162000) && Math.max(...waits) - Math.min(...waits) > 2000, `after ${waits} ms`);
}));

test('at most four fights in a snowfall, and as many in the next one', () => snowy(['clawd', 'docker'], async ({ world, snow, things, me }) => {
  world.place('clawd', 'window', 600); world.place('docker', 'window', 760);
  let fights = 0;
  const tries = async times => {
    for (let k = 0; k < times; k++) {
      await snow();                                          // (ever new showers without a dry moment are one snowfall)
      await lets(world, 4.2 * MINUTE);                       // (by then each may again, and so may a fight)
      const list = things('clawd');
      if (list.length < TWO) continue;
      world.runtime.commands.run(me('clawd'), list[1][2]);
      await world.play(100);
      await world.until(() => balls().length || me('clawd').idle);
      if (balls().length && !me('docker').idle) fights++;
      await world.until(() => me('clawd').idle && me('docker').idle);
    }
  };
  assert.equal(playing.fights, 4);
  await tries(4);
  assert.equal(fights, 4);
  await tries(1);
  assert.equal(fights, 4, 'a fifth one in the same snowfall');
  await lets(world, 30 * MINUTE);
  await tries(2);
  assert.equal(fights, 6, 'the next snowfall');
}));
test('where it snows always there are four an hour: a fifth one waits for the next hour, and then there are four again', () => snowy(['clawd', 'docker'], async ({ world, snow, things, me }) => {
  world.place('clawd', 'window', 600); world.place('docker', 'window', 760);
  let fights = 0;
  await snow();
  world.runtime.setOptions({ weather: { often: 'always' } });
  const started = Date.now();
  const tries = async times => {
    for (let k = 0; k < times; k++) {
      await lets(world, 4.2 * MINUTE);
      const list = things('clawd');
      if (list.length < TWO) continue;
      world.runtime.commands.run(me('clawd'), list[1][2]);
      await world.play(100);
      await world.until(() => balls().length || me('clawd').idle);
      if (balls().length && !me('docker').idle) fights++;
      await world.until(() => me('clawd').idle && me('docker').idle);
    }
  };
  await tries(8);
  assert.deepEqual([fights, Date.now() - started < 50 * MINUTE], [4, true]);
  await lets(world, 60 * MINUTE - (Date.now() - started));
  await tries(6);
  assert.equal(fights, 8, 'the next hour of the same snowfall');
}));
test('the Snowman\'s own fights are among those, and he has no more of them either while there is snow', () => snowy(['snowman', 'clawd', 'docker'], async ({ world, snow, things, me }) => {
  world.place('snowman', 'window', 400); world.place('clawd', 'window', 600); world.place('docker', 'window', 760);
  await snow();
  await world.until(() => ['snowman', 'clawd', 'docker'].every(id => me(id).idle));
  let fights = 0;
  const { playWith } = hooks;
  hooks.playWith = (...of) => { const took = playWith(...of); if (took) fights++; return took; };
  const his = async () => {
    let over = false;
    world.runtime.commands.run(me('snowman'), async g => { me('snowman').idle = true; try { await ability('snowballfight').idle(g); } finally { over = true; } });
    await world.until(() => over);
    await world.play(100);                                   // (a fight has begun by now)
    await world.until(() => ['snowman', 'clawd', 'docker'].every(id => me(id).idle));
  };
  for (let k = 0; k < playing.fights; k++) { await snow(); await his(); assert.equal(fights, k + 1); await lets(world, 4.2 * MINUTE); }
  await snow();
  assert.equal(fightDue(), true);
  assert.equal(things('docker').some(([, , act]) => act.name === 'hasFight'), false, 'nobody else has a fifth one');
  await his();
  assert.equal(fights, playing.fights, 'nor has he');
  world.runtime.setOptions({ weather: { kind: 'off' } });
  await world.play(100);
  await his();
  assert.equal(fights, playing.fights + 1, 'but again where there is no snow');
  hooks.playWith = playWith;
}));
test('after a ball or a fight each lets the snow be for two to four minutes', () => snowy(['clawd', 'docker'], async ({ world, snow, things, me }) => {
  world.place('clawd', 'window', 600); world.place('docker', 'window', 760);
  await snow();
  await world.play(playing.first + 1000);
  world.runtime.commands.run(me('clawd'), things('clawd')[0][2]);
  await world.play(4000);
  assert.deepEqual([things('clawd').length, things('docker').length], [0, TWO]);
  await world.play(1.9 * MINUTE);
  assert.equal(things('clawd').length, 0);
  await world.play(2.1 * MINUTE);
  assert.equal(things('clawd').length, THREE);
  world.runtime.commands.run(me('clawd'), things('clawd')[1][2]);
  await world.play(19000);
  assert.deepEqual([things('clawd').length, things('docker').length], [0, 0], 'both had their fight');
}));

// ---------- the switches ----------
test('with the switch off: no flake, no ball, no fight; with it on: some of it', async () => {
  for (const on of [true, false]) {
    const seen = { snowball: 0, flake: 0 };
    await snowy(['clawd', 'tux', 'bit'], async ({ world, snow, me }) => {
      for (const id of ['clawd', 'tux', 'bit']) if (!on) world.runtime.setCompanion(id, { does: { weather: false } });
      assert.equal(can(me('tux'), 'weather'), on);
      await snow();
      for (let k = 0; k < 4 * 60; k++) { if (k % 10 === 0) world.touch(); await world.play(1000); for (const p of props) if (p.kind in seen) seen[p.kind]++; }
    }, { alive: true });
    assert.deepEqual([seen.snowball > 0, seen.flake > 0], [on, on], JSON.stringify(seen));
  }
});
test('at Still it plays with nothing', () => snowy(['clawd', 'tux'], async ({ world, snow }) => {
  for (const id of ['clawd', 'tux']) world.runtime.setCompanion(id, { activity: 'still' });
  await snow();
  let seen = 0;
  for (let k = 0; k < 4 * 60; k++) { if (k % 10 === 0) world.touch(); await world.play(1000); seen += props.size; }
  assert.equal(seen, 0);
}, { alive: true }));

// Everything about them in every frame, for so long.
async function trace(options, dry = false, ms = 4 * MINUTE) {
  const rows = [], who = ['snowman', 'clawd', 'bit'];
  start += 1e8;
  const world = await live(who, { alive: true, seed: 'dry', start: 5e5, surfaces: [TOP], occluders: [BEHIND], ...options }), from = world.now;
  Date.now = () => NOON + world.now - from;
  try {
    if (dry) world.runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: 1, bottom: true } });
    for (const end = world.now + ms; world.now < end;) {
      await world.play(16);
      rows.push(who.map(id => { const me = world.me(id), p = me.pose; return [me.x, me.y, me.jump, me.rot, p.eyes, p.armL, p.armR, p.legs, me.anchor?.rest, me.idle].join(); }).join(' ') + ' ' + props.size);
    }
    assert.equal(!!hooks.weather, dry, 'only then there is weather');
  } finally { delete hooks.weather; Date.now = realNow; await world.close(); }
  return rows;
}
test('weather that is off, or on but dry, changes nothing about what they do', async () => {
  const weather = () => import('../engine/weather/index.js'), none = await trace({}), off = await trace({ weather });
  const dry = await trace({ weather }, true);
  assert.equal(off.findIndex((row, i) => row !== none[i]), -1);
  assert.equal(dry.findIndex((row, i) => row !== none[i]), -1);
});

// ---------- cut short ----------
const CUTS = {
  'picked up': async ({ world, me }) => { const drop = world.pickUp(me.design.id); await world.play(200); assert.equal(me.held, true); drop(); },
  'window gone': async ({ world }) => { world.screen.surfaces = world.screen.surfaces.filter(s => s.id !== 'window'); },
  'sent off': async ({ world, me }) => { world.runtime.setOnScreen(me.design.id, false); await world.until(() => !world.runtime.inspect.cast.includes(me)); world.runtime.setOnScreen(me.design.id, true); },
  'a duel': async ({ world, me }) => { world.runtime.commands.startDuel(me, world.me('duck')); await world.play(1500); world.runtime.commands.run(me, async () => {}); },
  'a party': async ({ world, me }) => { world.runtime.commands.startParty(me); await world.play(1500); world.runtime.commands.run(me, async () => {}); },
};
// Whatever is going on for `who` is cut at `at`, and two seconds later everybody stands (or lies on the floor, fallen) with nothing left.
async function cut(what, who, begin, at) {
  start += 1e8;
  const world = await live([...new Set([...who, 'duck'])], { start });
  deep();
  try {
    world.place(who[0], 'window', 600);
    if (who[1]) world.place(who[1], 'window', 760);
    world.place('duck', 'window', 1300);
    await world.until(() => world.runtime.inspect.cast.every(me => me.idle));
    begin(world);
    await world.play(at);
    if (world.me(who[0]).idle) return false;                 // (over before it was cut)
    await CUTS[what]({ world, me: world.me(who.at(at / 100 % 2 ? -1 : 0)) });
    await world.until(() => who.every(id => world.me(id).idle && !world.me(id).moving), 20000);
    await world.play(100);
    for (const id of who) assert.deepEqual([crooked(world.me(id)), world.me(id).alpha, world.me(id).pose.grip ?? null, balls().length], [[], 1, null, 0], `${id}, ${what} after ${at} ms`);
    assert.deepEqual(world.errors, [], `${what} after ${at} ms`);
    return true;
  } finally { delete hooks.weather; await world.close(); }
}
for (const what of Object.keys(CUTS)) {
  test(`cut short at any moment, ${what}: nobody is left tilted, up in the air or with a ball`, async () => {
    let cuts = 0;
    for (const id of ['tux', 'bit', 'docker']) for (let at = 100; at < 3000; at += 300) cuts += await cut(what, [id], world => world.runtime.commands.run(world.me(id), practise), at);
    for (const [one, other] of [['cat', 'zeus'], ['clawd', 'snail']]) for (let at = 200; at < 9000; at += 700) {
      cuts += await cut(what, [one, other], world => assert.equal(fight(world.me(one), world.me(other), { game: snowFight }), true), at);
    }
    assert.ok(cuts > 45, `only ${cuts} cuts`);
  });
}

// ---------- hosting ----------
test('one that throws a party is busy with it from its first moment to its last, however it ends', async () => {
  start += 1e8;
  const world = await live(['tux', 'clawd'], { start });
  try {
    const tux = world.me('tux'), seen = [];
    world.place('tux', 'window', 700); world.place('clawd', 'window', 1000);
    assert.ok(!tux.hosting);
    world.runtime.commands.startParty(tux);
    await world.play(50);
    assert.ok(tux.hosting, 'before anything of it is there');
    assert.equal([...props].length, 0);
    await world.until(() => world.me('clawd').dancing);
    assert.deepEqual([!!tux.hosting, !!world.me('clawd').hosting], [true, false]);
    await world.until(() => { seen.push(!!tux.hosting === !tux.idle); return tux.idle; });
    assert.deepEqual([!!tux.hosting, seen.slice(0, -1).every(Boolean)], [false, true]);
    // Cut short, before the music and during it.
    for (const at of [40, 1500, 12000]) {
      world.runtime.commands.startParty(tux);
      await world.play(at);
      assert.ok(tux.hosting);
      const drop = world.pickUp('tux');
      await world.play(100);
      assert.ok(!tux.hosting, `picked up after ${at} ms`);
      drop();
      await world.until(() => tux.idle && world.me('clawd').idle);
    }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
// ---------- Show me ----------
const asked = async (world, id, key = 'weather') => { let got = null; world.runtime.showMe.play(id, key).then(r => { got = r; }); await world.until(() => got); return got; };
test('Show me: only where the host has weather; it snows for it with weather off, until it is over, and then all of it goes', async () => {
  start += 1e8;
  const bare = await live(['tux'], { start });
  try {
    assert.ok(!bare.runtime.showMe.list('tux').some(k => k.key === 'weather'));
    assert.deepEqual(await asked(bare, 'tux'), { played: false, reason: 'unknown' });
  } finally { await bare.close(); }
  let loads = 0;
  start += 1e8;
  const surfaces = [{ id: 'window', ownerId: 'w', kind: 'edge', x1: 200, x2: 1400, y: 500 }], occluders = [{ id: 'w', l: 200, r: 1400, t: 500, b: 800, z: 1 }];
  const world = await live(['clawd', 'bit'], { start, surfaces, occluders, weather: () => { loads++; return import('../engine/weather/index.js'); } }), { now: wallNow } = Date;
  Date.now = () => world.now;                              // (the weather goes by the wall clock)
  try {
    assert.ok(world.runtime.showMe.list('clawd').some(k => k.key === 'weather' && k.action === 'weather'));
    let seen = 0;
    for (const id of ['clawd', 'bit', 'clawd']) {        // (two with nothing of their own to do in the snow)
      world.place(id, 'window', 700);
      const me = world.me(id), from = world.now, deep = () => hooks.weather?.depthAt(me.anchor.ledge, me.x) ?? 0;
      let flakes = false, most = 0, begins = null;
      const got = asked(world, id), watch = world.until(() => { flakes ||= !!hooks.weather?.falling(); most = Math.max(most, deep()); return balls(me).length; }).then(() => { seen++; begins = [world.now - from, most]; });
      assert.deepEqual([await got, await watch], [{ played: true, reason: null }, undefined]);
      // It stands in the snow before it takes some, and nobody has to wait long for that.
      assert.ok(flakes && begins[0] < 13 * SECOND && begins[1] >= playing.deep, `${id}: ${begins}`);
      assert.equal(world.runtime.getOptions().weather.kind, 'off');
      await world.play(100);
      assert.equal(hooks.weather.on(), false);
      if (seen !== 2) { await world.play(14 * SECOND); assert.equal(hooks.weather, undefined, 'all of it has gone'); }      // (the last one is asked while it still goes)
    }
    assert.deepEqual([seen, loads > 0], [3, true]);
    assert.deepEqual(world.errors, []);
  } finally { Date.now = wallNow; await world.close(); }
});
// Plays it: whether it snowed meanwhile, and how deep it lay where it was before it took some for a ball.
const deepAt = me => (me.anchor && hooks.weather?.depthAt(baseOf(me.anchor), me.x)) || 0;
async function showsIn(world, me) {
  let fell = false, lay = 0, took = false, over = null;
  world.runtime.showMe.play(me.design.id, 'weather').then(({ played }) => { over = played; });
  await world.until(() => { fell ||= !!hooks.weather?.snows(); took ||= balls(me).length > 0; if (!took) lay = Math.max(lay, deepAt(me)); return over !== null; });
  assert.ok(over);
  return { fell, lay };
}
test('Show me with weather on: on a window that came after the snow it snows for that one, where some lies it does not', () => snowy(['clawd'], async ({ world, me }) => {
  world.runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: Date.now(), bottom: true } });      // (as deep as it really lies)
  await world.play(6 * 60000);
  assert.equal(hooks.weather.snows(), false, 'that one is over');
  const opens = (id, y, z) => {                             // (new lists, as a host has them when something changed)
    world.screen.surfaces = [...world.screen.surfaces, { id, ownerId: id, kind: 'edge', x1: 100, x2: 1500, y }];
    world.screen.occluders = [...world.screen.occluders, { id, l: 100, r: 1500, t: y, b: y + 60, z }];
  };
  for (const [surface, snows] of [['window', false], ['new', true]]) {
    if (snows) { opens(surface, 400, 2); await world.play(100); }
    world.place('clawd', surface, 800);
    assert.equal(deepAt(me('clawd')) >= playing.deep, !snows, surface);
    const { fell, lay } = await showsIn(world, me('clawd'));
    assert.deepEqual([fell, lay >= playing.deep], [snows, true], `${surface}: ${lay}`);
    await world.play(100);
    assert.equal(hooks.weather.snows(), false, surface);
  }
}));
// (In the second before, when it looked: what lies there settles on.)
test('Show me: one alone waits until there is snow to be seen, and makes its ball of that; without hands on the side that has some', async () => {
  const unseen = { clawd: 0, snail: 0, duck: 0 };
  for (const id of Object.keys(unseen)) for (let k = 0; k < 8; k++) await snowy([id], async ({ world, me }) => {
    const it = me(id);
    world.place(id, 'window', 260 + 130 * k);
    const got = asked(world, id), seen = [], ball = () => [...props].find(p => p.kind === 'snowball' && p.owner === it);
    await world.until(() => {
      if (ball()) return true;
      const ledge = it.anchor && baseOf(it.anchor), beside = (it.shape.bw / 2 + 1) * it.s;
      if (ledge) seen.push([world.now, [-beside, 0, beside].filter(off => showsAt(ledge, it.x + off))]);
      return false;
    });
    const { x } = ball().held?.() ?? ball(), from = id === 'clawd' ? 0 : x - it.x;
    if (!seen.some(([at, offs]) => world.now - at < SECOND && offs.some(off => Math.sign(off) === Math.sign(from)))) unseen[id]++;
    assert.deepEqual(await got, { played: true, reason: null });
  }, { seed: `alone ${k}` });
  assert.equal(unseen.clawd, 0);
  assert.ok(unseen.snail <= 1 && unseen.duck <= 1, JSON.stringify(unseen));
});
test('Show me: one that leans gets up first, and waits until it stands in snow like the others', () => snowy(['clawd'], async ({ world, me }) => {
  const wall = discoverWalls().find(({ id }) => id === 'floor:edgeL'), it = me('clawd');
  arrive(it, { ledge: wall, base: wall.base, rest: 'lean', wallSide: wall.wallSide });
  await world.play(100);
  assert.equal(it.anchor.rest, 'lean');
  const { fell, lay } = await showsIn(world, it);
  assert.deepEqual([fell, lay >= playing.deep], [true, true], `${lay}`);
}));
test('Show me: the switch off or at Still, it plays all the same; with snow and a friend it is a fight', () => snowy(['clawd', 'docker'], async ({ world, snow, me }) => {
  world.runtime.setCompanion('clawd', { does: { weather: false }, activity: 'still' });
  world.place('clawd', 'window', 600); world.place('docker', 'window', 760);
  await snow();
  await world.until(() => me('clawd').idle && me('docker').idle);
  let both = false;
  const got = asked(world, 'clawd');
  await world.until(() => { both ||= balls(me('docker')).length > 0; return me('clawd').idle && both; });
  assert.deepEqual([await got, both], [{ played: true, reason: null }, true]);
}));
test('Show me: code that can\'t be had is a failure, and it is asked for again', async () => {
  start += 1e8;
  let there = false;
  const world = await live(['tux'], { start, weather: async () => { if (!there) throw new Error('offline'); return import('../engine/weather/index.js'); } });
  try {
    assert.deepEqual(await asked(world, 'tux'), { played: false, reason: 'failed' });
    assert.equal(world.errors.splice(0).length, 1);
    there = true;
    assert.deepEqual(await asked(world, 'tux'), { played: true, reason: null });
  } finally { await world.close(); }
});

// ---------- now and then ----------
// (Two whole hours, and with twenty: node tools/soak/snow.mjs 20)
test('counted on several pages one after the other, a fight on one of them keeps nobody from one on the next: its clock begins long after the last one\'s end', async () => {
  const all = [];
  for (const more of [{}, { start: start += 1e8 }, {}]) all.push((await hours(['bit'], { minutes: 0.2, ...more })).clock);
  assert.ok(all.every(([from, to], i) => to > from && (!i || from - all[i - 1][1] > 10 * MINUTE)), JSON.stringify(all));
});

test('twenty minutes with one and with three, a shower among them: something happens, never more than it may, and nothing is left', async () => {
  for (const count of [1, 3]) {
    const got = await hours(crowd(count), { minutes: 21, start: start += 1e8 });
    assert.deepEqual(broken(got), []);
    assert.ok(got.throws.length >= count && got.flakes.length >= count - 1, `${got.throws.length} thrown, ${got.flakes.length} caught`);
    assert.ok(got.time < 0.1 * got.all, `${(100 * got.time / got.all).toFixed(1)} % of their time`);      // (mostly 2 to 4, and up to 7 where a snowman and two fights come together)
  }
});
