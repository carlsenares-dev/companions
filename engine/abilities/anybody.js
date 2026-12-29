// Moves for any body: whatever kind of arms and legs a companion has, or none. The general moves (a
// stomp, a bite, a nap) use these, so each works on a plain drawing too. Not an ability itself.

import { clamp } from '../core.js';
import { armsKind } from '../arms.js';
import { placesOn } from '../block-shape.js';
import { aboveHead, hoverBob, pointOf, reachOf, restOnScreen } from '../companion.js';
import { clockNow } from '../clock.js';
import { walkOn } from '../travel.js';
import { walkStyle } from '../catalog.js';
import { knowsLetters } from './fire.js';

// Its arms: 'block' (they turn to any angle), 'stick' (they only have drawn poses) or 'none'.
export const armsOf = me => armsKind(me.design.body);

// Whether it hovers above the ground (legs of style "none" with a length).
export const floats = me => me.design.body.legs?.style === 'none' && (me.design.body.legs.length || 0) > 0;

// Whether somebody painted it in the editor: then what only a move's first owner says stays unsaid.
export const painted = me => !knowsLetters(me.design);

// A part only some companions' designs name (a duck's "beak"), or undefined. Nobody who paints one can add
// it, so a move that asks this way has to look right without it.
export const ownPart = (body, name) => (body && Object.hasOwn(body, name) ? body[name] : undefined);
// The same for a look only its first owner has: its name if it's drawn (from the front or the side), else null.
export const ownLookOf = ({ design: { body } }, name) => (ownPart(body.variants, name) || ownPart(body.side?.variants, name) ? name : null);

// Along the surface `base` to x, staying turned: its own walk, or gliding for one that can't walk.
export const closeIn = (g, base, x) => walkOn(base, x, g, { stayTurned: true, ...(walkStyle(g.me.design) === 'none' && { style: 'fly' }) });

// How far in front of its middle (its pixels, side-on) something it hits stands: at least `least`,
// and always clear of its own body.
export const inFront = (me, least) => Math.max(least, me.shapes.side.bw / 2 + 3);

// A length `n` (its pixels) in a move drawn for bodies `lo` to `hi` pixels wide (or tall): just that for them,
// and in proportion more or less for one that is wider or narrower. So a cloud, a spring or a rainbow fits a
// painted companion of any size.
export const fitted = (n, size, lo, hi) => n * (size > hi ? size / hi : size < lo ? size / lo : 1);

// Where it comes to rest on the surface `base` after a move that carried it along: as close to x as it
// can with all of its body over the surface (in the middle of one too narrow for it).
export function restingX(me, base, x) {
  const q = base?.geom(), half = reachOf(me) * me.s;
  if (!q) return x;
  return q.x2 - q.x1 > 2 * half ? clamp(x, ...restOnScreen(me, me.s, q.x1 + half, q.x2 - half, half)) : (q.x1 + q.x2) / 2;
}

// Its mouth on screen, as it was last drawn and turned with it: what it breathes or blows comes out there. A
// drawing marks none, so it's a little under its eyes, or under the middle of one that has none drawn on, and
// side-on at the very front of it at that height (where it has nothing there, at the nearest height it has).
export function mouthOf(me) {
  const { rig, s } = me, b = me.design.body, Y = me.y + liftOf(me);
  if (!rig) return { x: me.x, y: Y - 6 * s };
  const eyes = (me.view === 'side' && b.side?.eyes) || b.eyes?.at || [], tall = rig.bottom - rig.top + 1;
  const under = eyes.length ? (pointOf(me, eyes[0]).y - Y) / s + Math.max(1.5, tall * 0.12) : rig.top + tall * 0.55;
  const level = Math.round(clamp(under - 0.5, rig.top, rig.bottom)), dir = me.face || 1, off = r => Math.max(0, Math.abs(r - level) - 1);
  // Between its eyes as one sees it from the front (a long one's are at one end of it).
  let front = me.view !== 'side' && eyes.length ? ((pointOf(me, eyes[0]).x + pointOf(me, eyes.at(-1)).x) / 2 - me.x) / s : 0, row = level;
  if (me.view === 'side' && rig.px.length) {
    const near = Math.min(...rig.px.map(([, r]) => off(r)));
    const cells = rig.px.filter(([, r]) => off(r) === near), first = cells.reduce((a, b) => (b[0] * dir > a[0] * dir ? b : a));
    front = first[0];
    if (near) row = first[1];
  }
  const at = { x: (front + 0.5) * s, y: (row + 0.5) * s }, pivot = (me.rotAround === 'center' ? (rig.top + rig.bottom + 1) / 2 : me.rotAround === 'top' ? rig.top : 0) * s;
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  return { x: me.x + at.x * cos - (at.y - pivot) * sin, y: Y + pivot + at.x * sin + (at.y - pivot) * cos };
}

// How far its feet are from where it stands (screen pixels, up is less): in a jump, bobbing, or hovering.
export const liftOf = me => me.bob - me.jump + hoverBob(me, clockNow());
// The squares its eyes are on, seen from the front in the shape it has now: [column, row] from the middle of its feet (its pixels),
// wherever those are (liftOf).
export function eyeSquares(me) {
  const { body } = me.design, { bw, bh, leg } = me.shape, { style = body.kind === 'art' ? 'pupil' : 'notch', w = 2, h = 3 } = body.eyes || {};
  const [wide, tall] = { bead: [w, h], block: [w, 1], notch: [1, 1] }[style] || [2, 2], Y = me.y + liftOf(me);
  const first = body.kind === 'art' ? (body.eyes?.at || []).map(cell => { const q = pointOf(me, cell); return [(q.x - me.x) / me.s - 0.5, (q.y - Y) / me.s - 0.5].map(Math.round); })
    : placesOn(bw, bh, false).eyes.map(([c, r]) => [c - Math.floor(bw / 2), r - bh - leg]);
  return first.flatMap(([c, r]) => Array.from({ length: wide * tall }, (_, k) => [c + (k % wide), r + Math.floor(k / wide)]));
}

// Where its z's rise: above its head, or above all of it when its design marks no head.
export const overHead = me => aboveHead(me) || { x: me.x + 3 * me.s, y: me.bbox ? me.bbox.t : me.y - 14 * me.s };
