// Vines that wrap and toss (Persephone): side-on, she points at the ground under the pest. It
// cracks open and a vine bursts up out of it, leaves unfurling, and coils round the pest. It lifts
// it high, whips over and tosses it far away, tumbling; where it comes down, it's done. Then the
// vine wilts and sinks back into the ground.
//
// The vine is her blooms' (blossoms.js): green and leafy with a blossom at its tip in spring, a
// black bramble with pale thorns in winter. In a duel the other is wrapped, lifted and thrown.

import { env, wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf, pinned, onSurfaceOf } from './weapons.js';
import { bloomOf, drawVine, petals } from './blossoms.js';
import { seasonOf } from './seasons.js';

const DIRT = ['#8C7B6B', '#6E5F51', '#A89584'];
const LIFT = 12;           // how high the vine lifts it, its pixels over the ground
const TOSS = 22;           // how far off it's tossed, its pixels

export default {
  label: 'Vines that wrap and toss',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = bloomOf(me), winter = seasonOf(me) === 'winter';
    const foe = mite.foe;
    // How big it is (half its width and height), and its middle.
    const half = () => (foe ? { w: (foe.shape.bw / 2) * foe.s, h: ((foe.shape.bh + foe.shape.leg) / 2) * foe.s } : { w: 3 * s, h: 1.5 * s });
    const mid = () => (foe ? { x: mite.x, y: mite.y } : { x: mite.x, y: mite.y - half().h });
    const spot = pinned(mite, mite.x);                              // where the vine comes up, on its surface
    const root = () => { const q = spot(); return { x: q.x - dir * 3 * s, y: q.y }; };
    const vine = { kind: 'vine', owner: me, alpha: 1, len: 0, tip: null, bend: 0, wrap: 0, dry: 0, bloom: 0, drawFront(now) {
      const ctx = env.ctx, a = root(), c = vine.tip || a;
      const b = { x: lerp(a.x, c.x, 0.5) - dir * (3 + vine.bend * 8) * s, y: lerp(a.y, c.y, 0.55) };
      ctx.save();
      ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, a.y + 1e5); ctx.clip();            // it comes up out of the ground
      drawVine(ctx, s, a, b, c, { len: vine.len, w: 2, leaf: winter ? 0 : 4, thorns: winter, bloom: vine.bloom, dry: vine.dry, colors, sway: 0.4 });
      ctx.restore();
      // Its coils round the pest: two slanting bands across it, wound on one after the other.
      if (vine.wrap > 0) {
        const m = mid(), { w, h } = half(), u = Math.max(1, Math.round(s));
        for (let i = 0; i < 2; i++) {
          const k = clamp(vine.wrap * 2 - i, 0, 1), y = m.y + (i ? -0.7 : 0.6) * h;
          for (let x = -w - u; x <= -w - u + (2 * w + 2 * u) * k; x += u) {
            ctx.fillStyle = Math.round(x / u) % 3 ? colors.V : colors.v;
            ctx.fillRect(Math.round(m.x + x), Math.round(y - (x / w) * 0.8 * s), u, u);
          }
        }
      }
    } };
    try {
      // Side-on, she points at the ground under it.
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      p.eyes = dir > 0 ? 'right' : 'left';
      await animate(240, g, t => { p.armR = lerp(0, 1.1, easeOut(t)); });
      // The ground cracks, and up bursts the vine.
      fx.burst(root().x, root().y, s, DIRT, 10, 9, 40, 380);
      props.add(vine);
      await animate(380, g, t => {
        vine.len = easeOut(t);
        const m = mid();
        vine.tip = { x: m.x, y: lerp(root().y, m.y + half().h, easeOut(t)) };
      });
      // It coils round the pest.
      await animate(320, g, t => { vine.wrap = t; vine.tip = { x: mid().x, y: mid().y + half().h }; });
      mite.hit = 1;
      pulse(me, 'sideSquash');
      // Up it goes, held high, and the vine blossoms.
      if (!foe) mite.ledge = null;
      const y0 = mite.y, x0 = mite.x;
      await animate(480, g, t => {
        const k = easeInOut(t);
        mite.y = y0 - LIFT * s * k;
        mite.hit = 0;
        vine.tip = { x: mid().x, y: mid().y + half().h };
        vine.bloom = k;
      });
      // The vine whips over and lets go: away it flies, tumbling, and comes down further off.
      p.armR = 1.6;
      const yTop = mite.y, ground = groundOf(mite), land = onSurfaceOf(mite, x0 + dir * TOSS * s, 8 * s);
      let thrown = false;
      await animate(700, g, t => {
        const whip = clamp(t / 0.3, 0, 1);
        vine.bend = -whip;
        if (!thrown && whip >= 1) { thrown = true; vine.wrap = 0; petals(me, mid().x, mid().y, { n: 5, vx: dir * 10 }); }
        if (!thrown) {
          mite.x = x0 + dir * 4 * s * whip; mite.y = yTop - 2 * s * whip;
          vine.tip = { x: mid().x, y: mid().y + half().h };
        } else {
          const k = (t - 0.3) / 0.7, arc = Math.sin(Math.PI * k) * 6 * s;
          mite.x = lerp(x0 + dir * 4 * s, land, k);
          mite.y = lerp(yTop - 2 * s, foe ? ground - half().h : ground, k * k) - arc;
          mite.face = Math.floor(k * 10) % 2 ? 1 : -1;               // tumbling
          vine.tip = { x: lerp(vine.tip.x, root().x + dir * 2 * s, 0.1), y: lerp(vine.tip.y, root().y - 10 * s, 0.1) };
        }
      });
      fx.burst(mite.x, ground - s, s, DIRT, 8, 8, 30, 320);
      killMite(mite);
      p.armR = 'side';
      p.eyes = 'center';
      // The vine wilts and sinks back into the ground.
      await animate(520, g, t => { vine.dry = t; vine.len = 1 - easeInOut(t); vine.bloom = 1 - t; });
    } finally {
      props.delete(vine);
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
