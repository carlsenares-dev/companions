// Dealing with pests the leprechaun's way: a bonk with his shillelagh, or a trick, a gold coin rolled
// off for the pest to chase (fairy gold, it turns to a leaf). Mostly the bonk up close and the coin
// for one further off, never the same twice running. In a duel he goes up close; the coin reaches
// the other from further off.

import { weighted } from '../core.js';
import { standHere } from '../acts.js';
import shillelagh from './shillelagh.js';
import goldcoin from './goldcoin.js';

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel (where
// the coin still lands this far apart: reach).
export const MOVES = [
  { id: 'bonk', move: shillelagh, near: 3, far: 1, duel: 1.4 },
  { id: 'coin', move: goldcoin, near: 1.2, far: 3, duel: 1, reach: 44 },
];
const FAR = 20;

export default {
  label: 'Shillelagh or a gold coin',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    standHere(me);                                         // (up off an edge he sat on)
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
