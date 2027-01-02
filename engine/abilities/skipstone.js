// Across like a flat stone (Chromie): it tucks in its arms and legs, makes itself flat, takes a swing, and
// skips over the air as a stone skips over water. Wherever it touches, rings spread out, in red, in yellow, in green,
// in blue, and it spins. The last skips are tiny ones, plip, plip, plip, and it's there, with a small splash in all
// four of them. Up, down and across.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ringAt, ringColors, ringHome } from './chromeparts.js';
import { onSpot, placeOn, settingOff } from './footing.js';

// Its skips: how much of the way each covers, how high it goes (its pixels), and how long it takes.
const SKIPS = [[0.34, 9, 430], [0.25, 7, 370], [0.18, 5, 310], [0.12, 3.4, 250], [0.06, 2, 180], [0.03, 1.2, 130], [0.02, 0.7, 100]];
const RING = 720;                              // ms a ring spreads out

// Where it touches: rings spreading over the air, flat as on water, each { x, y, s, color, at, wide }.
export function ripples(me) {
  const water = { kind: 'ripples', owner: me, rings: [], done: false, alpha: 1, draw(now) {
    const ctx = env.ctx, a = ctx.globalAlpha;
    for (const o of water.rings) {
      const t = (now - o.at) / RING;
      if (t < 0 || t >= 1) continue;
      const rx = lerp(0.25, 1, 1 - (1 - t) * (1 - t)) * o.wide * o.s, ry = rx * 0.26, u = Math.max(1, Math.round(o.s * 0.8));
      ctx.globalAlpha = a * (t < 0.45 ? 1 : (1 - t) / 0.55);
      ctx.fillStyle = o.color;
      // Square by square round it, each one once.
      const n = Math.max(12, Math.ceil(9 * rx / u));
      let was = '';
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * 2 * Math.PI, x = Math.round((o.x + Math.cos(ang) * rx) / u) * u, y = Math.round((o.y + Math.sin(ang) * ry) / u) * u, key = `${x},${y}`;
        if (key !== was) ctx.fillRect(x, y, u, u);
        was = key;
      }
    }
    ctx.globalAlpha = a;
    if (water.done && water.rings.every(o => now - o.at > RING)) props.delete(water);
  } };
  water.touch = (x, y, s, color, wide, delay = 0) => {
    for (const [late, part] of [[0, 1], [130, 0.6]]) water.rings.push({ x, y, s, color, at: clockNow() + delay + late, wide: wide * part });
  };
  props.add(water);
  return water;
}
const drops = (x, y, s, color, n, power) => {
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y, vx: rand(-7, 7) * s, vy: -rand(0.5, 1) * power * s, g: 46 * s, life: rand(320, 520), size: rand(0.5, 0.9), color, fade: 1 });
};

export function flatten(me) {
  const n = me.shapes.normal;
  me.shape = { bw: n.bw + 2, bh: n.bh - 4, leg: 0 };
  me.target = { ...me.shape, view: 'front', face: me.face };
}

export default {
  label: 'Hops on air',
  size: 'big',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, stood = placeOn(start, x0, y0), s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - x0) || 1;
    const far = clamp(Math.hypot(end.x - x0, end.y - y0) / (70 * s0), 0.8, 2.2);
    const water = ripples(me);
    let turn = 0;
    try {
      // Arms and legs in, and a swing.
      me.rotAround = 'center';
      p.eyes = dir > 0 ? 'right' : 'left';
      p.armL = p.armR = 'none';
      await settingOff(g, start, stood, g => animate(240, g, t => { me.rot = -dir * 0.32 * t; me.x = stood().x - dir * 2 * s0 * t; }));
      p.legs = 'none';
      flatten(me);
      let done = 0;
      for (const [i, [part, high, ms]] of SKIPS.entries()) {
        const from = done, x = me.x, lift = high * s0 * (i < 4 ? far : 1), spin = dir * ms / (i < 4 ? 200 : 330);
        done = i === SKIPS.length - 1 ? 1 : done + part;
        await animate(ms * (i < 4 ? Math.sqrt(far) : 1), g, t => {
          end = spotPoint(me, spot) || end;
          const k = lerp(from, done, t), q = stood();
          me.x = i ? lerp(q.x, end.x, k) : lerp(x, lerp(q.x, end.x, done), t);
          me.y = lerp(q.y, end.y, k);
          me.jump = 4 * lift * t * (1 - t);
          me.rot = dir * lerp(-0.24, 0.12, t) * (i < 5 ? 1 : 0.4);
          me.s = Math.round(lerp(s0, s1, clamp((k - 0.6) / 0.3, 0, 1)));
          ringAt(me, turn + spin * t);
        });
        turn += spin;
        me.jump = 0;
        if (done < 1) {
          const color = ringColors(me)[i % 4], wide = [15, 12, 10, 8, 6, 5][i];
          water.touch(me.x, me.y, me.s, color, wide);
          drops(me.x, me.y, me.s, color, i < 4 ? 6 - i : 2, i < 4 ? 20 - 3 * i : 7);
        }
      }
      // There, with all four of its colors.
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0, rotAround: 'feet' });
      ringColors(me).forEach((color, i) => { water.touch(end.x, end.y, s1, color, 8 + 3 * i, i * 70); drops(end.x, end.y, s1, color, 3, 16); });
      ringHome(me);
      p.eyes = 'closed';
      const there = onSpot(g, spot);
      await wait(120, there);
      Object.assign(p, { legs: 'stand', armL: 'up', armR: 'up', eyes: 'wide' });
      me.shape = { ...me.shapes.stretch };
      setShape(me, 'normal', 'front');
      await wait(300, there);
    } finally {
      water.done = true;
      ringHome(me);
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
      me.rot = 0; me.rotAround = 'feet';
      setShape(me, 'normal', 'front');
    }
  },
};
