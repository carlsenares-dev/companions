// Don Quixote's things, for his moves: the lance that is far too long, the barber's basin he takes for a helmet, and a head
// without it. Not an ability itself.

import { env, lerp } from '../core.js';
import { baseOf } from '../companion.js';
import { props } from '../stage.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { blit, colorOf, square } from '../pixels.js';
import { inkAt } from '../ink.js';
import { hatOn } from '../outfits.js';
import { designOf, drawTurned, EMPTY, holdAt, itemPx } from './weapons.js';

// ---------- the lance ----------
// An angle is measured from pointing up, toward the way he faces: LEVEL is straight ahead.
export const LEVEL = Math.PI / 2;
export const LONG = 16;                          // from his fist to its tip, his pixels
export const DOWN = LEVEL + 0.245;               // as far down as it goes, carried: its tip and its ribbon are on the ground
export function couch(me, angle, out = 0.5) { me.pose.grip = 'lance'; holdAt(me, out, angle); }
export function shoulder(me) { Object.assign(me.pose, { grip: null, wrist: 0, armR: 'side' }); }
export function lay(me) { Object.assign(me.pose, { grip: EMPTY, wrist: 0, armR: 'side' }); }
// The lance by itself beside him, on `side` of him (1: right): out of his hand to where it stands. stands(k): how far it is on that way.
// (He holds it half a row off, so that it lies on whole ones: by itself it has them anyway. Upright all the time, so it's sharp at every size.)
const HELD = { x: 5.5, y: -5 }, STOOD = { x: 9.5, y: -3 };
export function lanceProp(me, side) {
  const px = itemPx(me, 'lance').map(([c, r, ...ink]) => [c, Math.floor(r), ...ink]), o = { kind: 'lance', redraw: 'still', owner: me, side, x: HELD.x, y: HELD.y,
    stands(k) { o.x = lerp(HELD.x, side * STOOD.x, k); o.y = lerp(HELD.y, STOOD.y, k); },
    draw(now) { blit(px, me.x + o.x * me.s, me.y + o.y * me.s, me.s, now, me.look); } };
  lay(me);
  props.add(o);
  return o;
}
// The side of him where that fits on the screen.
export const besideHim = me => (me.x + 13 * me.s < env.W ? 1 : -1);

// ---------- the basin ----------
// Whether it is on his head: another hat he wears (his own choice, or his skin's) takes its place, and then no move takes anything off.
export const hasBasin = me => hatOn(me, me.look.wear) === 'none';
// Its squares as they are drawn on him (with what somebody painted on them): the top three rows, where his forehead is its dark inside. (0, 0)
// is the middle of its rim. dented: with a dent in the top.
export function basin(me, view = 'front', dented = false) {
  const { body } = designOf(me), art = view === 'side' ? body.side.art : body.art, mid = view === 'side' ? 5 : 6, px = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < art[r].length; c++) {
    const inside = art[r][c] === 'S', hit = dented && Math.abs(c - mid) < 2;
    if (art[r][c] === '.' || (hit && r === 0)) continue;
    px.push(square(c - mid, r - 2, inside || (hit && r === 1) ? '@g' : '@' + art[r][c], inside ? null : inkAt(body, view, c, r)));
  }
  return px;
}
// A glint on it: glint(now) says how large (1, 2), or 0.
const GLINTS = [[[0, 0]], [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]].map(px => px.map(([c, r]) => [c, r, '#FFFFFF']));
// It by itself, its rim's middle square so many of his pixels from him (x, y: it goes where he goes), turned by `angle`.
export function basinProp(me) {
  const o = { kind: 'basin', owner: me, x: 0, y: 0, angle: 0, view: 'front', dented: false, face: 1, hidden: false, behind: false, glint: null, draw(now) { if (o.behind) o.paint(now); }, drawFront(now) { if (!o.behind) o.paint(now); }, paint(now) {
    if (o.hidden) return;
    const s = me.s, x = me.x + o.x * s, y = me.y + o.y * s, px = basin(me, o.view, o.dented).map(([c, r, t, ink]) => square(o.face < 0 ? -1 - c : c, r, t, ink));
    if (o.angle) drawTurned(px, x + s / 2, y + s / 2, s, o.angle, me.look, now);
    else blit(px, x, y, s, now, me.look);
    const shine = o.glint?.(now);
    if (shine) blit(GLINTS[shine - 1], x - 2 * s, y - 2 * s, s, now, null);
  } };
  props.add(o);
  return o;
}
export const BARE = 'bare';                      // his look without it

// ---------- small things ----------
// Squares in literal colors or letters of his, turned by `a` around x, y; each reaches a little under the next, so there are no seams.
export function turned(ctx, px, x, y, s, a, now, look) {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(a);
  for (const [c, r, tag, ink] of px) { ctx.fillStyle = colorOf(tag, c, r, now, look, ink); ctx.fillRect(c * s, r * s, s + 0.6, s + 0.6); }
  ctx.restore();
}

// How many of his pixels he can go along what he stands on (`on`: the spot he is at) toward dir (-1, 1) before its end, or a window in
// front of it: `most` at most.
export function roomAlong(me, dir, most, on = me.anchor) {
  const base = on && baseOf(on), q = base?.geom(), { s } = me;
  if (!q || most <= 0) return 0;
  const lo = q.x1 + 7 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 7 * s;
  let k = 0;
  while (k < most) {
    const x = me.x + dir * (k + 1) * s;
    if (x < lo || x > hi || !visibleOn(base, x, q.y, s)) break;
    k++;
  }
  return k;
}
