// The quickest punch there is (Kapow). Its eyes, which never agree on anything, both look at the pest. A club is
// drawn back. That's all anyone ever sees: there's a flash, for the water boils where it hits, and the club is where
// it was. The pest is still standing there. It takes a moment until it notices, and then it's gone.
//
// Its design has the side looks "cock" (the club drawn back) and "armless" (the club away: strike() draws it).
// Shared: strike() and flash() (gentlefive.js, punchoff.js), RAINBOW, shoulder.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { miteTo } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { knockFlying } from './knockback.js';
import { groundOf, shove } from './weapons.js';

export const RAINBOW = ['#FF5D6C', '#FF9A3C', '#FFE14A', '#4FD67A', '#3FB4FF', '#6A7BFF', '#D06BFF'];
const CLUB = ['.RRR.', 'RxxRR', 'RxRRR', '.RRr.'];
const FLASH = 640;                            // how long the flash and its ring are there, ms

// Where the club sits, side-on.
export const shoulder = me => ({ x: me.x + me.face * 5 * me.s, y: me.y - me.jump - 4 * me.s });

// The flash at x, y: white, a star, and a ring in all colors running out. `size` 1 is a proper one.
export function flash(me, x, y, size = 1) {
  const s = me.s, t0 = clockNow(), X = Math.round(x), Y = Math.round(y);
  const prop = { kind: 'punchflash', owner: me, alpha: 1, drawFront(now) {
    const t = (now - t0) / FLASH, ctx = env.ctx, a = ctx.globalAlpha;
    if (t >= 1) { props.delete(prop); return; }
    const cell = (c, r) => ctx.fillRect(X + Math.round(c) * s, Y + Math.round(r) * s, s, s);
    // The ring: seven bands, one inside the other, thin and broken up as they run out.
    const out = easeOut(Math.min(1, t * 1.15)) * 17 * size;
    for (let k = 0; k < 7; k++) {
      const r = out - k * 0.9 * size;
      if (r < 2) continue;
      ctx.globalAlpha = a * clamp(1.25 - t * 1.25, 0, 1);
      ctx.fillStyle = RAINBOW[k];
      const n = Math.max(10, Math.round(r * 6.5));
      for (let i = 0; i < n; i++) if (t < 0.45 || (i + k) % 3) cell(Math.cos(i / n * 2 * Math.PI) * r, Math.sin(i / n * 2 * Math.PI) * r * 0.85);
    }
    // The light: a ball for a blink, then a star that shrinks.
    if (t < 0.42) {
      const b = t < 0.1 ? 5.5 * size : 5.5 * size * (1 - (t - 0.1) / 0.32), long = b * 2;
      ctx.globalAlpha = a;
      for (let r = -Math.ceil(b); r <= b; r++) for (let c = -Math.ceil(b); c <= b; c++) {
        const d = Math.hypot(c, r);
        if (d <= b) { ctx.fillStyle = d < b * 0.65 ? '#FFFFFF' : '#FFF6B8'; cell(c, r); }
      }
      ctx.fillStyle = '#FFFFFF';
      for (let k = 1; k <= long; k++) for (const [c, r] of [[k, 0], [-k, 0], [0, k], [0, -k], [k * 0.6, k * 0.6], [-k * 0.6, k * 0.6], [k * 0.6, -k * 0.6], [-k * 0.6, -k * 0.6]]) cell(c, r);
    }
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  // The bubbles the blow leaves in the water.
  for (let i = 0; i < Math.round(9 * size); i++) {
    const c = RAINBOW[i % 7], k = rand(0, Math.PI * 2);
    fx.emit({ kind: 'sprite', art: [[0, -1, c], [-1, 0, c], [1, 0, c], [0, 1, c]], x: x + Math.cos(k) * rand(1, 4) * s, y: y + Math.sin(k) * rand(1, 4) * s, vx: Math.cos(k) * rand(3, 12) * s * size, vy: (Math.sin(k) * rand(3, 9) - 5) * s * size, life: rand(500, 900), scale: Math.max(1, Math.round(s * 0.5)), wobble: true });
  }
  return prop;
}

export function punchArm(me, at) {
  const s = me.s, from = shoulder(me);
  const color = k => me.look.color('@' + k, 0, 0, clockNow());
  return { kind: 'punch', owner: me, alpha: 1, drawFront() {
    const ctx = env.ctx, d = Math.hypot(at.x - from.x, at.y - from.y), n = Math.max(1, Math.ceil(d / s));
    for (let i = 0; i <= n; i++) {            // the streak it leaves
      ctx.fillStyle = RAINBOW[Math.min(6, Math.floor(i / n * 7))];
      const x = lerp(from.x, at.x, i / n), y = lerp(from.y, at.y, i / n);
      ctx.fillRect(Math.round(x - s / 2), Math.round(y - 1.5 * s), s, 3 * s);
    }
    for (const [r, row] of CLUB.entries()) for (const [c, k] of [...row].entries()) if (k !== '.') { ctx.fillStyle = color(k); ctx.fillRect(Math.round(at.x) + (me.face > 0 ? c - 4 : -c) * s, Math.round(at.y) + (r - 2) * s, s, s); }
  } };
}

// The blow itself, at `at` (a point): the club is out there for less than a tenth of a second, and back.
export async function strike(g, at, size = 1) {
  const me = g.me, p = me.pose, arm = punchArm(me, at);
  try {
    p.variant = 'armless';
    props.add(arm);
    flash(me, at.x, at.y, size);
    await wait(75, g);
  } finally { props.delete(arm); }
  p.variant = null;
}

export default {
  label: 'Flash punch',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s;
    try {
      if (!mite.foe) await miteTo(g, mite, me.x + (Math.sign(mite.x - me.x) || 1) * 14 * s, 600);
      const dir = Math.sign(mite.x - me.x) || 1;
      turnTo(me, dir);
      if (Math.abs(mite.x - me.x) > 15 * s) await shove(g, mite.x - dir * 14 * s, 180, easeOut);
      // Both eyes on it. That's never a good sign.
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(mite.foe ? 160 : 420, g);
      p.variant = 'cock';
      await animate(mite.foe ? 200 : 380, g, t => { me.bob = -Math.round(Math.abs(Math.sin(t * 9)) * 0.5 * s); });
      me.bob = 0;
      const at = { x: mite.x - dir * 2 * s, y: Math.min(groundOf(mite) - 3 * s, mite.y - 3 * s) };
      await strike(g, at, mite.mode === 'off' && mite.way === 'back' ? 0.35 : 1);
      // It hasn't noticed yet.
      p.eyes = 'center';
      if (!mite.foe) { await wait(720, g); await animate(260, g, t => { mite.face = Math.floor(t * 4) % 2 ? 1 : -1; }); }
      const flown = knockFlying(g, mite, dir, { far: mite.foe ? 26 : 46, high: 15, ms: mite.foe ? 700 : 900 });
      // A little smoke off the club.
      const q = shoulder(me);
      fx.burst(q.x, q.y - 2 * s, s, ['#FFFFFF', '#DAD6EE'], 5, 3, -8, 700);
      await flown;
      await wait(250, g);
    } finally { Object.assign(p, { variant: null, eyes: 'center' }); me.bob = 0; }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
