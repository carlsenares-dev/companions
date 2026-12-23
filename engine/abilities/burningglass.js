// Sherlock Holmes looks at a pest through his lens, and it's a good deal larger than he likes. Then he holds the lens up into the
// sun. A spot of light wanders over the ground, up to where the pest sits, and stays there. There's a little smoke. Off it goes.

import { env, wait, animate, lerp, rand, pick, easeInOut, easeOut, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { killMite } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { bigLens, takeLens, putLens, larger, eyeOf } from './lens.js';
import { knockFlying } from './knockback.js';
import { groundOf } from './weapons.js';
import { topOf } from '../pests.js';

const SUN = '#FFF1A6', HOT = ['#FFFFFF', '#FFE27A', '#FFB24A'], SMOKE = ['#8D8A92', '#B7B4BC', '#D8D6DB'];

// The light: down from above through the lens, and from there to one point, focus(). on: 0 to 1.
function light(me, lens, focus) {
  const o = { kind: 'sunbeam', owner: me, on: 0, alpha: 1 };
  o.drawFront = now => {
    if (o.on <= 0) return;
    const { x, y } = lens.at(), q = focus(), s = me.s, r = 6.5 * s, ctx = env.ctx, away = -me.face * 0.45 * y;
    ctx.save(); ctx.fillStyle = SUN;
    ctx.globalAlpha = 0.24 * o.on;
    ctx.beginPath(); ctx.moveTo(x - r + away, 0); ctx.lineTo(x + r + away, 0); ctx.lineTo(x + r, y); ctx.lineTo(x - r, y); ctx.fill();
    ctx.globalAlpha = (0.42 + 0.08 * Math.sin(now / 60)) * o.on;
    ctx.beginPath(); ctx.moveTo(x - r * 0.9, y + r * 0.3); ctx.lineTo(x + r * 0.9, y - r * 0.3); ctx.lineTo(q.x, q.y); ctx.fill();
    ctx.globalAlpha = o.on;
    const w = (1 + 0.4 * Math.sin(now / 45)) * s;
    ctx.fillStyle = HOT[1]; ctx.fillRect(q.x - 1.5 * w, q.y - w * 0.5, 3 * w, w);
    ctx.fillStyle = HOT[0]; ctx.fillRect(q.x - w * 0.7, q.y - w * 0.7, 1.4 * w, 1.4 * w);
    ctx.restore();
  };
  props.add(o);
  return o;
}
// The pest itself, larger, as it stands there.
const largePest = mite => (ctx, now) => {
  const { x, y, s } = mite;
  const z = Math.round(s * 2);
  Object.assign(mite, { x: -mite.face * 1.5 * z, y: 2.6 * z, s: z });
  try { mite.draw(now); } finally { Object.assign(mite, { x, y, s }); }
};
const smoke = (x, y, s) => fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y, vx: rand(-2, 2) * s, vy: -rand(5, 11) * s, life: rand(500, 900), size: rand(0.7, 1.5), color: pick(SMOKE), fade: 0.7 });

export default {
  label: 'Holds his lens into the sun',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    let lens = null, sun = null;
    try {
      setShape(me, 'side', 'side', dir);
      p.eyes = 'center';
      const held = () => ({ x: me.x + dir * 10 * s, y: me.y - 15 * s });
      const over = () => (duel ? eyeOf(mite.foe, -dir) : { x: mite.x, y: mite.y - 2.5 * s });
      let k = 1;
      lens = bigLens(me, () => { const a = held(), b = over(); return { x: lerp(a.x, b.x, k), y: Math.min(lerp(a.y, b.y, k), me.y - 5 * s) }; });
      p.armR = 1.7;
      if (!duel) {
        lens.show = largePest(mite);
        await takeLens(g, lens, 260);
        await wait(420, g);
        p.eyes = 'wide'; me.rotAround = 'feet';
        await animate(520, g, t => { me.rot = -dir * 0.12 * Math.sin(Math.PI * t); });
        await wait(150, g);
      } else { lens.show = larger(mite.foe, over); await takeLens(g, lens, 160); }
      await animate(duel ? 160 : 380, g, t => { k = 1 - easeInOut(t); if (t > 0.3) lens.show = () => {}; });
      k = 0; p.armR = 2.2; p.eyes = 'center';
      // The spot of light, from his own shoes on.
      let m = 0;
      let gone = null;
      const spot = () => { if (gone) return gone; const up = topOf(mite); return { x: lerp(me.x + dir * 7 * s, up.x - dir * (duel ? 0 : 1.5 * s), m), y: groundOf(mite) - m * m * (duel ? up.h * 0.45 : up.h) }; };
      sun = light(me, lens, spot);
      await animate(duel ? 120 : 260, g, t => { sun.on = t; });
      await animate(duel ? 260 : 800, g, t => { m = easeOut(t); });
      let next = 0;
      await animate(duel ? 180 : 900, g, t => { if (t >= next) { next += duel ? 0.3 : 0.09; const q = spot(); smoke(q.x, q.y, s); } });
      if (!duel && mite.alive) {
        // It has noticed.
        const x0 = mite.x, y0 = mite.y;
        await animate(420, g, t => { mite.x = x0 + Math.sin(t * 40) * 0.7 * s; mite.y = y0 - Math.abs(Math.sin(t * 12)) * 2 * s; if (Math.random() < 0.4) smoke(mite.x, mite.y - 3 * s, s); });
        mite.x = x0; mite.y = y0;
      }
      if (mite.alive) {
        gone = spot();
        if (duel) { mite.hit = 1; const q = spot(); for (let i = 0; i < 6; i++) smoke(q.x, q.y, s); killMite(mite); }
        else { const flight = knockFlying(g, mite, dir, { far: 30, high: 17, ms: 760 }); for (let i = 0; i < 6; i++) { await wait(70, g); smoke(mite.x, mite.y, s); } await flight; }
      }
      await animate(160, g, t => { sun.on = 1 - t; });
      await putLens(g, lens); lens = null;
    } finally {
      for (const o of [lens, sun]) if (o) props.delete(o);
      if (isCurrent(g)) { me.rot = 0; Object.assign(p, { eyes: 'center', grip: null, armR: 'side' }); setShape(me, 'normal', 'front'); }
    }
  },
};
