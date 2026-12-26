// Sliding along, the way a full mug does on a counter (Mocha): side-on, one smooth push after another,
// each slowing down before the next, tipping back a hair as it sets off and forward as it slows, the
// coffee slopping up and dropping back in. At the end of a slide it takes a moment to settle. It
// spills nothing, mostly: now and then a drop goes over the rim and leaves a stain that dries up.
// Its small jumps are a firm thing's (pumpkinhop.js), with a splash back into the mug.

import { clockNow, later } from '../clock.js';
import { tick, wait, animate, chance, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import pumpkinhop from './pumpkinhop.js';
import { brew, brim, hopDrop } from './mugparts.js';

const PUSH = 12;                 // its pixels per push
const GLIDE = 720;               // ms per push
const TIP = 0.07;                // how far it tips (radians)
const SPILL = 0.18;              // how often a drop goes over at the end of a slide
const DRIES = 2600;              // ms until its stain has dried up

// A drop over the rim, and the little stain it leaves on the ground.
function spill(me, dir) {
  const s = me.s, at = brim(me), g = 90 * s, color = brew(me)[2], x = at.x + dir * 5 * s, vx = dir * 7 * s, vy = -24 * s;
  const ground = me.y, fall = ground - s / 2 - at.y, ms = 1000 * (-vy + Math.sqrt(vy * vy + 2 * g * fall)) / g;
  fx.emit({ kind: 'square', x, y: at.y, vx, vy, g, life: ms, size: 0.9, color, fade: 1 });
  later(() => fx.emit({ kind: 'sprite', art: [[-1, 0, color], [0, 0, color], [1, 0, color], [3, 0, color]], x: x + vx * ms / 1000, y: ground - s, life: DRIES, scale: s, fade: 0.7 }), ms);
}

export default {
  label: 'Slides along',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    me.rotAround = 'feet';
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const from = dx, step = dir * Math.min(Math.abs(goal - dx), PUSH * me.s), ms = GLIDE / quick * Math.max(0.5, Math.abs(step) / (PUSH * me.s));
        let slopped = false;
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms);
          geo = ledge.geom();
          if (!geo) return false;
          dx = from + step * easeOut(t);
          me.x = geo.x1 + dx; me.y = geo.y;
          me.rot = dir * TIP * (t < 0.35 ? -Math.sin(t / 0.35 * Math.PI) : 0.6 * Math.sin((t - 0.35) / 0.65 * Math.PI));
          if (!slopped && t > 0.3) { slopped = true; hopDrop(me, dir, 3); }
          if (t >= 1) break;
        }
      }
      // It stops; the coffee doesn't, quite.
      hopDrop(me, dir, 5);
      if (chance(SPILL)) spill(me, dir);
      await animate(320, g, t => { me.rot = dir * TIP * Math.sin(t * Math.PI * 3) * (1 - t); });
    } finally {
      me.rot = 0;
      p.eyes = 'center';
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
  async hop(target, g, toScale) {
    const ok = await pumpkinhop.hop(target, g, toScale);
    if (ok) hopDrop(g.me, 0, 6);
    return ok;
  },
};
