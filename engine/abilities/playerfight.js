// How a player skin deals with pests: it puts them in a box of cushions and sits on it, or takes its
// sword. Mostly the box, and never the same one twice running. In a duel both come up; the first
// cushion reaches the other from further off.

import { weighted } from '../core.js';
import playerbox from './playerbox.js';
import swing from './swing.js';

// Each move: how likely it is on a pest, and in a duel (where the box still lands this far apart: reach).
export const MOVES = [
  { id: 'box', move: playerbox, pest: 2, duel: 1, reach: 44 },
  { id: 'sword', move: swing, pest: 1, duel: 1.4 },
];

export default {
  label: 'A box of cushions or its sword',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, m = weighted(MOVES, ({ id, pest }) => (id === me.lastMove ? 0 : pest));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
