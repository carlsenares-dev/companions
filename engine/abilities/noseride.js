// Pinocchio's way of going far: "I'm not going anywhere." The nose shoots out of his face all the way to where he isn't
// going, sticks there, and goes in again with him on the other end of it.

import { wait, animate, lerp, clamp, easeOut, isCurrent } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { longNose, chips, sideOn } from './longnose.js';
import { placeOn, settingOff, onSpot } from './footing.js';

const LEFT = 3;                  // how much of it is still out when he gets there (his pixels)

export default {
  label: "Nose ride",
  size: 'big',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot);
    let end = spotPoint(me, spot);
    if (!end) return;
    const from = placeOn(start, me.x, me.y), dir = Math.sign(end.x - me.x) || 1;
    let nose = null;
    const goal = () => (end = spotPoint(me, spot) || end);
    // Where it sticks: in the edge he is going to, a little under the top.
    const mark = () => { const q = goal(); return { x: q.x, y: q.y + s1 }; };
    try {
      sideOn(me, dir);
      nose = longNose(me);
      p.eyes = 'center';
      await settingOff(g, start, from, async g => {
        say(g, "I'm not going anywhere.", 1300).catch(() => {});
        await wait(850, g);
        // He leans back, so that it points there.
        const q = mark(), r = nose.root(), a = Math.atan2(r.y - q.y, Math.abs(q.x - r.x)), lean = clamp(a, -0.5, 0.8) * 0.6;
        me.rotAround = 'feet';
        await animate(260, g, t => { me.rot = -dir * lean * easeOut(t); });
        const aim = () => { const m = mark(), o = nose.root(), x = dir * (m.x - o.x), y = o.y - m.y; nose.angle = Math.atan2(y, x) + dir * me.rot; return Math.hypot(x, y) / me.s; };
        p.eyes = 'wide';
        const far = aim();
        await animate(clamp(far * 3.2, 260, 620), g, t => { nose.len = aim() * t * t; });
        nose.len = aim();
        nose.shake(0.012);
        chips(me, nose.tip(), 7, -dir);
        fx.puff(nose.tip().x, nose.tip().y, s1);
        await animate(320, g, () => { nose.len = aim(); });
      });
      // In it goes, and he with it, legs behind him.
      const r0 = nose.root(), off = { x: r0.x - me.x, y: r0.y - me.y }, a0 = { ...r0 }, far = Math.hypot(mark().x - r0.x, mark().y - r0.y) / s0;
      p.legs = 'kick'; p.armR = -1.3;
      await animate(clamp(far * 7, 480, 1300), g, t => {
        me.s = Math.round(lerp(s0, s1, t));
        const m = mark(), k = t * t * (1.4 - 0.4 * t), d = Math.hypot(m.x - a0.x, m.y - a0.y) || 1, s = me.s;
        const stop = { x: m.x - (m.x - a0.x) / d * LEFT * s1, y: m.y - (m.y - a0.y) / d * LEFT * s1 };
        me.x = lerp(a0.x, stop.x, k) - off.x * s / s0; me.y = lerp(a0.y, stop.y, k) - off.y * s / s0;
        const o = nose.root(), x = dir * (m.x - o.x), y = o.y - m.y;
        nose.angle = Math.atan2(y, x) + dir * me.rot; nose.len = Math.hypot(x, y) / s;
        p.stride = t * 9;
      });
      // A last tug over the edge, and out it comes.
      const a = { x: me.x, y: me.y, rot: me.rot, len: nose.len, up: nose.angle };
      chips(me, nose.tip(), 5, -dir);
      p.legs = 'stand'; p.armR = 'up';
      await animate(340, g, t => {
        const q = goal();
        me.x = lerp(a.x, q.x, t); me.y = lerp(a.y, q.y, t) - 7 * s1 * 4 * t * (1 - t);
        me.rot = a.rot * (1 - t);
        nose.len = a.len * (1 - t); nose.angle = a.up * (1 - t);
      });
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      nose.len = 0;
      const there = onSpot(g, spot);
      p.armR = 'side';
      pulse(me, 'sideSquash');
      fx.puff(me.x, me.y, s1);
      p.eyes = 'left'; await wait(260, there); p.eyes = 'right'; await wait(260, there);
      p.eyes = 'center'; await wait(200, there);
    } finally {
      nose?.end();
      if (isCurrent(g)) {
        Object.assign(me, { rot: 0, rotAround: 'feet', bob: 0 });
        Object.assign(p, { legs: 'stand', armR: 'side', stride: 0, eyes: 'center' });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
