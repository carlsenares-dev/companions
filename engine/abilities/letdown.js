// A way down. A different flight can give its own height at each instant (the nails, the jumping sheet).
import { clockNow } from '../clock.js';
import { animate, clamp, easeInOut, lerp, paced, tick, wait } from '../core.js';
import { pulse, setShape, spotPoint, spotScale } from '../companion.js';
import { hopTo, PULL, upInstead, walkOn } from '../travel.js';
import * as fx from '../particles.js';
import { everyFrame } from './footing.js';

export const fallTime = (height, pace) => (Math.sqrt(pace * pace + 2 * PULL * height) - pace) / PULL;
export const fallen = (t, pace) => (pace + PULL * t / 2) * t;

// Equal beats. If the floor moves away, keep coming down after the last beat.
export function steps(height, count, seconds, beat) {
  const duration = count * seconds, rise = height / count;
  return { duration, at(t) {
    const i = Math.min(count - 1, Math.floor(t / seconds));
    const { drop, ...pose } = beat(i, clamp(t / seconds - i, 0, 1));
    return { open: 1, down: (i + drop) * rise + Math.max(0, t - duration) * 55, ...pose };
  } };
}

// Seconds and companion pixels. Integrate the change of speed through opening so even a
// long frame crossing both ends of it covers just the right distance.
export function drift({ height, pace, fell }, { opens = 360, sink = 20, delay = 150 }) {
  const free = fell ? delay / 1000 : 0, opening = fell ? opens / 1000 : 0;
  const first = fallen(free, pace), fast = pace + PULL * free;
  const slow = Math.max(sink, (height - first - fast * opening / 2) / ((fell ? 4 : 8) - free - opening / 2));
  const caught = first + (fast + slow) * opening / 2;
  if (fell && caught >= height) return {
    duration: fallTime(height, pace), at: t => ({ down: fallen(t, pace), open: 0 }),
  };
  return {
    duration: free + opening + (height - caught) / slow,
    at(t) {
      if (t < free) return { down: fallen(t, pace), open: 0 };
      if (t < free + opening) {
        const open = (t - free) / opening;
        return { down: first + (t - free) * lerp(fast, slow, open / 2), open };
      }
      return { down: caught + (t - free - opening) * slow, open: 1 };
    },
  };
}

async function fly(spot, g, fell, own, quick) {
  const me = g.me, p = me.pose, { x, y, s } = me;
  let end = spotPoint(me, spot);
  if (!end) return false;
  const height = Math.max(0, (end.y - y) / s), pace = fell ? (me.fall?.pace ?? 0) / s : 0;
  const flight = (own.flight ?? drift)({ height, pace, fell, distance: (end.x - x) / s }, own);
  const limit = quick ? 0.82 : (fell ? 4 : 8) * (g.tempo ?? 1);
  const tempo = Math.min(g.tempo ?? 1, limit / Math.max(0.01, flight.duration));
  const [wide, period] = own.sway ?? [0, 1600], start = clockNow();
  const goal = end.x;
  let correction = 0, last = start, previous = 0, falling = fell;
  if (fell) Object.assign(p, { armL: 'up', armR: 'up', eyes: 'wide', legs: 'spread' });
  me.rotAround = 'top';
  for (;;) {
    const now = clockNow(), t = (now - start) / tempo, dt = (now - last) / 1000;
    last = now;
    end = spotPoint(me, spot);
    if (!end) return false;
    const { down, open, across, rot, offset = 0 } = flight.at(t / 1000);
    if (falling && open > 0) {
      falling = false;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'down', legs: 'stand' });
    }
    // Keep the planned motion, including the swing, separate from the correction.
    // Even a window moving the whole width of the screen can only add one pixel.
    const step = Math.min(1, dt * 60) * me.s;
    me.y = Math.min(me.y + (down - previous) * s, Math.max(end.y, me.y - step));
    previous = down;
    const u = Math.min(1, t / (1000 * flight.duration || 1));
    me.s = Math.round(lerp(s, spotScale(me, spot), clamp((u - 0.6) / 0.3, 0, 1)));
    const left = Math.max(0, (end.y - me.y) / me.s);
    const fade = open * Math.min(1, (1 - u) * 3);
    const a = 2 * Math.PI * t / period, swing = fade ? Math.sin(a) * fade : 0;
    const along = across ?? easeInOut(u), aside = own.bend ? own.bend(u) * open : wide * swing;
    const planned = lerp(x, goal, along) + (aside + offset) * s;
    const shift = me.y === end.y ? end.x - planned : (end.x - goal) * along;
    correction += clamp(shift - correction, -step, step);
    const dx = planned + correction - me.x;
    me.x = planned + correction;
    me.rot = rot ?? -Math.cos(a) * (own.tilt ?? 0) * fade;
    own.frame?.({ open, t, u, dx, left, swing, fell });
    if (me.y === end.y && Math.abs(me.x - end.x) < 0.001) {
      me.x = end.x;
      me.s = spotScale(me, spot);
      return true;
    }
    await tick(g);
  }
}

async function stepOff(from, geo, end, g, own) {
  const me = g.me, s = me.s;
  const dir = end.x - geo.x1 < geo.x2 - end.x ? -1 : 1;
  const edge = q => dir > 0 ? q.x2 : q.x1;
  const to = edge(geo) - dir * Math.min(4 * s, (geo.x2 - geo.x1) / 2);
  const walked = await walkOn(from, to, g);
  setShape(me, 'normal');
  if (!walked || !from.geom()) return;
  me.pose.eyes = 'down';
  await own.leave?.(g);
  const x = me.x, y = me.y, q = from.geom();
  if (q) await animate(240, g, t => {
    me.x = lerp(x, edge(q) + dir * 6 * s, t);
    me.y = y + (own.dip ?? 2) * s * t * t;
  });
}

async function land(spot, g, own) {
  const me = g.me;
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, bob: 0 });
  Object.assign(me.pose, { legs: 'stand', stride: 0, armL: 'side', armR: 'side', eyes: 'center' });
  pulse(me, 'squash');
  fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 5, 4, 0, 280);
  // While putting things away the surface may still be moving.
  let last = clockNow();
  const follow = () => {
    const end = spotPoint(me, spot);
    if (!end || (end.x === me.x && end.y === me.y)) return true;
    if (last === clockNow()) return false;
    last = clockNow();
    const dx = end.x - me.x, dy = end.y - me.y, d = Math.hypot(dx, dy);
    if (d <= me.s * 1.5) { Object.assign(me, end); return true; }
    me.x += dx * me.s * 1.5 / d;
    me.y += dy * me.s * 1.5 / d;
    return false;
  };
  const landing = everyFrame(g, follow);
  if (own.lands) await own.lands(landing);
  else await wait(150, landing);
  while (!follow()) await tick(g);
}

export async function letDown(spot, g, from, own) {
  const me = g.me, p = me.pose, before = { ...p }, fell = from === undefined;
  const quick = g.duel || me.hurry, action = quick ? paced(g, 0.2) : g;
  try {
    const end = spotPoint(me, spot), s = me.s;
    if (!end) return;
    if (!fell && end.y < me.y) return await upInstead(spot, action, from);
    const geo = from?.geom();
    if (geo && end.y - me.y < 16 * s) return await hopTo(() => spotPoint(me, spot), action, spotScale(me, spot));
    me.y -= me.jump;
    Object.assign(me, { jump: 0, bob: 0, rot: 0 });
    setShape(me, 'normal');
    if (geo && !quick) await stepOff(from, geo, end, g, own);
    if (await fly(spot, g, fell, own, quick)) await land(spot, action, own);
  } finally {
    own.clean?.();
    Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, bob: 0 });
    for (const key of Object.keys(p)) if (!(key in before)) delete p[key];
    Object.assign(p, before);
    setShape(me, 'normal');
  }
}
