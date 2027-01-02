// Her golden-horned hind: she raises her bow high and calls, and out of a flash of moonlight behind
// her one of her golden-horned deer comes bounding past her at the pest. It lowers its head and
// tosses the pest up with its golden antlers (up it tumbles, and comes down done for), rears up,
// and bounds away into the distance, fading into moonlight.
//
// The hind is deer.js's; the light is her outfit's (moonlight.js).

import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf } from './weapons.js';
import { upTo } from './heavyblow.js';
import { takeBow, putAway, swing, lower } from './archery.js';
import { deerProp, antlersOf } from './deer.js';
import { moonOf, flare, motes } from './moonlight.js';

const DUST = ['#E9E2D8', '#D8CFC2'];

// The pest tossed up off its surface: it tumbles up and falls back, done for.
async function tossed(g, mite, dir) {
  const s = mite.s, x0 = mite.x, y0 = mite.y, high = upTo(mite, 22) * s, drift = dir * 8 * s;
  mite.ledge = null;
  await animate(820, g, t => {
    const up = t < 0.5 ? easeOut(t / 0.5) : 1 - ((t - 0.5) / 0.5) ** 2;
    mite.x = x0 + drift * t; mite.y = y0 - high * up;
    mite.face = Math.floor(t * 12) % 2 ? 1 : -1;
    mite.hit = t < 0.25 ? 1 : 0;
  });
  mite.y = y0;
  killMite(mite);
}

export default {
  label: 'Golden deer',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, light = moonOf(me);
    let deer = null;
    try {
      // She raises her bow high and calls.
      await takeBow(g, dir);
      p.eyes = 'up';
      await swing(g, 2.45, 320);
      await wait(200, g);
      // Out of a flash of moonlight behind her it comes, bounding past her.
      const back = me.x - dir * 16 * s, ground = me.y;
      flare(me, back, ground - 9 * s, light, { n: 18, speed: 15, arm: 3 });
      deer = deerProp(me, { x: back, y: ground, dir, gait: 'gallop', speed: 1.2 });
      deer.alpha = 0;
      p.eyes = dir > 0 ? 'right' : 'left';
      const goal = mite.x - dir * 9 * s, ms = clamp(Math.abs(goal - back) / (85 * s), 0.5, 1.2) * 1000, y1 = groundOf(mite);
      await animate(ms, g, t => { deer.alpha = Math.min(1, t * 4); deer.x = lerp(back, goal, t); deer.y = lerp(ground, y1, t) - Math.sin(Math.PI * t) * (Math.abs(y1 - ground) > 4 * s ? 10 * s : 0); });
      // Head down, and it tosses the pest with its antlers.
      deer.gait = 'stand'; deer.graze = true;
      await wait(160, g);
      deer.graze = false;
      const horns = antlersOf(deer);
      fx.burst(horns.x, horns.y, s, ['#FFFFFF', deer.colors.G], 8, 9, 0, 300);
      fx.burst(mite.x, y1, s, DUST, 6, 7, 20, 300);
      const flight = tossed(g, mite, dir);
      flight.catch(() => {});
      // It rears up, proud.
      deer.gait = 'rear';
      await animate(380, g, t => { deer.rot = -dir * 0.45 * Math.sin(Math.PI * t); });
      deer.rot = 0;
      await flight;
      // And away it bounds, fading into moonlight.
      deer.gait = 'gallop';
      const x0 = deer.x, away = x0 + dir * 40 * s;
      await animate(700, g, t => {
        deer.x = lerp(x0, away, t); deer.alpha = 1 - Math.max(0, (t - 0.45) / 0.55);
        if (Math.random() < 0.4) motes(me, deer.x, deer.y - 8 * s, light, { n: 1, spread: 5 });
      });
      props.delete(deer); deer = null;
      await lower(g);
    } finally {
      if (deer) props.delete(deer);
      putAway(me);
      p.eyes = 'center';
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(140, g);
  },
};
