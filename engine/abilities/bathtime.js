// A bubble bath (the rubber duck, where it belongs): water wells up around it, it floats and rocks a
// little, a heap of foam grows on its head, and with its eyes shut it lets a few soap bubbles go up.
// Then the foam melts and the water runs off. Where there may be a little more going on, it shakes the
// foam off at the end instead, and gives a squeak.

import { may, env, wait, animate, lerp, clamp, rand, pick, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, lookAround, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { pool } from './water.js';
import { topAt } from './topof.js';
import { nowhereToPut } from './endsof.js';

const WATER = ['#EAF8FF', '#BCE4F8', '#8CCDEF', '#6BB8E2'], R = 9.5;      // how far the water goes to each side, its pixels
const FOAM = { F: '#FFFFFF', f: '#D9EEFA', b: '#A6D0EA' }, SHEEN = ['#FF9AD5', '#8FCBFF', '#8FF0C8'];
const rows = art => art.flatMap((row, r) => [...row].flatMap((ch, c) => (FOAM[ch] ? [[c, r, FOAM[ch]]] : [])));
// The foam on its head, from the first dab to the whole heap; each lies on its lowest row.
const HEAP = [['.Ff.'], ['..Ff..', 'bFFFfb'], ['..Ff...', '.FFFfF.', 'bFFfFfb'], ['...Ff...', '.FFFFfF.', 'FFFFfFFf', 'bfFfFffb']].map(art => ({ px: rows(art), wide: art[0].length, high: art.length }));
// And what swims on the water: [across, up], bobbing in its own time.
const CLUMPS = [[-8, 1, 0], [-4, 0, 1.7], [4, 0, 3.1], [7, 1, 4.4]], CLUMP = rows(['.Ff', 'bfb']);
const BUBBLE = [[1, 0, 0], [2, 0, 1], [0, 1, 0], [3, 1, 2], [0, 2, 2], [3, 2, 1], [1, 3, 1], [2, 3, 2]];

function bath(me) {
  const water = pool(me, me.x, me.y, WATER, { front: true });
  const foam = { kind: 'foam', owner: me, heap: 0, swims: 0, bubbles: [], drawFront(now) {
    const s = me.s, ctx = env.ctx, base = ctx.globalAlpha;
    water.x = me.x; water.y = me.y - 1.5 * s;
    ctx.globalAlpha = base * foam.swims;
    for (const [c, r, at] of CLUMPS) blit(CLUMP, me.x + (c - 1.5) * s, me.y - (r + 1 + (Math.sin(now / 700 + at) > 0.3 ? 1 : 0)) * s, s, now, null);
    const top = topAt(me, 0), step = Math.ceil(foam.heap * HEAP.length);
    if (top && step) {
      const { px, wide, high } = HEAP[step - 1];
      ctx.globalAlpha = base * Math.min(1, foam.heap * 4);
      blit(px, top.x - wide / 2 * s, top.y - (high - 1) * s, s, now, null);
    }
    for (const b of foam.bubbles) {
      const from = topAt(me, 0);
      if (!from || b.k <= 0 || b.k >= 1) continue;
      ctx.globalAlpha = base * Math.min(1, b.k * 5, (1 - b.k) * 3) * 0.9;
      const x = from.x + (b.x + 1.2 * Math.sin(b.k * 7 + b.x)) * s, y = from.y - (3 + 8 * b.k) * s;
      blit(BUBBLE.map(([c, r, i]) => [c, r, c === 1 && r === 0 ? '#FFFFFF' : SHEEN[(i + Math.floor(now / 400)) % 3]]), x - 2 * s, y - 2 * s, s, now, null);
    }
    ctx.globalAlpha = base;
  } };
  props.add(foam);
  return { water, foam, done() { props.delete(water); props.delete(foam); } };
}

export default {
  label: 'Bubble bath',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    if (nowhereToPut(me)) return lookAround(g);
    const { rot, rotAround, steady, jump = 0 } = me, { eyes } = p, tub = bath(me), { water, foam } = tub;
    // It floats a little above the ground, and rocks.
    const float = (deep, ms) => {
      me.jump = jump + deep * (1.4 + 0.5 * Math.sin(ms / 640)) * me.s;
      me.rot = rot + deep * 0.05 * Math.sin(ms / 900);
    };
    let swum = 0;
    const swim = (ms, fn) => { const from = swum; return animate(ms, g, t => { swum = from + ms * t; float(1, swum); fn(t); }); };
    try {
      setShape(me, 'normal', 'front');
      me.steady = true; me.rotAround = 'feet';
      await animate(1500, g, t => { const k = easeInOut(t); water.r = R * k; foam.swims = clamp(2 * k - 1, 0, 1); float(k, 0); });
      await swim(2200, t => { foam.heap = t; });
      await wait(0, g);
      p.eyes = 'closed';
      foam.bubbles = [{ x: -2, k: 0 }, { x: 2, k: 0 }, { x: 0, k: 0 }];
      await swim(5400, t => { foam.bubbles.forEach((b, i) => { b.k = clamp((t * 5400 - i * 1300) / 2600, 0, 1); }); });
      p.eyes = eyes;
      const shakes = may(g, 'medium');
      if (shakes) {
        const top = topAt(me, 0), s = me.s;
        await animate(620, g, t => { me.rot = rot + 0.13 * Math.sin(t * 6 * Math.PI) * (1 - t); });
        if (top) for (let i = 0; i < 12; i++) fx.emit({ kind: 'square', x: top.x + rand(-3, 3) * s, y: top.y - rand(0, 3) * s, vx: (i % 2 ? 1 : -1) * rand(8, 20) * s,
          vy: -rand(6, 16) * s, g: 55 * s, life: rand(420, 640), size: rand(0.8, 1.4), color: pick(Object.values(FOAM)), fade: 0.8 });
        foam.heap = 0;
        swum = 0;
      } else await swim(1800, t => { foam.heap = 1 - t; });
      const last = { jump: me.jump - jump, rot: me.rot - rot };
      await animate(1500, g, t => {
        const k = 1 - easeInOut(t);
        water.r = R * k; foam.swims = clamp(2 * k - 1, 0, 1);
        me.jump = jump + last.jump * k; me.rot = rot + last.rot * k;
      });
      if (shakes) await happyHop(g, 1);
    } finally {
      tub.done();
      p.eyes = eyes;
      Object.assign(me, { rot, rotAround, steady, jump });
    }
  },
};
