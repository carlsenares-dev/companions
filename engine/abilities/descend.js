// Coming down like a god. It steps off into the air, falls a moment, and a whirl of wind and
// light catches it under its feet: it sinks slowly in a hero pose, side-on, its spear held out
// and its cape streaming up, motes of light rising past it, drifting across to the spot, and
// lands in a crouch with a small shockwave. Or its sons Phobos and Deimos, Fear and Dread, two spirits
// of smoke (warsons.js), come out of its crest and its shield, take it under the arms and let it down,
// swaying, and go back in once it stands. A short drop is only a gust that slows it.
//
// It's only a way down ("down": true), so it also catches it when it's dropped or the window
// under it goes; asked to go up, it takes the general way up it uses most, or jumps. The wind
// and light take its fire's brightest colors (fire.js): gold, or each outfit's own.

import { clockNow } from '../clock.js';
import { env, tick, wait, clamp, lerp, rand, pick, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse, resetPose } from '../companion.js';
import { upInstead } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { fireOf } from './fire.js';
import { slam } from './warleap.js';
import { sonsProp, sonHome, sonPuff, underArm } from './warsons.js';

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

// Let down by its sons (warsons.js): Phobos comes out of its crest and Deimos out of its shield, they take it under the arms, and
// when it stands they go back in where they came from.
const GO = 430;           // how long their way back takes, in ms
async function bySons(g, spot, end, from) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  Object.assign(p, { legs: from ? 'stand' : 'kick', eyes: from ? 'center' : 'wide', armL: 'side', armR: 'side' });
  const t0 = clockNow(), come = from ? 460 : 360;               // they come while it stands, or as it falls
  let held = 0, off = null;
  const back = i => (off === null ? 0 : clamp((clockNow() - off - i * 110) / GO, 0, 1));
  const sons = sonsProp(me, (i, now) => {
    const side = i ? -1 : 1, hold = underArm(me, side), home = sonHome(me, i), at = { x: hold.x + side * (i ? 6 : 4) * s, y: hold.y - (i ? 10 : 11) * s };
    // Out of its home and round to its side, and the same way back: Phobos over the top, Deimos from below.
    const k = off === null ? easeInOut(clamp((now - t0) / come, 0, 1)) : 1 - easeInOut(back(i)), by = { x: at.x + side * 3 * s, y: i ? home.y + 2 * s : at.y - 12 * s };
    if (k <= 0) return null;
    const way = axis => lerp(lerp(home[axis], by[axis], k), lerp(by[axis], at[axis], k), k);
    return { x: way('x'), y: way('y'), side, form: k * 1.3, hold: k === 1 && hold, ground: off === null ? undefined : me.y };
  });
  try {
    if (from) { await wait(come, g); held = come; }             // they take it, and off the edge it goes
    end = await sinkTo(g, spot, end, { vy: from ? -10 * s : 0, sink: SINK * 0.9, caught: () => held >= come, each: dt => {
      held += dt * 1000;
      if (held < come) return;
      if (p.eyes !== 'down') { Object.assign(p, { legs: 'stand', eyes: 'down' }); pulse(me, 'stretch'); }
      me.rot = Math.sin((held - come) / 260) * 0.06;            // swaying gently between them
    } });
    // Down, and they let go and go home.
    me.rot = 0;
    off = clockNow();
    pulse(me, 'squash');
    p.eyes = 'up';
    fx.burst(me.x, me.y, s, DUST, 6, 5, 0, 300);
    for (const i of [0, 1]) {
      while (back(i) < 1) await tick(g);
      const home = sonHome(me, i);
      sonPuff(me, i, home.x, home.y, 7, 7);
      fx.star(home.x, home.y, 380);
    }
    await wait(180, g);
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
