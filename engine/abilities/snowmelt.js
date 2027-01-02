// Those that are hot all through ("hot" in a design's body) stand in the snow, and it sinks around them, with a little steam. What each has of
// it: a flake comes down right into the mug, and it wonders where that has gone; one puts out the pumpkin's candle, but not for long; and the
// Phoenix would so like to catch one, but none gets as far as its beak. What it gets in the end is one of steam.
//
// thaws() and steam() are for the baby dragon too (snowbreath.js).

import { env, wait, animate, lerp, pick, rand } from '../core.js';
import { setShape } from '../companion.js';
import { happyHop } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { light, smoke, flare, wickOf } from './candlelight.js';
import { flakeFalls, snowUnder } from './insnow.js';
import { billow, brim, hopDrop, puffs } from './mugparts.js';
import { noseOf } from './smokering.js';

const STEAM = ['#FFFFFF', '#EEF3FA', '#D8E3F0'];
const LEAVES = 1.2, SIDES = 2;   // so many units of the snow stay, and so many columns beside it sink, too
const FLAKE = ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '#' ? [[c - 3, r - 3, STEAM[(c + r) % 2]]] : [])));

export const isHot = me => !!(me.look.design || me.design).body.hot;

// `n` wisps of steam from (x, y).
export function steam(me, x, y, n = 1, power = 1) {
  const { s } = me;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y, vx: rand(-1.5, 1.5) * s, vy: -rand(5, 10) * s * power, life: rand(600, 1000), size: rand(0.6, 1.1), color: pick(STEAM), wobble: true, shrink: true, fade: 0.7 });
}

// The snow around it sinks, over ms: under its body and a little beside it, never down to the ground. Of the drift a Show me brings along nothing is left.
export async function thaws(g, snow, ms) {
  const { me } = g, S = env.S, heap = snow.heap(me.x), wide = me.shapes.normal.bw + 9, high = Math.max(LEAVES, snow.deep(me.x) + 1);
  let next = 0;
  try {
    if (heap) await animate(300, g, t => { heap.w = wide * t; });
    await animate(ms, g, t => {
      const half = me.shape.bw / 2 * me.s, to = lerp(high, LEAVES, t);
      snow.dig(me.x - half, me.x + half, { to });
      for (const side of [-1, 1]) snow.dig(me.x + side * half, me.x + side * (half + SIDES * S), { to: Math.max(to, LEAVES + 0.8) });
      if (heap) heap.w = wide * (1 - t);
      if (t * ms < next || (heap && heap.w < 4)) return;
      next += 130;
      const reach = (heap ? heap.w / 2 : me.shape.bw / 2 + SIDES) * me.s, x = me.x + rand(-1, 1) * reach;
      if (heap || snow.lies) steam(me, x, me.y - snow.above(x) - me.s);
    });
  } finally { if (heap) props.delete(heap); }
}

// Pff.
const fizzles = (me, { x, y }) => { steam(me, x, y, 5); };

const WAYS = {
  // Into the coffee with it. Where is it now?
  async coffee(g) {
    const { me } = g, p = me.pose;
    p.eyes = 'up';
    await flakeFalls(g, () => brim(me), { ms: 1700, high: 22 });
    hopDrop(me, -1, 4); hopDrop(me, 1, 5); puffs(me, 5);
    p.eyes = 'wide';
    await wait(550, g);
    for (const [look, turn] of [['left', -0.1], ['right', 0.1]]) {
      p.eyes = look;
      await animate(260, g, t => { me.rot = lerp(me.rot, turn, t); });
      await wait(420, g);
    }
    p.eyes = 'up';
    await animate(200, g, t => { me.rot = lerp(me.rot, 0, t); });
    await wait(500, g);
    // Never mind. It's warm in there.
    p.eyes = 'closed';
    await animate(1000, g, () => { billow(me); });
  },
  // Psst: right into the candle. Dark! But it takes more than that.
  async 'jack-o-lantern'(g) {
    const { me } = g, p = me.pose, candle = light(me);
    try {
      await wait(400, g);
      await flakeFalls(g, () => wickOf(me), { ms: 1600, high: 22, on: ({ y }) => { if (wickOf(me).y - y < 9 * me.s) p.variant = 'oh'; } });
      candle.level = 'out';
      steam(me, wickOf(me).x, wickOf(me).y, 5);
      for (let k = 0; k < 4; k++) { smoke(me); await wait(140, g); }
      await wait(750, g);
      candle.level = 'ember';
      await wait(300, g);
      candle.level = 'bright';
      p.variant = 'happy';
      await flare(g, 850, 1);
      candle.level = 'full';
      await happyHop(g, 1);
      await wait(400, g);
    } finally { candle.done(); }
  },
  // Here comes one... pff. And another one... And then the steam does it a favor.
  async phoenix(g) {
    const { me } = g, p = me.pose, beak = () => { const { x, y, s } = { ...noseOrTop(me), s: me.s }; return { x, y: y - s }; };
    for (const [until, ms, look] of [[0.55, 1500, 'wide'], [0.72, 1300, 'closed']]) {
      p.eyes = 'up';
      fizzles(me, await flakeFalls(g, beak, { ms, until, high: 26 }));
      p.eyes = look;
      await wait(480, g);
    }
    p.eyes = 'up';
    const { x, y } = await flakeFalls(g, beak, { ms: 1500, until: 0.8, high: 26 });
    steam(me, x, y, 3);
    fx.emit({ kind: 'sprite', art: FLAKE, x: x - me.s / 2, y: y - me.s, vy: -5 * me.s, life: 1700, scale: me.s, fade: 0.95 });
    p.eyes = 'wide';
    await wait(550, g);
    p.eyes = 'closed';
    p.variant = 'spread';
    await animate(700, g, t => { me.jump = 2 * me.s * Math.abs(Math.sin(2 * Math.PI * t)); });
    p.variant = null;
    p.eyes = 'up';
    await wait(450, g);
  },
};
const noseOrTop = me => (me.design.body.nose ? noseOf(me) : { x: me.x, y: me.bbox ? me.bbox.t : me.y - 14 * me.s });

export default {
  label: 'Melts snow',
  snowSize: 'medium',
  async snow(g) {
    const { me } = g, p = me.pose, snow = isHot(me) && snowUnder(g), way = WAYS[me.design.id];
    if (!snow || !way) return false;
    setShape(me, 'normal', 'front');
    const melting = thaws(g, snow, 3200);
    melting.catch(() => {});
    try {
      await way(g);
      await melting;
    } finally {
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
