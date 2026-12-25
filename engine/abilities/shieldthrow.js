// A shield throw: it turns side-on, leans back with its shield drawn in, and hurls it. The shield
// flies at the pest spinning, a blur of bronze, and strikes it with a clang; it ricochets off the
// ground beyond in a shower of sparks, sails back up in a high arc and lands on its arm again with
// a clang that pushes it back a step.
//
// For a companion that carries its shield in its left hand ("gripL", see weapons.js) and draws it
// on its side view ("shield": [col, row], its middle there), with a side view without it
// ("variants": { "noshield" } in "side") for while it's in the air.

import { env, wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { itemPx, designOf, drawTurned, shove, groundOf } from './weapons.js';

const CLANG = ['#FFFFFF', '#FFF1C1', '#FFD54A', '#F3C66B'];
const SPARKS = ['#FFFFFF', '#FFF3B0', '#FFD54A', '#FFA024'];
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];

// The shield in flight: spinning, with fading copies of itself where it just was.
function flyingShield(me, name) {
  const px = itemPx(me, name), s = me.s;
  const prop = { kind: 'shield', owner: me, alpha: 1, x: 0, y: 0, angle: 0, trail: [] };
  prop.drawFront = now => {
    const ctx = env.ctx, alpha = ctx.globalAlpha;
    prop.trail.forEach((q, i) => { ctx.globalAlpha = alpha * 0.18 * (i + 1); drawTurned(px, q.x, q.y, s, q.angle, me.look, now); });
    ctx.globalAlpha = alpha;
    drawTurned(px, prop.x, prop.y, s, prop.angle, me.look, now);
  };
  // Moves it to (x, y), turned `angle`, leaving copies behind when it moves fast.
  prop.to = (x, y, angle) => {
    if (Math.hypot(x - prop.x, y - prop.y) > 1.5 * s) prop.trail = [...prop.trail, { x: prop.x, y: prop.y, angle: prop.angle }].slice(-3);
    else prop.trail = prop.trail.slice(1);
    Object.assign(prop, { x, y, angle });
  };
  props.add(prop);
  return prop;
}

export default {
  label: 'Throws its shield',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, name = me.design.body.arms?.gripL || 'aspis';
    const held = () => pointOf(me, designOf(me).body.side?.shield || [5, 11]);    // the shield's middle on its arm
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground() - s, mite.y - 1.5 * s) });
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    let shield = null;
    try {
      // Drawn in and back, leaning away, a glint on the bronze.
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      await animate(460, g, t => { const k = easeOut(t); me.rot = -dir * 0.13 * k; p.armR = lerp(0, -0.5, k); });
      const glint = held();
      fx.star(glint.x, glint.y, 380);
      await wait(120, g);
      // The throw: it whips round and the shield leaves its arm.
      setShape(me, 'side', 'side', dir);
      const from = held();
      p.variant = 'noshield';
      shield = flyingShield(me, name);
      shield.to(from.x, from.y, 0);
      for (let k = 0; k < 6; k++) fx.emit({ kind: 'square', x: from.x, y: from.y + rand(-3, 3) * s, vx: dir * rand(6, 14) * s, vy: rand(-2, 2) * s, life: rand(160, 260), size: 0.5, color: '#FFFFFF', fade: 0.7 });
      animate(160, g, t => { me.rot = dir * lerp(-0.13, 0.1, easeOut(t)); p.armR = lerp(-0.5, 0.9, easeOut(t)); }).catch(() => {});
      // Out to the pest, spinning.
      const dist = Math.abs(target().x - from.x), out = clamp(dist / (120 * s), 0.28, 0.6) * 1000;
      let spin = 0;
      await animate(out, g, t => {
        const q = target(), x = lerp(from.x, q.x, t), y = lerp(from.y, q.y, t) - Math.sin(Math.PI * t) * 3 * s;
        spin += dir * 0.55;
        shield.to(x, y, spin);
        if (Math.random() < 0.5) fx.emit({ kind: 'star', x: x + rand(-3, 3) * s, y: y + rand(-3, 3) * s, life: 240 });
      });
      // Clang: it strikes.
      const hit = { x: shield.x, y: shield.y };
      fx.burst(hit.x, hit.y, s, [...CLANG, ...mite.colors.slice(0, 2)], 14, 13, 0, 360);
      fx.star(hit.x, hit.y - 3 * s, 420); fx.star(hit.x + dir * 3 * s, hit.y + 2 * s, 300);
      mite.hit = 1;
      killMite(mite);
      // A ricochet off the ground beyond, sparks flying...
      const bounce = { x: hit.x + dir * 8 * s, y: Math.max(hit.y + 2 * s, ground() - 4 * s) };
      await animate(200, g, t => { spin += dir * 0.45; shield.to(lerp(hit.x, bounce.x, t), lerp(hit.y, bounce.y, t * t), spin); });
      fx.burst(bounce.x, ground(), s, SPARKS, 12, 14, 30, 380);
      fx.burst(bounce.x, ground(), s, DUST, 6, 7, 20, 360);
      fx.star(bounce.x, ground() - 2 * s, 300);
      // ...and back up in a high arc to its arm, spinning slower and slower.
      const back = clamp(Math.abs(held().x - bounce.x) / (60 * s), 0.8, 1.15) * 1000, high = clamp(Math.abs(held().x - bounce.x) * 0.5, 14 * s, 24 * s);
      p.armR = 0.4;
      await animate(back, g, t => {
        // (a curve over to the front of its arm, so it comes in from ahead of it, not down past its face)
        const q = held(), k = easeInOut(t), c = { x: q.x + dir * 18 * s, y: Math.min(bounce.y, q.y) - high * 2 }, u = 1 - k;
        const x = u * u * bounce.x + 2 * u * k * c.x + k * k * q.x, y = u * u * bounce.y + 2 * u * k * c.y + k * k * q.y;
        spin += dir * lerp(0.4, 0.12, t);
        shield.to(x, y, lerp(spin, Math.round(spin / (2 * Math.PI)) * 2 * Math.PI, t * t));
        if (Math.random() < 0.3) fx.emit({ kind: 'star', x, y, life: 220 });
      });
      // Caught: back on its arm with a clang that pushes it back a step.
      props.delete(shield); shield = null;
      p.variant = null;
      const c = held();
      fx.burst(c.x, c.y, s, CLANG, 8, 8, 0, 280);
      fx.star(c.x, c.y - 2 * s, 360);
      pulse(me, 'sideSquash');
      await shove(g, me.x - dir * 2 * s, 160, easeOut, t => { me.rot = -dir * 0.08 * Math.sin(Math.PI * t); });
      await wait(200, g);
    } finally {
      if (shield) props.delete(shield);
      Object.assign(p, { variant: null, armR: 'side' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
