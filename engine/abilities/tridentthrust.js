// A thrust of the trident, the sea god's: it turns side-on to the pest and brandishes its trident,
// swinging it round in a full circle with spray flying off the prongs, levels it at the pest and
// lets it come. Then it draws back and drives it forward with a step into it, and a jet of water
// shoots from each of the three prongs: the first thrust knocks the pest back in a burst of spray,
// the second finishes it in a splash.
//
// It needs block arms and a trident (or a spear) among its own items (weapons.js); the water takes
// its outfit's colors (water.js).

import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, shove } from './weapons.js';
import { waterOf, prongs, splash, drops } from './water.js';

const READY = 0.35, BACK = -0.25, LUNGE = 0.95;   // the arm's turn out from hanging (radians, forward)
const LEVEL = Math.PI / 2 + 0.18;                 // the trident at the ready: pointing forward, a little down

// A jet of water from each prong, shooting on along `angle`.
function jets(me, tips, angle, water) {
  const s = me.s, vx = Math.sin(angle), vy = -Math.cos(angle);
  for (const p of tips) for (let i = 0; i < 5; i++) {
    fx.emit({ kind: 'square', x: p.x + vx * i * 0.8 * s, y: p.y + vy * i * 0.8 * s, vx: vx * rand(26, 40) * s, vy: vy * rand(26, 40) * s + rand(-3, 3) * s,
      g: 20 * s, life: rand(170, 260), size: rand(0.45, 0.7), color: i < 2 ? water[0] : pick([water[1], water[2]]), shrink: true, fade: 1 });
  }
}

export default {
  label: 'Thrusts its trident',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, water = waterOf(me);
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    const hold = (out, angle) => holdAt(me, out, angle);
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    // The trident's angle (as if it faced right) that points it at the pest's middle, from the fist.
    const aim = () => {
      const f = fist(me), dx = (mite.x - f.x) * dir, dy = mite.y - 1.5 * s - f.y;
      return clamp(Math.atan2(dx, -dy), Math.PI / 2 - 0.15, Math.PI / 2 + 0.6);
    };
    try {
      p.grip = weapon;
      const a0 = carryAngle(me);
      // Brandished: swung round once in a full circle, spray flying off the prongs.
      await animate(620, g, t => {
        const k = easeInOut(t);
        hold(lerp(0, 0.7, Math.sin(Math.PI * k)), a0 + k * Math.PI * 2);
        me.rot = -dir * 0.04 * Math.sin(Math.PI * k);
        if (Math.random() < 0.8) {
          const q = along(me, fist(me), gripAngle(me), reach);
          fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-6, 6) * s, vy: rand(-8, 2) * s, g: 50 * s, life: rand(260, 420), size: rand(0.4, 0.65), color: pick(water.slice(0, 3)), fade: 1 });
        }
      });
      // Down it comes, level and pointing at the pest, and the pest comes at it.
      await animate(240, g, t => hold(lerp(0, READY, easeOut(t)), lerp(a0, LEVEL, easeOut(t))));
      await miteTo(g, mite, me.x + dir * (reach + 3) * s, 600);
      for (let k = 0; k < 2 && mite.alive; k++) {
        // Drawn back, leaning into the back foot...
        const angle = aim();
        await animate(220, g, t => { hold(lerp(READY, BACK, easeOut(t)), angle); me.rot = -dir * 0.05 * easeOut(t); });
        await wait(100, g);
        // ...and driven forward with a step into it, the jets shooting from the prongs.
        await shove(g, me.x + dir * 2.5 * s, 110, t => t * t, t => {
          hold(lerp(BACK, LUNGE, t * t), angle);
          me.rot = dir * lerp(-0.05, 0.08, t * t);
        });
        const a = gripAngle(me), tips = prongs(me, fist(me), a, reach);
        jets(me, tips, a, water);
        mite.hit = 1;
        if (k === 0) {
          fx.burst(tips[1].x, tips[1].y, s, [water[0], water[0], water[1], ...mite.colors.slice(0, 2)], 10, 10, 20, 320);
          drops(me, tips[1].x, tips[1].y, water, { n: 6, speed: 18 });
          await miteTo(g, mite, mite.x + dir * 6 * s, 170);                 // knocked back
          mite.hit = 0;
          await animate(260, g, t => { hold(lerp(LUNGE, READY, easeInOut(t)), angle); me.rot = dir * 0.08 * (1 - t); });
          await miteTo(g, mite, me.x + dir * (reach + 3) * s, 320);        // and it comes back for more
        } else {
          splash(me, tips[1].x, tips[1].y + 2 * s, water, 1.4);
          fx.burst(tips[1].x, tips[1].y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 9, 20, 300);
          fx.star(tips[1].x, tips[1].y - s, 320);
          await wait(140, g);
          killMite(mite);
          await animate(320, g, t => { hold(lerp(LUNGE, READY, easeInOut(t)), angle); me.rot = dir * 0.08 * (1 - t); });
        }
      }
      // The trident back up, as it carries it.
      await animate(260, g, t => hold(lerp(READY, 0, t), lerp(LEVEL, a0, easeOut(t))));
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
