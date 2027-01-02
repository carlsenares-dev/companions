// A tidal wave, the sea god's: it turns to the pest and raises its trident, and the sea answers.
// Beyond the pest the water wells up out of the ground and rises into a wave, higher and higher,
// taller than it is, its crest curling over in foam while the pest looks up at it. Then it swings
// the trident down at the pest and the wave breaks over it with a crash, buries it in foam and
// washes it up at its feet, where the flood stops as if told to, and drains away into the ground.
//
// It needs block arms and a trident (or a spear) among its own items (weapons.js); the water takes
// its outfit's colors (water.js).

import { wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, holdAt, carryAngle, groundOf, onSurfaceOf } from './weapons.js';
import { waterOf, wave, splash, drops, bubbles, ripple, farSide } from './water.js';
import { tumble } from './knockback.js';
import { itself } from './heavyblow.js';

const RAISED = 2.6, POINT = 1.15;     // the arm raised high, and pointing at the pest (radians out from hanging)

export default {
  label: 'Giant wave',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, water = waterOf(me), duel = !!mite.foe;
    const weapon = weaponOf(me), a0 = carryAngle(me);
    const ground = () => groundOf(mite);
    const hold = (out, angle) => holdAt(me, out, angle);
    setShape(me, 'side', 'side', dir);
    await wait(duel ? 80 : 200, g);
    let w = null;
    try {
      // It raises its trident, and beyond the pest the sea wells up out of the ground...
      p.grip = weapon; p.eyes = dir > 0 ? 'right' : 'left';
      await animate(duel ? 200 : 420, g, t => hold(lerp(0, RAISED, easeInOut(t)), lerp(a0, 0.1, easeInOut(t))));
      const H = clamp((ground() - 8 * s) / s, 12, 26);
      const face = () => onSurfaceOf(mite, farSide(mite, dir) + dir * 4 * s, 2 * s);
      w = wave(me, face(), ground(), -dir, water, { h: 0, len: 8 });
      await animate(duel ? 420 : 1100, g, t => {
        const k = duel ? t : easeOut(t);                       // (in a duel it goes on towering up without a stop)
        Object.assign(w, { x: face(), y: ground(), h: H * 0.6 * k, len: lerp(8, 24, k) });
        me.rot = -dir * 0.04 * k;
        if (Math.random() < 0.5) drops(me, w.x + dir * rand(2, 14) * s, w.y, water, { n: 1, speed: 14 });
      });
      // ...and towers up, its crest curling over, while the pest looks up at it.
      fx.emit({ kind: 'sprite', art: BANG, x: mite.x, y: mite.y - 8 * s, vy: -3 * s, life: 700, scale: Math.max(1, Math.round(s * 0.8)) });
      mite.face = dir;
      await animate(duel ? 380 : 800, g, t => {
        const k = duel ? easeOut(t) : easeInOut(t);
        Object.assign(w, { x: face(), y: ground(), h: lerp(H * 0.6, H, k), len: lerp(24, 30, k), curl: lerp(0, 0.95, k) });
        me.rot = -dir * 0.04;
      });
      if (!duel) await wait(200, g);
      // Down comes the trident, pointing at the pest, and the wave breaks over it.
      await animate(duel ? 120 : 160, g, t => { hold(lerp(RAISED, POINT, t * t), lerp(0.1, Math.PI / 2 + 0.3, t * t)); me.rot = dir * lerp(-0.04, 0.06, t); });
      const x0 = w.x, o = duel && itself(mite);
      // How much of it there is behind its front: all of it, or, when the other one has leapt over it, what has rolled through under that one.
      const through = long => (o?.bbox && mite.mode === 'off' ? clamp(dir * ((dir > 0 ? o.bbox.l : o.bbox.r) - w.x) / s - 1, 5, long) : long);
      await animate(duel ? 260 : 380, g, t => {
        const k = t * t;
        Object.assign(w, { x: x0 - dir * 5 * s * k, h: lerp(H, H * (mite.mode === 'off' ? 0.3 : 0.45), k), curl: lerp(0.95, 1.25, k) });
        w.len = lerp(w.len, through(30), k);
      });
      // The crash: it's buried in foam...
      const at = { x: mite.x, y: ground() };
      splash(me, at.x, at.y, water, 2.2);
      fx.burst(at.x, at.y - 4 * s, s, [water[0], water[0], water[0], water[1]], 16, 16, 20, 520);
      ripple(me, at.x, at.y, water, 30, 120);
      mite.hit = 1;
      pulse(me, 'sideSquash');
      // ...and the flood washes it up at its feet, and stops there. (In a duel: with nobody in it, it runs out before that.)
      mite.ledge = null;
      const front = w.x, stop = mite.missed ? lerp(w.x, me.x, 0.35) : me.x + dir * 6 * s, mx = mite.x, my = mite.y;
      await animate(duel ? 540 : 760, g, t => {
        const k = easeOut(t);
        Object.assign(w, { x: lerp(front, stop, k), h: lerp(H * 0.45, 3, k), len: through(lerp(30, 34, k)), curl: Math.max(0, 1.25 - t * 3) });
        mite.x = lerp(mx, stop + dir * 3 * s, k);
        mite.y = my - Math.abs(Math.sin(t * 9)) * 2 * s * (1 - t);
        mite.face = Math.floor(t * 12) % 2 ? 1 : -1;
        if (!mite.missed) mite.hit = t < 0.5 ? 1 : 0;
        me.rot = dir * 0.06 * (1 - t);
        if (duel) tumble(mite, t);
      });
      if (!mite.missed) killMite(mite);
      // The water drains away into the ground, bubbling.
      await animate(duel ? 200 : 700, g, t => {
        w.h = 3 * (1 - t); w.len = through(lerp(34, 26, t));
        if (Math.random() < 0.3) bubbles(me, w.x + dir * rand(2, 24) * s, w.y, water, 1, 8);
      });
      props.delete(w); w = null;
      if (!duel) await wait(200, g);
      await animate(duel ? 160 : 280, g, t => hold(lerp(POINT, 0, easeInOut(t)), lerp(Math.PI / 2 + 0.3, a0, easeInOut(t))));
    } finally {
      if (w) props.delete(w);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.rot = 0;
    }
    if (mite.alive && !mite.missed) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(duel ? 60 : 180, g);
  },
};
