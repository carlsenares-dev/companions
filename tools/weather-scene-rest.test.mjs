// A snowman that two built on a page (engine/weather/scene.js) costs nothing once it stands there: no frame is asked for because of it, and each one there is anyway puts the same pictures in the same place.
//   node --test tools/weather-scene-rest.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { design, watch } from './lib/rest-watch.mjs';
import { clockNow, later } from '../engine/clock.js';
import { discoverLedges } from '../engine/world.js';

const { build, standing } = await import('../engine/weather/scene.js');
const LOOKS = 8000, SECONDS = 30, isIts = one => one.layer === -0.5;
const waits = ms => new Promise(done => { later(done, ms); });

test('while it stands there no frame is asked for because of it, and none of it changes, for thirty seconds', async () => {
  let from = Infinity, answer = null;
  const script = still => async runtime => {
    const { frog, fox } = runtime.inspect.all, ledge = discoverLedges().find(one => one.id === 'top'), at = ledge.geom();
    const scene = build({ who: [frog, fox], ledge, x: 600, foot: () => ({ x: 600, y: at.y }), size: 'tiny', still, run: runtime.commands.runGroup });
    answer = await scene.built;
    // (It looks at who built it for a moment.)
    await waits(LOOKS);
    from = clockNow();
    await waits(SECONDS * 1000);
    scene.ends();
  };
  for (const still of [false, true]) {
    from = Infinity;
    const { frames, errors } = await watch({ designs: { frog: design('frog'), fox: design('fox') }, awake: ['frog', 'fox'], seconds: 90, script: script(still) });
    assert.deepEqual(errors.map(String), []);
    assert.equal(answer, true); assert.equal(standing(), null);
    if (!still) assert.ok(frames.filter(({ t, why, parts }) => t < from && why === 'props' && [...parts.keys()].some(isIts)).length > 100, 'while they build there is something to see, and it asks for its frames');
    const rest = frames.filter(({ t, props }) => t > from && props.some(isIts)), asked = rest.filter(({ why }) => why === 'props'), changed = rest.filter(({ parts }) => [...parts.keys()].some(isIts));
    assert.ok(rest.length > 3 * (SECONDS - 2) && rest.at(-1).t - rest[0].t > (SECONDS - 2) * 1000, `${rest.length} frames`);
    assert.equal(asked.length, 0, `asked for ${asked.length} of ${rest.length} frames`);
    assert.equal(changed.length, 0, `looked another in ${changed.length} of ${rest.length}`);
    assert.ok(rest.length < 12 * SECONDS, `${rest.length} frames`);      // (what the two do who stand there: they blink and look about)
  }
});
