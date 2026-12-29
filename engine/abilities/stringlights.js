// Decorating: the elf strings up Christmas lights along the edge it's on, in swags hung from it,
// jingling along as they unroll behind it (on the floor, or a line of text, they lie along it with
// their bulbs standing up). Then, ta-da: they light up one after another from its end, red, green,
// blue, gold and pink, and twinkle in turn while it admires them. After a while they go dark, and
// they're gone.

import { wait, animate, tick, clamp, chance } from '../core.js';
import { setShape, standOnly } from '../companion.js';
import { standHere } from '../acts.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, floorY, visibleOn } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { lightsProp } from './lightslide.js';
import { jingle } from './jingle.js';

const SWAG = 8, SWAGS = 3;       // how wide each swag is (its pixels), and how many

export default {
  label: 'Hangs lights',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const ledge = me.anchor && baseOf(me.anchor), q = ledge?.geom();
    if (!q) return;
    // Along its surface the way there's room.
    const x0 = me.x, len = SWAG * SWAGS * s;
    const dir = (chance(0.5) ? [1, -1] : [-1, 1]).find(d => { const x = x0 + d * len; return x > q.x1 + 4 * s && x < q.x2 - 4 * s && visibleOn(ledge, x, q.y, s); });
    if (!dir) return;
    // Hung under an edge where things can hang; else laid along it.
    const hang = ledge !== FLOOR && !standOnly(me.anchor) && q.y + 8 * s < floorY(), y = q.y + (hang ? s : -s);
    const swags = [];
    try {
      for (let k = 0; k < SWAGS; k++) {
        const L = lightsProp(me, { x: x0 + dir * k * SWAG * s, y }, { x: x0 + dir * (k + 1) * SWAG * s, y }, s, { droop: hang ? 3 : 0, up: !hang, ledge });
        L.shown = 0;
        swags.push(L);
      }
      // Along it goes, the lights unrolling behind it.
      let done = false;
      const walk = travelTo({ ledge, dx: x0 + dir * len - q.x1, rest: 'stand' }, g, 'walk').finally(() => { done = true; });
      walk.catch(() => {});
      while (!done) {
        await tick(g);
        const k = Math.abs(me.x - swags[0].shift().x - x0) / (SWAG * s);
        swags.forEach((L, i) => { L.shown = clamp(k - i, 0, 1); });
      }
      await walk;
      swags.forEach(L => { L.shown = 1; });
      // Ta-da: on they come, one after another from its end, and twinkle.
      setShape(me, 'normal', 'front');
      Object.assign(p, { armL: 'up', armR: 'up', eyes: dir > 0 ? 'left' : 'right' });
      await wait(250, g);
      const bulbs = swags.flatMap(L => L.bulbs.map(bulb => ({ L, bulb, at: L.at(bulb.u) })))
        .sort((u, v) => Math.abs(v.at.x - x0) - Math.abs(u.at.x - x0));
      for (const { L, bulb, at } of bulbs) {
        bulb.lit = 1;
        const m = L.shift();
        fx.emit({ kind: 'square', x: at.x + m.x, y: at.y + m.y + (hang ? 3 : -3) * s, life: 260, size: 0.7, color: '#FFFFFF', fade: 0.9 });
        await wait(60, g);
      }
      swags.forEach(L => { L.chase = 1; });
      Object.assign(p, { armL: 'side', armR: 'side', variant: 'cheer', eyes: 'closed' });
      fx.heart(me.x, me.y - 16 * s, s);
      jingle(me, 2);
      await wait(2600, g);
      // Off they go.
      Object.assign(p, { variant: null, eyes: dir > 0 ? 'left' : 'right' });
      for (const L of swags) { L.chase = 0; for (const bulb of L.bulbs) bulb.lit = 0; }
      await wait(350, g);
      await animate(400, g, t => { for (const L of swags) L.alpha = 1 - t; });
    } finally {
      for (const L of swags) props.delete(L);
      Object.assign(p, { armL: 'side', armR: 'side', variant: null, eyes: 'center' });
    }
  },
};
