// Charybdis, the whirlpool (in the myths a daughter of Poseidon, who swallows the sea three times a
// day): it raises its trident and stirs the air with it in wide circles, and beside the pest the
// ground turns to sea, a whirlpool opening there, arms of foam spiralling in to a dark eye and
// turning faster and faster. The pest is caught and dragged round and round, closer and closer to
// the middle, smaller and smaller, and swallowed. The whirlpool spits up a spout of water and closes.
//
// It needs block arms and a trident (or a spear) among its own items (weapons.js); the water takes
// its outfit's colors (water.js).

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, groundOf, onSurfaceOf } from './weapons.js';
import { waterOf, pool, column, drops, splash, bubbles } from './water.js';
import { tumble } from './knockback.js';

const R = 16;                     // the whirlpool's size (its pixels from the middle to the rim)

export default {
  label: 'Whirlpool',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, water = waterOf(me), duel = !!mite.foe;
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon)), a0 = carryAngle(me);
    const ground = () => groundOf(mite);
    const hold = (out, angle) => holdAt(me, out, angle);
    setShape(me, 'side', 'side', dir);
    await wait(duel ? 80 : 200, g);
    let pit = null, spout = null, phase = 0;
    // Stirring: the trident raised and its prongs going round in wide circles.
    const stir = speed => { phase += speed; hold(2.3 + 0.35 * Math.sin(phase), 0.15 + 0.35 * Math.cos(phase)); };
    try {
      p.grip = weapon; p.eyes = dir > 0 ? 'right' : 'left';
      await animate(duel ? 240 : 380, g, t => hold(lerp(0, 2.3, easeInOut(t)), lerp(a0, 0.5, easeInOut(t))));
      // The ground beside the pest turns to sea and opens into a whirlpool.
      const mid = { x: onSurfaceOf(mite, mite.x + dir * 6 * s, R * s), y: ground() };
      const shown = props.has(mite);
      if (shown) props.delete(mite);
      pit = pool(me, mid.x, mid.y, water, { r: 0, look: 'whirl', spin: 0.3 });
      if (shown) props.add(mite);                                  // (a pest is drawn over the whirlpool)
      await animate(900, g, t => {
        stir(0.12);
        pit.r = R * easeOut(t); pit.spin = lerp(0.3, 0.9, t);
        if (Math.random() < 0.4) { const tip = along(me, fist(me), gripAngle(me), reach); fx.emit({ kind: 'square', x: tip.x, y: tip.y, vx: rand(-4, 4) * s, vy: rand(-4, 4) * s, life: 300, size: 0.5, color: pick(water.slice(0, 3)), fade: 1 }); }
      });
      // It's caught, and dragged round and round, in and down.
      mite.hit = 1;
      mite.ledge = null;
      const s0 = mite.s, y0 = mite.y, r0 = Math.max(4 * s, Math.abs(mite.x - mid.x)), a1 = mite.x < mid.x ? Math.PI : 0;
      let last = mite.x;
      const turns = duel ? 1.5 : 2.5;
      await animate(mite.missed ? 300 : duel ? 900 : 1900, g, t => {   // (in a duel: with nobody in it, it doesn't go on turning)
        stir(0.16 + 0.1 * t);
        pit.spin = lerp(0.9, 1.8, t);
        if (Math.random() < 0.7) {                              // spray whirling off its rim
          const a = rand(0, Math.PI * 2), x = mid.x + Math.cos(a) * R * s, y = mid.y + Math.sin(a) * R * 0.28 * s;
          fx.emit({ kind: 'square', x, y, vx: -Math.sin(a) * 26 * s, vy: Math.cos(a) * 8 * s - rand(6, 14) * s, g: 50 * s, life: rand(260, 420), size: rand(0.45, 0.75), color: pick(water.slice(0, 3)), fade: 1 });
        }
        const k = easeInOut(t), rho = r0 * (1 - k), ang = a1 + k * Math.PI * 2 * turns;
        mite.x = mid.x + Math.cos(ang) * rho;
        mite.y = mid.y + Math.sin(ang) * rho * 0.28 + 2 * s * k;
        mite.face = mite.x > last ? 1 : -1; last = mite.x;
        mite.s = Math.max(1, Math.round(lerp(s0, s0 * 0.35, k * k)));
        mite.alpha = t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1;
        if (!mite.missed) mite.hit = Math.floor(t * 6) % 2;
        if (Math.random() < 0.5) drops(me, mite.x, mite.y, water, { n: 1, speed: 10 });
      });
      if (!mite.missed) killMite(mite);
      // It spits up a spout of water and closes. (In a duel the other comes up with it, and lands beside it.)
      bubbles(me, mid.x, mid.y, water, 4);
      if (!duel) await wait(200, g);
      spout = column(me, mid.x, mid.y, water, { w: 1.5, front: true });
      const spat = mite.mode === 'held', out = onSurfaceOf(mite, mid.x + dir * (R - 2) * s, 6 * s);
      await animate(duel ? 200 : 260, g, t => {
        spout.h = 16 * easeOut(t); stir(0.1);
        if (spat) { Object.assign(mite, { x: mid.x, y: spout.top().y - 2 * s, s: lerp(s0 * 0.35, s0, t), alpha: Math.min(1, t * 3) }); tumble(mite, t * 0.35); }
      });
      const top = mite.y;
      await animate(duel ? 360 : 420, g, t => {
        spout.h = 16 * (1 - t * t); pit.r = R * (1 - easeInOut(t)); pit.spin = lerp(1.8, 0.4, t);
        if (spat) { Object.assign(mite, { x: lerp(mid.x, out, t), y: lerp(top, y0, t * t) - Math.sin(Math.PI * t) * 3 * s, s: s0 }); tumble(mite, lerp(0.35, 1, t)); }
        if (duel) hold(lerp(2.3, 0, easeInOut(t)), lerp(0.5, a0, easeInOut(t)));
      });
      props.delete(spout); spout = null;
      splash(me, mid.x, mid.y, water, 1);
      props.delete(pit); pit = null;
      if (!duel) await animate(300, g, t => hold(lerp(2.3, 0, easeInOut(t)), lerp(0.5, a0, easeInOut(t))));
    } finally {
      for (const q of [pit, spout]) if (q) props.delete(q);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    if (mite.alive && !mite.missed) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(duel ? 60 : 180, g);
  },
};
