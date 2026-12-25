// Fighting like a little vampire (it turns into one first, in a puff of smoke): a different move
// each time, never the same twice running: the cape swirl (capeswirl.js) or a little nibble that
// turns the pest pale (nibble.js). Up close, in a duel too.

import { weighted } from '../core.js';
import capeswirl from './capeswirl.js';
import nibble from './nibble.js';

// How likely each is on a pest, and in a duel.
export const MOVES = [
  { id: 'capeswirl', move: capeswirl, pest: 1, duel: 1.2 },
  { id: 'nibble', move: nibble, pest: 1.2, duel: 1 },
];

export default {
  label: 'Cape swirl and a little nibble',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),   // (each on its own on its moves sheet)
  async attack(g, mite) {
    const me = g.me, m = weighted(MOVES, ({ id, pest }) => (id === me.lastMove ? 0 : pest));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
