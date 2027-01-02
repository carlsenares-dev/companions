// Lying down to sleep: down onto its back, legs out, and up again, and a snore bubble at its nose,
// swelling with every breath out and shrinking with every breath in, that pops when it wakes. Not an
// ability itself: other ways of sleeping use it (Duke's snooze: dukenap.js; nodding off: nodoff.js).
//
// The bubble comes out of the nose ("nose": [col, row] in its side view). bodyPoint is a cell of its
// drawing on screen, for other moves too.

import { clockNow } from '../clock.js';
import { wait, animate, easeInOut, easeOut } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { groundLift } from './roll.js';
import { ownPart } from './anybody.js';

const BREATH = 2600;                 // ms from one breath out to the next
const BUBBLE = ['#7CC8F2', '#CFEFFF', '#FFFFFF'];   // its rim, its film, its shine

// A cell of its drawing ([col, row], front or side as it's drawn now) on screen, turned with it
// (me.rot, around its middle or its feet, as companion.js turns it).
export function bodyPoint(me, cell) {
  const q = pointOf(me, cell);
  if (Math.abs(me.rot) < 0.001 || !me.rig) return q;
  const X = Math.round(me.x), Y = me.y - me.jump + me.bob, s = me.s;
  const py = me.rotAround === 'center' ? Y + (me.rig.top + me.rig.bottom + 1) * s / 2 : me.rotAround === 'top' ? Y + me.rig.top * s : Y;
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot), dx = q.x - X, dy = q.y - py;
  return { x: X + dx * cos - dy * sin, y: py + dx * sin + dy * cos };
}

// Its nose, from its side view (or the middle of the front of its face; a drawing without a side view isn't
// turned to the other side when it faces left, unless it's one that "faces" right, so there the front is its first column).
const noseOf = me => {
  const { side } = me.design.body;
  return ownPart(side, 'nose') || [side ? side.art[0].length - 1 : me.face < 0 && !ownPart(me.design.body, 'faces') ? 0 : me.design.body.art?.[0].length - 1 || 0, Math.round(me.shape.bh / 2)];
};

// Down onto its back, side-on: a smooth quarter turn (its face to the sky), its lowest side on the
// ground. ms: how long it takes.
export async function lieDown(g, ms = 900, whole = false) {
  const me = g.me, p = me.pose, face = me.face || 1;
  p.sit = false;                                                   // on its back, even on an edge
  setShape(me, 'side', 'side', face);
  await wait(300, g);
  me.rotAround = 'center';
  Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'closed' });
  await animate(ms, g, t => {
    const a = -face * (Math.PI / 2) * easeInOut(t);
    me.rot = a;
    const lift = groundLift(me, a);
    me.jump = (whole ? Math.ceil(lift + 0.25) : lift) * me.s;
  });
}

// Up off its back: it sits up and stands, facing you again.
export async function getUp(g, ms = 600, whole = false) {
  const me = g.me, a0 = me.rot;
  await animate(ms, g, t => {
    const a = a0 * (1 - easeOut(t));
    me.rot = a;
    const lift = groundLift(me, a);
    me.jump = (whole ? Math.ceil(lift + 0.25) : lift) * me.s;
  });
  me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
  me.pose.eyes = 'center';
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

// The snore bubble at its nose, `size` (0..1) of its full size: a circle of film with a rim and a
// shine, out of the nose and away from the face.
function bubblePx(r) {
  const px = [], R = Math.ceil(r);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y);
    if (d > r + 0.35) continue;
    px.push([x, y, d > r - 0.75 ? BUBBLE[0] : BUBBLE[1]]);
  }
  if (r >= 1.5) px.push([-1, -1, BUBBLE[2]]);
  return px;
}

const naps = new WeakMap();
export function snoreBubble(me) {
  const sizeAt = now => 0.6 + 2.6 * Math.max(0, Math.sin(((now - bubble.t0) % BREATH) / BREATH * Math.PI * 2 - 0.4));
  const bubble = { kind: 'bubble', owner: me, drawFront(now) {
    if (!me.sleeping || me.alpha <= 0) return;
    const r = sizeAt(now), nose = bodyPoint(me, noseOf(me)), s = me.s;
    if (r < 0.8) return;
    // Out of the nose, away from the face: up while it lies on its back.
    const up = -Math.cos(me.rot), side = Math.sin(me.rot) * -1;
    blit(bubblePx(r), nose.x + side * (r + 0.5) * s - s / 2, nose.y + up * (r + 0.5) * s - s / 2, s, now, null);
  }, t0: clockNow() };
  changesBy(bubble, now => (sizeAt(now) < 0.8 ? 0 : now));
  props.add(bubble);
  naps.set(me, bubble);
  return bubble;
}
export function popBubble(me) {
  const bubble = naps.get(me);
  if (!bubble) return;
  naps.delete(me);
  props.delete(bubble);
  const nose = bodyPoint(me, noseOf(me)), s = me.s;
  fx.burst(nose.x, nose.y - 2 * s, s, BUBBLE, 8, 7, 10, 320);
}
