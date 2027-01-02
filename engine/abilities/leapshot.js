// A leap and a shot from the air: she crouches and springs back away from the pest in a high, light
// arc, bow in hand; at the top of the leap she hangs there a moment, draws and shoots down at it,
// and lands softly a little way back, a few leaves stirring at her feet.
//
// It needs her bow and arrow (archery.js).

import { wait, clamp, lerp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { shove, onSurface } from './weapons.js';
import { headroom } from './heavyblow.js';
import { takeBow, putAway, aimAt, drawBow, loose, fly, markOf, lodge, lower } from './archery.js';
import { moonOf, flare } from './moonlight.js';

const LEAVES = ['#6DBB5A', '#4E9A43', '#A8C85A', '#D9B44A'];
const BACK = 16, HIGH = 15;     // how far back she leaps and how high, her pixels

// A few leaves stirred up at (x, y), drifting down.
export function leaves(me, x, y, n = 5, aboveFloor = false) {
  const s = me.s;
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y - rand(0, 2) * s, vx: rand(-6, 6) * s, vy: -rand(4, 10) * s, g: 14 * s,
    life: rand(500, 800), size: rand(0.5, 0.8), color: pick(LEAVES), fade: 0.9, ...(aboveFloor && { aboveFloor, owner: me }) });
}

export default {
  label: 'Jump shot',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, light = moonOf(me);
    let arrow = null;
    try {
      await takeBow(g, dir);
      // Down into a crouch...
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      await wait(200, g);
      // ...and up and back, light as a deer, leaning back as she rises.
      setShape(me, 'side', 'side', dir);
      pulse(me, 'stretch');
      leaves(me, me.x, me.y, 4);
      const x0 = me.x, x1 = onSurface(me, me.x - dir * BACK * s), mid = lerp(x0, x1, 0.55), h = clamp(headroom(me), 4 * s, HIGH * s);      // (lower under the top of the screen)
      me.rotAround = 'center';
      p.legs = 'walk'; p.stride = 1.4;
      await shove(g, mid, 380, easeOut, t => {
        me.jump = h * easeOut(t); me.rot = -dir * 0.12 * t;
        p.armR = lerp(0.35, aimAt(me, markOf(mite)), t);
      });
      // At the top she hangs a moment, draws and looses down at it.
      await drawBow(g, 220);
      p.armR = aimAt(me, markOf(mite));
      arrow = await loose(g);
      const flight = fly(g, arrow, () => markOf(mite), { speed: 330 });
      flight.catch(() => {});
      await wait(90, g);
      // Down she comes, softly.
      await shove(g, x1, 360, t => t * t, t => { me.jump = h * (1 - t * t); me.rot = -dir * 0.12 * (1 - t); });
      me.jump = 0; me.rot = 0; me.rotAround = 'feet';
      p.legs = 'stand'; p.stride = 0;
      pulse(me, 'sideSquash');
      leaves(me, me.x, me.y, 4);
      await flight;
      const hit = markOf(mite);
      mite.hit = 1;
      flare(me, hit.x, hit.y, light, { n: 10, speed: 10, arm: 2 });
      killMite(mite);
      lodge(me, arrow, mite);
      arrow = null;
      await wait(300, g);
      await lower(g);
    } finally {
      if (arrow) props.delete(arrow);
      putAway(me);
      Object.assign(p, { legs: 'stand', stride: 0 });
      me.jump = 0; me.rot = 0; me.rotAround = 'feet';
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
