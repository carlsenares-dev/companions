// A volley: she raises her bow high and looses arrow after arrow up into the sky, five in quick
// succession, fanning out as they climb out of sight. She watches the sky; a moment later they come
// raining down around the pest one after another, sticking in the ground all around it, one
// grazing it so it jumps, and the last one striking it.
//
// It needs her bow and arrow (archery.js).

import { wait, lerp, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite } from '../acts.js';
import { onSurfaceOf, groundOf } from './weapons.js';
import { takeBow, putAway, swing, aimAt, drawBow, loose, fly, arrowProp, markOf, lodge, lower } from './archery.js';
import { moonOf, flare } from './moonlight.js';

const FALLS = [-8, 6, -3, 9, 0];      // where each comes down, its pixels from the pest (the last one on it)
const GRAZE = 2;                      // the one that grazes it

export default {
  label: 'Arrow rain',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, light = moonOf(me), duel = !!mite.foe;
    const live = new Set(), keep = a => { live.add(a); return a; };
    try {
      await takeBow(g, dir);
      // High, at the sky over the pest.
      const sky = () => ({ x: lerp(me.x, mite.x, 0.4), y: Math.min(me.y, mite.y) - 80 * s });
      p.eyes = 'up';
      await swing(g, aimAt(me, sky()), duel ? 180 : 320);
      const ups = [];
      for (let k = 0; k < FALLS.length; k++) {
        await drawBow(g, duel ? (k ? 40 : 180) : k ? 170 : 320);
        const a = keep(await loose(g)), high = { x: sky().x + (k - 2) * 5 * s, y: sky().y };
        const up = fly(g, a, () => high, { speed: 320 }).then(() => { props.delete(a); live.delete(a); });
        up.catch(() => {});
        ups.push(up);
        await wait(duel ? 30 : 90, g);
      }
      if (!duel) { await Promise.all(ups); await wait(260, g); }
      // Down they come, one after another. (In a duel the first is down before the last is all the way up.)
      p.eyes = dir > 0 ? 'right' : 'left';
      const at = markOf(mite), ground = groundOf(mite), top = Math.max(-6 * s, at.y - 110 * s), falls = [];
      for (let k = 0; k < FALLS.length; k++) {
        const last = k === FALLS.length - 1, x = last ? at.x : onSurfaceOf(mite, at.x + FALLS[k] * s, 3 * s);
        const to = last ? () => markOf(mite) : () => ({ x, y: ground - s });
        const a = keep(arrowProp(me, { x: x - dir * 14 * s, y: top, angle: Math.PI - dir * 0.2 }));
        const fall = fly(g, a, to, { speed: 300 }).then(() => {
          if (k === GRAZE && mite.alive) { mite.hit = 1; wait(160, g).then(() => { mite.hit = 0; }, () => {}); }
          if (last && mite.alive) { mite.hit = 1; flare(me, a.x, a.y, light, { n: 10, speed: 10, arm: 2 }); killMite(mite); }
          lodge(me, a, mite, { life: (duel ? 600 : 1500) + (FALLS.length - k) * 120 });
          live.delete(a);
        });
        fall.catch(() => {});
        falls.push(fall);
        await wait(duel ? 70 : clamp(150 - k * 10, 90, 150), g);
      }
      await Promise.all(falls);
      await wait(duel ? 160 : 380, g);
      await lower(g);
    } finally {
      for (const a of live) props.delete(a);
      putAway(me);
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
