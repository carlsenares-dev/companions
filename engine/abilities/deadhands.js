// The hands of the dead: it raises its bident high and stamps it on the ground, its eyes burning,
// and a shadow runs off along the ground to the pest. A pool of shadow opens under it, and hands
// of the dead burst up out of it all around, clawing at the air, wisps of souls rising with them.
// They close on the pest and drag it down into the dark, and the pool closes over it with a last
// wisp escaping.
//
// The hands and the pool glow with its fire (fire.js, souls.js). In a duel the other is dragged
// down and taken away for a moment (it pops back).

import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { groundOf, ledgeOf, drawTurned, pinned } from './weapons.js';
import { fireOf } from './fire.js';
import { shadowPool, soulsProp, soulBurst } from './souls.js';

// A hand of the dead on its forearm, pointing up, (0, 0) the end of its forearm: open (fingers
// spread, clawing) or shut (curled round what it holds). Made of shadow (D, d), its fingertips and
// edges glowing with its fire (F, E).
const SHADE = { D: '#231D33', d: '#120E1C' };
const LOOKS = {
  open: [
    'F.E.F',
    'D.F.D',
    'D.D.D',
    'DdDdD',
    'DDDDd',
    'EDDd.',
    '.DDd.',
    '.DDdE',
    '.dDd.',
    '.DDd.',
    'EDDd.',
    '.DDd.',
  ],
  shut: [
    '.....',
    '.EFE.',
    'EDDDE',
    'DdDdD',
    'DDDDd',
    'EDDd.',
    '.DDd.',
    '.DDdE',
    '.dDd.',
    '.DDd.',
    'EDDd.',
    '.DDd.',
  ],
};
const handPx = (look, fire) => LOOKS[look].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? []
  : [[c - 2, r - LOOKS[look].length + 1, SHADE[ch] || (ch === 'F' ? fire[1] : fire[2])]])));
const LONG = 12;                 // a hand and its forearm, its pixels
const AT = [[-7, 0.42], [0, 0.05], [7, -0.42]];   // where they come up around the pest (its pixels) and how they lean in

export default {
  label: 'Hands of the dead',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me);
    const ground = () => groundOf(mite), mx = () => mite.x;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    let pool = null, hands = null, wisps = null;
    try {
      // It raises its bident high and stamps it on the ground, its eyes burning, and a shadow
      // runs off along the ground to the pest.
      p.armR = 'up'; p.eyes = 'up';
      setShape(me, 'stretch');
      await wait(380, g);
      setShape(me, 'normal');
      p.armR = 'side';
      await wait(60, g);
      pulse(me, 'squash');
      const butt = handPoint(me, 'R');
      fx.burst(butt.x, me.y, s, ['#2A2436', '#3E3550', ...fire.slice(1, 3)], 10, 9, 10, 360);
      p.eyes = dir > 0 ? 'right' : 'left';
      const x0 = butt.x;
      await animate(clamp(Math.abs(mx() - x0) / (120 * s), 0.15, 0.6) * 1000, g, t => {
        const x = lerp(x0, mx(), t);
        for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y: ground() - rand(0, 1) * s, vx: rand(-2, 2) * s, vy: -rand(1, 4) * s, life: rand(300, 500),
          size: rand(0.6, 1), color: pick(['#120E1C', '#231D33', fire[2]]), shrink: true, fade: 0.85 });
      });
      // A pool of shadow opens under the pest (where it is now, on its surface: there the hands
      // come up, and close on whatever's there).
      const surface = pinned(mite, mx());
      pool = shadowPool(me, surface().x, surface().y, { ledge: ledgeOf(mite) });
      await animate(420, g, t => { pool.w = 7.5 * easeOut(t); if (!pool.ledge) Object.assign(pool, surface()); });
      // Up burst the hands, one after another, clawing; souls rise with them.
      const list = AT.map(([dx, lean], i) => ({ dx: dx * s, lean, rise: 0, look: 'open', delay: i * 0.12 + rand(0, 0.05), ph: rand(0, 6) }));
      hands = { kind: 'deadHands', owner: me, alpha: 1, drawFront(now) {
        const ctx = env.ctx, q = surface();
        ctx.save();
        ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, q.y + 1e5); ctx.clip();      // only what's above the ground shows
        for (const h of list) {
          if (h.rise <= 0) continue;
          const claw = h.look === 'open' ? Math.sin(now / 110 + h.ph) * 0.12 : 0, a = h.lean + claw;
          const base = { x: q.x + h.dx - Math.sin(a) * (1 - h.rise) * LONG * s, y: q.y + Math.cos(a) * (1 - h.rise) * LONG * s + s };
          drawTurned(handPx(h.look, fire), base.x, base.y, s, a, null, now);
        }
        ctx.restore();
      } };
      props.add(hands);
      wisps = soulsProp(me, AT.length);
      wisps.souls.forEach((w, i) => Object.assign(w, { x: surface().x + AT[i][0] * s, y: surface().y, alpha: 0 }));
      await animate(700, g, t => {
        for (const h of list) {
          const k = clamp((t - h.delay) / 0.45, 0, 1);
          if (k > 0 && h.rise === 0) fx.burst(surface().x + h.dx, surface().y, s, ['#120E1C', '#231D33', ...fire.slice(1, 3)], 7, 9, 30, 360);
          h.rise = easeOut(k);
        }
        wisps.souls.forEach((w, i) => {
          const k = clamp((t - i * 0.15) / (1 - 0.15 * (AT.length - 1)), 0, 1);
          w.alpha = Math.sin(Math.PI * k); w.x = surface().x + AT[i][0] * s + Math.sin(k * 6 + i) * 2 * s; w.y = surface().y - k * 20 * s;
        });
      });
      props.delete(wisps); wisps = null;
      await wait(260, g);
      // They close on it...
      for (const h of list) h.look = 'shut';
      const leans = list.map(h => h.lean);
      await animate(160, g, t => list.forEach((h, i) => { h.lean = lerp(leans[i], leans[i] * 1.9, t); h.rise = lerp(1, 0.85, t); }));
      fx.burst(surface().x, surface().y - 3 * s, s, ['#FFFFFF', ...mite.colors.slice(0, 2), fire[1]], 10, 8, 0, 320);
      mite.hit = 1;
      await wait(220, g);
      // ...and drag it down into the dark.
      if (!mite.foe) mite.ledge = null;
      const y0 = mite.y;
      await animate(760, g, t => {
        const k = easeInOut(t);
        list.forEach(h => { h.rise = 0.85 * (1 - k); });
        mite.y = y0 + 4 * s * k;
        mite.alpha = 1 - clamp((t - 0.35) / 0.55, 0, 1);
        mite.hit = Math.floor(t * 10) % 2;
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x: surface().x + rand(-4, 4) * s, y: surface().y - s, vx: rand(-3, 3) * s, vy: -rand(6, 12) * s, life: rand(250, 400),
          size: rand(0.4, 0.7), color: pick(fire.slice(0, 3)), shrink: true, fade: 0.9 });
      });
      mite.alive = false;
      props.delete(mite);
      props.delete(hands); hands = null;
      // The pool closes over it, and one last wisp escapes.
      soulBurst(me, surface().x, surface().y - s, 8);
      await animate(380, g, t => { pool.w = 7.5 * (1 - easeInOut(t)); });
      props.delete(pool); pool = null;
    } finally {
      for (const prop of [pool, hands, wisps]) if (prop) props.delete(prop);
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
