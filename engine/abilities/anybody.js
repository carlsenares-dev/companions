// Moves for any body: whatever kind of arms and legs a companion has, or none. The general moves (a
// stomp, a bite, a nap) use these, so each works on a plain drawing too. Not an ability itself.

import { clamp } from '../core.js';
import { aboveHead, reachOf } from '../companion.js';
import { walkOn } from '../travel.js';
import { walkStyle } from '../catalog.js';
import { knowsLetters } from './fire.js';

// Its arms: 'block' (they turn to any angle), 'stick' (they only have drawn poses) or 'none'.
export function armsOf(me) {
  const { kind, arms } = me.design.body;
  if (kind !== 'art') return 'stick';                  // a plain block of a body (Clawd) has stick arms
  return !arms || arms.style === 'none' ? 'none' : arms.style === 'block' ? 'block' : 'stick';
}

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

// Where it comes to rest on the surface `base` after a move that carried it along: as close to x as it
// can with all of its body over the surface (in the middle of one too narrow for it).
export function restingX(me, base, x) {
  const q = base?.geom(), half = reachOf(me) * me.s;
  if (!q) return x;
  return q.x2 - q.x1 > 2 * half ? clamp(x, q.x1 + half, q.x2 - half) : (q.x1 + q.x2) / 2;
}

// Where its z's rise: above its head, or above all of it when its design marks no head.
export const overHead = me => aboveHead(me) || { x: me.x + 3 * me.s, y: me.bbox ? me.bbox.t : me.y - 14 * me.s };
