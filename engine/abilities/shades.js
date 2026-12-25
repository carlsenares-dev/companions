// The shades of the dead (Hades's summons): the ground darkens into a wide pool of shadow round
// the pest and the shades rise out of it, pale and see-through, hollow-eyed and wailing, their
// arms reaching. They drift round it, closer and closer, until they close over it; it flickers and
// fades, and they sink back down into the dark with it, and the pool closes.
//
// They glow with the companion's fire (fire.js), so each of Hades's outfits has its own dead.

import { clockNow } from '../clock.js';
import { env, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { ledgeOf, pinned } from './weapons.js';
import { fireOf } from './fire.js';
import { shadowPool } from './souls.js';

// A shade, (0, 0) the middle of the bottom of its wisp: arms out, or reaching up. P its body, Q
// its lighter top, p its edges, d its hollow eyes and o its wailing mouth.
const LOOKS = {
  out: [
    '...QQQ...',
    '..QPPPQ..',
    '..PPPPP..',
    '..PdPdP..',
    '..PPoPP..',
    '...PPP...',
    'p.PPPPP.p',
    'pPPPPPPPp',
    '..PPPPP..',
    '..PPPPp..',
    '...PPPp..',
    '...pPP...',
    '....Pp...',
    '....p....',
  ],
  up: [
    'p..QQQ..p',
    'pPQPPPQPp',
    '.pPPPPPp.',
    '..PdPdP..',
    '..PPoPP..',
    '...PPP...',
    '..PPPPP..',
    '..PPPPP..',
    '..PPPPP..',
    '..PPPPp..',
    '...PPPp..',
    '...pPP...',
    '...Pp....',
    '...p.....',
  ],
};
const N = 5;

// The shades as a prop drawn in front of everyone, see-through, cut off at the surface `ground()`
// while they rise out of it or sink back in: each { x, y (its bottom), sink 0..1, look, alpha }.
function shadesProp(me, ground) {
  const fire = fireOf(me), shades = [];
  const color = { P: fire[1], Q: fire[0], p: fire[2], d: '#14121C', o: '#24202E' };
  const prop = { kind: 'shades', owner: me, alpha: 1, shades, drawFront(now) {
    const ctx = env.ctx, s = me.s, a = ctx.globalAlpha, y0 = ground();
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, y0 + 1e5); ctx.clip();
    for (const sh of shades) {
      const art = LOOKS[sh.look], H = art.length, sway = Math.round(Math.sin(now / 240 + sh.ph) * 0.8);
      const px = [];
      art.forEach((row, r) => [...row].forEach((ch, c) => {
        if (ch === '.') return;
        const wave = r >= H - 5 ? Math.round(Math.sin(now / 130 + r + sh.ph) * 0.6) : 0;   // its wisp of a tail waves
        px.push([(sh.face < 0 ? 8 - c : c) - 4 + wave + (r < 6 ? sway : 0), r - H, color[ch]]);
      }));
      ctx.globalAlpha = a * sh.alpha * 0.8;
      blit(px, sh.x - s / 2, sh.y + sh.sink * H * s, s, now, null);
    }
    ctx.restore();
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'The shades of the dead',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, fire = fireOf(me);
    // Where it is now, on its surface: there the ground darkens and the dead rise.
    const spot = pinned(mite, mite.x), ground = () => spot().y, mx = () => spot().x;
    const pool = shadowPool(me, mx(), ground(), { ledge: ledgeOf(mite) });
    const ghosts = shadesProp(me, ground), list = ghosts.shades;
    // Where each rises: around the pest, at a slant; and its turn round it.
    const spots = Array.from({ length: N }, (_, i) => ({ a: (i / N) * Math.PI * 2 + 0.4, r: rand(11, 15), ph: rand(0, 6) }));
    const t0 = clockNow(), turn = () => (clockNow() - t0) / 1000 * 1.3;
    const around = (sp, tight) => {
      const a = sp.a + turn();
      return { x: mx() + Math.cos(a) * sp.r * tight * s, lift: (2 + Math.sin(a) * 1.5) * s, front: Math.sin(a) > 0, face: Math.sin(a) > 0 ? -1 : 1 };
    };
    try {
      // The ground darkens around it.
      await animate(520, g, t => { pool.w = 12 * easeOut(t); });
      // Up they rise, one after another, wailing.
      spots.forEach(sp => list.push({ x: 0, y: 0, sink: 1, look: 'up', alpha: 1, face: 1, ph: sp.ph }));
      await animate(1300, g, t => list.forEach((sh, i) => {
        const k = clamp((t - i * 0.12) / 0.55, 0, 1), q = around(spots[i], 1);
        if (k > 0 && sh.sink === 1) fx.burst(q.x, ground(), s, ['#120E1C', '#231D33', fire[2]], 6, 7, 20, 300);
        Object.assign(sh, { x: q.x, y: ground() - q.lift * easeOut(k), sink: 1 - easeOut(k), face: q.face, look: k < 1 ? 'up' : 'out' });
        if (k > 0.5 && Math.random() < 0.05) fx.emit({ kind: 'square', x: sh.x, y: sh.y - 8 * s, vx: rand(-3, 3) * s, vy: -rand(2, 5) * s, life: 500, size: 0.4, color: fire[0], fade: 0.5 });
      }));
      // Round and round it, closer and closer, until they close over it.
      await animate(1500, g, t => {
        const tight = lerp(1, 0.15, easeInOut(t));
        list.forEach((sh, i) => { const q = around(spots[i], tight); Object.assign(sh, { x: q.x, y: ground() - q.lift, face: q.face, look: t > 0.6 ? 'up' : 'out' }); });
        if (t > 0.55) mite.hit = Math.floor(t * 14) % 2;
        if (t > 0.6) mite.alpha = 1 - (t - 0.6) / 0.4 * 0.8;
      });
      mite.hit = 1;
      fx.burst(mx(), mite.y - 3 * s, s, [fire[0], fire[1], '#FFFFFF', ...mite.colors.slice(0, 2)], 14, 10, -6, 480);
      fx.star(mx(), mite.y - 5 * s, 420);
      // Down they go into the dark, and the pest with them.
      if (!mite.foe) mite.ledge = null;
      const y0 = mite.y;
      await animate(700, g, t => {
        list.forEach(sh => { sh.sink = easeInOut(t); });
        mite.y = y0 + 3 * s * t; mite.alpha = 0.2 * (1 - t);
      });
      mite.alive = false;
      props.delete(mite);
      await animate(400, g, t => { pool.w = 12 * (1 - easeInOut(t)); });
    } finally {
      props.delete(pool); props.delete(ghosts);
    }
  },
};
