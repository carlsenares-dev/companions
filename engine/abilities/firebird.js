// Fighting like the phoenix: a different move each time, never the same twice running. Further off
// mostly burning feathers flung like darts, close by mostly a gust of embers from its wings, and
// often a dive wrapped in flame from high above.
//
// In a duel it keeps its distance ("range": "far"): all three reach across (fights.js picks among
// its "moves").

import { weighted } from '../core.js';
import featherdarts from './featherdarts.js';
import flamedive from './flamedive.js';
import embergust from './embergust.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// its pixels away), and in a duel (duel).
export const MOVES = [
  { id: 'featherdarts', move: featherdarts, near: 1.5, far: 4, duel: 1.2 },
  { id: 'flamedive', move: flamedive, near: 2.5, far: 2.5, duel: 1.6 },
  { id: 'embergust', move: embergust, near: 4, far: 1, duel: 1.2 },
];
const FAR = 26;

export default {
  label: 'Feathers, a dive and embers',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
