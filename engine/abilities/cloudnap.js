// A nap on a cloud: it leans its thunderbolt against the air beside it, a soft white cloud
// billows up under it and it settles into it, arms folded, bobbing gently. A little storm cloud
// gathers over its head as it drops off, grumbling and flickering and raining a little; as it
// sleeps deeper the storm quiets, the rain stops, and the cloud drifts apart. Waking, it climbs
// down, takes its bolt again, and the cloud melts away.
//
// It needs block arms and a thunderbolt it carries (weapons.js).

import { clockNow } from '../clock.js';
import { wait, animate, rand, pick, easeOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { EMPTY, weaponOf, itemProp, onSurface } from './weapons.js';
import { cloud, WHITE_CLOUD, STORM_CLOUD } from './lightning.js';

const HIGH = 3;                 // how high it floats in its cloud, its pixels
const QUIET = 16000;            // how long its storm takes to quiet down and drift apart, ms

// The top of its head, as it sits.
const crown = me => me.y - me.jump - (me.shape.bh + 1) * me.s;

export default {
  label: 'Dozes on a cloud',
  sleep: {
    // Its z's rise from its crown, out of the little storm.
    zeds: me => ({ x: me.x + 4 * me.s, y: crown(me) - me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, p = me.pose, base = { x: me.x, y: me.y };
      me.rot = 0;                                           // (from leaning on a wall: upright)
      setShape(me, 'normal', 'front');
      await wait(200, g);
      // Its bolt stood up beside it, and a soft cloud billows up under it.
      p.grip = EMPTY;
      const leaning = itemProp(me, weaponOf(me), { x: onSurface(me, base.x + 10 * s), y: base.y - 4 * s, angle: 0.2 });
      const seat = cloud(me, { x: base.x, y: base.y + s, w: 22, h: 6, colors: WHITE_CLOUD, grow: 0 });
      me.napGear = { leaning, seat, storm: null, t0: 0 };
      await animate(600, g, t => {
        seat.grow = easeOut(t);
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: base.x + rand(-10, 10) * s, y: base.y - rand(0, 4) * s, vx: rand(-3, 3) * s, vy: -rand(3, 7) * s, life: 450, size: rand(1, 1.6), color: pick(WHITE_CLOUD), shrink: true, fade: 0.7 });
      });
      // It settles into it, arms folded.
      Object.assign(p, { sit: true, armR: 'crossed', armL: 'none' });
      await animate(300, g, t => { me.jump = HIGH * s * easeOut(t); });
      me.target = { ...me.shapes.normal, view: 'front', face: me.face };
      snapShape(me);
      pulse(me, 'squash');
      // A little storm gathers over its head.
      const storm = cloud(me, { x: me.x, y: crown(me) - 4 * s, w: 17, h: 6, colors: STORM_CLOUD, grow: 0, flicker: 0.05, ground: () => crown(me) });
      me.napGear.storm = storm;
      await animate(500, g, t => { storm.grow = easeOut(t); storm.rain = 0.4 * t; });
      me.napGear.t0 = clockNow();
    },
    // It bobs in its cloud, and the storm over its head quiets down and drifts apart.
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear) return;
      const s = me.s;
      me.jump = HIGH * s + Math.sin(now / 1100) * 0.6 * s;
      gear.seat.y = me.y + s + Math.sin(now / 1100) * 0.3 * s;
      const st = gear.storm;
      if (!st) return;
      const k = Math.min(1, (now - gear.t0) / QUIET);
      Object.assign(st, { x: me.x + Math.sin(now / 2300) * s, y: crown(me) - 4 * s, flicker: 0.05 * (1 - k) * (1 - k), rain: 0.4 * Math.max(0, 1 - k * 1.6), grow: 1 - 0.3 * k,
        alpha: k < 0.75 ? 1 : (1 - k) / 0.25 });
      if (k >= 1) { props.delete(st); gear.storm = null; }
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, p = me.pose, gear = me.napGear || {};
      if (gear.storm) props.delete(gear.storm);
      // Down out of its cloud, and it takes up its bolt again; the cloud melts away.
      Object.assign(p, { armR: 'side', armL: 'side' });
      const j = me.jump;
      await animate(240, g, t => { me.jump = j * (1 - t * t); });
      me.jump = 0;
      p.sit = false;
      pulse(me, 'squash');
      if (gear.leaning) props.delete(gear.leaning);
      p.grip = null;
      const seat = gear.seat;
      me.napGear = null;
      if (seat) animate(700, g, t => Object.assign(seat, { alpha: 1 - t, grow: 1 + t * 0.2 }))
        .then(() => props.delete(seat), () => props.delete(seat));
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
