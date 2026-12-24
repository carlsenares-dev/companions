// A fox asleep in the winter: curled up round and small, its big tail wrapped over its nose for a
// blanket, while it snows. The snow settles on it, a row, and another, and it doesn't mind at all.
// Now and then an ear hears something. Waking, it shakes the snow off, nose to tail.

import { clockNow } from '../clock.js';
import { env, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { designOf } from './weapons.js';
import { cellPoint } from './heads.js';
import { strike, onFeet } from './catposes.js';
import { flurries } from './snowfall.js';
import { shake, snowBurst } from './snowdive.js';

const SETTLES = [1800, 5000, 9500];   // ms until the snow on it is one row deep, and two, and three
const DRIFT = 9000;              // ms until the snow on the ground has drifted up all round it
const SNOW = ['#FFFFFF', '#E6EFFA', '#C3D6EC'];   // light, in between, and its shade
const naps = new WeakMap();

// The snow lying on it: `depth` rows on its back and its rump, not on its face or between its ears,
// thinner toward the ends; and a low drift on the ground in front of it, `ground` (0..1) of its width.
function coverProp(me) {
  const art = designOf(me).body.side.variants.curl.art, W = art[0].length;
  const top = art[0].split('').map((_, c) => art.findIndex(row => row[c] !== '.'));
  const back = top.map((r, c) => (r < 0 || c > 7 || (c > 4 && r < 3) ? null : r));
  const k = { kind: 'snowcover', redraw: 'still', owner: me, depth: 0, ground: 0, drawFront() {
    if (me.pose.variant !== 'curl') return;
    const s = me.s, ctx = env.ctx, dot = (c, r, color) => {
      const q = cellPoint(me, [c, r]);
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s);
    };
    if (k.depth) back.forEach((r, c) => {
      if (r === null) return;
      const deep = Math.min(k.depth, c < 2 || c > 6 ? 1 : 3);
      // The lowest row lies in its fur, the others on top of it.
      for (let d = 0; d < deep; d++) dot(c, r - d, SNOW[d === deep - 1 && deep > 1 ? 0 : d === 0 ? 2 : 1]);
    });
    const half = Math.round((W / 2 + 4) * k.ground);
    for (let c = -half; c < half; c++) {
      const X = Math.round(me.x + c * s), Y = Math.round(me.y), high = c >= 2 - half && c < half - 3;
      ctx.fillStyle = SNOW[2]; ctx.fillRect(X, Y - s, s, s);
      if (high) { ctx.fillStyle = SNOW[0]; ctx.fillRect(X, Y - 2 * s, s, s); }
    }
  } };
  props.add(k);
  return k;
}

export default {
  label: 'Curls up under its tail in the snow',
  sleep: {
    zeds: me => ({ x: me.x + me.face * 4 * me.s, y: me.y - 13 * me.s }),
    async fallAsleep(g) {
      const me = g.me, dir = Math.random() < 0.5 ? 1 : -1;
      // Round once, and down.
      for (const d of [dir, -dir, dir]) { setShape(me, 'side', 'side', d); await wait(300, g); }
      if (!strike(me, 'curl', dir)) return;
      me.pose.eyes = 'closed';
      naps.set(me, { t0: clockNow(), snow: flurries(me, { w: 40, h: 32, every: 260 }), cover: coverProp(me) });
      await wait(500, g);
    },
    sleeping(me, now) {
      const nap = naps.get(me);
      if (!nap) return;
      const t = now - nap.t0, art = me.design.body.side.variants.curl.art;
      nap.cover.depth = SETTLES.filter(ms => t > ms).length;
      nap.cover.ground = Math.min(1, t / DRIFT);
      me.shape = { bw: art[0].length, bh: art.length - (Math.sin(now / 1000) > 0.35 ? 1 : 0), leg: 0 };   // breathing
      me.target = { ...me.shape, view: 'side', face: me.face };
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      if (!nap) return;
      nap.snow.until = clockNow();
      try {
        await wait(300, g);
        if (nap.cover.depth) snowBurst(me.x, me.y - 9 * me.s, me.s, 14, 0.8);
        props.delete(nap.cover);
        onFeet(me, me.face);
        p.eyes = 'center';
        await shake(g, 620);
        await animate(200, g, () => {});
        setShape(me, 'normal', 'front');
        await wait(200, g);
      } finally { props.delete(nap.cover); me.rot = 0; p.tail = 0; }
    },
  },
};
