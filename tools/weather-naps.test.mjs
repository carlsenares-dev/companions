// What the snow changes for the companions (engine/acts.js, engine/weather/moves.js): how long they wait before they nap
// while flakes fall, the mark by which the weather knows whom it may wake, and the flake each of them catches. The weather
// itself is made up here: hooks.weather with what the companions ask of it, falling() and notice(me).
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { makeStage, crooked, props, hooks, loadAbilities, Cancelled } from './lib/pretend-stage.mjs';   // (first: its canvas draws turned ones)
import { live, ids, designs } from './lib/live.mjs';
import { aliveLoop, SLEEP_AFTER, SLEEP_AFTER_IN_SNOW } from '../engine/acts.js';
import { ownIdle } from '../engine/catalog.js';
import { setShape } from '../engine/companion.js';
import { catchFlake } from '../engine/weather/moves.js';

const weather = ({ falls = true, script = null } = {}) => { hooks.weather = { falls, asked: 0, falling() { return this.falls; }, notice(me) { this.asked++; return script?.(me) ?? null; } }; return hooks.weather; };
after(() => { delete hooks.weather; });

// ---------- naps ----------
// One companion with nothing to do but rest and nap, and nobody at the computer for `idle` ms (it goes on from there).
const ONLY_NAPS = Object.fromEntries(['think', 'sunglasses', 'chair', 'pests', 'babies', 'wander', 'lounge', 'bed', ...ownIdle(designs.clawd)].map(id => [id, false]));
async function alone(idle, play, { activity } = {}) {
  const world = await live(['clawd']);
  try {
    const me = world.me('clawd'), from = world.now - idle, naps = [];
    world.runtime.setCompanion('clawd', { does: ONLY_NAPS, ...(activity && { activity }) });
    world.place('clawd', 'window', 800);
    const state = { alive: () => true, chatOpen: () => false, idleFor: () => world.now - from, wakeUp: () => { const wakes = !!me.wakeRequest; me.wakeRequest = false; return wakes; } };
    world.runtime.commands.run(me, g => aliveLoop(g, state));
    // When it first naps, as time since somebody was there.
    const napAt = async most => { await world.until(() => me.napping || world.now - from > most, 600000); return me.napping ? world.now - from : null; };
    await play({ world, me, state, naps, napAt });
    assert.deepEqual(world.errors, []);
  } finally { delete hooks.weather; await world.close(); }
}
// (It looks whether it is time after each little thing it does, so a nap can come a few seconds late, never early.)
const about = (at, due, what) => assert.ok(at >= due && at < due + 20000, `${what}: it napped after ${at} ms, due after ${due}`);

test('without weather it naps after 45 seconds, as ever', () => alone(30000, async ({ napAt }) => {
  assert.equal(SLEEP_AFTER, 45000);
  about(await napAt(120000), 45000, 'no weather');
}));
test('the snow only lies: it naps after 45 seconds', () => alone(30000, async ({ napAt }) => {
  weather({ falls: false });
  about(await napAt(120000), 45000, 'lying');
}));
test('while flakes fall it stays up for five minutes, then it naps', () => alone(30000, async ({ napAt }) => {
  weather();
  assert.equal(SLEEP_AFTER_IN_SNOW, 300000);
  about(await napAt(400000), 300000, 'falling');
}));
test('up in the falling snow it rests as ever between two things', () => alone(60000, async ({ world, state }) => {
  weather();
  let rounds = 0;
  state.alive = () => { rounds++; return true; };
  await world.play(3500);
  assert.ok(rounds <= 1, `it took up ${rounds} new things in 3.5 seconds`);
}));
test('the flakes stop: from then on 45 seconds count again', () => alone(90000, async ({ world, napAt }) => {
  const snow = weather();
  await world.play(30000);
  snow.falls = false;
  about(await napAt(300000), 120000, 'stopped');
}));
test('who sleeps when the flakes begin to fall sleeps on', () => alone(50000, async ({ world, me }) => {
  await world.until(() => me.sleeping);
  weather();
  await world.play(60000);
  assert.equal(me.sleeping, true);
}));

// ---------- who may be woken ----------
test('a nap has its mark from beginning to end, and a request to wake up ends it', () => alone(50000, async ({ world, me }) => {
  await world.until(() => me.napping);
  await world.until(() => me.sleeping);
  await world.play(20000);
  assert.deepEqual([me.napping, me.sleeping], [true, true]);
  me.wakeRequest = true;
  await world.until(() => !me.sleeping, 1000);
  await world.until(() => !me.napping, 15000);
  assert.equal(me.wakeRequest, false);
}));
test('picked up from its nap it leaves neither the mark nor a request that nobody heard', () => alone(50000, async ({ world, me }) => {
  await world.until(() => me.sleeping);
  me.wakeRequest = true;                                    // (it sleeps its 15 seconds first)
  await world.play(500);
  assert.deepEqual([me.napping, me.wakeRequest], [true, true]);
  const drop = world.pickUp('clawd');
  await world.play(100);
  assert.deepEqual([me.held, me.napping, me.wakeRequest], [true, false, false]);
  drop();
}));
test('a Show me nap and dozing off for a moment have no mark', async () => {
  const world = await live(['capybara']);
  try {
    const me = world.me('capybara');
    for (const key of ['nap', 'nodoff']) {
      let shown = null;
      world.runtime.showMe.run('capybara', key).then(played => { shown = played; });
      await world.until(() => me.sleeping);
      assert.ok(!me.napping, key);
      await world.until(() => shown !== null);
      assert.equal(shown, true, key);
    }
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// ---------- being asked ----------
test('while it rests it is asked, and what it gets it plays once, not free for anything else meanwhile', () => alone(0, async ({ world, me }) => {
  const seen = [];
  let once = me => { once = null; return async g => { seen.push(g.me === me, me.idle); }; };
  const snow = weather({ script: me => once?.(me) });
  await world.until(() => seen.length);
  await world.play(100);
  assert.equal(me.idle, true);
  await world.play(8000);
  assert.deepEqual(seen, [true, false]);
  assert.ok(snow.asked > 100, `asked ${snow.asked} times`);
}));
test('one at Still is never asked', async () => {
  const world = await live(['clawd', 'bit'], { alive: true });
  try {
    const asked = new Set();
    world.runtime.setCompanion('bit', { activity: 'still' });
    weather({ script: me => { asked.add(me.design.id); return null; } });
    await world.play(30000);
    assert.deepEqual([...asked], ['clawd']);
    assert.deepEqual(world.errors, []);
  } finally { delete hooks.weather; await world.close(); }
});

// ---------- catching a flake ----------
// `id` resting some way as it begins: on a window, sitting or lounging on its edge, leaning, up in the air, hanging.
await loadAbilities(designs);
const RESTS = ['stand', 'sit', 'lounge', 'lean', 'air', 'hang'];
function resting(id, rest, seed = 'flake') {
  const stage = makeStage({ seed: `${seed}:${id}:${rest}`, w: 240, windows: [{ id: 'win', x1: 20, x2: 220, rise: 40 }] }), me = stage.add(designs[id], 'win', 100);
  const g = stage.ledge('win').geom(), ledge = { id: rest, kind: { air: 'air', hang: 'under' }[rest] || 'edge', geom: () => ({ x1: g.x1, x2: g.x2, y: g.y, wallX: g.x2 }) };
  const spot = { stand: null, sit: stage.ledge('win'), lounge: stage.ledge('win') };
  if (rest !== 'stand') stage.stand(me, { ledge: spot[rest] || ledge, dx: 80 * stage.s, rest, ...(rest === 'lean' && { wallSide: 'R' }) });
  return { stage, me };
}
// All of it that a flake changes, or its hop.
const PASSING = new Set(['blink', 'breath', 'stride', 'swap', 'form', 'fly']);
const state = me => ({ ...Object.fromEntries(Object.entries(me.pose).filter(([k]) => !PASSING.has(k))), target: { ...me.target }, rot: me.rot, rotAround: me.rotAround, jump: me.jump, tint: me.tint });
const flakes = () => [...props].filter(p => p.kind === 'flake');
const VARIED = ['clawd', 'chrome', 'bit', 'cat', 'tux', 'ghost', 'docker', 'slonik', 'snowman', 'baby-dragon', 'zeus', 'bat', 'duck', 'sloth'];

const WIDE = 1.25;                                           // (how far a flake reaches from its middle)
// How many of its pixels a flake is away from the nearest one of a companion.
function away(me, flake) {
  const q = flake.at(), x = (q.x - Math.round(me.x)) / me.s, y = (q.y - me.bbox.t) / me.s + Math.min(...me.rig.px.map(([, r]) => r));
  return Math.min(...me.rig.px.map(([c, r]) => Math.hypot(Math.max(c - x, 0, x - c - 1), Math.max(r - y, 0, y - r - 1))));
}
test('everybody catches one, on something of its own, and is as before', async () => {
  const off = [];
  for (const id of ids) for (const seed of ['one', 'two', 'three']) {
    const { stage, me } = resting(id, 'stand', seed), t0 = stage.now();
    try {
      let near = Infinity, seen = 0, done = null;
      stage.run(me, async g => { await catchFlake(g, e => stage.errors.push(e)); done = stage.now() - t0; });
      await stage.play(8000, () => {
        const [flake] = flakes(), t = stage.now() - t0;
        if (flake && t > 1700 && t < 1850) { seen++; near = away(me, flake); }     // (it lies there)
        return done !== null;
      });
      assert.deepEqual([stage.errors, props.size, crooked(me)], [[], 0, []], id);
      assert.ok(done > 2200 && done < 5000, `${id} takes ${done} ms`);
      if (!seen || near > WIDE) off.push(`${id}: ${near.toFixed(1)}`);
    } finally { stage.done(); }
  }
  assert.deepEqual(off, [], 'how many of its pixels away from it the flake lies');
});

test('a hand that is up already is left where it is: the other one catches the flake, or without one the nose or the head', async () => {
  const oneArm = (id, only) => ({ ...designs[id], body: { ...designs[id].body, arms: { ...designs[id].body.arms, only } } });
  const UP = { armR: 'head' }, BOTH = { armL: 'up', armR: 'head' };
  for (const [what, design, view, pose, catches, at = 100] of [
    // (Zeus holds the lightning in his right hand.)
    ...['clawd', 'chrome', 'tux', 'zeus', 'sloth'].flatMap(id => [[id, designs[id], 'front', UP, 'armL'], [id, designs[id], 'front', { armL: 'up' }, id === 'zeus' ? null : 'armR'],
      [id, designs[id], 'front', BOTH, null], [id, designs[id], 'side', UP, null]]),
    ['one with a left arm only', oneArm('tux', 'left'), 'front', UP, null],                       // (which does what the right one is told to)
    ['one with a left arm only, holding something', oneArm('tux', 'left'), 'front', { hold: 'drink' }, null],
    ['one with a left arm only', oneArm('tux', 'left'), 'front', {}, 'armL'],
    ['one at the left edge of the screen, where the other hand is off it', designs.sloth, 'front', UP, null, 12],
  ]) {
    const stage = makeStage({ seed: `up:${what}`, w: 240, windows: [{ id: 'win', x1: at === 100 ? 20 : 0, x2: 220, rise: 40 }] }), me = stage.add(design, 'win', at), how = `${what}, ${view}, ${JSON.stringify(pose)}`;
    try {
      let before = null, done = false;
      const seen = new Set(), t0 = stage.now();
      let near = Infinity, lies = null;
      stage.run(me, async g => { setShape(me, 'normal', view); Object.assign(me.pose, pose); before = state(me); await catchFlake(g, e => stage.errors.push(e)); done = true; });
      await stage.play(8000, () => {
        const [flake] = flakes(), t = stage.now() - t0;
        if (flake) for (const arm of ['armL', 'armR']) if (me.pose[arm] !== before[arm]) seen.add(arm);
        if (flake && t > 1700 && t < 1850) { near = away(me, flake); lies = flake.at().x; }
        return done;
      });
      assert.deepEqual([stage.errors, done, [...seen]], [[], true, catches ? [catches] : []], how);
      assert.deepEqual(state(me), before, how);
      assert.ok(near <= WIDE, `${how}: the flake lies ${near.toFixed(1)} of its pixels away from it`);
      assert.ok(lies > 0, `${how}: the flake lies at ${lies}`);
    } finally { stage.done(); }
  }
});

test('however it rests, it goes on resting that way', async () => {
  for (const id of VARIED) for (const rest of RESTS) {
    const { stage, me } = resting(id, rest);
    try {
      let before = null, done = false;
      stage.run(me, async g => { before = state(me); await catchFlake(g, e => stage.errors.push(e)); done = true; });
      await stage.play(8000, () => done);
      assert.deepEqual([stage.errors, props.size, done], [[], 0, true], `${id}, ${rest}`);
      assert.deepEqual(state(me), before, `${id}, ${rest}`);
    } finally { stage.done(); }
  }
});

test('cut short at any moment it leaves nothing behind', async () => {
  for (const id of VARIED) for (const rest of id === 'clawd' || id === 'bat' ? RESTS : ['stand', 'sit']) {
    for (let ms = 100, over = false; !over; ms += 100) {
      const { stage, me } = resting(id, rest), what = `${id}, ${rest}, at ${ms} ms`;
      try {
        let before = null, how = null;
        stage.run(me, async g => {
          before = state(me);
          try { await catchFlake(g, e => stage.errors.push(e)); how = 'over'; } catch (e) { how = e; throw e; }
        });
        await stage.play(ms, () => how);
        over = how === 'over';
        if (over) continue;
        me.gen++;                                            // (nothing tidies up after it here, as the runtime does)
        await stage.play(34);
        assert.ok(how instanceof Cancelled, `${what}: the runtime hears that it was cut short`);
        assert.deepEqual([stage.errors, props.size], [[], 0], what);
        assert.deepEqual(state(me), before, what);
      } finally { stage.done(); }
    }
  }
});

test('begun, it needs nothing of the weather any more', () => alone(0, async ({ world, me }) => {
  let given = 0, over = 0;
  weather({ script: () => (given++ ? null : async g => { await catchFlake(g, e => world.errors.push(e)); over++; }) });
  await world.until(() => flakes().length);
  delete hooks.weather;
  await world.until(() => over, 4000);
  assert.deepEqual([flakes().length, me.idle], [0, true]);
}));

test('an error in it is reported, and it stays where it is', async () => {
  const { SNOW_WEATHER } = await import('../engine/weather/snow.js'), { ability } = await import('../engine/abilities.js');
  const { under } = SNOW_WEATHER.colors, bounce = ability('bounce'), { hop } = bounce;
  const broken = { 'its hop': () => { bounce.hop = () => { throw new Error('its hop'); }; }, 'a color': () => { SNOW_WEATHER.colors.under = 'Not a color'; } };
  for (const [what, breakIt] of Object.entries(broken)) {
    const world = await live(['bit', 'clawd']);
    try {
      const reported = [], me = world.me('bit');
      let over = false;
      breakIt();
      world.runtime.commands.run(me, async g => { await catchFlake(g, e => reported.push(e.message)); over = true; });
      await world.until(() => over, 6000);
      await world.play(1000);
      assert.equal(reported.length, 1, `${what}: ${reported}`);
      assert.match(reported[0], new RegExp(what, 'i'));
      assert.deepEqual([world.errors, flakes().length], [[], 0], what);
      assert.deepEqual(world.runtime.inspect.cast.map(o => o.design.id), ['bit', 'clawd'], what);
      assert.equal(me.pose.eyes, 'center', what);
    } finally { SNOW_WEATHER.colors.under = under; bounce.hop = hop; await world.close(); }
  }
});
