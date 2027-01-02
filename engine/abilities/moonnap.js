// A nap in the crescent moon: a glint beside her opens into a crescent moon, horns up, that drifts
// over and settles just above the ground before her. She leans her bow against the air beside it,
// climbs in and sits down in its curve like in a little boat, and drops off, rocking gently up and
// down with it as little stars twinkle out around her. Waking, she climbs out, takes her bow
// again, and the moon shrinks back into a glint.
//
// The moon is her outfit's light (moonlight.js), as large as it takes to sit in it. One without a bow
// just climbs in.

import { wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { changesBy, setTo } from '../changes.js';
import { EMPTY, itemProp, onSurface } from './weapons.js';
import { moonOf, moonProp, glint, motes } from './moonlight.js';

const PHASE = 0.26;                // how thin the crescent is
// Its size for `me`: across to its edge (R), how high it sits in it above the ground (seat), and how far below
// its middle that is, down in its curve (sink).
function sizeOf(me) {
  const R = Math.max(6, 12 + Math.round((me.shapes.normal.bw - 13) * 0.65));
  return { R, seat: Math.round(R * 2 / 3), sink: R * 0.375 };
}

// The crescent's middle for her standing at (x, y): she sits down in its curve, which hides her legs.
const middleOf = (me, x, y) => { const { seat, sink } = sizeOf(me); return { x, y: y - (seat + sink) * me.s }; };
// The top of her head, as she sits.
const crown = me => me.y - me.jump - (me.shape.bh + 1) * me.s;
// How far she and the moon have rocked up at a time (her pixels).
const rocks = now => Math.sin(now / 1300) * 0.7;

export default {
  label: 'Moon nap',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: crown(me) - me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, p = me.pose, light = moonOf(me), base = { x: me.x, y: me.y }, { R, seat } = sizeOf(me), bow = me.design.body.arms?.gripL === 'bow';
      me.rot = 0;
      setShape(me, 'normal', 'front');
      await wait(200, g);
      // A glint beside her opens into the crescent, which drifts over and settles under her.
      const to = middleOf(me, base.x, base.y), from = { x: base.x + (R + 6) * s, y: to.y };
      glint(me, from.x, from.y, { arm: 3, life: 500 });
      await wait(200, g);
      // (It comes along behind her, and is in front of her once she's up in it. Its glow stays behind her.)
      const shape = { ...from, r: 2, phase: PHASE, tilt: -Math.PI / 2, alpha: 0 };
      const moon = moonProp(me, { ...shape, glow: 0 }), glow = moonProp(me, { ...shape, glow: 0.45 });
      const gear = me.napGear = { moon, glow, bow: null, next: 0 };
      // (Another picture when the next star comes, and when the moon or she has rocked by a pixel.)
      const high = now => `${Math.round(middleOf(me, base.x, base.y).y - s / 2 - rocks(now) * me.s)},${Math.round(base.y - rocks(now) * me.s)}`;
      for (const m of [moon, glow]) changesBy(m, now => `${now > gear.next}|${setTo(high, now)}`);
      const both = q => { Object.assign(moon, q); Object.assign(glow, q); };
      await animate(900, g, t => {
        const k = easeInOut(t);
        both({ x: from.x + (to.x - from.x) * k, y: to.y - Math.sin(Math.PI * t) * 3 * s, r: 2 + (R - 2) * easeOut(t), alpha: Math.min(1, t * 3) });
      });
      // Her bow leans against its horn, and in she climbs.
      if (bow) {
        Object.assign(p, { holdArm: 'L', grip: EMPTY });
        me.napGear.bow = itemProp(me, 'bow', { x: onSurface(me, base.x - (R + 3) * s), y: base.y - 4 * s, angle: -0.2 });
      }
      Object.assign(p, { armL: 'up', armR: 'up' });
      await animate(320, g, t => { me.jump = seat * s * easeOut(t); if (t > 0.5) moon.toFront(true); });
      Object.assign(p, { sit: true, armL: 'side', armR: 'side' });
      me.target = { ...me.shapes.normal, view: 'front', face: me.face };
      snapShape(me);
      pulse(me, 'squash');
      motes(me, me.x, me.y - 2 * s, light, { n: 8, spread: 8 });
    },
    // She rocks gently with the moon, and little stars twinkle out around her.
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear) return;
      const s = me.s, rock = rocks(now) * s, { R, seat } = sizeOf(me);
      me.jump = seat * s + rock;
      const mid = middleOf(me, me.x, me.y);
      for (const m of [gear.moon, gear.glow]) { m.x = mid.x; m.y = mid.y - rock; }
      if (now > gear.next) {
        gear.next = now + rand(500, 1100);
        glint(me, me.x + rand(-18, 18) * (R / 12) * s, me.y - rand(10, 28) * (R / 12) * s, { arm: 1, life: rand(500, 900) });
      }
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, p = me.pose, gear = me.napGear || {}, { R } = sizeOf(me);
      // Down out of the moon, and her bow back in her hand.
      Object.assign(p, { armL: 'up', armR: 'up' });
      const j = me.jump;
      await animate(260, g, t => { me.jump = j * (1 - t * t); if (t > 0.5) gear.moon?.toFront(false); });
      me.jump = 0;
      p.sit = false;
      pulse(me, 'squash');
      Object.assign(p, { armL: 'side', armR: 'side', holdArm: 'R', grip: null });
      if (gear.bow) props.delete(gear.bow);
      me.napGear = null;
      // The moon shrinks back into a glint.
      const { moon, glow } = gear;
      if (moon) {
        const gone = () => { props.delete(moon); props.delete(glow); };
        animate(600, g, t => { for (const m of [moon, glow]) { m.r = Math.max(1, R * (1 - t)); m.alpha = 1 - t * t; m.y -= 0.6 * s * t; } })
          .then(() => { glint(me, moon.x, moon.y, { arm: 2, life: 400 }); gone(); }, gone);
      }
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
