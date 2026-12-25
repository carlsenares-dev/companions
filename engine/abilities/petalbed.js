// Sleeping like a bee: a big flower comes up under her and opens, and she crawls into it head first
// and falls asleep in there, only her fuzzy tail sticking out, rising and falling with her breath,
// and giving a wiggle now and then. Waking, she backs out, a bit of pollen on her, and shakes it off.
//
// Her design draws her without her wings and feelers, for in there, as the look "snug". Any other drawing
// dives in as it is, into a flower of its own size that shows more of it.

import { clockNow } from '../clock.js';
import { wait, animate, rand, pick, clamp, easeInOut, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { aloft } from '../wander.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { mixHex, blendHex } from '../color.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { PETALS } from './beebloom.js';

const STALK = 3;                                  // the stalk under the blossom (her pixels)
const OVER = 17;                                  // how high she hovers over it first, at least
const POLLEN = ['#FF9A1F', '#FFC83D', '#FFE98A'];
const beds = new WeakMap();

// The blossom: three petals in front (L their rims, P, D the shade where they meet), two behind (B, b).
const FRONT = [
  '...LL..........L..........LL...',
  '..LPPL.......LLPLL.......LPPL..',
  '.LPPPPL.....LPPPPPL.....LPPPPL.',
  'LPPPPPPL...LPPPPPPPL...LPPPPPPL',
  'LPPPPPPPL.LPPPPPPPPPL.LPPPPPPPL',
  '.PPPPPPPPLPPPPPPPPPPPLPPPPPPPP.',
  '.DPPPPPPPDPPPPPPPPPPPDPPPPPPPD.',
  '..DPPPPPPPDPPPPPPPPPDPPPPPPPD..',
  '...DPPPPPPDPPPPPPPPPDPPPPPPD...',
  '.....DPPPPPDPPPPPPPDPPPPPD.....',
  '.......DDDDDDDDDDDDDDDDD.......'];
const BACK = [
  '.........bbbb.....bbbb.........',
  '.......bbBBBBbb.bbBBBBbb.......',
  '......bBBBBBBBBbBBBBBBBBb......',
  '.....bBBBBBBBBBBBBBBBBBBBb.....',
  '....bBBBBBBBBBBBBBBBBBBBBBb....',
  ...Array(5).fill('....BBBBBBBBBBBBBBBBBBBBBBB....')];

// How large it is for `me`: its width, how tall its front petals are, how high to hover over it, and how high
// to lie in it (inside).
function sizeOf(me) {
  const { bw, bh } = me.shapes.normal, snug = !!me.design.body.variants?.snug, deep = Math.max(3, Math.round(bh * (snug ? 0.73 : 0.5)));
  return { wide: bw + 12, deep, over: Math.max(OVER, STALK + deep + 6), inside: snug ? 2 : STALK + deep - Math.round(bh / 2) };
}

// Cells of it, w wide and h tall, open (0..1) of that, by whole rows and columns, its bottom middle at (0, 0).
function petalCells(art, colors, wide, tall, open) {
  const W = art[0].length, H = art.length, w = Math.round(wide * open), h = Math.round(tall * open), cells = [];
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const ch = art[Math.floor((r + 0.5) * H / h)][Math.floor((c + 0.5) * W / w)];
    if (ch !== '.') cells.push([c - Math.floor(w / 2), r - h, colors[ch]]);
  }
  return cells;
}

// The flower: grown (0..1) how far it's up and open. Its back petals are behind her, the front ones in front.
function bedProp(me, ledge, colors) {
  const q = ledge.geom(), s = me.s, [light, dark] = colors, { wide, deep } = sizeOf(me);
  const k = deep / FRONT.length, back2 = Math.round(BACK.length * k), lift = Math.round(4 * k);
  const front = { P: light, L: blendHex(light, '#FFFFFF', 0.5), D: blendHex(light, dark, 0.75) }, back = { B: mixHex(dark, 0.88), b: dark };
  const bed = { kind: 'petalbed', redraw: 'still', owner: me, ledge, dx: me.x - q.x1, x: me.x, y: q.y, grown: 0 };
  const up = () => Math.round(STALK * Math.min(1, bed.grown * 3)), open = () => clamp(bed.grown * 1.4 - 0.4, 0, 1);
  const draw = (cells, now) => blit(cells.map(([c, r, t]) => [c, r - up(), t]), Math.round(bed.x - s / 2), Math.round(bed.y), s, now, null);
  bed.draw = now => {
    const green = [];
    for (let k = 1; k <= up(); k++) green.push([-1, -k, '#3F8F3A'], [0, -k, '#5DB84A'], [1, -k, '#5DB84A']);
    if (bed.grown > 0.3) green.push([-2, -1, '#5DB84A'], [-3, -1, '#5DB84A'], [-4, -2, '#5DB84A'], [-5, -2, '#3F8F3A'], [2, -1, '#5DB84A'], [3, -1, '#5DB84A'], [4, -2, '#5DB84A'], [5, -2, '#3F8F3A']);
    blit(green, Math.round(bed.x - s / 2), Math.round(bed.y), s, now, null);
    draw(petalCells(BACK, back, wide, back2, open()).map(([c, r, t]) => [c, r - Math.round(lift * open()), t]), now);
  };
  bed.drawFront = now => draw(petalCells(FRONT, front, wide, deep, open()), now);
  props.add(bed);
  return bed;
}

export default {
  label: 'Sleeps in a big flower',
  sleep: {
    // The z's rise from her tail, all there is to see of her.
    zeds: me => (beds.has(me) ? { x: me.x + 2 * me.s, y: me.y - (sizeOf(me).inside + me.shapes.normal.bh + 5) * me.s } : { x: me.x, y: me.y - (me.shape.bh + me.shape.leg) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, base = me.anchor && baseOf(me.anchor), q = base?.geom(), { deep, over, inside } = sizeOf(me);
      beds.delete(me);                                       // (one from a nap that was interrupted is gone)
      if (!q || q.at || aloft(me)) { p.eyes = 'closed'; return; }   // up in the air, or on a seat: she dozes where she is
      p.sit = false;
      turnTo(me, 0);
      // Up out of its way, and there it is.
      p.eyes = 'down';
      const bed = bedProp(me, base, pick(PETALS));
      const grows = animate(900, g, t => { bed.grown = easeOut(t); });
      grows.catch(() => {});
      await animate(500, g, t => { me.jump = over * s * easeInOut(t); });
      await grows;
      p.eyes = 'closed';
      await wait(200, g);
      // Over she goes, and in, wriggling down.
      me.rotAround = 'center';
      await animate(420, g, t => { me.rot = Math.PI * easeInOut(t); });
      p.variant = 'snug';
      await animate(300, g, t => { me.jump = (over + (inside + 4 - over) * t * t) * s; });
      fx.burst(me.x, me.y - (STALK + deep) * s, s, POLLEN, 9, 11, 30, 480);
      await animate(700, g, t => { me.jump = (inside + 4 * (1 - t)) * s; me.rot = Math.PI + 0.12 * Math.sin(t * Math.PI * 6) * (1 - t); });
      me.rot = Math.PI;
      beds.set(me, { bed, next: clockNow() + rand(2500, 5000), since: 0 });
    },
    sleeping(me, now) {
      const nap = beds.get(me);
      if (!nap) return;
      me.jump = (sizeOf(me).inside + (Math.sin(now / 1000) > 0 ? 1 : 0)) * me.s;       // breathing slowly
      if (now > nap.next) Object.assign(nap, { since: now, next: now + rand(4000, 9000) });
      const w = now - nap.since;
      me.rot = Math.PI + (w < 500 ? 0.09 * Math.sin(w / 500 * Math.PI * 6) : 0);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, nap = beds.get(me), { bw, bh } = me.shapes.normal, { over, inside } = sizeOf(me);
      beds.delete(me);
      if (!nap) { p.eyes = 'center'; await wait(250, g); return; }
      // Out backwards, a bit of pollen on her.
      me.rotAround = 'center';
      await animate(420, g, t => { me.rot = Math.PI + 0.12 * Math.sin(t * Math.PI * 6); });
      await animate(300, g, t => { me.jump = (inside + (over - inside) * easeOut(t)) * s; });
      p.variant = 'pollen';
      await animate(380, g, t => { me.rot = Math.PI * (1 + easeInOut(t)); });
      Object.assign(me, { rot: 0, rotAround: 'feet' });
      p.eyes = 'center';
      await wait(250, g);
      p.eyes = 'closed';
      for (let i = 0; i < 14; i++) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * (bw / 19) * s, y: me.y - me.jump - rand(4, 13) * (bh / 15) * s, vx: rand(-18, 18) * s, vy: rand(-10, 4) * s, g: 36 * s, life: rand(450, 750), size: rand(0.45, 0.75), color: pick(POLLEN), fade: 1 });
      p.variant = null;
      await animate(420, g, t => { me.rot = 0.14 * Math.sin(t * Math.PI * 8) * (1 - t); });
      me.rot = 0;
      p.eyes = 'center';
      await animate(520, g, t => { nap.bed.grown = 1 - t; me.jump = over * s * (1 - easeInOut(t)); });
      props.delete(nap.bed);
      me.jump = 0;
      setShape(me, 'normal', 'front');
      await wait(150, g);
    },
  },
};
