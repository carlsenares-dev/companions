// Coming down like the lord of the dead. It steps off into the air, falls a moment, and a ring of
// its fire opens under its feet while the souls of the dead spiral up round it: it sinks slowly,
// upright, its cloak streaming up, drifting across to the spot, and lands without a sound in a
// pool of shadow that spreads at its feet and fades. Or it dissolves into a cloud of black smoke
// that drifts down, sparks of its fire in it, and stands up out of the smoke at the bottom. A
// short drop is only a puff of shadow that slows it.
//
// It's only a way down ("down": true), so it also catches it when it's dropped or the window
// under it goes; asked to go up, it takes the general way up it uses most, or jumps. The ring,
// the souls and the smoke are its fire's (fire.js, souls.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, pick, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse, resetPose } from '../companion.js';
import { upInstead, baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { fireOf, flame } from './fire.js';
import { shadowPool, soulsProp, smoke } from './souls.js';
import { sinkTo } from './descend.js';

const SINK = 18;          // how fast it sinks once caught, its pixels per second (a parachute: 19)
const SHORT = 18;         // a drop shorter than this (its pixels) is only a puff of shadow
const DARK = ['#120E1C', '#231D33', '#3A3350'];

// A ring of its fire turning under its feet, flat, in front of everyone (alpha: how much of it).
function ringOfFire(me) {
  const fire = fireOf(me), t0 = clockNow();
  const ring = { kind: 'fireRing', owner: me, alpha: 0, drawFront(now) {
    const ctx = env.ctx, s = me.s, a = ctx.globalAlpha, age = (now - t0) / 1000;
    for (const [r, below, way] of [[7, 0.5, 1], [4.5, 1.8, -1]]) {
      const n = Math.round(r * 2.4);
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + way * age * 5, front = Math.sin(ang) > 0;
        if (k % 4 === 3) continue;
        ctx.globalAlpha = a * (front ? 1 : 0.45);
        ctx.fillStyle = flame(fire, k, r, now, front ? 1 : 2);
        ctx.fillRect(Math.round(me.x + Math.cos(ang) * r * s - s / 2), Math.round(me.y + (below + Math.sin(ang) * 1.2) * s - s / 2), s, s);
      }
    }
    ctx.globalAlpha = a;
  } };
  props.add(ring);
  return ring;
}

// Borne down by the souls of the dead, on a ring of its fire.
async function borneDown(g, spot, end, from) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(end.x - me.x) || me.face || 1, fire = fireOf(me);
  setShape(me, 'side', 'side', dir);
  Object.assign(p, { legs: 'stand', eyes: 'down', tail: 0.6 });
  let ring = null, fell = 0;
  const souls = soulsProp(me, 5);
  const caught = () => fell > 240;
  try {
    end = await sinkTo(g, spot, end, { vy: from ? -16 * s : 0, sink: SINK, caught, each: (dt, left) => {
      fell += dt * 1000;
      if (caught() && !ring) {                                   // caught: its fire opens under it
        ring = ringOfFire(me);
        fx.burst(me.x, me.y, s, fire.slice(0, 3), 14, 10, 0, 380);
        p.eyes = 'center';
      }
      if (!ring) return;
      const k = Math.min(1, (fell - 240) / 700);
      ring.alpha = Math.min(1, ring.alpha + dt * 4) * (left < 4 * s ? left / (4 * s) : 1);
      p.tail = lerp(0.6, 1.6, k) + Math.sin(fell / 150) * 0.15;   // its cloak streams up
      souls.souls.forEach((w, i) => {                            // the souls spiral up round it
        const a = fell / 260 + (i / 5) * Math.PI * 2, h = ((fell / 900 + i / 5) % 1);
        Object.assign(w, { x: me.x + Math.cos(a) * 8 * s, y: me.y + 2 * s - h * 19 * s, alpha: Math.sin(Math.PI * h) * k, face: -Math.sin(a) > 0 ? 1 : -1 });
      });
    } });
  } finally { if (ring) props.delete(ring); props.delete(souls); }
  // Down without a sound, in a pool of shadow that spreads at its feet and fades.
  await landInShadow(g, spot);
  Object.assign(p, { tail: 0, eyes: 'center' });
}

// Dissolved into a cloud of black smoke that drifts down, and up out of it at the bottom.
async function asSmoke(g, spot, end, from) {
  const me = g.me, p = me.pose, s = me.s, fire = fireOf(me);
  setShape(me, 'normal', 'front');
  p.eyes = 'closed';
  await animate(520, g, t => { me.alpha = 1 - t; if (Math.random() < 0.8) smoke(me, me.x, me.y - rand(1, 13) * s, 2, 5); });
  me.alpha = 0;
  // The cloud drifting down, sparks in it and its eyes burning in the middle of it.
  const eye = me.look.eyes?.iris || me.design.body.eyes?.iris || fire[1];
  const cloud = { kind: 'smokeCloud', owner: me, alpha: 1, drawFront(now) {
    const ctx = env.ctx, a = ctx.globalAlpha, cy = me.y - 7 * s;
    for (let k = 0; k < 16; k++) {
      const ang = now / 320 + k * 0.9, r = (1.5 + (k % 4) * 1.9) * s, w = (2 + (k % 3)) * s;
      ctx.globalAlpha = a * (0.55 + 0.1 * (k % 3));
      ctx.fillStyle = DARK[k % 3];
      ctx.fillRect(Math.round(me.x + Math.cos(ang) * r - w / 2), Math.round(cy + Math.sin(ang * 1.3) * r * 0.75 - w / 2), w, w);
    }
    ctx.globalAlpha = a;
    ctx.fillStyle = eye;
    for (const dx of [-3, 2]) ctx.fillRect(Math.round(me.x + dx * s), Math.round(cy - s), 2 * s, 2 * s);
  } };
  props.add(cloud);
  try {
    end = await sinkTo(g, spot, end, { vy: from ? -10 * s : 0, sink: 30, caught: () => true, each: () => {
      if (Math.random() < 0.5) smoke(me, me.x, me.y - 7 * s, 1, 4);
      if (Math.random() < 0.35) fx.emit({ kind: 'square', x: me.x + rand(-4, 4) * s, y: me.y - rand(4, 10) * s, vx: rand(-3, 3) * s, vy: -rand(2, 6) * s,
        life: rand(250, 400), size: rand(0.35, 0.55), color: pick(fire.slice(0, 2)), shrink: true, fade: 1 });
    } });
  } finally { props.delete(cloud); }
  // It gathers and stands up out of it.
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    fx.emit({ kind: 'square', x: me.x + Math.cos(a) * 9 * s, y: me.y - 7 * s + Math.sin(a) * 5 * s, vx: -Math.cos(a) * 20 * s, vy: -Math.sin(a) * 12 * s, life: 420,
      size: 0.9, color: DARK[k % 3], shrink: true, fade: 0.8 });
  }
  await animate(460, g, t => { me.alpha = t; });
  me.alpha = 1;
  p.eyes = 'center';
  pulse(me, 'stretch');
  smoke(me, me.x, me.y - 4 * s, 8, 6);
  await wait(220, g);
}

// A pool of shadow spreading at its feet, and fading.
async function landInShadow(g, spot) {
  const me = g.me, s = me.s, pool = shadowPool(me, me.x, me.y, { ledge: baseOf(spot) });
  try {
    smoke(me, me.x, me.y - s, 8, 5);
    await animate(260, g, t => { pool.w = 8 * t; });
    pulse(me, 'squash');
    await wait(260, g);
    await animate(420, g, t => { pool.w = 8 * (1 - easeInOut(t)); });
  } finally { props.delete(pool); }
}

export default {
  label: 'Soul fall',
  size: 'medium',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    resetPose(me);                                              // (dropped: it was kicking)
    const s = me.s, h = end.y - me.y;
    try {
      if (h < SHORT * s || g.duel) {
        // A short drop: a puff of shadow under it slows it.
        Object.assign(p, { legs: 'spread', eyes: 'down' });
        smoke(me, me.x, me.y, 6, 4);
        end = await sinkTo(g, spot, end, { vy: 0, sink: 34, caught: () => true });
        Object.assign(p, { legs: 'stand', eyes: 'center' });
        await landInShadow(g, spot);
      } else if (another(me, 'soulfall', { smoke: 0.35, souls: 0.65 }) === 'smoke') await asSmoke(g, spot, end, from);
      else await borneDown(g, spot, end, from);
    } finally { me.alpha = 1; Object.assign(p, { tail: 0 }); }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
