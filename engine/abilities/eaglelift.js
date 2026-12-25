// Coming down like the king of the gods: his eagle catches him. Stepping off an edge, he looks up
// and the eagle comes swooping down out of the sky; falling (dropped, or the window under him
// gone), it dives after him and catches him on the way. It takes him by the shoulders from behind,
// its great wings spread wide behind his back and its head over his crown, and lowers him slowly,
// wings beating, drifting across to the spot while he looks down on it all; just over the ground
// it lets go and soars off, and he lands. A short drop is only a little cloud puffing up under his
// feet to soften it.
//
// It's only a way down ("down": true), so it also catches him when he's dropped; asked to go up,
// he takes the general way up he uses most, or jumps. The eagle is the one from eagle.js.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, clamp, rand, pick, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse, resetPose } from '../companion.js';
import { upInstead } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { eagleProp } from './eagle.js';
import { cloud, WHITE_CLOUD } from './lightning.js';

const G = 260;            // gravity, its pixels per second squared
const SINK = 20;          // how fast the eagle lets it down, its pixels per second (a parachute: 19)
const ACROSS = 55;        // how fast it drifts across at most, its pixels per second
const SHORT = 18;         // a drop shorter than this (its pixels) is only a puff of cloud
const DUST = ['#E9E2D8', '#D8CFC2', '#FFFFFF'];
const FEATHERS = ['#4E3420', '#6E4B2D', '#E8BC62'];

// Where the eagle's talons go: its shoulders, the eagle behind it, so its wings spread out behind
// its head and the eagle's head shows over its crown.
const shoulders = me => ({ x: me.x, y: me.y - me.jump - (me.shape.bh + me.shape.leg - 11.5) * me.s });

// A little cloud puffs up under its feet and lets it down onto the spot.
async function onAPuff(g, spot, end) {
  const me = g.me, s = me.s, p = me.pose;
  Object.assign(p, { legs: 'stand', armL: 'up', armR: 'up', eyes: 'down' });
  const c = cloud(me, { x: me.x, y: me.y + 2 * s, w: 14, h: 5, colors: WHITE_CLOUD, grow: 0.3 });
  try {
    const y0 = me.y, x0 = me.x, ms = clamp((end.y - y0) / (40 * s), 0.3, 0.8) * 1000;
    await animate(ms, g, t => {
      end = spotPoint(me, spot) || end;
      me.y = lerp(y0, end.y, easeInOut(t)); me.x = lerp(x0, end.x, easeInOut(t));
      Object.assign(c, { x: me.x, y: me.y + 2 * s, grow: Math.min(1, 0.3 + t * 1.5) });
    });
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    pulse(me, 'squash');
    await animate(360, g, t => { Object.assign(c, { grow: 1 + t * 0.3, alpha: 1 - t }); });
  } finally { props.delete(c); }
}

// Its eagle catches it and lowers it down.
async function byEagle(g, spot, end, from) {
  const me = g.me, p = me.pose, s = me.s, side = Math.random() < 0.5 ? -1 : 1;
  setShape(me, 'normal', 'front');
  const e = eagleProp(me);
  try {
    // Down out of the sky it comes, while it waits for it (stepping off) or falls.
    Object.assign(p, { legs: from ? 'stand' : 'kick', eyes: from ? 'up' : 'wide', armL: 'up', armR: from ? 'side' : 'up' });
    const sky = { x: me.x + side * 60 * s, y: me.y - 70 * s };
    Object.assign(e, { x: sky.x, y: sky.y, dir: -side, look: 'glide', flap: true, beat: 90 });
    const come = from ? 900 : 520, t0 = clockNow();
    let vy = from ? -8 * s : 0, last = t0;
    for (;;) {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), k = Math.min(1, (now - t0) / come);
      last = now;
      if (!from) { vy += G * s * dt; me.y = Math.min(me.y + vy * dt, (spotPoint(me, spot) || end).y - 8 * s); }
      const q = shoulders(me), u = easeInOut(k);
      e.x = lerp(sky.x, q.x, u) + Math.sin(Math.PI * k) * side * 12 * s; e.y = lerp(sky.y, q.y, u) - Math.sin(Math.PI * k) * 6 * s;
      if (k >= 1) break;
    }
    // Caught: its wings spread behind it, and it goes down slowly, swaying.
    Object.assign(e, shoulders(me), { look: 'spread', behind: true, dir: 1, beat: 170 });
    for (let k = 0; k < 4; k++) fx.emit({ kind: 'square', x: e.x + rand(-8, 8) * s, y: e.y - rand(2, 8) * s, vx: rand(-6, 6) * s, vy: -rand(2, 6) * s, g: 20 * s, life: 700, size: 0.5, color: pick(FEATHERS), fade: 1 });
    pulse(me, 'stretch');
    Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'down' });
    vy = Math.min(vy, 30 * s);
    let held = 0;
    last = clockNow();
    while (me.y < end.y - 3 * s) {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000);
      last = now; held += dt;
      end = spotPoint(me, spot) || end;
      vy = lerp(vy, SINK * s, Math.min(1, dt * 3));
      me.y = Math.min(end.y - 3 * s, me.y + vy * dt);
      me.x += clamp((end.x - me.x) * dt / Math.max(0.15, (end.y - me.y) / (SINK * s)), -ACROSS * s * dt, ACROSS * s * dt);
      me.rot = Math.sin(held * 2.4) * 0.05;
      Object.assign(e, shoulders(me));
      e.angle = me.rot;
    }
    // Just over the ground it lets go and soars off, and it lands.
    me.rot = 0;
    const off = { x: e.x, y: e.y }, away = side;
    Object.assign(e, { look: 'up', behind: false, dir: away, flap: true, beat: 90 });
    const soar = animate(1100, g, t => { e.x = off.x + away * 70 * s * t; e.y = off.y - 60 * s * t * t - 8 * s * t; e.alpha = t > 0.7 ? (1 - t) / 0.3 : 1; });
    soar.catch(() => {});
    const y0 = me.y;
    await animate(140, g, t => { end = spotPoint(me, spot) || end; me.y = lerp(y0, end.y, t * t); me.x = end.x; });
    pulse(me, 'squash');
    fx.burst(me.x, end.y, s, DUST, 6, 5, 0, 300);
    p.eyes = 'up';
    await soar;
  } finally { props.delete(e); me.rot = 0; }
  p.eyes = 'center';
}

export default {
  label: 'Its eagle lowers it down',
  down: true,
  async travel(spot, g, from) {
    const me = g.me;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    resetPose(me);                                              // (dropped: it was kicking)
    if (end.y - me.y < SHORT * me.s) await onAPuff(g, spot, end);
    else await byEagle(g, spot, end, from);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
