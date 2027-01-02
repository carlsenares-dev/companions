// Lag's parts, for its moves (rubberband, latereply, catchup, earlyhit, buffering): the little
// loading ring that turns over its head while it's stuck, being stuck (its picture goes to coarse
// squares, looks "half" and "low" in its design, and nothing moves) and loading in again, and its
// faint copy, the one that's always on time. The copy moves smoothly, so it's plain to see that only
// Lag is behind, not the screen. Not an ability itself.

import { noBlink } from './temporary.js';
import { clockNow } from '../clock.js';
import { env, wait, still } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { drawCopy } from './superposition.js';
import { knowsLetters } from './fire.js';
import { ownLookOf } from './anybody.js';

export const FAINT = 0.34;       // how see-through the copy that's on time is

// ---------- the loading ring ----------
// Eight dots in a circle, [col, row] of a 2 x 2 dot each on an 8 x 8 grid, clockwise from the top.
const DOTS = [[3, 0], [5, 1], [6, 3], [5, 5], [3, 6], [1, 5], [0, 3], [1, 1]];
export const TURN = 95;          // ms from one dot to the next
// The dot it's at, the ones behind it and the rest: its eye's color down to its light squares', so
// some of them show on any background.
const RING = ['@K', '@K', '@4', '@3', '@2', '@1', '@1', '@1'];
const GREYS = ['#33373D', '#33373D', '#5C636D', '#838B96', '#ABB2BC', '#CDD2D9', '#CDD2D9', '#CDD2D9'];   // the same for one without those letters

// The ring over its head (`k`: its size, 0..1; `pace`: how fast it turns, 1 as usual; or `by(now)`: how many dots it goes on by
// until then). at(now): the dot it's at.
export function ringProp(me) {
  let turned = 0, last = clockNow();
  const upTo = now => turned + (ring.by ? ring.by(now) - ring.by(last) : (now - last) * ring.pace / TURN);
  const ring = { kind: 'loadingRing', owner: me, k: 0, pace: 1, drawFront(now) {
    turned = upTo(now); last = now;
    if (ring.k <= 0 || !me.bbox) return;
    const ctx = env.ctx, known = knowsLetters(me.design), u = Math.max(1, Math.round(me.s * 0.7)), at = ring.at(now);
    ctx.save();
    ctx.translate(Math.round((me.bbox.l + me.bbox.r) / 2), Math.round(me.bbox.t - 5.5 * u));
    ctx.scale(ring.k, ring.k);
    DOTS.forEach(([c, r], i) => {
      const k = (at - i + 8) % 8;
      ctx.fillStyle = known ? me.look.color(RING[k], 0, 0, now) : GREYS[k];
      ctx.fillRect((c - 4) * u, (r - 4) * u, 2 * u, 2 * u);
    });
    ctx.restore();
  } };
  ring.at = now => Math.floor(upTo(now)) % 8;
  props.add(ring);
  return ring;
}

// ---------- stuck, and going again ----------
// It gets stuck where it is, at once: coarse squares, no blinking, the ring over its head. Returns
// the ring for unstick().
export function stick(g) {
  const me = g.me, ring = ringProp(me), t0 = clockNow();
  me.pose.variant = ownLookOf(me, 'low');
  noBlink(g, 4000);
  Object.defineProperty(ring, 'k', { configurable: true, get: () => popIn(Math.min(1, (clockNow() - t0) / 200)) });
  return ring;
}

// It's loaded again: the ring is gone, and its picture gets sharp in two steps.
export async function unstick(g, ring, ms = 70) {
  const me = g.me;
  if (ring) props.delete(ring);
  still(g);
  me.pose.variant = ownLookOf(me, 'half');
  await wait(ms, g);
  me.pose.variant = null;
}

// A twinkle on its sharp corner: up to date.
export function upToDate(me) {
  const b = me.bbox, dir = me.view === 'side' ? me.face : 1;
  if (b) fx.star(dir > 0 ? b.r - 3 * me.s : b.l + 3 * me.s, b.t + me.s, 380);
}

// ---------- the copy that's on time ----------
// Drawn while the prop is on stage: read(now) says where it is and how it looks,
// { x, y, s, alpha, view, face, shape, pose } (its own by default), or null for nothing.
export function onTime(me, read, front = false) {
  const prop = { kind: 'onTime', owner: me, [front ? 'drawFront' : 'draw'](now) {
    const c = read(now);
    if (!c) return;
    const { view = me.view, face = me.face, alpha = FAINT, pose = {}, ...rest } = c;
    drawCopy({ ...me, view, face }, now, { alpha, pose: { variant: null, blink: false, ...pose }, ...rest });
  } };
  props.add(prop);
  return prop;
}

// The places it jumped away from, still showing for a moment: add them with leave().
const LINGER = 320;
export function leftBehind(me) {
  const places = [];
  const prop = { kind: 'leftBehind', owner: me, draw(now) {
    for (const q of places) {
      const k = 1 - (now - q.at) / LINGER;
      if (k > 0) drawCopy({ ...me, view: q.view, face: q.face }, now, { x: q.x, y: q.y, s: q.s, shape: q.shape, alpha: 0.4 * k, pose: q.pose });
    }
  } };
  props.add(prop);
  prop.leave = () => { places.push({ x: me.x, y: me.y - me.jump, s: me.s, view: me.view, face: me.face, shape: { ...me.shape }, pose: { ...me.pose }, at: clockNow() }); };
  return prop;
}
