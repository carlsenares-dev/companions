// A little water for a paper boat: a strip of waves under it, just as wide as it needs, that goes
// along with it (Origami sailing, and playing on the spot). Not an ability itself.

import { env, clamp } from '../core.js';
import { props } from '../stage.js';
import { wet } from './water.js';

// The water's colors, foam to deep (its paper's letters would make it red).
export const SEA = ['#F2FFFF', '#A6EAF6', '#3FB9E2', '#1C77BA', '#0E3E78'];
const HALF = 12;                 // how far the water reaches either side of the boat, its pixels

// The water under `me`, in front of its hull. `level` 0..1: how much of it there is.
export function wavesProp(me) {
  const sea = { kind: 'paperwaves', owner: me, level: 0, drawFront(now) {
    const s = me.s, ctx = env.ctx, X = Math.round(me.x - s / 2), Y = Math.round(me.y), reach = Math.round(HALF * sea.level);
    for (let c = -reach; c <= reach; c++) {
      const edge = reach - Math.abs(c), tall = clamp(edge + 1, 0, 3);
      const top = -Math.min(tall, 2 + Math.round(0.8 * Math.sin(c * 0.75 - now / 170)));
      for (let r = top; r < 0; r++) {
        ctx.fillStyle = wet(SEA, c, r, now, r === top ? 0.6 : r === -1 ? 2.7 : 2);
        ctx.fillRect(X + c * s, Y + r * s, s, s);
      }
    }
  } };
  props.add(sea);
  return sea;
}

// How a boat rides them: its tilt, and how far it's lifted (its pixels).
export const riding = now => ({ rot: 0.09 * Math.sin(now / 330), lift: 1 + 0.8 * Math.sin(now / 330 + 1.2) });
