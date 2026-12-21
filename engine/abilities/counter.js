// A counter, as the goddess of strategy fights: she reads the other's attack and turns it back on
// it. Side-on, her shield raised to her eyes, she watches the pest come; a line of light runs
// along the ground from it to her as she reads where it's going. As it comes she meets it with her
// shield, a clang that sends it reeling, and before it can recover her spear darts out over the
// shield's rim and finishes it.
//
// For a companion with a "guard" look in its side view (its shield raised), block arms and a
// spear among its own items (weapons.js).

import { wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, shove, groundOf } from './weapons.js';
import { starlightOf, sparkle } from './starlight.js';

const CLANG = ['#FFFFFF', '#F2F6FF', '#FFE9A8', '#C9D3E0'];
const READY = 0.3, BACK = -0.2, LUNGE = 1.0;     // her arm's turn out from hanging (radians, forward)
const LEVEL = Math.PI / 2 + 0.15;                // the spear levelled, a little down
const FRONT = 6;                                 // her shield's face, this far ahead of her middle (her pixels)

export default {
  label: 'Reads the attack and counters',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon)), light = starlightOf(me);
    setShape(me, 'side', 'side', dir);
    p.variant = 'guard';
    await wait(220, g);
    try {
      // She reads it: her eyes on it, a glint, and a dotted line of light from it to her shield.
      p.eyes = dir > 0 ? 'right' : 'left';
      fx.star(me.x + dir * 4 * s, me.y - 11 * s, 360);
      const from = { x: mite.x, y: groundOf(mite) - s }, to = { x: me.x + dir * (FRONT + 1) * s, y: me.y - s };
      for (let k = 0; k < 6; k++) {
        const t = k / 5;
        fx.emit({ kind: 'square', x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t), life: 900 - k * 60, size: 0.7, color: light[k % 2 ? 3 : 2], fade: 0.95 });
        await wait(45, g);
      }
      // It comes at her, and she meets it with her shield: a step in, a clang, and it reels back.
      await miteTo(g, mite, me.x + dir * (FRONT + 4) * s, 520);
      await wait(80, g);
      await shove(g, me.x + dir * 3 * s, 100, t => t * t, t => { me.rot = dir * 0.1 * t; });
      const at = { x: me.x + dir * FRONT * s, y: me.y - 7 * s };
      fx.burst(at.x, at.y, s, CLANG, 12, 12, 0, 320);
      fx.star(at.x + dir * s, at.y - 2 * s, 360);
      pulse(me, 'sideSquash');
      mite.hit = 1;
      await miteTo(g, mite, mite.x + dir * 7 * s, 160);
      await animate(120, g, t => { me.rot = dir * 0.1 * (1 - t); });
      mite.hit = 0;
      // Her spear darts out over the shield's rim and finishes it.
      p.grip = weapon;
      const a0 = carryAngle(me);
      const aim = () => {
        const f = fist(me), dx = (mite.x - f.x) * dir, dy = groundOf(mite) - 1.5 * s - f.y;
        return clamp(Math.atan2(dx, -dy), Math.PI / 2 - 0.1, Math.PI / 2 + 0.6);
      };
      await animate(140, g, t => holdAt(me, lerp(0, BACK, easeOut(t)), lerp(a0, LEVEL, easeOut(t))));
      const angle = aim();
      await shove(g, me.x + dir * 2 * s, 100, t => t * t, t => { holdAt(me, lerp(BACK, LUNGE, t * t), lerp(LEVEL, angle, t)); });
      const tip = along(me, fist(me), gripAngle(me), reach);
      fx.burst(tip.x, tip.y, s, ['#FFFFFF', light[1], ...mite.colors.slice(0, 2)], 10, 10, 30, 320);
      sparkle(me, tip.x, tip.y - s, 4, 3, light);
      killMite(mite);
      await wait(200, g);
      await animate(260, g, t => holdAt(me, lerp(LUNGE, READY, easeInOut(t)), lerp(angle, LEVEL, t)));
      await animate(220, g, t => holdAt(me, lerp(READY, 0, t), lerp(LEVEL, a0, easeOut(t))));
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', variant: null, eyes: 'center' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
