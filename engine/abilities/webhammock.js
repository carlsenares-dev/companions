// Sleeping in a hammock of web (Anansi): he puts up two twigs, spins a web between them, thread by
// thread, climbs in and lets it rock him to sleep. Where there's no room for the twigs he tucks his
// legs in and naps where he is.

import { env, wait, animate, lerp, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { strand } from './webthread.js';

const TALL = 15, SAG = 4;                      // the twigs' height and how far the web sags for one as tall as he is (his pixels)
// The twigs' distance from the middle and their height for one of its size.
const sizeOf = me => ({ half: Math.max(8, Math.ceil(me.shapes.normal.bw / 2) + 5), tall: Math.max(8, me.shapes.normal.bh + 2) });
const UP = 2;                                  // how far off the ground he lies
const TWIG = ['#6B4A2B', '#8A6238', '#4F9A4B'];
const naps = new WeakMap();

// A hammock at x0() on y: `web` of its threads spun (0..1), rocked `swing` pixels to the side.
function hammock(me, at) {
  const o = { kind: 'webhammock', owner: me, web: 0, up: 0, swing: 0, alpha: 1 };
  const { half, tall } = sizeOf(me), k = tall / TALL, threads = Math.max(2, Math.round(2 * k));
  // Threads from the first of these [height, sag] to the second, more of them in a larger one.
  const web = ([high, low], n) => {
    const rows = Array.from({ length: threads }, (_, i) => high.map((v, j) => lerp(v, low[j], i / (threads - 1)) * k));
    const p = at(), s = me.s, ctx = env.ctx, a = ctx.globalAlpha;
    if (!p) return;
    ctx.globalAlpha = a * o.alpha;
    for (const [i, [high, sag]] of rows.entries()) {
      const part = Math.max(0, Math.min(1, (o.web * n * threads) / 2 - i));
      if (part <= 0) continue;
      const y = p.y - high * s, x1 = p.x - half * s, x2 = lerp(x1, p.x + half * s, part);
      strand(s, { x: x1, y }, { x: x2, y }, (sag + o.swing * 0.25) * s * part);
    }
    ctx.globalAlpha = a;
  };
  o.draw = () => {
    const p = at(), s = me.s, ctx = env.ctx;
    if (!p) return;
    const a = ctx.globalAlpha; ctx.globalAlpha = a * o.alpha;
    for (const side of [-1, 1]) {
      const h = Math.round(tall * o.up), x = Math.round(p.x + side * half * s - s / 2);
      for (let r = 0; r < h; r++) { ctx.fillStyle = TWIG[r % 3 === 1 ? 1 : 0]; ctx.fillRect(x, Math.round(p.y - (r + 1) * s), s, s); }
      if (o.up >= 1) { ctx.fillStyle = TWIG[2]; ctx.fillRect(x + side * s, Math.round(p.y - (tall - 1) * s), s, s); ctx.fillRect(x + side * s, Math.round(p.y - tall * s), 2 * s * side, s); }
    }
    ctx.globalAlpha = a;
    web([[12, SAG - 1], [11, SAG]], 4);
  };
  o.drawFront = () => { o.web > 0.5 && web([[10, SAG + 1], [9, SAG + 1.5]], 4); };
  props.add(o);
  return o;
}

export default {
  label: 'Sleeps in a web hammock',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s, { half, tall } = sizeOf(me);
      const fits = q && !q.at && base.kind !== 'text' && me.x - (half + 1) * s >= q.x1 && me.x + (half + 1) * s <= q.x2 && (q.room == null || q.room > (tall + 4) * s);
      if (fits) {
        const bed = hammock(me, () => { const now = base.geom(); return now && { x: now.x1 + (me.anchor?.dx ?? me.x - now.x1), y: now.y }; });
        naps.set(me, bed);
        p.armL = p.armR = 'up';
        await animate(350, g, t => { bed.up = t; });
        await animate(1300, g, t => { bed.web = t; p.eyes = Math.sin(t * 14) < 0 ? 'left' : 'right'; });
        p.armL = p.armR = 'side';
        pulse(me, 'squash');
        await animate(380, g, t => { me.jump = (Math.sin(Math.PI * t) * 6 + UP * t) * s; });
        me.rotAround = 'center';
      }
      p.eyes = 'closed';
      await wait(500, g);
    },
    // Rocked to and fro.
    sleeping(me, now) {
      const bed = naps.get(me);
      if (!bed || !props.has(bed)) return;
      bed.swing = Math.sin(now / 900) * 1.4;
      me.rot = Math.sin(now / 900) * 0.05;
      me.jump = UP * me.s;
    },
    async wakeUp(g) {
      const me = g.me, bed = naps.get(me);
      naps.delete(me);
      me.rot = 0; me.rotAround = 'feet';
      me.pose.eyes = 'center';
      if (!bed) return;
      const from = me.jump;
      await animate(320, g, t => { me.jump = Math.sin(Math.PI * t) * 5 * me.s + from * (1 - t); });
      me.jump = 0;
      await animate(450, g, t => { bed.web = 1 - easeInOut(t); bed.up = 1 - t; bed.alpha = 1 - t; });
      props.delete(bed);
    },
  },
};
