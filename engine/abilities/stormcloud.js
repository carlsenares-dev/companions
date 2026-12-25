// Calling down a storm: it turns to the pest and looks up at the sky over it, its eyes on the heavens,
// its thunderbolt raised high and pointing there if it carries one, and a storm gathers. Grey clouds
// come rolling in from both sides and swell into one great dark cloud, lightning flickering inside it,
// thunder shaking it, and the rain starts. Lightning strikes the ground beside the pest, once, twice,
// scorching it; it nods down at the pest (or points its bolt at it) and the third, the greatest,
// strikes it. The storm rains itself out and drifts away.
//
// The bolt it raises is what it carries in block arms (weapons.js); any other drawing calls the storm
// with its whole body, leaning back and then down at the pest. The lightning is its outfit's
// (lightning.js).

import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, holdAt, carryAngle, fist, groundOf, onSurfaceOf } from './weapons.js';
import { armsOf } from './anybody.js';
import { lightningOf, bolt, flash, zap, scorch, cloud, STORM_CLOUD } from './lightning.js';
import { startle } from './warcry.js';

const HIGH = 34;                       // how high over the pest's surface the storm's underside is, its pixels
const NEAR = [-7, 9];                  // where the first strikes land beside it, its pixels

export default {
  label: 'Storm cloud',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, colors = lightningOf(me), tempo = g.tempo ?? 1, a0 = carryAngle(me), dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
    const sky = () => ({ x: mite.x, y: Math.max(10 * s, ground() - HIGH * s) });    // under the storm's middle
    // How far it leans, and what it does with what it holds, if it holds anything.
    const armed = armsOf(me) === 'block' && !!(me.design.body.arms.grip || me.design.moves?.weapon), lean = armed ? 1 : 2.4;
    const point = (out, a) => { if (armed) holdAt(me, out, a); };
    // The bolt's angle (as if it faced right) pointing at the storm, from its fist.
    const atSky = () => { const f = fist(me), q = sky(); return clamp(Math.atan2((q.x - f.x) * dir, -(q.y - f.y + 6 * s)), -0.2, 1.2); };
    setShape(me, 'side', 'side', dir);
    await wait(duel ? 80 : 150, g);
    let storm = null;
    try {
      // The bolt raised high at the sky over the pest, eyes on the heavens.
      if (armed) p.grip = weaponOf(me);
      p.eyes = 'up';
      await animate(duel ? 200 : 380, g, t => { const k = easeOut(t); point(lerp(0, 2.7, k), lerp(a0, atSky(), k)); me.rot = -dir * 0.05 * lean * k; });
      // The storm gathers: clouds roll in from both sides and swell into one.
      storm = cloud(me, { ...sky(), w: 34, h: 10, grow: 0, ground });
      await animate(duel ? 520 : 1100, g, t => {
        const q = sky();
        Object.assign(storm, { x: q.x, y: q.y, grow: easeOut(t), flicker: t > 0.6 ? 0.05 : 0 });
        if (duel) storm.rain = Math.max(0, t * 2 - 1);
        if (Math.random() < 0.8) for (const side of [-1, 1]) {
          const d = rand(18, 30) * s;
          fx.emit({ kind: 'square', x: q.x + side * d, y: q.y - rand(2, 8) * s, vx: -side * d * 1.6, vy: rand(-2, 2) * s, life: 600, size: rand(1.4, 2.4), color: pick(STORM_CLOUD), shrink: true, fade: 0.7 });
        }
        point(2.7 + 0.06 * Math.sin(t * 18), atSky());
      });
      storm.flicker = 0.12;
      // Thunder shakes it, and the rain starts.
      if (!duel) await animate(500, g, t => { storm.rain = t; storm.x = sky().x + Math.sin(t * 40) * 0.4 * s; });
      // Lightning strikes beside it, once, twice... (in a duel once: that's its warning)
      for (const off of duel ? NEAR.slice(0, 1) : NEAR) {
        const at = () => ({ x: onSurfaceOf(mite, mite.x + off * dir * s + rand(-1, 1) * s, s), y: ground() }), from = () => ({ x: sky().x + off * 0.5 * s, y: sky().y });
        const end = at();
        bolt(me, from, () => end, { grow: 70, hold: 180, fade: 200, forks: 1, width: 2, jag: 2.5, step: 4, colors, tempo });
        storm.flicker = 1;
        await wait(70, g);
        storm.flicker = 0.12;
        flash(me, end.x, end.y - s, 6, 240, colors);
        zap(me, end.x, end.y - s, 8, 14, colors);
        scorch(me, end.x, end.y, { wide: 2 });
        await wait(duel ? 150 : 420, g);
      }
      // ...and it points down at the pest, and the greatest strikes it.
      const up = atSky();
      await animate(duel ? 140 : 200, g, t => { point(lerp(2.7, 1.5, easeInOut(t)), lerp(up, Math.PI / 2 + 0.3, easeInOut(t))); me.rot = dir * lerp(-0.05, 0.06, t) * lean; });
      const beside = k => ({ x: onSurfaceOf(mite, mite.x + (k % 2 ? -1 : 1) * rand(3, 7) * s, s), y: ground() });
      bolt(me, () => ({ x: sky().x, y: sky().y }), target, { grow: 80, hold: 380, fade: 300, forks: 3, width: 3, jag: 3, step: 5, forkTo: beside, colors, tempo });
      storm.flicker = 1;
      await wait(80, g);
      storm.flicker = 0.1;
      const hit = target();
      flash(me, hit.x, hit.y, 13, 380, colors);
      zap(me, hit.x, hit.y, 20, 24, colors);
      fx.burst(hit.x, hit.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 10, 12, 30, 380);
      fx.star(hit.x, hit.y - 3 * s, 460);
      scorch(me, hit.x, ground(), { wide: 5, life: 2000 });
      startle(me, 60);
      mite.hit = 1;
      killMite(mite);
      pulse(me, 'sideSquash');
      // The storm rains itself out and drifts away.
      await animate(duel ? 120 : 500, g, () => {});
      const x0 = storm.x;
      animate(duel ? 640 : 1400, g, t => {
        if (!storm) return;
        Object.assign(storm, { x: x0 + dir * 26 * s * easeInOut(t), rain: clamp(1 - t * 1.6, 0, 1), flicker: 0.04 * (1 - t), grow: 1 - 0.25 * t, alpha: 1 - Math.max(0, t - 0.4) / 0.6 });
      }).then(() => { if (storm) props.delete(storm); }).catch(() => {});
      await animate(320, g, t => { point(lerp(1.5, 0, easeInOut(t)), lerp(Math.PI / 2 + 0.3, a0, easeInOut(t))); me.rot = dir * 0.06 * lean * (1 - t); });
      p.eyes = 'center';
      await wait(duel ? 340 : 1100, g);
      props.delete(storm); storm = null;
    } finally {
      if (storm) props.delete(storm);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(duel ? 80 : 180, g);
  },
};
