// Riding a drag-select rectangle (Cursor): it presses down where it stands and drags, and the
// selection box (a pale blue box with a dotted, moving edge) opens out from there, its corner
// carrying it over to where it's going, up, down or across; let go, the box blinks once and is gone.

import { env, wait, animate, lerp, easeInOut } from '../core.js';
import { spotPoint, spotScale, pulse } from '../companion.js';
import { props } from '../stage.js';
import { clickRing, tipOf } from './cursorshapes.js';

const FILL = 'rgba(70, 140, 235, 0.16)', EDGE = ['#3D7FE0', '#FFFFFF'];
const SPEED = 60;                // its pixels per second

// The box from (x0, y0) to its corner (box.x, box.y), canvas pixels, behind everyone.
export function boxProp(me, x0, y0, weight = 1 / 3) {
  const box = { kind: 'marquee', owner: me, x0, y0, x: x0, y: y0, alpha: 1, draw(now) {
    box.fit?.();
    const ctx = env.ctx, k = Math.max(1, Math.round(me.s * weight)), l = Math.round(Math.min(box.x0, box.x)), t = Math.round(Math.min(box.y0, box.y));
    const w = Math.round(Math.abs(box.x - box.x0)), h = Math.round(Math.abs(box.y - box.y0));
    if (w < 2 || h < 2) return;
    ctx.globalAlpha = box.alpha;
    ctx.fillStyle = FILL; ctx.fillRect(l, t, w, h);
    // Marching ants: the dotted edge moves round.
    const dash = 4 * k, shift = Math.floor(now / 80) % (2 * dash);
    const dot = (x, y, i) => { ctx.fillStyle = EDGE[Math.floor((i + shift) / dash) % 2]; ctx.fillRect(x, y, k, k); };
    for (let i = 0; i < w; i += k) { dot(l + i, t, i); dot(l + w - i - k, t + h - k, i); }
    for (let i = 0; i < h; i += k) { dot(l + w - k, t + i, i); dot(l, t + h - i - k, i); }
    ctx.globalAlpha = 1;
  } };
  props.add(box);
  return box;
}

export default {
  label: 'Selection box',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, s1 = spotScale(me, spot), dist = Math.hypot(end.x - x0, end.y - y0);
    // Press: a click where its tip is, and the box starts from there.
    pulse(me, 'squash');
    await wait(140, g);
    const tip = tipOf(me), dx = tip.x - me.x, dy = tip.y - me.y;
    clickRing(tip.x, tip.y, s0);
    const box = boxProp(me, tip.x, tip.y);
    try {
      await animate(Math.max(500, dist / (SPEED * s0) * 1000), g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t);
        me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k); me.s = Math.round(lerp(s0, s1, k));
        box.x = me.x + dx; box.y = me.y + dy;                  // its tip is the box's corner
      });
      me.x = end.x; me.y = end.y; me.s = s1;
      // Let go: the box blinks and goes.
      for (const a of [0.3, 1, 0.3]) { box.alpha = a; await wait(90, g); }
    } finally { props.delete(box); }
    pulse(me, 'stretch');
    await wait(150, g);
  },
};
