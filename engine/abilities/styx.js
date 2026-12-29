// The River Styx flowing through the air, the lord of the dead's way across: it raises its bident
// and dark water wells up out of the ground at its feet and pours away in a long arc through the
// air to where it's going. Charon's boat rises out of the river beside it; it steps aboard, and the
// ferryman poles it along the river, up and over and down, while it stands tall at the prow. At
// the far end it steps off, the boat sinks back into the water, and the river drains away.
//
// The river, the boat and Charon are charon.js's.

import { clockNow } from '../clock.js';
import { clamp, lerp, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { hopTo, baseOf } from '../travel.js';
import { props } from '../stage.js';
import { riverProp, boatProp, onRiver, splash, curveLength } from './charon.js';
import { shadowPool, hurried } from './souls.js';

const SPEED = 44;                // how fast the boat goes, its pixels per second

export default {
  label: 'River Styx',
  size: 'big',
  async travel(spot, g0, from) {
    const g = hurried(g0, 0.4), me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, dir = Math.sign(end.x - me.x) || 1, start = { x: me.x + dir * 6 * s, y: me.y };
    // The river: from the ground at its feet up in a long arc through the air, down to the spot.
    const goal = () => { end = spotPoint(me, spot) || end; return { x: end.x - dir * 4 * s, y: end.y }; };
    const curve = () => {
      // Bent at its middle, so it climbs or falls no steeper than it must, humping a little; for a
      // steep climb or drop it surges straight up (or pours straight down) first, then over.
      const b = goal(), dx = Math.abs(b.x - start.x), dy = b.y - start.y, lift = clamp(dx * 0.12, 8 * s, 20 * s), mid = lerp(start.x, b.x, 0.5);
      if (Math.abs(dy) > dx * 0.8) {
        const top = Math.min(start.y, b.y) - lift;
        return dy < 0 ? [start, { x: start.x, y: top }, { x: lerp(start.x, b.x, 0.4), y: top }, b] : [start, { x: lerp(start.x, b.x, 0.6), y: top }, { x: b.x, y: top }, b];
      }
      return [start, { x: mid, y: start.y - lift }, { x: mid, y: b.y - lift }, b];
    };
    const pools = [shadowPool(me, start.x, start.y, { ledge: from || null })];   // (from: the surface it sets off from)
    const river = riverProp(me, s, curve);
    let boat = null;
    try {
      // Up goes the bident, and the Styx wells up and pours away through the air.
      setShape(me, 'normal', 'front');
      p.armR = 'up'; p.eyes = dir > 0 ? 'right' : 'left';
      await animate(380, g, t => { pools[0].w = 6 * easeOut(t); });
      splash(s, start.x, start.y, 10);
      await animate(clamp(curveLength(curve()) / (120 * s), 0.6, 1.4) * 1000, g, t => { river.to = easeInOut(t); });
      const b = goal();
      pools.push(shadowPool(me, b.x, b.y, { ledge: baseOf(spot) }));
      splash(s, b.x, b.y, 10);
      animate(300, g, t => { pools[1].w = 6 * easeOut(t); }).catch(() => {});
      p.armR = 'side';
      // Charon's boat rises out of the water beside it.
      boat = boatProp(me, start.x, start.y, dir);
      await animate(500, g, t => { onRiver(boat, curve(), 0.04, s); boat.y += (1 - t) * 6 * s; boat.alpha = t; });
      // Aboard, at the prow, and along the river.
      setShape(me, 'side', 'side', dir);
      const seat = () => boat.at(6, -1);
      await hopTo(seat, g);
      setShape(me, 'side', 'side', dir);
      me.moving = true;
      const len = curveLength(curve());
      await animate(clamp(len / (SPEED * s), 1.8, 4.2) * 1000, g, t => {
        onRiver(boat, curve(), lerp(0.04, 0.93, easeInOut(t)), s);
        const q = seat(); me.x = q.x; me.y = q.y; me.rot = boat.angle;
        p.tail = 0.5 + Math.sin(clockNow() / 160) * 0.12;
      });
      me.rot = 0; p.tail = 0;
      // Off at the far end; the boat sinks back into the river, and the river drains away.
      await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
      boat.poling = false;
      const bx = boat.x, by = boat.y;
      await animate(500, g, t => { boat.y = by + t * 6 * s; boat.x = bx; boat.alpha = 1 - t; });
      props.delete(boat); boat = null;
      animate(400, g, t => { pools[0].w = 6 * (1 - t); }).catch(() => {});
      await animate(700, g, t => { river.from = easeInOut(t); });
      await animate(350, g, t => { pools[1].w = 6 * (1 - t); });
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      pulse(me, 'stretch');
      await wait(200, g);
    } finally {
      for (const prop of [river, boat, ...pools]) if (prop) props.delete(prop);
      me.rot = 0; p.tail = 0;
    }
  },
};
