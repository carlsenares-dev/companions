// Bastet's last resort (engine/abilities/greatpaw.js) as it comes in a duel: she nearly always wins against anybody who is no god (the gods' rule,
// engine/fights.js), whoever it strikes goes over the edge of the screen and is back on it afterwards, also one that is evil and those who watch.
// (By itself: tools/ultra-bastet.test.mjs. Another god's: tools/gods-clash.test.mjs.)
//   node --test tools/ultra-bastet-duel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';

const { duelOn } = await import('../engine/duel.js'), { duel, watch } = await import('../engine/fights.js'), { props } = await import('../engine/stage.js'), { env } = await import('../engine/core.js');
const { default: greatpaw } = await import('../engine/abilities/greatpaw.js');

// A duel that is as good as over, decided by `roll`; everybody in `fans` watches. Gives what was seen of it.
async function fought({ foe = 'bit', roll = 0.5, evil = false, fans = [], at = [600, 1000], seed = 'paw', during = null, more = {} }) {
  const world = await live(['bastet', foe, ...fans], { seed, size: 4, alive: evil, options: { gatherings: 'never' }, ...more });
  const { ultra } = greatpaw;
  try {
    if (evil) for (const id of ['bastet', foe]) world.runtime.setCompanion(id, { activity: 'still' });
    world.place('bastet', 'floor', at[0]); world.place(foe, 'floor', at[1]);
    fans.forEach((id, i) => world.place(id, 'floor', 160 + 150 * i));
    await world.play(200);
    const her = world.me('bastet'), other = world.me(foe), all = [other, ...fans.map(world.me)], saw = { out: new Set(), hidden: new Set(), popped: new Set(), strikes: [], paw: false, larger: 0 };
    greatpaw.ultra = (g, targets, strike) => ultra(g, targets, target => {
      const { x, y } = target, took = strike(target);
      saw.strikes.push({ id: target.design.id, x, y, took, at: world.now });
      return took;
    });
    if (evil) other.evil = { until: Infinity, chased: new Set() };
    const random = Math.random;
    world.runtime.commands.runPair(her, other, (a, b) => { Math.random = () => roll; try { return duel(a, b); } finally { Math.random = random; } });
    await world.until(() => duelOn()?.endAt < Infinity);
    const D = saw.D = duelOn();
    for (const id of fans) world.runtime.commands.run(world.me(id), g => watch(g, D));
    if (fans.length) await world.until(() => D.watchers.size === fans.length);
    for (const me of D.fighters) D.f.get(me).hp = 1;
    D.endAt = world.now;
    if (fans.length) Math.random = () => (D.ultra ? random() : 0.3);                      // (it is for everybody)
    try {
      await world.until(() => {
        const paw = [...props].find(p => p.kind === 'greatPaw');
        saw.paw ||= !!paw; saw.larger = Math.max(saw.larger, her.s);
        if (paw) for (const me of all) { if (me.x < 0 || me.x > env.W || (me.sink ?? 0) > 1) saw.out.add(me.design.id); if (me.alpha < 0.5) (saw.out.has(me.design.id) ? saw.popped : saw.hidden).add(me.design.id); }
        if (during?.(world, her, other, D, paw)) return true;
        return !duelOn() && [her, ...all].every(me => me.idle);
      }, 60000);
    } finally { Math.random = random; }
    await world.play(3000);
    assert.deepEqual([world.errors.map(e => e.stack ?? String(e)), [...props].map(p => p.kind)], [[], []]);
    saw.after = [her, ...all].map(me => [me.design.id, me.alpha, me.jump, me.tint ?? null, me.s, !!me.anchor && !me.moving, !!me.evil]);
    return saw;
  } finally { greatpaw.ultra = ultra; await world.close(); }
}
const well = ids => ids.map(id => [id, 1, 0, null, 4, true, false]);

test('the gods\' rule holds for her: she wins but for a rare one, and wins with the paw', async () => {
  const won = await fought({ roll: 0.5 });
  assert.equal(won.D.favor.god.design.id, 'bastet');
  assert.deepEqual([won.D.favor.winner.design.id, won.D.result.winner.design.id, won.paw, won.D.ultra.by.design.id], ['bastet', 'bastet', true, 'bastet']);
  assert.deepEqual([[...won.out], [...won.hidden], won.after], [['bit'], [], well(['bastet', 'bit'])], 'over the edge, never out of reach, and back');
  assert.ok(won.larger > 8, `she comes closer to look: ${won.larger}`);
  const lost = await fought({ roll: 0.05 });
  assert.deepEqual([lost.D.favor.winner.design.id, lost.D.result.winner.design.id, lost.paw], ['bit', 'bit', false]);
  assert.deepEqual(lost.after, well(['bastet', 'bit']));
});

test('against another god there is no such rule', async () => {
  const { D, paw } = await fought({ foe: 'ares', roll: 0.5 });
  assert.deepEqual([D.favor ?? null, D.ultra, !!D.settled?.clash, paw], [null, null, true, D.settled.loser.design.id === 'bastet']);
});

test('an evil opponent stays flat at the slam and is beaten only out of sight', async () => {
  let flat = null, watching = false;
  const saw = await fought({ foe: 'duck', roll: 0.5, evil: true, during(world, her, other, D, paw) {
    if (!paw || watching) return;
    watching = true;
    paw.ahead.push(() => {
      if (!flat && paw.hand === 'flat' && paw.light > 0) flat = [!!other.evil, other.alpha, other.pose.armL, other.pose.legs];
    });
  } });
  assert.equal(saw.D.friendly, false);
  assert.deepEqual([saw.D.result.winner.design.id, saw.D.result.ko, [...saw.out], [...saw.hidden]], ['bastet', true, ['duck'], []], 'the paw pushes the evil opponent over the edge before it pops');
  assert.deepEqual(flat, [true, 1, 'side', 'stand'], 'awe leaves the flat opponent alone');
  assert.equal(saw.strikes.length, 1);
  assert.ok(saw.strikes[0].took && saw.strikes[0].y > 900, 'the blow is taken below the screen');
  assert.deepEqual(saw.after, well(['bastet', 'duck']));
});

test('those who watch go over the edge with it, and come back by themselves', async () => {
  const fans = ['duck', 'terminal'], saw = await fought({ roll: 0.3, fans });
  assert.deepEqual([saw.D.ultra.targets.length, saw.D.ultra.struck.size], [3, 3]);
  assert.deepEqual(saw.out, new Set(['bit', ...fans]));
  assert.deepEqual([[...saw.hidden], saw.popped], [[], new Set(fans)], 'all of them themselves for as long as one sees them');
  assert.deepEqual(saw.after, well(['bastet', 'bit', ...fans]));
});

test('a watcher comes back to its feet if the duel is cut on the frame it would pop', async () => {
  const fan = 'terminal', options = { roll: 0.3, fans: [fan] };
  let poppedAt = null;
  await fought({ ...options, during(world) {
    if (world.me(fan).alpha === 0) poppedAt ??= world.now;
  } });
  assert.ok(poppedAt, 'the uninterrupted watcher goes out of sight');
  let cut = false, alphaOnCut = null;
  const saw = await fought({ ...options, during(world, her, other, D, paw) {
    if (cut || world.now < poppedAt - 16) return;
    assert.equal(world.me(fan).alpha, 1);
    assert.ok(paw, 'the paw is still on the screen');
    paw.behind.push(() => { alphaOnCut ??= world.me(fan).alpha; });
    world.runtime.commands.run(her, async () => {});
    cut = true;
  } });
  assert.ok(cut, 'the duel was cut before the hiding frame');
  assert.equal(saw.D.ultra.struck.has(saw.D.ultra.targets[1]), false);
  assert.ok(saw.strikes.some(({ id, took }) => id === fan && !took), 'the paw tried the blow before cancellation cleanup');
  assert.equal(alphaOnCut, 1, 'a watcher that did not take the blow stays visible');
  assert.deepEqual(saw.after.at(-1), well([fan])[0], 'the rejected strike leaves the watcher standing and visible');
});

test('a watcher that begins another run and returns is skipped at the slam and at the end', async () => {
  const fan = 'terminal';
  let began = 0, rejoined = false, changed = false, watchedAtSlam = false;
  const saw = await fought({ roll: 0.3, fans: [fan], during(world, her, other, D) {
    if (!D.ultra) return;
    began ||= world.now;
    const watcher = world.me(fan);
    if (!changed && world.now - began >= 2500) {
      assert.ok(D.ultra.targets.includes(watcher));
      changed = true;
      world.runtime.commands.run(watcher, g => {
        world.place(fan, 'floor', 150);
        rejoined = true;
        return watch(g, D);
      });
    }
    if (rejoined && D.watchers.has(watcher)) assert.equal(watcher.alpha, 1);
    if (rejoined && D.ultra.struck.has(other)) watchedAtSlam ||= D.watchers.has(watcher);
  } });
  assert.ok(watchedAtSlam, 'the new watch run was active at the slam');
  assert.equal(saw.D.ultra.struck.has(saw.D.ultra.targets[1]), false, 'the duel refused the stale target');
  assert.deepEqual(saw.strikes.filter(({ id }) => id === fan), [], 'the paw did not call strike on the stale target');
  assert.deepEqual(saw.after.at(-1), well([fan])[0]);
});

test('she is picked up in the middle of a bat or of the lift: whoever is up there comes down once', async () => {
  for (const when of [1900, 3300, 4400]) {
    let falls = null, began = 0, up = 0;
    const saw = await fought({ roll: 0.5, more: { surfaces: [] }, during(world, her, other, D) {
      if (D.ultra) began ||= world.now;
      if (falls || !began || world.now < began + when || other.y > 860) return false;
      falls = new Set(); up = other.y;
      const drop = world.pickUp('bastet');
      let fall = other.fall;
      Object.defineProperty(other, 'fall', { configurable: true, enumerable: true, get: () => fall, set(to) { fall = to; if (to) falls.add(to); } });
      queueMicrotask(drop);
      return false;
    } });
    assert.ok(falls && up < 860, `${when}: it is up in the air as she is picked up`);
    assert.equal(falls.size, 1, `${when}: it falls ${falls.size} times`);
    assert.deepEqual(saw.after, well(['bastet', 'bit']));
  }
});
