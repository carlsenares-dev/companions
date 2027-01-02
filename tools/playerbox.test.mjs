// The player skins' box of cushions (engine/abilities/playerbox.js): node --test tools/playerbox.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene, pass, interrupt, kinds } from './lib/playerstage.mjs';

const { startRun, Cancelled } = await import('../engine/core.js'), { spawnPest, pestAppears } = await import('../engine/pestkinds.js');
const { default: box } = await import('../engine/abilities/playerbox.js');

function fight(me, type = 'bug') {
  const g = startRun(me), pest = spawnPest(g, me.anchor, type);
  assert.ok(pest, 'a pest turned up');
  const F = { pest, over: false };
  F.run = (async () => { await pestAppears(g, pest); await box.attack(g, pest); F.over = true; })();
  F.run.catch(e => { if (!(e instanceof Cancelled)) throw e; });
  return F;
}

test('every pest goes into the box, and nothing is left of it', async () => {
  for (const type of ['bug', 'glitch']) {
    const [me] = scene(), F = fight(me, type);
    let sat = false;
    await pass(16000, () => { sat ||= me.pose.sit; });
    assert.ok(F.over && !F.pest.alive, `${type}: dealt with`);
    assert.ok(sat, `${type}: it sat on the box`);
    assert.deepEqual(kinds(), [], `${type}: left behind`);
    assert.equal(me.x, 100 * S, 'back where it was');
  }
});

test('it sits on the box only with room above', async () => {
  for (const [where, high] of [[{ y: 42 }, 'at the top of the screen'], [{ room: 40 * S }, 'under something low']]) {
    const [me] = scene(where), F = fight(me);
    await pass(16000, () => assert.ok(!me.pose.sit && !me.jump, high));
    assert.ok(F.over && !F.pest.alive, high);
  }
});

test('cut short at any moment, the box comes down and it stands on its feet', async () => {
  for (let cut = 300; cut < 13000; cut += 1100) {
    const [me] = scene(), F = fight(me);
    await pass(cut);
    await interrupt(me);
    assert.ok(!kinds().includes('cushionbox') && !kinds().includes('tuft'), `${cut} ms: the box still stands`);
    assert.ok(!me.jump && !me.moving && !me.pose.sit, `${cut} ms: it still hangs in the air`);
    await pass(3500);
    assert.deepEqual(kinds(), [], `${cut} ms: left behind`);
  }
});
