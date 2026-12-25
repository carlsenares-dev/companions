// Sleeping while the snow settles on it (the Snowman): snow starts falling gently around him, his
// coal eyes close, and it settles: a little drift heaps up round his base, rising and falling with
// his breath, and a cap of snow builds up on top of everything (his hat, its brim, his shoulders),
// a little deeper the longer he sleeps. Waking, he blinks and gives himself a shake, and the snow
// flies off.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, easeOut } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { nestProp, flurry } from './nest.js';
import { flurries, FLAKES } from './snowfall.js';
import { designOf } from './weapons.js';

const DRIFT = ['#FFFFFF', '#E8F0FA', '#CFDFF1', '#F6FAFF', '#BCD1EA'];
const HEAP = 4;                  // how high the drift gets in front of it, its pixels
const GROW = 8000;               // ms for the drift to heap up
const CAP = [2500, 7000];        // ms until the cap of snow on top is one row deep, and two
const CAP_COLORS = ['#FFFFFF', '#EEF4FC'];
const naps = new WeakMap();

// The top of each column of its drawing (front view): the row of its highest pixel, or null.
function tops(me) {
  const art = designOf(me).body.art;
  return art[0].split('').map((_, c) => { const r = art.findIndex(row => row[c] !== '.' && row[c] !== ' '); return r < 0 ? null : r; });
}

// The cap of snow on top of it: `depth` rows on each column's highest pixel (the second row only
// where the top is flat, so it's rounded at the edges).
function capProp(me) {
  const top = tops(me), k = { kind: 'snowcap', redraw: 'still', owner: me, depth: 0 };
  k.drawFront = () => {
    const s = me.s, ctx = env.ctx;
    if (!k.depth || me.alpha <= 0) return;
    top.forEach((r, c) => {
      if (r === null) return;
      const flat = top[c - 1] === r && top[c + 1] === r;
      for (let d = 1; d <= Math.min(k.depth, flat ? 2 : 1); d++) {
        const q = pointOf(me, [c, r - d]);
        ctx.fillStyle = CAP_COLORS[d === k.depth || !flat ? 0 : 1];
        ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s);
      }
    });
  };
  props.add(k);
  return k;
}

export default {
  label: 'Sleeps as the snow settles on it',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: (me.bbox ? me.bbox.t : me.y - 16 * me.s) - 3 * me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor);
      setShape(me, 'normal', 'front');
      const nap = { t0: clockNow(), snow: flurries(me, { w: 40, h: 36, every: 240 }), cap: capProp(me), drift: null };
      naps.set(me, nap);
      if (base?.geom()) nap.drift = nestProp(me, DRIFT, { ledge: base, x: me.x, w: designOf(me).body.art[0].length + 9, h: HEAP, s });
      me.pose.eyes = 'closed';
      await wait(600, g);
    },
    // The snow settles: the drift heaps up and breathes with it, the cap gets deeper.
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      const t = now - nap.t0;
      if (nap.drift) {
        nap.drift.grown = easeOut(Math.min(1, t / GROW));
        nap.drift.breath = 0.5 + 0.5 * Math.sin(now / 1000);
      }
      nap.cap.depth = t > CAP[1] ? 2 : t > CAP[0] ? 1 : 0;
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, nap = naps.get(me);
      naps.delete(me);
      if (!nap) return;
      nap.snow.until = clockNow();
      try {
        me.pose.eyes = 'center';
        await wait(350, g);
        // A shake, and off flies the snow.
        if (nap.cap.depth) {
          const top = me.bbox ? me.bbox.t : me.y - 16 * s;
          for (let i = 0; i < 12; i++) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * s, y: top + rand(0, 8) * s, vx: rand(-14, 14) * s, vy: -rand(6, 14) * s,
            g: 60 * s, life: rand(350, 600), size: rand(0.45, 0.8), color: FLAKES[i % FLAKES.length], fade: 1 });
        }
        props.delete(nap.cap);
        if (nap.drift) flurry(nap.drift, DRIFT, 8, me.x);
        await animate(520, g, t => { me.rot = 0.09 * Math.sin(t * 5 * Math.PI) * (1 - t); if (nap.drift) nap.drift.grown = Math.max(0, nap.drift.grown - 0.04); });
        me.rot = 0;
        if (nap.drift) {
          const h0 = nap.drift.grown;
          await animate(300, g, t => { nap.drift.grown = h0 * (1 - t); });
        }
      } finally {
        me.rot = 0;
        props.delete(nap.cap);
        if (nap.drift) props.delete(nap.drift);
      }
    },
  },
};
