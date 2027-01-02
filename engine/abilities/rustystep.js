// How the Tin Woodman walks: stiff as a wind-up toy, the axe over his shoulder and the oil can in his hand. Each step takes a little
// longer than the one before and creaks a little louder, until he sticks in the middle of one. Then a drop on the knee, and off he goes
// like new. When he is in a hurry (me.hurry) there is no time to rust.

import { clockNow } from '../clock.js';
import { animate, clamp, easeInOut, easeOut, lerp, tick, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { axeOver, canProp, drip, shoulder, squeaks } from './tinparts.js';

const STEP = 4.2;                                // a step, his pixels
const TAKES = [200, 200, 205, 215, 230, 250, 280, 325, 390, 480];      // how long each of them takes until he sticks (ms)
const CAN = { x: 3, y: -4 };                   // where he carries it (his pixels from his feet)

export default {
  label: 'Squeaks along',
  async walk(ledge, toX, g, { stayTurned } = {}) {
    const me = g.me, p = me.pose, from = ledge.geom(), face = Math.sign(toX - me.x);
    if (!from) return false;
    if (!face) return true;
    const mine = p.armR === 'side' && !p.hold && !p.grip, goal = toX - from.x1;
    let dx = me.x - from.x1, axe = null, can = null;
    setShape(me, 'side', 'side', face);
    p.eyes = face > 0 ? 'right' : 'left';
    try {
      if (mine) {
        axe = axeOver(me); can = canProp(me);
        Object.assign(can, { x: face * CAN.x, y: CAN.y, way: face });
        p.armR = 0.75;
      }
      await wait(120, g);
      p.legs = 'walk'; p.stride = 0;
      for (;;) {
        const left = Math.abs(goal - dx), steps = Math.max(1, Math.round(left / (STEP * me.s)));
        // (He doesn't stick when he is as good as there.)
        const sticks = mine && !me.hurry && steps > TAKES.length + 2, now = sticks ? TAKES.length : steps, each = left / steps;
        for (let i = 0; i < now; i++) {
          const a0 = dx, last = sticks && i === now - 1, start = clockNow(), ms = (me.hurry ? 130 : TAKES[sticks || steps > 4 ? Math.min(i, sticks ? 9 : 4) : 0]) * (g.tempo ?? 1);
          for (let t = 0; t < 1;) {
            await tick(g);
            const q = ledge.geom();
            if (!q) return false;
            t = Math.min(1, (clockNow() - start) / ms);
            // (A jerk, and then it rests until the next.)
            const k = easeInOut(clamp(t * 1.45, 0, 1)), at = last ? k / 2 : k;
            dx = a0 + face * each * at;
            me.x = q.x1 + dx; me.y = q.y;
            p.stride = Math.PI * (i + at);
            me.rot = (i % 2 ? -1 : 1) * 0.045 * Math.sin(Math.PI * k);
          }
          if (i > 5 && sticks) squeaks(me, me.x, me.y - 2 * me.s);
        }
        me.rot = 0;
        if (!sticks) break;
        // Stuck, with one foot ahead.
        p.eyes = 'wide';
        for (let i = 0; i < 2; i++) { await animate(130, g, t => { me.rot = face * 0.06 * Math.sin(Math.PI * t); }); await wait(110, g); }
        me.rot = 0;
        p.eyes = 'down';
        await animate(200, g, t => { can.angle = 0.6 * easeInOut(t); can.y = CAN.y - 1.5 * easeInOut(t); });
        await drip(g, can, () => ({ x: me.x + face * 3.5 * me.s, y: me.y - 2 * me.s }));
        await animate(160, g, t => { can.angle = 0.6 * (1 - easeOut(t)); can.y = lerp(CAN.y - 1.5, CAN.y, t); });
        p.eyes = face > 0 ? 'right' : 'left';
      }
      p.legs = 'stand'; p.stride = 0;
      if (!stayTurned) {
        p.eyes = 'center';
        props.delete(axe); props.delete(can);
        if (mine) shoulder(me);
        setShape(me, 'normal', 'front');
        await wait(160, g);
      }
      return true;
    } finally {
      props.delete(axe); props.delete(can);
      Object.assign(p, { stride: 0, legs: 'stand', eyes: 'center' });
      if (mine) shoulder(me);
      me.rot = 0;
    }
  },
};
