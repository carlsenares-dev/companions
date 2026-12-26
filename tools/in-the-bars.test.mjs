// RGB's eyes stay in their three bars wherever it looks: at something, or after the pointer.
//   node --test tools/in-the-bars.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, loadAbilities } from './lib/pretend-stage.mjs';

const { rigOf, resetPose } = await import('../engine/companion.js');
const rgb = JSON.parse(readFileSync(new URL('../companions/rgb/design.json', import.meta.url), 'utf8'));
await loadAbilities({ rgb });

// The squares it's drawn on, and those on its eyes' rows that a bar has none of: the gaps.
const squares = me => new Set(rigOf(me, 0).px.map(([c, r]) => `${c},${r}`));
const beside = (me, still) => [...squares(me)].filter(at => !still.has(at));

test('looking aside, no eye leaves its bar, in any size it is squashed or stretched to', () => {
  const stage = makeStage({ s: 3, w: 400, h: 200, seed: 'rgb' }), me = stage.add(rgb, 'floor', 200);
  try {
    for (const shape of ['normal', 'squash', 'stretch', 'tall']) {
      me.shape = { ...me.shapes[shape] };
      const still = squares(me);
      for (const way of ['left', 'right']) {
        me.pose.eyes = way; assert.deepEqual(beside(me, still), [], `${shape}: it looks ${way}`);
        me.pose.eyes = 'center'; me.gaze = way; assert.deepEqual(beside(me, still), [], `${shape}: it watches the pointer, ${way}`);
        me.gaze = null;
      }
    }
    // It's still told apart from looking ahead where it can be, and everything else is as it was set.
    me.shape = { ...me.shapes.normal };
    const eyes = () => rigOf(me, 0).px.filter(([, , tag]) => tag === 'E').map(([c, r]) => `${c},${r}`).join(' '), ahead = eyes();
    for (const way of ['right', 'up', 'down', 'wide', 'closed']) { me.pose.eyes = way; assert.equal(me.pose.eyes, way); assert.notEqual(eyes(), ahead, way); }
    resetPose(me); me.pose.eyes = 'left';
    assert.deepEqual([eyes(), me.pose.eyes], [ahead, 'center']);
    me.view = 'side';
    assert.equal(me.pose.eyes, 'left', 'from the side its eyes have room on both sides');
  } finally { stage.done(); }
});
