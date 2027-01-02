// Two places sewn together (Frankenstein's Monster): it's how he was made, so it's how he gets about. He throws his
// needle over there, and it leaves a seam behind it, right across the screen. Then he pulls the thread tight, and the
// two places are one: along the seam he goes, and stitch by stitch it comes undone behind him.

import { wait, animate, clamp, lerp, rand, easeInOut, easeOut, isCurrent } from '../core.js';
import { setShape, snapShape, spotPoint, spotScale, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { placeOn } from './footing.js';
import { drawNeedle, drawSeam, drawThread, lookOf, THREAD } from './sewparts.js';

const HAND = 7;                  // how high over the ground the seam goes (his pixels)

export default {
  label: 'Sews together',
  size: 'big',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot), here = placeOn(from, me.x, me.y);
    let end = spotPoint(me, spot);
    if (!end) return;
    const there = () => (end = spotPoint(me, spot) || end), dir = Math.sign(end.x - me.x) || 1;
    // The seam's two ends: his hand here, and the same place there. sewn: how far it goes; undone: how far it's gone again.
    const a = () => { const q = here(); return { x: q.x + dir * 5 * s0, y: q.y - HAND * s0 }; }, b = () => { const q = there(); return { x: q.x, y: q.y - HAND * s1 }; };
    const seam = { kind: 'seam', owner: me, sewn: 0, undone: 0, needle: true, tail: null, drawFront(now) {
      const A = a(), B = b();
      drawSeam(me, A, B, seam.undone, seam.sewn, now);
      const tip = { x: lerp(A.x, B.x, seam.sewn), y: lerp(A.y, B.y, seam.sewn) };
      if (seam.tail) drawThread(me, seam.tail(), tip, now, seam.slack);
      if (seam.needle) drawNeedle(me, tip.x, tip.y, Math.atan2(B.x - A.x, A.y - B.y), now);
    }, slack: 0 };
    const hand = () => ({ x: me.x + dir * 5.5 * s0, y: me.y - (HAND - 1) * s0 });
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      if (dir > 0) p.armR = 'up'; else p.armL = 'up';
      await wait(200, g);
      props.add(seam);
      seam.tail = hand;
      await wait(260, g);
      const dist = Math.hypot(end.x - me.x, end.y - me.y) / s0;
      if (dir > 0) p.armR = 1.4; else p.armL = 1.4;
      pulse(me, 'stretch');
      // The needle goes over, in and out.
      await animate(clamp(dist * 9, 460, 1100), g, t => { seam.sewn = t; const q = here(); me.x = q.x; me.y = q.y; });
      seam.needle = false;
      { const B = b(); fx.star(B.x, B.y, 420); }
      // Once more, tight.
      for (let k = 0; k < 2; k++) {
        p.armL = p.armR = 0.5; pulse(me, 'squash'); await wait(130, g);
        p.armL = p.armR = 1.4; await wait(150, g);
      }
      seam.tail = null;
      p.legs = 'kick'; p.eyes = 'wide';
      let popped = 0;
      const n = Math.floor(dist / 6);
      await animate(clamp(dist * 11, 520, 1500), g, t => {
        const k = easeInOut(t), A = here(), B = there();
        Object.assign(me, { x: lerp(A.x, B.x, k), y: lerp(A.y, B.y, k), s: k < 0.5 ? s0 : s1 });
        me.rot = dir * 0.22 * Math.sin(Math.PI * t);
        seam.undone = k;
        for (; popped < k * n; popped++) fx.emit({ kind: 'square', x: me.x - dir * 4 * me.s, y: me.y - HAND * me.s, vx: -dir * rand(2, 6) * me.s, vy: -rand(2, 7) * me.s, g: 30 * me.s, life: 520, size: 0.8, color: lookOf(me).color(THREAD, 0, 0, 0) });
      });
    } finally {
      props.delete(seam);
      me.rot = 0;
      if (isCurrent(g)) Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
    }
    Object.assign(me, { x: end.x, y: end.y, s: s1 });
    snapShape(me);
    pulse(me, 'squash');
    await wait(160, g);
    // The end of the thread, bitten off.
    const rest = { kind: 'thread', owner: me, k: 0, drawFront(now) { const x = me.x + dir * 2 * me.s, y = me.y - 6 * me.s; drawThread(me, { x, y: y + rest.k * 5 * me.s }, { x: x + dir * 2 * me.s, y: y + (3 + rest.k * 3) * me.s }, now); } };
    props.add(rest);
    try {
      p.eyes = 'down'; await wait(170, g);
      await animate(260, g, t => { rest.k = easeOut(t) * t; });
    } finally { props.delete(rest); if (isCurrent(g)) p.eyes = 'center'; }
    await wait(100, g);
  },
};
