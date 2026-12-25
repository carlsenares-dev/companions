// A small round badge on a corner of any companion, the way an app's icon wears one: a number on red, or a mark on gray. It
// sits where the body is widest up there (on a square one its corner, on a round one its shoulder), and turns, jumps and
// squashes with it. Not an ability itself: getting a badge (redbadge.js) and jiggling (jiggle.js) share it.

import { env } from '../core.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import { unitOf } from './badge.js';

const HIGH = 9;                                              // a badge's height in its own pixels; a longer number makes it wider
export const RED = { fill: '#F03B3B', ink: '#FFFFFF' }, GRAY = { fill: '#C6CCD5', ink: '#2F353D' };
const CROSS = [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [4, 0], [3, 1], [1, 3], [0, 4]];

// Its top corner on `side` (1 right, -1 left) on screen, as it was last drawn. Only its body counts: no arm, no hat.
export function cornerOf(me, side) {
  const { rig, s } = me, { bw, bh, leg } = me.shape, X = Math.round(me.x), Y = me.y - me.jump + me.bob;
  let best = [side * bw / 2, -(bh + leg)], far = -Infinity;
  for (const [c, r] of rig?.px ?? []) {
    const x = c + 0.5, out = x * side - r;
    if (Math.abs(x) <= bw / 2 && r >= -(bh + leg) && r < -leg && out > far) { far = out; best = [x, r + 0.5]; }
  }
  const x = X + best[0] * s, y = Y + best[1] * s;
  if (Math.abs(me.rot) < 0.001 || !rig) return { x, y };
  const pivot = me.rotAround === 'center' ? Y + (rig.top + rig.bottom + 1) * s / 2 : Y, cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  return { x: X + (x - X) * cos - (y - pivot) * sin, y: pivot + (x - X) * sin + (y - pivot) * cos };
}

// The badge: `text` or, without one, a cross. `k` is its size (it pops in and out), `alpha` how much it shows. Once `loose` is a
// point it's drawn there, turned by `turn`, and no longer on the corner. Take it away with props.delete.
export function cornerBadge(me, { side = 1, text = '', look = RED }) {
  const badge = { kind: 'cornerbadge', owner: me, text, k: 0, alpha: 1, loose: null, turn: 0, at: () => {
    const q = cornerOf(me, side);
    return { x: q.x + side * 1.5 * me.s, y: q.y - 1.5 * me.s };
  }, drawFront() {
    if (badge.k <= 0) return;
    const ctx = env.ctx, u = unitOf(me.s), { x, y } = badge.loose ?? badge.at(), w = Math.max(HIGH, badge.text ? textWidth(badge.text) + 6 : 0);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (badge.turn) ctx.rotate(badge.turn);
    if (badge.k !== 1) ctx.scale(badge.k, badge.k);
    const L = -Math.floor(w * u / 2), T = -Math.floor(HIGH * u / 2), box = (c, r, cw, ch) => ctx.fillRect(L + c * u, T + r * u, cw * u, ch * u);
    ctx.fillStyle = look.fill;
    box(3, 0, w - 6, HIGH); box(1, 1, w - 2, HIGH - 2); box(0, 3, w, HIGH - 6);
    if (badge.text) drawText(ctx, badge.text, L + Math.floor((w - textWidth(badge.text)) * u / 2), T + 2 * u, u, look.ink);
    else { ctx.fillStyle = look.ink; for (const [c, r] of CROSS) box(c + 2, r + 2, 1, 1); }
    ctx.restore();
  } };
  props.add(badge);
  return badge;
}
