// A burst of thorns (Persephone): she raises her arms as petals gather at her feet, brings them
// down, and thorny briars burst up out of the ground on both sides of her, one after another
// running outward, sharp tips first. The one that comes up under the pest runs it through. Then
// they sink back into the ground, and a few petals settle.
//
// The briars are her blooms' vine and thorns (blossoms.js): green with pale thorns in spring, black
// brambles in winter. Up close only ("reach" in her attack: as far as the thorns run).

import { env, wait, animate, rand, pick, clamp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { groundOf } from './weapons.js';
import { bloomOf, petals, petalsOf, thornPx, blitRaw } from './blossoms.js';

export const RUN = 20;                 // how far out the thorns run either side, her pixels
const AT = [5, 9, 13, 17, 20];         // where the briars come up, her pixels out from her middle
const TALL = [9, 11, 12, 11, 9];        // and how tall they are
const DIRT = ['#8C7B6B', '#6E5F51', '#A89584'];

export default {
  label: 'Thorn burst',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = bloomOf(me);
    const base = me.anchor ? baseOf(me.anchor) : null, y0 = () => base?.geom()?.y ?? me.y;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    miteTo(g, mite, me.x + dir * 12 * s, 700).catch(() => {});
    // Each briar: where (screen x, from her middle), how tall, how it leans out, and how far up it is.
    const briars = AT.flatMap((d, i) => [-1, 1].map(side => ({ dx: side * d * s, h: TALL[i] + Math.round(rand(-1, 1)), lean: side * rand(0.25, 0.6), up: 0, t: i })));
    const x0 = me.x;
    const thorns = { kind: 'thorns', owner: me, alpha: 1, drawFront(now) {
      const ctx = env.ctx, y = y0();
      ctx.save();
      ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, y + 1e5); ctx.clip();          // only what's above the ground shows
      for (const b of briars) if (b.up > 0) blitRaw(thornPx(b.h, colors, b.lean), x0 + b.dx - s / 2, y + Math.round((1 - b.up) * b.h) * s, s, now);
      ctx.restore();
    } };
    try {
      // Arms up, petals gathering at her feet.
      p.armL = p.armR = 'up';
      setShape(me, 'stretch');
      await animate(420, g, t => {
        if (Math.random() < 0.6) {
          const a = rand(0, Math.PI * 2), r = (1 - t) * 12 * s;
          fx.emit({ kind: 'square', x: me.x + Math.cos(a) * r, y: me.y - 2 * s + Math.sin(a) * r * 0.3, life: 200, size: rand(0.4, 0.6), color: pick(petalsOf(me)), fade: 0.9 });
        }
      });
      // Down they come, and up burst the thorns, running outward.
      setShape(me, 'normal');
      p.armL = p.armR = 'down';
      pulse(me, 'squash');
      fx.burst(me.x, y0(), s, DIRT, 10, 10, 30, 360);
      props.add(thorns);
      let struck = false;
      await animate(560, g, t => {
        for (const b of briars) {
          // (None comes up under somebody who leaps over her: that one lands on her other side.)
          if (mite.mode === 'off' && mite.way === 'over' && Math.sign(b.dx) === -dir) { b.up *= 0.6; continue; }
          const k = clamp((t * AT.length - b.t * 0.85) / 1.2, 0, 1);
          if (k > 0 && b.up === 0) fx.burst(x0 + b.dx, y0(), s, DIRT, 3, 6, 40, 260);
          b.up = easeOut(k);
        }
        // The thorns reach the pest (as far as the last briar that's come up): through it.
        const front = AT[Math.min(AT.length - 1, Math.floor(t * AT.length / 0.85))];
        if (!struck && mite.alive && Math.abs(mite.x - x0) <= (front + 2) * s) {
          struck = true;
          fx.burst(mite.x, groundOf(mite) - 2 * s, s, ['#FFFFFF', colors.K, ...mite.colors.slice(0, 2)], 10, 10, 20, 340);
          killMite(mite);
        }
      });
      if (!struck) killMite(mite);                       // (it came close too late: the last thorns get it)
      p.eyes = 'center';
      await wait(420, g);
      // Back down into the ground; a few petals settle.
      p.armL = p.armR = 'side';
      await animate(380, g, t => { for (const b of briars) b.up = Math.min(b.up, 1 - t); });
      const { bh, leg } = me.shapes.normal;
      petals(me, me.x, me.y - (bh + leg) * 0.75 * s, { n: 6, vy: -4, spread: 6, fall: 10, life: 1000 });
    } finally {
      props.delete(thorns);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
    await wait(200, g);
  },
};
