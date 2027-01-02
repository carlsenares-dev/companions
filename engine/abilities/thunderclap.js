// A thunderclap: it turns side-on to the pest and raises its thunderbolt high, and two strokes of
// lightning come down out of the sky into it, charging it. Then it brings it down hard and strikes
// the ground before it: BOOM. A flash goes up where it struck, the ground cracks, a ring of dust
// bursts out, and the thunder races off along the ground both ways as a wave of crackling
// lightning; anyone near jumps. Where the wave reaches the pest it's blasted off its feet,
// tumbling through the air, and gone where it comes down.
//
// It needs block arms and a thunderbolt it carries (weapons.js); the lightning is its outfit's
// (lightning.js); the ground's crack and dust are a war god's heavy blow (slam, warleap.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, holdAt, carryAngle, groundOf, onSurface } from './weapons.js';
import { upTo } from './heavyblow.js';
import { lightningOf, bolt, flash, zap, scorch, crackle, jagged, drawLightning } from './lightning.js';
import { boltTip } from './thunderbolt.js';
import { slam } from './warleap.js';

const UP = 3.4, STRUCK = 0.95;          // the arm raised high, and down striking the ground (radians out from hanging)
const AHEAD = 8;                        // where it strikes the ground, its pixels before it
const SPEED = 120;                      // how fast the wave races out, its pixels per second

// A wave of lightning racing out along the ground at y from x both ways, `reach` of its pixels
// (`far` toward `way`): the ground lit up behind its front, fading, and lightning crackling up
// off its front. onFront(x) is told where its front is on that side every frame. Drawn in front
// of everyone.
export function lightningWave(me, x, y, { reach = 30, far = reach, way = 1, colors = lightningOf(me), onFront = () => {} } = {}) {
  const s = me.s, t0 = clockNow(), ms = (Math.max(reach, far) / SPEED) * 1000;
  const prop = { kind: 'lightningWave', owner: me, alpha: 1, drawFront(now) {
    const t = (now - t0) / ms, ctx = env.ctx, a = ctx.globalAlpha;
    if (t >= 1.3) { props.delete(prop); return; }
    const paths = [], widths = [];
    for (const side of [-1, 1]) {
      const span = (side === way ? far : reach) * s, k = Math.min(1, t * Math.max(reach, far) * s / span), front = x + side * k * span;
      if (side === way) onFront(front);
      const lit = Math.round(Math.abs(front - x) / s);                  // the ground behind its front, glowing and fading
      for (let c = 0; c <= lit; c++) {
        const behind = (lit - c) / 10, fade = Math.max(0, 1 - behind) * (1 - Math.max(0, t - 1) / 0.3);
        if (fade <= 0) continue;
        ctx.globalAlpha = a * fade * 0.8;
        ctx.fillStyle = c === lit ? colors[0] : colors[behind < 0.3 ? 2 : 3];
        ctx.fillRect(Math.round(x + side * c * s - s / 2), Math.round(y - s), s, s);
      }
      ctx.globalAlpha = a;
      if (k >= 1) continue;
      paths.push(jagged({ x: front, y: y - s }, { x: front + side * rand(-1, 2) * s, y: y - rand(4, 8) * s }, s, 1.5, 2)); widths.push(2);
      paths.push(jagged({ x: front - side * rand(3, 6) * s, y: y - s }, { x: front, y: y - rand(2, 4) * s }, s, 1.2, 1.5)); widths.push(1);
      if (Math.random() < 0.7) fx.emit({ kind: 'square', x: front, y: y - rand(0, 2) * s, vx: side * rand(10, 24) * s, vy: -rand(4, 14) * s, g: 40 * s,
        life: rand(220, 380), size: rand(0.35, 0.6), color: colors[Math.floor(rand(0, 4))], shrink: true, fade: 1 });
    }
    if (paths.length) drawLightning(paths, s, colors, 1, now, widths);
  } };
  props.add(prop);
  return prop;
}

// Thrown up and away off its surface, tumbling, and gone where it comes down (also by the aegis).
export async function blasted(g, mite, dir) {
  const s = mite.s, x0 = mite.x, y0 = mite.y, far = 24 * s, high = upTo(mite, 18) * s;
  mite.ledge = null;
  await animate(720, g, t => {
    mite.x = x0 + dir * far * easeOut(t);
    mite.y = y0 - high * 4 * t * (1 - t);
    mite.face = Math.floor(t * 14) % 2 ? 1 : -1;
    mite.hit = t < 0.25 ? 1 : 0;
  });
  killMite(mite);
}

export default {
  label: 'Thunderclap',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = lightningOf(me), tempo = g.tempo ?? 1, a0 = carryAngle(me);
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    let charged = null, flight = null;
    try {
      // Up goes the bolt, high, and the sky strikes into it twice.
      p.grip = weaponOf(me);
      await animate(380, g, t => { const k = easeInOut(t); holdAt(me, lerp(0, UP, k), lerp(a0, -0.45, k)); me.rot = -dir * 0.05 * k; });
      p.eyes = 'up';
      for (let k = 0; k < 2; k++) {
        const sky = { x: boltTip(me).x + (k ? 1 : -1) * rand(8, 14) * s, y: Math.max(-4 * s, boltTip(me).y - 34 * s) };
        bolt(me, () => sky, () => boltTip(me), { grow: 60, hold: 120, fade: 140, forks: 0, width: 1, jag: 2.2, step: 4, colors, tempo });
        await wait(60, g);
        flash(me, boltTip(me).x, boltTip(me).y, 5, 200, colors);
        zap(me, boltTip(me).x, boltTip(me).y, 6, 12, colors);
        await wait(200, g);
      }
      charged = crackle(me, () => boltTip(me, 0.6), { r: 4, every: 50, colors, sparks: 0.8 });
      await animate(260, g, t => holdAt(me, UP + 0.12 * easeOut(t), -0.45 - 0.15 * t));
      // Down it comes, hard, onto the ground before it.
      await animate(130, g, t => { const k = t * t; holdAt(me, lerp(UP + 0.12, STRUCK, k), lerp(-0.6, Math.PI - 0.6, k)); me.rot = dir * lerp(-0.05, 0.12, k); });
      charged.stop(); charged = null;
      p.eyes = dir > 0 ? 'right' : 'left';
      const at = { x: onSurface(me, me.x + dir * AHEAD * s), y: me.y };
      pulse(me, 'sideSquash');
      flash(me, at.x, at.y - 2 * s, 9, 300, colors);
      bolt(me, () => at, () => ({ x: at.x + dir * rand(1, 4) * s, y: at.y - 14 * s }), { grow: 40, hold: 100, fade: 200, forks: 1, width: 2, jag: 2, step: 3, colors, tempo });
      zap(me, at.x, at.y - s, 18, 24, colors);
      slam(me, at.x, at.y, 1.2);
      scorch(me, at.x, at.y, { wide: 3 });
      // The thunder races off along the ground, and blasts the pest off its feet.
      const reach = clamp(Math.abs(mite.x - at.x) / s + 6, 26, 90);
      lightningWave(me, at.x, at.y, { reach: 26, far: reach, way: dir, colors, onFront: x => {
        if (flight || !mite.alive || (mite.x - x) * dir > 2 * s) return;
        const q = { x: mite.x, y: groundOf(mite) };
        flash(me, q.x, q.y - 2 * s, 7, 240, colors);
        zap(me, q.x, q.y - 2 * s, 10, 16, colors);
        fx.burst(q.x, q.y - 2 * s, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 10, 30, 360);
        mite.hit = 1;
        flight = blasted(g, mite, dir);
        flight.catch(() => {});
      } });
      await animate(420, g, t => { me.bob = Math.round(Math.sin(t * Math.PI * 6) * (1 - t) * 0.6 * s); });
      me.bob = 0;
      const until = clockNow() + (reach / SPEED) * 1000;
      while (!flight && mite.alive && clockNow() < until) await wait(30, g);
      if (flight) await flight;
      // It straightens up and lifts its bolt, as it carries it.
      await animate(320, g, t => { holdAt(me, lerp(STRUCK, 0, easeInOut(t)), lerp(Math.PI - 0.6, a0, easeInOut(t))); me.rot = dir * 0.12 * (1 - t); });
    } finally {
      charged?.stop();
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.rot = 0; me.bob = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
