// Somebody who comes just as a window opens, moves or closes: the place is chosen by what there is now, not by the windows
// of the frame before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';

const pane = (id, z, x1, x2, y) => ({ id: `${id}:top`, ownerId: id, z, kind: 'edge', x1, x2, y, weight: 1 });
const box = (id, z, l, t, r, b) => ({ id, z, l, t, r, b });
const HERE = pane('here', 1, 300, 700, 400), HERE_BOX = box('here', 1, 300, 400, 700, 700);

test('one comes onto a window that was free only a moment ago, and not under one that has just come', async () => {
  const live = await startLive({ designs: { bit: design('bit') }, surfaces: [], options: { companions: [], startOn: 'surfaces', gatherings: 'never' } });
  try {
    const me = live.all.bit, comes = async what => {
      await live.step(3);
      Object.assign(live.screen, what);
      live.runtime.setOnScreen('bit', true);
      const { ledge } = me.anchor;
      live.runtime.setOnScreen('bit', false);
      return ledge.id;
    };
    // A window lay over all of it, and has just closed: the edge below is free.
    live.screen.occluders = [HERE_BOX, box('over', 5, 0, 0, 1200, 790)];
    live.screen.surfaces = [HERE];
    assert.equal(await comes({ occluders: [HERE_BOX] }), 'here:top');
    // One has just opened over it: nobody comes under that.
    assert.equal(await comes({ occluders: [HERE_BOX, box('over', 5, 0, 0, 1200, 790)] }), 'floor');
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
});
