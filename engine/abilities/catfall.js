// Landing on her feet, as cats always do (Bastet): no parachute for a cat goddess. Stepping off an
// edge she peers down, crouches, and drops off it stretched out, paws reaching for the ground;
// dropped (picked up and let go, or the window under her gone) she twists round in the air, the
// way a falling cat rights itself, and either way she lands soft on all four paws with a little
// puff of golden dust, and a flick of her tail as if she'd meant it all along.
//
// It's only a way down ("down": true), so it also catches her whenever she falls; asked to go up,
// she takes the general way up she uses most, or jumps.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, easeInOut } from '../core.js';
import { spotPoint, setShape, resetPose } from '../companion.js';
import { upInstead } from '../travel.js';
import { strike, onFeet } from './catposes.js';
import { goldDust } from './sunlight.js';

const G = 300;                   // gravity, in her pixels per second squared (a dropped companion's)
const UP = 22;                   // the little spring off an edge, her pixels per second upward

export default {
  label: 'Lands on feet',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    const s = me.s, dir = Math.sign(end.x - me.x) || me.face || 1, dropped = !from;
    resetPose(me);                                              // (dropped: it was kicking)
    if (!dropped) {
      // She peers down over the edge and crouches.
      onFeet(me, dir);
      p.eyes = 'down';
      await wait(300, g);
      me.target = { ...me.shapes.side, leg: Math.max(1, me.shapes.side.leg - 2), view: 'side', face: dir };
      await wait(220, g);
      p.eyes = 'center';
    }
    // Off and down, stretched out; dropped, she starts the wrong way up and rights herself.
    strike(me, 'leap', dir);
    me.rotAround = 'center';
    const x0 = me.x, y0 = me.y, h = end.y - y0, v0 = dropped ? 0 : UP * s;
    const T = (v0 + Math.sqrt(v0 * v0 + 2 * G * s * h)) / (G * s), t0 = clockNow();
    const flip = dropped ? -dir * Math.PI : 0;
    try {
      for (;;) {
        await tick(g);
        const t = Math.min(T, (clockNow() - t0) / 1000), u = t / T;
        end = spotPoint(me, spot) || end;
        me.x = x0 + (end.x - x0) * easeInOut(clamp(u, 0, 1));
        me.y = Math.min(end.y, y0 - v0 * t + 0.5 * G * s * t * t);
        // Righting herself in the first half of the fall; then nose down a little, paws reaching.
        me.rot = dropped && u < 0.5 ? flip * (1 - easeInOut(u / 0.5)) : dir * 0.35 * clamp((u - 0.4) / 0.6, 0, 1) * (1 - clamp((u - 0.85) / 0.15, 0, 1));
        if (t >= T) break;
      }
    } finally { me.rot = 0; me.rotAround = 'feet'; }
    me.x = end.x; me.y = end.y;
    onFeet(me, dir);
    me.shape = { ...me.shapes.sideSquash };
    goldDust(me, me.x, me.y, 7);
    // A flick of the tail, as if she'd meant it all along.
    try { await animate(300, g, t => { p.tail = 0.4 * Math.sin(t * Math.PI * 2); }); } finally { p.tail = 0; }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
