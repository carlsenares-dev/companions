// Wagging a tail, like a happy dog (sitdown.js, heel.js). It needs a "tail" in the design's side view.

import { animate } from '../core.js';

// Wags its tail for ms, `size` radians each way, four times a second.
export async function wag(g, ms = 1600, size = 0.45) {
  const p = g.me.pose;
  try { await animate(ms, g, t => { p.tail = size * Math.sin(t * ms / 1000 * 2 * Math.PI * 4); }); } finally { p.tail = 0; }
}
