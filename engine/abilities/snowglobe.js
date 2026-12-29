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

const MOUTH = [[5, 1], [8, 1], [6, 1]];    // where the first flakes fall in
const MANY = 14;                 // flakes in it, once it is shaken
const COLORS = ['#FFFFFF', '#FFFFFF', '#E3F1FF'];
const EMPTY = 'awsivx';          // the letters of what a flake can be in: air and water (x: a flake that is drawn there)
const WHIRL = { x: 5, y: 2.2, at: 2.7 };   // how far aside, up and down they whirl, and round which row: over her head, where one sees them
const FINS = 420;                // ms from one of her looks to the next (as she stays deep down in it, all of them have her in the same place)

// The flakes in the bowl: each sinks, swaying, and stays where it lands (the castle, her head, what grows there), beside another one if it can, or on
// top of it, but always under water. Stirred, they whirl round over all of that, each on a way of its own. What is behind something isn't seen.
function flurry(me) {
  const { variants } = designOf(me).body, art = variants.low.art, H = art.length, free = (c, r, rows = art) => EMPTY.includes(rows[r]?.[c] || '.');
  const surface = art.findIndex(row => row.includes('s'));
  // Of each column: its highest free row, the lowest of those under it, and how many flakes lie there on top of each other at most.
  const columns = [...art[0]].map((_, c) => { let from = 0; while (from < H && !free(c, from)) from++; let to = from; while (free(c, to + 1)) to++; return from < H ? { from, to, most: clamp(to - surface + 1, 1, 2), lie: 0 } : null; });
  const open = columns.flatMap((it, c) => (it ? [c] : [])), middle = (art[0].length - 1) / 2;
  const it = { kind: 'flurry', owner: me, flakes: [] }, column = f => clamp(Math.round(f.x), open[0], open.at(-1));
  it.add = (x, y) => it.flakes.push({ x, y, way: rand(0, 7), out: Math.sqrt(rand(0.05, 1)), round: rand(5, 8), speed: rand(1.8, 3), color: COLORS[it.flakes.length % 3], lies: false });
  it.fill = n => { while (it.flakes.length < n) it.add(middle + rand(-4, 4), rand(4, 9)); };
  it.moves = (dt, stir) => {
    if (stir) for (const c of open) columns[c].lie = 0;
    for (const f of it.flakes) {
      if (stir) {
        const near = Math.min(1, 9 * dt);
        f.lies = false;
        f.way += f.round * dt;
        f.x += (middle + Math.cos(f.way) * f.out * WHIRL.x - f.x) * near;
        f.y += (WHIRL.at + Math.sin(f.way) * f.out * WHIRL.y - f.y) * near;
        continue;
      }
      if (f.lies) continue;
      f.way += 2.4 * dt; f.x += Math.sin(f.way) * 1.6 * dt; f.y += f.speed * dt;
      const c = column(f), { from, to, most, lie } = columns[c];
      if (f.y < to - Math.min(lie, most - 1)) { f.y = Math.max(f.y, from); continue; }
      const at = [c, c - 1, c + 1].filter(k => columns[k]).reduce((best, k) => (columns[k].lie < columns[best].lie ? k : best)), its = columns[at];
      Object.assign(f, { lies: true, x: at, y: its.to - Math.min(its.lie, its.most - 1) });
      its.lie++;
    }
  };
  it.drawFront = now => {
    const { x, y } = cellPoint(me, [0, 0]), shown = variants[me.pose.variant]?.art;
    blit(it.flakes.map(f => [column(f), Math.round(f.y), f.color]).filter(([c, r]) => free(c, r, shown)), x - me.s / 2, y - me.s / 2, me.s, now, null);
  };
  props.add(it);
  return it;
}

export default {
  label: 'Snow globe',
  snowSize: 'medium',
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
      fx.heart(me.x, (me.bbox?.t ?? me.y - 13 * s) - 3 * s, s);
      await snows(600, false);
      await snows(300, false, t => { globe.flakes.length = Math.min(globe.flakes.length, Math.ceil(MANY * (1 - t))); });
    } finally {
      settleDown(me);
      Object.assign(p, { variant: null, eyes: 'center' });
      props.delete(globe);
    }
  },
};
