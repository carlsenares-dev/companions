// Off with a fox's wedding procession, the Kitsune's way to get somewhere far (kitsune no yomeiri: the row of lights that
// winds over the fields at night, when a fox marries). Lanterns with foxfire in them light up beside it on little poles,
// it fades to a shade of itself in a wedding robe, upright on two legs, and off they go in single file, two lanterns
// before it and two behind, all bobbing in step, with a few drops of rain out of a clear sky, as there always are on such
// a day. Where they stop the lanterns draw together, it steps out between them as itself, and they go out one by one.

import { env, wait, animate, lerp, clamp, rand, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, snapShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { flare, foxfireOf } from './kitsunebi.js';
import { drawLantern } from './foxlights.js';
import { onSpot, placeOn, settingOff } from './footing.js';

// How far from it each lantern is, in its pixels: on the way, two before it and two behind its tails, and standing.
const ROW = [18.5, 9, -12.5, -22], STAND = [15.5, 9.5, -9.5, -15.5];
const SHADE = 0.55;                            // how much of it one sees on the way
const RAIN = '#6FB2F0', DROP = 460, FALL = 15;                   // a drop of rain: how long it falls (ms), and how far

// The procession round its feet, wherever those are now (`at`): along `way` (x, y), as far apart as on the way (`open` 1) or standing (0), all lifted by `step`.
function procession(me) {
  const o = { kind: 'procession', owner: me, get at() { return { x: me.x, y: me.y + o.step }; }, dir: 1, way: { x: 1, y: 0 }, open: 0, step: 0, swing: 0, rain: [], lanterns: ROW.map((_, i) => ({ i, up: 0, alpha: 1 })) };
  o.spot = ({ i }) => { const far = lerp(STAND[i], ROW[i], o.open) * me.s; return { x: o.at.x + o.way.x * far, y: o.at.y + o.way.y * far - o.step }; };
  o.draw = now => {
    const { ctx } = env, { s } = me, a = ctx.globalAlpha;
    for (const l of o.lanterns) if (l.up > 0) { const q = o.spot(l); drawLantern(me, q.x - o.dir * 1.5 * s, q.y, { dir: o.dir, up: l.up, swing: o.swing, alpha: l.alpha }, now); }
    ctx.fillStyle = RAIN;
    o.rain = o.rain.filter(d => now - d.t0 < DROP);
    for (const d of o.rain) {
      const t = (now - d.t0) / DROP;
      ctx.globalAlpha = a * 0.75 * Math.min(1, 4 * t, 4 * (1 - t));
      ctx.fillRect(Math.round(d.x), Math.round(d.y + t * FALL * s), Math.max(1, Math.round(s * 0.5)), 2 * s);
    }
    ctx.globalAlpha = a;
  };
  let next = 0;
  o.drizzle = () => {
    const now = clockNow();
    if (now < next) return;
    next = now + rand(70, 130);
    o.rain.push({ t0: now, x: o.at.x + rand(-24, 24) * me.s, y: o.at.y - rand(16, 24) * me.s });
  };
  props.add(o);
  return o;
}

function strike(me, variant, dir) {
  const p = me.pose, look = variant && me.design.body.side?.variants?.[variant];
  Object.assign(p, { variant: look ? variant : null, legs: look ? 'none' : 'stand', eyes: 'center' });
  setShape(me, dir ? 'side' : 'normal', dir ? 'side' : 'front', dir || undefined);
  if (look) Object.assign(me.target, { bw: look.art[0].length, bh: look.art.length, leg: 0 });
  snapShape(me);
}

export default {
  label: 'Lantern parade',
  size: 'big',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, end = spotPoint(me, spot);
    if (!end) return;
    const o = procession(me), there = onSpot(g, spot);
    let dir = o.dir = Math.sign(end.x - me.x) || me.face || 1;
    try {
      await settingOff(g, start, placeOn(start, me.x, me.y), async g => {
        setShape(me, 'normal', 'front');
        p.eyes = 'up';
        // The lanterns light up, one after another, and it starts to rain a little.
        o.way = { x: dir, y: 0 };
        await animate(900, g, t => {
          o.lanterns.forEach((l, i) => { l.up = clamp((t * 900 - [450, 0, 150, 600][i]) / 300, 0, 1); });
          if (t > 0.3) o.drizzle();
        });
        // It fades to a shade in its wedding robe.
        p.eyes = 'closed';
        await animate(260, g, t => { me.alpha = 1 - 0.8 * t; o.drizzle(); });
        strike(me, 'bride', dir);
        flare(me, me.x, me.y - 8 * me.s, 8, 8);
        await animate(300, g, t => { me.alpha = lerp(0.2, SHADE, t); o.drizzle(); });
      });
      // Off they go, in step.
      let to = spotPoint(me, spot) || end;
      const s0 = me.s, s1 = spotScale(me, spot), from = { x: me.x, y: me.y };
      const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy) || 1, ms = clamp(dist / (95 * s0) * 1000, 900, 2400), rise = Math.min(28 * s0, dist * 0.25);
      if (dx * dir < 0) { dir = o.dir = -dir; strike(me, 'bride', dir); }              // (one of the two windows has been moved past the other)
      await animate(ms, g, t => {
        const e = easeInOut(t), open = Math.min(1, 5 * t, 5 * (1 - t)), slope = (dy - Math.PI * Math.cos(Math.PI * e) * rise) / dist, side = Math.max(0.6, Math.abs(dx) / dist), long = Math.hypot(side, slope);
        to = spotPoint(me, spot) || to;
        me.s = lerp(s0, s1, e);
        o.way = { x: dir * lerp(1, side / long, open), y: slope / long * open * 0.8 };
        o.open = open;
        const beat = t * ms / 190;
        o.step = Math.abs(Math.sin(beat)) * 1.6 * me.s * open;
        o.swing = 0.16 * Math.sin(beat + 0.6) * open;
        Object.assign(me, { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - Math.sin(Math.PI * e) * rise - o.step });
        o.drizzle();
      });
      // There the lanterns draw together, and it's itself again.
      Object.assign(me, { x: to.x, y: to.y, s: s1 });
      Object.assign(o, { step: 0, swing: 0, way: { x: dir, y: 0 }, open: 0 });
      await animate(260, there, t => { me.alpha = lerp(SHADE, 0.2, t); o.swing = 0.12 * Math.sin(t * 9) * (1 - t); });
      strike(me, null, 0);
      await animate(300, there, t => { me.alpha = lerp(0.2, 1, t); });
      pulse(me, 'stretch');
      for (const i of [3, 0, 2, 1]) {
        const l = o.lanterns[i];
        await animate(130, there, t => { l.alpha = 1 - t; });
        l.up = 0;
        const q = o.spot(l);
        fx.emit({ kind: 'square', x: q.x + dir * 1.5 * me.s, y: q.y - 12 * me.s, vy: -6 * me.s, life: 320, size: 0.45, color: foxfireOf(me)[2], shrink: true, fade: 1 });
      }
    } finally {
      props.delete(o);
      me.alpha = 1;
      if (p.variant === 'bride') strike(me, null, 0);
      p.eyes = 'center';
    }
    await wait(160, there);
  },
};
