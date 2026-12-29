// Counting souls, the lord of the dead's bookkeeping: the souls of the dead rise out of the ground
// one by one and line up in the air beside it, and it counts them, tapping each with the tip of
// its bident while a number pops up over it. One of them sneaks off while it isn't looking; it
// comes up one short, looks round, spots it, and lashes it back into line with a whip of fire.
// Then it counts the last one, nods, and they sink back into the ground.
//
// It needs block arms and a weapon it carries (weapons.js); the souls are its fire's (souls.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, easeOut, easeInOut, readable } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { BANG } from '../props.js';
import { drawText } from '../pixelfont.js';
import * as fx from '../particles.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along } from './weapons.js';
import { fireOf, flame } from './fire.js';
import { soulsProp, soulBurst } from './souls.js';

const N = 5;
const RUNAWAY = 3;               // which one sneaks off (it's counted last)

export default {
  label: 'Counts souls',
  size: 'big',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), dir = Math.random() < 0.5 ? 1 : -1;
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    if (!me.anchor || me.anchor.rest === 'lean') return;
    setShape(me, 'side', 'side', dir);
    await wait(250, g);
    // Their places in the line, and where each is now (it can drift off).
    const place = i => ({ x: me.x + dir * (13 + i * 5) * s, y: me.y - (7 + (i % 2) * 2) * s });
    const swarm = soulsProp(me, N), souls = swarm.souls;
    const counted = [], numbers = { kind: 'tally', owner: me, alpha: 1, drawFront(now) {
      const k = Math.max(1, Math.round(readable(s) * 0.5)), ctx = env.ctx;
      for (const c of counted) {
        const age = (now - c.at) / 1000, up = Math.min(1, age * 6);
        ctx.globalAlpha = c.alpha ?? 1;
        drawText(ctx, String(c.n), c.x - k, c.y - (5 + 2 * up) * k * 1.6 - 4 * s, k, age < 0.15 ? '#FFFFFF' : fire[1]);
        ctx.globalAlpha = 1;
      }
    } };
    props.add(numbers);
    const hold = (out, a) => holdAt(me, out, a);
    try {
      // Up they rise, one by one, into line.
      p.grip = weapon;
      const a0 = carryAngle(me);
      hold(0, a0);
      p.eyes = 'down';
      await animate(1400, g, t => souls.forEach((soul, i) => {
        const k = clamp((t - i * 0.12) / 0.45, 0, 1), q = place(i);
        if (k > 0 && soul.alpha === 0) fx.burst(q.x, me.y, s, ['#120E1C', '#231D33', fire[2]], 5, 6, 10, 280);
        Object.assign(soul, { x: q.x, y: lerp(me.y, q.y, easeOut(k)) + Math.sin(clockNow() / 300 + i) * 0.6 * s, alpha: k > 0 ? 1 : 0, face: -dir });
      }));
      p.eyes = dir > 0 ? 'right' : 'left';
      // It counts them, tapping each with the tip of its bident. (The one that sneaks off drifts
      // away up behind the line while it counts the others.)
      const bob = () => souls.forEach((soul, i) => {
        const q = place(i), k = soul.away ? Math.min(1.6, (clockNow() - soul.away) / 1000) : 0;
        soul.x = q.x + dir * k * 8 * s; soul.y = q.y - k * 5 * s + Math.sin(clockNow() / 300 + i) * 0.6 * s;
        if (k) soul.face = dir;
      });
      const aimAt = q => { const f = fist(me); return clamp(Math.atan2((q.x - f.x) * dir, -(q.y - f.y)), 0.2, Math.PI - 0.3); };
      const held = () => ({ out: typeof p.armR === 'number' ? p.armR : 0, a: gripAngle(me) * dir });
      const tap = async (i, n) => {
        const h = held(), a1 = aimAt(souls[i]);
        await animate(240, g, t => { bob(); hold(lerp(h.out, 1.2, easeOut(t)), lerp(h.a, a1, easeOut(t))); });
        const tip = along(me, fist(me), gripAngle(me), reach);
        fx.star(tip.x, tip.y, 260);
        counted.push({ n, x: souls[i].x, y: souls[i].y, at: clockNow() });
        souls[i].face = dir; pulse(me, 'sideSquash');
        await animate(380, g, () => bob());
      };
      let n = 0;
      for (let i = 0; i < N; i++) {
        if (i === RUNAWAY) continue;
        await tap(i, ++n);
        if (i === 0) souls[RUNAWAY].away = clockNow();   // one sneaks off while it isn't looking
      }
      // One short! It looks round, and there it goes.
      const runaway = souls[RUNAWAY];
      await animate(500, g, t => { bob(); p.eyes = t < 0.5 ? (dir > 0 ? 'left' : 'right') : 'up'; });
      fx.emit({ kind: 'sprite', art: BANG, x: me.x, y: (me.bbox ? me.bbox.t : me.y - 17 * s) - 3 * s, vy: -3 * s, life: 700, scale: Math.max(1, Math.round(s * 0.8)) });
      pulse(me, 'stretch');
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(250, g);
      // A whip of fire from the bident's tip catches it and hauls it back into line.
      const aRun = aimAt(runaway), lash = { kind: 'lash', owner: me, alpha: 1, len: 0, drawFront(now) {
        const tip = along(me, fist(me), gripAngle(me), reach), px = [];
        const dx = runaway.x - tip.x, dy = runaway.y - tip.y, d = Math.hypot(dx, dy) / s, n2 = Math.round(d * lash.len);
        for (let k = 0; k <= n2; k++) {
          const w = Math.sin(k * 0.9 - now / 40) * 0.8 * (1 - k / Math.max(1, d));
          px.push([Math.round(dx / s * k / Math.max(1, d) - dy / s / Math.max(1, d) * w), Math.round(dy / s * k / Math.max(1, d) + dx / s / Math.max(1, d) * w), flame(fire, k, 0, now, 0.8)]);
        }
        for (const [c, r, col] of px) { env.ctx.fillStyle = col; env.ctx.fillRect(Math.round(tip.x + c * s - s / 2), Math.round(tip.y + r * s - s / 2), s, s); }
      } };
      const h0 = held();
      await animate(200, g, t => { bob(); hold(lerp(h0.out, 1.9, t), lerp(h0.a, aRun, t)); });
      props.add(lash);
      await animate(180, g, t => { bob(); lash.len = t; });
      soulBurst(me, runaway.x, runaway.y, 5);
      const from = { x: runaway.x, y: runaway.y };
      runaway.away = 0;
      await animate(520, g, t => {
        bob();
        const q = place(RUNAWAY), k = easeInOut(t);
        runaway.x = lerp(from.x, q.x, k) + Math.sin(t * 30) * (1 - t) * s; runaway.y = lerp(from.y, q.y, k);
        runaway.face = -dir;
      });
      props.delete(lash);
      await tap(RUNAWAY, ++n);
      // A nod: all there. They sink back into the ground.
      p.eyes = 'closed'; pulse(me, 'sideSquash');
      await wait(400, g);
      p.eyes = dir > 0 ? 'right' : 'left';
      const at = souls.map(soul => ({ x: soul.x, y: soul.y })), h1 = held();
      await animate(900, g, t => {
        souls.forEach((soul, i) => { const k = clamp((t - i * 0.08) / 0.6, 0, 1); soul.y = lerp(at[i].y, me.y + 2 * s, easeInOut(k)); soul.alpha = 1 - k * k; });
        counted.forEach(c => { c.alpha = 1 - t; });
        hold(lerp(h1.out, 0, easeInOut(t)), lerp(h1.a, a0, easeInOut(t)));
      });
    } finally {
      props.delete(swarm); props.delete(numbers);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
