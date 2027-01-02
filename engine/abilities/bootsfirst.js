// The boots go first. He hops out of them and points where, and off they stride through the air by themselves, one after the other, a
// small gold step under each. Over there they stand and wait; one of them taps. He comes after them in one leap, barefoot, right into them.

import { wait, animate, lerp, clamp, easeInOut, easeOut, isCurrent } from '../core.js';
import { setShape, snapShape, spotPoint, spotScale, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { hang } from './warleap.js';
import { archTo } from './highjump.js';
import { keptAt, placeOn, settingOff } from './footing.js';
import { bootsProp, unshod, shod, DUST } from './pussparts.js';

const STRIDE = 7;                // how far apart their steps are in the air (his pixels)
const APART = [-3, 1];           // where each of them is under him (his pixels)
const ROUND = 10;                // how far round him they go as they set out (his pixels)
const GOLD = ['#FFE38A', '#F8C642'];

export default {
  label: 'Boots go first',
  size: 'small',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s = me.s, s1 = spotScale(me, spot), stood = placeOn(start, me.x, me.y);
    let end = spotPoint(me, spot), boots = null;
    if (!end) return;
    const goal = () => (end = spotPoint(me, spot) || end), dir = Math.sign(end.x - me.x) || me.face || 1, quick = me.hurry || g.duel ? 0.55 : 1;
    const far = Math.hypot(end.x - me.x, end.y - me.y) / s, over = clamp(far * 0.12, 4, 9) * s;
    // Both of them at home under (x, y), at the size `k`.
    const stand = (x, y, k) => boots.boots.forEach((b, i) => Object.assign(b, { x: x + dir * APART[i] * k, y, rot: 0 }));
    try {
      await settingOff(g, start, stood, async g => {
        setShape(me, 'side', 'side', dir);
        p.eyes = end.y < me.y - 8 * s ? 'up' : 'center';
        await wait(200 * quick, g);
        // Out of them.
        pulse(me, 'sideSquash');
        await wait(90, g);
        boots = bootsProp(me, dir);
        unshod(me, dir);
        await animate(300 * quick, g, t => { const q = stood(); stand(q.x, q.y, s); me.jump = lerp(4, 0, t) * s + 4 * 4 * s * t * (1 - t); });
        me.jump = 0;
        // Off they go: one steps, then the other, up and over there.
        const n = Math.max(3, Math.round(far / STRIDE)), ms = clamp(500 + far * 11, 700, 1700) * quick;
        let last = [0, 0];
        await animate(ms, g, t => {
          const q = stood(), to = goal(), walked = t * n;
          p.armR = 1.9 * clamp(t * 5, 0, 1) * clamp((1 - t) * 6, 0, 1);
          boots.s = t < 0.5 ? s : s1;
          boots.boots.forEach((b, i) => {
            // (Each has every other step: it swings through it, and stands for the next one.)
            const mine = (walked + i) / 2, whole = Math.floor(mine), u = clamp((mine - whole) * 2, 0, 1), at = clamp((2 * (whole + easeInOut(u)) - i) / n, 0, 1);
            const a = archTo(q.x, q.y, to, over, at), k = lerp(s, s1, at), round = ROUND * s * clamp(at * 7, 0, 1) * (1 - at);
            Object.assign(b, { x: a.x + dir * (APART[i] * k + round), y: a.y - 2.2 * k * Math.sin(Math.PI * u), rot: u < 1 ? 0.5 * Math.sin(2 * Math.PI * u) : 0 });
            if (whole !== last[i] && at > 0.04 && at < 0.97) { last[i] = whole; for (const c of [-1, 0, 1]) fx.emit({ kind: 'square', x: b.x + c * k, y: a.y + k / 2, vx: 0, vy: 0, life: 620, size: 0.9, color: GOLD[c & 1], fade: 1 }); }
          });
        });
        p.armR = 'side';
        // There. Well? One taps.
        for (let k = 0; k < (quick < 1 ? 1 : 2); k++) await animate(190 * quick, g, t => { const to = goal(); stand(to.x, to.y, s1); boots.boots[1].rot = -0.35 * Math.sin(Math.PI * t); });
        // He gathers himself.
        me.shape = { ...me.shape, bh: me.target.bh - 2, bw: me.target.bw + 1 }; me.target = { ...me.target, bh: me.target.bh - 2 };
        p.eyes = 'center';
        await wait(200 * quick, g);
      });
      unshod(me, dir);
      const x0 = me.x, y0 = me.y;
      fx.burst(x0, y0, s, DUST, 5, 7, 8, 300);
      me.rotAround = 'center';
      await animate(clamp(330 + 50 * Math.sqrt(far), 440, 900) * (quick < 1 ? 0.8 : 1), g, t => {
        const to = goal(), u = lerp(t, hang(t), 0.35), at = archTo(x0, y0, { x: to.x, y: to.y - 2 * s1 }, over + 3 * s, u);
        stand(to.x, to.y, s1);
        me.x = at.x; me.y = at.y;
        me.s = Math.round(lerp(s, s1, clamp((u - 0.5) / 0.3, 0, 1)));
        me.rot = -dir * 0.3 * clamp(at.steep, -0.4, 1) * Math.min(1, 6 * (1 - t));
        p.tail = -0.4 * at.steep * Math.sin(Math.PI * t);
      });
      // In.
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0, rotAround: 'feet' });
      p.tail = 0;
      props.delete(boots);
      shod(me, dir);
      me.shape = { ...me.shapes.sideSquash };
      fx.burst(me.x, me.y, s1, DUST, 5, 7, 8, 300);
      const there = keptAt(g, goal);
      await wait(260 * quick, there);
      setShape(me, 'normal', 'front');
      await wait(200 * quick, there);
    } finally {
      if (boots) props.delete(boots);
      if (isCurrent(g)) {
        Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
        Object.assign(p, { variant: null, legs: 'stand', tail: 0, armR: 'side', eyes: 'center' });
        if (me.target.leg === 0) { setShape(me, 'normal', 'front'); snapShape(me); }
      }
    }
  },
};
