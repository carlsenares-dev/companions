// A piece of him comes off (Frankenstein's Monster). There's a loose thread on his shoulder, and he pulls at it. That was
// the one that held his arm, and his leg. He has needle and thread, and sews both on again: the leg where the arm was,
// and the arm where the leg was. It holds. He waves with it. Then he has another look at it, and does it all over again.

import { may, env, wait, animate, lerp, isCurrent, easeInOut, easeOut } from '../core.js';
import { blendHex } from '../color.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { LIMBS, limbProp, onBody, drawNeedle, drawThread, lookOf, THREAD } from './sewparts.js';

const SHOULDER = LIMBS.arm.at, HIP = LIMBS.leg.at;
const TILT = 0.1;                // how he stands on an arm

// A limb drops off him and lies there, `far` of his pixels to his side, or as far as what he stands on goes.
async function drop(g, L, far, turns) {
  const me = g.me, s = me.s, from = onBody(me, L.on), dx = from.x - me.x, dy = from.y - me.y, end = me.anchor && baseOf(me.anchor).geom();
  const to = end ? Math.max(0, Math.min(far * s, end.x2 - 2 * s - me.x)) : far * s;
  L.on = null;
  await animate(430, g, t => {
    Object.assign(L, { x: lerp(dx, to, t), y: lerp(dy, -1.2 * s, t * t) - 5 * s * 4 * t * (1 - t) * 0.6, angle: turns * t });
  });
  fx.puff(me.x + L.x, me.y - s, s);
}
// Up from the ground to `on`, where it's sewn on, with a few stitches round the joint.
async function sew(g, L, on, angle = 0) {
  const me = g.me, s = me.s, from = { x: L.x, y: L.y, angle: L.angle };
  await animate(420, g, t => { const k = easeInOut(t), to = onBody(me, on); Object.assign(L, { x: lerp(from.x, to.x - me.x, k), y: lerp(from.y, to.y - me.y, k) - 4 * s * Math.sin(Math.PI * k), angle: lerp(from.angle, angle + me.rot, k) }); });
  L.on = [...on]; L.angle = angle;
  const N = { kind: 'needle', owner: me, a: 0, drawFront(now) {
    const c = onBody(me, on), x = c.x + Math.cos(N.a) * 2.8 * s, y = c.y + Math.sin(N.a) * 2 * s;
    drawThread(me, c, { x, y }, now, 0.6);
    drawNeedle(me, x, y, N.a + Math.PI * 0.9, now);
  } };
  props.add(N);
  try { await animate(640, g, t => { N.a = -1 + t * Math.PI * 4; }); } finally { props.delete(N); }
  pulse(me, 'squash');
}

// He tucks a loose thread back in with three stitches and flexes his hand.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const seam = { kind: 'thread', owner: me, alpha: 0, length: 5, turn: 0, needle: 0, drawFront(now) {
    const s = me.s, a = onBody(me, SHOULDER);
    const x = me.x + Math.floor((a.x - me.x) / s) * s, y = me.y + Math.floor((a.y - me.y) / s) * s;
    const end = { x: x + Math.round(0.6 * seam.length + seam.needle) * s, y: y + Math.round(0.7 * seam.length + Math.sin(seam.turn)) * s };   // it hangs down
    const color = blendHex(lookOf(me).color(THREAD, 0, 0, now), '#444164', 0.6);
    drawThread(me, { x, y }, end, now, 0, { unit: s, color });
    if (seam.needle > 0) {
      const ctx = env.ctx;
      ctx.save();
      ctx.globalAlpha *= seam.needle;
      drawNeedle(me, end.x, end.y, 0.75 + seam.turn * 0.4, now, '#6F7586');
      ctx.restore();
    }
  } };
  props.add(seam);
  let arm = null;
  try {
    p.eyes = 'right';
    await animate(950, g, t => { seam.alpha = t; });
    await wait(800, g);
    await animate(850, g, t => { seam.needle = t; });
    for (let k = 0; k < 3; k++) {
      await animate(1600, g, t => {
        seam.turn = Math.PI * 2 * t;
        seam.length = Math.max(0, 5 - 2 * (k + easeInOut(t)));
      });
    }
    await animate(1000, g, t => { seam.alpha = 1 - t; seam.needle = 1 - t; });
    arm = limbProp(me, 'arm', { flex: true });
    p.armR = 'none';
    await animate(950, g, t => { arm.angle = -1.65 * easeInOut(t); });
    await animate(1500, g, t => { arm.bend = -1.25 * Math.sin(Math.PI * t) ** 2; });
    await animate(950, g, t => { arm.angle = -1.65 * (1 - easeInOut(t)); });
  } finally {
    props.delete(seam);
    if (arm) props.delete(arm);
    Object.assign(p, { armR: 'side', eyes: 'center' });
  }
}

export default {
  label: 'Sews wrong',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    await wait(260, g);
    let arm = null, leg = null;
    const loose = { kind: 'thread', owner: me, long: 3, drawFront(now) { const a = onBody(me, [SHOULDER[0] - 1, SHOULDER[1]]); drawThread(me, a, { x: a.x + (2 + loose.long * 0.7) * s, y: a.y + (loose.long > 5 ? -1 : 2) * s }, now, loose.long > 5 ? 0 : 1); } };
    try {
      props.add(loose);
      p.eyes = 'right'; await wait(620, g);
      p.eyes = 'down'; await wait(260, g);
      p.eyes = 'right';
      // He pulls. And pulls.
      for (const long of [6, 9, 13]) { await animate(230, g, t => { loose.long = lerp(loose.long, long, t); }); pulse(me, 'squash'); await wait(170, g); }
      props.delete(loose);
      arm = limbProp(me, 'arm'); p.armR = 'none'; p.variant = 'oh';
      await drop(g, arm, 12, 1.5);
      p.eyes = 'down'; await wait(420, g);
      leg = limbProp(me, 'leg'); p.variant = 'oneleg';
      me.rot = 0.05;
      await drop(g, leg, 8, -1.4);
      p.eyes = 'center'; await wait(620, g);
      p.eyes = 'closed'; await wait(160, g);
      p.eyes = 'right';
      // On again. That's the arm. That's the leg.
      await sew(g, leg, SHOULDER, -0.25);
      p.eyes = 'down';
      await sew(g, arm, [HIP[0], HIP[1] - 1]);
      await animate(160, g, t => { me.rot = -TILT * easeOut(t); });
      p.eyes = 'closed'; await wait(420, g);
      p.eyes = 'center'; await wait(260, g);
      // He waves.
      await animate(1100, g, t => { leg.angle = -1.9 - 0.45 * Math.sin(t * Math.PI * 6); });
      await wait(300, g);
      p.eyes = 'right'; await wait(650, g);
      p.eyes = 'down'; await wait(520, g);
      p.eyes = 'center'; await wait(700, g);
      // Once more.
      p.eyes = 'down';
      me.rot = 0.05;
      await Promise.all([drop(g, leg, 12, 1.4), drop(g, arm, 8, -1.5)]);
      await wait(200, g);
      await sew(g, leg, HIP);
      p.variant = null; props.delete(leg); me.rot = 0;
      p.eyes = 'right';
      await sew(g, arm, SHOULDER);
      p.armR = 'side'; props.delete(arm);
      fx.star(me.x + SHOULDER[0] * s, me.y + SHOULDER[1] * s, 420, { color: lookOf(me).color(THREAD, 0, 0, 0) });
      p.eyes = 'center'; await wait(260, g);
      for (let k = 0; k < 3; k++) { p.armR = 'up'; await wait(170, g); p.armR = 1.3; await wait(150, g); }
      p.eyes = 'closed'; await wait(380, g);
    } finally {
      for (const it of [loose, arm, leg]) if (it) props.delete(it);
      if (isCurrent(g)) { p.variant = null; p.armR = 'side'; p.eyes = 'center'; me.rot = 0; }
    }
    await wait(160, g);
  },
};
