// Time off (Trickle's sleep): it tips over onto its side, slowly, and the sand lies level and doesn't run any more. So no time goes by.
// Three z's are on their way up when that happens, and that is where they stay. When it gets up again, they go on, and so does the rest.

import { clockNow } from '../clock.js';
import { env, animate, chance, clamp, easeInOut, lerp, wait } from '../core.js';
import { groundLift, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { grains, sandOf, setGrains, showing } from './runningsand.js';

const Z = [['ZZZ', '.Z.', 'ZZZ'], ['ZZZ', '.Z.', 'ZZZ'], ['ZZZZ', '..Z.', '.Z..', 'ZZZZ']].map(rows => sprite(rows.join('\n'), { Z: '#7D8CC4' }, 0, -rows.length));
// Where each of them stops, from the end of it that is up front (its pixels), and how long each takes to get there (ms).
const STOPS = [[1, -15], [4.5, -19.5], [9, -24.5]], RISE = 1500, EACH = 620;
const SWAYS = [[0.16, 420], [-0.11, 520], [0.26, 460]];
const naps = new WeakMap();                // who sleeps -> { dir, up, tints, zs }

// Turned by `a` on the ground.
function lies(g, a, nap) {
  const me = g.me;
  Object.assign(me, { rotAround: 'center', rot: a, jump: 0 });
  me.jump = groundLift(me, a, { dressed: true }) * me.s;
  showing(g, { up: nap.up, tints: nap.tints, runs: false, ...(Math.abs(a) > 1 && { lies: nap.dir, runs: 0 }) });
}
const tips = (g, nap, from, to, ms, ease = easeInOut) => animate(ms, g, t => lies(g, lerp(from, to, ease(t)), nap));

function zsProp(me, nap) {
  const o = { kind: 'timeoffzs', owner: me, redraw: () => me.sleeping && (o.t < RISE + 2 * EACH ? 'drift' : 'still'), t: 0, on: 0, drawFront(now) {
    const { s } = me, { ctx } = env, a = ctx.globalAlpha;
    STOPS.forEach(([x, y], i) => {
      const k = clamp((o.t - i * EACH) / RISE, 0, 1), up = easeInOut(k);
      if (k <= 0 || o.on >= 1) return;
      ctx.globalAlpha = a * Math.min(1, k * 4) * (1 - o.on);
      blit(Z[i], me.x + nap.dir * (lerp(6, x, up)) * s + (nap.dir < 0 ? -3 * s : 0), me.y + (lerp(-11, y, up) - 9 * o.on) * s, s, now, null);
    });
    ctx.globalAlpha = a;
  } };
  props.add(o);
  return o;
}
function done(me) {
  const nap = naps.get(me);
  if (!nap) return;
  naps.delete(me);
  props.delete(nap.zs);
  setGrains(me, nap.up, nap.tints);
}

export default {
  label: 'Time off',
  sleep: {
    zeds: () => false,
    async fallAsleep(g) {
      const me = g.me, p = me.pose, nap = { dir: chance(0.5) ? 1 : -1, up: grains(me), tints: sandOf(me).tints };
      setShape(me, 'normal', 'front');
      done(me);
      nap.zs = zsProp(me, nap);
      naps.set(me, nap);
      p.eyes = 'closed';
      await wait(300, g);
      // It sways on its feet, and then it goes over, slowly, and lies there.
      let a = 0;
      for (const [to, ms] of SWAYS) { await tips(g, nap, a, nap.dir * to, ms); a = nap.dir * to; p.eyes = to < 0 ? 'center' : 'closed'; }
      await tips(g, nap, a, nap.dir * Math.PI / 2, 760, t => t * t);
      await tips(g, nap, nap.dir * Math.PI / 2, nap.dir * (Math.PI / 2 - 0.07), 110);
      await tips(g, nap, nap.dir * (Math.PI / 2 - 0.07), nap.dir * Math.PI / 2, 110);
      nap.since = clockNow();
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (nap) nap.zs.t = now - nap.since;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      if (!nap) return;
      p.eyes = 'closed';
      const end = nap.dir * Math.PI / 2;
      // Time goes on again, from just where it was.
      const on = animate(900, g, t => { nap.zs.on = t; });
      on.catch(() => {});
      await wait(300, g);
      await tips(g, nap, end, end - nap.dir * 0.2, 260);
      await tips(g, nap, end - nap.dir * 0.2, end, 200);
      await tips(g, nap, end, -nap.dir * 0.12, 560);
      await tips(g, nap, -nap.dir * 0.12, 0, 220);
      await on;
      done(me);
      showing(g, null);
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
    },
    cutShort(me) { done(me); },
  },
};
