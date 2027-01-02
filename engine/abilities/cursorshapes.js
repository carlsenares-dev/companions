// The other pointer shapes a pointer come alive turns into (Cursor): its looks "hand" (an open
// palm, to wave), "point" (the link hand), "grab" (a fist, dragging something), "ibeam" (text),
// "resizeV" and "resizeH" (the resize arrows) and "hourglass1" to "hourglass3" (busy), each drawn
// at its own size, standing where it stands; back to the arrow; and the ring a click makes, and
// afterimages like the old "pointer trails". Not an ability itself: what Cursor's moves share.

import { clockNow } from '../clock.js';
import { env } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

// Into the look `name` at once, at its own size, facing you. False when it has no such look.
export function become(me, name) {
  const art = me.design.body.variants?.[name]?.art;
  if (!art) return false;
  me.pose.variant = name;
  me.target = { bw: art[0].length, bh: art.length, leg: me.shapes.normal.leg, view: 'front', face: me.face };
  snapShape(me);
  return true;
}
// Back to the arrow, at once.
export function asArrow(me) {
  me.pose.variant = null;
  setShape(me, 'normal', 'front');
  snapShape(me);
}
// Where its tip is (the arrow's top left corner, its hotspot), as last drawn.
export const tipOf = me => (me.bbox ? { x: me.bbox.l, y: me.bbox.t } : { x: me.x - (me.shape.bw / 2) * me.s, y: me.y - me.shape.bh * me.s });

const RING = ['#FFFFFF', '#9CC8FF', '#5A9BEF'];
// The ring a click makes at (x, y): a little circle going out and fading; `double`: two, quick.
export function clickRing(x, y, s, { double = false } = {}) {
  const ring = (r0, speed) => {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 2 * Math.PI;
      fx.emit({ kind: 'square', x: x + Math.cos(a) * r0 * s, y: y + Math.sin(a) * r0 * s, vx: Math.cos(a) * speed * s, vy: Math.sin(a) * speed * s,
        life: 300, size: 0.5, color: RING[i % RING.length], fade: 0.9 });
    }
  };
  ring(1.5, 12);
  if (double) ring(0.5, 7);
}

// Afterimages behind it, as the old "pointer trails" left them: faint copies of how it was drawn a
// moment ago, fading. leave(me) adds one where it is now; they go by themselves.
const LIFE = 260;                // ms an afterimage lasts
const trails = new WeakMap();
export function clearTrail(me) {
  props.delete(trails.get(me));
  trails.delete(me);
}
export function leaveTrail(me) {
  let t = trails.get(me);
  if (!t || !props.has(t)) {
    t = { kind: 'pointerTrail', owner: me, ghosts: [], draw(now) {
      const ctx = env.ctx;
      t.ghosts = t.ghosts.filter(q => now - q.t < LIFE);
      if (!t.ghosts.length) {
        props.delete(t);
        if (trails.get(me) === t) trails.delete(me);
        return;
      }
      for (const q of t.ghosts) {
        ctx.globalAlpha = 0.4 * (1 - (now - q.t) / LIFE);
        blit(q.px, q.x, q.y, q.s, now, q.look);
      }
      ctx.globalAlpha = 1;
    } };
    trails.set(me, t);
    props.add(t);
  }
  if (me.rig) t.ghosts.push({ px: me.rig.px, look: me.look, x: me.x, y: me.y - me.jump + me.bob, s: me.s, t: clockNow() });
}
