import test from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../runtime/clock.js';
import { pretendClock } from './live-runtime.mjs';

for (const phase of ['timer', 'frame']) {
  test(`pausing inside a ${phase} saves uncalled work for one frame after resume`, async () => {
    const time = pretendClock(), clock = createClock(time.clock);
    const calls = [];
    const pause = () => { calls.push('pause'); clock.pause(); };
    const later = () => calls.push('timer');
    const frame = () => calls.push('frame');
    if (phase === 'timer') {
      clock.later(pause, 100);
      clock.later(later, 100);
    } else {
      clock.frame(pause);
    }
    clock.frame(frame);
    clock.resume();
    await time.step(1, 200);
    assert.deepEqual(calls, ['pause']);
    await time.step(1, 200);
    assert.deepEqual(calls, ['pause']);
    clock.resume();
    await time.step(2);
    assert.deepEqual(calls, phase === 'timer' ? ['pause', 'timer', 'frame'] : ['pause', 'frame']);
  });
}
