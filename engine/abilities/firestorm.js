// Fire from above, a war god's: it crouches with its spear held high while flames creep up the
// shaft, then leaps high into the air and hangs there, its cape streaming. It points the spear
// down at the pest, sparks rush into its tip and a ball of fire swells there, and it rains fire:
// flaming bolts shoot from the tip one after another and burst around the pest, setting the
// ground alight, and the last and biggest strikes the pest itself in a pillar of fire. Then it
// drops back down with a crash.
//
// It needs block arms and a spear among its own items (weapons.js). The fire takes its outfit's
// colors (fire.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, drawTurned, groundOf, onSurfaceOf } from './weapons.js';
import { fireOf, ballPx, boltPx, burning, pillar } from './fire.js';
import { slam } from './warleap.js';

const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];
const HIGH = 26;                                   // how high it leaps, its pixels (less under the top of the screen)
const SPREAD = [-8, 6, -4, 9, -1, 4, -6];          // where the first bolts land around the pest, its pixels; the last hits it (in a duel only the last few of them come before it)
const UP = 2.9;                                    // the arm raised high (radians out from hanging, forward)

export default {
  label: 'Fire rain',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon)), fire = fireOf(me);
    const hold = (out, angle) => holdAt(me, out, angle);
    const tip = () => along(me, fist(me), gripAngle(me), reach + 1);
    // Where it aims: the pest's middle (the ground under it at most), and the ground near it.
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
    const nearby = off => ({ x: onSurfaceOf(mite, mite.x + off, s), y: ground() });
    setShape(me, 'side', 'side', dir);
    await wait(duel ? 80 : 180, g);
    let ball = null, r = 0;
    try {
      // Down into a crouch, the spear raised high, and flames creep up the shaft to its tip.
      p.grip = weapon;
      const a0 = carryAngle(me);
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      p.legs = 'spread';
      await animate(duel ? 300 : 720, g, t => {
        const k = easeInOut(Math.min(1, t * 1.6));
        hold(lerp(0, UP, k), lerp(a0, 0, k));
        me.rot = -dir * 0.05 * k;
        if (t > 0.3 && Math.random() < 0.85) {
          const q = along(me, fist(me), gripAngle(me), reach * rand(0.15, (t - 0.3) / 0.7));
          fx.emit({ kind: 'square', x: q.x + rand(-0.6, 0.6) * s, y: q.y, vx: rand(-2, 2) * s, vy: -rand(4, 10) * s, life: rand(180, 320), size: rand(0.35, 0.6), color: pick(fire.slice(0, 4)), shrink: true, fade: 0.9 });
        }
      });
      // The ball of fire on its tip (from now on), in a glow.
      ball = { kind: 'fireball', owner: me, alpha: 1, drawFront: now => {
        if (r < 0.3) return;
        const q = tip(), ctx = env.ctx, alpha = ctx.globalAlpha;
        ctx.globalAlpha = alpha * 0.35;
        blit(ballPx(r + 1.6, fire, now).map(([c, k]) => [c, k, fire[2]]), q.x - s / 2, q.y - s / 2, s, now, null);
        ctx.globalAlpha = alpha;
        blit(ballPx(r, fire, now), q.x - s / 2, q.y - s / 2, s, now, null);
      } };
      props.add(ball);
      // Up: a mighty spring, high into the air, the cape streaming.
      const high = clamp((me.bbox ? me.bbox.t : me.y - 24 * s) - 3 * s, 8 * s, HIGH * s);
      pulse(me, 'stretch');
      setShape(me, 'side', 'side', dir);
      Object.assign(p, { legs: 'walk', stride: 1.2 });
      fx.burst(me.x, me.y, s, DUST, 12, 10, 20, 460);
      me.moving = true;
      await animate(duel ? 360 : 520, g, t => {
        me.jump = high * easeOut(t);
        p.tail = 0.4 + 0.8 * t;
        me.rot = dir * 0.06 * t;
        r = lerp(0.5, 1.2, t);
      });
      // It hangs there and points the spear down at the pest; sparks rush into the tip and the
      // ball of fire swells.
      const t0 = clockNow(), float = () => { const k = (clockNow() - t0) / 1000; me.jump = high + Math.sin(k * 3.8) * 0.8 * s; p.tail = 1 + Math.sin(k * 5.5) * 0.2; };
      const aim = () => {
        const f = fist(me), q = target(), a = clamp(Math.atan2((q.x - f.x) * dir, -(q.y - f.y)), Math.PI / 2 - 0.2, Math.PI - 0.05);
        return { out: clamp(Math.PI - a, 0.3, 1.9), a };
      };
      let aimed = aim();
      await animate(duel ? 340 : 620, g, t => {
        float();
        aimed = aim();
        const k = easeInOut(Math.min(1, t * 1.5));
        hold(lerp(UP, aimed.out, k), lerp(0, aimed.a, k));
        r = lerp(1.2, 3, t);
        if (Math.random() < 0.9) {                           // sparks rushing in
          const q = tip(), a = rand(0, Math.PI * 2), d = rand(7, 11) * s, life = rand(220, 320);
          fx.emit({ kind: 'square', x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d, vx: -Math.cos(a) * d / life * 1000, vy: -Math.sin(a) * d / life * 1000,
            life, size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), fade: 1 });
        }
      });
      // The rain of fire: bolt after bolt from the tip, bursting around the pest and setting the
      // ground alight, and the last and biggest on it.
      const flights = [], spread = duel ? SPREAD.slice(-4) : SPREAD;
      for (let i = 0; i <= spread.length; i++) {
        const last = i === spread.length, from = tip();
        const goal = last ? target : (off => () => nearby(off))(spread[i] * s * dir);
        const bolt = { kind: 'bolt', owner: me, alpha: 1, x: from.x, y: from.y, angle: Math.atan2(goal().x - from.x, -(goal().y - from.y)) };
        bolt.drawFront = now => drawTurned(last ? boltPx(fire, now, 11, 5) : boltPx(fire, now, 7, 3), bolt.x, bolt.y, s, bolt.angle, me.look, now);
        props.add(bolt);
        const flight = animate(last ? 240 : 190, g, t => {
          const q = goal(), x = lerp(from.x, q.x, t), y = lerp(from.y, q.y, t);
          if (Math.hypot(x - bolt.x, y - bolt.y) > 0.5) bolt.angle = Math.atan2(x - bolt.x, -(y - bolt.y));
          Object.assign(bolt, { x, y });
          for (let k = 0; k < (last ? 3 : 2); k++) fx.emit({ kind: 'square', x: x - Math.sin(bolt.angle) * rand(3, 7) * s, y: y + Math.cos(bolt.angle) * rand(3, 7) * s,
            vx: rand(-3, 3) * s, vy: rand(-4, 1) * s, life: rand(180, 340), size: rand(0.4, 0.75), color: pick(fire.slice(1, 5)), shrink: true, fade: 0.9 });
        }).then(async () => {
          props.delete(bolt);
          const q = goal(), base = ground();
          if (!last) {                                     // a burst, a flare, and the ground burns
            fx.burst(q.x, q.y - s, s, fire.slice(0, 4), 9, 9, 10, 360);
            pillar(me, q.x, base, fire, { w: 1, h: 6, ms: 340 });
            burning(me, q.x, base, fire, { wide: 2, tall: 3, life: rand(1100, 1500) * (duel ? 0.5 : 1) });
            return;
          }
          // The last one strikes it: a pillar of fire, and it burns up.
          fx.burst(q.x, q.y, s, fire.slice(0, 4), 18, 15, 10, 520);
          fx.star(q.x, q.y - 3 * s, 460);
          pillar(me, mite.x, base, fire, { w: 2, h: 17, ms: 760 });
          burning(me, mite.x, base, fire, { wide: 5, tall: 4, life: duel ? 900 : 1700 });
          mite.hit = 1;
          await wait(110, g);
          killMite(mite);
        });
        flight.catch(() => {});                            // (cut short, they stop with the rest)
        flights.push(flight);
        await animate(last ? 280 : duel ? 80 : 125, g, t => {   // the kick of each shot
          float();
          aimed = aim();
          hold(aimed.out + 0.22 * (1 - t) * (last ? 1.7 : 1), aimed.a - 0.08 * (1 - t));
          r = last ? lerp(3.4, 0, Math.min(1, t / 0.25)) : 3 - 0.6 * (1 - t);
        });
      }
      await Promise.all(flights);
      if (!duel) await animate(380, g, () => float());
      props.delete(ball); ball = null;
      // Down it comes, hard.
      const from = me.jump;
      await animate(duel ? 260 : 330, g, t => {
        me.jump = from * (1 - t * t);
        hold(lerp(aimed.out, 0.6, t), lerp(aimed.a, Math.PI / 2, t));
        me.rot = dir * lerp(0.06, 0.12, t);
        p.tail = 1.2;
      });
      me.jump = 0; me.rot = 0; p.tail = 0;
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      me.shape = { ...me.shapes.sideSquash };
      Object.assign(p, { legs: 'spread', stride: 0 });
      slam(me, me.x, me.y, 0.9, true);
      await wait(duel ? 200 : 420, g);
      if (mite.alive) killMite(mite);                      // (it got away from the fire)
      // Up, the spear back as it carries it.
      p.legs = 'stand';
      setShape(me, 'side', 'side', dir);
      await animate(duel ? 180 : 260, g, t => hold(lerp(0.6, 0, t), lerp(Math.PI / 2, a0, easeOut(t))));
    } finally {
      if (ball) props.delete(ball);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', legs: 'stand', stride: 0, tail: 0 });
      me.rot = 0; me.jump = 0; me.moving = false;
    }
    setShape(me, 'normal', 'front');
    await wait(duel ? 80 : 180, g);
  },
};
