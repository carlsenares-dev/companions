// Snow in a goldfish bowl: a few flakes come down right into it and sink past her, and that gives her an idea. She gives herself a good shake,
// and there it snows, all round her, on her castle and on her head: a snow globe. And again!

import { clockNow } from '../clock.js';
import { wait, animate, clamp, rand } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { designOf } from './weapons.js';
import { cellPoint } from './heads.js';
import { flakeFalls, snowUnder } from './insnow.js';
import { settleDown } from './snowdive.js';

const MOUTH = [[8, 1], [11, 1], [9, 1]];   // where the first flakes fall in
const MANY = 30;                 // flakes in it, once it is shaken
const COLORS = ['#FFFFFF', '#FFFFFF', '#E3F1FF'];
const EMPTY = 'awshqiv';         // the letters of what a flake can be in: air and water
const FINS = 420;                // ms from one of her looks to the next (as she stays deep down in it, all of them have her in the same place)

// The flakes in the bowl: each sinks, swaying, and stays where it lands (the castle, the gravel, her head), a second one on top of it. Stirred, they
// whirl round in all of it, each on a way of its own. What is behind something isn't seen.
function flurry(me) {
  const { art } = designOf(me).body.variants.low, W = art[0].length, H = art.length, free = (c, r) => EMPTY.includes(art[r]?.[c] || '.');
  const columns = [...art[0]].map((_, c) => { let from = 0; while (from < H && !free(c, from)) from++; let to = from; while (free(c, to + 1)) to++; return from < H ? { from, to } : null; });
  const open = columns.flatMap((it, c) => (it ? [c] : [])), middle = { x: (W - 1) / 2, y: 9 };
  const it = { kind: 'flurry', owner: me, flakes: [] }, column = f => clamp(Math.round(f.x), open[0], open.at(-1));
  it.add = (x, y) => it.flakes.push({ x, y, way: rand(0, 7), out: Math.sqrt(rand(0.05, 1)), round: rand(5, 8), speed: rand(5.5, 8), color: COLORS[it.flakes.length % 3], lies: false });
  it.fill = n => { while (it.flakes.length < n) it.add(middle.x + rand(-6, 6), rand(9, 16)); };
  it.moves = (dt, stir) => {
    const heaps = {};
    for (const f of it.flakes) {
      if (stir) {
        const near = Math.min(1, 9 * dt);
        f.lies = false;
        f.way += f.round * dt;
        f.x += (middle.x + Math.cos(f.way) * f.out * 8 - f.x) * near;
        f.y += (middle.y + Math.sin(f.way) * f.out * 8 - f.y) * near;
        continue;
      }
      if (!f.lies) { f.way += 2.4 * dt; f.x += Math.sin(f.way) * 1.6 * dt; f.y += f.speed * dt; }
      const c = column(f), { from, to } = columns[c], low = to - (heaps[c] || 0);
      if (f.lies || f.y >= low) { f.lies = true; f.y = low; heaps[c] = Math.min(1, (heaps[c] || 0) + 1); } else f.y = Math.max(f.y, from);
    }
  };
  it.drawFront = now => {
    const { x, y } = cellPoint(me, [0, 0]);
    blit(it.flakes.map(f => [column(f), Math.round(f.y), f.color]).filter(([c, r]) => free(c, r)), x - me.s / 2, y - me.s / 2, me.s, now, null);
  };
  props.add(it);
  return it;
}

export default {
  label: 'Turns into a snow globe',
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = snowUnder(g);
    if (!snow) return false;
    setShape(me, 'normal', 'front');
    const globe = flurry(me);
    let last = 0;
    // `ms` of snow in there. (animate gives the share of it that is over.)
    const snows = (ms, stir, each = null) => { last = 0; return animate(ms, g, t => { globe.moves((t - last) * ms / 1000, stir); last = t; p.variant = Math.floor(clockNow() / FINS) % 2 ? 'low' : 'lowfin'; each?.(t); }); };
    const shakes = async ms => {
      Object.assign(p, { eyes: 'closed' });
      await snows(ms, true, t => {
        const beat = t * ms / 62, on = Math.min(1, 6 * (1 - t));
        snow.foot.by(1.5 * s * Math.sin(Math.PI * beat) * on);
        me.jump = 1.4 * s * Math.abs(Math.sin(Math.PI * beat / 2)) * on;
        p.variant = Math.sin(Math.PI * beat / 2) > 0 ? 'sloshl' : 'sloshr';
      });
      snow.foot.by(0);
      me.jump = 0;
    };
    try {
      // One, two, three flakes, right into it.
      p.eyes = 'up';
      const drops = MOUTH.map(async (cell, k) => {
        await wait(60 + 250 * k, g);
        await flakeFalls(g, () => cellPoint(me, cell), { ms: 900, high: 18, sway: 1.5 });
        globe.add(...cell);
      });
      for (const drop of drops) drop.catch(() => {});
      await snows(1500, false);
      await Promise.all(drops);
      p.eyes = 'center';
      await snows(500, false);
      // Oh! And if...
      p.eyes = 'wide';
      await snows(350, false);
      globe.fill(MANY);
      await shakes(850);
      p.eyes = 'wide';
      await snows(500, false);
      p.eyes = 'up';
      await snows(1000, false);
      // Again!
      p.eyes = 'center';
      await snows(250, false);
      await shakes(600);
      p.eyes = 'up';
      await snows(1200, false);
      Object.assign(p, { eyes: 'closed' });
      fx.heart(me.x, (me.bbox?.t ?? me.y - 22 * s) - 3 * s, s);
      await snows(600, false);
      await snows(300, false, t => { globe.flakes.length = Math.min(globe.flakes.length, Math.ceil(MANY * (1 - t))); });
    } finally {
      settleDown(me);
      Object.assign(p, { variant: null, eyes: 'center' });
      props.delete(globe);
    }
  },
};
