// The eyes in a painting follow you, whatever you do. Hers follow the mouse pointer: across the whole screen, while she walks,
// while she fights, while she hangs on the wall and is only paint. And she smiles, but not while somebody is looking: with the
// pointer near and moving, her mouth is a straight line. Once it has been still for a moment, or is far away, there it is again.
//
// Letters of her drawing drawn as others ("always" in her moves), so it holds in whatever she is doing. Her face has two eyes of
// six squares each, a lid over an eye over a cheek (p q, r s, u v and P Q, R O, U V), the corners of a smile (m), a mouth (M N M,
// paler at its ends while it's straight: j; dark where it's open: n) and what is under it (t). Side-on she shows the first eye only.

import { env } from '../core.js';
import { cast } from '../companion.js';
import { pointerAt, restingFor, distanceTo } from '../pointer.js';
import { props } from '../stage.js';

const LOOKS = 2600;              // so long after it moved the pointer is still looking (ms)
const NEAR = 170;                // from how far away it can see whether she smiles (pixels)
const EYES = ['pqrsuv', 'PQROUV'];
const SKIN = 'F', LASH = 'h', DARK = 's', WHITE = 'r', LID = 'p';

// The mouths she can make on purpose: a look with one of these names, or 'doze' (both eyes shut, but for the one in `me.peeks`).
const MOUTHS = {
  smile: {}, straight: { m: SKIN, M: 'j' }, grin: { M: 'N', N: 'n' }, tongue: { M: 'n', N: 'n', t: 'T' }, ooh: { m: SKIN, M: SKIN, N: DARK },
};

// Whether somebody is looking at her: the pointer, near and not at rest.
export const watched = me => !!pointerAt() && restingFor() < LOOKS && distanceTo(me) < NEAR * (env.unit || 1);

const lastSide = new WeakMap();  // her -> the side the pointer was on

// Where she looks: [aside (-1 left, 1 right), up or down (-1, 0, 1)]. At the pointer; while that has been still for a moment, where
// a move of hers has her look.
export function looksAt(me) {
  const own = me.pose.eyes, side = { left: -1, right: 1 }[own], level = { up: -1, down: 1 }[own], to = !me.frozenPose && cast.includes(me) ? pointerAt() : null;
  if (to && (restingFor() < LOOKS || (!side && !level))) {
    const dx = to.x - me.x, dy = to.y - (me.y - me.jump - 10 * me.s), wide = Math.abs(dx);
    if (wide > 3 * me.s) lastSide.set(me, Math.sign(dx));    // (right under it, or over it, they stay as they are)
    return [lastSide.get(me) || 1, Math.abs(dy) > 1.3 * wide ? Math.sign(dy) : 0];
  }
  return [side || lastSide.get(me) || 1, level || 0];
}

function eye([p, q, r, s, u, v], ahead, level, wide) {
  const pair = (a, b) => (ahead ? { [a]: WHITE, [b]: DARK } : { [a]: DARK, [b]: WHITE });
  if (level < 0) return { ...pair(p, q), [r]: WHITE, [s]: WHITE };
  if (level > 0) return { [r]: LID, [s]: LID, ...pair(u, v) };
  return { ...pair(r, s), ...(wide && { [p]: WHITE, [q]: WHITE }) };
}

// Her frame is off as long as the thing that has it is on the stage, and the landscape (1 to 8) with it; hanging on a wall she has no
// skirt and no feet, and the landscape is the wall's.
const NONE = 'z', LAND = Object.fromEntries([...'12345678'].map(ch => [ch, NONE])), HOLDS = { G: NONE, g: NONE, d: NONE, ...LAND }, HANGS = { K: NONE, ...LAND };
export const frameless = me => !!me.frameAt && props.has(me.frameAt);

// The letters of her drawing just now. `loose`: without her frame.
export function faceOf(me, { loose = frameless(me), hung = !!me.hungOn && props.has(me.hungOn), variant = me.pose.variant, eyes = me.pose.eyes } = {}) {
  const mouth = MOUTHS[variant] || (!me.frozenPose && watched(me) && cast.includes(me) ? MOUTHS.straight : MOUTHS.smile), out = { ...mouth, ...(loose && HOLDS), ...(hung && HANGS) };
  if ((!me.frozenPose && me.pose.blink) || eyes === 'closed' || eyes === 'sleep') return out;
  const [side, level] = looksAt(me), ahead = me.view === 'side' ? side === me.face : side > 0;
  EYES.forEach((cells, i) => {
    if (variant === 'doze' && me.peeks !== i) for (const [k, ch] of [...cells].entries()) out[ch] = k === 2 || k === 3 ? LASH : SKIN;
    else Object.assign(out, eye(cells, ahead, level, eyes === 'wide'));
  });
  return out;
}

export default {
  label: 'Watches you',
  swap: me => faceOf(me),
};
