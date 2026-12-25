// Pumpkin seeds at a pest (the Jack-o'-lantern), never the same move twice running: side-on, it
// puffs up and spits a seed at it, ptoo, in an arc, three times (the last finishes it); or it draws
// a deep breath, its candle flaring, and sprays a rattling fan of seeds at it; or it tucks in its
// vines and rolls right into it, bowling it over. Seeds bounce off and fall. They fly at it from
// afar, so in a duel it keeps its distance ("range": "far"); it only rolls at one on the surface
// it's on, and spits otherwise.

import { clockNow } from '../clock.js';
import { wait, animate, clamp, lerp, rand, weighted, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { killMite, standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { arc } from './pebble.js';
import { groundOf } from './weapons.js';
import { rollAlong } from './ballroll.js';
import { settle } from './curlroll.js';
import { tuckIn, unroll } from './pumpkinroll.js';
import { light, flare, faceOf } from './candlelight.js';

// A pumpkin seed: a little cream oval, its (0, 0) at its middle.
export const SEED = [[-1, 0, '#FBF1D6'], [0, 0, '#FBF1D6'], [1, 0, '#E6D3A2'], [0, 1, '#E6D3A2']];
// In a duel, from as far off as the other is, a little one can't be seen: a fat one.
const FAT = [[-1, -1, '#FFFBEA'], [0, -1, '#FFFBEA'], [1, -1, '#FBF1D6'], [-2, 0, '#FFFBEA'], [-1, 0, '#FFFBEA'], [0, 0, '#FBF1D6'], [1, 0, '#FBF1D6'], [2, 0, '#E6D3A2'],
  [-2, 1, '#FBF1D6'], [-1, 1, '#FBF1D6'], [0, 1, '#FBF1D6'], [1, 1, '#E6D3A2'], [2, 1, '#E6D3A2'], [-1, 2, '#E6D3A2'], [0, 2, '#E6D3A2'], [1, 2, '#C9B27A']];
const seedFor = mite => (mite.foe ? FAT : SEED);
const BITS = ['#F5891F', '#FBF1D6', '#FFC22E'];

// Where a seed goes: at the pest (just above the ground), or the other in a duel.
const target = (mite, s) => (mite.foe ? { x: mite.x, y: mite.y } : { x: mite.x, y: groundOf(mite) - 1.5 * s });

// A seed flying (a prop in front of everyone).
function seedProp(me, at, art) {
  const o = { kind: 'seed', owner: me, x: at.x, y: at.y, alpha: 1, drawFront(now) { blit(art, o.x - me.s / 2, o.y - me.s, me.s, now, null); } };
  props.add(o);
  return o;
}

// A seed bounces off what it hit and falls away.
function bounceOff(me, x, y, dir, art) {
  const s = me.s;
  fx.emit({ kind: 'sprite', art, x, y, vx: -dir * rand(8, 16) * s, vy: -rand(14, 22) * s, g: 90 * s, life: 650, scale: s });
  fx.burst(x, y, s, BITS, 3, 5, 0, 200);
}

// Ptoo: three seeds, one after another, each with a puff of its cheeks first.
const spit = {
  label: 'Spits pumpkin seeds',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    let seed = null;
    me.rotAround = 'feet';
    try {
      setShape(me, 'side', 'side', dir);
      await wait(200, g);
      for (let k = 0; k < 3; k++) {
        // Breathing in, tipped back a little...
        p.variant = null;
        await animate(170, g, t => { me.rot = -dir * 0.1 * t; });
        // ...ptoo!
        p.variant = 'oh';
        me.rot = dir * 0.05;
        const from = faceOf(me), to = target(mite, s), far = Math.abs(to.x - from.x) / s;
        fx.burst(from.x + dir * s, from.y, s, BITS, 2, 4, 0, 160);
        seed = seedProp(me, from, seedFor(mite));
        await arc(g, seed, from, () => target(mite, s), clamp(far * 9, 200, 460), clamp(far * 0.12, 2, 7));
        props.delete(seed); seed = null;
        mite.hit = 1;
        bounceOff(me, to.x, to.y, dir, seedFor(mite));
        me.rot = 0;
        if (mite.missed || mite.connected) break;          // (in a duel: it struck or it didn't, and none after it does nothing)
        if (k < 2) { await wait(110, g); mite.hit = 0; }
      }
      killMite(mite);
      await wait(250, g);
    } finally {
      if (seed) props.delete(seed);
      me.rot = 0; p.variant = null;
    }
  },
};

// A deep breath, its candle flaring white-hot, and a rattling spray of seven seeds in a fan.
const SPRAY = 7, GAP = 85, FLIGHT = 230;
const spray = {
  label: 'Sprays a fan of seeds',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    const candle = light(me, 'full');
    const seeds = { kind: 'seeds', owner: me, list: [], drawFront(now) { for (const q of seeds.list) if (q.on) blit(seedFor(mite), q.x - s / 2, q.y - s, s, now, null); } };
    props.add(seeds);
    me.rotAround = 'feet';
    try {
      setShape(me, 'side', 'side', dir);
      await wait(180, g);
      // A deep breath: it tips back and its light flares up.
      p.variant = 'oh';
      candle.level = 'bright';
      const glowing = flare(g, 900, 0.8).catch(() => {});
      await animate(520, g, t => { me.rot = -dir * 0.14 * easeOut(t); });
      // Rat-a-tat: one seed after another, fanning a little, each with a kick back.
      seeds.list = Array.from({ length: SPRAY }, (_, k) => ({ k, on: false, done: false, spread: (k % 3 - 1) * rand(1, 3) }));
      const t0 = clockNow(), total = (SPRAY - 1) * GAP + FLIGHT;
      let hits = 0;
      await animate(total, g, () => {
        const now = clockNow() - t0, from = faceOf(me), to = target(mite, s);
        me.rot = dir * 0.04 * Math.sin(now / GAP * Math.PI * 2);
        for (const q of seeds.list) {
          const t = (now - q.k * GAP) / FLIGHT;
          if (t < 0 || q.done) continue;
          if (mite.missed) {                         // (the other got out of the way of the first: the rest fall short)
            q.done = true;
            if (q.on) { q.on = false; bounceOff(me, q.x, q.y, dir, seedFor(mite)); }
            continue;
          }
          if (!q.on) { q.on = true; fx.burst(from.x + dir * s, from.y, s, BITS, 1, 3, 0, 120); }
          if (t >= 1) {
            q.done = true; q.on = false;
            hits++;
            mite.hit = hits % 2;                       // each seed a blow of its own
            bounceOff(me, to.x, to.y + q.spread * s, dir, seedFor(mite));
            continue;
          }
          q.x = lerp(from.x, to.x, t); q.y = lerp(from.y, to.y + q.spread * s, t) - 4 * 2 * s * t * (1 - t);
        }
      });
      mite.hit = 1;
      killMite(mite);
      candle.level = 'full';
      await glowing;
      await wait(200, g);
    } finally {
      props.delete(seeds);
      candle.done();
      me.rot = 0; p.variant = null;
    }
  },
};

// Is the pest (or the other, in a duel) on the surface it's on, so it can roll there?
function sameSurface(me, mite) {
  const mine = me.anchor && baseOf(me.anchor), theirs = mite.foe ? mite.foe.anchor && baseOf(mite.foe.anchor) : mite.ledge;
  return !!mine && !!theirs && mine === theirs && !!mine.geom();
}

// Rolling right into it: tucked in, it rolls over, bowls it over with a bump, rolls on a little and
// rocks to a stop.
const roll = {
  label: 'Bowls it over',
  async attack(g, mite) {
    if (!sameSurface(g.me, mite)) return spit.attack(g, mite);
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, ledge = baseOf(me.anchor);
    try {
      const ball = await tuckIn(g, dir);
      const x0 = me.x, to = mite.x - dir * 5 * s;
      await rollAlong(g, ball, ledge, to, { ms: clamp(Math.abs(to - x0) / (70 * s), 0.3, 1.4) * 1000, ease: t => t * t });
      // Bump!
      mite.hit = 1;
      fx.burst(mite.x, mite.y - s, s, BITS, 6, 8, 0, 300);
      killMite(mite);
      await rollAlong(g, ball, ledge, me.x - dir * 4 * s, { ms: 360, ease: easeOut });
      await settle(g, ball);
    } finally { unroll(me); }
    await wait(250, g);
  },
};

// Each move: how likely it is on a pest, and in a duel.
export const MOVES = [
  { id: 'spit', move: spit, pest: 3, duel: 1.3 },
  { id: 'spray', move: spray, pest: 2, duel: 1.5 },
  { id: 'roll', move: roll, pest: 2, duel: 1 },
];

export default {
  label: 'Pumpkin seeds',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me;
    standHere(me);                                         // (up off an edge it sat on)
    const m = weighted(MOVES, ({ id, pest }) => (id === me.lastMove ? 0 : pest));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
