// Goroutines, the Go gopher's thing: now and then it crouches and, pop, splits into four little
// gophers that scurry off along the ground every which way, each at its own speed, stop to look
// around, scurry somewhere else and run back. Once they're all back they jump into it one after
// another, pop, pop, pop, and it's whole again, pleased with itself.
//
// The little ones are it at half size, drawn the same way (side-on with their legs going while
// they run, facing you while they look around), in its skin.

import { clockNow } from '../clock.js';
import { wait, tick, animate, rand, clamp, chance } from '../core.js';
import { buildCompanion } from '../rig.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';

const N = 4;
const SPEED = [26, 34];          // how fast the little ones run, their own pixels per second
const POP = ['#FFFFFF', '#E9F8FD', '#BDE9F7'];

// Each little one's day out: legs of [start ms, end ms, from x, to x] (running), stops between
// (looking around), from its place beside the others back to the same place.
function plan(me, i, lo, hi, little) {
  const s = me.s, home = clamp(me.x + (i - (N - 1) / 2) * 11 * little, lo, hi), legs = [];   // side by side
  let t = 120 + i * 90, x = home;
  const run = to => {
    to = clamp(to, lo, hi);
    const ms = Math.abs(to - x) / (rand(...SPEED) * little) * 1000;
    legs.push([t, t + ms, x, to]);
    t += ms + rand(350, 800);       // a stop to look around
    x = to;
  };
  const dir = i % 2 ? 1 : -1;
  run(home + dir * rand(14, 34) * s);
  if (chance(0.7)) run(x - dir * rand(8, 20) * s);
  run(home);
  return { home, legs, end: t, face: dir, stride: 0 };
}

// Where a little one is at t ms, and whether it's running. Jumping back into the big one (m.merge,
// 0..1) it hops over to its middle.
function littleAt(m, t, mid) {
  if (m.merge !== undefined) return { x: m.home + (mid - m.home) * m.merge, up: Math.sin(m.merge * Math.PI) * 6, running: false };
  const leg = m.legs.find(([t0, t1]) => t >= t0 && t < t1);
  if (leg) {
    const [t0, t1, x0, x1] = leg, k = (t - t0) / (t1 - t0);
    m.face = Math.sign(x1 - x0) || m.face;
    return { x: x0 + (x1 - x0) * k, up: 0, running: true };
  }
  const done = m.legs.filter(([, t1]) => t >= t1).pop();
  return { x: done ? done[3] : m.home, up: 0, running: false };
}

// dx: how far its surface has moved since they split (a window being dragged).
function drawLittle(me, m, t, y, dx, little, now) {
  const at = littleAt(m, t, me.x - dx), sh = at.running ? me.shapes.side : me.shapes.normal;
  m.stride = at.running ? t / 70 : 0;
  const look = Math.floor((t + m.home) / 450) % 3;
  const rig = buildCompanion(me.look.design || me.design, { sit: false, legs: at.running ? 'walk' : 'stand', stride: m.stride, armL: 'side', armR: 'side',
    eyes: at.running ? 'center' : ['left', 'center', 'right'][look], outfit: { body: 'none', head: 'none' }, view: at.running ? 'side' : 'front',
    face: m.face, bw: sh.bw, bh: sh.bh, leg: sh.leg, extra: me.look.extra, eyeColors: me.look.eyes }, now);
  blit(rig.px, at.x + dx, y - at.up * little, little, now, me.look);
  return { ...at, x: at.x + dx };
}

export default {
  label: 'Splits up',
  size: 'big',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, base = me.anchor && me.anchor.rest !== 'lean' ? baseOf(me.anchor) : null, q = base?.geom();
    if (!q || q.x2 - q.x1 < 50 * s) return;
    const little = Math.max(1, Math.round(s / 2)), lo = q.x1 + 6 * s, hi = q.x2 - 6 * s;
    const minis = Array.from({ length: N }, (_, i) => plan(me, i, lo, hi, little));
    const back = Math.max(...minis.map(m => m.end));
    // A crouch, and it pops apart.
    p.eyes = 'closed';
    await animate(220, g, t => { me.jump = -0.8 * s * Math.sin(t * Math.PI / 2); });
    me.jump = 0;
    fx.burst(me.x, me.y - 6 * s, s, POP, 14, 9, 0, 420);
    fx.star(me.x, me.y - 10 * s, 500);
    const t0 = clockNow(), gone = new Set();
    const crowd = { kind: 'goroutines', owner: me, draw: now => {
      const t = now - t0, at0 = base.geom() || q;
      minis.forEach((m, i) => {
        if (gone.has(i)) return;
        const y = at0.y, at = drawLittle(me, m, t, y, at0.x1 - q.x1, little, now);
        if (at.running && Math.random() < 0.08) fx.emit({ kind: 'square', x: at.x - m.face * 3 * little, y: y - little, vx: -m.face * rand(2, 5) * s, vy: -rand(1, 3) * s, life: 300, size: 0.5, color: '#D8CFC2', fade: 0.8 });
      });
    } };
    props.add(crowd);
    me.alpha = 0;
    try {
      while (clockNow() - t0 < back + 250) await tick(g);
      // All back: one after another they jump into it, pop.
      for (const [i, m] of minis.entries()) {
        await animate(220, g, t => { m.merge = t; });
        gone.add(i);
        fx.burst(me.x, me.y - 4 * little, little, POP, 6, 7, 0, 260);
        await wait(60, g);
      }
    } finally {
      props.delete(crowd);
      me.alpha = 1;
    }
    // Whole again, and pleased with itself.
    fx.burst(me.x, me.y - 6 * s, s, POP, 10, 8, 0, 360);
    fx.star(me.x - 5 * s, me.y - 12 * s, 500);
    fx.star(me.x + 5 * s, me.y - 10 * s, 600);
    await animate(260, g, t => { me.jump = 3 * s * Math.sin(t * Math.PI); });
    me.jump = 0;
    await wait(400, g);
    p.eyes = 'center';
    await wait(200, g);
  },
};
