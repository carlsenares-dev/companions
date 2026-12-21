// Withering (Persephone): the touch of winter, the queen of the dead's. She holds out her open
// hand toward the pest and blows across it: a cold wind of dry leaves and frost streams out to it,
// rime creeping along the ground beneath. Where it touches, the pest withers: it goes dry and
// grey, shrivels up, and crumbles into dust that blows away on the wind.
//
// In a duel the other withers grey for a moment and is struck. From afar.

import { env, wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf } from './weapons.js';
import { WITHERED } from './blossoms.js';

const LEAVES = ['#C8742A', '#A8541E', ...WITHERED];
const FROST = ['#FFFFFF', '#E4F2FF', '#BCD8F0'];
const DRY = '#8A7A62';
// Its colors gone dry and grey (a tint).
const dried = c => (c[0] === '#' ? blendHex(c.slice(0, 7), DRY, 0.65) : DRY);

export default {
  label: 'Withering',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, foe = mite.foe;
    const target = () => (foe ? { x: mite.x, y: mite.y } : { x: mite.x, y: groundOf(mite) - 2 * s });
    const ground = () => groundOf(mite);
    let rime = null, tint = null;
    try {
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      // Her open hand held out; she draws a breath.
      p.eyes = dir > 0 ? 'right' : 'left';
      await animate(300, g, t => { p.armR = lerp(0, 1.5, easeOut(t)); });
      setShape(me, 'side', 'side', dir);
      pulse(me, 'stretch');
      await wait(260, g);
      // The wind: dry leaves and frost stream out to it, rime creeping along the ground.
      const from = handPoint(me, 'R'), y0 = me.y, x0 = me.x + dir * 4 * s;
      rime = { kind: 'rime', owner: me, alpha: 1, reach: 0, drawFront() {
        const ctx = env.ctx, u = Math.max(1, Math.round(s)), to = target().x, n = Math.floor(Math.abs(to - x0) / u * rime.reach);
        ctx.globalAlpha = rime.alpha;
        for (let i = 0; i < n; i += 2) {
          ctx.fillStyle = FROST[(i >> 1) % 3];
          ctx.fillRect(Math.round(x0 + dir * i * u), Math.round(lerp(y0, ground(), i / Math.max(1, n)) - u), u, u);
        }
        ctx.globalAlpha = 1;
      } };
      props.add(rime);
      await animate(700, g, t => {
        rime.reach = easeOut(Math.min(1, t * 1.4));
        for (let k = 0; k < 4; k++) {
          const q = target(), f = rand(0, Math.min(1, t * 1.5)), x = lerp(from.x, q.x, f), y = lerp(from.y, q.y, f) + Math.sin(f * 9 + t * 8) * 2 * s;
          fx.emit({ kind: 'square', x, y, vx: dir * rand(20, 34) * s, vy: rand(-3, 3) * s, life: rand(220, 360), size: rand(0.5, 0.9),
            color: pick(k % 2 ? FROST : LEAVES), shrink: true, fade: 0.95 });
        }
      });
      // It withers where the wind touches it (in a duel the other goes dry and grey for a moment).
      const q = target();
      fx.burst(q.x, q.y, s, [...FROST, ...LEAVES.slice(0, 2)], 10, 8, 0, 360);
      mite.hit = 1;
      if (foe) { if (mite.mode !== 'off') { tint = dried; foe.tint = tint; } }
      p.armR = 'side';
      p.eyes = 'center';
      if (foe) await wait(380, g);
      else {
        // It shrivels up, flickering...
        const s0 = mite.s;
        await animate(520, g, t => {
          mite.hit = Math.floor(t * 6) % 2;
          mite.s = Math.max(1, Math.round(lerp(s0, s0 * 0.55, easeInOut(t))));
          if (Math.random() < 0.3) fx.emit({ kind: 'square', x: mite.x + rand(-2, 2) * s, y: ground() - rand(1, 3) * s, vy: rand(1, 4) * s, life: 300, size: 0.4, color: pick([DRY, ...WITHERED]), fade: 0.9 });
        });
      }
      await animate(220, g, t => { rime.alpha = 1 - t; });
      // ...and crumbles into dust that blows away.
      const at = target();
      for (let k = 0; k < 14; k++) fx.emit({ kind: 'square', x: at.x + rand(-3, 3) * s, y: at.y + rand(-2, 2) * s, vx: dir * rand(8, 22) * s, vy: -rand(2, 8) * s, g: 6 * s,
        life: rand(500, 900), size: rand(0.4, 0.8), color: pick([DRY, ...WITHERED]), shrink: true, fade: 0.9 });
      if (tint && foe.tint === tint) foe.tint = null;
      if (foe) killMite(mite);
      else { mite.alive = false; props.delete(mite); }
    } finally {
      if (rime) props.delete(rime);
      if (tint && foe.tint === tint) foe.tint = null;
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    await wait(250, g);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
