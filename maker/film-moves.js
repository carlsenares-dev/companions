// What of a companion can be filmed (film.js), and the design it's filmed on. Without the engine, so the page can ask for it too.
//
// A move is { as, id }: its place in "moves" and its name there, as in engine/made-moves.js. id null: its plain hop, or the
// play with the pointer everyone has. GENERAL: the general ways to travel, as a jetpack. STAND: it only stands there.
import { MADE_DEFAULTS } from '../engine/made-moves.js';
import { NEEDS } from '../engine/design-check.js';

export const GENERAL = 'general', STAND = Object.freeze({ as: 'stand', id: null });

// The design with this move, ready to be checked. The rest of its moves are those of its kind of body, so what else somebody
// picked changes no picture. Nor do animations of its own ("plays"): one of those would be played instead of the move.
const kindOf = body => (NEEDS.floats(true, body) ? 'floats' : NEEDS.legs(true, body) ? 'legs' : 'noLegs');
export function withMove({ moves, plays, ...design }, { as, id }) {
  const next = structuredClone(MADE_DEFAULTS[kindOf(design.body)]);
  if (as === 'travel') next.travel = id === GENERAL ? [] : [id]; else if (as === 'idle') next.idle = [id];
  else if (id !== null) next[as] = id; else if (as !== STAND.as) delete next[as];
  return { ...design, moves: { ...next, ...(moves?.no && { no: moves.no }) } };
}
// Whether the check left the move in it.
export const hasMove = ({ moves }, { as, id }) => as === STAND.as || id === null || id === GENERAL || [moves[as]].flat().includes(id);

// Its own pixels as large as fits with some room to move, in whole pixels.
export function scaleFor(me, width, height) {
  const { bw, bh, leg } = me.shapes.normal;
  return Math.max(1, Math.min(Math.floor(width / (Math.max(bw, me.shapes.side.bw) + 7)), Math.floor(height / (bh + leg + 8))));
}
export const GROUND = 'rgba(128, 134, 145, .42)';                     // shows on a light and on a dark page
export const groundAt = scale => Math.round(1.6 * scale);
