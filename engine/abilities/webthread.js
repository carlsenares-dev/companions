// Getting about on a thread, the way a story spider does (Anansi): he shoots a thread up to the top
// of the screen, somewhere between here and there, holds on with one hand and swings over in one
// long arc, the thread growing or shrinking as he goes, so up, down and across are all one swing.
//
// strand() draws a thread, threadProp() is one between two moving points, and hanging() is how he holds on
// to it, for his other moves too (swinging on it for fun: threadswing.js).

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import { floorY } from '../world.js';
import * as fx from '../particles.js';

export const SILK = '#F4F1E8', SHADE = '#9C96A6';     // a thread, and the darker strand beside it (it shows on light and dark)
const SPEED = 34;                                      // his pixels a second along the arc

// Draws one thread from a to b ({ x, y } on screen), sagging `sag` screen pixels in the middle, in fine
// pixels (a third of `s`), its darker strand beside it.
export function strand(s, a, b, sag = 0) {
  const ctx = env.ctx, u = Math.max(1, Math.round(s / 3)), flat = Math.abs(b.x - a.x) > Math.abs(b.y - a.y);
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y) + Math.abs(sag) * 2) / u));
  for (const [color, off] of [[SHADE, u], [SILK, 0]]) {
    ctx.fillStyle = color;
    // (Squares in a row, or right under each other, go in one piece.)
    let l = null, r, t, d;
    const piece = () => { if (l !== null) ctx.fillRect(l, t, r - l + u, d - t + u); };
    for (let i = 0; i <= n; i++) {
      const k = i / n, x = Math.round(lerp(a.x, b.x, k) + (flat ? 0 : off)), y = Math.round(lerp(a.y, b.y, k) + sag * 4 * k * (1 - k) + (flat ? off : 0));
      const joins = l !== null && ((t === d && y === t && x >= l - u && x <= r + u) || (l === r && x === l && y >= t - u && y <= d + u));
      if (joins) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); d = Math.max(d, y); }
      else { piece(); l = r = x; t = d = y; }
    }
    piece();
  }
}

// A thread from from() to to() ({ x, y } on screen, or null while there's none), drawn behind
// everyone; `out` is how much of it is there, from its beginning (0..1). With whole it uses two full pixels.
export function threadProp(owner, from, to, whole = false) {
  const o = { kind: 'thread', owner, out: 1, draw() {
    const a = from(), b = to();
    if (whole && a && b && o.out > 0) {
      const { s } = owner, c = Math.round((b.x - a.x) * o.out / s), r = Math.round((b.y - a.y) * o.out / s);
      blit(linePx(1, 0, c + 1, r, '#806681'), a.x, a.y, s, 0, null);
      blit(linePx(0, 0, c, r, SILK), a.x, a.y, s, 0, null);
      return;
    }
    if (a && b && o.out > 0) strand(owner.s, a, { x: lerp(a.x, b.x, o.out), y: lerp(a.y, b.y, o.out) });
  } };
  props.add(o);
  return o;
}

// His hands' height above his feet when he hangs on a thread: just over his head.
export const reach = me => (me.shapes.normal.bh + me.shapes.normal.leg + 1) * me.s;
export const hold = me => ({ x: me.x + Math.sin(me.rot) * reach(me) / 2, y: me.y - me.jump - reach(me) });

export function hanging(me) {
  setShape(me, 'normal', 'front');
  Object.assign(me.pose, { armL: 'up', armR: 'up', legs: 'stand' });
  me.rotAround = 'center';
}
export function landed(me) {
  me.rot = 0; me.rotAround = 'feet';
  Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' });
}

export default {
  label: 'Web swing',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), a = { x: me.x, y: me.y - reach(me) }, top = { x: clamp((a.x + end.x) / 2, 0, env.W), y: 0 };
    me.pose.eyes = 'up';
    me.pose[end.x < me.x ? 'armL' : 'armR'] = 'up';
    const thread = threadProp(me, () => hold(me), () => top);
    thread.out = 0;
    try {
      await animate(220, g, t => { thread.out = easeOut(t); });
      pulse(me, 'squash');
      await wait(90, g);
      hanging(me);
      me.pose.eyes = end.x < me.x ? 'left' : 'right';
      const long = Math.hypot(end.x - me.x, end.y - me.y), ms = clamp((long / (SPEED * s0)) * 1000, 700, 3200) / (me.hurry ? 1.7 : 1), t0 = clockNow();
      // How far the arc hangs below the straight line there, but never into the floor.
      const sag = Math.min(Math.abs(end.x - me.x) * 0.22, 26 * s0), lowest = floorY() - reach(me);
      for (let t = 0; t < 1;) {
        await tick(g);
        t = Math.min(1, (clockNow() - t0) / (ms * (g.tempo ?? 1)));
        const now = spotPoint(me, spot);
        if (!now) return;                                                // (it went away: he drops from here)
        const b = { x: now.x, y: now.y - reach(me) }, k = easeInOut(t);
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.35) / 0.3, 0, 1)));
        me.x = lerp(a.x, b.x, k);
        me.y = Math.min(lowest, lerp(a.y, b.y, k) + sag * 4 * k * (1 - k)) + reach(me);
        me.rot = -clamp(Math.atan2(me.x - top.x, Math.max(12 * s0, me.y - reach(me))), -0.5, 0.5) * Math.sin(Math.PI * t);
      }
      const q = spotPoint(me, spot);
      if (q) { me.x = q.x; me.y = q.y; }
      me.s = s1;
    } finally { props.delete(thread); landed(me); }
    fx.burst(me.x, me.y - reach(me), me.s, [SILK, SHADE], 3, 3, 16, 260);
    pulse(me, 'squash');
  },
};
