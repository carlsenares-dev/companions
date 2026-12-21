// A little robot's parts (Beep): its battery, which runs down while it's awake and fills up on
// the charger (its nap, chargenap.js), shown on the bar of four segments on its front; and its
// wheel, whose spokes turn as it rolls. Both are letters of its drawing drawn as others for now
// (pose.swap, rig.js): the battery's segments 1-4, an empty one as q and the last one red (R) when
// it's low; the wheel's spokes V and the gaps between them v trading places. Not an ability itself.

import { clockNow } from '../clock.js';
import { clamp } from '../core.js';
import { props } from '../stage.js';

const DRAIN = 15 * 60000;        // ms awake, from full to empty
const FILL = 16000;              // ms on the charger, from empty to full
export const LOW = 0.25;         // this low, it goes to charge (lowbattery.js)

const batteries = new WeakMap(); // me -> { level, at, cord }: its battery as it was at `at`, and the cord it charges by

function batteryOf(me) {
  let b = batteries.get(me);
  if (!b) batteries.set(me, (b = { level: 1, at: clockNow(), cord: null }));
  return b;
}

// How full its battery is, 0..1. It charges while its cord is plugged in (on stage: a nap cut
// short takes it away, and it's off the charger again).
export function charge(me, now = clockNow()) {
  const b = batteryOf(me), dt = Math.max(0, now - b.at);
  const level = clamp(b.level + (b.cord ? dt / FILL : -dt / DRAIN), 0, 1);
  if (b.cord && !props.has(b.cord)) Object.assign(b, { level, at: now, cord: null });
  return level;
}

// Plugged in by `cord` (a prop: chargenap.js) from now on, or unplugged (null).
export function plugIn(me, cord) {
  const b = batteryOf(me), now = clockNow();
  b.level = charge(me, now); b.at = now; b.cord = cord;
}

// Its battery run down to `level` at once (asked to show what it does when it's low).
export function runDown(me, level) {
  const b = batteryOf(me);
  b.level = Math.min(charge(me), level); b.at = clockNow();
}

// pose.swap from its parts, so each part changes only its own letters.
function swap(me, part, letters) {
  me.swapParts = { ...me.swapParts, [part]: letters };
  me.pose.swap = Object.assign({}, ...Object.values(me.swapParts));
}

// Its bar shows how full it is: a segment for each quarter, the last one red when it's low. On the
// charger, the segment it's filling blinks.
export function showCharge(me, now = clockNow()) {
  const level = charge(me, now), lit = Math.ceil(level * 4 - 0.001), out = {};
  for (let k = Math.max(1, lit + 1); k <= 4; k++) out[k] = 'q';
  if (lit === 1) out[1] = 'R';
  if (batteryOf(me).cord && level < 1) out[Math.max(1, lit)] = Math.floor(now / 450) % 2 ? 'q' : String(Math.max(1, lit));
  swap(me, 'battery', out);
}

// Its wheel, turned as far as it has rolled (its screen pixels): the spokes and the gaps between
// them trade places every pixel and a half, so they seem to spin.
export function spin(me, rolled) {
  swap(me, 'wheel', Math.floor(rolled / (1.5 * me.s)) % 2 ? { V: 'v', v: 'V' } : {});
}
