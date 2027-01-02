// Sharpening its spear on the rim of its shield: it brings the spearhead down across the shield's
// edge and draws it back and forth, sparks flying at every stroke, then holds the spear up to look
// at the edge, and a glint runs up to its tip. It needs its own spear and shield (weapons.js).

import { wait, animate, lerp, rand, pick, easeInOut } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import * as fx from '../particles.js';
import { weaponOf, itemPx, reachOf, gripAngle, wristFor, fist, along } from './weapons.js';

const SPARKS = ['#FFFFFF', '#FFF3B0', '#FFD54A', '#FFA024'];
const STROKES = 5;

export default {
  label: 'Sharpens spear',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    setShape(me, 'normal', 'front');
    await wait(150, g);
    // Where the spear meets the shield: the top of its rim, on the near side.
    const rim = () => { const h = handPoint(me, 'L'); return { x: h.x + 2 * s, y: h.y - 2 * s }; };
    // The spear held so it crosses the rim, from a fist turned `out`.
    const aimAt = out => {
      p.armR = out;
      const f = fist(me), c = rim();
      p.wrist = wristFor(Math.atan2(c.x - f.x, -(c.y - f.y)), out);
    };
    try {
      p.grip = weapon; p.eyes = 'left';
      // Down across the shield's rim.
      await animate(200, g, t => { p.armR = lerp(0, 0.2, t); p.wrist = wristFor(lerp(0, -1.4, easeInOut(t)), p.armR); });
      // Strokes back and forth, sparks flying off the edge.
      for (let k = 0; k < STROKES; k++) {
        await animate(240, g, t => {
          aimAt(lerp(0.05, 0.75, easeInOut(k % 2 ? 1 - t : t)));   // back and forth
          if (Math.random() < 0.7) {
            const c = rim();
            fx.emit({ kind: 'square', x: c.x, y: c.y, vx: rand(-6, 14) * s, vy: -rand(6, 16) * s, g: 60 * s, life: rand(220, 380), size: rand(0.35, 0.6), color: pick(SPARKS), fade: 1 });
          }
        });
        if (k % 2 === 0) fx.star(rim().x, rim().y - s, 240);
      }
      // Up it goes, and it looks at the edge: a glint runs up to the tip.
      p.eyes = 'up';
      const a0 = gripAngle(me), out0 = p.armR;
      await animate(300, g, t => { const k = easeInOut(t); p.armR = lerp(out0, 0.15, k); p.wrist = wristFor(lerp(a0, 0, k), p.armR); });
      const f = fist(me);
      for (let k = 0; k <= 4; k++) {
        const q = along(me, f, 0, reach - 4 + k);
        fx.emit({ kind: 'square', x: q.x, y: q.y, life: 120, size: 0.6, color: '#FFFFFF', fade: 1 });
        await wait(45, g);
      }
      fx.star(along(me, f, 0, reach + 1).x, along(me, f, 0, reach + 1).y, 520);
      await wait(600, g);
      p.eyes = 'center';
      await animate(200, g, t => { p.armR = lerp(0.15, 0, t); });
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
  },
};
