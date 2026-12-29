// Getting anywhere far by lily pad: a row of lily pads pops up in the air, each on a little water of
// its own, all the way there, and off it leaps, from pad to pad. Each one dips under it, dripping,
// and is gone as it leaps on.

import { wait, animate, lerp, clamp, rand, chance, easeOut } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { drops } from './water.js';
import { LOOKS } from './pond.js';
import { leap } from './froghop.js';
import { plainLook } from './ownlook.js';

const APART = 18;                 // how far apart the pads are, about, its pixels
const SEAT = 15;                  // how wide one the pads are made for, its pixels: a wider one gets bigger pads
const WATER = LOOKS.pond.water;
const COLORS = { L: '#A6E070', G: '#5DB84A', g: '#3F8F3A', W: WATER[2], w: WATER[1], P: '#FF9EC2', p: '#F06A9E', Y: '#FFE07A' };
const PAD = ['...LLLLLLL.....', '.LLGGGGGGG.GLL.', 'GGGGGGGGGG.GGGG', '.gggggggggggg..', '..wWWWwWWWWw...', '....WWWWWW.....'];
const FLOWER = ['.P.P.', 'PpYpP', '.PPP.'];
const PLAIN = sprite(PAD.join('\n'), COLORS, -7, -1);
const BLOOMING = [...PLAIN, ...sprite(FLOWER.join('\n'), COLORS, 2, -3)];

// A lily pad in the air, its middle at (x, y): grown (0..1) how far it has opened, dip how deep it's
// pushed down (its pixels).
function padProp(me, x, y, s) {
  const pad = { kind: 'lilypad', redraw: 'still', owner: me, x, y, s, art: chance(0.4) ? BLOOMING : PLAIN, grown: 0, dip: 0, alpha: 1 };
  pad.draw = now => {
    const half = 8 * pad.grown;
    blit(pad.art.filter(([c]) => Math.abs(c + 0.5) <= half), Math.round(pad.x), Math.round(pad.y + pad.dip * s), s, now, null);
  };
  props.add(pad);
  return pad;
}

// It goes: down and away, the last of its water dripping.
async function gone(g, pad) {
  drops(g.me, pad.x, pad.y + 4 * pad.s, WATER, { n: 4, speed: 8, up: 0.2 });
  await animate(260, g, t => { pad.dip = 5 * t; pad.alpha = 1 - t; });
  props.delete(pad);
}

export default {
  label: 'Water lilies',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s, u = s * Math.max(1, Math.round(me.shapes.normal.bw / SEAT));   // (u: the pads' pixels)
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0) / u, n = clamp(Math.round(dist / APART) - 1, 1, 7), dir = Math.sign(end.x - x0) || me.face || 1;
    plainLook(me, dir);
    p.eyes = end.y < y0 - 8 * s ? 'up' : 'center';
    // Pop, pop, pop: the pads, all the way there, in a gentle arch.
    const pads = [];
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), pad = padProp(me, lerp(x0, end.x, t), lerp(y0, end.y, t) - (5 * Math.sin(Math.PI * t) + rand(-1, 1)) * s, u);
      pads.push(pad);
      drops(me, pad.x, pad.y + 2 * u, WATER, { n: 4, speed: 12 });
      animate(200, g, k => { pad.grown = easeOut(k); }).catch(() => {});
      await wait(me.hurry ? 40 : 110, g);
    }
    await wait(120, g);
    p.eyes = 'center';
    for (const pad of pads) {
      await leap(() => ({ x: pad.x, y: pad.y }), g, { quick: 1 });
      // The pad gives under it and comes up again, and it with it.
      drops(me, pad.x, pad.y + 3 * u, WATER, { n: 6, speed: 14, up: 0.3 });
      await animate(170, g, t => { pad.dip = 2 * Math.sin(Math.PI * t); me.jump = -pad.dip * u; });
      pad.dip = 0; me.jump = 0;
      gone(g, pad).catch(() => {});
    }
    end = spotPoint(me, spot) || end;
    await leap(() => spotPoint(me, spot) || end, g, { toScale: spotScale(me, spot) });
  },
};
