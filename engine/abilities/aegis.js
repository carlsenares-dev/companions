// The aegis: in Homer, when Zeus shakes his aegis, the goatskin with the Gorgon's head on it, the
// mountain is wrapped in storm cloud, it lightens and thunders, and terror falls on his enemies.
// It turns side-on to the pest, and in a flash its thunderbolt becomes the aegis: the Gorgon's
// face in a ring of golden snakes, its eyes burning. It holds it out at the pest and shakes it,
// once, twice, three times: each time the Gorgon's eyes flare, lightning crackles off it and storm
// cloud and wind pour out of it toward the pest, which trembles; the third time the storm hits
// it full on with a stroke of lightning and blows it away, tumbling. The aegis flashes back into
// its thunderbolt.
//
// It needs block arms, a thunderbolt it carries and an "aegis" among its own items (weapons.js);
// the lightning is its outfit's (lightning.js).

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, itemPx, holdAt, carryAngle, fist, groundOf } from './weapons.js';
import { lightningOf, bolt, flash, zap, STORM_CLOUD } from './lightning.js';
import { blasted } from './thunderclap.js';

const AEGIS = 'aegis';
const OUT = 2.25, SHAKES = 3;               // the arm held out at it, high (radians out from hanging, forward)
const WIND = ['#FFFFFF', '#E6EBF2', '#CBD3DF'];

export default {
  label: 'Shakes the aegis',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = lightningOf(me), tempo = g.tempo ?? 1, a0 = carryAngle(me);
    if (!itemPx(me, AEGIS).length) return;
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    let flight = null;
    // The storm pouring out of it toward the pest: cloud, wind and sparks, `n` of each.
    const pour = (n, far = 1) => {
      const c = fist(me), q = target(), dx = q.x - c.x, dy = q.y - c.y;
      for (let k = 0; k < n; k++) {
        const v = rand(0.7, 1.3) * far, life = rand(420, 700);
        fx.emit({ kind: 'square', x: c.x + rand(-3, 3) * s, y: c.y + rand(-3, 3) * s, vx: dx / life * 1000 * v, vy: dy / life * 1000 * v + rand(-8, 8) * s,
          life, size: rand(1.4, 2.4), color: pick(STORM_CLOUD), shrink: true, fade: 0.85 });
        fx.emit({ kind: 'square', x: c.x + dir * rand(2, 5) * s, y: c.y + rand(-4, 4) * s, vx: dx / 220 * 1000 * v, vy: dy / 220 * 1000 * v,
          life: 220, size: 0.45, color: pick(WIND), fade: 0.8 });
      }
    };
    try {
      // The bolt held up, and in a flash it's the aegis.
      p.grip = weaponOf(me);
      await animate(260, g, t => { const k = easeOut(t); holdAt(me, lerp(0, 1.2, k), lerp(a0, 0, k)); });
      flash(me, fist(me).x, fist(me).y, 7, 260, colors);
      zap(me, fist(me).x, fist(me).y, 12, 14, colors);
      p.grip = AEGIS;
      pulse(me, 'sideSquash');
      await animate(240, g, t => holdAt(me, lerp(1.2, OUT, easeOut(t)), 0));
      await wait(160, g);
      // It shakes it at the pest: once, twice, and the third time the storm strikes.
      for (let k = 0; k < SHAKES; k++) {
        const last = k === SHAKES - 1;
        await animate(90, g, t => { holdAt(me, OUT + 0.22 * Math.sin(t * Math.PI), 0); me.rot = dir * 0.05 * Math.sin(t * Math.PI); });
        const c = fist(me);
        zap(me, c.x, c.y - s, last ? 10 : 5, 12, colors);                    // the Gorgon's eyes flare
        if (last) flash(me, c.x, c.y, 6, 200, colors);
        for (let j = 0; j < (last ? 3 : 2); j++) {                         // lightning crackles off it, toward the pest
          const end = { x: c.x + dir * rand(6, 12) * s, y: c.y + rand(-6, 6) * s };
          bolt(me, () => fist(me), () => end, { grow: 40, hold: 90, fade: 120, forks: 0, width: 1, jag: 1.6, step: 2.5, colors, tempo });
        }
        pour(last ? 16 : 7, last ? 1.2 : 0.7);
        if (k === 1 && mite.alive) {                                       // terror falls on it
          const q = target();
          fx.emit({ kind: 'sprite', art: BANG, x: q.x, y: q.y - 6 * s, vy: -3 * s, life: 600, scale: Math.max(1, Math.round(s * 0.8)) });
        }
        if (last) {
          bolt(me, () => fist(me), target, { grow: 70, hold: 220, fade: 200, forks: 1, width: 2, jag: 2, step: 4, colors, tempo });
          await wait(70, g);
          const q = target();
          flash(me, q.x, q.y, 9, 280, colors);
          zap(me, q.x, q.y, 12, 18, colors);
          fx.burst(q.x, q.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 10, 30, 360);
          mite.hit = 1;
          flight = blasted(g, mite, dir);
          flight.catch(() => {});
        }
        await animate(last ? 240 : 200, g, t => { holdAt(me, OUT + 0.22 * Math.cos(t * Math.PI / 2) * (1 - t), 0); me.rot = 0; });
        if (!last) await wait(140, g);
      }
      await flight; flight = null;
      // The aegis flashes back into its thunderbolt, and down it goes.
      await animate(200, g, t => holdAt(me, lerp(OUT, 1.2, t), 0));
      flash(me, fist(me).x, fist(me).y, 7, 260, colors);
      zap(me, fist(me).x, fist(me).y, 10, 14, colors);
      p.grip = weaponOf(me);
      await animate(300, g, t => holdAt(me, lerp(1.2, 0, easeInOut(t)), lerp(0, a0, easeInOut(t))));
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
