// The runtime gets the same yes or no on every path. Reach private entry
// points through the test loader so there is no testing API in the app.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

const questions = [], began = [], sounds = [], effects = [];
globalThis.committedEffect = (me, decision) => effects.push([me, decision.what.id]);
let denied;
globalThis.Audio = class {
  constructor(src) { this.src = src; }
  play() { sounds.push(this.src); return Promise.resolve(); }
  pause() { sounds.push(null); }
};
globalThis.mayStart = (me, what, others) => {
  const id = what.id ?? what;
  questions.push({ me, id, others });
  return !denied?.(id, me, others);
};
globalThis.opened = r => began.push(r.id);
const refuse = (name, when = () => true) => {
  questions.length = 0;
  denied = (id, me, others) => id === name && when(me, others);
};
const allow = () => { denied = null; questions.length = 0; };
const asked = id => questions.filter(q => q.id === id);
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (!url.startsWith(new URL('../', import.meta.url).href) || !url.endsWith('.js')) return result;
  let source = result.source.toString();
  if (url.endsWith('/engine/bystander.js')) source = source.replace('function bystander(me, what) {', "$& if (!globalThis.mayStart(me, what, [])) return false;");
  if (url.endsWith('/engine/records.js')) source = source
    .replace('function limits(me, what, others, outer) {', "$& if (!globalThis.mayStart(me, what, others)) return 'mode';")
    .replace('raise(decision.owner, decision.size);', '$& globalThis.committedEffect(me, decision);')
    .replace('active.set(g.me, r);', 'active.set(g.me, r); globalThis.opened(r);');
  if (url.endsWith('/runtime/index.js')) source = source.replace('inspect: { all, cast,', `
    inspect: { all, cast, run, runGroup, runDuel, join, director: direct, fightDirector, runs, inGroup,
      liveForTest(value) { alive = value; },`);
  if (url.endsWith('/engine/acts.js')) {
    source = source.replace('waited || weighted(things, t => t[1])', 'state.draw?.[0] ?? (waited || weighted(things, t => t[1]))')
      .replace('async function dwell(ms, g, state) {', 'async function dwell(ms, g, state) { if (state.draw) return 0;')
      .replace('pointerCalls(me)', '(state.pointer || pointerCalls(me))')
      .replace('noticed || playWithPointer', 'noticed || state.pointer || playWithPointer');
    source += '\nexport { somethingOfItsOwn, dwell };';
  }
  if (url.endsWith('/engine/weather/index.js')) {
    const own = source.replace('return { set, step, nobody,', `
    return { plays, wake, flake() { since = wall - notices.within; flakes.seen = 1; }, set, step, nobody,`);
    assert.notEqual(own, source, 'what the weather gives back begins otherwise now');
    source = own;
  }
  if (url.endsWith('/engine/weather/goingup.js')) source = source.replace('things, plays,', 'things, plays, meet,');
  if (url.endsWith('/engine/abilities/playerarmor.js')) source += '\nexport { duelling, lostBy, setOf };';
  if (url.endsWith('/engine/abilities/latereply.js')) source += '\nexport { answerLater };';
  return { ...result, source };
} });

const { live, WINDOW } = await import('./lib/live.mjs');
const { doing, during } = await import('../engine/records.js');
const { startRun, wait } = await import('../engine/core.js');
const { registerAbilities } = await import('../engine/abilities.js');
const { hooks, aliveLoop, somethingOfItsOwn, dwell } = await import('../engine/acts.js');
const { travelTo } = await import('../engine/travel.js');
const fx = await import('../engine/particles.js');

async function desk(t, ids = ['clawd', 'bit', 'chrome'], options = {}) {
  allow();
  const writes = [];
  const w = await live(ids, { options, surfaces: [{ ...WINDOW, ownerId: WINDOW.id }], storage: { get: () => null, set: (...args) => writes.push(args) } });
  t.after(async () => { allow(); await w.close(); assert.deepEqual(w.errors, []); });
  const rt = w.runtime.inspect, people = ids.map(w.me);
  await w.until(() => people.every(me => me.idle));
  people.forEach((me, i) => w.place(ids[i], 'floor', 400 + i * 120));
  function snapshot() {
    return {
      people: people.map(me => ({
        gen: me.gen, running: me.running, record: doing(me), over: doing(me)?.over,
        requested: rt.runs.get(me).requested, group: rt.inGroup(me), idle: me.idle, busy: me.atIt,
        sleeping: me.sleeping, wake: me.wakeRequest, alarm: me.alarmDue, next: me.nextRing,
        motion: [me.x, me.y, me.jump, me.rot, me.moving, me.anchor, me.dest], shape: { ...me.shape }, pose: { ...me.pose },
        times: [me.aromaAt, me.dreamsAt, me.pointerAgain, me.waryAt, me.roundsAt],
      })),
      props: [...rt.props], particles: fx.count(), storage: writes.length, sounds: sounds.length, records: began.length,
    };
  }
  return { w, rt, people, snapshot };
}

for (const id of ['party.host', 'party.join', 'basketball.throw', 'fight.duel', 'help', 'watch', 'fight.evil', 'hunt', 'flee']) {
  test(id + ' cannot cut even a busy run, then starts on the same people', async t => {
    const { w, rt, people: [a, b, c], snapshot } = await desk(t);
    let played = 0;
    const play = () => { played++; };
    rt.run(a, 'before', g => wait(1000, g));
    const begin = () => {
      if (id === 'fight.duel') return rt.runDuel(a, b, play);
      if (id === 'basketball.throw') return rt.runGroup([a, b], id, play);
      if (['watch', 'help'].includes(id)) return rt.join(a, id, [b, c], play);
      if (['party.join', 'flee'].includes(id)) return rt.join(a, id, [b], play);
      return rt.run(a, id, play);
    };
    refuse(id);
    const before = snapshot();
    assert.equal(begin(), false);
    assert.equal(a.gen, before.people[0].gen, 'refusal must precede the cut');
    assert.deepEqual(snapshot(), before);
    assert.equal(asked(id).length, 1);
    assert.equal(played, 0);
    assert.equal(doing(a).id, 'before');
    allow();
    assert.equal(begin(), true);
    assert.equal(doing(a).id, id);
    assert.equal(asked(id).length, 1);
    await w.until(() => played === 1, 2000);
  });
}

test('recruitment, a third friend, a shared bed and a summons ask before handing over', async t => {
  const { w, rt, people: [a, b, c], snapshot } = await desk(t, ['krampus', 'santa', 'bit']);
  const { free } = await import('../engine/abilities/company.js');
  const { asks } = await import('../engine/abilities/playerbedshare.js');
  const { onNaughty } = await import('../engine/abilities/nicelist.js');
  await import('../engine/abilities/rounds.js');
  let visits = 0;
  const visit = () => hooks.playWith(a, [b, c], () => visits++);
  rt.run(a, { id: 'visit', turn: true }, g => wait(10000, g));
  await w.until(() => rt.runs.get(a).acting?.n === a.gen);
  const parent = doing(a), before = snapshot();
  refuse('visit');
  assert.equal(free(a, b), false);
  assert.equal(visit(), false);
  refuse('visit', (me, others) => others.length > 1);
  assert.ok(free(a, b));
  assert.equal(visit(), false);
  assert.deepEqual(asked('visit').at(-1).others, [b, c]);
  refuse('shareBed');
  assert.equal(asks(a, { o: b }, () => false), false);
  assert.equal(asked('shareBed').length, 1);
  refuse('rounds');
  const call = () => { for (const tell of onNaughty) tell(b, c); };
  call();
  assert.equal(asked('rounds').length, 1);
  assert.deepEqual(snapshot(), before);
  assert.equal(parent.turn.owner, parent);
  allow();
  assert.equal(visit(), true);
  assert.equal(doing(c), parent);
  await w.until(() => visits === 1);
  await w.until(() => [a, b, c].every(me => me.idle));
  call();
  assert.equal(doing(a).id, 'rounds');
  assert.equal(doing(a).by, b);
});

test('automatic departure refuses before the request number changes', async t => {
  const { w, people: [a], snapshot } = await desk(t);
  const leave = () => w.runtime.commands.leave('clawd', 'bottom');
  refuse('leave');
  const before = snapshot();
  assert.equal(await leave(), null);
  assert.deepEqual(snapshot(), before);
  allow();
  leave();
  assert.equal(doing(a).id, 'leave');
  assert.equal(doing(a).asked, false);
  assert.equal(asked('leave').length, 1);
});

test('the travel question precedes even standing up', async t => {
  const { people: [a, b], snapshot } = await desk(t);
  const g = startRun(a), go = () => travelTo({ ...b.anchor }, g);
  refuse('travel');
  const before = snapshot();
  await go();
  assert.deepEqual(snapshot(), before);
  assert.equal(asked('travel').length, 1);
  allow();
  const task = go();
  assert.ok(a.moving);
  assert.equal(asked('travel').length, 1);
  startRun(a);
  await assert.rejects(task);
});

test('idle choices and armor removal cost nothing before the script begins', async t => {
  const { people: [a] } = await desk(t);
  for (const id of ['oneIdle', 'playerarmor']) {
    const me = { design: { ...a.design, moves: { idle: [id] } }, pose: {}, idle: true };
    const g = startRun(me);
    let played = 0;
    registerAbilities({ [id]: { room: () => true, due: () => id === 'playerarmor', idle() {
      played++; assert.equal(me.atIt, me.gen); assert.equal(doing(me).id, id);
    } } });
    refuse(id);
    await somethingOfItsOwn(g);
    assert.equal(asked(id).length, 1);
    assert.deepEqual([played, me.atIt, doing(me)], [0, undefined, null]);
    allow();
    await somethingOfItsOwn(g);
    assert.deepEqual([played, me.atIt, doing(me)], [1, 0, null]);
  }
});

test('a refused due action never gets a second draw', async t => {
  const { people: [a] } = await desk(t, ['bit'], { mode: 'relaxed' });
  registerAbilities({ dueNow: { room: () => true, due: () => true, idle() { assert.fail(); } } });
  const me = { design: { ...a.design, moves: { idle: ['dueNow'] } }, idle: true };
  refuse('dueNow');
  await somethingOfItsOwn(startRun(me));
  assert.equal(asked('dueNow').length, 1);
});

test('a refused draw leaves no busy frame or extra action, including snow variants', async t => {
  const { w, people: [a, b] } = await desk(t);
  const g = startRun(a);
  for (const id of ['shuffle', 'near', 'far', 'wander', 'chair', 'bug', 'glitch', 'babies', 'snowball', 'snowFight', 'snowman', 'up']) {
    const snow = ['snowball', 'snowFight', 'snowman', 'up'].includes(id);
    const group = snow ? 'weather' : ['bug', 'glitch'].includes(id) ? 'pests' : null;
    const others = ['snowFight', 'snowman'].includes(id) ? [b] : [];
    let played = 0;
    const draw = [[group, 1, () => { played++; assert.equal(doing(a).id, id); }, 2, id, others]];
    async function once() {
      let left = 1;
      const task = aliveLoop(g, { alive: () => left-- > 0, idleFor: () => 0, draw });
      await Promise.resolve();
      if (denied) { assert.ok(a.idle); assert.equal(doing(a), null); }
      await Promise.resolve();
      await w.frame();
      await task;
    }
    refuse(id);
    await once();
    assert.equal(played, 0, id);
    assert.deepEqual(asked(id).map(q => q.others), [others], id);
    allow();
    await once();
    assert.equal(played, 1, id);
  }
});

test('a solo snowman search waits after an accepted shuffle, never after a probe or refusal', async t => {
  const { w, people: [me] } = await desk(t, ['bit']);
  const { createGoingUp } = await import('../engine/weather/goingup.js');
  const { SNOW_WEATHER: kind } = await import('../engine/weather/snow.js');
  let searches = 0;
  const up = createGoingUp({ kind, lies: () => true, due: () => ({ man: true }), places() { searches++; return []; } });
  const weather = hooks.weather, g = startRun(me);
  hooks.weather = { falling: () => true, depthAt: () => 3, drawnAt: () => 3, things: (one, draw) => up.things(one, 1, {}, draw) };
  const probe = () => { searches = 0; hooks.weather.things(me); return searches > 0; };
  async function shuffle() {
    let turns = 1;
    const task = aliveLoop(g, { alive: () => turns-- > 0, idleFor: () => 0, draw: [[null, 1, () => {}, 1, 'shuffle']] });
    await Promise.resolve();
    await Promise.resolve();
    await w.frame();
    await task;
  }
  try {
    assert.ok(probe() && probe());
    refuse('shuffle');
    await shuffle();
    assert.ok(probe());
    allow();
    await shuffle();
    await w.frame(5400);
    assert.equal(probe(), false);
    await w.frame(kind.up.later - 5400);
    assert.ok(probe());
  } finally { hooks.weather = weather; }
});

test('after waiting for a snowman only the one still in snow tries a solo play', async t => {
  const { w, people: [a, b] } = await desk(t, ['clawd', 'bit']);
  const { createGoingUp } = await import('../engine/weather/goingup.js');
  const { SNOW_WEATHER: kind } = await import('../engine/weather/snow.js');
  let melted = false;
  const up = createGoingUp({ kind, due: () => ({ man: !melted }), builds() { melted = true; return false; } });
  const weather = hooks.weather;
  hooks.weather = { depthAt: (_, x) => melted && x === a.x ? 0 : 3 };
  try {
    refuse('snowball');
    const task = up.meet([startRun(a), startRun(b)], [a.anchor, b.anchor], true);
    await w.play(kind.up.looks + 4000);
    await task;
    assert.ok(melted);
    assert.deepEqual(asked('snowball').map(q => q.me.design.id), ['bit']);
  } finally { hooks.weather = weather; }
});

test('a refused pointer invitation waits for the next frame and stays idle', async t => {
  const { w, people: [a] } = await desk(t);
  const g = startRun(a), at = a.pointerAgain;
  let played = 0;
  const state = { pointer() { played++; assert.equal(doing(a).id, 'pointer'); }, idleFor: () => 0 };
  t.mock.method(Math, 'random', () => 0.99);
  refuse('pointer');
  const task = dwell(50, g, state);
  assert.deepEqual([played, a.idle, a.pointerAgain, doing(a)], [0, true, at, null]);
  assert.equal(asked('pointer').length, 1);
  allow();
  await w.frame(10000);
  await task;
  assert.equal(played, 0);
  const retry = dwell(50, g, state);
  assert.equal(played, 1);
  w.pass(10000);
  await retry;
});

test('sleeping alarm decides once, before asking to wake', async t => {
  const { people: [a], snapshot } = await desk(t, ['clock']);
  const { default: { sleep } } = await import('../engine/abilities/alarm.js');
  const now = new Date(2026, 1, 1, 12).getTime();
  t.mock.method(Date, 'now', () => now);
  a.lastTick = now / 1000;
  refuse('alarm');
  const g = startRun(a), before = snapshot();
  sleep.sleeping(a);
  assert.deepEqual(snapshot(), before);
  assert.equal(asked('alarm').length, 1);
  allow();
  sleep.sleeping(a);
  assert.ok(a.wakeRequest);
  const task = sleep.wakeUp(g);
  assert.equal(doing(a).id, 'alarm');
  assert.equal(asked('alarm').length, 1);
  startRun(a);
  await assert.rejects(task);
});

test('no scent or visit before the sleeper is admitted', async t => {
  const { people: [a, b], snapshot } = await desk(t, ['baku', 'bit']);
  b.sleeping = true;
  const g = startRun(a);
  for (const [file, id] of [['aroma', 'wake'], ['dreameat', 'dream']]) {
    const { default: move, wakes } = await import('../engine/abilities/' + file + '.js');
    refuse(id);
    const before = snapshot();
    if (wakes) await wakes(g, b); else await move.idle(g);
    assert.deepEqual(snapshot(), before);
    assert.equal(wakes ? asked(id)[0].me : asked(id)[0].others[0], b);
  }
  allow();
  const { default: baku } = await import('../engine/abilities/dreameat.js');
  const visit = baku.idle(g);
  assert.ok(a.moving);
  assert.equal(a.dreamsAt, undefined);
  startRun(a);
  await assert.rejects(visit);
});

test('a refused startle, delayed reply or armor cheer has no visible effect', async t => {
  const { w, people: [a, b], snapshot } = await desk(t, ['clawd', 'bit']);
  const { startle } = await import('../engine/abilities/warcry.js');
  const { answerLater } = await import('../engine/abilities/latereply.js');
  const { duelling, lostBy, setOf } = await import('../engine/abilities/playerarmor.js');
  const { LIVES } = await import('../engine/abilities/playerarmorlives.js');
  let cheers = 0;
  t.mock.method(LIVES.moonarmor, 'won', () => cheers++);
  refuse('flinch');
  const before = snapshot();
  startle(a);
  assert.equal(asked('flinch').length, 1, 'ask before startling the neighbor');
  assert.deepEqual(snapshot(), before);
  allow();
  effects.length = 0;
  startle(a);
  assert.equal(b.pose.eyes, 'wide');
  assert.equal(asked('flinch')[0].me, b);
  const set = setOf('moonarmor'), q = lostBy(a);
  const win = () => {
    Object.assign(q, { set, dressed: a.dressed, next: 0, won: true });
    duelling(a, set, w.now);
    assert.equal(q.won, undefined);
  };
  refuse('cheer');
  win();
  assert.equal(cheers, 0);
  assert.equal(asked('cheer').length, 1);
  allow();
  win();
  assert.equal(cheers, 1);
  const props = w.runtime.inspect.props;
  refuse('lateReply');
  answerLater(a);
  await w.frame(37000);
  assert.equal(asked('lateReply').length, 1);
  const n = props.size;
  allow();
  answerLater(a);
  await w.frame(37000);
  assert.ok(props.size > n);
});

test('a shower and a first-flake wake can be refused, retried and requested', async t => {
  const { w, people: [a, b], snapshot } = await desk(t);
  const { createWeather } = await import('../engine/weather/index.js');
  const { nextSnow } = await import('../engine/weather/showers.js');
  const now = Date.UTC(2026, 1, 1);
  const wall = nextSnow(now, now + 86400000 * 10, 'often', 0) + 1000;
  const host = { cast: () => [a, b], idle: () => 0, saving: () => false, wallNow: () => wall };
  const page = createWeather(host);
  try {
    page.set({ kind: 'snow', often: 'often', started: 0 });
    refuse('shower');
    const before = snapshot(), counts = page.counts();
    page.step(w.now);
    assert.equal(asked('shower').length, 1);
    assert.equal(hooks.weather.snows(), false);
    assert.deepEqual(page.counts(), counts);
    assert.deepEqual(snapshot(), before);
    allow();
    page.step(w.now + 1);
    assert.equal(hooks.weather.snows(), true);
    a.sleeping = a.napping = b.sleeping = b.napping = true;
    refuse('firstFlakes');
    assert.equal(page.wake(), false);
    assert.ok(!a.wakeRequest && !b.wakeRequest);
    refuse('firstFlakes', me => me === a);
    page.wake();
    assert.ok(!a.wakeRequest && b.wakeRequest);
    page.set({ kind: 'off', often: 'often', started: 0 });
    refuse('shower');
    page.set({ kind: 'snow', often: 'rarely', started: wall }, { settles: true });
    page.step(w.now + 2);
    assert.equal(hooks.weather.snows(), true);
  } finally { page.destroy(); }
});

test('a refused notice leaves the same offer available and the chosen script uses its decision', async t => {
  const { people: [a, b], snapshot } = await desk(t);
  const { createWeather } = await import('../engine/weather/index.js');
  const page = createWeather({ cast: () => [a, b], idle: () => 0, resting: () => 0, saving: () => false,
    wallNow: () => 10000, things: { add() {}, remove() {}, open: () => true } });
  try {
    page.set({ kind: 'snow', often: 'rarely', started: 10000 });
    page.step(0);
    const g = startRun(a);
    for (const id of ['offer', 'stack', 'company', 'tease', 'throw']) {
      let spent = 0, played = 0;
      for (const name in page.plays) page.plays[name] = { notice(me, began, playful, accept) {
        if (id !== name) return null;
        if (['offer', 'tease', 'throw'].includes(id)) {
          if (!accept(id === 'throw' ? b : null)) return null;
          spent++;
        }
        return () => { played++; assert.equal(doing(a).id, id); };
      } };
      refuse(id);
      const before = snapshot();
      assert.equal(hooks.weather.notice(a), false);
      assert.equal(asked(id).length, 1);
      assert.deepEqual(snapshot(), before);
      assert.deepEqual([spent, played], [0, 0]);
      allow();
      const play = hooks.weather.notice(a);
      assert.equal(play.id, id);
      during(g, play.decision, play);
      assert.equal(asked(id).length, 1);
      assert.equal(played, 1);
    }
    const checks = new Set();
    for (const name in page.plays) page.plays[name] = { notice(me, began, plays, accept) { checks.add(accept); return null; } };
    allow();
    for (let i = 0; i < 10; i++) assert.equal(hooks.weather.notice(a), null);
    assert.equal(checks.size, 1);
    assert.equal(questions.length, 0);
    page.flake();
    refuse('flake');
    assert.equal(hooks.weather.notice(a), false);
    allow();
    assert.equal(hooks.weather.notice(a).id, 'flake');
    assert.equal(hooks.weather.notice(a), null);
  } finally { page.destroy(); }
});

for (const [id, clock] of [['party.host', 'play'], ['basketball.throw', 'play'], ['fight.duel', 'fight'], ['fight.evil', 'evil']]) {
  test('the director only spends its clock on a start of ' + id, async t => {
    const { w, rt, people, snapshot } = await desk(t, ['clawd', id === 'basketball.throw' ? 'explorer' : 'bit']);
    const { clocks } = rt;
    for (const me of people) me.does = { ...me.does, 'fight.duel': true, 'fight.evil': true, 'party.host': true };
    const due = clock + 'Due';
    Object.assign(clocks, { last: w.now, [clock]: 10, [due]: 0, played: id === 'basketball.throw' ? 'party' : null });
    rt.liveForTest(true);
    refuse(id);
    const before = snapshot(), time = { ...clocks };
    rt.director(w.now);
    assert.ok(asked(id).length);
    assert.deepEqual(clocks, time);
    assert.deepEqual(snapshot(), before);
    allow();
    rt.director(w.now);
    assert.equal(clocks[clock], 0);
    assert.ok(clocks[due] > 0);
    assert.ok(people.some(me => doing(me)?.id === id));
    rt.liveForTest(false);
  });
}

test('the director waits to ask and skips a barred party for a Relaxed ball game', async t => {
  const { w, rt, people } = await desk(t, ['clawd', 'explorer'], { mode: 'relaxed' });
  const { clocks } = rt;
  rt.liveForTest(true);
  const [ball] = clocks;
  assert.deepEqual(clocks.map(t => t.kind), ['ball']);
  allow();
  rt.director(w.now);
  assert.equal(questions.length, 0);
  ball.elapsed = ball.interval;
  rt.director(w.now);
  assert.equal(asked('party.host').length, 0);
  assert.ok(asked('basketball.throw').length);
  assert.ok(people.every(me => doing(me)?.id === 'basketball.throw'));
  await w.until(() => ball.elapsed === 0, 1000);
  assert.ok(ball.interval >= 12 * 60000);
  rt.liveForTest(false);
});

test('a later guest cannot be woken, or a hunt aimed, before the other companion is included', async t => {
  const { w, rt, people: [a, b], snapshot } = await desk(t, ['clawd', 'bit']);
  b.sleeping = true;
  refuse('party.join');
  const before = snapshot();
  if (rt.join(b, 'party.join', [a])) b.wakeRequest = true;
  assert.deepEqual(snapshot(), before);
  allow();
  if (rt.join(b, 'party.join', [a])) b.wakeRequest = true;
  assert.ok(b.wakeRequest);
  b.sleeping = b.wakeRequest = false;
  a.evil = { until: w.now + 60000, chased: new Set() };
  rt.liveForTest(true);
  refuse('hunt', (me, others) => others.includes(b));
  rt.fightDirector(w.now, 0);
  await w.until(() => asked('hunt').some(q => q.others.includes(b)), 1000);
  assert.ok(!a.evil.target && !a.evil.chased.size);
  allow();
  rt.run(a, 'settle');
  await w.until(() => a.evil?.target === b, 3000);
  assert.ok(a.evil.chased.has(b));
  rt.liveForTest(false);
});

test('a refused nap leaves the flier alone, a refused descent still permits sleep', async t => {
  const { w, people: [a], snapshot } = await desk(t, ['spark']);
  const { airSpot } = await import('../engine/wander.js');
  const { arrive } = await import('../engine/travel.js');
  arrive(a, airSpot(a, 600, 110));
  const g = startRun(a), state = () => {
    let n = 1;
    return { alive: () => n-- > 0, idleFor: () => 600000, wakeUp: () => false, draw: [] };
  };
  refuse('nap');
  const before = snapshot(), nap = aliveLoop(g, state());
  await Promise.resolve();
  assert.equal(asked('nap').length, 1);
  assert.deepEqual(snapshot(), before);
  await w.frame();
  await nap;
  refuse('down');
  const retry = aliveLoop(g, state());
  await Promise.resolve();
  assert.equal(asked('down').length, 1);
  assert.equal(doing(a).id, 'nap');
  assert.equal(a.napping, true);
  startRun(a);
  await assert.rejects(retry);
});

test('no gift for a refused sleeper, and no bed setup on a refused bed', async t => {
  const { people: [a, b], snapshot } = await desk(t, ['clawd', 'chrome']);
  const { sleeperFor } = await import('../engine/abilities/playerbedgift.js');
  const { default: pocket } = await import('../engine/abilities/playerbed.js');
  b.sleeping = b.napping = true;
  refuse('giveBed');
  const before = snapshot();
  assert.equal(sleeperFor(a), null);
  assert.equal(asked('giveBed')[0].others[0], b);
  assert.deepEqual(snapshot(), before);
  allow();
  assert.equal(sleeperFor(a), b);
  refuse('bed');
  assert.equal(pocket.sleep.tonight(a, { bed: true }), false);
  assert.deepEqual(snapshot(), before);
  allow();
  assert.equal(pocket.sleep.tonight(a, { bed: true }), true);
});

test('a refused child on another token leaves both players in the game', async t => {
  const { w, rt, people: [a, b], snapshot } = await desk(t);
  let tokens;
  rt.runGroup([a, b], { id: 'outside', turn: true }, async gs => {
    tokens = gs;
    return wait(5000, gs[0]);
  });
  const parent = doing(a);
  const play = () => doing(b).id;
  await w.until(() => tokens, 2000);
  const before = snapshot();
  refuse('topple');
  assert.equal(during(tokens[1], 'topple', play), undefined);
  assert.deepEqual(snapshot(), before);
  assert.equal(doing(b), parent);
  allow();
  assert.equal(during(tokens[1], 'topple', play), 'topple');
  assert.equal(doing(b), parent);
});

test('only a valid startup screen mode enables individual overrides', async t => {
  const { modeOf } = await import('../engine/modes.js');
  const { w, people: [a, b] } = await desk(t, ['clawd', 'bit'], { mode: 'relaxed', looks: { bit: { mode: 'wild' } } });
  assert.deepEqual([modeOf(a), modeOf(b)], ['relaxed', 'wild']);
  w.runtime.setOptions({ mode: 'ambient' });
  assert.deepEqual([modeOf(a), modeOf(b)], ['relaxed', 'wild']);
  assert.ok(!('mode' in w.runtime.getOptions()));
});

const levels = ['ambient', 'relaxed', 'lively', 'wild'];
for (const screen of levels) for (const own of levels) if (own !== screen) {
  test('one ' + own + ' companion among three ' + screen + ' companions', async t => {
    const { modeOf } = await import('../engine/modes.js');
    const { w, rt, people: [a, b, c, d] } = await desk(t, ['clawd', 'bit', 'chrome', 'cat'], { mode: screen, looks: { cat: { mode: own } } });
    assert.deepEqual([a, b, c, d].map(modeOf), [screen, screen, screen, own]);
    const rank = mode => Math.min(2, levels.indexOf(mode));
    for (const [k, size] of ['small', 'medium', 'big'].entries()) {
      // Ask in both directions. Use fresh ids so an Ambient repeat cannot
      // explain the answer. A refusal must leave both runs intact.
      for (const [me, other] of [[a, d], [d, b]]) {
        const before = [me.gen, other.gen];
        const id = 'mixed' + size + me.design.id;
        const yes = rt.runGroup([me, other], { id, size, turn: true }, () => {});
        assert.equal(yes, k <= Math.min(rank(screen), rank(own)));
        if (!yes) assert.deepEqual([me.gen, other.gen], before);
        else {
          const record = doing(me);
          assert.equal(doing(other), record);
          assert.equal(record.size, size);
          await w.until(() => me.idle && other.idle);
          assert.ok(record.over);
        }
      }
    }
    const before = c.gen;
    assert.equal(rt.run(c, { id: 'plainBig', size: 'big', turn: true }, () => {}), rank(screen) === 2);
    assert.equal(c.gen === before, rank(screen) < 2);
  });
}

test('a later option cannot enable modes on an old screen', async t => {
  const { modeOf } = await import('../engine/modes.js');
  const { w, people: [a] } = await desk(t, ['bit'], { mode: 'invalid', looks: { bit: { mode: 'ambient' } } });
  w.runtime.setOptions({ mode: 'lively' });
  assert.equal(modeOf(a), null);
});

test('a medium draw rolls once, can fall back to a small script and never rolls on refusal', async t => {
  const { people: [a] } = await desk(t, ['bit'], { mode: 'relaxed' });
  const played = [], ids = ['mediumDraw', 'smallDraw'];
  for (const [i, id] of ids.entries()) registerAbilities({ [id]: {
    size: i ? 'small' : 'medium', room: () => true, idle: g => played.push(doing(g.me).id),
  } });
  const me = { design: { ...a.design, moves: { idle: ids } }, idle: true };
  const g = startRun(me), random = Math.random;
  const draw = async (...values) => {
    Math.random = () => { assert.ok(values.length, 'unexpected roll'); return values.shift(); };
    try { await somethingOfItsOwn(g); } finally { Math.random = random; }
    assert.equal(values.length, 0);
  };
  await draw(0, .24);
  await draw(0, .25, 0);
  refuse('mediumDraw');
  await draw(0);
  assert.deepEqual(played, ids);
  assert.equal(me.atIt, 0);
});

test('the idle interval for sitting does not give a standing companion another own draw', async t => {
  const { w, people: [a] } = await desk(t, ['bit'], { mode: 'lively' });
  const g = startRun(a), random = Math.random;
  let calls = 0;
  Math.random = () => { calls++; return .3; };
  let task;
  try { task = dwell(10, g, { idleFor: () => 0 }); } finally { Math.random = random; }
  assert.equal(calls, 2, 'one draw and its wait');
  await w.frame(3000);
  await task;
});

for (const [mode, roll, gate] of [['ambient', 0, false], ['relaxed', .25, false], ['relaxed', .24, true]])
test('the shrine shows its jewel in ' + mode + ' with roll ' + roll + (gate ? ' and a gate' : ' without a gate'), async t => {
  const { w, rt, people: [me] } = await desk(t, ['kitsune'], { mode });
  const { default: shrine } = await import('../engine/abilities/inarishrine.js');
  const random = t.mock.method(Math, 'random', () => roll);
  const task = during(startRun(me), { id: 'inarishrine', turn: true }, shrine.idle);
  random.mock.restore();
  const has = kind => [...rt.props].some(p => p.owner === me && p.kind === kind);
  assert.equal(has('torii'), gate);
  assert.equal(doing(me).size, gate ? 'medium' : 'small');
  await w.until(() => has('hoju'), 3000);
  await w.play(7000);
  await task;
  assert.ok(!has('hoju') && !has('torii'));
  assert.equal(doing(me), null);
});

test('a mixed visit asks for two, then for three, before handing over the original turn', async t => {
  const { w, rt, people: [a, b, c] } = await desk(t, ['clawd', 'bit', 'chrome'], { mode: 'relaxed', looks: { chrome: { mode: 'ambient' } } });
  const { free } = await import('../engine/abilities/company.js');
  registerAbilities({ greeting: { size: ['small', 'medium'], idle() {} } });
  rt.run(a, { id: 'greeting', turn: true }, g => wait(10000, g));
  await w.until(() => rt.runs.get(a).acting?.n === a.gen);
  const owner = doing(a), before = c.gen;
  assert.ok(free(a, b));
  assert.equal(free(a, c), false);
  assert.equal(hooks.playWith(a, [b, c], () => {}), false);
  assert.equal(c.gen, before);
  assert.equal(owner.size, 'small');
  assert.ok(hooks.playWith(a, [b], ([g]) => wait(300, g)));
  assert.equal(doing(b), owner);
  assert.equal(owner.size, 'medium');
  await w.until(() => owner.over);
  assert.equal(owner.turn.owner, null);
});
