// Out of hearts, Duolingo's way (Duo): a pest gets three hearts over its head, like the lives in a
// lesson, and loses one with every mistake. Duo marches up to it side-on and smacks it with its
// wing (a heart breaks), smacks it again when it comes back (another heart), and when it tries once
// more, out of hearts, a peck finishes it. In a duel the other gets one heart, which breaks when
// Duo's smack lands.

import { wait, animate, clamp, rand } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { walkOn, baseOf } from '../travel.js';
import { heartPx, overHead } from './hearts.js';
import { groundLift } from './roll.js';
import { pop } from './streak.js';

const RED = ['#FFB2B2', '#FF4B4B', '#D33131'], GREY = ['#F2F2F2', '#E5E5E5', '#AFAFAF'];   // a heart: shine, color, shade
const HIT = ['#FFFFFF', '#FF4B4B'];          // and a bit of the pest's own color
const CLOSE = 7;                 // how near the pest comes for a smack, from its middle (its pixels)
const BACK = -1.1, SMACK = 1.4;  // its wing drawn back and swung forward (arm angles)
const LEAN = 0.5;                // how far it leans in to peck (radians)
const PECK = 8;                  // where its beak comes down, from its middle (its pixels)
const REACH = 12;                // a duel's smack this close (its pixels) breaks the other's heart

// n hearts in a row over the pest's head, drawn in front of everyone: `left` of them still red,
// popping in with k (0..1).
function heartsOver(me, mite, n) {
  const h = { kind: 'hearts', owner: me, n, left: n, k: 0 };
  h.drawFront = now => {
    if (h.k <= 0) return;
    const u = Math.max(1, Math.round(me.s * 0.5)), at = overHead(mite, me.s, 3), step = 6 * u * h.k;
    for (let i = 0; i < n; i++) {
      blit(heartPx(1, i < h.left ? RED : GREY), at.x + (i - (n - 1) / 2) * step, at.y, Math.max(1, Math.round(u * h.k)), now, null);
    }
  };
  props.add(h);
  return h;
}

// The last red heart breaks: its two halves fall away and it's grey.
function breakHeart(me, mite, h) {
  if (h.left <= 0) return;
  h.left--;
  const u = Math.max(1, Math.round(me.s * 0.5)), at = overHead(mite, me.s, 3), x = at.x + (h.left - (h.n - 1) / 2) * 6 * u;
  const half = heartPx(1, RED), left = half.filter(([c]) => c < 0), right = half.filter(([c]) => c >= 0);
  for (const [art, dir] of [[left, -1], [right, 1]]) {
    fx.emit({ kind: 'sprite', art, x: x + dir * u, y: at.y, vx: dir * rand(5, 9) * me.s, vy: -rand(4, 8) * me.s, g: 40 * me.s, life: 600, scale: u, fade: 1 });
  }
}

// Leans from angle `from` to `to` over ms, turning around its middle and lifted so its lowest point stays down.
const lean = (g, dir, from, to, ms) => animate(ms, g, t => {
  const me = g.me, a = dir * (from + (to - from) * t);
  me.rot = a; me.jump = groundLift(me, a) * me.s;
});

export default {
  label: 'Takes its hearts',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, reach = CLOSE * s, duel = !!mite.foe;
    const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null, geo = base?.geom();
    const hearts = heartsOver(me, mite, duel ? 1 : 3);
    me.moving = true;
    try {
      // Up to it, as it comes too, its hearts popping up over its head.
      animate(260, g, t => { hearts.k = pop(t); }).catch(() => {});
      if (geo) {
        const x = clamp((me.x + mite.x) / 2 - dir * reach / 2, geo.x1 + 6 * s, geo.x2 - 6 * s);
        miteTo(g, mite, x + dir * reach, 600).catch(() => {});
        me.hurry = true;
        try { await walkOn(base, x, g, { stayTurned: true }); } finally { me.hurry = false; }
      }
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(150, g);
      // Smacks with its wing: a heart for each (two for a pest, the only one in a duel).
      for (let k = 0; k < (duel ? 1 : 2); k++) {
        await animate(170, g, t => { p.armR = BACK * t; });
        await animate(90, g, t => { p.armR = BACK + (SMACK - BACK) * t * t; });
        mite.hit = 1;
        fx.burst(mite.x, mite.y - 2 * s, s, [...HIT, mite.colors[0]], 6, 7, 30, 280);
        if (!duel || Math.abs(mite.x - me.x) < REACH * s) breakHeart(me, mite, hearts);
        await miteTo(g, mite, mite.x + dir * 6 * s, 160);
        mite.hit = 0;
        await animate(160, g, t => { p.armR = SMACK * (1 - t); });
        p.armR = 'side';
        // It comes again.
        await miteTo(g, mite, me.x + dir * (k === (duel ? 0 : 1) ? PECK : CLOSE) * s, 320);
      }
      // Out of hearts: a peck, and that's it.
      me.rotAround = 'center';
      await lean(g, dir, 0, LEAN, 110);
      fx.burst(mite.x, mite.y - 2 * s, s, [...HIT, mite.colors[0]], 8, 8, 30, 320);
      if (!duel) breakHeart(me, mite, hearts);
      await wait(120, g);
      killMite(mite);
      await lean(g, dir, LEAN, 0, 220);
      await animate(200, g, t => { hearts.k = 1 - t; });
    } finally {
      props.delete(hearts);
      me.moving = false; me.rot = 0; me.jump = 0; me.rotAround = 'feet'; p.armR = 'side';
      const q = base?.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };   // it stays where it fought
    }
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
