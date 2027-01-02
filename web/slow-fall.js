// Somebody falls more slowly than any other fall takes, and paddles meanwhile (Companions.ours.fallSlowly). Few pages want that, so it
// comes with made.js, and the engine only asks whoever has one of these (me.slowly) how far on it is (engine/travel.js: drop).
import { clockNow } from '../engine/clock.js';
import { clamp } from '../engine/core.js';

// `times`: that many times as long, from now on and in the air, too, where it goes on at the new pace from where it is. null: as ever.
export function fallSlowly(me, times) {
  if (me.slowly) me.slowly.times = times ?? 1; else if (times > 1) me.slowly = createSlowly(me, times);
}

function createSlowly(me, times) {
  const since = clockNow();
  let fall = null, begun = 0, slow = 1, from = 0, paddles = false;
  return {
    times,
    // So many ms of a fall that began at t0 are over.
    ms(t0) {
      const now = clockNow();
      // (One that was under way already when it was slowed down has been as fast as any until now.)
      if (fall !== t0) { fall = begun = t0; slow = since > t0 ? 1 : this.times; from = me.x; paddles = false; }
      if (this.times !== slow) { begun = now - (now - begun) * this.times / slow; slow = this.times; }
      return (now - begun) / slow;
    },
    // How it looks, with `left` s to go. 0: its feet are there.
    shows(left) {
      if (!(paddles ||= slow > 1)) return;
      if (left > 0) paddle(me, clockNow() / 170 + from, clamp(left / 0.2, 0, 1)); else Object.assign(me, { rot: 0, rotAround: 'feet' });
    },
  };
}

// `at`: how far on it is with that (radians). `k`: how much of it, from 1 to 0, when it is upright.
function paddle(me, at, k) {
  const swing = Math.sin(at) * k, isBlock = me.design.body.arms?.style === 'block', arm = way => (isBlock ? 2.4 + 0.5 * way * swing : way * swing > 0.3 ? 'side' : 'up');
  Object.assign(me, { rotAround: 'center', rot: 0.12 * Math.sin(at / 2) * k });
  Object.assign(me.pose, { armL: arm(1), armR: arm(-1) });
}
