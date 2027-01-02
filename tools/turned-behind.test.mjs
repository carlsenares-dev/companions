// What is drawn behind a companion turned at a joint for a while (engine/abilities/turnedbehind.js), drawn as it is on a screen: by way of the
// runtime, which asks every function right in a pose before the rig sees it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { props } from '../engine/stage.js';

for (const [id, move, prop] of [['camelia', 'slowwings', 'perch-bloom'], ['cupid', 'cloudbelly', 'cloud']]) {
  test(`${id} can draw and finish ${move} in the live runtime`, async t => {
    const world = await live([id]);
    t.after(() => world.close());
    await world.until(() => world.me(id).idle);
    const shown = world.runtime.showMe.play(id, move);
    await world.play(4500);
    assert.deepEqual({
      errors: world.errors.map(e => e.message),
      onScreen: world.runtime.inspect.cast.includes(world.me(id)),
    }, { errors: [], onScreen: true });
    assert.ok([...props].some(p => p.owner === world.me(id) && p.kind === prop));
    await world.play(10000);
    assert.equal((await shown).played, true);
  });
}
