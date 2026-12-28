// What the player skins do with their cushions in a fight (playerblocks.js).
//
// To strike: one cushion under its feet, and one more, and one more, and from up there it leaps, the biggest one of all under it,
// and sits down on the other one with that. Sat down beside it, the big one throws it off, right back into its own tower.
//
// To answer (guard): in the last moment two cushions pop up between it and the blow, or one over its head when the blow comes from
// above. The blow lands in them, feathers fly, and over them it looks to see who was that.

import { env, clamp, lerp, rand, animate, tick, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import { baseOf } from '../travel.js';
import { resetPose } from '../companion.js';
import * as fx from '../particles.js';
import { HIGH, LONG, blockWork, burst, drawBlock, ownColor } from './playerblocks.js';
import { AIR, TAU, gone, turned, press, sits, getsUp, sitsThere, pound, cloud, gust, rush, high, tall, easeIn, smooth, part } from './playersewing.js';

const FLOORS = 3;                // how many cushions there are under its feet
const BIG = 1.8;                 // how much bigger the one it sits down with is
const FEATHERS = ['#FFFFFF', '#F6F1E7', '#E9E0D0'];

// The place on its surface it stands on now, wherever that goes.
function hereOf(me) {
  const base = me.anchor && baseOf(me.anchor), q0 = base?.geom(), { x, y } = me, dx = q0 ? x - q0.x1 : 0;
  return () => { const q = base?.geom(); return q ? { x: q.x1 + dx, y: q.y } : { x, y }; };
}
// Feathers out of a cushion that bursts: some fly, and some come down slowly.
function feathers(me, x, y, n, way = 0) {
  const s = me.s;
  for (let i = 0; i < n; i++) {
    const slow = i % 3 === 0;
    fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y + rand(-3, 3) * s, vx: (way * rand(2, 24) + rand(-16, 16)) * s * (slow ? 0.4 : 1), vy: -rand(2, 24) * s * (slow ? 0.6 : 1), g: (slow ? 9 : 34) * s, life: slow ? rand(900, 1500) : rand(420, 800),
      size: rand(0.8, 1.7), color: i % 7 ? FEATHERS[i % 3] : ownColor(me, i % 2 ? 'main' : 'second'), wobble: true, fade: 1 });
  }
}

// ---------- the answer ----------
// k is its own side of it: dir, the way to whoever strikes; S, that one's blow.
export async function guard(k) {
  const { me, g, dir, S } = k, s = me.s, over = !!S.hits?.flat, p = me.pose, t0 = clockNow();
  turned(k);
  const at = hereOf(me), far = me.shape.bw / 2 + 1.5 + LONG / 2, work = blockWork(me, at);
  try {
    p.eyes = 'wide';
    const wall = over ? [work.put(0, (high(me) / s) + HIGH - 1)] : [work.put(dir * far, HIGH), work.put(dir * far, 2 * HIGH)];
    pound(at().x + (over ? 0 : dir * far * s), me.y, s, 0.3);
    // (It ducks a little behind them, both hands on them.)
    while (!S.missed && !S.done && clockNow() - t0 < 1300) {
      await tick(g);
      const t = Math.min(1, (clockNow() - t0) / 110);
      Object.assign(p, over ? { armL: 'up', armR: Math.PI } : { armR: 1.5 * t });
      press(me, Math.round(2 * t));
      me.rot = (over ? 0 : dir * 0.12) * t;
      if (over) wall[0].top = (high(me) / s) + HIGH - 1;
    }
    const [first] = [...wall].reverse(), x = at().x + first.x * s, y = me.y - (first.top - HIGH / 2) * s;
    if (S.missed) {
      // There it lands. The upper one bursts, the lower one is off, and it slides back a little behind them.
      work.take(first);
      if (!S.hooked) { feathers(me, x, y, 34, -dir); fx.burst(x, y, s, ['#FFFFFF', '#FFE38A'], 8, 12, 0, 260); }
      if (wall[1]) work.loosen(wall[0], { vx: -dir * rand(3, 8), vy: -rand(18, 26), spin: -dir * 4 });
      let slid = 0;
      await animate(170, g, t => { const back = 4 * easeOut(t); if (!over) k.go(-dir * (back - slid)); slid = back; press(me, over ? Math.round(3 * (1 - t)) : 1); me.rot = -dir * 0.14 * Math.sin(Math.PI * t); });
    }
    // (Its arms come down again.)
    resetPose(me); press(me, 0);
    p.eyes = dir > 0 ? 'right' : 'left';
  } finally { work.letGo({ every: 20 }); }
}

// ---------- the blow ----------
async function sitsDown(k, work, at, ms) {
  const { me, foe, S, g, dir } = k, s = me.s, U = env.S, p = me.pose, x0 = me.x, h0 = me.jump, thick = HIGH * BIG;
  const big = { kind: 'cushion', owner: me, x: me.x, y: me.y, size: 0.3, flat: 0, rot: 0, shown: true, drawFront() {
    if (!big.shown) return;
    Object.assign(big, { x: me.x, y: me.y - me.jump + thick * s });
    drawBlock(me, big.x, big.y, { size: big.size, flat: big.flat, rot: big.rot, n: 5, mood: 'falls' });
  } };
  props.add(big);
  try {
    const top = () => (gone(k) === 'block' ? high(foe) + HIGH * s : gone(k) ? 0 : foe.jump + high(foe)), room = me.y - tall(me) - 2 * s, peak = Math.min(room, Math.max(h0 + 13 * U, high(foe) + (thick + 12) * s));
    let done = 0;
    await animate(ms, g, t => {
      const x = (S.foe.x - dir * s - x0) * smooth(part(t, 0.02, 0.7));
      k.go((x - done) / U); done = x;
      me.jump = t < 0.42 ? lerp(h0, peak, easeOut(t / 0.42)) : t < 0.6 ? peak + 1.5 * U * Math.sin(Math.PI * part(t, 0.42, 0.6)) : lerp(peak, top() + thick * s, easeIn(part(t, 0.6, 1)));
      // (Up with a turn; then the big one is under it, and down it goes with that.)
      me.rotAround = 'center'; me.rot = dir * TAU * smooth(part(t, 0.03, 0.46));
      big.size = t < 0.4 ? 0 : lerp(0.3, BIG, easeOut(part(t, 0.4, 0.52))) + 0.3 * Math.sin(Math.PI * part(t, 0.4, 0.56));
      if (t > 0.5) Object.assign(p, { sit: true, legs: 'spread', armL: 2.4, armR: 2.4, eyes: 'closed' }); else Object.assign(p, { legs: 'walk', armR: 2.8, eyes: dir > 0 ? 'right' : 'left' });
      if (t > 0.68) rush(me.x, me.y - me.jump - high(me) - 2 * s, s, 0, 8);
    });
    me.rot = 0;
    const x = me.x, y = me.y - top();
    S.at = { x, y };
    S.hit = 1;
    pound(S.foe.x, me.y, s, 1.7);
    if (S.connected) {
      // Squashed flat, it lets go of all its feathers, and up it goes once more and down beside the other one.
      feathers(me, x, y - 4 * s, 46);
      for (let i = 0; i < 2; i++) cloud(x, me.y, s, 14, 10);
      work.letGo({ backward: true, every: 30 });
      await animate(150, g, t => { big.flat = 4 * Math.sin(Math.PI * Math.min(1, 0.2 + t)); me.jump = foe.jump + high(foe) + (thick - big.flat * BIG) * s; });
      big.shown = false; burst(me, { x, y }, 9);
      p.sit = false; p.legs = 'walk';
      const h1 = me.jump;
      let went = 0;
      await animate(380, g, t => { const far = 15 * t; k.go(-dir * (far - went)); went = far; me.jump = h1 * (1 - t * t) + 4 * 8 * s * t * (1 - t); me.rot = -dir * TAU * smooth(t); });
      Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
      turned(k); press(me, 3);
      pound(me.x, me.y, s, 0.5);
      await animate(90, g, () => {});
      press(me, 0);
      return;
    }
    // Nobody there: the big one gives, and gives it all back. Off it goes, right into its own tower.
    S.fell = true;
    await animate(130, g, t => { big.flat = 4.5 * Math.sin(Math.PI / 2 * t); me.jump = top() + (thick - big.flat * BIG) * s; p.eyes = 'wide'; });
    const h1 = me.jump, x1 = me.x, home = at().x + dir * 2 * s;
    big.shown = false; feathers(me, x1, y - 5 * s, 16); gust(me, x1, y, 0.8);
    p.sit = false;
    let fell = false;
    done = 0;
    await animate(520, g, t => {
      const far = (home - x1) * t;
      k.go((far - done) / U); done = far;
      me.jump = h1 * (1 - t) + 4 * 16 * U * t * (1 - t); me.rot = -dir * 1.5 * TAU * t; me.pose.legs = 'kick'; me.pose.eyes = 'wide';
      if (!fell && t > 0.8) { fell = true; work.letGo({ every: 25 }); feathers(me, home, me.y - 12 * s, 14); }
    });
    // It sits in what is left of it, with one of them on its head.
    sits(me);
    me.jump = 0;
    pound(me.x, me.y, s, 1); cloud(me.x, me.y, s, 13, 12);
    const hat = { kind: 'cushion', owner: me, x: me.x, y: 0, drawFront() { hat.x = me.x; hat.y = me.y - me.jump - high(me) - 26 * s * (1 - easeIn(hat.t)); drawBlock(me, hat.x, hat.y, { size: 0.9, flat: hat.t === 1 ? 1 : 0, rot: (1 - hat.t) * 3 * dir, n: 2, mood: 'falls' }); }, t: 0 };
    props.add(hat);
    try { await sitsThere(g, 800, t => { hat.t = Math.min(1, t * 4); me.shape.bh = me.shapes.normal.bh - (t < 0.08 || (t > 0.24 && t < 0.32) ? 4 : 2); }); } finally { props.delete(hat); }
    burst(me, { x: me.x, y: me.y - high(me) }, 9);
    getsUp(me);
  } finally { props.delete(big); }
}

export default {
  id: 'blocks', label: 'Sits on it with a cushion', wind: 560, first: 760, ways: { back: 1, through: 0.8 }, hits: { far: 12, high: 4, flat: true, tops: true },
  // A hand in its pocket, a hop, and there is one under its feet, and so on.
  async ready(k, ms) {
    const { me, g, dir } = k, s = me.s, p = me.pose;
    turned(k);
    const at = k.at = hereOf(me), work = k.work = blockWork(me, at);
    try {
      for (let i = 0; i < FLOORS; i++) {
        let there = false;
        press(me, 2);
        await animate(ms / FLOORS, g, t => {
          me.jump = (i * HIGH + (t < 0.55 ? lerp(0, HIGH + 4, easeOut(t / 0.55)) : lerp(HIGH + 4, HIGH, easeIn(part(t, 0.55, 1))))) * s;
          p.armR = t < 0.5 ? 0.15 : 0.7; p.legs = t < 0.7 ? 'spread' : 'stand'; p.eyes = i < FLOORS - 1 ? 'down' : dir > 0 ? 'right' : 'left';
          if (t > 0.12) press(me, 0);
          if (!there && t > 0.4) { there = true; work.put(0, (i + 1) * HIGH); }
        });
      }
    } catch (e) { work.letGo({ every: 20 }); throw e; }
  },
  async strike(k, ms) {
    const { me, work, at } = k, s = me.s;
    press(me, 0);
    fx.burst(me.x, me.y - me.jump, s, AIR, 8, 9, 20, 260);
    try { await sitsDown(k, work, at, ms); } finally { work.letGo({ every: 20 }); }
  },
};
