// Show me's "Wander" for one that floats (runtime/showme.js), where there is no open air above it: it goes to a place
// that has some first. On the real runtime (tools/lib/live.mjs): node --test tools/show-wander.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';
import { canWander } from '../engine/wander.js';

// A window that hangs low over the floor's middle, with the companion under it.
const LOW = { id: 'low', z: 1, l: 400, t: 200, r: 1200, b: 800 };
async function wander(id, occluders) {
  const world = await live([id], { surfaces: [], occluders, seed: `wander ${id}` });
  try {
    await world.play(300);
    world.place(id, 'floor', 800);
    const me = world.me(id), could = canWander(me);
    let answer = null, aloft = 0;
    world.runtime.on('frame', () => { if (me.anchor === null && me.dest?.ledge.kind === 'air') aloft++; });
    world.runtime.showMe.play(id, 'wander').then(what => { answer = what; });
    await world.until(() => answer, 60000);
    assert.deepEqual(world.errors, []);
    return { could, ...answer, aloft: aloft > 100 };
  } finally { await world.close(); }
}

for (const id of ['ghost', 'docker', 'spark']) test(`${id} goes out from under a window and wanders there`, async () => {
  assert.deepEqual(await wander(id, [LOW]), { could: false, played: true, reason: null, aloft: true });
  assert.deepEqual(await wander(id, []), { could: true, played: true, reason: null, aloft: true });
});

test('where there is no open air at all it says so', async () => {
  const { could, played, reason } = await wander('ghost', [{ ...LOW, l: 0, r: 1600 }]);
  assert.deepEqual([could, played, reason], [false, false, 'room']);
});
