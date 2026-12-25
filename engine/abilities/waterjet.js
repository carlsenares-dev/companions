// A jet of water, the sea god's: it turns side-on and levels its trident at the pest, and the sea
// gathers at the prongs, drops rushing in from all round into a swelling ball of water. Then the
// ball bursts into a jet, a roaring beam of water with foam down its middle, that blasts into the
// pest and drives it back along the ground in a fountain of spray, and it braces against the push.
// The jet runs dry, the prongs dripping.
//
// It needs block arms and a trident (or a spear) among its own items (weapons.js); the water takes
// its outfit's colors (water.js).

import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, shove, groundOf } from './weapons.js';
import { waterOf, splash, drops, orb, stream } from './water.js';

const OUT = 1.2;                 // the arm held out (radians out from hanging, forward)

export default {
  label: 'A jet of water',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, water = waterOf(me);
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    const hold = (out, angle) => holdAt(me, out, angle);
    const tip = () => along(me, fist(me), gripAngle(me), reach + 1);
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground() - s, mite.y - 1.5 * s) });
    // The trident's angle (as if it faced right) that points it at the pest, from the fist.
    const aim = () => { const f = fist(me), q = target(); return clamp(Math.atan2((q.x - f.x) * dir, -(q.y - f.y)), Math.PI / 2 - 0.5, Math.PI / 2 + 0.7); };
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    let ball = null, jet = null;
    try {
      // A bound back, for room, and the trident levelled at it.
      p.grip = weapon; p.eyes = dir > 0 ? 'right' : 'left';
      const a0 = carryAngle(me);
      await shove(g, me.x - dir * 9 * s, 360, easeInOut, t => { me.jump = Math.sin(Math.PI * t) * 3 * s; });
      me.jump = 0;
      await animate(320, g, t => { const k = easeInOut(t); hold(lerp(0, OUT, k), lerp(a0, aim(), k)); });
      // The sea gathers at the prongs: drops rush in and a ball of water swells there.
      ball = orb(me, tip, water);
      await animate(900, g, t => {
        hold(OUT, aim());
        ball.r = lerp(0.5, 3.2, easeOut(t));
        me.rot = -dir * 0.04 * t;
        if (Math.random() < 0.9) {
          const q = tip(), a = rand(0, Math.PI * 2), d = rand(8, 13) * s, life = rand(220, 320);
          fx.emit({ kind: 'square', x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d, vx: -Math.cos(a) * d / life * 1000, vy: -Math.sin(a) * d / life * 1000,
            life, size: rand(0.45, 0.7), color: pick(water.slice(0, 3)), fade: 1 });
        }
      });
      // It bursts into a jet that races out to the pest.
      props.delete(ball); ball = null;
      const from = tip();
      fx.burst(from.x, from.y, s, [water[0], water[0], water[1]], 10, 10, 0, 260);
      const path = t => { const a = tip(), b = target(); return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }; };
      jet = stream(me, path, water, { w: 3.4, front: true, bright: true });
      await animate(140, g, t => { jet.to = t; hold(OUT, aim()); });
      // It strikes: the pest is blasted back in a fountain of spray, and it braces against the push.
      mite.hit = 1;
      const pushed = miteTo(g, mite, mite.x + dir * 16 * s, 700);
      pushed.catch(() => {});
      const brace = shove(g, me.x - dir * 2 * s, 650, easeOut, () => {});
      brace.catch(() => {});
      await animate(760, g, t => {
        hold(OUT - 0.08 * Math.sin(t * 40) * (1 - t), aim());
        me.rot = -dir * (0.04 + 0.04 * Math.sin(Math.PI * Math.min(1, t * 3)));
        const q = target();
        if (Math.random() < 0.8) drops(me, q.x - dir * s, q.y, water, { n: 2, speed: 26, up: 0.6 });
        if (Math.random() < 0.3) fx.emit({ kind: 'square', x: q.x, y: q.y, vx: dir * rand(10, 20) * s, vy: -rand(4, 14) * s, g: 50 * s, life: 360, size: 0.6, color: pick(mite.colors), shrink: true, fade: 1 });
      });
      await Promise.all([pushed, brace]);
      const q = target();
      splash(me, q.x, ground(), water, 1.4);
      fx.star(q.x, q.y - 2 * s, 380);
      killMite(mite);
      // The jet runs dry: it breaks off from the prongs and the last of it flies on.
      await animate(220, g, t => { jet.from = t; me.rot = -dir * 0.04 * (1 - t); });
      props.delete(jet); jet = null;
      const d = tip();
      for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: d.x + rand(-1, 1) * s, y: d.y + s, vy: rand(4, 10) * s, g: 60 * s, life: 420 + k * 120, size: 0.55, color: water[1], fade: 1 });
      await wait(240, g);
      await animate(280, g, t => hold(lerp(OUT, 0, easeInOut(t)), lerp(aim(), a0, easeInOut(t))));
    } finally {
      for (const q of [ball, jet]) if (q) props.delete(q);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
