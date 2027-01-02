// The Earth-Shaker (Poseidon's oldest name, Ennosigaios): it faces you and raises its trident high
// while the ground starts to tremble, pebbles dancing on it, then drives the butt down into the
// ground. The earth shakes: everyone on screen is jolted, a shockwave rolls out, and a crack races
// along the ground to the pest with sea water welling up in it. Under the pest the ground heaves
// and bursts open, and a geyser of water and rock shoots up and throws it high; it tumbles down and
// is gone. (If the pest stands somewhere else, the quake reaches it all the same: the ground under
// it bursts open without a crack running there.)
//
// It needs a trident (or a spear) it carries upright (weapons.js); the water takes its outfit's
// colors (water.js); the blow itself is Ares's slam (warleap.js).

import { bystander } from '../records.js';
import { recipient, standingBy } from './recipient.js';
import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, cast } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { fist, groundOf, onSurfaceOf } from './weapons.js';
import { slam } from './warleap.js';
import { waterOf, column, splash, drops } from './water.js';

const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];
const RUBBLE = ['#8C7B6B', '#6E5F51', '#A89584'];
const CRACK = '#3E3229';

// Everyone on screen who's standing about (not on the move, held, asleep or at home) shakes for
// ms, `power` of their pixels up and down, harder at first. Returns a promise for when it's over.
export function shakeEveryone(me, g, ms, power = 1) {
  const shaken = cast.filter(o => standingBy(me, o, o.alpha >= 0.5) && bystander(o, 'pose'))
    .map(o => ({ o, here: recipient(o), before: o.bob, last: o.bob }));
  return animate(ms, g, t => {
    for (const q of shaken) {
      const o = q.o;
      if (!q.here() || o.bob !== q.last || q.done) continue;
      if (!bystander(o, 'pose')) { o.bob = q.before; q.done = true; continue; }
      o.bob = q.last = Math.round(Math.sin(t * ms / 28 + o.x) * power * (1 - t) * o.s);
    }
  }).finally(() => { for (const { o, here, last, before, done } of shaken) if (!done && here() && o.bob === last) o.bob = before; });
}

// A crack in the ground at y, racing from x0 to x1 over `run` ms: a jagged dark line with sea water
// welling up in it and a puff of dust at its front, closing again after a while.
function crackRun(me, x0, x1, y, water, run) {
  const s = me.s, t0 = clockNow(), n = Math.max(1, Math.round(Math.abs(x1 - x0) / s)), way = Math.sign(x1 - x0) || 1;
  let r = 0;
  const cells = Array.from({ length: n }, () => { if (Math.random() < 0.3) r = clamp(r + (Math.random() < 0.5 ? -1 : 1), 0, 2); return r; });
  const prop = { kind: 'crack', owner: me, alpha: 1, draw(now) {
    const age = now - t0, shown = Math.min(n, Math.round(n * age / run)), k = clamp(1 - (age - run - 900) / 700, 0, 1);
    if (k <= 0) { props.delete(prop); return; }
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * k;
    for (let c = 0; c < shown; c++) {
      const x = Math.round(x0 + way * c * s - s / 2), wet = age > (c / n) * run + 160;
      ctx.fillStyle = CRACK; ctx.fillRect(x, Math.round(y + cells[c] * s - s), s, Math.max(1, Math.round(s * 0.7)));
      if (wet && c % 3 !== 1) { ctx.fillStyle = c % 2 ? water[1] : water[2]; ctx.fillRect(x, Math.round(y + cells[c] * s - s), s, Math.max(1, Math.round(s * 0.4))); }
    }
    ctx.globalAlpha = a;
    if (shown < n && Math.random() < 0.7) fx.emit({ kind: 'square', x: x0 + way * shown * s, y: y - s, vx: rand(-6, 6) * s, vy: -rand(4, 12) * s, g: 50 * s,
      life: rand(300, 480), size: rand(0.5, 0.9), color: pick(DUST), shrink: true, fade: 0.9 });
  } };
  props.add(prop);
}

export default {
  label: 'Earthquake',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, water = waterOf(me), dir = Math.sign(mite.x - me.x) || 1;
    const ground = () => groundOf(mite);
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(160, g);
    let geyser = null, shaking = null;
    try {
      // Up goes the trident, high over its head, and it rises into the air with it, trembling with
      // the power of it, while the ground starts to tremble too.
      me.moving = true;
      await animate(900, g, t => {
        const k = easeInOut(Math.min(1, t * 1.4));
        p.armR = lerp(0, Math.PI, k); p.armL = k > 0.5 ? 'up' : 'side';
        me.jump = 7 * s * easeInOut(t) + Math.round(Math.sin(t * 70) * 0.4 * t * s);
        me.rot = Math.sin(t * 60) * 0.015 * t;
        if (Math.random() < 0.6 * t) fx.emit({ kind: 'square', x: me.x + rand(-14, 14) * s, y: me.y - s, vy: -rand(4, 9) * s, g: 60 * s, life: 300, size: rand(0.4, 0.7), color: pick(RUBBLE), fade: 1 });
        if (Math.random() < 0.5 * t) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - rand(0, 2) * s, vy: -rand(8, 16) * s, life: 300, size: rand(0.4, 0.6), color: pick(water.slice(0, 3)), fade: 1 });
      });
      p.eyes = 'wide';
      pulse(me, 'stretch');
      await wait(200, g);
      // Down it comes: the butt into the ground, and the earth shakes.
      const high = me.jump;
      await animate(150, g, t => { me.jump = high * (1 - t * t); p.armR = lerp(Math.PI, 0, t * t); p.armL = t > 0.5 ? 'side' : 'up'; });
      me.jump = 0; me.rot = 0; me.moving = false;
      p.eyes = dir > 0 ? 'right' : 'left';
      const hit = { x: fist(me).x, y: me.y };
      pulse(me, 'squash');
      slam(me, hit.x, hit.y, 1.1);
      drops(me, hit.x, hit.y, water, { n: 6, speed: 18 });
      shaking = shakeEveryone(me, g, 1200, 1.2);
      shaking.catch(() => {});
      // A crack races along the ground to the pest, water welling up in it (when it's on the same
      // surface: else the quake reaches it all the same).
      const level = Math.abs(ground() - me.y) < 2 * s;
      const run = clamp(Math.abs(mite.x - hit.x) / (90 * s), 0.25, 0.7) * 1000;
      if (level) crackRun(me, hit.x + dir * 2 * s, onSurfaceOf(mite, mite.x, 2 * s), me.y, water, run);
      await animate(run, g, t => { me.rot = Math.sin(t * 50) * 0.02 * (1 - t); });
      me.rot = 0;
      // Under the pest the ground heaves...
      for (let k = 0; k < 8; k++) fx.emit({ kind: 'square', x: mite.x + rand(-4, 4) * s, y: ground() - s, vy: -rand(6, 12) * s, g: 70 * s, life: rand(260, 380), size: rand(0.5, 0.8), color: pick(RUBBLE), fade: 1 });
      await wait(220, g);
      // ...and bursts open: a geyser of water and rock throws it high.
      const at = { x: mite.x, y: ground() };
      slam(me, at.x, at.y, 0.8);
      geyser = column(me, at.x, at.y, water, { w: 3, h: 0, front: true });
      for (let k = 0; k < 10; k++) fx.emit({ kind: 'square', x: at.x + rand(-2, 2) * s, y: at.y - s, vx: rand(-14, 14) * s, vy: -rand(16, 30) * s, g: 70 * s,
        life: rand(500, 750), size: rand(0.6, 1.1), color: pick(RUBBLE), fade: 1 });
      mite.hit = 1;
      mite.ledge = null;
      const tall = clamp((at.y - 14 * s) / s, 10, 26);
      await animate(200, g, t => { geyser.h = tall * easeOut(t); mite.x = at.x; mite.y = geyser.top().y; });
      await animate(320, g, t => { geyser.h = tall + Math.sin(t * 20) * 0.6; mite.y = geyser.top().y - Math.sin(Math.PI * t) * 3 * s; mite.face = Math.floor(t * 8) % 2 ? 1 : -1; });
      // It tumbles off, and the geyser falls back.
      const x0 = mite.x, y0 = mite.y, away = dir;
      await animate(560, g, t => {
        geyser.h = tall * (1 - easeInOut(t));
        mite.x = x0 + away * 12 * s * t;
        mite.y = lerp(y0, at.y, t * t) - Math.sin(Math.PI * t) * 6 * s;
        mite.face = Math.floor(t * 10) % 2 ? 1 : -1;
        mite.hit = t < 0.3 ? 1 : 0;
      });
      props.delete(geyser); geyser = null;
      splash(me, mite.x, at.y, water, 1.2);
      killMite(mite);
      await shaking;
      shaking = null;
      await wait(300, g);
    } finally {
      if (geyser) props.delete(geyser);
      Object.assign(p, { armR: 'side', armL: 'side', eyes: 'center' });
      me.rot = 0; me.jump = 0; me.moving = false;
    }
    if (mite.alive) killMite(mite);
    await wait(180, g);
  },
};
