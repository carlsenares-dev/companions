// What a companion was drawn with (me.rig) is kept for the frames to come (engine/companion.js), so nobody may change anything in it. Here moves are
// played with everybody's drawing frozen (lib/live.mjs), where a change is an error: above all the moves that look into a drawing, their own one or a friend's.
//   node --test tools/kept-drawings-played.test.mjs                    what some companions have for themselves
//   KEPT=all node --test tools/kept-drawings-played.test.mjs           all that Show me knows of everyone (long)
//   KEPT=bee,ghost node --test tools/kept-drawings-played.test.mjs     all of these
import test from 'node:test';
import assert from 'node:assert/strict';
import { ids, live } from './lib/live.mjs';

const KEPT = process.env.KEPT || '', asked = KEPT === 'all' ? ids : ids.filter(id => KEPT.split(',').includes(id));
// Whose moves copy drawings, take them apart, paint over them, put something on them or bite into them.
const some = ['discord', 'goldfish', 'corner', 'gingerbread', 'cursor', 'glyph', 'floppy', 'paint', 'usb', 'explorer', 'hannah', 'mail', 'leprechaun', 'vscode', 'nota-bot', 'cthulhu',
  'robot', 'midas', 'ferris', 'cactus', 'jack-o-lantern', 'clippy', 'octopus', 'firefox', 'axolotl', 'spider'];
const COMMON = /^(near|far|jetpack|hook|wormhole|skywindows|parachute|lounge|lean|text|sunglasses|chair|think|pests:glitch|pointer|party\.|basketball\.|fight\.|dance\.)/;
const LONGEST = 5 * 60000;    // ms after which a move is given up

for (const id of asked.length ? asked : some) test(`${id} plays, and nobody's drawing is changed`, async () => {
  const friend = id === 'clawd' ? 'bit' : 'clawd', world = await live([id, friend], { seed: `kept ${id}`, options: { gatherings: 'never' } });
  let kept = 0, frames = 0, last = null;
  world.runtime.on('frame', () => { const { rig } = world.me(id); frames++; if (rig && rig === last) kept++; last = rig; });
  try {
    await world.play(500);
    for (const { key } of world.runtime.showMe.list(id)) {
      if (!asked.length && COMMON.test(key)) continue;
      let over = null;
      world.runtime.showMe.play(id, key).then(result => { over = result; }, error => { over = { reason: error.message }; });
      await world.until(() => over, LONGEST);
      await world.play(200);
      assert.deepEqual(world.errors.map(e => e.stack), [], key);
      assert.notEqual(over.reason, 'failed', key);
    }
    assert.ok(Object.isFrozen(world.me(id).rig.px[0]));
    assert.ok(kept > frames / 10, `only ${kept} of ${frames} drawings were kept`);
  } finally { await world.close(); }
});
