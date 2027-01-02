// A bident strike, the lord of the dead's: it turns side-on and raises its bident high, prongs to
// the sky, while sparks of its fire rush into them and they burn. Then it brings it crashing down
// over its head in a great arc, and the two prongs bite into the ground on either side of the pest,
// pinning it there in a burst of fire. Its fire runs down the shaft into the pest, a pillar of it
// roars up, and the pest is gone. It wrenches the bident free.
//
// It needs block arms and a long weapon among its own items (its "grip": Hades's bident, see
// weapons.js); the fire is its outfit's (fire.js).

import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { flurry } from './knockback.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, shove, groundOf } from './weapons.js';
import { fireOf, burning, pillar } from './fire.js';
import { slam } from './warleap.js';

const RAISED = 3.45, STRUCK = 1.25;   // the arm's turn out from hanging (radians, forward): raised high and back, and down in front
const UP = -0.35;                     // the bident at the top: pointing up, leaning back over its head
const LAND = 12;                      // how far ahead of its middle the prongs come down, its pixels

export default {
  label: 'Bident strike',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me);
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    const ground = () => groundOf(mite);
    const tip = () => along(me, fist(me), gripAngle(me), reach);
    // The angle (as if it faced right) from its fist to the ground under the pest.
    const aim = () => {
      const f = fist(me), dx = (mite.x - f.x) * dir, dy = ground() - 0.5 * s - f.y;
      return clamp(Math.atan2(dx, -dy), Math.PI / 2 + 0.1, Math.PI - 0.35);
    };
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    try {
      // Up goes the bident, high over its head, and it sets its feet where the prongs will land.
      p.grip = weapon;
      const a0 = carryAngle(me);
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      miteTo(g, mite, me.x + dir * LAND * s, 700).catch(() => {});
      await shove(g, () => mite.x - dir * LAND * s, 420, easeInOut, t => {
        const k = easeInOut(t);
        holdAt(me, lerp(0, RAISED, k), lerp(a0, UP, k));
        me.rot = -dir * 0.06 * k;
      });
      // Sparks of its fire rush into the prongs, and they burn; its eyes flare.
      p.eyes = dir > 0 ? 'right' : 'left';
      await animate(520, g, t => {
        const q = tip();
        for (let k = 0; k < 2; k++) {
          const a = rand(0, Math.PI * 2), d = rand(6, 10) * s, life = rand(200, 300);
          fx.emit({ kind: 'square', x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d, vx: -Math.cos(a) * d / life * 1000, vy: -Math.sin(a) * d / life * 1000,
            life, size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), fade: 1 });
        }
        if (t > 0.4 && Math.random() < 0.6) fx.emit({ kind: 'square', x: q.x + rand(-2, 2) * s, y: q.y + rand(-1, 1) * s, vy: -rand(6, 12) * s, life: rand(200, 320),
          size: rand(0.4, 0.7), color: pick(fire.slice(0, 2)), shrink: true, fade: 1 });
      });
      fx.star(tip().x, tip().y, 360);
      // Down it comes in a great arc over its head, a streak behind the prongs.
      let last = null, aimed = aim();
      setShape(me, 'side', 'side', dir);
      await animate(170, g, t => {
        const k = t * t;
        aimed = aim();
        holdAt(me, lerp(RAISED, STRUCK, k), lerp(UP, aimed, k));
        me.rot = dir * lerp(-0.06, 0.1, k);
        const q = tip();
        if (last) for (let i = 1; i <= 3; i++) {
          fx.emit({ kind: 'square', x: lerp(last.x, q.x, i / 3), y: lerp(last.y, q.y, i / 3), life: 200, size: 0.55, color: i % 2 ? '#FFFFFF' : fire[1], fade: 0.85 });
        }
        last = q;
      });
      // The prongs bite into the ground either side of it: fire bursts up from both.
      const q = tip(), base = ground(), side = { x: Math.cos(gripAngle(me)) * 2 * s, y: Math.sin(gripAngle(me)) * 2 * s };
      for (const k of [-1, 1]) pillar(me, q.x + k * side.x, base, fire, { w: 0, h: 7, ms: 420 });
      fx.burst(q.x, q.y - s, s, ['#FFFFFF', ...fire.slice(0, 3)], 12, 11, 10, 380);
      fx.star(q.x, q.y - 3 * s, 420);
      slam(me, q.x, base, 0.55, true);
      pulse(me, 'sideSquash');
      flurry(g, mite, 100, 0.5);
      mite.hit = 1;
      // Pinned: its fire runs down the shaft into the pest.
      await animate(420, g, t => {
        me.rot = dir * 0.1 * (1 - 0.3 * t);
        const f = fist(me), a = gripAngle(me), d = (t * 3 % 1) * reach;
        const r = along(me, f, a, d);
        fx.emit({ kind: 'square', x: r.x, y: r.y, life: 160, size: 0.6, color: pick(fire.slice(0, 2)), fade: 1 });
        mite.hit = Math.floor(t * 8) % 2;
      });
      // And it's engulfed.
      pillar(me, mite.x, ground(), fire, { w: 2, h: 13, ms: 700 });
      burning(me, mite.x, ground(), fire, { wide: 4, tall: 3, life: 1400 });
      fx.burst(mite.x, mite.y - 2 * s, s, fire.slice(0, 4), 14, 13, -10, 480);
      mite.hit = 1;
      await wait(140, g);
      killMite(mite);
      await wait(260, g);
      // It wrenches the bident free and stands tall again.
      const out = p.armR;
      await animate(260, g, t => { holdAt(me, lerp(out, 1.5, easeOut(t)), lerp(aimed, Math.PI / 2 - 0.3, easeOut(t))); me.rot = dir * 0.07 * (1 - t); });
      fx.burst(q.x, base, s, ['#E9E2D8', '#CFC6B8'], 6, 6, 20, 300);
      me.rot = 0;
      await animate(300, g, t => holdAt(me, lerp(1.5, 0, easeInOut(t)), lerp(Math.PI / 2 - 0.3, a0, easeInOut(t))));
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
