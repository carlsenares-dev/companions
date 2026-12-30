import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';

registerHooks({ load(url, context, next) {
  const r = next(url, context);
  if (!url.endsWith('/runtime/index.js')) return r;
  return { ...r, source: r.source.toString().replace('inspect: { all, cast,', '$& run,') };
} });
const { live } = await import('./lib/live.mjs');
const { doing, canMakeRoom } = await import('../engine/records.js');
const { hooks } = await import('../engine/acts.js');
const { glance } = await import('../engine/abilities/recipient.js');
const { default: quake } = await import('../engine/abilities/quake.js');
const { default: warcry } = await import('../engine/abilities/warcry.js');
const { ring } = await import('../engine/abilities/alarm.js');
const { default: aroma } = await import('../engine/abilities/aroma.js');
const { default: highfive } = await import('../engine/abilities/highfive.js');
const { default: dominoes } = await import('../engine/abilities/dominoes.js');
const { default: race } = await import('../engine/abilities/race.js');
const { default: paint, coat } = await import('../engine/abilities/paintover.js');

let start = 100000;
async function desk(t, ...ids) {
  const w = await live(ids, { start: start += 200000, surfaces: [], options: { mode: 'wild' } });
  t.after(async () => { await w.close(); assert.deepEqual(w.errors.map(String), []); });
  await w.until(() => ids.every(id => w.me(id).idle), 10000);
  ids.forEach((id, i) => w.place(id, 'floor', 400 + i * 120));
  await w.frame();
  return { w, rt: w.runtime.inspect, people: ids.map(id => w.me(id)), change: w.runtime.commands.setMode };
}

const modes = ['ambient', 'relaxed', 'lively', 'wild'];
function state(o) {
  const { blink, breath, ...pose } = o.pose;
  return [o.gen, o.x, o.y, o.jump, o.rot, o.bob, o.sleeping, o.wakeRequest, pose, { ...o.shape }];
}
const scent = rt => [...rt.props].find(p => p.kind === 'scent');
const shakes = g => quake.attack(g, { alive: true, x: g.me.x - 150, y: g.me.y, die() {} });

for (const [id, who, act] of [['quake', 'poseidon', shakes], ['warcry', 'ares', warcry.idle], ['alarm', 'clock', ring], ['aroma', 'coffee', aroma.idle]]) {
  for (const asked of [false, true]) {
    // Coffee seeks one sleeper. Give each sleeper the same chance to be chosen.
    for (const group of id === 'aroma' ? modes.map(m => [m]) : [modes]) {
      test(id + (asked ? ' by request' : ' on its own') + ' beside ' + group.join(', '), async t => {
        const { w, rt, people: [a, ...guests] } = await desk(t, who, ...['bit', 'clawd', 'cat', 'duck'].slice(0, group.length));
        if (asked) a.mode = 'ambient';
        guests.forEach((o, i) => {
          o.mode = group[i];
          if (id === 'alarm' || id === 'aroma') o.sleeping = true;
        });
        const before = guests.map(state), reached = new Set();
        let played = false, done = false;
        assert.ok(rt.run(a, { id, asked, turn: true }, async g => {
          assert.equal(doing(a).asked, asked);
          await act(g);
          done = true;
        }));
        for (let frame = 0; frame < 400; frame++) {
          await w.frame(32);
          played ||= id === 'aroma' ? !!scent(rt) : id === 'alarm' ? a.nextRing > w.now : a.jump !== 0 || a.pose.eyes !== 'center' || a.rot !== 0;
          for (const [i, o] of guests.entries()) {
            // The trident's impact can cause a small flinch even without the sustained shaking.
            if (o.mode === 'relaxed' && id === 'quake') assert.equal(o.bob, before[i][5]);
            else if (o.mode === 'ambient' || o.mode === 'relaxed' && id !== 'warcry') assert.deepEqual(state(o), before[i]);
            if (id === 'quake' ? o.bob !== before[i][5] : id === 'warcry' ? o.pose.eyes === 'wide' : o.wakeRequest) reached.add(o.mode);
          }
          if (done) break;
        }
        assert.ok(played && done, id + ' played to the end');
        assert.deepEqual(reached, new Set(group.filter(m => m === 'lively' || m === 'wild' || m === 'relaxed' && id === 'warcry')));
        await w.play(1200);
        assert.deepEqual(state(guests[0]).slice(0, 7), before[0].slice(0, 7));
        if (group[0] === 'ambient') assert.deepEqual(state(guests[0]), before[0]);
      });
    }
  }
}

test('a change ends the shaking without taking over the spectator', async t => {
  const { w, rt, people: [a, b], change } = await desk(t, 'poseidon', 'bit');
  const before = b.bob, gen = b.gen;
  assert.ok(rt.run(a, { id: 'quake', asked: true }, shakes));
  await w.until(() => b.bob !== before, 4000);
  change('ambient');
  for (let i = 0; i < 50; i++) {
    await w.frame(32);
    assert.equal(b.bob, before);
    assert.equal(b.gen, gen);
  }
});

test('the scent has reached the sleeper when its mode changes', async t => {
  const { w, rt, people: [a, b], change } = await desk(t, 'coffee', 'bit');
  b.sleeping = true;
  assert.ok(rt.run(a, { id: 'aroma', asked: true }, aroma.idle));
  await w.until(() => scent(rt)?.to === 1);
  assert.ok(!b.wakeRequest && b.sleeping);
  change('ambient');
  await w.play(5000);
  assert.ok(!scent(rt) && !b.wakeRequest && b.sleeping);
});

test('only Ambient refuses a look', async t => {
  const { people: guests } = await desk(t, 'bit', 'clawd', 'cat', 'duck');
  for (const [i, o] of guests.entries()) {
    o.mode = modes[i];
    const before = o.pose.eyes, restore = glance(o, 'up');
    assert.equal(o.pose.eyes, i ? 'up' : before);
    restore();
    assert.equal(o.pose.eyes, before);
  }
});

test('a held gaze is restored only while it is still the same gaze', async t => {
  const { people: [, b], change } = await desk(t, 'clawd', 'bit');
  const before = b.pose.eyes, first = glance(b, 'up');
  glance(b, 'up');
  first();
  assert.equal(b.pose.eyes, 'up');
  change('ambient', { gently: true });
  assert.equal(b.pose.eyes, before);
  change('relaxed');
  glance(b, 'left');
  assert.equal(b.pose.eyes, 'left');
  b.pose.eyes = 'right';
  change('ambient');
  assert.equal(b.pose.eyes, 'right');
});

for (const replace of [false, true]) test('changing mode ' + (replace ? 'keeps a replacement coat' : 'removes a visitor’s paint'), async t => {
  const { w, rt, people: [a, b], change } = await desk(t, 'paint', 'clawd');
  assert.ok(rt.run(a, { id: 'paintover', asked: true }, paint.idle));
  await w.until(() => b.look.coat?.progress === 1, 20000);
  const old = b.look.coat, next = replace ? coat(b, 'gold', 10000) : undefined;
  change('ambient');
  assert.equal(b.look.coat, next);
  old.remove();
  assert.equal(b.look.coat, next);
});

test('Android perks up alone when the place for Tux is taken', async t => {
  const { w, rt, people: [a, b, o] } = await desk(t, 'android', 'tux', 'bit');
  w.place('tux', 'floor', 800);
  w.place('bit', 'floor', a.x + 18 * a.s);
  assert.ok(highfive.roomForPair(a, b));
  o.mode = 'relaxed';
  assert.equal(highfive.roomForPair(a, b), null);
  const partner = state(b), before = state(o), calls = t.mock.method(hooks, 'playWith');
  assert.ok(rt.run(a, { id: 'highfive', turn: true }, highfive.idle));
  await w.until(() => a.pose.variant === 'perk', 1000);
  await w.until(() => a.idle, 5000);
  assert.equal(calls.mock.callCount(), 0);
  assert.deepEqual(state(b), partner);
  assert.deepEqual(state(o), before);
});

test('Panda tips over alone on a narrow window beside a sleeper', async t => {
  const { w, rt, people: [a, b, o] } = await desk(t, 'panda', 'clawd', 'bit');
  w.screen.surfaces = [{ id: 'sill', kind: 'edge', x1: 300, x2: 480, y: 460 }];
  await w.frame();
  w.place('panda', 'sill', 360);
  w.place('bit', 'sill', 440);
  o.sleeping = true;
  assert.ok(canMakeRoom([a, b], 22 * a.s));
  o.mode = 'ambient';
  assert.equal(canMakeRoom([a, b], 22 * a.s), false);
  const partner = state(b), before = state(o), calls = t.mock.method(hooks, 'playWith');
  assert.ok(rt.run(a, { id: 'dominoes', turn: true }, dominoes.idle));
  await w.until(() => Math.abs(a.rot) > 1, 2000);
  await w.until(() => a.idle, 6000);
  assert.equal(calls.mock.callCount(), 0);
  assert.deepEqual(state(b), partner);
  assert.deepEqual(state(o), before);
});

for (const [sender, near] of [['lively', 'ambient'], ['ambient', 'lively'], ['lively', 'lively']]) {
  test('race from ' + sender + ' past ' + near + ' checks the finish before calling Clawd', async t => {
    const { w, rt, people: [a, b, o] } = await desk(t, 'ferris', 'clawd', 'bit');
    a.mode = sender; o.mode = near;
    w.place('bit', 'floor', b.x + 56 * 4);
    const before = state(o), partner = state(b), calls = t.mock.method(hooks, 'playWith'), clears = t.mock.method(hooks, 'makeRoom');
    assert.ok(rt.run(a, { id: 'race', asked: true }, race.idle));
    if (sender === 'lively' && near === 'lively') {
      await w.until(() => clears.mock.callCount(), 15000);
      assert.equal(calls.mock.callCount(), 1);
      assert.ok(b.gen > partner[0] && o.gen > before[0]);
    } else {
      await w.until(() => calls.mock.callCount() || a.pose.eyes === 'left', 1000);
      assert.equal(calls.mock.callCount(), 0);
      assert.equal(clears.mock.callCount(), 0);
      assert.deepEqual(state(b), partner);
      assert.deepEqual(state(o), before);
    }
  });
}

test('Show me leaves a named partner alone when the track is occupied', async t => {
  const { w, people: [, b, o] } = await desk(t, 'ferris', 'clawd', 'bit');
  o.mode = 'ambient';
  w.place('bit', 'floor', b.x + 56 * 4);
  const partner = state(b), before = state(o);
  let result;
  w.runtime.showMe.play('ferris', 'race').then(r => { result = r; });
  await w.until(() => result, 20000);
  assert.ok(result.played);
  assert.deepEqual(state(b), partner);
  assert.deepEqual(state(o), before);
});

for (const [host, neighbor] of [['ambient', 'lively'], ['lively', 'ambient'], ['lively', 'lively']]) {
  test('a party hosted in ' + host + ' checks the ' + neighbor + ' neighbor before setting up', async t => {
    const { w, rt, people: [a, b] } = await desk(t, 'clawd', 'bit');
    a.mode = host; b.mode = neighbor;
    w.place('bit', 'floor', a.x + 60);
    const before = state(b), clears = t.mock.method(hooks, 'makeRoom');
    w.runtime.commands.startParty(a);
    await w.until(() => clears.mock.callCount(), 5000);
    const speaker = () => [...rt.props].some(p => p.kind === 'speaker');
    if (host === 'lively' && neighbor === 'lively') {
      await w.until(speaker, 4000);
      assert.ok(b.gen > before[0]);
    } else {
      assert.equal(clears.mock.calls[0].result, false);
      for (let i = 0; i < 50; i++) {
        await w.frame(32);
        assert.ok(!speaker());
        assert.deepEqual(state(b), before);
      }
    }
  });
}

test('a late refusal leaves even the first eligible neighbor alone', async t => {
  const { people: [a, b, c] } = await desk(t, 'clawd', 'bit', 'cat');
  const before = state(b);
  c.mode = 'ambient';
  assert.equal(hooks.makeRoom([a], 400), false);
  assert.deepEqual(state(b), before);
  c.mode = 'lively';
  hooks.makeRoom([a], 400);
  assert.ok(b.gen > before[0]);
});
