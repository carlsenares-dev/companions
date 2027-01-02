// Coming down like a god. It steps off into the air, falls a moment, and a whirl of wind and
// light catches it under its feet: it sinks slowly in a hero pose, side-on, its spear held out
// and its cape streaming up, motes of light rising past it, drifting across to the spot, and
// lands in a crouch with a small shockwave. Or its sons Phobos and Deimos (the war cry's spirits,
// warcry.js) swoop in, take its raised hands and lower it gently, swaying, let go just above the
// ground and circle off. A short drop is only a gust that slows it.
//
// It's only a way down ("down": true), so it also catches it when it's dropped or the window
// under it goes; asked to go up, it takes the general way up it uses most, or jumps. The wind
// and light take its fire's brightest colors (fire.js): gold, or each outfit's own.

import { clockNow } from '../clock.js';
import { env, tick, wait, clamp, lerp, rand, pick, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse, resetPose, handPoint } from '../companion.js';
import { upInstead } from '../travel.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { fireOf } from './fire.js';
import { slam } from './warleap.js';
import { drawSpirit, SPIRITS } from './warcry.js';

const G = 260;            // gravity, its pixels per second squared
const SINK = 20;          // how fast the wind lets it down, its pixels per second (a parachute: 19)
const SHORT = 18;         // a drop shorter than this (its pixels) is only a gust
const DUST = ['#E9E2D8', '#D8CFC2', '#FFFFFF'];

// Its wind and light: the bright end of its fire (gold, or each outfit's own).
const lightOf = me => { const f = fireOf(me); return [f[1], f[0], f[2]]; };

// Down from where it is to `end` (read live through spotPoint), x drifting across so it gets
// there as it lands: a fall that slows to `sink` (pixels per second) once `caught()` says so,
// slower still when it has far to go across (it glides). each(dt, left) runs every frame, left:
// how far it still has to go. (Also for other ways down: Hades's soulfall.js.)
const ACROSS = 60;        // how fast it drifts across at most, its pixels per second
export async function sinkTo(g, spot, end, { vy = 0, sink, caught = () => true, each = () => {} }) {
  const me = g.me, down = Math.max(1, end.y - me.y) / (sink * me.s), across = Math.abs(end.x - me.x) / (ACROSS * me.s);   // seconds each takes
  sink *= down / Math.max(down, across);
  let last = clockNow();
  while (me.y < end.y) {
    await tick(g);
    const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), s = me.s;
    last = now;
    end = spotPoint(me, spot) || end;
    vy = caught() ? lerp(vy, sink * s, Math.min(1, dt * 5)) : vy + G * s * dt;
    me.y = Math.min(end.y, me.y + vy * dt);
    const left = Math.max(0.12, (end.y - me.y) / Math.max(sink * s, vy));
    me.x += clamp((end.x - me.x) * dt / left, -2 * ACROSS * s * dt, 2 * ACROSS * s * dt);
    each(dt, end.y - me.y);
  }
  me.x = end.x; me.y = end.y;
  return end;
}

// The whirl of wind under its feet: rings of light turning, drawn in front of everyone.
function whirl(me, light) {
  const t0 = clockNow();
  const prop = { kind: 'whirl', owner: me, alpha: 0, drawFront(now) {
    const ctx = env.ctx, s = me.s, a = ctx.globalAlpha, age = (now - t0) / 1000;
    [[9, 0, 1], [7, 2.2, -1], [5, 4.4, 1], [3, 6.4, -1]].forEach(([r, below, way], i) => {
      const n = Math.round(r * 2.2);
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2 + way * age * 7, front = Math.sin(ang) > 0;
        if (k % 3 === 2) continue;                              // dashes, so it reads as turning
        ctx.globalAlpha = a * (front ? 1 : 0.5);
        ctx.fillStyle = light[(i + k) % light.length];
        ctx.fillRect(Math.round(me.x + Math.cos(ang) * r * s - s / 2), Math.round(me.y + (below + Math.sin(ang) * 1.3) * s - s / 2), s, s);
      }
    });
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}

// On a whirl of wind and light, in a hero pose.
async function onTheWind(g, spot, end, from) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(end.x - me.x) || 1, light = lightOf(me);
  setShape(me, 'side', 'side', dir);
  Object.assign(p, { legs: 'walk', stride: 0.5, armR: 0.6, eyes: 'down' });
  let wind = null, fell = 0;
  const caught = () => fell > 260;
  try {
    end = await sinkTo(g, spot, end, { vy: from ? -22 * s : 0, sink: SINK, caught, each: (dt, left) => {
      fell += dt * 1000;
      if (caught() && !wind) {                                  // the wind catches it
        wind = whirl(me, light);
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          fx.emit({ kind: 'square', x: me.x, y: me.y, vx: Math.cos(a) * 18 * s, vy: Math.sin(a) * 6 * s, life: 380, size: 0.7, color: light[k % 3], shrink: true, fade: 0.9 });
        }
        fx.star(me.x, me.y - 2 * s, 420);
      }
      if (!wind) return;
      wind.alpha = Math.min(1, wind.alpha + dt * 4) * (left < 4 * s ? left / (4 * s) : 1);
      const k = Math.min(1, fell / 900);                       // into the hero pose
      p.armR = lerp(0.6, 1.35, k); p.tail = lerp(0.6, 1.6, k) + Math.sin(fell / 140) * 0.15;
      if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * s, y: me.y + rand(0, 6) * s, vy: -rand(18, 34) * s, vx: rand(-2, 2) * s,
        life: rand(400, 700), size: rand(0.35, 0.6), color: pick(light), fade: 0.9 });
    } });
  } finally { if (wind) props.delete(wind); }
  // Down in a crouch, a little shockwave and a gust of light out along the ground.
  me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
  me.shape = { ...me.shapes.sideSquash };
  Object.assign(p, { legs: 'spread', stride: 0, armR: 0.5, tail: 0.3 });
  slam(me, me.x, me.y, 0.55);
  for (const side of [-1, 1]) for (let k = 0; k < 6; k++) fx.emit({ kind: 'square', x: me.x + side * rand(1, 4) * s, y: me.y - rand(0, 1) * s, vx: side * rand(16, 30) * s, vy: -rand(0, 4) * s,
    life: rand(260, 420), size: rand(0.4, 0.7), color: pick(light), shrink: true, fade: 0.9 });
  await wait(420, g);
  Object.assign(p, { legs: 'stand', armR: 'side', tail: 0, eyes: 'center' });
  setShape(me, 'side', 'side', dir);
  await wait(220, g);
}

// Lowered by its sons: they swoop in over it, catch its raised hands on threads of light, let it
// down swaying, and let go.
async function bySons(g, spot, end, from) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  Object.assign(p, { legs: from ? 'stand' : 'kick', eyes: from ? 'up' : 'wide', armL: 'up', armR: 'up' });
  const t0 = clockNow(), sides = [-1, 1], come = from ? 460 : 360;   // they come for it while it stands, or as it falls
  // Where each one is: swooping in from its side, then above its hand; then off up and away.
  const start = sides.map(k => ({ x: me.x + k * 40 * s, y: me.y - 40 * s }));
  let held = 0, off = null;
  const handOf = i => { const h = handPoint(me, i ? 'R' : 'L'); return { x: h.x, y: h.y - s }; };
  const at = (i, now) => {
    const h = handOf(i), hand = { x: h.x + sides[i] * 3 * s, y: h.y - 10 * s };
    if (off) {
      const t = (now - off.t0) / 700, a = (i ? 0 : Math.PI) + t * 7;
      return { x: off.x + Math.cos(a) * 9 * s * (1 - t * 0.3) + sides[i] * t * t * 30 * s, y: off.y - 8 * s + Math.sin(a) * 3 * s - t * t * 40 * s, alpha: 1 - t * t };
    }
    const k = easeInOut(clamp((now - t0) / come, 0, 1));
    return { x: lerp(start[i].x, hand.x, k), y: lerp(start[i].y, hand.y, k) - Math.sin(Math.PI * k) * 6 * s, alpha: Math.min(1, (now - t0) / 200) };
  };
  const sons = { kind: 'sons', owner: me, alpha: 1, drawFront(now) {
    [0, 1].forEach(i => {
      const q = at(i, now);
      if (q.alpha <= 0) return;
      if (!off && now - t0 >= come) {                             // the thread of light down to its hand
        const h = handOf(i), { glow, core } = SPIRITS[i], line = linePx(0, 0, Math.round((h.x - q.x) / s), Math.round((h.y - q.y) / s), '');
        blit(line.map(([c, r], k) => [c, r, (k + Math.floor(now / 90)) % 3 ? glow : core]), q.x - s / 2, q.y - s / 2, s, now, null);
      }
      drawSpirit(i, q.x, q.y, 2 * s, q.alpha, now);
    });
  } };
  props.add(sons);
  try {
    if (from) { await wait(come, g); held = come; }               // they take its hands, and off the edge it goes
    end = await sinkTo(g, spot, end, { vy: from ? -10 * s : 0, sink: SINK * 0.9, caught: () => held >= come, each: (dt, left) => {
      held += dt * 1000;
      if (held >= come && p.eyes !== 'down') { Object.assign(p, { legs: 'stand', eyes: 'down' }); pulse(me, 'stretch'); }
      if (held >= come) me.rot = Math.sin((held - come) / 260) * 0.06;   // swaying gently between them
      [0, 1].forEach(i => { if (Math.random() < 0.8) { const q = at(i, clockNow()); fx.emit({ kind: 'square', x: q.x + rand(-1, 1) * s, y: q.y + rand(-1, 1) * s, vx: rand(-2, 2) * s, vy: -rand(2, 8) * s, life: rand(300, 520), size: rand(0.5, 0.9), color: pick(SPIRITS[i] ? [SPIRITS[i].glow, SPIRITS[i].core] : ['#FFFFFF']), shrink: true, fade: 0.8 }); } });
    } });
    // Down, and they let go and circle off.
    me.rot = 0;
    off = { t0: clockNow(), x: me.x, y: me.y - 8 * s };
    pulse(me, 'squash');
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'up' });
    fx.burst(me.x, me.y, s, DUST, 6, 5, 0, 300);
    await wait(720, g);
  } finally { props.delete(sons); me.rot = 0; }
  p.eyes = 'center';
}

export default {
  label: 'Floats down',
  size: 'big',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    resetPose(me);                                              // (dropped: it was kicking)
    const s = me.s, h = end.y - me.y;
    if (h < SHORT * s) {
      // A short drop: a gust from below slows it, and it lands in a crouch.
      const light = lightOf(me);
      Object.assign(p, { legs: 'spread', armL: 'up', armR: 'up', eyes: 'down' });
      fx.burst(me.x, end.y, s, light, 8, 6, -10, 320);
      end = await sinkTo(g, spot, end, { vy: 0, sink: 34, caught: () => true });
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
      pulse(me, 'squash');
      fx.burst(me.x, me.y, s, DUST, 6, 5, 0, 300);
      await wait(200, g);
    } else if (another(me, 'descend', { sons: 0.35, wind: 0.65 }) === 'sons') await bySons(g, spot, end, from);
    else await onTheWind(g, spot, end, from);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
