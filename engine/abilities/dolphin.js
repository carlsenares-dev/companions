// A dolphin comes to play (the dolphin is sacred to Poseidon: one found his queen Amphitrite for
// him): it holds out its hand and a ring of water spins up in the air beside it; a little pool
// opens in the ground on either side, and a dolphin leaps out of one in a high arc, through the
// ring, and dives into the other with a splash. The ring bursts into sparkling drops, it smiles,
// and the pools close.
//
// The water is its outfit's sea (water.js).

import { env, wait, animate, lerp, rand, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { onSurface } from './weapons.js';
import { baseOf } from '../travel.js';
import { waterOf, pool, splash, drops, turnedPx } from './water.js';

const SKIN = { B: '#6E9FC8', b: '#4D7AA2', d: '#3E6587', w: '#EAF3FA', E: '#10202C' };
const art = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, SKIN[ch]]])));
// A dolphin facing right, its middle at (6, 3).
const DOLPHIN = art([
  '.......d.....',
  '......dd.....',
  '.d.bBBBBBB...',
  'ddbBBBBBBEBB.',
  '.dbwwwwwBBBBb',
  '.....ww......',
]);
const MID = [6, 3];
const RING = [2.5, 5];            // the ring's half-width and half-height, its pixels
const AT = 19, HIGH = 12;         // the ring: how far out to its side and how high, its pixels
const FROM = 6.5, TO = 7.5;       // the pools: how far before and after the ring, its pixels

export default {
  label: 'A dolphin leaps through a ring of water',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, water = waterOf(me);
    // To the side with more room on its surface (either, if both have it).
    const geo = me.anchor && baseOf(me.anchor).geom(), room = k => (geo ? (k > 0 ? geo.x2 - me.x : me.x - geo.x1) : 1e9);
    const want = (AT + TO + 5) * s, side = room(1) >= want && room(-1) >= want ? (Math.random() < 0.5 ? 1 : -1) : room(1) >= room(-1) ? 1 : -1;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const ring = { x: onSurface(me, me.x + side * AT * s), y: me.y - HIGH * s, r: 0, spin: 0 };
    // The ring: its far half behind the dolphin, its near half in front of it.
    const half = front => now => {
      if (ring.r <= 0.05) return;
      const ctx = env.ctx, n = 28;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, near = Math.cos(a) * side < 0;
        if (near !== front) continue;
        const x = ring.x + Math.cos(a) * RING[0] * ring.r * s, y = ring.y + Math.sin(a) * RING[1] * ring.r * s;
        ctx.fillStyle = (k + Math.floor(now / 60)) % 7 === 0 ? water[0] : k % 2 ? water[1] : water[2];
        ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
      }
    };
    const back = { kind: 'ring', owner: me, alpha: 1, draw: half(false) };
    const fish = { kind: 'dolphin', owner: me, alpha: 1, x: 0, y: 0, angle: 0, shown: false, drawFront() {
      if (!fish.shown) return;
      const ctx = env.ctx;
      for (const [c, r, color] of turnedPx(DOLPHIN, fish.angle, side, MID)) { ctx.fillStyle = color; ctx.fillRect(Math.round(fish.x + (c - 0.5) * s), Math.round(fish.y + (r - 0.5) * s), s, s); }
    } };
    const front = { kind: 'ring', owner: me, alpha: 1, drawFront: half(true) };
    props.add(back); props.add(fish); props.add(front);
    let pools = [];
    try {
      // It holds out its hand, and the ring spins up out of a swirl of drops.
      p.eyes = side > 0 ? 'right' : 'left';
      p[side > 0 ? 'armR' : 'armL'] = 'reach';
      await animate(600, g, t => {
        ring.r = easeOut(t);
        if (Math.random() < 0.7) { const a = rand(0, Math.PI * 2); fx.emit({ kind: 'square', x: ring.x + Math.cos(a) * 9 * s, y: ring.y + Math.sin(a) * 9 * s, vx: -Math.cos(a) * 18 * s, vy: -Math.sin(a) * 18 * s, life: 400, size: 0.55, color: water[1], fade: 1 }); }
      });
      // A little pool opens on either side of it.
      const ends = [ring.x - side * FROM * s, ring.x + side * TO * s].map(x => onSurface(me, x));
      pools = ends.map(x => pool(me, x, me.y, water, { r: 0 }));
      await animate(300, g, t => { for (const q of pools) q.r = 4.5 * easeOut(t); });
      await wait(200, g);
      // Out it leaps, through the ring, and in again.
      fish.shown = true;
      splash(me, ends[0], me.y, water, 0.8);
      const at = t => ({ x: lerp(ends[0], ends[1], t), y: me.y + 2 * s - 4 * (HIGH + 2) * s * t * (1 - t) });
      let passed = false;
      await animate(1000, g, t => {
        const q = at(t), n = at(Math.min(1, t + 0.02)), back2 = at(Math.max(0, t - 0.02));
        Object.assign(fish, q, { angle: side * Math.atan2(n.y - back2.y, Math.abs(n.x - back2.x) + 0.001) });
        if (!passed && t > 0.5) { passed = true; fx.star(ring.x, ring.y - RING[1] * s, 380); drops(me, ring.x, ring.y, water, { n: 6, speed: 14, up: 0.3 }); }
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x: q.x, y: q.y, vy: 4 * s, g: 40 * s, life: 300, size: 0.5, color: water[1], fade: 1 });
      });
      fish.shown = false;
      splash(me, ends[1], me.y, water, 1);
      // The ring bursts into sparkling drops; it smiles.
      await wait(200, g);
      drops(me, ring.x, ring.y, water, { n: 14, speed: 16, up: 0 });
      for (let k = 0; k < 3; k++) fx.star(ring.x + rand(-3, 3) * s, ring.y + rand(-5, 5) * s, 360 + k * 80);
      ring.r = 0;
      p[side > 0 ? 'armR' : 'armL'] = 'side';
      p.eyes = 'closed';
      pulse(me, 'stretch');
      await animate(400, g, t => { for (const q of pools) q.r = 4.5 * (1 - t); });
      await wait(300, g);
    } finally {
      for (const q of [back, fish, front, ...pools]) props.delete(q);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
    await wait(200, g);
  },
};
