// The website brings the part of the fights that helpers and watchers need by itself (engine/fight-help-source.js). A duel waits for it, but not
// for long, and does without.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// In the place of that file: whatever the test says comes of it.
let coming = null;
globalThis.helpFile = moves => coming(moves);
registerHooks({ load: (url, context, next) => (url.endsWith('/engine/fight-help-source.js')
  ? { format: 'module', shortCircuit: true, source: 'export default moves => globalThis.helpFile(moves);' } : next(url, context)) });
const { live } = await import('./lib/live.mjs');
const { feet, steps } = await import('./lib/ultra-bystanders.mjs');
const { duelOn } = await import('../engine/duel.js');
const { wait } = await import('../engine/core.js');
const { ability } = await import('../engine/abilities.js');
const { default: helpers } = await import('../engine/fight-help.js');

const NEVER = () => new Promise(() => {}), NONE = () => Promise.resolve(null);
async function match(help, check, storage = new Map()) {
  coming = help;
  const world = await live(['ares', 'bit'], { storage, options: { gatherings: 'never' } });
  try {
    world.place('ares', 'floor', 640);
    world.place('bit', 'floor', 940);
    await world.play(250);
    const [A, B] = ['ares', 'bit'].map(world.me), at = world.now;
    world.runtime.commands.startDuel(A, B);
    await world.until(() => duelOn(), 2000);
    await check({ world, A, B, D: duelOn(), at });
    await world.until(() => world.runtime.inspect.cast.every(me => me.idle), 60000);
    assert.deepEqual(world.errors.map(String), []);
    for (const me of world.runtime.inspect.cast) assert.ok(me.anchor && me.alpha === 1 && !me.rot);
  } finally { await world.close(); }
}

// (They turn to each other first, which takes a moment more.)
for (const [how, help, most] of [['never comes', NEVER, 3800], ['cannot be had', NONE, 1800]]) test(`a duel is fought out when that part ${how}`, async () => {
  await match(help, async ({ world, D, at }) => {
    await world.until(() => D.endAt < Infinity, 9000);
    assert.ok(world.now - at <= most, `it began after ${world.now - at} ms`);
    assert.ok(!D.support);
    for (const f of D.f.values()) f.hp = 1;
    await world.until(() => D.result, 40000);
    assert.equal(D.result.winner, D.favor.winner);
    assert.equal(D.f.get(D.result.loser).hp, 0, 'by a blow that struck');
  });
});

test('without it a god that hasn\'t won by the end of the time has won nothing, and isn\'t beaten either', async () => {
  const storage = new Map([['gods.wins', '7']]);
  await match(NONE, async ({ world, D }) => {
    await world.until(() => D.endAt < Infinity, 9000);
    D.endAt = world.now;
    await world.until(() => D.result, 40000);
    assert.deepEqual([D.result, [...D.f.values()].every(f => f.hp > 0)], [{ draw: true }, true]);
  }, storage);
  assert.equal(storage.get('gods.wins'), '7');
});

test('that part is used when it comes in time', async () => {
  let brought;
  await match(moves => new Promise(r => { brought = () => r(helpers(moves)); }), async ({ world, D }) => {
    await world.play(1200);
    assert.ok(!D.support && D.endAt === Infinity);
    brought();
    await world.until(() => D.endAt < Infinity, 9000);
    assert.ok(D.support);
  });
});

test('nobody waits for it once one of the two has gone', async () => {
  await match(NEVER, async ({ world, A, B }) => {
    await world.play(500);
    world.runtime.setOnScreen('bit', false);
    await world.until(() => A.idle, 4500);
    assert.ok(!world.runtime.inspect.cast.includes(B));
  });
});

test('without it, one who is up in the air when a duel is called off still falls from there', async () => {
  await match(NONE, async ({ world, A, B, D }) => {
    await world.until(() => D.endAt < Infinity, 9000);
    const f = D.f.get(A), own = ability(f.ultra), play = own.ultra;
    // (Ares lets it loose, and has the other up in the air.)
    own.ultra = async (g, [foe], strike) => {
      strike.claim?.(foe);
      try {
        for (let t = 0; t < 1; t += .02) { Object.assign(foe, { moving: true, anchor: null, jump: 160 * t }); await wait(16, g); }
        await wait(2000, g);
      } finally { foe.jump = 0; }
    };
    try {
      D.favor = null;
      D.fighters.forEach(me => { D.f.get(me).calm = true; });
      Object.assign(f, { stands: true, hp: 1 });
      D.f.get(B).hp = 9;
      if (f.act) f.act.cut = true;
      await world.until(() => D.ultra && B.jump > 150, 6000);
      const from = feet(B), faults = [];
      steps(world, [B], (me, far) => { if (far > 5 * me.s) faults.push(far); });
      world.runtime.setOnScreen('ares', false);
      await world.play(100);
      assert.ok(feet(B) < from + 40, `${feet(B) - from} px down after 100 ms`);
      await world.until(() => B.idle, 20000);
      assert.deepEqual(faults, []);
    } finally { own.ultra = play; }
  });
});

// (The other stands there for it: its awe comes with that part.)
test('without it a big attack still goes off, hits, and the duel ends', async () => {
  await match(NONE, async ({ world, A, B, D }) => {
    await world.until(() => D.endAt < Infinity, 9000);
    const f = D.f.get(A);
    D.favor = null;
    for (const me of D.fighters) D.f.get(me).calm = true;
    Object.assign(f, { stands: true, hp: 1 });
    D.f.get(B).hp = 9;
    if (f.act) f.act.cut = true;
    await world.until(() => D.ultra, 6000);
    let far = 0;
    steps(world, [B], (me, px) => { if (D.ultra.on && !D.ultra.struck.has(B)) far = Math.max(far, px); });
    await world.until(() => D.result, 40000);
    assert.ok(!D.support && D.ultra.struck.has(B) && far < 5 * B.s, `it jumped ${far} px while it waited for it`);
    assert.equal(D.result.winner, A);
  });
});
