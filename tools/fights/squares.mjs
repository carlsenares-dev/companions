// The squares of the screen (S big) that a companion is drawn on, and how many of them two have in common. Asked as the
// runtime says that it has drawn (its 'drawn'): a moment later whatever moves them has gone on.
import { env } from '../../engine/core.js';
import { hoverBob } from '../../engine/companion.js';
import { canSee } from '../../engine/clickable.js';

export function squares(me, now) {
  const cells = new Set(), rig = me.rig, S = env.S;
  if (!rig || me.alpha < 0.4 || !me.bbox) return cells;
  const s = me.s, sunk = me.sink > 0 ? me.sink * (me.shape.bh + me.shape.leg) * s : 0, seen = canSee(me.look, now);
  const X = Math.round(me.x), Y = Math.round(me.y - me.jump + me.bob + hoverBob(me, now) + sunk), turned = Math.abs(me.rot) > 0.001;
  const pivot = me.rotAround === 'center' ? Y + (rig.level?.[1] ?? (rig.top + rig.bottom + 1) / 2) * s : me.rotAround === 'top' ? Y + rig.top * s : Y;
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  for (const px of rig.px) {
    if (!seen(px)) continue;
    let x = X + (px[0] + 0.5) * s, y = Y + (px[1] + 0.5) * s;
    if (turned) { const dx = x - X, dy = y - pivot; x = X + dx * cos - dy * sin; y = pivot + dx * sin + dy * cos; }
    if (!sunk || y < me.y) cells.add(Math.floor(x / S) * 10000 + Math.floor(y / S));
  }
  return cells;
}
// How many squares they share, how many columns wide that is, and what part of the smaller one it is.
export function overlap(A, B, now) {
  const p = squares(A, now), q = squares(B, now), both = [...q].filter(k => p.has(k));
  return { n: both.length, wide: new Set(both.map(k => Math.floor(k / 10000))).size, share: both.length / Math.max(1, Math.min(p.size, q.size)) };
}
