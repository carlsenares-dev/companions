// Show mes of one that is at home (engine/acts.js, comeOut): it comes out of the sandcastle first and then does what was asked, also where the door is past the
// end of the floor. On the real runtime (tools/lib/live.mjs): node --test tools/show-home.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live } from './lib/live.mjs';

// The floor ends where the castle begins (engine/world.js).
const HOME = { x: 1480, doorX: 1530, scale: 3 };
for (const [key, does, ids] of [['nap', me => me.sleeping, ['bit', 'ghost']], ['think', me => me.think, ['duck', 'cat']]]) for (const id of ids) test(`${id} is at home and asked for "${key}": it comes out and does that`, async () => {
  const world = await live([id], { home: HOME, seed: `home ${id}` });
  try {
    const me = world.me(id), asks = key => { const it = { answer: null }; world.runtime.showMe.play(id, key).then(what => { it.answer = what; }); return it; };
    world.place(id, 'floor', 1300);
    const home = asks('home');
    await world.until(() => home.answer, 60000);
    assert.equal(me.atHome, true);
    const it = asks(key);
    await world.until(() => does(me) || it.answer, 60000);
    assert.ok(does(me), `it answered ${JSON.stringify(it.answer)} and did nothing`);
    assert.deepEqual([me.atHome, me.alpha > 0.4, it.answer], [false, true, null]);
    assert.ok(me.x < HOME.x, `out of the castle, at ${me.x}`);
    await world.until(() => it.answer, 120000);
    assert.deepEqual(it.answer, { played: true, reason: null });
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
