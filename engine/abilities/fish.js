// Catching a fish, like a hungry penguin (Tux): a fish comes flipping down out of the sky in front
// of it, it looks up and catches it in its beak, tosses it up once, catches it head first and gulps
// it down. A happy shiver, a heart, and a pat on its belly with a flipper. Its beak is the side
// view's first "mouths" point.

import { tick, wait, animate, lerp, rand } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';

const COLORS = { a: '#8FB3D1', b: '#DCE8F3', K: '#18181D', t: '#6E94B5' };
const sprite = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, COLORS[ch]]])));
// The fish lying across (head to the left), and head down; flipped for the other way.
const ACROSS = sprite(['..aaa.t', 'aKbbbtt', '..aaa.t']);
const DOWN = sprite(['t.t', '.t.', 'aba', 'aba', 'aba', '.K.', '.a.']);
const flip = px => px.map(([c, r, t]) => [-c, r, t]);
const DROPS = ['#BFE3FF', '#FFFFFF', '#8FC8F2'];

export default {
  label: 'Catches fish',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, mouth = me.design.body.side?.mouths?.[0];
    const geo = me.anchor?.rest === 'stand' ? baseOf(me.anchor).geom() : null;
    if (!geo || !mouth) return;
    const dir = me.x + 16 * s < geo.x2 ? 1 : me.x - 16 * s > geo.x1 ? -1 : 0;
    if (!dir) return;
    setShape(me, 'side', 'side', dir);
    await wait(300, g);
    // The fish: where it is (its middle) and how it's drawn, every frame until it's eaten.
    const beak = () => pointOf(me, mouth);
    const fish = { x: 0, y: 0, art: ACROSS, cut: Infinity, on: true };
    const draw = (async () => {
      while (fish.on) {
        await tick(g);
        const k = Math.max(1, Math.round(me.s * 0.8)), art = fish.art.filter(([, r]) => r < fish.cut);
        const w = Math.max(...fish.art.map(q => q[0])) - Math.min(...fish.art.map(q => q[0])) + 1, h = Math.max(...fish.art.map(q => q[1])) + 1;
        const left = Math.min(...fish.art.map(q => q[0]));
        fx.emit({ kind: 'sprite', art: art.map(([c, r, t]) => [c - left, r, t]), x: fish.x - w * k / 2, y: fish.y - h * k / 2, life: 14, scale: k, fade: 1 });
      }
    })().catch(() => {});
    try {
      // Down it comes, flipping over and over, and it looks up at it.
      const b0 = beak(), x0 = b0.x + dir * 8 * s, y0 = b0.y - 17 * s;
      fx.star(x0, y0, 500);
      p.eyes = 'up';
      await animate(1000, g, t => {
        const b = beak();
        fish.x = lerp(x0, b.x, t); fish.y = lerp(y0, b.y, t * t);
        fish.art = Math.floor(t * 9) % 2 ? DOWN : dir > 0 ? flip(ACROSS) : ACROSS;
      });
      // Caught, crosswise in its beak.
      fish.art = dir > 0 ? flip(ACROSS) : ACROSS;
      p.eyes = 'center';
      fx.burst(fish.x, fish.y, s, DROPS, 6, 5, 30, 300);
      await animate(500, g, () => { const b = beak(); fish.x = b.x; fish.y = b.y; });
      // A toss up and over, and down head first.
      const b1 = beak();
      p.eyes = 'up';
      await animate(650, g, t => {
        fish.x = b1.x; fish.y = b1.y - 14 * s * 4 * t * (1 - t);
        fish.art = t < 0.75 ? (Math.floor(t * 8) % 2 ? DOWN : ACROSS) : DOWN;
      });
      // Gulp: into the beak it goes.
      fish.art = DOWN;
      await animate(300, g, t => { const b = beak(); fish.x = b.x; fish.y = b.y + t * 4 * s; fish.cut = Math.ceil(7 * (1 - t)); });
    } finally {
      fish.on = false;
    }
    await draw;
    p.eyes = 'closed';
    await animate(260, g, t => { me.jump = Math.sin(t * Math.PI) * 1.5 * s; });
    me.jump = 0;
    fx.heart(me.x, me.y - 16 * s, s);
    // A pat on the belly: its flipper comes forward, twice.
    for (let k = 0; k < 2; k++) {
      await animate(140, g, t => { p.armR = 0.7 * t; });
      await animate(140, g, t => { p.armR = 0.7 * (1 - t); });
    }
    p.armR = 'side';
    await wait(rand(300, 500), g);
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
