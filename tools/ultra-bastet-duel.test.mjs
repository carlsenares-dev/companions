// Bastet's last resort (engine/abilities/greatpaw.js) as it comes in a duel: she nearly always wins against anybody who is no god (the gods' rule,
// engine/fights.js), whoever it strikes goes over the edge of the screen and is back on it afterwards, also one that is evil and those who watch.
// (By itself: tools/ultra-bastet.test.mjs. Another god's: tools/gods-clash.test.mjs.)
//   node --test tools/ultra-bastet-duel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';

const { duelOn } = await import('../engine/duel.js'), { duel, watch } = await import('../engine/fights.js'), { props } = await import('../engine/stage.js'), { env } = await import('../engine/core.js');

// A duel that is as good as over, decided by `roll`; everybody in `fans` watches. Gives what was seen of it.
async function fought({ foe = 'bit', roll = 0.5, evil = false, fans = [], at = [600, 1000], seed = 'paw', during = null, more = {} }) {
  const world = await live(['bastet', foe, ...fans], { seed, size: 4, options: { gatherings: 'never' }, ...more });
  try {
    world.place('bastet', 'floor', at[0]); world.place(foe, 'floor', at[1]);
    fans.forEach((id, i) => world.place(id, 'floor', 160 + 150 * i));
    await world.play(200);
    const her = world.me('bastet'), other = world.me(foe), all = [other, ...fans.map(world.me)], saw = { out: new Set(), hidden: new Set(), popped: new Set(), paw: false, larger: 0 };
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
        if (during?.(world, her, other, D)) return true;
        return !duelOn() && [her, ...all].every(me => me.idle);
      }, 60000);
    } finally { Math.random = random; }
    await world.play(3000);
    assert.deepEqual([world.errors.map(e => e.stack ?? String(e)), [...props].map(p => p.kind)], [[], []]);
    saw.after = [her, ...all].map(me => [me.design.id, me.alpha, me.jump, me.tint ?? null, me.s, !!me.anchor && !me.moving, !!me.evil]);
    return saw;
  } finally { await world.close(); }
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

test('one that is evil is pushed over the edge, too, pops only when it is back, and is itself again', async () => {
  const saw = await fought({ foe: 'duck', roll: 0.5, evil: true });
  assert.deepEqual([saw.D.result.winner.design.id, saw.D.result.ko, [...saw.out], [...saw.hidden]], ['bastet', true, ['duck'], []]);
  assert.deepEqual(saw.after, well(['bastet', 'duck']));
});

test('those who watch go over the edge with it, and come back by themselves', async () => {
  const fans = ['duck', 'terminal'], saw = await fought({ roll: 0.3, fans });
  assert.deepEqual([saw.D.ultra.targets.length, saw.D.ultra.struck.size], [3, 3]);
  assert.deepEqual(saw.out, new Set(['bit', ...fans]));
  assert.deepEqual([[...saw.hidden], saw.popped], [[], new Set(fans)], 'all of them themselves for as long as one sees them');
  assert.deepEqual(saw.after, well(['bastet', 'bit', ...fans]));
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
